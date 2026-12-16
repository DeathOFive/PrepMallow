// SPDX-License-Identifier: GPL-3.0-only
import {PDFDocument,PDFName,StandardFonts,rgb,degrees} from "pdf-lib";
import {appendPages,loadPdf,savePdf,withPdf,rasterPage} from "./pdfs";
import {pageSelection,stemOf,integer} from "./file-utils";
import {encode} from "./images";
import {readOffice,makeWord,replaceWord,makeSheet,sheetRows,makeCsv,parseTable,makeSlides,escapeXml} from "./office-files.js";
import {documentType} from "./pie-files.js";
import {documentBySlug} from "./doc-catalog.js";

const fail = message => {throw new Error(message);};
const plain = text => new Blob([text],{type:"text/plain;charset=utf-8"});
const paperSizes = {a4:[595,842],a5:[420,595],letter:[612,792]};
const tick = () => new Promise(resolve=>setTimeout(resolve,0));
function checkText(sections){
  if(sections.reduce((n,t)=>n+t.length,0)>2000000)fail("Choose a smaller document or fewer pages.");
  if(!sections.some(t=>t.trim()))fail("No readable text found. For scans, try Scan PDF to text.");
  return sections;
}
async function readText(file,signal,range="",progress=()=>{}) {
  const ext=documentType(file);
  if(ext!=="pdf")return checkText(await readOffice(file,ext,signal));
  return withPdf(file,signal,async pdf=>{
    const pages=pageSelection(range,pdf.numPages);
    const sections=[];
    let size=0;
    for(const index of pages){
      signal.throwIfAborted(); progress("Reading page "+(index+1)+" of "+pdf.numPages);
      const page=await pdf.getPage(index+1);
      try{
        const {items}=await page.getTextContent();
        let line="",lastY;
        for(const item of items){
          if(item.str===undefined)continue;
          const y=item.transform[5];
          if(lastY!==undefined && Math.abs(y-lastY)>Math.max(3,item.height*.7) && !line.endsWith("\n"))line+="\n";
          line+=item.str+(item.hasEOL?"\n":" ");
          lastY=y;
        }
        size+=line.length;
        if(size>2000000)fail("Choose a smaller page range.");
        sections.push(line.replace(/[ \t]+\n/g,"\n").trim());
      }finally{page.cleanup();}
    }
    return checkText(sections);
  });
}
function ranked(sections,query){
  const lines=[];
  for(const [page,section] of sections.entries()){
    const parts=section.split(/\n+|(?<=[.!?])\s+/u);
    for(const part of parts){
      if(!part.trim())continue;
      for(let at=0;at<part.length;at+=320){
        lines.push({page,text:part.slice(at,at+320).trim(),index:lines.length});
        if(lines.length>40000)fail("Choose fewer sections to summarize.");
      }
    }
  }
  const terms=text=>[...new Set((text.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu)||[]).filter(t=>!(/^(the|that|this|from|and|with|what|how|file|document|about|are|for|to|in|of|is|at|on|it|an|as|does|can|you|was|were|please|tell|me)$/).test(t)))];
  const hits=new Map();
  if(query)for(const t of terms(query))hits.set(t,10);
  else for(const line of lines)for(const t of terms(line.text))hits.set(t,(hits.get(t)||0)+1);
  for(const l of lines){
    const words=terms(l.text);
    l.score=words.reduce((n,t)=>n+(hits.get(t)||0),0)/Math.sqrt(words.length+2);
  }
  return lines.sort((a,b)=>b.score-a.score||a.index-b.index);
}
export async function evidence(file,question,signal,limit=370,cache) {
  signal.throwIfAborted();
  let sections = cache?.get(file);
  if (!sections) {
    sections = await readText(file,signal);
    signal.throwIfAborted();
    cache?.set(file,sections);
  }
  const rows=ranked(sections,question);
  return rows.slice(0,5).map(x=>(documentType(file)==="pdf"?"p."+(x.page+1)+" ":"")+x.text).join("\n").slice(0,limit);
}
async function typeset(sections,progress,signal){
  const pdf=await PDFDocument.create();
  const helv=await pdf.embedFont(StandardFonts.Helvetica);
  const supported=new Set(helv.getCharacterSet());
  const canvas=document.createElement("canvas");
  canvas.width=1040;canvas.height=40;
  const ctx=canvas.getContext("2d");
  ctx.font="23px sans-serif";
  let page,y;
  async function next(){
    if(pdf.getPageCount()>=150)fail("The text is too long. Split it into smaller documents.");
    signal.throwIfAborted(); await tick();
    page=pdf.addPage(paperSizes.a4); y=795; progress("Laying out page "+pdf.getPageCount());
  }
  for(const section of sections){
    await next();
    for(const raw of section.replace(/\t/g,"    ").replace(/[\x00-\x09\x0b-\x1f]/g,"").split("\n")){
      const unicode=Array.from(raw).some(ch=>!supported.has(ch.codePointAt(0)));
      const width=str=>unicode?ctx.measureText(str).width/2:helv.widthOfTextAtSize(str,11.5);
      let line="";
      const print=async()=>{
        if(y<40)await next();
        if(unicode && line){
          ctx.clearRect(0,0,1040,40);
          const rtl=/^[^\p{L}]*[\u0590-\u08ff]/u.test(line);
          ctx.textAlign=rtl?"right":"left"; ctx.direction=rtl?"rtl":"ltr";
          ctx.fillText(line,rtl?1038:2,29);
          const img=await pdf.embedPng(canvas.toDataURL());
          page.drawImage(img,{x:38,y:y-5,width:520,height:20});
        }else if(line)page.drawText(line,{font:helv,x:38,y,size:11.5});
        line="";y-=17;
      };
      for(const word of raw.match(/\S+|\s+/gu)||[]){
        if(word.length<=100 && width(word)<=515){
          if(line && width(line+word)>515)await print();
          line+=word;
        }else for(const ch of word){if(width(line+ch)>515)await print();line+=ch;}
      }
      await print();
    }
  }
  return savePdf(pdf);
}
function boxFor(s){
  const a=s.area;
  if(!a || ![a.x,a.y,a.w,a.h].every(Number.isFinite) || a.x<0 || a.y<0 || a.w<.003 || a.h<.003 || a.x+a.w>1.00001 || a.y+a.h>1.00001 || a.page!==Number(s.signPage))fail("Draw an area on the page preview first.");
  return a;
}
async function raster(file,slug,s,progress,signal){
  const ocr=slug.startsWith("pdf-ocr"), slides=slug==="pdf-slides";
  const unlock=slug==="pdf-unlock", redact=slug==="pdf-redact";
  if(unlock&&!s.password)fail("Enter the password for this PDF.");
  return withPdf(file,signal,async pdf=>{
    const pages=pageSelection(redact?"":s.range,pdf.numPages);
    if(pages.length>(ocr?12:40))fail("Choose up to "+(ocr?12:40)+" pages for this tool.");
    const area=redact?boxFor(s):null;
    if(redact)integer(s.signPage,"Page",1,pdf.numPages);
    const output=await PDFDocument.create(), sections=[], images=[];
    let bytesTotal=0;
    for(const index of pages){
      signal.throwIfAborted();progress((ocr?"Recognizing":"Rendering")+" page "+(index+1)+" of "+pdf.numPages);
      const page=await pdf.getPage(index+1);
      const {canvas,context}=await rasterPage(page,ocr?200:150,ocr?2500:2050,signal);
      try{
        if(area&&index+1===area.page){
          context.save();context.resetTransform();context.fillStyle="#000";
          context.fillRect(Math.floor(area.x*canvas.width)-1,Math.floor(area.y*canvas.height)-1,Math.ceil(area.w*canvas.width)+3,Math.ceil(area.h*canvas.height)+3);
          context.restore();
        }
        const blob=await encode(canvas,"image/jpeg",.93);
        if(ocr){
          const {recognize}=await import("./pie-ocr");
          try{sections.push(await recognize(new File([blob],"scan.jpg",{type:blob.type}),signal));}
          catch(error){if(!/no (?:readable |printed )?text/i.test(error.message))throw error;sections.push("");}
        }else{
          const bytes=new Uint8Array(await blob.arrayBuffer());
          bytesTotal+=bytes.length;
          if(bytesTotal>60000000)fail("Output too large for this device. Use fewer pages.");
          if(slides)images.push({bytes,width:canvas.width,height:canvas.height});
          else{
            const {width,height}=page.getViewport({scale:1});
            output.addPage([width,height]).drawImage(await output.embedJpg(bytes),{x:0,y:0,width,height});
          }
        }
      }finally{canvas.width=1;page.cleanup();}
    }
    if(ocr)return slug==="pdf-ocr-word"?makeWord(checkText(sections)):plain(checkText(sections).join("\n\n"));
    return slides?makeSlides(images):savePdf(output);
  },unlock?s.password:undefined);
}
export function formFields(pdf){
  const fields=[];
  for(const field of pdf.getForm().getFields()){
    if(field.isReadOnly())continue;
    let value,options;
    if(field.getText)value=field.getText()||"";
    else if(field.isChecked)value=field.isChecked();
    else if(field.getOptions && field.getSelected){
      options=field.getOptions();value=field.getSelected();
      if(Array.isArray(value))value=value[0];
    }else continue;
    fields.push({name:field.getName(),value:value??"",options,field});
  }
  if(!fields.length)fail("This PDF has no editable form fields. Try Add text to PDF.");
  if(fields.length>200)fail("This form has more than 200 fields.");
  return fields;
}
async function editPdf(file,slug,s,progress,signal){
  const doc=await loadPdf(file),pages=doc.getPages(),count=pages.length;
  if(!count)fail("This PDF has no pages.");
  const selected=pageSelection(s.range,count);
  if(["pdf-extract","pdf-delete","pdf-reverse","pdf-duplicate"].includes(slug)){
    if(slug!=="pdf-reverse"&&!s.selected.trim())fail("Enter the page numbers first.");
    const list=pageSelection(s.selected,count), set=new Set(list);
    const all=pages.map((_,i)=>i);
    const indexes=slug==="pdf-extract"?list:slug==="pdf-reverse"?all.reverse():slug==="pdf-delete"?all.filter(i=>!set.has(i)):all.flatMap(i=>set.has(i)?[i,i]:[i]);
    if(!indexes.length)fail("Keep at least one page.");
    const out=await PDFDocument.create();
    await appendPages(out,doc,indexes,signal);
    return savePdf(out);
  }
  if(slug==="pdf-blank"){
    const at=!s.insertAfter.trim()||/^end$/i.test(s.insertAfter)?count:integer(s.insertAfter,"Page",0,count);
    const {width,height}=pages[Math.max(0,at-1)].getSize();
    doc.insertPage(at,[width,height]);
  }else if(slug==="pdf-clean"){
    if(doc.context.trailerInfo.Info)doc.context.delete(doc.context.trailerInfo.Info);
    doc.context.trailerInfo.Info=undefined;
    doc.catalog.delete(PDFName.of("Metadata"));
    // Remove orphaned Info and XMP objects as well.
    for(const [ref,obj] of doc.context.enumerateIndirectObjects()){
      if(obj.dict?.get(PDFName.of("Type"))===PDFName.of("Metadata"))doc.context.delete(ref);
    }
  }else if(slug==="pdf-flatten"){
    if(!doc.getForm().getFields().length)fail("This document has no form fields to flatten.");
    doc.getForm().flatten();
  }else if(slug==="pdf-fill"){
    const values=s.formValues;
    if(!values||!Object.keys(values).length)fail("Change a field before saving the form.");
    for(const {name,field,options} of formFields(doc)){
      if(!Object.hasOwn(values,name))continue;
      const value=values[name];
      if(field.setText)field.setText(String(value));
      else if(field.isChecked)value?field.check():field.uncheck();
      else if(options.includes(value))field.select(value);
      else if(value==="")field.clear();
    }
    doc.getForm().updateFieldAppearances();
  }else if(slug==="pdf-resize"){
    const out=await PDFDocument.create();
    for(const [i,page] of pages.entries()){
      if(i%16===0)await tick();
      signal.throwIfAborted();progress("Fitting page "+(i+1));
      const {x,y,width:w,height:h}=page.getCropBox();
      if(page.getRotation().angle%360)fail("Use PDF to flattened copy first for rotated pages.");
      let [width,height]=paperSizes[s.paper];
      if(w>h)[width,height]=[height,width];
      const target=out.addPage([width,height]),scale=Math.min(width/w,height/h);
      if(page.node.Contents()){
        const emb=await out.embedPage(page,{left:x,bottom:y,right:x+w,top:y+h});
        target.drawPage(emb,{x:(width-w*scale)/2,y:(height-h*scale)/2,width:w*scale,height:h*scale});
      }
    }
    return savePdf(out);
  }else{
    const targets=["pdf-sign","pdf-highlight"].includes(slug)?[integer(s.signPage,"Page",1,count)-1]:selected;
    if(slug==="pdf-sign"&&!s.signature)fail("Draw your signature first.");
    const signature=slug==="pdf-sign"?await doc.embedPng(s.signature):null;
    const font=slug==="pdf-note"?await doc.embedFont(StandardFonts.Helvetica):null;
    for(const [position,index] of targets.entries()){
      if(position%64===0)await tick();
      signal.throwIfAborted();
      const page=pages[index],{x,y,width:w,height:h}=page.getCropBox();
      if(slug==="pdf-rotate")page.setRotation(degrees((page.getRotation().angle+Number(s.angle))%360));
      else if(slug==="pdf-crop"){
        const frac=integer(s.trim,"Trim",1,40)/100;
        page.setCropBox(x+w*frac,y+h*frac,w*(1-2*frac),h*(1-2*frac));
      }else{
        if(page.getRotation().angle%360)fail("Use PDF to flattened copy first for rotated pages.");
        if(slug==="pdf-highlight"){
          const a=boxFor(s);
          page.drawRectangle({x:x+w*a.x,y:y+h*(1-a.y-a.h),width:w*a.w,height:h*a.h,color:rgb(1,.83,0),opacity:.38});
        }else if(signature||font){
          if(font&&!s.note.trim())fail("Type the note you want to add.");
          const size=integer(s.fontSize,"Text size",6,96);
          const width=signature?Math.min(170,w*.44,h*.75):font.widthOfTextAtSize(s.note,size);
          const height=signature?width*signature.height/signature.width:size;
          if(width>w-24||height>h-24)fail("Use a shorter note or smaller text size.");
          const pad=Math.min(30,(w-width)/2,(h-height)/2);
          const px=x+(s.position==="center"?(w-width)/2:s.position.endsWith("right")?w-width-pad:pad);
          const py=y+(s.position==="center"?(h-height)/2:s.position.startsWith("top")?h-height-pad:pad);
          if(signature)page.drawImage(signature,{x:px,y:py,width,height});
          else page.drawText(s.note,{x:px,y:py,size,font,color:rgb(.09,.14,.25)});
        }else fail("Unknown PDF action.");
      }
    }
  }
  return savePdf(doc);
}
function difference(before,after){
  const lines=t=>t.split(/\n/).map(s=>s.trim()).filter(Boolean);
  const a=lines(before),b=lines(after);
  function extra(src,other){
    const counts=new Map();
    for(const line of other)counts.set(line,(counts.get(line)||0)+1);
    return src.filter(line=>{const n=counts.get(line)||0;if(n)counts.set(line,n-1);return !n;});
  }
  const removed=extra(a,b),added=extra(b,a);
  if(!added.length&&!removed.length)return a.join("\n")===b.join("\n")?"No text changes detected.":"The same lines appear in a different order.";
  return ["Removed ("+removed.length+")",...removed.map(l=>"- "+l),"","Added ("+added.length+")",...added.map(l=>"+ "+l)].join("\n");
}
export async function runDocument(slug,entries,s,progress,signal){
  const tool=documentBySlug.get(slug),files=entries.map(e=>e.file),file=files[0];
  if(!tool||files.length<(tool.minimum||1)||files.length>(tool.single?1:tool.maximum||40)||files.some(f=>!tool.accepts.includes(documentType(f))))fail("Choose "+(tool.minimum||1)+(tool.single?"":" or more")+" compatible file(s) for this action.");
  signal.throwIfAborted();progress(tool.title+"…");
  s={...s,range:tool.fields.includes("range")?s.range:""};
  const ext=documentType(file);
  const result=(suffix,blob,detail)=>({name:stemOf(file)+"-"+slug+"."+suffix,blob,detail,textPreview:suffix==="txt"});
  const textResult=text=>result("txt",plain(text),text.slice(0,440)+(text.length>440?"…":""));
  if(slug==="word-replace"){
    const {blob,count}=await replaceWord(file,s.find,s.replace,signal);
    return result("docx",blob,count+" replacements");
  }
  if(slug==="excel-csv")return result("csv",makeCsv(await sheetRows(file,signal)));
  if(slug==="csv-excel")return result("xlsx",makeSheet(parseTable((await readOffice(file,ext,signal))[0],ext==="tsv"?"\t":",")));
  if(slug==="combine-word"){
    const parts=[];let size=0;
    for(const f of files){
      const section=await readText(f,signal);
      size+=section.join("").length;
      if(size>2000000)fail("Choose fewer documents.");
      parts.push(...section);
    }
    return result("docx",makeWord(parts));
  }
  if(["pdf-slides","pdf-ocr","pdf-ocr-word","pdf-raster","pdf-unlock","pdf-redact"].includes(slug)){
    const blob=await raster(file,slug,s,progress,signal);
    return result(({"pdf-slides":"pptx","pdf-ocr":"txt","pdf-ocr-word":"docx"})[slug]||"pdf",blob);
  }
  if(slug.startsWith("pdf-")&&!["pdf-word","pdf-excel"].includes(slug))return result("pdf",await editPdf(file,slug,s,progress,signal));
  const sections=await readText(file,signal,s.range,progress);
  const text=sections.join("\n\n");
  switch(slug){
    case "pdf-word":case "text-word":return result("docx",makeWord(sections));
    case "office-text":return textResult(text);
    case "office-html":return result("html",new Blob(['<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Document</title><style>body{max-width:46rem;margin:2em auto;padding:1em;font:18px/1.6 system-ui;white-space:pre-wrap;overflow-wrap:anywhere}</style><body dir="auto">',escapeXml(text),"</body>"],{type:"text/html"}));
    case "word-pdf":case "text-pdf":case "slides-pdf":case "excel-pdf":return result("pdf",await typeset(sections,progress,signal));
    case "pdf-excel":{
      const indexes=pageSelection(s.range,await withPdf(file,signal,async pdf=>pdf.numPages));
      return result("xlsx",makeSheet([["Page","Text"],...sections.flatMap((part,i)=>part.split("\n").map(line=>[String(indexes[i]+1),line]))]));
    }
    case "file-statistics":return textResult((text.match(/\S+/gu)||[]).length+" words\n"+Array.from(text).length+" characters\n"+text.split(/\n+/).filter(t=>t.trim()).length+" nonempty lines");
    case "file-summary":return textResult(ranked(sections,"").slice(0,5).sort((a,b)=>a.index-b.index).map(x=>"• "+x.text).join("\n"));
    case "file-compare":return textResult(difference(text,(await readText(files[1],signal)).join("\n\n")));
    default:fail("Choose an available document tool.");
  }
}
