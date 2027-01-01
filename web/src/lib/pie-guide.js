// SPDX-License-Identifier: GPL-3.0-only
// Built on first question. Index the same catalog the app displays.
export function makeGuide(tools) {
  const cues = {
    "image-ocr":"ocr transcribe screenshot printed receipt handwriting recognize words picture copy writing",
    "extract-pdf-text":"selectable text copy words pdf txt",
    "privacy-review":"redact detect personal card cnic emails sensitive",
    "remove-image-metadata":"location exif gps camera coordinates strip geotag",
    "smart-prep":"passport application portal upload rejected smaller limit smartprep",
    "compress-image":"compress reduce shrink lighter smaller size photo",
    "resize-image":"resize dimensions pixel resolution enlarge stretch aspect ratio",
    "crop-image":"trim edges cut flip rotate straighten crop square",
    "convert-image":"convert format heic iphone transparent transparency",
    "image-collage":"collage grid mosaic side by side",
    "images-to-pdf":"pictures sheet scans document",
    "number-pdf":"page numbering paginate footer cover",
    "organize-pdf":"reorder rearrange delete rotate remove pages",
    "split-pdf":"split separate divide break chunks",
    "merge-pdf":"merge combine join stitch concatenate",
    "compress-pdf":"reduce shrink smaller lighter compression",
    "pdf-to-images":"render resolution dpi",
    "photo-workflow":"recipe workflow automate batch grayscale",
    "watermark-file":"stamp watermark overlay opacity",
    "verify-download":"checksum hash sha256 fingerprint digest verify publisher",
    "check-file":"inspect dimensions size type details header",
    "rename-files":"rename filenames sequential prefix suffix",
    "create-zip":"bundle package pack zip archive",
    "open-zip":"unzip unpack extract encrypted password zip64",
    "document-scanner":"camscanner scan camera perspective deskew shadow book spine receipt thermal",
    "id-card-scanner":"cnic nadra id card passport front back license",
    "searchable-pdf":"searchable ocr text layer embed selectable scan",
    "sign-stamp-pdf":"sign signature stamp date approved verified annotate",
    "pdf-lock":"lock password encrypt protect pdf security"
  };
  const info = {
    offline:["offline internet network wifi server cloud privacy safe data leave device ads analytics tracking account free online permissions",
      "After setup, PIE and the tools run on this device. You choose what to share."],
    save:["save output downloads folder exported results share destination saved files missing",
      "Tap Save and choose a folder. Open that folder in the Files app."],
    favorite:["bookmark pin favorite favourite shortcut saved tools",
      "Tap the bookmark in a tool. Find saved tools beside Search."],
    limits:["maximum limits total how many files import memory large batch",
      "Choose up to 40 files, up to 80 MB each and 160 MB combined. Some tools take one file at a time. Split a large selection into smaller batches."],
    original:["overwrite replace originals changed lost delete original",
      "Your original files stay in place. Save the result as a separate copy and check it before sharing."],
    settings:["remember preferences reset settings storage clear",
      "Saved tools and remembered settings stay in app storage. Clearing PrepMallow’s storage in Android settings removes both. Clear chat only resets this conversation."],
    about:["help pie prepmallow capabilities features available tools",
      "I can resize photos, edit PDFs and prepare documents. What are you working on?"]
  };
  const stop = new Set("i me we you my is a an the to do does did in into on of from and for can it that this with what which how why are be your please would could want need make there get will have if as by just some about use using any at or".split(" "));
  const words = s => [...new Set((s.toLowerCase().match(/[a-z0-9]+/g)||[]).filter(x=>!stop.has(x)).map(x=>x.length>3?x.replace(/s$/,""):x))];
  const docs=[], df=new Map();
  function add(id,body,boost,faq=false){
    const terms=words(body);
    docs.push({id,terms,boost,faq});
    for(const t of terms) df.set(t,(df.get(t)||0)+1);
  }
  for(const t of tools){
    add(t.slug,t.title+" "+(cues[t.slug]||""),1.6);
    add(t.slug,t.short+" "+t.description+" "+t.steps.join(" "),1);
    add(t.slug,t.faq[0],1.45,true);
  }
  for(const [id,[keys]] of Object.entries(info)) add(id,keys,1.3);
  // One missing, extra, swapped or mistyped letter. Ignore ambiguous repairs.
  function close(a,b){
    if(Math.abs(a.length-b.length)>1)return false;
    if(a.length<b.length)return close(b,a);
    let i=0;
    while(i<b.length && a[i]===b[i])i++;
    return a.slice(i+1)===b.slice(i+(a.length===b.length?1:0)) ||
      (a[i]===b[i+1] && a[i+1]===b[i] && a.slice(i+2)===b.slice(i+2));
  }
  function repair(w){
    if(w.length<4||df.has(w)||/\d/.test(w))return w;
    let found;
    for(const k of df.keys())if(close(w,k)){if(found)return w;found=k}
    return found||w;
  }
  const tool=id=>tools.find(t=>t.slug===id);
  return function ask(raw,previous={}){
    const q=raw.toLowerCase().trim().slice(0,360).replace(/(\d)\s*(kb|mb|gb|mib|kib)\b/g,"$1 $2");
    const tokens=new Set(words(q).map(repair));
    const ranked=docs.map(d=>{
      let score=0;
      for(const w of d.terms)if(tokens.has(w))score+=Math.log((docs.length+1)/(df.get(w)+.5));
      return {...d,score:score*d.boost/(.8+.02*d.terms.length)};
    }).sort((a,b)=>b.score-a.score);
    const best=ranked[0], prev=previous.plan;
    const say=(text,plan=null)=>({text,plan});
    const general=k=>say(info[k][1]);
    const has=re=>re.test(q);
    const pdf=has(/\bpdfs?\b/), size=has(/\d\s*(?:[kmg]i?b|bytes?)\b/);
    const dims=q.match(/(\d+)\s*[x×]\s*(\d+)/);
    const smaller=has(/compress|shrink|smaller|reduc|too (big|large)|lighter|under|below/);
    let id,answer,follow=false,rankedMatch=false;
    const exact=tools.find(t=>t.title.toLowerCase()===q);
    const faq=tools.find(t=>t.faq[0].toLowerCase().replace(/\?$/,"")===q.replace(/\?$/,""));
    if(exact)id=exact.slug;
    else if(faq){id=faq.slug;answer=faq.faq[1]}
    else if(has(/^(hi|hey|hello|help|hey pie|what can (you|pie|prepmallow) do)[!?. ]*$/))return general("about");
    else if(has(/\b(video|mp4|mp3|audio|music|rar|7z|translate|translation|remove background)\b/))return say("I can’t find that capability in PrepMallow. I can help with photos, PDFs, Office documents, ZIP archives and file checks.");
    else if(has(/\b(offline|internet|wifi|servers?|cloud|ads|analytics|account|tracking|permissions?)\b|leave (my|this) (phone|device)|upload my files/))return general("offline");
    else if(has(/use this app|use prepmallow|what is prepmallow/))return general("about");
    else if(has(/is .*free|cost|pricing|charges/))return say("Using PIE on your phone is free.");
    else if(has(/resize/)&&has(/crop/)&&has(/difference|compare| vs | or /))return say("Crop cuts away the edges. Resize changes the pixel dimensions. Use padding in Resize to keep the whole photo when its shape differs from the target.");
    else if(pdf&&has(/blank|empty|no text|can.t select/))return say("Try selecting text in the original PDF. If the page is a scan, export it as an image and run Read text from an image for printed English.",{slug:"pdf-to-images",settings:{}});
    else if(has(/bookmark|favou?rite|pin a tool|saved tools/))return general("favorite");
    else if(has(/how many (files|images|photos|pdfs)|file limits|import limit|maximum file size|total size/))return general("limits");
    else if(has(/original|overwrite/))return general("original");
    else if(has(/where.*(sav|file|output|result|download)|save (my |the )?(result|output)|temporary cop/))return general("save");
    else if(has(/reset settings|clear.*storage/))return general("settings");
    else if(has(/\b(don['’]?t|never|do not)\b/))return say("What would you like to change, and what should stay the same? I haven’t applied any settings.");
    else if(has(/(scanned|scan|image.only).*(text|words|ocr)|ocr.*pdf|text.*scanned/)&&(pdf||prev?.slug==="extract-pdf-text")){
      return say("Select up to 12 pages for printed English OCR. Proofread before saving.",{slug:"pdf-ocr",settings:{}});
    }
    else if(has(/\b(?:scan|capture)\b.*\b(cnic|nadra|id\s*card|driver'?s?\s*licen[cs]e)\b|\b(cnic|id\s*card)\s+scan\b/))id="id-card-scanner";
    else if(has(/\b(?:cam\s*scanner|document\s+scanner|scan\s+(?:a\s+|my\s+)?(?:document|receipt|book)|spine\s+split)\b/))id="document-scanner";
    else if(has(/\bsearchable\s+pdf\b|\bmake\b.*\bpdf\b.*\bsearchable\b/))id="searchable-pdf";
    else if(has(/\b(exif|gps|geotag|location|metadata)\b/))id="remove-image-metadata";
    else if(has(/\b(cnic|redact|sensitive|emails?|personal details|card numbers?)\b/))id="privacy-review";
    else if(has(/\b(unzip|unpack|zip64)\b|(?:open|browse|extract|password|encrypted).*zip|zip.*(?:password|encrypted|extract)/))id="open-zip";
    else if(has(/\b(unlock|open\s+protected|remove\s+password)\b/)&&pdf)id="pdf-unlock";
    else if(has(/\b(lock|encrypt|add\s+(?:a\s+)?password|set\s+(?:a\s+)?password|password[- ]protect)\b/)&&pdf)id="pdf-lock";
    else if(has(/\b(password|encrypt|unlock)\w*\b/))return say("Use Lock PDF with password to encrypt a PDF, or Open protected PDF to unlock one with its password. For ZIP extraction, use a standard unencrypted Store or Deflate archive.",{slug:"pdf-lock",settings:{}});
    else if(has(/\b(ocr|transcribe|handwriting)\b|(?:text|words|writing).*(?:photo|image|screenshot|picture)|(?:photo|image|screenshot|picture).*\b(text|words)\b/)&&!pdf)id="image-ocr";
    else if(pdf&&has(/\b(text|txt|words)\b/)&&!smaller)id="extract-pdf-text";
    else if(has(/\b(recipe|workflow)\b|batch.*(compress|watermark)|rename.*zip/))id="photo-workflow";
    else if(has(/watermark/))id="watermark-file";
    else if(pdf&&has(/(?:photos?|images?|jpe?gs?|pngs?|pictures?|webp).*\b(?:to|into|as|one|single)\b.*pdf|pdf from .*?(photo|image|picture|jpg)/))id="images-to-pdf";
    else if(pdf&&has(/pdf.*(?:to|as|into) .*?(?:image|jpe?g|png|webp|picture)/))id="pdf-to-images";
    else if(pdf&&has(/merge|join|combine|stitch/))id="merge-pdf";
    else if(pdf&&has(/split|divide|separate/))id="split-pdf";
    else if(pdf&&has(/rotate|reorder|rearrange|remove pages|delete/))id="organize-pdf";
    else if(pdf&&has(/number/))id="number-pdf";
    else if(has(/\b(check|inspect)\b/)&&size)id="check-file";
    else if(prev&&!pdf&&has(/^(and |what about |how about |instead |actually |now |can (it|i) |does it |will it |how |why |which |what if |\d|webp|jpe?g|png|steps|more|explain)/)&&
      (size||dims||has(/^(steps|more|explain|how (do i (do that|use it)|does it work)|what next|webp|jpe?g|png)|\bit\b|language|urdu|english|handwrit|resolution|skip.*cover|still too|does that/)||best.score<3)){
      id=prev.slug;follow=true;
      if(size&&["resize-image","convert-image","compress-image"].includes(id))id="smart-prep";
    }
    else if(pdf&&(smaller||size))id="compress-pdf";
    else if(size||has(/passport|upload.*reject|form.*photo|smartprep/))id="smart-prep";
    else if(dims)id="resize-image";
    else if(has(/\b(convert|change|turn)\b.*\b(png|webp|jpg|jpeg|heic)\b|\b(heic|png|webp|jpe?g) to /))id="convert-image";
    else if(smaller&&has(/photo|image|picture|jpe?g|webp|png|screenshot/))id="smart-prep";
    else if(has(/resize|dimensions|change.*(?:photo|image) size/))id="resize-image";
    else if(has(/crop|rotate|flip/))id="crop-image";
    else if(has(/collage|grid/))id="image-collage";
    else if(has(/rename/))id="rename-files";
    else if(has(/checksum|sha-?256|hash/))id="verify-download";
    else if(has(/zip|archive/))id="create-zip";
    else if(smaller&&!has(/zip/))return {...say("Is it a photo or a PDF? Include the maximum size if you know it."),pending:true};
    else if(best.score>=3.1&&best.score-(ranked.find(x=>x.id!==best.id)?.score||0)>.35){id=best.id;rankedMatch=true;}
    if(previous.pending&&/^(a |an )?(pdf|photo|image|picture)[.!?]?$/.test(q))id=pdf?"compress-pdf":"smart-prep";
    if(info[id])return general(id);
    const t=tool(id);
    if(!t)return {uncertain:true,...say(pdf?"What should change in the PDF? I can help with pages, size, text or conversion.":"I’m unsure what you need. Tell me the file type and the result you want, or ask about saving, privacy or limits."),suggestions:[...new Set(ranked.filter(d=>d.score>1&&tool(d.id)).map(d=>d.id))].slice(0,3)};
    const settings=follow&&prev.slug===id?{...prev.settings}:{};
    const limit=[...q.matchAll(/(-?\d+(?:\.\d+)?)\s*(kb|mb)\b/g)].at(-1);
    const format=q.match(/\b(webp|jpe?g|png)\b/g)?.at(-1);
    if(size&&["smart-prep","photo-workflow","compress-image","compress-pdf","check-file"].includes(id)){
      const max=id==="compress-pdf"||id==="check-file"?80000:25000;
      const kb=limit&&Number(limit[1])*(limit[2]==="mb"?1000:1);
      if(!Number.isInteger(kb)||kb<5||kb>max||/\d,\d/.test(q))return say("Give a limit from 5 to "+max+" KB. For example, 0.5 MB is 500 KB.");
      settings[id==="compress-pdf"?"targetPdfKB":id==="check-file"?"maxKB":"target"]=String(kb);
    }
    if(dims&&["smart-prep","photo-workflow","compress-image","resize-image","check-file"].includes(id)){
      const [w,h]=dims.slice(1).map(Number);
      if(!w||!h||w>6000||h>6000||w*h>24000000)return say("Choose positive dimensions up to 6000 px per side and 24 million pixels total.");
      const keys=id==="resize-image"?["width","height"]:id==="check-file"?["checkWidth","checkHeight"]:["compressWidth","compressHeight"];
      settings[keys[0]]=String(w);settings[keys[1]]=String(h);
    }
    if(["smart-prep","photo-workflow"].includes(id)&&has(/\b(png|avif|gif)\b/)&&!has(/\b(to|as|into) (webp|jpg|jpeg)\b/))
      return say("SmartPrep targets JPEG or WebP. For PNG output, use Convert images and check the resulting size separately.");
    if(format&&["smart-prep","photo-workflow","convert-image","resize-image","pdf-to-images","compress-image"].includes(id))
      settings[["smart-prep","photo-workflow"].includes(id)?"smartFormat":"format"]="image/"+(format==="jpg"?"jpeg":format);
    if(!answer){
      if(id==="image-ocr"&&has(/language|urdu|arabic|handwrit|english|spanish/))answer="The included OCR model reads printed English. Handwriting and other languages aren’t supported reliably.";
      else if(id==="privacy-review")answer=t.description+" "+t.faq[1];
      else if(id==="open-zip"&&has(/password|encrypt|zip64|fail|error/))answer=t.faq[1];
      else if(id==="compress-pdf"&&has(/text|links|quality/))answer=t.faq[1];
      else if(has(/still too|too large|rejected|won.t fit|failed/) && ["smart-prep","compress-pdf"].includes(id))answer=id==="smart-prep"?"Check the portal’s format and pixel requirements. Try WebP if allowed, or reduce dimensions if they’re optional. Check the final size before submitting.":"Lower the page detail, try grayscale or select fewer pages. "+t.faq[1];
      else if(best.id===id&&best.faq&&best.score>4&&!has(/steps|how do i use/))answer=t.faq[1];
      else if(has(/formats.*support|support.*formats/))answer=t.description;
      else if(has(/^(what is|what does|explain|tell me)/))answer=t.description;
      else answer=t.steps.join(" ");
    }
    return {...say(answer,{slug:id,settings}),rankedMatch};
  };
}
