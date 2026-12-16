// SPDX-License-Identifier: GPL-3.0-only
import { pageSelection } from "./file-utils";
import { describeFiles } from "./pie-files.js";
export function makeExecutor(tools,defaultSettings,kindOf,runTool,accepts,MAX_FILES,MAX_FILE_BYTES,MAX_TOTAL_BYTES){
 return async function executePie(plan, files, progress, signal) {
  const tool=tools.find(t=>t.slug===plan.slug);
  if(!tool || !files.length || files.length>MAX_FILES || files.some(f=>f.size>MAX_FILE_BYTES) || files.reduce((n,f)=>n+f.size,0)>MAX_TOTAL_BYTES) throw new Error("Choose supported files within PrepMallow’s limits.");
  const context=await describeFiles(files,kindOf);
  if(context.conflict && tool.slug!=="check-file") throw new Error("Inspect the file header first.");
  const entries=files.map((file,index)=>({id:String(index),file,kind:kindOf(file)}));
  if((tool.single && entries.length!==1) || (tool.accepts ? context.formats.some(f=>!tool.accepts.includes(f)) : entries.some(e=>!accepts(tool.intake,e.kind)))) throw new Error("This tool does not accept the selected files.");
  if(["merge-pdf","image-collage"].includes(tool.slug) && entries.length<2) throw new Error("Choose at least two files.");
  // Only known settings and the catalog's allowlisted tool routes can reach the runner.
  const settings={...defaultSettings};
  for(const [key,value] of Object.entries(plan.settings)) {
    if(Object.hasOwn(defaultSettings,key) && typeof value===typeof defaultSettings[key] && (typeof value!=="object" || ["area","formValues"].includes(key))) Object.assign(settings,{[key]:value});
  }
  let pages=[];
  let archiveSelection=[];
  signal.throwIfAborted();
  if(tool.slug==="organize-pdf") {
    const {pdfPageCount}=await import("./pdfs");
    const count=await pdfPageCount(files[0]);
    if(!count) throw new Error("This PDF has no pages.");
    pages=pageSelection(settings.range,count).map(index=>({index,keep:true,rotation:settings.rotation}));
  }
  let skipped=[];
  if(tool.slug==="open-zip") {
    const {readArchive}=await import("./archives.js");
    const archive=await readArchive(files[0],signal);
    archiveSelection=archive.filter(entry=>!entry.unavailable);
    skipped=archive.filter(entry=>entry.unavailable).map(entry=>entry.path+" · "+entry.unavailable);
  }
  signal.throwIfAborted();
  const result=await runTool(tool.slug,entries,settings,pages,progress,signal,archiveSelection);
  signal.throwIfAborted();
  return {...result,errors:[...skipped,...result.errors]};
}
}
