/* Copyright (C) 2026 Saaim Sohail
 * SPDX-License-Identifier: GPL-3.0-only
 */
import { encode, makeCanvas } from "./images";
import { integer, pageSelection, safeName, stemOf, type Output } from "./file-utils";
import { loadPdf, savePdf } from "./pdfs";
import type { Settings } from "./settings";

const STAMP_STYLES: Record<string, { label: string; color: string; bg: string }> = {
  approved: { label: "APPROVED", color: "#1d6b42", bg: "rgba(29, 107, 66, 0.08)" },
  verified: { label: "VERIFIED", color: "#4d3296", bg: "rgba(77, 50, 150, 0.08)" },
  confidential: { label: "CONFIDENTIAL", color: "#9e253b", bg: "rgba(158, 37, 59, 0.08)" },
  paid: { label: "PAID", color: "#1e5b8a", bg: "rgba(30, 91, 138, 0.08)" },
};

function currentIsoDate() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export async function renderStampPng(settings: Settings): Promise<Blob | null> {
  const preset = settings.stampPreset || "none";
  const custom = (settings.stampText || "").trim();
  const hasBadge = preset !== "none" && (preset !== "custom" || Boolean(custom));
  const includeDate = Boolean(settings.stampDate);

  if (!hasBadge && !includeDate) return null;

  const style = STAMP_STYLES[preset] || { label: custom.toUpperCase() || "STAMPED", color: "#4d3296", bg: "rgba(77, 50, 150, 0.08)" };
  const mainText = preset === "custom" ? (custom || "VERIFIED") : hasBadge ? style.label : currentIsoDate();
  const subText = hasBadge && includeDate ? currentIsoDate() : "";

  const { canvas, context } = makeCanvas(560, subText ? 188 : 140);
  try {
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.strokeStyle = style.color;
    context.fillStyle = style.bg;
    context.lineWidth = 8;

    const pad = 12;
    const w = canvas.width - pad * 2;
    const h = canvas.height - pad * 2;
    const r = 18;
    context.beginPath();
    context.roundRect(pad, pad, w, h, r);
    context.fill();
    context.stroke();

    context.lineWidth = 2.5;
    context.beginPath();
    context.roundRect(pad + 10, pad + 10, w - 20, h - 20, 11);
    context.stroke();

    context.fillStyle = style.color;
    context.textAlign = "center";
    context.textBaseline = "middle";
    const fontSize = Math.max(24, Math.min(48, Math.floor(470 / Math.max(6, mainText.length * 0.65))));
    context.font = `800 ${fontSize}px system-ui, sans-serif`;
    context.fillText(mainText, canvas.width / 2, subText ? 74 : canvas.height / 2, w - 42);

    if (subText) {
      context.font = "700 24px ui-monospace, monospace";
      context.fillText(subText, canvas.width / 2, 130, w - 42);
    }

    return await encode(canvas, "image/png");
  } finally {
    canvas.width = 1;
  }
}

/**
 * Applies a transparent handwritten signature, date stamp, and/or status stamp onto
 * one or more PDF pages at user-placed normalized coordinates.
 */
export async function signAndStampPdf(
  file: File,
  settings: Settings,
  progress: (message: string) => void,
  signal: AbortSignal
): Promise<Output> {
  const hasSignature = Boolean(settings.signature && settings.signature.startsWith("data:image/"));
  const stampBlob = await renderStampPng(settings);
  if (!hasSignature && !stampBlob) {
    throw new Error("Draw or import a signature, or select a date/status stamp to apply.");
  }

  signal.throwIfAborted();
  progress("Loading PDF pages…");
  const pdf = await loadPdf(file);
  const pages = pdf.getPages();
  if (!pages.length) throw new Error("This PDF has no pages.");

  const targetIndices = settings.range?.trim()
    ? pageSelection(settings.range, pages.length)
    : [integer(settings.signPage || "1", "Page number", 1, pages.length) - 1];

  const sigImage = hasSignature ? await pdf.embedPng(settings.signature) : null;
  const stampImage = stampBlob ? await pdf.embedPng(await stampBlob.arrayBuffer()) : null;

  const signXPct = Math.min(95, Math.max(0, Number(settings.signX) || 62)) / 100;
  const signYPct = Math.min(95, Math.max(0, Number(settings.signY) || 78)) / 100;
  const signScalePct = Math.min(65, Math.max(10, Number(settings.signScale) || 28)) / 100;

  const stampXPct = Math.min(92, Math.max(0, Number(settings.stampX) || 14)) / 100;
  const stampYPct = Math.min(95, Math.max(0, Number(settings.stampY) || 82)) / 100;

  for (let i = 0; i < targetIndices.length; i++) {
    signal.throwIfAborted();
    progress(`Applying annotations to page ${i + 1} of ${targetIndices.length}…`);
    const page = pages[targetIndices[i]];
    const { x, y, width, height } = page.getCropBox();

    if (sigImage) {
      const sigW = Math.min(width - 16, width * signScalePct);
      const sigH = (sigW * sigImage.height) / Math.max(1, sigImage.width);
      const drawX = x + Math.min(width - sigW - 8, Math.max(8, width * signXPct - sigW / 2));
      const drawY = y + Math.min(height - sigH - 8, Math.max(8, height * (1 - signYPct) - sigH / 2));
      page.drawImage(sigImage, { x: drawX, y: drawY, width: sigW, height: sigH });
    }

    if (stampImage) {
      const stW = Math.min(165, width * 0.26);
      const stH = (stW * stampImage.height) / Math.max(1, stampImage.width);
      const drawX = x + Math.min(width - stW - 8, Math.max(8, width * stampXPct));
      const drawY = y + Math.min(height - stH - 8, Math.max(8, height * (1 - stampYPct) - stH / 2));
      page.drawImage(stampImage, { x: drawX, y: drawY, width: stW, height: stH, opacity: 0.92 });
    }
  }

  signal.throwIfAborted();
  const outBlob = await savePdf(pdf);
  const outName = safeName(settings.filename.trim().replace(/\.pdf$/i, ""), stemOf(file) + "-signed") + ".pdf";
  const applied = [sigImage && "signature", stampImage && "stamp"].filter(Boolean).join(" + ");

  return {
    name: outName,
    blob: outBlob,
    originalBytes: file.size,
    detail: `${targetIndices.length} annotated ${targetIndices.length === 1 ? "page" : "pages"} (${applied})`,
  };
}
