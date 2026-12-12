// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import { interpret, personalPatterns, signatureKind } from "../src/lib/pie-rules.js";
import { searchImage } from "../src/lib/smart-search.js";

test("English upload requests preserve units, size and codec", () => {
  assert.deepEqual(interpret("Make a WebP under 0.25 MB at 600×400"), {
    slug: "smart-prep", settings: { smartFormat: "image/webp", target: "250", compressWidth: "600", compressHeight: "400" }
  });
  for (const request of ["hello", "shrink under -5 KB", "compress to PNG", "fit at 8000x9000"]) assert.equal(interpret(request), null);
  assert.equal(interpret("Could you find the email addresses in this note?").slug, "privacy-review");
  assert.equal(interpret("copy the writing from my picture").slug, "image-ocr");
  assert.deepEqual(interpret("compress this PDF to 1 MB"), { slug: "compress-pdf", settings: { targetPdfKB: "1000" } });
  assert.equal(interpret("read text from a PDF").slug, "extract-pdf-text");
  assert.equal(interpret("do not compress this"), null);
  assert.equal(interpret("extract text from PDF").slug, "extract-pdf-text");
});
test("privacy check counts matches without returning personal values", () => {
  assert.deepEqual(personalPatterns("sample@example.org 12345-1234567-8 and 4111 1111 1111 1111"), [
    ["Email addresses",1], ["CNIC patterns",1], ["Possible payment cards",1],
  ]);
  assert.equal(personalPatterns("0000000000000000 or 4111-1111-1111-1112")[2][1], 0);
});
test("a closer decoded candidate wins within the byte limit", async () => {
  const result = await searchImage({ width: 1, height: 1, exact: true, limit: 10, formats: ["image/jpeg","image/webp"],
    signal: new AbortController().signal, render: () => ({
      encode: type => new Blob([type === "image/webp" ? "xx" : "x"], { type }),
      score: blob => blob.type === "image/webp" ? 1 : 5, close() {},
    }) });
  assert.equal(result.format, "image/webp");
});

test("file hints recognize headers and leave unknown formats undecided", () => {
  assert.equal(signatureKind(new TextEncoder().encode("%PDF-1.4")), "pdf");
  assert.equal(signatureKind(Uint8Array.of(80,75,3,4)), "zip");
  assert.equal(signatureKind(new TextEncoder().encode("plain text")), null);
});
