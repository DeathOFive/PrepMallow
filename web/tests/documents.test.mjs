// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {tools} from "../src/lib/catalog.ts";
import {documentPlan,actionChoices} from "../src/lib/pie-documents.js";
import {parsePoll} from "../src/lib/pie-action.js";
import {documentTools,fieldDefinitions} from "../src/lib/doc-catalog.js";
import {mentionedType,documentType} from "../src/lib/pie-files.js";

test("Tool directory covers every document field and has unique actions",()=>{
  assert.equal(new Set(tools.map(t=>t.slug)).size,60);
  assert.equal(documentTools.length,36);
  for(const t of documentTools){
    assert.ok(t.accepts.length);
    for(const f of t.fields)assert.ok(fieldDefinitions[f] || ["signature","formValues","area"].includes(f),f);
  }
});
test("Plans keep page ranges and follow-up angles",()=>{
  const pdf=mentionedType("PDF");
  assert.deepEqual(documentPlan("Convert this to Word pages 1-3",pdf),{slug:"pdf-word",settings:{range:"1-3"}});
  assert.equal(documentPlan("Delete page 2",pdf).settings.selected,"2");
  const rotation=documentPlan("Rotate page 3 left",pdf);
  assert.equal(rotation.settings.angle,"270");
  assert.deepEqual(documentPlan("Only pages 4,5",pdf,rotation).settings,{angle:"270",range:"4,5"});
  assert.equal(documentPlan("Do not delete page 3",pdf),null);
});
test("Typed formats and Android file MIME types map to editable actions",()=>{
  for(const [type,dest,slug] of [["Word","PDF","word-pdf"],["PowerPoint","PDF","slides-pdf"],["Excel","CSV","excel-csv"],["CSV","Excel","csv-excel"],["Markdown","Word","text-word"],["text","PDF","text-pdf"]]){
    assert.equal(documentPlan("Convert to "+dest,mentionedType(type)).slug,slug);
  }
  assert.equal(documentType(new File([""],"data",{type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"})),"docx");
});
test("Poll IDs are distinct, limited and compatible",()=>{
  const ids=["pdf-word","pdf-sign","pdf-rotate"];
  assert.deepEqual(parsePoll("POLL: pdf-sign, pdf-word",ids),["pdf-sign","pdf-word"]);
  for(const bad of ["POLL: pdf-word","POLL: pdf-sign,pdf-sign","POLL: pdf-sign,unknown","POLL: pdf-sign,pdf-word!","POLL: pdf-word,../path"])assert.equal(parsePoll(bad,ids),null);
});
test("All tools can be surfaced by a query and file-specific suggestions prioritize the goal",()=>{
  const pdf=mentionedType("pdf");
  const choices=actionChoices(documentTools.filter(t=>t.accepts.includes("pdf")),pdf,"suggest tools for Excel");
  assert.equal(choices[0].slug,"pdf-excel");
  for(const tool of tools)assert.ok(actionChoices(tools,null,tool.title).slice(0,9).some(t=>t.slug===tool.slug),tool.slug);
});

