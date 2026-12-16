// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {describeFiles, mentionedType} from "../src/lib/pie-files.js";
import {kindOf} from "../src/lib/file-utils.ts";

test("Declared formats give Pie context without fabricating an attachment", () => {
  for (const input of ["I have a PDF","application/pdf","invoice.pdf",".pdf"]) {
    const t = mentionedType(input);
    assert.equal(t.kind,"pdf");
    assert.equal(t.attached,false);
    assert.equal(t.slug,"organize-pdf");
  }
  assert.equal(mentionedType("Is WebP smaller than PNG?"),null);
  assert.equal(mentionedType(".svg").slug,"check-file");
});

test("Selected metadata excludes names and contents and checks the real header", async () => {
  const pdf = new File(["%PDF-1.7\nprivate text"],"personal-name.pdf",{type:"application/pdf"});
  const t = await describeFiles([pdf,pdf],kindOf);
  assert.equal(t.slug,"merge-pdf");
  assert.equal(t.attached,true);
  assert.doesNotMatch(t.facts,/personal-name|private text/);
  const jpeg = new File([new Uint8Array([255,216,255,224])],"test.png",{type:"image/png"});
  const conflict = await describeFiles([jpeg],kindOf);
  assert.equal(conflict.slug,"check-file");
  assert.match(conflict.facts,/header JPEG/);
  assert.equal((await describeFiles([new File(["hello"],"data",{type:"text/plain"})],kindOf)).kind,"text");
});

test("Mixed batches use ZIP and Office documents retain their reported format", async () => {
  const doc = new File([new Uint8Array([80,75,3,4])],"report.docx");
  const pdf = new File(["%PDF-1.6"],"report.pdf");
  assert.equal((await describeFiles([doc],kindOf)).conflict,false);
  assert.equal((await describeFiles([pdf,doc],kindOf)).slug,"create-zip");
});
