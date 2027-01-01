// Copyright (C) 2026 Saaim Sohail
// SPDX-License-Identifier: GPL-3.0-only
import { predictIntent } from "./pie-intent.js";

export function personalPatterns(text) {
  const emails = text.match(/\b[\w.+%-]{1,64}@[\w.-]{1,253}\.[a-z]{2,63}\b/gi) || [];
  const ids = text.match(/\b\d{5}-\d{7}-\d\b/g) || [];
  let cards = 0;
  for (const match of text.matchAll(/(?<!\d)(?:\d[ -]?){12,18}\d(?!\d)/g)) {
    const digits = match[0].replace(/\D/g, "");
    if (/^(\d)\1+$/.test(digits)) continue;
    let sum = 0;
    for (let i = digits.length - 1; i >= 0; i--) {
      let n = Number(digits[i]);
      if ((digits.length - 1 - i) % 2) n *= 2;
      sum += n > 9 ? n - 9 : n;
    }
    if (sum % 10 === 0) cards++;
  }
  return [["Email addresses", emails.length], ["CNIC patterns", ids.length], ["Possible payment cards", cards]];
}

const intents = [
  ["id-card-scanner", /\b(?:scan|capture|front\s*(?:and|&)\s*back)\b.*\b(cnic|nadra|id\s*card|passport|driver'?s?\s*licen[cs]e)\b|\b(cnic|id\s*card|nadra)\s+(?:scan|scanner|pdf|sheet)\b/],
  ["document-scanner", /\b(?:cam\s*scanner|document\s+scanner|scan\s+(?:a\s+|my\s+)?(?:document|receipt|book|paper|pages?)|two[- ]page\s+spread|spine\s+split)\b/],
  ["searchable-pdf", /\bsearchable\s+pdf\b|\bmake\b.*\bpdf\b.*\bsearchable\b/],
  ["pdf-lock", /\b(?:lock|encrypt|password[- ]protect|add\s+(?:a\s+)?password)\b.*\bpdf\b/],
  ["sign-stamp-pdf", /\b(?:sign\s+and\s+stamp|date\s+stamp|approval\s+stamp)\b|\b(?:draw\s+signature|stamp)\b.*\bpdf\b/],
  ["privacy-review", /\b(private|privacy|sensitive|personal details|cnic)\b/],
  ["verify-download", /\b(verify|checksum|sha-?256)\b/],
  ["extract-pdf-text", /\b(extract|read|copy)\b.*\bpdf\b.*\btext\b|\btext from (?:a |the )?pdf\b/],
  ["image-ocr", /\b(ocr|read text|text from (?:a |an )?(?:photo|image|screenshot))\b/],
  ["compress-pdf", /\b(compress|shrink|reduce)\b.*\bpdf\b|\bpdf\b.*\b(under|below|smaller)\b/],
  ["merge-pdf", /\b(merge|combine|join)\b.*\bpdfs?\b/],
  ["images-to-pdf", /\b(photos?|images?)\b.*\b(?:to|into|as)\s+(?:a\s+)?pdf\b/],
  ["image-collage", /\b(combine|stitch|collage|grid)\b.*\b(photos?|images?|pictures?)\b/],
  ["photo-workflow", /\b(workflow|recipe)\b/],
  ["create-zip", /\b(zip|archive)\b/],
  ["smart-prep", /\b(compress|shrink|fit|under|below|at most)\b/],
];
export function interpret(request) {
  const text = request.toLowerCase().trim();
  if (/\b(?:not|never|except|without)\b|don['’]t/.test(text)) return null;
  const slug = intents.find(([, pattern]) => pattern.test(text))?.[0] || predictIntent(text);
  if (!slug) return null;
  const settings = {};
  if (slug === "document-scanner") {
    if (/\breceipt\b/.test(text)) Object.assign(settings, { scanMode: "receipt", scanFilter: "bw" });
    else if (/\bbook\b|\bspread\b|\bspine\b/.test(text)) Object.assign(settings, { scanMode: "book", scanFilter: "auto" });
  }
  if (slug === "id-card-scanner" && /\bpassport\b/.test(text)) {
    settings.idCardType = "passport";
  }
  if (slug === "smart-prep" || slug === "photo-workflow" || slug === "compress-pdf") {
    const limit = text.match(/(-?\d+(?:\.\d+)?)\s*(mb|kb)\b/);
    if (/\b(?:gb|kib|mib|bytes?)\b/.test(text)) return null;
    if (limit) {
      const kb = Number(limit[1]) * (limit[2] === "mb" ? 1000 : 1);
      if (!Number.isInteger(kb) || kb < 5 || kb > (slug === "compress-pdf" ? 80000 : 25000)) return null;
      settings[slug === "compress-pdf" ? "targetPdfKB" : "target"] = String(kb);
    }
    if (slug === "compress-pdf") return { slug, settings };
    if (/\b(?:png|gif|avif)\b/.test(text)) return null;
    if (/\bwebp\b/.test(text)) settings.smartFormat = "image/webp";
    else if (/\bjpe?g\b/.test(text)) settings.smartFormat = "image/jpeg";
    const dims = text.match(/\b(\d+)\s*[x×]\s*(\d+)\b/);
    if (dims) {
      const [w, h] = dims.slice(1).map(Number);
      if (!w || !h || w > 6000 || h > 6000 || w * h > 24_000_000) return null;
      Object.assign(settings, { compressWidth: String(w), compressHeight: String(h) });
    }
  }
  return { slug, settings };
}

export function signatureKind(bytes) {
  const at = (...prefix) => prefix.every((byte, index) => bytes[index] === byte);
  const ascii = (start, end) => String.fromCharCode(...bytes.slice(start, end));
  if (ascii(0, 5) === "%PDF-") return "pdf";
  if (at(0x50, 0x4b, 3, 4) || at(0x50, 0x4b, 5, 6)) return "zip";
  if (at(0xff, 0xd8, 0xff) || at(137, 80, 78, 71, 13, 10, 26, 10) ||
    ["GIF87a", "GIF89a"].includes(ascii(0, 6)) || ascii(0, 2) === "BM" ||
    (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP")) return "image";
  return null;
}
