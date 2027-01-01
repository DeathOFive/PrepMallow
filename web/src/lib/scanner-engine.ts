/* Copyright (C) 2026 Saaim Sohail
 * SPDX-License-Identifier: GPL-3.0-only
 */
import { boundedDimensions, decodeImage, encode, makeCanvas } from "./images";
import { integer, safeName, stemOf, type Entry, type Output } from "./file-utils";
import type { QuadPoint, ScanFilter, Settings } from "./settings";
import { loadPdf, savePdf } from "./pdfs";

export const FULL_QUAD: QuadPoint[] = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];

export function isFullQuad(quad?: QuadPoint[]): boolean {
  if (!quad || quad.length !== 4) return true;
  const eps = 0.008;
  return (
    Math.abs(quad[0][0]) < eps && Math.abs(quad[0][1]) < eps &&
    Math.abs(quad[1][0] - 1) < eps && Math.abs(quad[1][1]) < eps &&
    Math.abs(quad[2][0] - 1) < eps && Math.abs(quad[2][1] - 1) < eps &&
    Math.abs(quad[3][0]) < eps && Math.abs(quad[3][1] - 1) < eps
  );
}

/**
 * Estimates a 4-corner document quad [TL, TR, BR, BL] in normalized [0..1] coordinates
 * by comparing interior brightness against the outer border backdrop.
 */
export function estimateDocumentQuad(imageData: ImageData): QuadPoint[] {
  const { width, height, data } = imageData;
  if (width < 32 || height < 32) return FULL_QUAD.map(p => [p[0], p[1]]);

  const stepX = Math.max(1, Math.floor(width / 120));
  const stepY = Math.max(1, Math.floor(height / 120));
  const gw = Math.floor(width / stepX);
  const gh = Math.floor(height / stepY);
  if (gw < 12 || gh < 12) return FULL_QUAD.map(p => [p[0], p[1]]);

  const lum = new Float32Array(gw * gh);
  for (let gy = 0; gy < gh; gy++) {
    const py = Math.min(height - 1, gy * stepY);
    for (let gx = 0; gx < gw; gx++) {
      const px = Math.min(width - 1, gx * stepX);
      const idx = (py * width + px) * 4;
      lum[gy * gw + gx] = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
    }
  }

  // Measure outer border luminance vs center paper luminance
  let borderSum = 0, borderCount = 0;
  for (let gx = 0; gx < gw; gx++) {
    borderSum += lum[gx] + lum[(gh - 1) * gw + gx];
    borderCount += 2;
  }
  for (let gy = 1; gy < gh - 1; gy++) {
    borderSum += lum[gy * gw] + lum[gy * gw + (gw - 1)];
    borderCount += 2;
  }
  const borderMean = borderSum / Math.max(1, borderCount);

  let centerSum = 0, centerCount = 0;
  const cx0 = Math.floor(gw * 0.25), cx1 = Math.ceil(gw * 0.75);
  const cy0 = Math.floor(gh * 0.25), cy1 = Math.ceil(gh * 0.75);
  for (let gy = cy0; gy < cy1; gy++) {
    for (let gx = cx0; gx < cx1; gx++) {
      centerSum += lum[gy * gw + gx];
      centerCount++;
    }
  }
  const centerMean = centerSum / Math.max(1, centerCount);

  // If the page already fills the frame (little border contrast), keep full frame
  if (Math.abs(centerMean - borderMean) < 28) {
    return FULL_QUAD.map(p => [p[0], p[1]]);
  }

  const threshold = (borderMean + centerMean) * 0.5;
  const brighterPaper = centerMean > borderMean;
  const isPaper = (v: number) => (brighterPaper ? v >= threshold : v <= threshold);

  // Find extreme corners using directional projections (x+y, (gw-x)+y, (gw-x)+(gh-y), x+(gh-y))
  let bestTL = [0.05, 0.05] as QuadPoint, scoreTL = Infinity;
  let bestTR = [0.95, 0.05] as QuadPoint, scoreTR = Infinity;
  let bestBR = [0.95, 0.95] as QuadPoint, scoreBR = Infinity;
  let bestBL = [0.05, 0.95] as QuadPoint, scoreBL = Infinity;
  let fgPixels = 0;

  for (let gy = 1; gy < gh - 1; gy++) {
    for (let gx = 1; gx < gw - 1; gx++) {
      if (!isPaper(lum[gy * gw + gx])) continue;
      // Require 3 of 4 neighbors to also be paper to ignore isolated dust specs
      const neighbors =
        (isPaper(lum[(gy - 1) * gw + gx]) ? 1 : 0) +
        (isPaper(lum[(gy + 1) * gw + gx]) ? 1 : 0) +
        (isPaper(lum[gy * gw + gx - 1]) ? 1 : 0) +
        (isPaper(lum[gy * gw + gx + 1]) ? 1 : 0);
      if (neighbors < 3) continue;

      fgPixels++;
      const nx = gx / (gw - 1);
      const ny = gy / (gh - 1);

      if (nx + ny < scoreTL) { scoreTL = nx + ny; bestTL = [nx, ny]; }
      if ((1 - nx) + ny < scoreTR) { scoreTR = (1 - nx) + ny; bestTR = [nx, ny]; }
      if ((1 - nx) + (1 - ny) < scoreBR) { scoreBR = (1 - nx) + (1 - ny); bestBR = [nx, ny]; }
      if (nx + (1 - ny) < scoreBL) { scoreBL = nx + (1 - ny); bestBL = [nx, ny]; }
    }
  }

  const areaFraction = fgPixels / (gw * gh);
  if (areaFraction < 0.14 || areaFraction > 0.96) {
    return FULL_QUAD.map(p => [p[0], p[1]]);
  }
  const polyArea = Math.abs(
    (bestTL[0] * bestTR[1] - bestTR[0] * bestTL[1]) +
    (bestTR[0] * bestBR[1] - bestBR[0] * bestTR[1]) +
    (bestBR[0] * bestBL[1] - bestBL[0] * bestBR[1]) +
    (bestBL[0] * bestTL[1] - bestTL[0] * bestBL[1])
  ) * 0.5;
  if (polyArea < 0.12) return FULL_QUAD.map(p => [p[0], p[1]]);

  return [bestTL, bestTR, bestBR, bestBL];
}

/**
 * Solves an 8x8 linear system A * h = b for the 3x3 projective homography matrix H (with h8 = 1)
 * mapping destination rectangle corners -> source quad corners.
 */
export function solveHomography(
  dstW: number,
  dstH: number,
  srcPts: [number, number][]
): Float64Array {
  const dstPts: [number, number][] = [
    [0, 0],
    [dstW - 1, 0],
    [dstW - 1, dstH - 1],
    [0, dstH - 1],
  ];
  const A: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const [u, v] = dstPts[i];
    const [x, y] = srcPts[i];
    A.push([u, v, 1, 0, 0, 0, -u * x, -v * x]);
    b.push(x);
    A.push([0, 0, 0, u, v, 1, -u * y, -v * y]);
    b.push(y);
  }

  // Gaussian elimination with partial pivoting
  const n = 8;
  for (let col = 0; col < n; col++) {
    let pivot = col;
    let maxVal = Math.abs(A[col][col]);
    for (let row = col + 1; row < n; row++) {
      const val = Math.abs(A[row][col]);
      if (val > maxVal) {
        maxVal = val;
        pivot = row;
      }
    }
    if (maxVal < 1e-11) {
      // Fallback affine scale
      return new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
    }
    if (pivot !== col) {
      [A[col], A[pivot]] = [A[pivot], A[col]];
      [b[col], b[pivot]] = [b[pivot], b[col]];
    }
    const diag = A[col][col];
    for (let j = col; j < n; j++) A[col][j] /= diag;
    b[col] /= diag;

    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = A[row][col];
      if (factor === 0) continue;
      for (let j = col; j < n; j++) A[row][j] -= factor * A[col][j];
      b[row] -= factor * b[col];
    }
  }

  return new Float64Array([b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7], 1]);
}

/**
 * Applies a 4-point projective perspective warp on ImageData with bilinear pixel interpolation.
 */
export function warpPerspectiveData(
  src: ImageData,
  quad: QuadPoint[],
  maxEdge = 2600,
  forcedAspect?: number
): { width: number; height: number; data: Uint8ClampedArray } {
  const sw = src.width;
  const sh = src.height;
  const pts: [number, number][] = quad.map(([nx, ny]) => [
    Math.max(0, Math.min(sw - 1, nx * (sw - 1))),
    Math.max(0, Math.min(sh - 1, ny * (sh - 1))),
  ]);

  const topW = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]);
  const botW = Math.hypot(pts[2][0] - pts[3][0], pts[2][1] - pts[3][1]);
  const leftH = Math.hypot(pts[3][0] - pts[0][0], pts[3][1] - pts[0][1]);
  const rightH = Math.hypot(pts[2][0] - pts[1][0], pts[2][1] - pts[1][1]);

  let rawW = Math.max(16, Math.round(Math.max(topW, botW)));
  let rawH = Math.max(16, Math.round(Math.max(leftH, rightH)));
  if (forcedAspect && forcedAspect > 0) {
    rawH = Math.max(16, Math.round(rawW / forcedAspect));
  }
  const [dstW, dstH] = boundedDimensions(rawW, rawH, maxEdge, 8_000_000);
  const H = solveHomography(dstW, dstH, pts);
  const out = new Uint8ClampedArray(dstW * dstH * 4);
  const sData = src.data;

  const h0 = H[0], h1 = H[1], h2 = H[2];
  const h3 = H[3], h4 = H[4], h5 = H[5];
  const h6 = H[6], h7 = H[7];

  for (let v = 0; v < dstH; v++) {
    const rowX = h1 * v + h2;
    const rowY = h4 * v + h5;
    const rowW = h7 * v + 1;
    let outIdx = v * dstW * 4;

    for (let u = 0; u < dstW; u++) {
      const denom = h6 * u + rowW;
      const invW = denom !== 0 ? 1 / denom : 1;
      const sx = Math.max(0, Math.min(sw - 1.001, (h0 * u + rowX) * invW));
      const sy = Math.max(0, Math.min(sh - 1.001, (h3 * u + rowY) * invW));

      const x0 = sx | 0;
      const y0 = sy | 0;
      const fx = sx - x0;
      const fy = sy - y0;
      const ifx = 1 - fx;
      const ify = 1 - fy;

      const w00 = ifx * ify;
      const w10 = fx * ify;
      const w01 = ifx * fy;
      const w11 = fx * fy;

      const i00 = (y0 * sw + x0) * 4;
      const i10 = i00 + 4;
      const i01 = i00 + sw * 4;
      const i11 = i01 + 4;

      out[outIdx] = sData[i00] * w00 + sData[i10] * w10 + sData[i01] * w01 + sData[i11] * w11;
      out[outIdx + 1] = sData[i00 + 1] * w00 + sData[i10 + 1] * w10 + sData[i01 + 1] * w01 + sData[i11 + 1] * w11;
      out[outIdx + 2] = sData[i00 + 2] * w00 + sData[i10 + 2] * w10 + sData[i01 + 2] * w01 + sData[i11 + 2] * w11;
      out[outIdx + 3] = 255;
      outIdx += 4;
    }
  }

  return { width: dstW, height: dstH, data: out };
}

/**
 * Applies CamScanner-grade enhancement filters in-place on RGBA pixel buffers using O(W*H)
 * integral-image illumination normalization and adaptive Sauvola/Bradley thresholding.
 */
export function applyScanFilterToPixels(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  filter: ScanFilter
) {
  if (filter === "original" || width < 2 || height < 2) return;

  if (filter === "color") {
    for (let i = 0; i < pixels.length; i += 4) {
      for (let c = 0; c < 3; c++) {
        const norm = pixels[i + c] / 255;
        // Gentle white-point lift & contrast S-curve
        const lifted = Math.min(1, Math.max(0, (norm - 0.08) / 0.86));
        const curved = lifted < 0.5
          ? 2 * lifted * lifted * 0.42 + lifted * 0.58
          : 1 - (2 * (1 - lifted) * (1 - lifted) * 0.42 + (1 - lifted) * 0.58);
        pixels[i + c] = Math.round(curved * 255);
      }
    }
    return;
  }

  // Build luminance integral image for O(1) local window mean lookup
  const count = width * height;
  const lum = new Uint8Array(count);
  for (let p = 0, i = 0; p < count; p++, i += 4) {
    lum[p] = (77 * pixels[i] + 150 * pixels[i + 1] + 29 * pixels[i + 2]) >> 8;
  }

  const stride = width + 1;
  const integral = new Float64Array(stride * (height + 1));
  for (let y = 1; y <= height; y++) {
    let rowSum = 0;
    const srcOff = (y - 1) * width;
    const dstOff = y * stride;
    const prevOff = (y - 1) * stride;
    for (let x = 1; x <= width; x++) {
      rowSum += lum[srcOff + x - 1];
      integral[dstOff + x] = integral[prevOff + x] + rowSum;
    }
  }

  const radius = Math.max(12, Math.round(Math.min(width, height) / (filter === "bw" ? 32 : 18)));

  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(height, y + radius + 1);
    const r0 = y0 * stride;
    const r1 = y1 * stride;

    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(width, x + radius + 1);
      const area = (x1 - x0) * (y1 - y0);
      const localMean = (integral[r1 + x1] - integral[r0 + x1] - integral[r1 + x0] + integral[r0 + x0]) / area;

      const p = y * width + x;
      const idx = p * 4;
      const L = lum[p];

      if (filter === "bw") {
        // Adaptive local threshold with smooth anti-aliased ink edge for receipts & crisp scans
        const thresh = Math.max(42, localMean * 0.885 - 4);
        const delta = L - thresh;
        const out = delta >= 8 ? 255 : delta <= -10 ? 0 : Math.round(((delta + 10) / 18) * 255);
        pixels[idx] = pixels[idx + 1] = pixels[idx + 2] = out;
      } else if (filter === "grayscale") {
        const bg = Math.max(48, localMean * 1.03);
        const clean = Math.min(255, (L / bg) * 248);
        const stretched = clean > 230 ? 255 : Math.max(0, Math.round(((clean - 22) / 212) * 255));
        pixels[idx] = pixels[idx + 1] = pixels[idx + 2] = stretched;
      } else {
        // "auto": Magic Document Enhance — removes desk shadows while preserving ink color!
        const bg = Math.max(48, localMean * 1.025);
        const gain = 248 / bg;
        const paperMask = L > localMean * 0.935 && localMean > 90;
        if (paperMask) {
          // Gently whiten uneven paper background while keeping bright colored highlights soft
          for (let c = 0; c < 3; c++) {
            const v = Math.min(255, pixels[idx + c] * gain);
            pixels[idx + c] = Math.round(v * 0.35 + 255 * 0.65);
          }
        } else {
          for (let c = 0; c < 3; c++) {
            const v = Math.min(255, pixels[idx + c] * gain);
            pixels[idx + c] = Math.max(0, Math.min(255, Math.round(((v - 18) / 224) * 255)));
          }
        }
      }
    }
  }
}

function rotateCanvas90(source: HTMLCanvasElement, degreesClock: number): HTMLCanvasElement {
  const angle = ((degreesClock % 360) + 360) % 360;
  if (angle === 0) return source;
  const sideways = angle === 90 || angle === 270;
  const { canvas, context } = makeCanvas(sideways ? source.height : source.width, sideways ? source.width : source.height);
  context.save();
  context.translate(canvas.width / 2, canvas.height / 2);
  context.rotate((angle * Math.PI) / 180);
  context.drawImage(source, -source.width / 2, -source.height / 2);
  context.restore();
  source.width = 1;
  return canvas;
}

/**
 * Splits a two-page book spread down the spine percentage (30..70) into two sequential pages,
 * compensating for center-spine gutter shadow along the inner seam.
 */
export function splitBookSpreadCanvas(
  spread: HTMLCanvasElement,
  spinePercent = 50,
  rtl = false
): [HTMLCanvasElement, HTMLCanvasElement] {
  const ratio = Math.min(0.7, Math.max(0.3, spinePercent / 100));
  const splitX = Math.max(16, Math.min(spread.width - 16, Math.round(spread.width * ratio)));
  const leftW = splitX;
  const rightW = spread.width - splitX;
  const h = spread.height;

  const left = makeCanvas(leftW, h);
  left.context.drawImage(spread, 0, 0, leftW, h, 0, 0, leftW, h);
  // Subtle white feathering over the inner 1.5% spine shadow
  const gutterL = Math.max(4, Math.round(leftW * 0.025));
  const gradL = left.context.createLinearGradient(leftW - gutterL, 0, leftW, 0);
  gradL.addColorStop(0, "rgba(255,255,255,0)");
  gradL.addColorStop(1, "rgba(255,255,255,0.45)");
  left.context.fillStyle = gradL;
  left.context.fillRect(leftW - gutterL, 0, gutterL, h);

  const right = makeCanvas(rightW, h);
  right.context.drawImage(spread, splitX, 0, rightW, h, 0, 0, rightW, h);
  const gutterR = Math.max(4, Math.round(rightW * 0.025));
  const gradR = right.context.createLinearGradient(0, 0, gutterR, 0);
  gradR.addColorStop(0, "rgba(255,255,255,0.45)");
  gradR.addColorStop(1, "rgba(255,255,255,0)");
  right.context.fillStyle = gradR;
  right.context.fillRect(0, 0, gutterR, h);

  return rtl ? [right.canvas, left.canvas] : [left.canvas, right.canvas];
}

export async function processScannedCanvas(
  file: File,
  quad: QuadPoint[] | undefined,
  rotation: number,
  filter: ScanFilter,
  maxEdge = 2400,
  forcedAspect?: number
): Promise<HTMLCanvasElement> {
  const decoded = await decodeImage(file);
  try {
    const [w, h] = boundedDimensions(decoded.width, decoded.height, maxEdge, 7_500_000);
    const base = makeCanvas(w, h);
    base.context.fillStyle = "#ffffff";
    base.context.fillRect(0, 0, w, h);
    base.context.drawImage(decoded.source, 0, 0, w, h);

    let activeCanvas = base.canvas;
    const srcImageData = base.context.getImageData(0, 0, w, h);
    const effectiveQuad = quad && quad.length === 4 ? quad : estimateDocumentQuad(srcImageData);

    if (!isFullQuad(effectiveQuad) || forcedAspect) {
      const warped = warpPerspectiveData(srcImageData, effectiveQuad, maxEdge, forcedAspect);
      base.canvas.width = 1;
      const dst = makeCanvas(warped.width, warped.height);
      applyScanFilterToPixels(warped.data, warped.width, warped.height, filter);
      dst.context.putImageData(new ImageData(warped.data, warped.width, warped.height), 0, 0);
      activeCanvas = dst.canvas;
    } else if (filter !== "original") {
      applyScanFilterToPixels(srcImageData.data, w, h, filter);
      base.context.putImageData(srcImageData, 0, 0);
    }

    if (rotation) {
      activeCanvas = rotateCanvas90(activeCanvas, rotation);
    }
    return activeCanvas;
  } finally {
    decoded.close();
  }
}

const PAPER_POINTS: Record<string, [number, number]> = {
  a4: [595.28, 841.89],
  letter: [612, 792],
  a5: [419.53, 595.28],
  legal: [612, 1008],
};

async function canvasesToPdfBlob(
  canvases: HTMLCanvasElement[],
  settings: Settings,
  quality: number,
  signal: AbortSignal
): Promise<Blob> {
  const { PDFDocument } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  const margin = integer(settings.margin || "24", "Page margin", 0, 72);

  for (const pageCanvas of canvases) {
    signal.throwIfAborted();
    const jpg = await encode(pageCanvas, "image/jpeg", quality);
    const embedded = await pdf.embedJpg(await jpg.arrayBuffer());
    let pageW: number, pageH: number;
    if (settings.pageSize === "photo") {
      const scale = Math.min(1, 900 / Math.max(pageCanvas.width, pageCanvas.height));
      pageW = pageCanvas.width * scale + margin * 2;
      pageH = pageCanvas.height * scale + margin * 2;
    } else {
      const [pw, ph] = PAPER_POINTS[settings.pageSize] || PAPER_POINTS.a4;
      const landscape =
        settings.orientation === "landscape" ||
        (settings.orientation === "auto" && pageCanvas.width > pageCanvas.height);
      [pageW, pageH] = landscape ? [ph, pw] : [pw, ph];
    }
    const page = pdf.addPage([pageW, pageH]);
    const availW = Math.max(36, pageW - margin * 2);
    const availH = Math.max(36, pageH - margin * 2);
    const fit = embedded.scaleToFit(availW, availH);
    page.drawImage(embedded, {
      x: margin + (availW - fit.width) / 2,
      y: margin + (availH - fit.height) / 2,
      width: fit.width,
      height: fit.height,
    });
  }
  return savePdf(pdf);
}

/**
 * Multi-Page Smart Document Scanner (supports Document, Book Spine Split, and Receipt modes),
 * outputting either a multi-page PDF (with optional target KB compression) or enhanced JPEGs.
 */
export async function runDocumentScanner(
  entries: Entry[],
  settings: Settings,
  progress: (message: string) => void,
  signal: AbortSignal
): Promise<Output[]> {
  const limit = Math.min(40, Math.max(1, Number(settings.scanPageLimit) || 20));
  const selectedEntries = entries.slice(0, limit);
  const defaultFilter: ScanFilter =
    settings.scanMode === "receipt" && settings.scanFilter === "auto"
      ? "bw"
      : (settings.scanFilter as ScanFilter) || "auto";
  const spine = Math.min(70, Math.max(30, Number(settings.bookSpine) || 50));

  const pageCanvases: HTMLCanvasElement[] = [];
  try {
    for (let i = 0; i < selectedEntries.length; i++) {
      signal.throwIfAborted();
      const entry = selectedEntries[i];
      progress(`Scanning & enhancing page ${i + 1} of ${selectedEntries.length}…`);
      const edit = settings.imagePageEdits?.[entry.id];
      const quad = settings.scanQuads?.[entry.id];
      const filter = edit?.filter || defaultFilter;
      const rotation = edit?.rotation || 0;

      const cleaned = await processScannedCanvas(entry.file, quad, rotation, filter, 2400);
      if (settings.scanMode === "book") {
        const [firstHalf, secondHalf] = splitBookSpreadCanvas(cleaned, spine, Boolean(settings.bookRtl));
        cleaned.width = 1;
        pageCanvases.push(firstHalf, secondHalf);
      } else {
        pageCanvases.push(cleaned);
      }
      await new Promise(resolve => setTimeout(resolve, 0));
    }

    signal.throwIfAborted();
    const baseStem = safeName(
      settings.filename.trim().replace(/\.(pdf|jpe?g)$/i, ""),
      settings.scanMode === "receipt" ? "scanned-receipt" : settings.scanMode === "book" ? "scanned-book" : "scanned-document"
    );

    if (settings.scanOutput === "jpeg") {
      const items: Output[] = [];
      for (let i = 0; i < pageCanvases.length; i++) {
        signal.throwIfAborted();
        const c = pageCanvases[i];
        const blob = await encode(c, "image/jpeg", 0.9);
        items.push({
          name: `${baseStem}-page-${String(i + 1).padStart(2, "0")}.jpg`,
          blob,
          detail: `${c.width} × ${c.height} px · ${defaultFilter.toUpperCase()}`,
        });
      }
      return items;
    }

    const targetKB = settings.targetPdfKB?.trim()
      ? integer(settings.targetPdfKB, "Target size", 20, 80_000) * 1000
      : null;

    let bestBlob = await canvasesToPdfBlob(pageCanvases, settings, 0.88, signal);
    if (targetKB && bestBlob.size > targetKB) {
      for (const q of [0.72, 0.56, 0.4]) {
        signal.throwIfAborted();
        progress("Fitting PDF within requested size limit…");
        const candidate = await canvasesToPdfBlob(pageCanvases, settings, q, signal);
        if (candidate.size < bestBlob.size) bestBlob = candidate;
        if (bestBlob.size <= targetKB) break;
      }
    }

    // Also attach a preview thumbnail JPEG as originalBytes reference if single page
    const inputBytes = selectedEntries.reduce((s, e) => s + e.file.size, 0);
    return [{
      name: `${baseStem}.pdf`,
      blob: bestBlob,
      originalBytes: inputBytes,
      detail: `${pageCanvases.length} ${pageCanvases.length === 1 ? "page" : "pages"} · ${
        settings.scanMode === "book" ? "Book spine split" : settings.scanMode === "receipt" ? "Receipt B&W" : "Enhanced scan"
      }`,
      warning: targetKB && bestBlob.size > targetKB
        ? `Smallest clean copy is ${Math.ceil(bestBlob.size / 1000)} KB (above ${settings.targetPdfKB} KB).`
        : undefined,
    }];
  } finally {
    for (const c of pageCanvases) c.width = 1;
  }
}

function todayDateLabel() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * Dual-Side ID Card (ISO/IEC 7810 ID-1: 85.60 × 53.98 mm) & Passport (TD3: 125 × 88 mm)
 * single-sheet layout engine with optional diagonal verification watermark.
 */
export async function runIdCardScanner(
  entries: Entry[],
  settings: Settings,
  progress: (message: string) => void,
  signal: AbortSignal
): Promise<Output> {
  if (!entries.length) throw new Error("Capture or choose the front of your ID card or passport.");
  const sides = entries.slice(0, 2);
  const isPassport = settings.idCardType === "passport";
  // Physical dimensions in PDF points (1 mm = 72 / 25.4 pt = 2.83464567 pt)
  const trueWidthPt = isPassport ? 354.33 : 242.65;
  const trueHeightPt = isPassport ? 249.45 : 153.01;
  const cardAspect = trueWidthPt / trueHeightPt;
  const scaleFactor = settings.idScale === "large" ? 1.28 : 1.0;

  const [pageW, pageH] = PAPER_POINTS[settings.pageSize] || PAPER_POINTS.a4;
  const filter = (settings.scanFilter as ScanFilter) || "auto";

  const canvases: HTMLCanvasElement[] = [];
  try {
    for (let i = 0; i < sides.length; i++) {
      signal.throwIfAborted();
      progress(`Aligning ${i === 0 ? "front" : "back"} side…`);
      const entry = sides[i];
      const edit = settings.imagePageEdits?.[entry.id];
      const quad = settings.scanQuads?.[entry.id];
      const cardCanvas = await processScannedCanvas(
        entry.file,
        quad,
        edit?.rotation || 0,
        edit?.filter || filter,
        1800,
        quad && !isFullQuad(quad) ? cardAspect : undefined
      );
      canvases.push(cardCanvas);
    }

    signal.throwIfAborted();
    const { PDFDocument, StandardFonts, degrees, rgb } = await import("pdf-lib");
    const pdf = await PDFDocument.create();
    const page = pdf.addPage([pageW, pageH]);
    const font = await pdf.embedFont(StandardFonts.HelveticaBold);

    const sideBySide = settings.idLayout === "side-by-side" && canvases.length === 2;
    const margin = 36;
    const gap = 28;

    let boxW = trueWidthPt * scaleFactor;
    let boxH = trueHeightPt * scaleFactor;

    if (sideBySide) {
      const maxEachW = (pageW - margin * 2 - gap) / 2;
      if (boxW > maxEachW) {
        const shrink = maxEachW / boxW;
        boxW *= shrink;
        boxH *= shrink;
      }
    } else {
      const maxTotalH = (pageH - margin * 2 - gap * (canvases.length - 1)) / canvases.length;
      if (boxH > maxTotalH) {
        const shrink = maxTotalH / boxH;
        boxW *= shrink;
        boxH *= shrink;
      }
    }

    for (let i = 0; i < canvases.length; i++) {
      const c = canvases[i];
      const jpg = await encode(c, "image/jpeg", 0.92);
      const img = await pdf.embedJpg(await jpg.arrayBuffer());

      let x: number, y: number;
      if (sideBySide) {
        const totalW = boxW * 2 + gap;
        x = (pageW - totalW) / 2 + i * (boxW + gap);
        y = (pageH - boxH) / 2;
      } else if (canvases.length === 1) {
        x = (pageW - boxW) / 2;
        y = (pageH - boxH) / 2 + 30;
      } else {
        const totalH = boxH * 2 + gap;
        x = (pageW - boxW) / 2;
        const topStart = (pageH + totalH) / 2;
        y = i === 0 ? topStart - boxH : topStart - boxH * 2 - gap;
      }

      // Subtle card frame border
      page.drawRectangle({
        x: x - 2,
        y: y - 2,
        width: boxW + 4,
        height: boxH + 4,
        borderColor: rgb(0.82, 0.8, 0.88),
        borderWidth: 0.75,
        color: rgb(1, 1, 1),
      });

      const fit = img.scaleToFit(boxW, boxH);
      page.drawImage(img, {
        x: x + (boxW - fit.width) / 2,
        y: y + (boxH - fit.height) / 2,
        width: fit.width,
        height: fit.height,
      });

      // Subtle Front / Back caption above each card
      if (canvases.length === 2) {
        page.drawText(i === 0 ? "FRONT" : "BACK", {
          x,
          y: y + boxH + 6,
          size: 8,
          font,
          color: rgb(0.45, 0.42, 0.54),
        });
      }

      // Optional one-tap diagonal privacy watermark across each card
      if (settings.idWatermark) {
        const mark = (settings.idWatermarkText?.trim() || `For Verification Only — ${todayDateLabel()}`).slice(0, 80);
        const fontSize = Math.max(9, Math.min(13, (boxW * 0.78) / Math.max(12, mark.length * 0.52)));
        const textW = font.widthOfTextAtSize(mark, fontSize);
        const angleRad = (18 * Math.PI) / 180;
        const cx = x + boxW / 2 - (textW * Math.cos(angleRad)) / 2;
        const cy = y + boxH / 2 - (textW * Math.sin(angleRad)) / 2;
        page.drawText(mark, {
          x: cx,
          y: cy,
          size: fontSize,
          font,
          rotate: degrees(18),
          color: rgb(0.24, 0.15, 0.46),
          opacity: 0.28,
        });
      }
    }

    const blob = await savePdf(pdf);
    const outName = safeName(
      settings.filename.trim().replace(/\.pdf$/i, ""),
      isPassport ? "passport-scan" : "id-card-sheet"
    ) + ".pdf";

    return {
      name: outName,
      blob,
      detail: `${canvases.length === 2 ? "Front & Back" : "Single side"} · ${(settings.pageSize || "a4").toUpperCase()} ${
        settings.idScale === "true" ? "True-Scale" : "Large"
      }${settings.idWatermark ? " · Watermarked" : ""}`,
      facts: [
        ["Card standard", isPassport ? "Passport TD3 (125 × 88 mm)" : "ID-1 / CNIC (85.6 × 54 mm)"],
        ["Sides placed", String(canvases.length)],
        ["Privacy watermark", settings.idWatermark ? "Applied" : "Off"],
      ],
    };
  } finally {
    for (const c of canvases) c.width = 1;
  }
}
