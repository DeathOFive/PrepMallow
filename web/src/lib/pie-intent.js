// SPDX-License-Identifier: GPL-3.0-only
// Local nearest-neighbour classifier. Each example is an editable training utterance.
const examples = {
  "smart-prep": ["reduce photo size", "make picture smaller for an upload", "shrink image for application", "fit photo below upload limit"],
  "image-ocr": ["turn screenshot into editable words", "copy writing from a picture", "transcribe a photographed receipt", "recognize printed words"],
  "extract-pdf-text": ["copy selectable words from pdf", "export pdf text to a text file", "extract writing from pdf document"],
  "images-to-pdf": ["turn photos into a pdf document", "make a pdf from pictures", "put images into a pdf"],
  "merge-pdf": ["join two pdf documents", "combine several pdf files", "merge pdf documents together"],
  "privacy-review": ["find email addresses", "check document for personal information", "look for card numbers", "scan for identity numbers"],
  "verify-download": ["compare file checksum", "check downloaded file fingerprint", "compare publisher hash"],
  "photo-workflow": ["save a photo recipe", "batch prepare and rename pictures", "reuse saved photo settings"],
  "create-zip": ["bundle files together", "pack files into an archive", "create a zip folder"],
  "document-scanner": ["scan paper document with camera", "straighten skewed document photo", "camscanner multi page document", "split two page book spread", "clean shadow from scanned receipt"],
  "id-card-scanner": ["scan cnic front and back", "put both sides of id card on one page", "scan national identity card or passport"],
  "searchable-pdf": ["make scanned pdf searchable", "add invisible ocr text layer to scan"],
  "sign-stamp-pdf": ["draw handwritten signature and date stamp on pdf", "place approval stamp on pdf page"],
  "pdf-lock": ["lock pdf document with password", "encrypt pdf file before sharing"],
};
const stop = new Set("a an the this my please to from for into in and as of can you i it".split(" "));
function tokens(text) {
  return new Set((text.toLowerCase().match(/[a-z]+/g) || []).filter(w => !stop.has(w)).map(w => w.length > 4 && w.endsWith("s") ? w.slice(0,-1) : w));
}
const rows = Object.entries(examples).flatMap(([slug, lines]) => lines.map(line => ({ slug, words: tokens(line) })));
const weight = new Map();
for (const { words } of rows) for (const word of words) weight.set(word, (weight.get(word) || 0) + 1);
for (const [word, frequency] of weight) weight.set(word, (1 + Math.log((rows.length + 1) / (frequency + 1))) ** 2);
const norm = words => Math.sqrt([...words].reduce((sum, word) => sum + (weight.get(word) || 12), 0));
export function predictIntent(text) {
  const query = tokens(text);
  const scores = new Map();
  for (const { slug, words } of rows) {
    const shared = [...words].filter(w => query.has(w));
    if (shared.length < 2) continue;
    const dot = shared.reduce((sum, word) => sum + weight.get(word), 0);
    const score = dot / (norm(query) * norm(words));
    scores.set(slug, Math.max(scores.get(slug) || 0, score));
  }
  const [best, next] = [...scores].sort((a,b) => b[1] - a[1]);
  return best && best[1] >= .55 && best[1] - (next?.[1] || 0) >= .12 ? best[0] : null;
}
