// SPDX-License-Identifier: GPL-3.0-only
import {signatureKind} from "./pie-rules.js";

const types = {
  pdf: ["PDF", "pdf"], png: ["PNG", "image"], jpg: ["JPEG", "image"], jpeg: ["JPEG", "image"],
  webp: ["WebP", "image"], gif: ["GIF", "image"], heic: ["HEIC", "image"], heif: ["HEIF", "image"],
  avif: ["AVIF", "image"], bmp: ["BMP", "image"], image: ["Image", "image"], photo: ["Image", "image"],
  zip: ["ZIP", "zip"], txt: ["TXT", "text"], text: ["Text", "text"], csv: ["CSV", "text"],
  plain: ["Text", "text"], markdown: ["Markdown", "text"], json: ["JSON", "text"], md: ["Markdown", "text"], log: ["Log", "text"],
  docx: ["DOCX", "document"], word: ["DOCX", "document"], odt: ["ODT","document"], pptx: ["PPTX","document"],
  powerpoint: ["PPTX","document"], xlsx: ["XLSX","document"], excel: ["XLSX","document"], mp4: ["MP4", "other"],
  html: ["HTML","text"], htm: ["HTML","text"], tsv: ["TSV","text"], xml: ["XML","text"]
};
const known = key => Object.hasOwn(types, key) ? types[key] : null;
const mimeTypes = {
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document":"docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":"xlsx",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation":"pptx",
  "application/vnd.oasis.opendocument.text":"odt", "text/tab-separated-values":"tsv",
  "text/plain":"txt", "text/markdown":"md", "text/html":"html", "text/csv":"csv",
  "application/json":"json","application/xml":"xml","application/pdf":"pdf"
};
export function documentType(file) {
  const ext = /\.([a-z0-9]+)$/i.exec(file.name)?.[1].toLowerCase();
  if (ext==="htm") return "html";
  if (known(ext)) return ext;
  return mimeTypes[file.type] || ext || "other";
}
const extensions = Object.keys(types).join("|");
const typeOnly = new RegExp("^(?:(?:i (?:have|have got)|i['’]ve got|it['’]s|it is|my file is|this is)\\s+)?(?:an?\\s+)?(?:[a-z]+/)?\\.?("+extensions+")(?:\\s+(?:files?|images?|documents?|archives?))?[.! ]*$", "i");

function describe(entries, attached, conflict = false) {
  const kinds = [...new Set(entries.map(e => e.kind))];
  const kind = kinds.length === 1 ? kinds[0] : "mixed";
  const labels = [...new Set(entries.map(e => e.label))].join(" / ");
  const bytes = entries.reduce((sum,e) => sum + (e.size || 0), 0);
  const count = entries.length;
  const slug = conflict ? "check-file" : kind === "pdf" ? (count > 1 ? "merge-pdf" : "organize-pdf")
    : kind === "image" ? (count > 1 ? "photo-workflow" : "smart-prep")
    : kind === "zip" && count === 1 ? "open-zip" : kind === "text" && count === 1 ? "privacy-review"
    : count > 1 ? "create-zip" : "check-file";
  const label = count === 1 ? labels + " file" : count + " files (" + labels + ")";
  const facts = (attached ? "Selected locally: " : "Mentioned type only: ") + label +
    (attached ? ", " + bytes + " bytes total" : "") +
    (conflict ? ". Reported type and header disagree. Inspect first." : ".");
  const detected = count === 1 && conflict && entries[0].kind === "image" ? entries[0].detected : undefined;
  return {kind, label, facts, slug, attached, conflict, count, bytes, detected, formats:entries.map(e=>e.ext || e.label.toLowerCase())};
}

export function mentionedType(text) {
  const match = typeOnly.exec(mimeTypes[text.trim().toLowerCase()] || text.trim());
  if (match) {
    const [label, kind] = known(match[1].toLowerCase());
    return describe([{label, kind, ext:({word:"docx",excel:"xlsx",powerpoint:"pptx",text:"txt",plain:"txt",markdown:"md",htm:"html"})[match[1].toLowerCase()]||match[1].toLowerCase()}], false);
  }
  const explicit = /^(?:[a-z]+\/|(?:[\w-]+)?\.)([a-z0-9][-+.a-z0-9]{0,30})$/i.exec(text.trim());
  if (!explicit) return null;
  const [label, kind] = known(explicit[1].toLowerCase()) || [explicit[1].toUpperCase(), "other"];
  return describe([{label, kind}], false);
}

function headerFormat(bytes) {
  const kind = signatureKind(bytes);
  const ascii = (from,to) => String.fromCharCode(...bytes.slice(from,to));
  if (kind === "pdf") return types.pdf;
  if (kind === "zip") return types.zip;
  if (kind === "image") {
    if (bytes[0] === 255) return types.jpeg;
    if (bytes[0] === 137) return types.png;
    if (ascii(0,2) === "BM") return types.bmp;
    return ascii(0,3) === "GIF" ? types.gif : types.webp;
  }
  if (ascii(4,8) === "ftyp") {
    if (["avif","avis"].includes(ascii(8,12))) return types.avif;
    if (["heic","heix","hevc","hevx"].includes(ascii(8,12))) return types.heic;
  }
  return null;
}

export async function describeFiles(files, kindOf) {
  const entries = await Promise.all(files.map(async file => {
    const reported = kindOf(file);
    const ext = documentType(file);
    const header = headerFormat(new Uint8Array(await file.slice(0,16).arrayBuffer()));
    const declared = [known(ext), known((file.type || "").split("/").at(-1))].filter(Boolean);
    const format = declared[0] || header;
    const kind = format?.[1] === "document" ? "document" : reported !== "other" ? reported : (format?.[1] || "other");
    // Office documents are ZIP containers. A HEIF container may hold HEIC images.
    const container = header?.[1] === "zip" && ["docx","xlsx","pptx","odt"].includes(ext);
    const different = item => item[0] !== header[0] && !["Image","HEIF"].includes(item[0]);
    const conflict = Boolean(header && !container && (header[1] !== kind || declared.some(different)));
    const label = conflict ? (declared[0]?.[0] || kind) + " (header " + header[0] + ")" :
      format?.[0] || (ext && ext.length < 10 ? ext.toUpperCase() : kind);
    const detected = header?.[1] === "image" ? ({JPEG:"jpeg", PNG:"png", WebP:"webp"})[header[0]] : undefined;
    return {label, kind, ext, size:file.size, conflict, detected};
  }));
  return describe(entries, true, entries.some(e => e.conflict));
}
