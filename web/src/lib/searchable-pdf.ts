/* Copyright (C) 2026 Saaim Sohail
 * SPDX-License-Identifier: GPL-3.0-only
 */
import { encode } from "./images";
import { pageSelection, safeName, stemOf, type Entry, type Output } from "./file-utils";
import { rasterPage, savePdf, withPdf } from "./pdfs";
import { recognizeDetailed } from "./pie-ocr";
import { processScannedCanvas } from "./scanner-engine";
import type { ScanFilter, Settings } from "./settings";

/**
 * Creates a Searchable PDF by combining crisp scanned page images with an aligned,
 * visually transparent selectable text layer recognized 100% on-device.
 */
export async function buildSearchablePdf(
  entries: Entry[],
  settings: Settings,
  progress: (message: string) => void,
  signal: AbortSignal
): Promise<Output[]> {
  if (!entries.length) throw new Error("Choose a scanned PDF or document images.");
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const outputPdf = await PDFDocument.create();
  const font = await outputPdf.embedFont(StandardFonts.Helvetica);
  const supportedChars = new Set(font.getCharacterSet());
  const filter = (settings.scanFilter as ScanFilter) || "original";

  const sanitizeForHelvetica = (raw: string) =>
    Array.from(raw)
      .map(ch => (supportedChars.has(ch.codePointAt(0) || 0) ? ch : " "))
      .join("")
      .replace(/\s+/g, " ")
      .trim();

  const pageBlobs: { jpg: Blob; widthPt: number; heightPt: number }[] = [];

  if (entries[0].kind === "pdf") {
    const pdfFile = entries[0].file;
    await withPdf(pdfFile, signal, async srcPdf => {
      const selected = pageSelection(settings.range, srcPdf.numPages).slice(0, 16);
      if (!selected.length) throw new Error("Choose at least one page to recognize.");
      for (let i = 0; i < selected.length; i++) {
        signal.throwIfAborted();
        const pageIndex = selected[i];
        progress(`Rendering page ${i + 1} of ${selected.length}…`);
        const page = await srcPdf.getPage(pageIndex + 1);
        const vp = page.getViewport({ scale: 1 });
        const { canvas } = await rasterPage(page, 180, 2500, signal);
        try {
          if (filter !== "original") {
            const rawJpg = await encode(canvas, "image/jpeg", 0.92);
            const cleaned = await processScannedCanvas(
              new File([rawJpg], `page-${pageIndex + 1}.jpg`, { type: "image/jpeg" }),
              undefined,
              0,
              filter,
              2500
            );
            try {
              pageBlobs.push({ jpg: await encode(cleaned, "image/jpeg", 0.88), widthPt: vp.width, heightPt: vp.height });
            } finally {
              cleaned.width = 1;
            }
          } else {
            pageBlobs.push({ jpg: await encode(canvas, "image/jpeg", 0.88), widthPt: vp.width, heightPt: vp.height });
          }
        } finally {
          canvas.width = 1;
          page.cleanup();
        }
      }
    });
  } else {
    const imageEntries = entries.filter(e => e.kind === "image").slice(0, 16);
    if (!imageEntries.length) throw new Error("Choose supported PDF or image files.");
    for (let i = 0; i < imageEntries.length; i++) {
      signal.throwIfAborted();
      progress(`Preparing scan ${i + 1} of ${imageEntries.length}…`);
      const entry = imageEntries[i];
      const cleaned = await processScannedCanvas(
        entry.file,
        settings.scanQuads?.[entry.id],
        settings.imagePageEdits?.[entry.id]?.rotation || 0,
        filter,
        2400
      );
      try {
        const jpg = await encode(cleaned, "image/jpeg", 0.88);
        const landscape = cleaned.width > cleaned.height;
        const [widthPt, heightPt] = landscape ? [841.89, 595.28] : [595.28, 841.89];
        pageBlobs.push({ jpg, widthPt, heightPt });
      } finally {
        cleaned.width = 1;
      }
    }
  }

  const transcripts: string[] = [];
  let recognizedPages = 0;

  for (let i = 0; i < pageBlobs.length; i++) {
    signal.throwIfAborted();
    progress(`Recognizing text on page ${i + 1} of ${pageBlobs.length}…`);
    const { jpg, widthPt, heightPt } = pageBlobs[i];
    const pageFile = new File([jpg], `scan-${i + 1}.jpg`, { type: "image/jpeg" });
    const embedded = await outputPdf.embedJpg(await jpg.arrayBuffer());
    const page = outputPdf.addPage([widthPt, heightPt]);
    const fit = embedded.scaleToFit(widthPt, heightPt);
    const offsetX = (widthPt - fit.width) / 2;
    const offsetY = (heightPt - fit.height) / 2;

    page.drawImage(embedded, {
      x: offsetX,
      y: offsetY,
      width: fit.width,
      height: fit.height,
    });

    try {
      const ocr = await recognizeDetailed(pageFile, signal);
      const cleanFull = ocr.text.trim();
      if (cleanFull) {
        recognizedPages++;
        transcripts.push(`--- Page ${i + 1} ---\n${cleanFull}`);
        for (const block of ocr.blocks) {
          const lineList = block.text.split(/\n+/).map(sanitizeForHelvetica).filter(Boolean);
          if (!lineList.length) continue;
          const bLeft = typeof block.left === "number" ? block.left : 0.06;
          const bRight = typeof block.right === "number" ? block.right : 0.94;
          const bTop = typeof block.top === "number" ? block.top : 0.08;
          const bBottom = typeof block.bottom === "number" ? block.bottom : Math.min(0.96, bTop + 0.08 * lineList.length);
          const boxW = Math.max(24, (bRight - bLeft) * fit.width);
          const boxH = Math.max(10, (bBottom - bTop) * fit.height);
          const lineStep = boxH / lineList.length;

          for (let l = 0; l < lineList.length; l++) {
            const str = lineList[l];
            const naturalWidth = Math.max(1, font.widthOfTextAtSize(str, 1));
            const size = Math.max(5, Math.min(28, lineStep * 0.82, boxW / naturalWidth));
            const x = offsetX + bLeft * fit.width;
            const y = offsetY + fit.height - (bTop * fit.height + (l + 0.82) * lineStep);
            page.drawText(str, {
              x: Math.max(4, Math.min(widthPt - 12, x)),
              y: Math.max(4, Math.min(heightPt - 10, y)),
              size,
              font,
              color: rgb(0, 0, 0),
              opacity: 0.002, // Visually invisible, selectable & searchable in PDF readers
            });
          }
        }
      }
    } catch (err) {
      if (signal.aborted) throw err;
    }
  }

  signal.throwIfAborted();
  const baseName = safeName(
    settings.filename.trim().replace(/\.pdf$/i, ""),
    stemOf(entries[0].file) + "-searchable"
  );
  const pdfBlob = await savePdf(outputPdf);
  const outputs: Output[] = [{
    name: `${baseName}.pdf`,
    blob: pdfBlob,
    detail: `${pageBlobs.length} ${pageBlobs.length === 1 ? "page" : "pages"} · ${recognizedPages} with searchable OCR text`,
    warning: recognizedPages === 0 ? "No printed English text was detected; the clean scan PDF was still saved." : undefined,
  }];

  if (settings.ocrAlsoTxt && transcripts.length > 0) {
    outputs.push({
      name: `${baseName}-transcript.txt`,
      blob: new Blob([transcripts.join("\n\n")], { type: "text/plain;charset=utf-8" }),
      detail: `${recognizedPages} recognized ${recognizedPages === 1 ? "page" : "pages"}`,
      textPreview: true,
    });
  }

  return outputs;
}
