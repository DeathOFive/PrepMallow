// Copyright (C) 2026 Saaim Sohail
// SPDX-License-Identifier: GPL-3.0-only
import { decodeImage, boundedDimensions, makeCanvas, encode } from "./images";
import { stemOf, type Output } from "./file-utils";

export async function recognize(file: File, signal: AbortSignal): Promise<string> {
  signal.throwIfAborted();
  const image = await decodeImage(file);
  let input: Blob;
  try {
    signal.throwIfAborted();
    const [w, h] = boundedDimensions(image.width, image.height, 3000, 4_000_000);
    const { canvas, context } = makeCanvas(w, h);
    try {
      context.fillStyle = "#fff";
      context.fillRect(0, 0, w, h);
      context.drawImage(image.source, 0, 0, w, h);
      input = await encode(canvas, "image/png");
    } finally { canvas.width = canvas.height = 1; }
  } finally { image.close(); }
  const buffer = await input.arrayBuffer();
  signal.throwIfAborted();
  const worker = new Worker(new URL("ocr/ocr-worker.js", document.baseURI));
  let cleanup: (() => void) | undefined;
  try {
    return await new Promise<string>((resolve, reject) => {
      const abort = () => reject(signal.reason);
      const timeout = setTimeout(() => reject(new Error("Recognition timed out. Crop the image and try again.")), 90_000);
      signal.addEventListener("abort", abort, { once: true });
      cleanup = () => { clearTimeout(timeout); signal.removeEventListener("abort", abort); };
      worker.onerror = () => reject(new Error("Could not start the local OCR engine."));
      worker.onmessage = ({ data }) => data.error ? reject(new Error(data.error)) : resolve(data.text);
      worker.postMessage(buffer, [buffer]);
    });
  } finally { cleanup?.(); worker.terminate(); }
}
export async function readImageText(file: File, signal: AbortSignal): Promise<Output> {
  const text = await recognize(file, signal);
  if (!text) throw new Error("No English text was recognized. Try a clearer crop.");
  return { name: stemOf(file) + "-text.txt", blob: new Blob([text], { type: "text/plain;charset=utf-8" }),
    textPreview: true, warning: "Review the recognized text before using it." };
}
