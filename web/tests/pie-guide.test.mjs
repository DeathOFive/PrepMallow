// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {tools} from "../src/lib/catalog.ts";
import {makeGuide} from "../src/lib/pie-guide.js";
import {contextFor} from "../src/lib/pie-chat.js";
const ask=makeGuide(tools);
test("Every catalog entry has a working route and its published FAQ",()=>{
  for(const t of tools){
    assert.equal(ask(t.title).plan.slug,t.slug);
    assert.equal(ask(t.faq[0]).text,t.faq[1]);
    assert.ok(contextFor(tools,null).includes(t.title));
  }
});
test("Conversation preserves only compatible constraints",()=>{
  const first=ask("photo from 2 MB to 200 KB 600x600 as webp");
  assert.equal(first.plan.settings.target,"200");
  const next=ask("what about 150 KB instead?",first);
  assert.deepEqual(next.plan.settings,{target:"150",compressWidth:"600",compressHeight:"600",smartFormat:"image/webp"});
  assert.deepEqual(ask("compress PDF to 1 MB",next).plan,{slug:"compress-pdf",settings:{targetPdfKB:"1000"}});
  assert.equal(ask("pdf",ask("shrink it")).plan.slug,"compress-pdf");
});
test("Paraphrases, ambiguity, safety and troubleshooting",()=>{
  for(const [q,slug] of Object.entries({"merg these pdfs":"merge-pdf","strip location from my picture":"remove-image-metadata","unpack archive":"open-zip","words from a screenshot":"image-ocr","split my pdf":"split-pdf","resize my photo":"resize-image","scanned pdf to text":"pdf-ocr","make my photo smaller":"smart-prep"}))
    assert.equal(ask(q).plan?.slug,slug,q);
  for(const q of ["compress to -5 KB","do not compress","compress video","under 5 GB","weather tomorrow","resize 9000x9000"])assert.equal(ask(q).plan,null,q);
  assert.match(ask("can it read Urdu?",ask("ocr")).text,/English/);
  assert.match(ask("how many files can I use?").text,/160 MB/);
  assert.match(ask("where are my saved files?").text,/Files app/);
  assert.match(ask("do you work offline?").text,/run on this device/);
});
