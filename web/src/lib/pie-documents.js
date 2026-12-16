// SPDX-License-Identifier: GPL-3.0-only
// Return an editable draft, never an instruction to run anything.
export function documentPlan(question,context,previous){
  const q=question.trim().toLowerCase().replace(/[?!. ]+$/,"")
    .replace(/\b(?:make|convert|save|turn|export)\s+(?:it|this|that|this file|my file)\s+(?=(?:an? )?(?:editable )?(?:word|docx|pdf|excel|xlsx|csv|text|txt|png|jpg|jpeg)\b)/,"to ");
  if(/\b(do not|don't|never|cancel|stop)\b/.test(q))return null;
  const source=context?.formats?.[0]||q.match(/\b(pdf|word|docx|odt|text|xlsx|excel|pptx|powerpoint|csv|tsv|txt)\b/)?.[1];
  const pdf=source==="pdf", word=["docx","odt","word"].includes(source);
  const sheets=["xlsx","excel","csv","tsv"].includes(source);
  const slides=["pptx","powerpoint"].includes(source);
  const notes=["txt","text","md","json","html","xml","log","tsv","csv"].includes(source);
  if(!(pdf||word||sheets||slides||notes))return null;
  const settings={};
  let slug;
  const page=q.match(/\bpages?\s*(\d+(?:\s*[-–,]\s*\d+)*)/);
  if(/\b(compare|difference|diff)\b/.test(q))slug="file-compare";
  else if(/\b(summari[sz]e|summary|key points|tldr|highlights)\b/.test(q))slug="file-summary";
  else if(/word count|count (?:the )?words|how many words|statistics/.test(q))slug="file-statistics";
  else if(/\b(?:to|into|as|make|create|export)\s+(?:a |an )?(?:editable )?(?:word|docx)\b/.test(q)||/^(word|docx)$/.test(q))
    slug=pdf?(/scan|ocr/.test(q)?"pdf-ocr-word":"pdf-word"):notes?"text-word":null;
  else if(!pdf&&(/\b(?:to|as|into|make|create|export)\s+(?:a )?pdf\b/.test(q)||q==="pdf"))
    slug=word?"word-pdf":slides?"slides-pdf":sheets?"excel-pdf":"text-pdf";
  else if(/\bhtml\b/.test(q)&&/to |web page|as /.test(q))slug="office-html";
  else if(/(?:to|as) (?:an? )?(?:xlsx|excel)|^excel$/.test(q))slug=pdf?"pdf-excel":"csv-excel";
  else if(/(?:to|as) csv/.test(q))slug="excel-csv";
  else if(word&&/merge|join|combine/.test(q))slug="combine-word";
  else if(word&&/replace|find and/.test(q)){
    slug="word-replace";
    const match=question.match(/replace\s+["“]?(.+?)["”]?\s+with\s+["“]?(.+?)["”]?$/i);
    if(match){settings.find=match[1];settings.replace=match[2];}
  }else if(!pdf&&/extract|to text|as text|to txt/.test(q))slug="office-text";
  else if(pdf){
    const match=[
      [/powerpoint|pptx|to slides/,"pdf-slides"],[/\b(ocr|scanned|scan to text)\b/,"pdf-ocr"],
      [/remove (?:the )?(?:properties|metadata)|strip metadata|clean metadata/,"pdf-clean"],
      [/delete (?:the )?(?:pages?|\d)|remove (?:the )?pages?/,"pdf-delete"],[/duplicate/,"pdf-duplicate"],
      [/rotate|turn (?:the )?page/,"pdf-rotate"],[/reverse/,"pdf-reverse"],[/blank page/,"pdf-blank"],
      [/extract (?:pages?|\d)|keep (?:only )?page/,"pdf-extract"],[/crop|trim margins/,"pdf-crop"],
      [/resize|a4|a5|letter size/,"pdf-resize"],[/\bsign\b|signature/,"pdf-sign"],
      [/redact|black out|hide .*area/,"pdf-redact"],[/highlight/,"pdf-highlight"],
      [/add (?:a )?(?:note|text)|annotate|type on/,"pdf-note"],[/fill (?:in |out )?|edit form/,"pdf-fill"],
      [/flatten form/,"pdf-flatten"],[/raster|flatten/,"pdf-raster"],[/unlock|open protected|remove (?:the )?password/,"pdf-unlock"],
      [/merge|combine|join/,"merge-pdf"],[/reorder|organize|rearrange/,"organize-pdf"],
      [/split|divide/,"split-pdf"],[/page numbers|number pages/,"number-pdf"],
      [/extract text|to text|as text/,"extract-pdf-text"],[/watermark/,"watermark-file"],
      [/to (?:an? )?(?:png|jpg|jpeg|image)/,"pdf-to-images"]
    ].find(([pattern])=>pattern.test(q));
    slug=match?.[1];
    if(!slug&&previous&&/^(?:only |just |instead |and )?pages? \d/.test(q))slug=previous.slug;
    if(slug==="pdf-rotate"&&(!previous||/rotate|left|right|counter|90|180|270/.test(q)))settings.angle=/left|counter|270/.test(q)?"270":q.includes("180")?"180":"90";
    if(slug==="pdf-resize")settings.paper=q.includes("letter")?"letter":q.includes("a5")?"a5":"a4";
    if(slug==="pdf-blank"&&page)settings.insertAfter=page[1];
    else if(page)settings[["pdf-extract","pdf-duplicate","pdf-delete"].includes(slug)?"selected":["pdf-sign","pdf-redact","pdf-highlight"].includes(slug)?"signPage":"range"]=page[1];
  }
  if(pdf && page && ["pdf-word","pdf-slides","pdf-ocr-word","pdf-excel"].includes(slug))settings.range=page[1];
  return slug?{slug,settings:{...(slug===previous?.slug?previous.settings:{}),...settings}}:null;
}
export function actionChoices(tools,context,question=""){
  const priorities=context?.count>1?["merge-pdf","combine-word","file-compare","image-collage","photo-workflow","create-zip"]:
    ["pdf-word","word-pdf","slides-pdf","excel-pdf","text-pdf","text-word","compress-pdf","pdf-sign","smart-prep","image-ocr","images-to-pdf","file-summary","pdf-ocr","open-zip","office-text","word-replace"];
  const words=[...new Set((question.toLowerCase().match(/[a-z0-9]+/g)||[]).filter(w=>w.length>2&&!/^(which|what|how|with|for|these|this|the|file|files|tools|can|you|suggest|choices|options|are|use|give|show|want|please|and|from|should|could|fit|poll)$/.test(w)))];
  const rank=t=>{
    const title=(t.title+" "+t.slug).toLowerCase(),summary=t.short.toLowerCase();
    return (priorities.indexOf(t.slug)<0?100:priorities.indexOf(t.slug))-words.reduce((n,w)=>n+(title.includes(w)?400:summary.includes(w)?110:0),0);
  };
  return tools.slice().sort((a,b)=>rank(a)-rank(b));
}
