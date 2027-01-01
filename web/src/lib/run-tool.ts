/* Copyright (C) 2026 Saaim Sohail
 * SPDX-License-Identifier: GPL-3.0-only
 */
import { documentBySlug } from "./doc-catalog.js";
import { uniqueNames, safeName, nameParts, type Entry, type Output } from "./file-utils";
import { checkFile, renameFiles } from "./file-tools";
import { runBatchQueue, type BatchQueueSnapshot } from "./batch-queue";
import type { PageEdit, Settings } from "./settings";

export type RunResult = {
  items: Output[];
  errors: string[];
  queue?: BatchQueueSnapshot;
};

const singleResult = (item: Output): RunResult => ({ items: [item], errors: [] });
const multipleResults = (items: Output[]): RunResult => ({ items, errors: [] });

function nameResults(result: RunResult) {
  const names = uniqueNames(result.items.map(item => item.name));
  result.items.forEach((item, index) => { item.name = names[index]; });
  return result;
}

export async function runTool(
  slug: string,
  entries: Entry[],
  settings: Settings,
  pages: PageEdit[],
  progress: (message: string) => void,
  signal: AbortSignal,
  archiveSelection: Parameters<typeof import("./archives").extractArchive>[1],
  onQueueUpdate?: (snapshot: BatchQueueSnapshot) => void
): Promise<RunResult> {
  if (!entries.length) throw new Error("Choose a file to get started.");
  signal.throwIfAborted();
  const first = entries[0].file;

  if (documentBySlug.has(slug)) {
    const { runDocument } = await import("./document-tools.js");
    return singleResult(await runDocument(slug, entries, settings, progress, signal));
  }

  switch (slug) {
    case "document-scanner": {
      const { runDocumentScanner } = await import("./scanner-engine");
      return nameResults(multipleResults(await runDocumentScanner(entries, settings, progress, signal)));
    }
    case "id-card-scanner": {
      const { runIdCardScanner } = await import("./scanner-engine");
      return singleResult(await runIdCardScanner(entries, settings, progress, signal));
    }
    case "searchable-pdf": {
      const { buildSearchablePdf } = await import("./searchable-pdf");
      return nameResults(multipleResults(await buildSearchablePdf(entries, settings, progress, signal)));
    }
    case "sign-stamp-pdf": {
      const { signAndStampPdf } = await import("./sign-stamp");
      return singleResult(await signAndStampPdf(first, settings, progress, signal));
    }
    case "pdf-lock": {
      const { lockPdfWithPassword } = await import("./pdf-security");
      return singleResult(await lockPdfWithPassword(first, settings, progress, signal));
    }
    case "image-ocr":
      progress("Reading printed English on your device");
      return singleResult(await (await import("./pie-ocr")).readImageText(first, signal));
    case "privacy-review":
      return singleResult(await (await import("./pie-review")).reviewFile(entries[0], settings, progress, signal));
    case "image-collage":
      return singleResult(await (await import("./extra-tools")).makeCollage(entries, settings, progress, signal));
    case "number-pdf":
      return singleResult(await (await import("./extra-tools")).numberPdf(first, settings, progress, signal));
    case "images-to-pdf":
      return singleResult(await (await import("./pdf-edits")).photosToPdf(entries, settings, progress, signal));
    case "merge-pdf":
      return singleResult(await (await import("./pdf-edits")).mergePdfs(entries, settings, progress, signal));
    case "organize-pdf": {
      const { organizePdf } = await import("./pdfs");
      return singleResult(await organizePdf(first, pages, settings, signal));
    }
    case "pdf-to-images":
      return multipleResults(await (await import("./pdf-edits")).pdfToImages(first, settings, progress, signal));
    case "split-pdf":
      return nameResults(multipleResults(await (await import("./pdf-edits")).splitPdf(first, settings, progress, signal)));
    case "extract-pdf-text":
      return multipleResults(await (await import("./pdf-edits")).extractPdfText(first, settings, progress, signal));
    case "rename-files":
      return multipleResults(renameFiles(entries, settings));
    case "create-zip":
      return singleResult(await (await import("./archives")).createArchive(entries, settings, progress, signal));
    case "open-zip":
      return nameResults(await (await import("./archives")).extractArchive(first, archiveSelection, progress, signal));
  }

  if (slug === "watermark-file" && !settings.watermark.trim()) {
    throw new Error("Enter some text for your watermark.");
  }

  const batch = await runBatchQueue({
    entries,
    signal,
    onUpdate: (snapshot) => {
      onQueueUpdate?.(snapshot);
      if (snapshot.activeIndex >= 0) {
        const active = snapshot.items[snapshot.activeIndex];
        progress(active?.message || `Processing file ${snapshot.activeIndex + 1} of ${snapshot.total}`);
      }
    },
    processItem: async (entry, index, itemProgress, itemSignal) => {
      let output: Output;
      if (slug === "verify-download") {
        output = await (await import("./verify-download")).verifyDownload(entry.file, settings.expectedDigest, itemSignal);
      } else if (slug === "smart-prep" || slug === "photo-workflow") {
        output = await (await import("./smart-prep")).prepareImage(entry.file, settings, itemSignal, slug === "photo-workflow");
        if (slug === "photo-workflow" && settings.workflowName.trim()) {
          output.name = safeName(settings.workflowName) + "-" + String(index + 1).padStart(2, "0") + nameParts(output.name)[1];
        }
      } else if (slug === "check-file") {
        output = await checkFile(entry, settings, itemSignal);
      } else if (slug === "compress-pdf") {
        output = await (await import("./pdf-edits")).compressPdf(entry.file, settings, itemProgress, itemSignal);
      } else if (slug === "watermark-file" && entry.kind === "pdf") {
        output = await (await import("./pdf-edits")).watermarkPdf(entry.file, settings, itemProgress, itemSignal);
      } else {
        output = await (await import("./image-edits")).runImageTool(slug, entry.file, settings, itemSignal);
      }
      if (!output.originalName && entries.length > 1) {
        output.originalName = entry.file.name;
      }
      return output;
    },
  });

  if (batch.aborted) {
    signal.throwIfAborted();
  }

  const result: RunResult = {
    items: batch.items,
    errors: batch.errors,
    queue: batch.queue,
  };

  if (slug === "photo-workflow" && settings.workflowZip && result.items.length && !result.errors.length) {
    nameResults(result);
    signal.throwIfAborted();
    progress("Packaging verified photos");
    const { packArchive } = await import("./archives");
    const blob = await packArchive(result.items, signal);
    signal.throwIfAborted();
    return singleResult({
      name: "prepmallow-ready.zip",
      blob,
      detail: result.items.length + " verified photos",
      facts: [
        ["Prepared files", String(result.items.length)],
        ["Verification", "Each image met its requested limits"],
      ],
    });
  }

  return slug === "check-file" || slug === "verify-download" ? result : nameResults(result);
}
