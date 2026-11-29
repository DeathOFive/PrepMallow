/* Copyright (C) 2026 Saaim Sohail
 * SPDX-License-Identifier: GPL-3.0-only
 */
import { boundedDimensions, decodeImage, encode, imageType, extension, makeCanvas } from "./images";
import { integer, pageSelection, safeName, stemOf, type Entry, type Output } from "./file-utils";
import type { Settings } from "./settings";

export async function makeCollage(entries: Entry[], settings: Settings, progress: (message: string) => void, signal: AbortSignal): Promise<Output> {
  if (entries.length < 2) throw new Error("Choose at least two photos.");
  const columns = Math.min(entries.length, integer(settings.collageColumns, "Columns", 1, 4));
  const rows = Math.ceil(entries.length / columns);
  const cell = integer(settings.collageCell, "Tile size", 320, 1200);
  const gap = integer(settings.collageGap, "Spacing", 0, 64);
  const [width, height] = boundedDimensions(columns * cell + (columns + 1) * gap, rows * cell + (rows + 1) * gap);
  const scale = Math.min(width / (columns * cell + (columns + 1) * gap), height / (rows * cell + (rows + 1) * gap));
  const { canvas, context } = makeCanvas(width, height);
  try {
    context.fillStyle = settings.background;
    context.fillRect(0, 0, width, height);
    for (const [index, entry] of entries.entries()) {
      signal.throwIfAborted();
      progress("Arranging photo " + (index + 1) + " of " + entries.length);
      const image = await decodeImage(entry.file);
      try {
        signal.throwIfAborted();
        const tile = cell * scale;
        const x = (gap + (index % columns) * (cell + gap)) * scale;
        const y = (gap + Math.floor(index / columns) * (cell + gap)) * scale;
        const ratio = settings.collageFit === "crop" ? Math.max(tile / image.width, tile / image.height) : Math.min(tile / image.width, tile / image.height);
        const dw = image.width * ratio, dh = image.height * ratio;
        context.save();
        try {
          context.beginPath();
          context.rect(x, y, tile, tile);
          context.clip();
          context.drawImage(image.source, x + (tile - dw) / 2, y + (tile - dh) / 2, dw, dh);
        } finally { context.restore(); }
      } finally { image.close(); }
      // Give the WebView a chance to paint progress and handle Stop processing.
      await new Promise(resolve => setTimeout(resolve, 0));
    }
    signal.throwIfAborted();
    const format = imageType(settings.format);
    const blob = await encode(canvas, format, Math.max(.3, Math.min(1, Number(settings.quality) / 100 || .88)));
    signal.throwIfAborted();
    return { name: safeName(settings.filename.trim(), "photo-collage").replace(/\.(jpe?g|png|webp)$/i, "") + "." + extension(format), blob, detail: entries.length + " photos · " + width + " × " + height + " px" };
  } finally { canvas.width = canvas.height = 1; }
}

export async function numberPdf(file: File, settings: Settings, progress: (message: string) => void, signal: AbortSignal): Promise<Output> {
  const { loadPdf, savePdf } = await import("./pdfs");
  const { StandardFonts, degrees, rgb } = await import("pdf-lib");
  const pdf = await loadPdf(file);
  signal.throwIfAborted();
  const pages = pdf.getPages();
  const selected = pageSelection(settings.range, pages.length).sort((a, b) => a - b);
  if (!selected.length) throw new Error("Choose at least one page.");
  const start = integer(settings.numberStart, "Starting number", 1, 999999);
  const fontSize = integer(settings.numberSize, "Text size", 8, 24);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (const [index, pageIndex] of selected.entries()) {
    signal.throwIfAborted();
    progress("Numbering page " + (index + 1) + " of " + selected.length);
    const page = pages[pageIndex];
    const box = page.getCropBox();
    const rotation = ((page.getRotation().angle % 360) + 360) % 360;
    const sideways = rotation === 90 || rotation === 270;
    const w = sideways ? box.height : box.width;
    const h = sideways ? box.width : box.height;
    const label = String(start + index);
    const size = Math.min(fontSize, h / 6, (w - 8) / font.widthOfTextAtSize(label, 1));
    if (size < 4) throw new Error("Page " + (pageIndex + 1) + " is too small for numbering.");
    const u = (w - font.widthOfTextAtSize(label, size)) / 2;
    const v = Math.min(18, h / 8);
    let x = u, y = v;
    if (rotation === 90) { x = box.width - v; y = u; }
    else if (rotation === 180) { x = box.width - u; y = box.height - v; }
    else if (rotation === 270) { x = v; y = box.height - u; }
    page.drawText(label, { x: box.x + x, y: box.y + y, size, font, rotate: degrees(rotation), color: rgb(.16, .16, .16) });
    if (index % 8 === 0) await new Promise(resolve => setTimeout(resolve, 0));
  }
  signal.throwIfAborted();
  const blob = await savePdf(pdf);
  signal.throwIfAborted();
  return { name: safeName(settings.filename.trim().replace(/\.pdf$/i, ""), stemOf(file) + "-numbered") + ".pdf", blob, detail: selected.length + " numbered pages · " + pages.length + " total pages", warning: "Review the page numbers before sharing; they may overlap existing footer content." };
}
