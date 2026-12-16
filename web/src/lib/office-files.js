// SPDX-License-Identifier: GPL-3.0-only
import {readArchive,extractArchive} from "./archives.js";
import {zipSync,strToU8} from "fflate";

const wordMime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const sheetMime = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const slideMime = "application/vnd.openxmlformats-officedocument.presentationml.presentation";
const officeRel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const wordNs = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const sheetNs = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const xmlHeader = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
export const escapeXml = text => String(text).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,"")
  .replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const nodes = (node, tag) => Array.from(node.getElementsByTagNameNS("*",tag));
const nodeText = (node, tag) => nodes(node,tag).map(part=>part.textContent).join("");

function xml(data) {
  if (!data) throw new Error("The document is missing a required part. Try exporting it again.");
  const text = new TextDecoder().decode(data);
  if (/<!DOCTYPE/i.test(text)) throw new Error("This XML document contains an unsupported declaration.");
  const doc = new DOMParser().parseFromString(text,"application/xml");
  if (doc.querySelector("parsererror")) throw new Error("The document XML is incomplete.");
  return doc;
}

async function readParts(file, signal, include) {
  const all = await readArchive(file,signal);
  const parts = all.filter(entry => include(entry.path));
  if (parts.some(entry=>entry.unavailable || entry.unpacked > 12000000) ||
      parts.reduce((sum,item)=>sum+item.unpacked,0)>32000000) {
    throw new Error("Choose a smaller, unencrypted Office document.");
  }
  const output = Object.create(null);
  for (let i=0;i<parts.length;i+=32) {
    signal.throwIfAborted();
    const result = await extractArchive(file,parts.slice(i,i+32),()=>{},signal);
    if (result.errors.length) throw new Error(result.errors[0]);
    for (const [j,item] of result.items.entries()) {
      const name = parts[i+j].path;
      if (Object.hasOwn(output,name) || ["__proto__","prototype","constructor"].includes(name))
        throw new Error("Duplicate or invalid document part.");
      output[name] = new Uint8Array(await item.blob.arrayBuffer());
    }
  }
  return output;
}

function pack(parts, type) {
  const entries = Object.create(null);
  for (const [name,value] of Object.entries(parts))
    entries[name] = typeof value === "string" ? strToU8(xmlHeader+value) : value;
  return new Blob([zipSync(entries,{level:4})],{type});
}
function relationships(list) {
  return '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+
    list.map(([type,path],index)=>'<Relationship Id="rId'+(index+1)+'" Type="'+officeRel+'/'+type+'" Target="'+path+'"/>').join("")+
    '</Relationships>';
}
function contentTypes(parts) {
  return '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'+
    '<Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/>'+
    Object.entries(parts).map(([path,mime])=>'<Override PartName="/'+path+'" ContentType="'+mime+'"/>').join("")+'</Types>';
}

export function makeWord(sections) {
  const body = sections.map(text=>text.split(/\r?\n/).map(line=>
    '<w:p><w:r><w:t xml:space="preserve">'+escapeXml(line)+'</w:t></w:r></w:p>').join(""))
    .join('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
  return pack({
    "[Content_Types].xml":contentTypes({"word/document.xml":wordMime+".main+xml"}),
    "_rels/.rels":relationships([["officeDocument","word/document.xml"]]),
    "word/document.xml":'<w:document xmlns:w="'+wordNs+'"><w:body>'+body+
      '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080"/></w:sectPr></w:body></w:document>'
  },wordMime);
}

export async function replaceWord(file, find, replace, signal) {
  if (!find) throw new Error("Enter the text to find.");
  const parts = await readParts(file,signal,()=>true);
  const document = xml(parts["word/document.xml"]);
  let count = 0;
  for (const p of nodes(document,"p")) {
    const spans = nodes(p,"t");
    const text = spans.map(s=>s.textContent).join("");
    if (!text.includes(find)) continue;
    const starts = [];
    let length = 0;
    for (const span of spans) { starts.push(length); length += span.textContent.length; }
    const matches = [];
    for (let at=text.indexOf(find);at>=0;at=text.indexOf(find,at+find.length)) {
      if (++count>10000 || count*replace.length>2000000) throw new Error("Too many replacements. Use a more specific phrase.");
      matches.push(at);
    }
    let last = spans.length-1;
    for (const start of matches.reverse()) {
      const end = start+find.length;
      while (last>0 && starts[last]>=end) last--;
      let first = last;
      while (first>0 && starts[first]>start) first--;
      const suffix = spans[last].textContent.slice(end-starts[last]);
      const prefix = spans[first].textContent.slice(0,start-starts[first]);
      for (let i=first+1;i<last;i++) spans[i].textContent="";
      spans[first].textContent = prefix+replace+(first===last ? suffix : "");
      if (first!==last) spans[last].textContent=suffix;
      spans[first].setAttributeNS("http://www.w3.org/XML/1998/namespace","xml:space","preserve");
      last = first;
    }
  }
  if (!count) throw new Error("No matching text. Check the spelling and case.");
  parts["word/document.xml"] = strToU8(new XMLSerializer().serializeToString(document));
  return {blob:pack(parts,wordMime),count};
}

export function parseTable(text, separator=",") {
  const rows = [];
  let row = [], value = "", quoted = false, cells = 0;
  function add() {
    if (++cells>100000 || row.length>=500 || value.length>32767) throw new Error("Use a smaller table or shorter cells.");
    row.push(value); value="";
  }
  for (let i=0;i<text.length;i++) {
    const c=text[i];
    if (c==='"' && (quoted || !value)) {
      if (quoted && text[i+1]==='"') { value+='"'; i++; }
      else quoted=!quoted;
    } else if (!quoted && c===separator) add();
    else if (!quoted && (c==="\r" || c==="\n")) {
      if (c==="\r" && text[i+1]==="\n") i++;
      add(); rows.push(row); row=[];
    } else value+=c;
  }
  if (quoted) throw new Error("A quoted field is missing its closing quote.");
  if (row.length || value.length || text.endsWith('"')) { add(); rows.push(row); }
  return rows;
}

function column(index) {
  let name="";
  for (let n=index+1;n>0;n=Math.floor((n-1)/26)) name=String.fromCharCode(65+(n-1)%26)+name;
  return name;
}
export function makeSheet(rows) {
  if (!rows.length || rows.length>100000) throw new Error("Choose between 1 and 100,000 rows.");
  const body = rows.map((row,index)=>'<row r="'+(index+1)+'">'+row.map((value,c)=>{
    if (String(value).length>32767) throw new Error("An Excel cell exceeds 32,767 characters.");
    return '<c r="'+column(c)+(index+1)+'" t="inlineStr"><is><t xml:space="preserve">'+escapeXml(value)+'</t></is></c>';
  }).join("")+'</row>').join("");
  return pack({
    "[Content_Types].xml":contentTypes({"xl/workbook.xml":sheetMime+".main+xml","xl/worksheets/sheet1.xml":"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"}),
    "_rels/.rels":relationships([["officeDocument","xl/workbook.xml"]]),
    "xl/workbook.xml":'<workbook xmlns="'+sheetNs+'" xmlns:r="'+officeRel+'"><sheets><sheet name="Data" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels":relationships([["worksheet","worksheets/sheet1.xml"]]),
    "xl/worksheets/sheet1.xml":'<worksheet xmlns="'+sheetNs+'"><sheetData>'+body+'</sheetData></worksheet>'
  },sheetMime);
}

export async function sheetRows(file, signal) {
  const paths = ["xl/sharedStrings.xml","xl/workbook.xml","xl/_rels/workbook.xml.rels"];
  const parts = await readParts(file,signal,path=>paths.includes(path));
  const names = parts[paths[0]] ? nodes(xml(parts[paths[0]]),"si").map(item=>nodeText(item,"t")) : [];
  const sheet = nodes(xml(parts[paths[1]]),"sheet")[0];
  const id = sheet?.getAttributeNS(officeRel,"id");
  const rel = nodes(xml(parts[paths[2]]),"Relationship").find(item=>item.getAttribute("Id")===id);
  const target = rel?.getAttribute("Target");
  if (!target) throw new Error("The workbook has no first sheet.");
  const name = target.startsWith("/") ? target.slice(1) : "xl/"+target;
  const data = await readParts(file,signal,path=>path===name);
  const result = [];
  let cells=0,chars=0;
  for (const row of nodes(xml(data[name]),"row")) {
    const values=[];
    for (const cell of nodes(row,"c")) {
      const ref=cell.getAttribute("r")?.match(/^[A-Z]+/)?.[0];
      const col=ref ? [...ref].reduce((n,ch)=>n*26+ch.charCodeAt(0)-64,0)-1 : values.length;
      if (col>=500 || ++cells>100000) throw new Error("Choose a sheet with fewer cells.");
      while (values.length<col) { values.push(""); if (++cells>100000) throw new Error("Choose a smaller sheet."); }
      const type=cell.getAttribute("t"), raw=nodeText(cell,"v");
      const value=type==="s" ? (names[Number(raw)] || "") : type==="inlineStr" ? nodeText(cell,"t") : raw;
      if ((chars+=value.length)>3000000) throw new Error("Choose a smaller sheet.");
      values[col]=value;
    }
    if (values.length) result.push(values);
  }
  if (!result.length) throw new Error("The first worksheet has no values.");
  return result;
}
export function makeCsv(rows) {
  const quote=value=>{
    let s=String(value);
    if (/^[\s]*[=+@\-\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s="'"+s;
    return '"'+s.replaceAll('"','""')+'"';
  };
  return new Blob(["\ufeff", rows.map(row=>row.map(quote).join(",")).join("\r\n")],{type:"text/csv"});
}

export async function readOffice(file,ext,signal) {
  if (ext==="xlsx") return [(await sheetRows(file,signal)).map(row=>row.join("   |   ")).join("\n")];
  if (ext==="pptx" || ext==="docx" || ext==="odt") {
    const parts=await readParts(file,signal,name=>ext==="pptx" ?
      /^ppt\/slides\/slide\d+\.xml$/.test(name) || ["ppt/presentation.xml","ppt/_rels/presentation.xml.rels"].includes(name)
      : name===(ext==="docx"?"word/document.xml":"content.xml"));
    if (ext==="pptx") {
      const rels=nodes(xml(parts["ppt/_rels/presentation.xml.rels"]),"Relationship");
      const slides=nodes(xml(parts["ppt/presentation.xml"]),"sldId");
      return slides.map(slide=>{
        const id=slide.getAttributeNS(officeRel,"id");
        const path=rels.find(item=>item.getAttribute("Id")===id)?.getAttribute("Target");
        const doc=xml(parts[path?.startsWith("/")?path.slice(1):"ppt/"+path]);
        return nodes(doc,"p").map(p=>nodeText(p,"t")).join("\n");
      });
    }
    if (ext==="odt") return [nodes(xml(parts["content.xml"]),"p").map(p=>p.textContent).join("\n")];
    return [nodes(xml(parts["word/document.xml"]),"p").map(p=>nodeText(p,"t")).join("\n")];
  }
  if (file.size>3000000) throw new Error("Choose a text file up to 3 MB.");
  let text=new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer());
  if (ext==="html") {
    // Template contents stay inert, including embedded external images and scripts.
    const template=document.createElement("template");
    template.innerHTML=text;
    template.content.querySelectorAll("script,style,noscript,iframe,object").forEach(node=>node.remove());
    template.content.querySelectorAll("p,div,br,h1,h2,h3,li,tr").forEach(node=>node.append("\n"));
    text=template.content.textContent;
  }
  return [text];
}

export function makeSlides(images) {
  const prefix="application/vnd.openxmlformats-officedocument.presentationml.";
  const overrides={"ppt/presentation.xml":slideMime+".main+xml","ppt/slideMasters/slideMaster1.xml":prefix+"slideMaster+xml",
    "ppt/slideLayouts/slideLayout1.xml":prefix+"slideLayout+xml","ppt/theme/theme1.xml":"application/vnd.openxmlformats-officedocument.theme+xml"};
  const ns=' xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="'+officeRel+'" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
  const parts={"_rels/.rels":relationships([["officeDocument","ppt/presentation.xml"]])};
  const w=12192000,h=6858000;
  const group='<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>';
  const scene=content=>'<p:cSld><p:spTree>'+group+content+'</p:spTree></p:cSld>';
  const rels=[["slideMaster","slideMasters/slideMaster1.xml"]];
  const ids=[];
  images.forEach(({bytes,width,height},i)=>{
    const n=i+1,scale=Math.min(w/width,h/height),cx=Math.round(width*scale),cy=Math.round(height*scale);
    const path="ppt/slides/slide"+n+".xml";
    overrides[path]=prefix+"slide+xml";
    rels.push(["slide","slides/slide"+n+".xml"]);
    ids.push('<p:sldId id="'+(256+i)+'" r:id="rId'+(n+1)+'"/>');
    parts["ppt/media/page"+n+".jpg"]=bytes;
    parts["ppt/slides/_rels/slide"+n+".xml.rels"]=relationships([["slideLayout","../slideLayouts/slideLayout1.xml"],["image","../media/page"+n+".jpg"]]);
    const image='<p:pic><p:nvPicPr><p:cNvPr id="2" name="Page '+n+'"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr>'+
      '<p:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="'+Math.round((w-cx)/2)+'" y="'+Math.round((h-cy)/2)+'"/><a:ext cx="'+cx+'" cy="'+cy+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>';
    parts[path]='<p:sld'+ns+'>'+scene(image)+'</p:sld>';
  });
  parts["ppt/presentation.xml"]='<p:presentation'+ns+'><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>'+ids.join("")+'</p:sldIdLst><p:sldSz cx="'+w+'" cy="'+h+'"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>';
  parts["ppt/_rels/presentation.xml.rels"]=relationships(rels);
  parts["ppt/slideLayouts/slideLayout1.xml"]='<p:sldLayout'+ns+' type="blank">'+scene("")+'<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>';
  parts["ppt/slideLayouts/_rels/slideLayout1.xml.rels"]=relationships([["slideMaster","../slideMasters/slideMaster1.xml"]]);
  parts["ppt/slideMasters/slideMaster1.xml"]='<p:sldMaster'+ns+'>'+scene("")+'<p:clrMap accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" bg1="lt1" bg2="lt2" tx1="dk1" tx2="dk2" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>';
  parts["ppt/slideMasters/_rels/slideMaster1.xml.rels"]=relationships([["slideLayout","../slideLayouts/slideLayout1.xml"],["theme","../theme/theme1.xml"]]);
  const colors=["dk1","lt1","dk2","lt2","accent1","accent2","accent3","accent4","accent5","accent6","hlink","folHlink"];
  const palette=["111111","FFFFFF","362553","F5F4FF","6647A2","248464","6997C9","E29E43","65488B","87566A","1249A7","614098"];
  const fonts=kind=>'<a:'+kind+'Font><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/></a:'+kind+'Font>';
  const fill='<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
  parts["ppt/theme/theme1.xml"]='<a:theme'+ns+' name="PrepMallow"><a:themeElements><a:clrScheme name="PrepMallow">'+
    colors.map((key,i)=>'<a:'+key+'><a:srgbClr val="'+palette[i]+'"/></a:'+key+'>').join("")+
    '</a:clrScheme><a:fontScheme name="Arial">'+fonts("major")+fonts("minor")+'</a:fontScheme><a:fmtScheme name="Default"><a:fillStyleLst>'+fill.repeat(3)+'</a:fillStyleLst><a:lnStyleLst>'+('<a:ln w="9525">'+fill+'</a:ln>').repeat(3)+'</a:lnStyleLst><a:effectStyleLst>'+'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)+'</a:effectStyleLst><a:bgFillStyleLst>'+fill.repeat(3)+'</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>';
  parts["[Content_Types].xml"]=contentTypes(overrides);
  return pack(parts,slideMime);
}
