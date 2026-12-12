// Copyright (C) 2026 Saaim Sohail
// SPDX-License-Identifier: GPL-3.0-only
import { personalPatterns } from "./pie-rules";
import type { Entry, Output } from "./file-utils";
import type { Settings } from "./settings";

export async function reviewFile({ file, kind }: Entry, settings: Settings, progress: (message: string) => void, signal: AbortSignal): Promise<Output> {
  let text: string;
  let coverage: string;
  if (kind === "pdf") {
    const { extractPdfText } = await import("./pdf-edits");
    const [item] = await extractPdfText(file, { ...settings, textHeadings: false, textMode: "combined" }, progress, signal);
    text = await item.blob.text();
    coverage = "Selectable text only. " + (item.warning || "Images and metadata were skipped.");
  } else if (kind === "image") {
    progress("Reading English text on your device");
    text = await (await import("./pie-ocr")).recognize(file, signal);
    if (!text) throw new Error("No text was recognized. Review the image manually.");
    coverage = "Recognized English text only. Check the image and metadata separately.";
  } else {
    if (!/\.(txt|csv|md|json|log)$/i.test(file.name) && !file.type.startsWith("text/")) throw new Error("Choose a text file, PDF or supported image.");
    if (file.size > 2_000_000) throw new Error("Choose a text file under 2 MB.");
    text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
    coverage = "UTF-8 file text.";
  }
  signal.throwIfAborted();
  const counts = personalPatterns(text);
  return { name: file.name, verdict: "review", facts: counts.map(([label, count]) => [String(label), String(count)]),
    warning: coverage + " Pattern matches need a human review. Other personal details may be present." };
}
