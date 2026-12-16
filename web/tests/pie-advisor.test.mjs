// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {tools} from "../src/lib/catalog.ts";
import {makeAdvisor} from "../src/lib/pie-advisor.js";
import {checkedReply, supportedNumbers} from "../src/lib/pie-replies.js";
import {mentionedType,describeFiles} from "../src/lib/pie-files.js";
import {kindOf} from "../src/lib/file-utils.ts";
import {chatFacts} from "../src/lib/pie-wait.js";

const ask=makeAdvisor(tools);
const context=type=>({...mentionedType(type),attached:true,bytes:190100});
const photo=context("jpeg"), pdf=context("pdf"), word=context("docx");
test("First turn explains both formats with or without punctuation, no generation or confirmation",()=>{
  for(const q of ["Lossy or lossless?","Lossy or lossless","Lossy vs lossless","Which is better, lossless or lossy?","Explain lossy and lossless compression","What is compression?"]){
    const r=ask(q);
    assert.ok(!r.model&&!r.draft);
    for(const term of ["Lossy","Lossless","JPEG","PNG","detail","photo"])assert.ok(r.text.includes(term),q);
    assert.equal(r.choices.length,2);
  }
});
test("Explain builds on the answer, Yes never silently chooses a codec",()=>{
  const initial=ask("Lossy or lossless?");
  const more=ask("Explain?",null,initial);
  assert.notEqual(more.text,initial.text);
  assert.match(more.text,/tiny letters/);
  const yes=ask("Yes",null,more);
  assert.ok(!yes.draft&&!yes.model);
  assert.equal(ask("second one",null,yes).plan.settings.format,"image/png");
  assert.equal(ask("lossless",null,yes).plan.settings.format,"image/png");
  assert.equal(ask("lossy",null,yes).plan.slug,"smart-prep");
  assert.equal(ask("Yes").plan,undefined);
});
test("All catalog titles route exactly and FAQs return their own answers directly",()=>{
  for(const t of tools){
    const title=ask(t.title),faq=ask(t.faq[0]);
    assert.equal(title.plan.slug,t.slug,t.title);
    assert.equal(faq.text,t.faq[1],t.faq[0]);
    assert.ok(!faq.draft&&!faq.model);
  }
});
test("Advice offers an editable plan and keeps limits, dimensions and output on follow-up",()=>{
  const first=ask("How do I make a WebP under 0.2 MB at 600x600?",photo);
  assert.ok(!first.model&&!first.draft);
  const next=ask("Yes",photo,first);
  assert.ok(next.draft);
  assert.deepEqual(ask("Actually 80 KB",photo,next).plan,{slug:"smart-prep",settings:{target:"80",compressWidth:"600",compressHeight:"600",smartFormat:"image/webp"}});
  assert.equal(ask("JPEG instead",photo,next).plan.settings.smartFormat,"image/jpeg");
  assert.deepEqual(ask("Make this pdf 1 MB",pdf,next).plan,{slug:"compress-pdf",settings:{targetPdfKB:"1000"}});
});
test("Size requests with no input retain the requested limit through clarification",()=>{
  const pending=ask("compress to 90 KB");
  assert.ok(pending.pending&&!pending.model);
  assert.equal(ask("PDF",null,pending).plan.settings.targetPdfKB,"90");
  assert.equal(ask("a photo",null,pending).plan.settings.target,"90");
});
test("Content questions stay separate from commands and app questions",()=>{
  assert.ok(ask("What is the total for March?",pdf).reading);
  assert.ok(ask("What is the deadline?",word).reading);
  assert.equal(ask("Make this a PDF",word).plan.slug,"word-pdf");
  assert.equal(ask("convert this to Word",pdf).plan.slug,"pdf-word");
  assert.equal(ask("extract text",photo).plan.slug,"image-ocr");
  assert.equal(ask("make this into a PDF",photo).plan.slug,"images-to-pdf");
  assert.equal(ask("rotate page 2 left",pdf).plan.settings.angle,"270");
  assert.match(ask("Is this offline?",word).text,/device/);
  assert.match(ask("What is my file size?",pdf).text,/190.1 KB/);
  assert.match(ask("Is it under 100 KB?",photo).text,/^No/);
  assert.match(ask("Does this fit within 200 KB?",photo).text,/^Yes/);
});
test("Uses advice appropriate to the selected kind and goal",()=>{
  assert.match(ask("Lossy or lossless?",pdf).text,/links/);
  assert.match(ask("Lossy or lossless?",word).text,/ZIP/);
  assert.match(ask("Does SmartPrep use lossy or lossless?",photo).text,/SmartPrep uses lossy/);
  assert.match(ask("Is WebP lossless?",photo).text,/both modes/);
  assert.equal(ask("make it lossless under 10 KB",photo).plan.settings.format,"image/png");
  assert.equal(ask("Compress PDF without losing quality",pdf).choices[0].plan.slug,"create-zip");
});
test("No implied run for invalid settings, unsupported formats or cancelled actions",()=>{
  for(const q of ["do not convert anything","cancel","make it 9000x9000","shrink to -10 KB","0 KB","compress video","shrink to 5 GB","make a lossless JPEG"]){
    const x=ask(q,photo);
    assert.ok(!x.draft&&!x.model,q);
  }
});
test("Model output guard screens prompt copies, loops, false successes and cutoffs",()=>{
  const q="Lossy or lossless?";
  for (const v of [q,"LOSSY or lossless:","Lossy or lossless:\nLossy:\nLossless:\nLossless:","Lossless. Lossless. Lossless.","Done!","TOOL: smart-prep","I have compressed your file.","The file is ready.","<|im_start|>"]){
    assert.equal(checkedReply(v,q),"",v);
  }
  assert.equal(checkedReply("Lossy or",q,[],true),"");
  assert.equal(checkedReply("I can help.","Hi",[{question:"Hi",answer:"I can help."}]),"");
  assert.equal(checkedReply("The budget is 639 dollars.",q),"The budget is 639 dollars.");
  assert.equal(checkedReply("The PNG stays sharp. Here is a long explanation with more than eighteen words that got cut off because",q),"The PNG stays sharp.");
  assert.ok(supportedNumbers("It is May 9.","Submit by May 9."));
  assert.ok(!supportedNumbers("It is May 9, 2023.","Submit by May 9."));
});
test("No unrelated guide or tool IDs in an open-ended prompt",()=>{
  assert.equal(chatFacts("Why?",{uncertain:true,text:"Try again"},null,["merge-pdf","image-ocr"],""),"");
});
test("Mislabeled still images stay blocked until relabelled, mixed and document conflicts cannot use the shortcut",async()=>{
  const jpeg=new File([new Uint8Array([255,216,255,224])],"a.png",{type:"image/png"});
  const wrongPdf=new File(["%PDF-1.7"],"a.jpg",{type:"image/jpeg"});
  const ctx=await describeFiles([jpeg],kindOf);
  assert.ok(ctx.conflict);
  assert.equal(ctx.detected,"jpeg");
  assert.equal((await describeFiles([jpeg,jpeg],kindOf)).detected,undefined);
  assert.equal((await describeFiles([wrongPdf],kindOf)).detected,undefined);
  assert.equal(ask("convert this to WebP",ctx).choices[0].plan.slug,"check-file");
});
