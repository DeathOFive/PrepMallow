// Copyright (C) 2026 Saaim Sohail
// SPDX-License-Identifier: GPL-3.0-only
import { decodeImage, boundedDimensions, makeCanvas, encode } from "./images";
import { stemOf, type Output } from "./file-utils";
import { recognizeTextWithNativeBridge, type NativeOcrResult, type OcrBlock } from "../android-bridge";

export async function recognizeDetailed(file: File, signal: AbortSignal): Promise<NativeOcrResult> {
  signal.throwIfAborted();
  const image = await decodeImage(file);
  let input: Blob;
  let rasterW = 1;
  let rasterH = 1;
  try {
    signal.throwIfAborted();
    const [w, h] = boundedDimensions(image.width, image.height, 3000, 4_000_000);
    rasterW = w;
    rasterH = h;
    const { canvas, context } = makeCanvas(w, h);
    try {
      context.fillStyle = "#fff";
      context.fillRect(0, 0, w, h);
      context.drawImage(image.source, 0, 0, w, h);
      input = await encode(canvas, "image/png");
    } finally {
      canvas.width = canvas.height = 1;
    }
  } finally {
    image.close();
  }

  signal.throwIfAborted();
  // Progressive enhancement: try on-device Android ML Kit Text Recognition first
  const nativeOcr = await recognizeTextWithNativeBridge(input);
  signal.throwIfAborted();
  if (nativeOcr && nativeOcr.text.trim()) {
    return nativeOcr;
  }

  // Offline Web / AOSP fallback: bundled local Tesseract WASM worker
  const buffer = await input.arrayBuffer();
  signal.throwIfAborted();
  const worker = new Worker(new URL("ocr/ocr-worker.js", document.baseURI));
  let cleanup: (() => void) | undefined;
  try {
    const text = await new Promise<string>((resolve, reject) => {
      const abort = () => reject(signal.reason);
      const timeout = setTimeout(() => reject(new Error("Recognition timed out. Crop the image and try again.")), 90_000);
      signal.addEventListener("abort", abort, { once: true });
      cleanup = () => { clearTimeout(timeout); signal.removeEventListener("abort", abort); };
      worker.onerror = () => reject(new Error("Could not start the local OCR engine."));
      worker.onmessage = ({ data }) => (data.error ? reject(new Error(data.error)) : resolve(data.text));
      worker.postMessage(buffer, [buffer]);
    });

    const lines = text.split(/\n+/).map(l => l.trim()).filter(Boolean);
    const blocks: OcrBlock[] = lines.map((line, idx) => {
      const top = Math.min(0.92, 0.06 + (idx / Math.max(1, lines.length)) * 0.86);
      const bottom = Math.min(0.97, top + 0.82 / Math.max(4, lines.length));
      return { text: line, left: 0.06, top, right: 0.94, bottom };
    });

    return { text, width: rasterW, height: rasterH, blocks };
  } finally {
    cleanup?.();
    worker.terminate();
  }
}

export async function recognize(file: File, signal: AbortSignal): Promise<string> {
  const detailed = await recognizeDetailed(file, signal);
  return detailed.text;
}

export async function readImageText(file: File, signal: AbortSignal): Promise<Output> {
  const text = await recognize(file, signal);
  if (!text.trim()) throw new Error("No English text was recognized. Try a clearer crop.");
  return {
    name: stemOf(file) + "-text.txt",
    blob: new Blob([text], { type: "text/plain;charset=utf-8" }),
    textPreview: true,
    warning: "Review the recognized text before using it.",
  };
}
