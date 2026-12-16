// SPDX-License-Identifier: GPL-3.0-only
// Apply the same checks to the stream and the final answer. Compare tokens so
// punctuation and Markdown cannot turn an echo into an apparent answer.
const tokens = text => text.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
const words = text => tokens(text).join(" ");

export function checkedReply(raw, question, turns = [], partial = false) {
  const text = raw?.trim() || "";
  if (!text || /<\||\ufffd|(?:^|\n)\s*(?:tool|poll|system|user|assistant|file_excerpt|question)\s*:/i.test(text)) return "";
  const normalized = words(text);
  if (!normalized) return "";
  for (const prompt of [question,...turns.map(t => t.question)]) {
    const query = words(prompt);
    if (query && (query === normalized || (partial && query.startsWith(normalized)))) return "";
  }
  if (turns.length && words(turns.at(-1).answer) === normalized) return "";
  if (/^(?:(?:yes|no|ok|okay|sure|done|lossy|lossless)[.?! ]*|(?:reading (?:question|answer)|thinking on this device)\b.*)$/i.test(text)) return "";
  if (/\b(?:i(?:['’]ve| have)? (?:already |successfully )?(?:saved|converted|compressed|processed|prepared|uploaded|resized|deleted|attached)|(?:your|the) (?:file|document|image|pdf) (?:is ready|has been)|as (?:a|an) (?:text.based |ai )*(?:language model|ai)|i (?:cannot|can['’]t|don['’]t have the (?:ability|capability) to) (?:process|edit|prepare|access|convert) (?:your |any )?files)\b/i.test(text)) return "";
  const lines = text.split(/\n+/).map(s=>s.trim()).filter(Boolean);
  if (lines.every(s=>/[:：]$/.test(s)) || /[:：]$/.test(text)) return "";
  const significant = lines.map(words).filter(Boolean);
  if (new Set(significant).size < significant.length) return "";
  const list = normalized.split(" ");
  for(let width=1;width<=Math.min(16,Math.floor(list.length/3));width++){
    for(let i=width*2;i<list.length;i++){
      let repeated=true;
      for(let j=0;j<width;j++){
        if(list[i-j]!==list[i-j-width]||list[i-j]!==list[i-j-2*width]){repeated=false;break;}
      }
      if(repeated)return "";
    }
  }
  // A short complete reaction may stream. Hide fragments until we can
  // distinguish a real sentence from a paraphrased heading.
  if (partial && !/[.!?。！？]["'”)]?(?:\s|$)/.test(text)) return "";
  if (!partial && list.length>18 && !/[.!?。！？]["'”)]?$/.test(text)) {
    const complete = text.match(/^([\s\S]+[.!?。！？])\s+/);
    return complete ? checkedReply(complete[1],question,turns) : "";
  }
  return text;
}

export function modelFallback(local, context) {
  if (local.reading) return local.passage
    ? "I couldn’t confirm an answer. The closest passage I found is below.\n\n" + local.passage
    : "I couldn’t find readable text. For a scan, try printed English OCR.";
  if (local.text && !local.uncertain) return local.text;
  if (context?.kind==="image") return "Do you want a smaller upload, a different format, or the text from this image? Give me a size limit or choose a task.";
  if (context?.kind==="pdf") return "I can shrink a scanned PDF, extract pages or make the text editable. Which result do you need?";
  return "I’m unsure what you mean. Tell me the file type and your goal, such as “make a 200 KB photo” or “turn a PDF into Word”.";
}

// For numbers and dates, prefer showing the highest-ranked source sentence
// to inventing a number or borrowing it from a lower-ranked, unrelated line.
export function supportedNumbers(answer, passage="") {
  const numbers = s => s.replace(/\bp\.\d+\s/g,"").match(/\d+(?:[.,]\d+)*/g)||[];
  const evidence = new Set(numbers(passage));
  return numbers(answer).every(n=>evidence.has(n));
}
