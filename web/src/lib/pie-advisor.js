// SPDX-License-Identifier: GPL-3.0-only
import { makeGuide } from "./pie-guide.js";
import { documentPlan, actionChoices } from "./pie-documents.js";

const plan = (slug,settings={}) => ({slug,settings});
const option = (label,plan) => ({label,plan});
const image = /\b(images?|photos?|pictures?|screenshots?|portraits?|logos?|png|jpe?g|webp|heic|selfie)\b/;
const lossy = /\blossy\b/;
const lossless = /\bloss[ -]?less\b|without (?:any )?(?:quality loss|losing (?:any )?(?:quality|detail))|no (?:quality )?loss|keep (?:all )?(?:the )?original quality/;
const small = /\b(compress(?:ion)?|shrink|reduce|smaller|lighter|below|under|too (?:big|large)|size limit|fit (?:it |this )?(?:in|into|for)|upload limit)\b/;
const explain = /^(?:please )?(?:explain(?: (?:more|that|it|again|further|please|in detail|in simple terms))?|elaborate|why|what do you mean|tell me more|more|how so|how does (?:that|it) work|what['’]s the difference|what is the difference|which (?:one |is )?(?:is )?better|which one|what (?:would|do) you recommend|which (?:one )?should i (?:use|pick|choose)|give me an example|steps)$/;
const affirmative = /^(?:yes(?: please)?|yep|yeah|sure|ok(?:ay)?|do it|go ahead|please do|proceed|apply it|use that|(?:prep(?:are)?|process|run) (?:it|them|that|this|the file|this file|my file))$/;
const advice = /^(?:please )?(?:explain|tell me|help me understand|define|compare the|why|when|where|what(?:'s|’s)?|which|how|can i|should|could i|will|would|is|are|do i|does|do you|can you explain|can you tell|recommend|suggest|give me advice)\b/;
const mime = f => "image/"+(f==="jpg"?"jpeg":f);
const isPicturePlan = p => ["convert-image","smart-prep","compress-image","resize-image"].includes(p?.slug);
const pdfWarning = "PDF compression turns pages into images. Text, links and form fields lose their interactivity. Keep the original if you need them.";
const pngNote = "PNG keeps the rendered image sharp. The copy can be larger, and converting a JPEG can’t restore detail it already lost.";
const niceSize = bytes => bytes>=1000000 ? +(bytes/1000000).toFixed(2)+" MB" : bytes>=1000 ? +(bytes/1000).toFixed(1)+" KB" : bytes+" bytes";

function compressionAdvice(kind,q,detail=false,prior) {
  const pdf = kind==="pdf" || (!kind && /\bpdf\b/.test(q));
  const archive = kind && !["image","pdf"].includes(kind);
  const zip = option("Keep originals in ZIP",plan("create-zip"));
  const smart = option("Smaller photo", prior?.slug==="smart-prep" ? prior : plan("smart-prep"));
  const png = option("Lossless PNG",plan("convert-image",{format:"image/png"}));
  const choices = pdf ? [option("Compress scans",prior?.slug==="compress-pdf"?prior:plan("compress-pdf")),zip] : archive ? [zip] : [smart,png];
  let body = detail
    ? "Imagine a screenshot with tiny letters. JPEG can blur the edges to save space. PNG stores repeated patterns so the same pixels come back when you open it."
    : "Lossy compression makes files smaller by discarding detail. A JPEG photo can look almost identical, but fine text may blur.\n\nLossless compression keeps all the data it encodes. A PNG keeps screenshot text sharp, though it may take more space.";
  let tip = pdf ? pdfWarning+" ZIP keeps the PDF intact, but may barely reduce its size."
    : archive ? "A ZIP preserves each file byte for byte. Files that are already compressed may barely shrink."
    : /\b(screenshot|logo|line art|transparent|diagram|text)\b/.test(q)
    ? "Use PNG for sharp text, clean edges or transparency. Choose a smaller JPEG only if the upload limit matters more."
    : "For a strict photo upload limit, use JPEG or lossy WebP. For screenshots and logos, choose PNG.";
  if (detail && !archive && !pdf)
    tip = "Use SmartPrep for a size limit. Choose PNG to avoid another lossy encode. A PNG can be larger than the original.";
  if (/\bwebp\b/.test(q) && !pdf && !archive) tip="WebP supports both modes. SmartPrep uses lossy JPEG or WebP to meet a size limit. Choose PNG here to avoid another lossy encode.";
  if (!pdf && !archive && /smart ?prep|prepmallow|\bpie\b|do you use/.test(q)) tip="SmartPrep uses lossy JPEG or WebP to meet a size limit. Choose PNG in Convert images for lossless encoding.";
  if (!pdf && !archive && /without (?:any )?(?:losing|quality loss)|no (?:quality )?loss/.test(q)) tip="Try PNG at the original dimensions. It may be larger. If every byte must stay the same, put the original in a ZIP instead.";
  if ((pdf || archive) && !detail) body="Lossy compression throws away some detail to save space. Lossless compression lets you recover the original data exactly.";
  if ((pdf || archive) && detail) body="A ZIP gives you the same file when you unpack it. A compressed scan trades some fine detail for fewer bytes.";
  return {text:body+"\n\n"+tip,topic:"compression",choices,detail,question:q};
}

export function makeAdvisor(tools) {
  const guide=makeGuide(tools);
  const byTitle=new Map(tools.map(t=>[t.title.toLowerCase(),t]));
  const byFAQ=new Map(tools.map(t=>[t.faq[0].toLowerCase().replace(/[?!. ]+$/,""),t]));
  const toolFor = p => tools.find(t=>t.slug===p?.slug);
  const forPlan = (p,help=false,text) => {
    const tool=toolFor(p);
    if (!tool) return {text:"Choose a file type and the result you want."};
    const note = p.slug==="compress-pdf" ? pdfWarning
      : p.slug==="smart-prep" ? "SmartPrep checks the final size and dimensions. Set a limit per photo. Leave both dimensions blank if the form only asks for a file size."
      : p.slug==="convert-image" && p.settings.format==="image/png" ? pngNote
      : p.slug==="compress-image" && p.settings.format==="image/png" ? "I’ll try a full-size PNG. If it exceeds your limit, I’ll tell you without switching to JPEG or reducing the dimensions."
      : tool.short;
    return help ? {text:text||note,choices:[option(tool.title,p)],topic:"tool",plan:p}
      : {text:text||note,plan:p,draft:true};
  };
  return function advise(question, context, last={}, current) {
    const q=question.toLowerCase().trim().replace(/\s+/g," ").replace(/[?!. ]+$/,"");
    const kind=context?.kind, previous=current||last.plan;
    const asking=advice.test(q);
    const yes=affirmative.test(q);
    const more=explain.test(q);
    const loss=lossless.test(q), reduced=lossy.test(q);
    const exact=byTitle.get(q);
    if (exact) return forPlan(plan(exact.slug));
    const faq=byFAQ.get(q);
    if (faq) return forPlan(plan(faq.slug),true,faq.faq[1]);
    const asksMode = (loss && reduced) || ((loss || reduced) && (asking || /[?]$/.test(question)) && !/^(?:can|could|would) you (?:use|make|compress|convert|prepare)/.test(q));
    const compareFormats = !/\b(?:make|shrink|compress|reduce|resize|convert|export|turn|save)\b/.test(q) && /\b(?:png|jpe?g|webp|heic)\b/.test(q) && (/\b(?:vs|versus|better|or|difference|best|smaller|compare)\b/.test(q)||/^(?:is|what|which|explain|when|why|should)\b/.test(q));
    if (/^(?:no|no thanks|stop|cancel|never mind|nevermind|just (?:chat|advice))$/.test(q))
      return {text:"Okay. I’ll leave your files alone. You can ask a question or choose a different task.",dismiss:true};
    if (/\b(?:don['’]t|do not|never)\b/.test(q) && !asking)
      return {text:"I haven’t applied any changes. What should stay the same, and what would you like to change?",dismiss:true};
    if (/^(what(?:['’]s| is)|explain|define) (?:a |an )?(?:lossless|lossy)(?: compression)?$/.test(q) || /^(?:lossy|lossless) compression$/.test(q))
      return compressionAdvice(kind,q,false,previous);
    if (more && last.topic==="compression") {
      if(last.detail) return {...last,text:kind==="pdf" ? "Keep the PDF intact in a ZIP if text or forms matter. For scanned pages and a strict limit, try a compressed copy." : "For a 200 KB photo upload, try SmartPrep. For a logo with small lettering, choose PNG. To preserve every original file byte, choose ZIP.",detail:false};
      return compressionAdvice(kind,q,true,previous);
    }
    if (/^(?:can you |please )?(?:give me (?:some )?advice|help me|what (?:should|can) i use|recommend(?:ed)? (?:some )?settings|how (?:can|do) i prep(?:are)? (?:my |an? |this )?(?:files?|photos?|images?|pdf))$/.test(q) || more && kind && !previous && !last.reading && !last.model) {
      if (kind==="pdf"||/\bpdf\b/.test(q)) return {text:"For a scanned PDF that’s too large, try Balanced detail and check the small print. If you need selectable text, keep the original and export only the pages you need.",choices:[option("Compress scans",plan("compress-pdf")),option("Extract pages",plan("pdf-extract"))]};
      if (kind==="image" || !kind) return {text:"Start with the upload form’s size limit and accepted formats. Use JPEG for photos, PNG for screenshots, and set exact dimensions only when required.",choices:[option("Fit an upload limit",plan("smart-prep")),option("Convert an image",plan("convert-image"))]};
    }
    if (/\b(?:what|why|how|which|explain|define)\b/.test(q)&&/\b(?:dpi|ppi|resolution|megapixels?)\b/.test(q) && !/\bconvert|resize/.test(q))
      return {text:"Pixel dimensions tell you how much detail an image has. DPI means dots per inch. When turning a PDF page into an image, higher DPI creates more pixels and a larger file. Start at 120 for sharing or try 200 for fine print.",choices:[option("PDF to images",plan("pdf-to-images"))],topic:"resolution"};
    if (asksMode || compareFormats || /^(?:explain |what is |what['’]s |how does )?(?:file |image |photo |pdf |data )?compression(?: work)?$/.test(q) || /^(?:lossy|lossless)$/.test(q)&&!last.choices&&!kind&&!previous) {
      const answer = compressionAdvice(kind,q,false,previous);
      if (compareFormats && !asksMode && (!kind || kind==="image")) {
        answer.text="JPEG works well for photos. PNG keeps text and transparency sharp. WebP can save space and supports transparency, but check which formats the upload form accepts.";
        if (/\bheic\b/.test(q)) answer.text="HEIC stores photos efficiently, but some upload forms reject it. Export a JPEG for compatibility, or PNG if you want to avoid another lossy encode.";
        answer.choices=[option("Export JPEG",plan("convert-image",{format:"image/jpeg"})),option("Export PNG",plan("convert-image",{format:"image/png"})),option("Export WebP",plan("convert-image",{format:"image/webp"}))];
      }
      return {...answer,question};
    }
    if (context?.conflict)
      return {text:"The file header and name disagree. Check the file before conversion.",choices:[option("Check file",plan("check-file"))]};
    if (context?.attached && /(?:how (?:big|large|heavy)|what(?:['’]s| is) (?:the |my |its )?(?:file )?(?:size|type|format)|what (?:format|type)|how many (?:kilo)?bytes|^file (?:size|type)|^what file)/.test(q))
      return {text:context.label+" · "+niceSize(context.bytes)+(context.count>1?" total":"")+".",choices:[option("Check requirements",plan("check-file"))]};
    if (last.choices && !yes) {
      const match=last.choices.find(choice=>choice.label.toLowerCase()===q);
      if(match)return forPlan(match.plan);
    }
    if (yes || /^(?:the )?(?:first|second|third|last)(?: one| option)?$/.test(q)) {
      const options=last.choices||[];
      const index=/first/.test(q)?0:/second/.test(q)?1:/third/.test(q)?2:/last/.test(q)?options.length-1:-1;
      if(index>=0 && options[index])return forPlan(options[index].plan);
      if (options.length>1) return {...last,text:"Which result do you want? Choose an option or tell me the upload limit."};
      const chosen=options[0]?.plan || current || last.plan;
      if(chosen) return forPlan(chosen);
      if (last.pending) return {...last,text:"Is it a photo or a PDF? You can attach it here."};
      if (!kind) return {text:"What should I prepare? Attach a file or tell me the format and the result you need."};
    }
    if(more && previous && !last.reading) {
      const t=toolFor(previous);
      if(t)return {...forPlan(previous,true,t.description+"\n\n"+(last.detail?t.faq[1]:t.steps.join(" "))),detail:!last.detail};
    }
    if(more && !kind && !last.topic && !last.reading && !last.model) return {text:"Which part should I explain? You can ask about formats, file size, privacy or a tool."};

    const target = [...q.matchAll(/(-?\d+(?:\.\d+)?)\s*([kmg]i?b|bytes?)\b/g)].at(-1);
    const dimensions = q.match(/(-?\d+)\s*(?:px\s*)?(?:x|×|by)\s*(-?\d+)(?:\s*px)?\b/);
    if (!target && /\d\s*(?:k|m|kilobytes?|megabytes?)\b/.test(q) && small.test(q))
      return {text:"Please give the limit in KB or MB, such as 150 KB or 1.5 MB.",dismiss:true};
    const newFormat = q.match(/\b(?:webp|png|jpg|jpeg)\b/g)?.at(-1);
    const editing = /\b(?:compress|shrink|reduce|smaller|resize|fit|convert|export|make|save|prep(?:are)?|use|turn|change|switch|as|instead|to)\b/.test(q);
    const pdf = kind==="pdf" || (!kind && (/\bpdfs?\b/.test(q) || previous?.slug==="compress-pdf" && !image.test(q)));
    const picture = kind==="image" || (!kind && (image.test(q)||isPicturePlan(previous)||!!dimensions));
    const review = /\b(?:check|inspect|verify)\b/.test(q);
    const limit = target && Number(target[1]) * (target[2]==="mb"?1000:1);
    const cap = pdf || review ? 80000 : 25000;
    const asKB = limit ? String(limit) : undefined;
    if (context?.attached && target && /^(?:is|will|does|can i)\b/.test(q) && /\b(?:fit|below|under|within|exceed|over)\b/.test(q) &&
      !/\b(?:compress|make|convert|shrink|reduce|resize)\b/.test(q) && limit>0 && limit<=80000 && /^(?:kb|mb)$/.test(target[2]) && Number.isInteger(limit)) {
      const fits=context.bytes<=limit*1000;
      const asksOver=/\b(?:over|exceed)\b/.test(q);
      const candidate=kind==="image"?option("Fit the limit",plan("smart-prep",{target:asKB})):kind==="pdf"?option("Compress scans",plan("compress-pdf",{targetPdfKB:asKB})):null;
      return {text:(fits!==asksOver?"Yes. ":"No. ")+(context.count>1?"Together the files are ":"The file is ")+niceSize(context.bytes)+" ("+context.bytes+" bytes). The limit is "+limit+" KB.",choices:[
        ...(!fits && candidate && limit<=cap?[candidate]:[]),option("Check each file",plan("check-file",{maxKB:asKB}))]};
    }
    if (target && (!/^(?:kb|mb)$/.test(target[2]) || !Number.isInteger(limit) || limit<5 || limit>cap || /\d,\d/.test(q)))
      return {text:"Use a size from 5 to "+cap+" KB. For example, 0.5 MB is 500 KB.",dismiss:true};
    if(dimensions && (+dimensions[1]<1 || +dimensions[2]<1 || +dimensions[1]>6000 || +dimensions[2]>6000 || dimensions[1]*dimensions[2]>24000000))
      return {text:"Use 1 to 6,000 pixels per side, up to 24 million pixels total.",dismiss:true};
    if(pdf && /\b(protect|encrypt|set (?:a )?password|add (?:a )?password)\b/.test(q) && !/remove|open|unlock/.test(q))
      return {text:"I can open a protected PDF with its existing password or redact an area. Adding a password isn’t available.",dismiss:true};
    if (/\b(video|mp4|mp3|audio|music|rar|7z|translate|translation|remove background)\b/.test(q) && !/in (this|the) (file|document)/.test(q))
      return {text:"That task isn’t available here. I can help with images, PDFs, Office files, text or ZIP archives.",dismiss:true};

    const generic = /^(?:(?:can|could|would) you |please |help me )?(?:prep(?:are)?|process|fix|optimi[sz]e)(?: (?:a|an|my|this|these|the|it|them|files?|for me|photos?|images?|pdfs?|documents?|for upload|please))*$/.test(q);
    if(kind==="image" && /\b(?:what|how|which|can i|should)\b/.test(q) && /(?:tiny text|readable|legible|blurry|keep.*sharp|keep.*quality)/.test(q))return {text:"Keep the original dimensions and try PNG first for sharp text. If you need a smaller photo, try a high-quality JPEG or WebP and zoom in to check the small print before sharing.",choices:[option("Full-size PNG",plan("convert-image",{format:"image/png"})),option("Set a size limit",plan("smart-prep"))]};
    if (kind==="image" && /\b(?:read|copy|extract|recognize|find)\b.*\b(?:words|text|writing)\b/.test(q)) return forPlan(plan("image-ocr"),asking);
    if (kind && !["image","pdf"].includes(kind) && (small.test(q)||target) && !review && !/\bzip\b/.test(q))
      return {text:"I can package the originals in a ZIP without losing any data. It may not meet a specific size limit. If the upload requires a PDF, convert the document first.",choices:[option("Create ZIP",plan("create-zip")),option("Word to PDF",plan("word-pdf")),option("Text to PDF",plan("text-pdf"))]};
    if ((generic || yes) && kind && (!/for upload/.test(q)||!picture)) {
      const groups = kind==="image" ? ["smart-prep","convert-image","images-to-pdf","image-ocr"]
        : kind==="pdf" ? ["merge-pdf","compress-pdf","pdf-word","pdf-extract","file-summary"]
        : ["word-pdf","text-pdf","excel-pdf","slides-pdf","text-word","file-summary","open-zip","create-zip","check-file"];
      const choices=groups.filter(id=>id!=="merge-pdf"||context.count>1).map(id=>plan(id)).map(p=>option(toolFor(p).title,p));
      return {text:"What do you need from "+(context.count>1?"these files":"this file")+"? You can also type a size limit or output format.",choices};
    }
    if(generic && !kind && !picture && !pdf) return {text:"Attach your file and tell me what the upload form accepts. Include a size limit, dimensions or output format if you have them."};
    if (generic && !kind && pdf) return {text:"Attach a PDF to prepare a smaller copy, edit its pages or turn it into Word.",choices:[option("Compress scans",plan("compress-pdf")),option("PDF to Word",plan("pdf-word"))]};
    if (last.pending && /^(?:(?:a|an) )?(?:image|photo|picture|pdf)$/.test(q))
      return forPlan(plan(pdf?"compress-pdf":"smart-prep",last.limit?{[pdf?"targetPdfKB":"target"]:last.limit}:{}));
    const converting = /\b(?:to|as|into)\s+(?:an? )?(?:pdf|word|docx|excel|xlsx|pptx|text|txt|png|jpe?g|webp|images?)\b/.test(q);
    const compression = small.test(q) || !!target || loss || reduced || generic;
    if (kind==="image" && /\b(?:make|turn|convert|save|export|as|to)\b.*\b(?:docx|word|xlsx|pptx)\b/.test(q)) return {text:"For a photo of a document, extract the printed text first. Use that text in the next task to make a Word file.",choices:[option("Read text",plan("image-ocr"))]};
    if (!review && !/\b(?:workflow|watermark|batch|zip|archive|rename|metadata|crop|ocr|extract|merge|split|rotate|collage)\b/.test(q)) {
      if (pdf && compression && !converting) {
        if (loss || /keep (?:the )?(?:links|text|forms)|without flattening/.test(q))
          return {text:pdfWarning+" A ZIP keeps the PDF intact if the recipient accepts archives.",choices:[option("Create ZIP",plan("create-zip"))]};
        const settings = previous?.slug==="compress-pdf"?{...previous.settings}:{};
        if (target) settings.targetPdfKB=asKB;
        return forPlan(plan("compress-pdf",settings),asking);
      }
      if (!kind && !pdf && !picture && compression && !last.choices && !loss && !reduced) {
        return {pending:true,limit:asKB,text:"Is it a photo or a PDF? You can attach it or tell me the type.",choices:[
          option("Photo",plan("smart-prep",target?{target:asKB}:{})),
          option("PDF",plan("compress-pdf",target?{targetPdfKB:asKB}:{}))]};
      }
      if ((!kind || kind==="image") && !pdf && !/\b(?:pdf|word|docx|txt)\b/.test(q) &&
          (compression || dimensions || newFormat && (editing||q===newFormat || isPicturePlan(previous)))) {
        const old = isPicturePlan(previous)?previous.settings:{};
        const out = newFormat && mime(newFormat);
        const format = out || old.smartFormat || old.format;
        const keepPng = loss || !reduced && format==="image/png";
        const max = asKB || old.target;
        const w=dimensions?.[1]||old.compressWidth||old.width, h=dimensions?.[2]||old.compressHeight||old.height;
        if(loss && (dimensions || out==="image/jpeg" || out==="image/webp"))
          return {text:"Resizing changes pixels, and the JPEG and WebP settings here use lossy compression. For a full-size still image, choose PNG.",choices:[option("Keep full size as PNG",plan("convert-image",{format:"image/png"}))],dismiss:true};
        if(keepPng && max && (w||h))return {text:"I can check a full-size PNG against the limit or resize a PNG separately. Which matters more?",choices:[option("Check PNG size",plan("compress-image",{format:"image/png",target:max})),option("Resize PNG",plan("resize-image",{width:w,height:h,format:"image/png",fit:"pad"}))],dismiss:true};
        if(keepPng && max) return forPlan(plan("compress-image",{format:"image/png",target:max}),asking);
        if(keepPng && (!w || loss)) return forPlan(plan("convert-image",{format:"image/png"}),asking);
        if(max || compression && !dimensions) {
          const settings={};
          if(max)settings.target=max;
          if(w&&h)Object.assign(settings,{compressWidth:w,compressHeight:h});
          if(format && format!=="image/png")settings.smartFormat=format;
          return forPlan(plan("smart-prep",settings),asking);
        }
        if(w&&h) return forPlan(plan("resize-image",{width:w,height:h,fit:"pad",...(format&&format!=="auto"?{format}:{})}),asking);
        if(out)return forPlan(plan("convert-image",{format:out}),asking,asking?
          "Open Convert images, choose "+(out==="image/jpeg"?"JPEG":"WebP")+" and adjust quality. Use SmartPrep instead if the form specifies a maximum file size.":undefined);
      }
    }
    if (kind==="image" && /(?:^pdf$|\b(?:to|as|into|make|create)(?: a)? pdf\b)/.test(q))
      return forPlan(plan("images-to-pdf"),asking);
    if (!kind && /^(?:convert|turn|make) (?:it|this|my file|this file) (?:to|into|as) (?:a )?(?:pdf|word|docx|xlsx|text)$/.test(q))
      return {text:"What format are you starting with? Attach the file so I can choose the right converter."};
    if (/\b(?:what is|what['’]s|explain|define) (?:a |an )?pdf$/.test(q))
      return {text:"A PDF is a document that keeps its page layout across devices. Use it for forms, scans or documents people should see as printed.",choices:[option("Photos to PDF",plan("images-to-pdf")),option("Word to PDF",plan("word-pdf"))]};
    if (/\b(?:what is|what['’]s|explain|define) (?:a |an )?ocr\b/.test(q))
      return {text:"OCR turns a picture of printed text into editable words. PIE reads printed English offline. Check names and numbers before saving.",choices:[option("Read image text",plan("image-ocr")),option("Read scanned PDF",plan("pdf-ocr"))]};
    if (!kind && !previous && /^(?:convert|transform|make|turn) (?:this|it|my file|these files)$/.test(q)) return {text:"Attach the file and tell me which format you need, like PNG, PDF or Word."};
    const local = guide(question,{...last,plan:previous});
    const proposed=documentPlan(question,context,previous);
    const appHelp=/\b(?:prepmallow|pie|offline|internet|wifi|upload my files|settings|privacy|file limits|import limit|saved files|saved tools|originals?|overwrite|favo[u]?rites?)\b/.test(q);
    const operation=/\b(?:compress|convert|resize|smaller|export|shrink|extract|summari[sz]e|merge|split|rotate|crop|watermark|zip|ocr|password|file type|metadata|word count|how many words|add page|delete page|scan|save as)\b/.test(q);
    const readable=context?.attached && context.formats.every(f=>toolFor(plan("file-summary")).accepts.includes(f));
    if (readable && !appHelp && !operation && !proposed && !target && (asking || !local.plan || local.rankedMatch || last.reading && more))
      return {reading:true,model:true};
    if (proposed) {
      const settings={...(local.plan?.slug===proposed.slug?local.plan.settings:{}),...proposed.settings};
      return forPlan(plan(proposed.slug,settings),asking,asking?toolFor(proposed)?.description:undefined);
    }
    if (local.plan) {
      if(local.rankedMatch && !operation && !asking && !editing) return {model:true,uncertain:true};
      return forPlan(local.plan,asking,asking?local.text:undefined);
    }
    if (local.uncertain || /^(?:hello|hey|hi|hiya|thanks|thank you)( pie)?$/.test(q)) return {...local,model:true};
    return local;
  };
}

export function toolSuggestions(tools,context,q) {
  if(context&&!context.conflict&&/\b(which tools|choices|options|poll|suggest tools|what (can|could|should) (i|you|we|pie) do|show tools|what are my options)\b/i.test(q))
    return actionChoices(tools,context,q).slice(0,9);
}
