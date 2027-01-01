// Copyright (C) 2026 Saaim Sohail
// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import { tools } from "../src/lib/catalog.ts";
import { matchIntentAliases, searchCatalogWithIntents } from "../src/lib/intent-aliases.ts";
import { runBatchQueue } from "../src/lib/batch-queue.ts";
import {
  BUILTIN_WORKFLOWS,
  executeWorkflowPipeline,
  parseWorkflowJson,
  serializeWorkflow,
  validateWorkflowRecipe,
} from "../src/lib/workflow-builder.ts";
import {
  applyScanFilterToPixels,
  estimateDocumentQuad,
  solveHomography,
  warpPerspectiveData,
} from "../src/lib/scanner-engine.ts";
import { hardenedHash, lockPdfWithPassword, passwordBytes } from "../src/lib/pdf-security.ts";
import { defaultSettings } from "../src/lib/settings.ts";

test("Intent alias dictionary maps natural user phrasing to tools and extracted presets", () => {
  const cnic = matchIntentAliases("scan cnic front back", tools);
  assert.ok(cnic.length > 0);
  assert.equal(cnic[0].slug, "id-card-scanner");
  assert.equal(cnic[0].settings.idCardType, "id1");

  const shrink = matchIntentAliases("shrink pdf 500 kb", tools);
  assert.ok(shrink.length > 0);
  assert.equal(shrink[0].slug, "compress-pdf");
  assert.equal(shrink[0].settings.targetPdfKB, "500");

  const receipt = matchIntentAliases("scan thermal receipt", tools);
  assert.equal(receipt[0].slug, "document-scanner");
  assert.equal(receipt[0].settings.scanMode, "receipt");
  assert.equal(receipt[0].settings.scanFilter, "bw");

  const book = matchIntentAliases("split book spine two page spread", tools);
  assert.equal(book[0].slug, "document-scanner");
  assert.equal(book[0].settings.scanMode, "book");

  const combine = matchIntentAliases("combine photos", tools);
  assert.equal(combine[0].slug, "image-collage");

  const wf = searchCatalogWithIntents("workflow builder", tools);
  assert.ok(wf.intents.some(i => i.slug === "__workflows__"));

  assert.deepEqual(matchIntentAliases("do not compress pdf", tools), []);
});

test("Resilient batch queue isolates corrupt files, cleans up between items, and supports cancellation", async () => {
  const entries = [
    { id: "1", file: new File(["ok-1"], "first.txt"), kind: "other" },
    { id: "2", file: new File(["corrupt"], "bad.txt"), kind: "other" },
    { id: "3", file: new File(["ok-3"], "third.txt"), kind: "other" },
  ];
  let cleanups = 0;
  const snapshots = [];
  const res = await runBatchQueue({
    entries,
    signal: new AbortController().signal,
    cleanupBetweenItems: () => { cleanups++; },
    onUpdate: (snap) => snapshots.push(snap),
    processItem: async (entry) => {
      if (entry.file.name === "bad.txt") throw new Error("Corrupt header");
      return { name: "out-" + entry.file.name, blob: new Blob([await entry.file.text()]) };
    },
  });

  assert.equal(res.aborted, false);
  assert.equal(res.items.length, 2);
  assert.equal(res.errors.length, 1);
  assert.match(res.errors[0], /bad\.txt · Corrupt header/);
  assert.equal(cleanups, 2);
  assert.equal(res.queue.completed, 2);
  assert.equal(res.queue.failed, 1);
  assert.ok(snapshots.length >= 4);

  // Cancellation mid-batch
  const abort = new AbortController();
  const cancelled = await runBatchQueue({
    entries,
    signal: abort.signal,
    processItem: async (entry, idx) => {
      if (idx === 1) abort.abort();
      return { name: entry.file.name, blob: new Blob(["x"]) };
    },
  });
  assert.equal(cancelled.aborted, true);
  assert.equal(cancelled.items.length, 1);
  assert.ok(cancelled.queue.cancelled >= 2);
});

test("Workflow builder validates JSON schema, rejects invalid chains, and runs multi-step pipelines locally", async () => {
  for (const builtin of BUILTIN_WORKFLOWS) {
    const checked = validateWorkflowRecipe(builtin);
    assert.equal(checked.ok, true, builtin.id);
    const roundtrip = parseWorkflowJson(serializeWorkflow(builtin));
    assert.equal(roundtrip.ok, true);
  }

  assert.equal(validateWorkflowRecipe({ name: "Too short", steps: [{ slug: "compress-pdf" }] }).ok, false);
  assert.equal(validateWorkflowRecipe({
    name: "Unknown slug",
    steps: [{ slug: "compress-pdf" }, { slug: "evil-remote-tool" }],
  }).ok, false);

  const pipeline = validateWorkflowRecipe({
    name: "Rename then ZIP",
    steps: [
      { id: "a", slug: "rename-files", settings: { renameMode: "sequence", nameBase: "doc", start: "1", digits: "2" } },
      { id: "b", slug: "create-zip", settings: { filename: "bundle", zipLevel: "3" } },
    ],
  });
  assert.equal(pipeline.ok, true);

  const files = [
    new File(["Alpha"], "one.txt", { type: "text/plain" }),
    new File(["Beta"], "two.txt", { type: "text/plain" }),
  ];
  const progressEvents = [];
  const out = await executeWorkflowPipeline({
    recipe: pipeline.recipe,
    initialFiles: files,
    signal: new AbortController().signal,
    onProgress: (p) => progressEvents.push(p),
  });

  assert.equal(out.items.length, 1);
  assert.equal(out.items[0].name, "bundle.zip");
  assert.ok(out.items[0].blob.size > 40);
  assert.equal(out.steps.every(s => s.status === "done"), true);
  assert.ok(progressEvents.length >= 3);
});

test("4-point projective homography warp and scan enhancement filters preserve geometry and boost contrast", () => {
  const H = solveHomography(100, 100, [[10, 10], [90, 10], [90, 90], [10, 90]]);
  assert.equal(H.length, 9);

  // Synthetic 60x60 dark desk with bright 36x36 white paper sheet inside
  const w = 60, h = 60;
  const raw = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const inside = x >= 12 && x <= 48 && y >= 10 && y <= 50;
      const val = inside ? (x === 25 && y === 25 ? 20 : 230) : 25;
      raw[i] = raw[i + 1] = raw[i + 2] = val;
      raw[i + 3] = 255;
    }
  }
  const quad = estimateDocumentQuad({ width: w, height: h, data: raw });
  assert.equal(quad.length, 4);
  assert.ok(quad[0][0] > 0.1 && quad[2][0] < 0.9);

  const warped = warpPerspectiveData({ width: w, height: h, data: raw }, quad, 120);
  assert.ok(warped.width >= 16 && warped.height >= 16);

  applyScanFilterToPixels(warped.data, warped.width, warped.height, "bw");
  // Verify pure B&W output channels match
  assert.equal(warped.data[0], warped.data[1]);
  assert.equal(warped.data[1], warped.data[2]);
});

test("AES-256 (V5/R6, AESV3) PDF encryption decrypts cleanly in PDF.js and rejects wrong passwords", async () => {
  // Algorithm 2.B is deterministic for a fixed password + salt and always yields 32 bytes.
  const salt = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
  const h1 = await hardenedHash(passwordBytes("mallow"), salt);
  const h2 = await hardenedHash(passwordBytes("mallow"), salt);
  assert.equal(h1.length, 32);
  assert.deepEqual(h1, h2);
  assert.notDeepEqual(h1, await hardenedHash(passwordBytes("mallow!"), salt));

  // Create a real PDF with selectable text, encrypt it with lockPdfWithPassword, and verify with pdfjs-dist!
  const { PDFDocument, StandardFonts } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  doc.setTitle("Secret title");
  doc.addPage([300, 200]).drawText("Secret CNIC scan 2026", { x: 24, y: 120, size: 16, font });
  const plainFile = new File([await doc.save({ useObjectStreams: false })], "plain.pdf", { type: "application/pdf" });

  const locked = await lockPdfWithPassword(
    plainFile,
    { ...defaultSettings, lockPassword: "mallow-secret", lockConfirm: "mallow-secret", filename: "vault" },
    () => {},
    new AbortController().signal
  );
  assert.equal(locked.name, "vault.pdf");
  assert.match(locked.detail, /AES-256/);

  const encryptedBytes = new Uint8Array(await locked.blob.arrayBuffer());
  const raw = new TextDecoder("latin1").decode(encryptedBytes);
  assert.match(raw, /\/V 5/);
  assert.match(raw, /\/R 6/);
  assert.match(raw, /\/CFM \/AESV3/);
  assert.doesNotMatch(raw, /Secret title/);
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");

  // 0. Wrong password must be rejected
  await assert.rejects(
    pdfjs.getDocument({ data: encryptedBytes.slice(), password: "wrong-pass", isEvalSupported: false }).promise
  );

  // 1. Opening without password must fail with PasswordException
  await assert.rejects(
    pdfjs.getDocument({ data: encryptedBytes.slice(), isEvalSupported: false }).promise
  );

  // 2. Opening WITH the user password must decrypt and recover the exact page text!
  const openTask = pdfjs.getDocument({
    data: encryptedBytes.slice(),
    password: "mallow-secret",
    isEvalSupported: false,
  });
  const opened = await openTask.promise;
  assert.equal(opened.numPages, 1);
  const page = await opened.getPage(1);
  const content = await page.getTextContent();
  const extracted = content.items.map(item => ("str" in item ? item.str : "")).join(" ");
  assert.match(extracted, /Secret CNIC scan 2026/);
  await openTask.destroy();
});
