/* Copyright (C) 2026 Saaim Sohail
 * SPDX-License-Identifier: GPL-3.0-only
 */
import type { Tool } from "./catalog";
import type { Settings } from "./settings";

export type IntentMatch = {
  id: string;
  slug: string; // Tool slug, or "__workflows__" to open the Unified Workflow Hub
  title: string;
  subtitle: string;
  badge: string;
  settings: Partial<Settings>;
  score: number;
};

type AliasRule = {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  badge: string;
  phrases: string[];
  patterns?: RegExp[];
  settings?: Partial<Settings>;
};

export const INTENT_ALIAS_DICTIONARY: AliasRule[] = [
  {
    id: "scan-cnic",
    slug: "id-card-scanner",
    title: "Scan ID Card / CNIC (Front & Back)",
    subtitle: "Dual-side guided capture onto a single true-scale A4 sheet with verification watermark",
    badge: "ID-1 Preset",
    phrases: ["scan cnic", "cnic pdf", "cnic front back", "nadra card", "scan id card", "driver license scan", "national id scan", "two sided id", "both sides id"],
    patterns: [/\b(cnic|nadra|id\s*card|driver'?s?\s*licen[cs]e|voter\s*id)\b/i],
    settings: { idCardType: "id1", idLayout: "vertical", idScale: "true", idWatermark: true },
  },
  {
    id: "scan-passport",
    slug: "id-card-scanner",
    title: "Scan Passport Page",
    subtitle: "Aligned TD3 passport spread onto A4 or Letter PDF",
    badge: "Passport Preset",
    phrases: ["scan passport", "passport pdf", "passport copy", "travel document scan"],
    patterns: [/\bscan\b.*\bpassport\b|\bpassport\b.*\b(scan|copy|pdf)\b/i],
    settings: { idCardType: "passport", idLayout: "vertical", idScale: "true" },
  },
  {
    id: "scan-receipt",
    slug: "document-scanner",
    title: "Receipt Scanner (High-Contrast B&W)",
    subtitle: "Adaptive threshold sharpens faded thermal paper receipts",
    badge: "Receipt Mode",
    phrases: ["scan receipt", "thermal receipt", "faded receipt", "expense receipt", "bill scan", "invoice scan"],
    patterns: [/\b(receipt|thermal\s*paper|bill\s*scan)\b/i],
    settings: { scanMode: "receipt", scanFilter: "bw", scanOutput: "pdf" },
  },
  {
    id: "scan-book",
    slug: "document-scanner",
    title: "Book Spread Scanner (Auto Spine Split)",
    subtitle: "Capture a 2-page spread and split down the center spine into sequential pages",
    badge: "Book Mode",
    phrases: ["scan book", "book pages", "split book spine", "two page spread", "double page scan", "textbook scan"],
    patterns: [/\b(book\s*scan|scan\s*(?:a\s*)?book|two[- ]page\s*spread|book\s*spread|spine\s*split)\b/i],
    settings: { scanMode: "book", scanFilter: "auto", scanOutput: "pdf" },
  },
  {
    id: "scan-document",
    slug: "document-scanner",
    title: "Smart Document Scanner",
    subtitle: "Multi-page edge detection, perspective crop & shadow cleanup",
    badge: "Multi-Page Scan",
    phrases: ["scan document", "camscanner", "camera scan", "scan to pdf", "document camera", "deskew document", "perspective crop", "remove shadow scan", "multi page scan"],
    patterns: [/\b(cam\s*scanner|scan\s+(?:a\s+|my\s+)?(?:doc|document|paper|page|notes|sheet)|camera\s+scan)\b/i],
    settings: { scanMode: "document", scanFilter: "auto", scanOutput: "pdf" },
  },
  {
    id: "searchable-ocr-pdf",
    slug: "searchable-pdf",
    title: "Make Scan Searchable (OCR PDF)",
    subtitle: "Embed an invisible selectable text layer over scanned pages",
    badge: "On-Device OCR",
    phrases: ["searchable pdf", "make pdf searchable", "ocr pdf layer", "selectable scan", "embed ocr"],
    patterns: [/\bsearchable\s+pdf\b|\bmake\b.*\bpdf\b.*\bsearchable\b/i],
    settings: { scanFilter: "original" },
  },
  {
    id: "sign-stamp",
    slug: "sign-stamp-pdf",
    title: "Sign, Stamp & Date PDF",
    subtitle: "Draw a transparent signature and place approval or date stamps",
    badge: "Signature Studio",
    phrases: ["sign pdf", "draw signature", "add signature", "stamp pdf", "date stamp", "approve pdf", "annotate pdf", "e-sign"],
    patterns: [/\b(sign|signature|stamp|annotate)\b.*\b(pdf|doc|document|page)?\b/i],
    settings: { stampDate: true },
  },
  {
    id: "lock-pdf",
    slug: "pdf-lock",
    title: "Lock PDF with Password",
    subtitle: "Encrypt a PDF locally with AES-256 password protection",
    badge: "128-Bit Lock",
    phrases: ["lock pdf", "password protect pdf", "add password to pdf", "encrypt pdf", "secure pdf", "protect pdf"],
    patterns: [/\b(lock|encrypt|protect|add\s+password|set\s+password)\b.*\bpdf\b|\bpdf\b.*\b(password|lock|encrypt)\b/i],
    settings: {},
  },
  {
    id: "unlock-pdf",
    slug: "pdf-unlock",
    title: "Unlock Protected PDF",
    subtitle: "Open a password-protected PDF using its known password",
    badge: "Unlock Copy",
    phrases: ["unlock pdf", "remove pdf password", "open encrypted pdf", "decrypt pdf"],
    patterns: [/\b(unlock|decrypt|remove\s+password|open\s+protected)\b.*\bpdf\b/i],
    settings: {},
  },
  {
    id: "shrink-pdf",
    slug: "compress-pdf",
    title: "Shrink / Compress PDF",
    subtitle: "Reduce scanned or photo-heavy PDF size to a target KB/MB",
    badge: "Size Reducer",
    phrases: ["shrink pdf", "compress pdf", "reduce pdf size", "make pdf smaller", "smaller pdf", "pdf too large", "pdf under 500kb", "pdf under 1mb"],
    patterns: [/\b(shrink|compress|reduce|smaller|lighter)\b.*\bpdf\b|\bpdf\b.*\b(smaller|under|below|shrink|compress)\b/i],
    settings: { scanDetail: "balanced" },
  },
  {
    id: "shrink-photo",
    slug: "smart-prep",
    title: "Shrink Photo for Upload Form (SmartPrep)",
    subtitle: "Hit exact KB limits (50 KB, 100 KB, 200 KB) and portal pixel dimensions",
    badge: "SmartPrep",
    phrases: ["shrink photo", "shrink image", "compress photo", "reduce image size", "passport photo size", "portal upload photo", "photo under 100kb", "photo under 200kb", "make picture smaller"],
    patterns: [
      /\b(shrink|compress|reduce|fit|make|resize|export|prepare)\b.*\b(photo|image|picture|jpg|jpeg|png|webp|avif|selfie)\b|\b(passport|portal|application)\s+photo\b/i,
      /\b(webp|jpe?g|png|avif)\b.*\b(\d+\s*(kb|mb)|\d{2,4}\s*[x×]\s*\d{2,4})\b/i,
    ],
    settings: { target: "200" },
  },
  {
    id: "combine-photos-grid",
    slug: "image-collage",
    title: "Combine Photos into Grid Collage",
    subtitle: "Stitch 2+ photos side-by-side or in a clean grid",
    badge: "Photo Grid",
    phrases: ["combine photos", "stitch photos", "side by side photos", "photo grid", "merge pictures", "join images", "collage"],
    patterns: [/\b(combine|stitch|join|grid|collage|side[- ]by[- ]side)\b.*\b(photos?|images?|pictures?)\b/i],
    settings: { collageColumns: "2" },
  },
  {
    id: "photos-to-pdf",
    slug: "images-to-pdf",
    title: "Images / Photos to PDF Creator",
    subtitle: "Combine gallery images into an A4 or Letter PDF with page management",
    badge: "PDF Creator",
    phrases: ["photos to pdf", "images to pdf", "jpg to pdf", "png to pdf", "pictures to pdf", "make pdf from photos", "gallery to pdf", "heic to pdf"],
    patterns: [/\b(photos?|images?|pictures?|jpe?gs?|pngs?|heic)\b.*\b(to|into|as)\s+pdf\b|\bpdf\s+from\s+(photos?|images?|pictures?)\b/i],
    settings: { pageSize: "a4", orientation: "auto" },
  },
  {
    id: "merge-pdfs",
    slug: "merge-pdf",
    title: "Merge / Combine PDFs",
    subtitle: "Join multiple PDF files in custom order while keeping text selectable",
    badge: "PDF Merger",
    phrases: ["merge pdf", "combine pdf", "join pdfs", "concatenate pdf", "put pdfs together", "stitch pdf"],
    patterns: [/\b(merge|combine|join|stitch|append)\b.*\bpdfs?\b/i],
    settings: {},
  },
  {
    id: "strip-exif",
    slug: "remove-image-metadata",
    title: "Strip Photo GPS & EXIF Metadata",
    subtitle: "Remove hidden camera and location coordinates before sharing",
    badge: "Privacy Clean",
    phrases: ["remove exif", "strip metadata", "remove gps", "hide photo location", "clean photo privacy", "strip geotag"],
    patterns: [/\b(exif|gps|geotag|location|metadata)\b/i],
    settings: {},
  },
  {
    id: "extract-image-text",
    slug: "image-ocr",
    title: "Extract Text from Photo / Screenshot (OCR)",
    subtitle: "Copy printed text locally from an image or screenshot",
    badge: "Image OCR",
    phrases: ["image to text", "photo to text", "screenshot to text", "copy text from image", "read text from photo", "ocr image"],
    patterns: [/\b(ocr|read\s+text|copy\s+text|extract\s+text)\b.*\b(image|photo|picture|screenshot)\b/i],
    settings: {},
  },
  {
    id: "convert-heic",
    slug: "convert-image",
    title: "Convert HEIC / PNG / WebP to JPG",
    subtitle: "Batch convert iPhone HEIC and modern formats offline",
    badge: "Format Converter",
    phrases: ["heic to jpg", "iphone photo to jpg", "webp to png", "png to jpg", "jpg to webp", "convert image format"],
    patterns: [/\b(heic|webp|png|jpe?g|avif)\s+(to|into)\s+(jpe?g|png|webp)\b/i],
    settings: { format: "image/jpeg" },
  },
  {
    id: "multi-step-workflow",
    slug: "__workflows__",
    title: "Multi-Step Workflow Builder",
    subtitle: "Chain 2–5 local tools into a reusable one-tap offline pipeline",
    badge: "Workflow Hub",
    phrases: ["workflow builder", "multi step workflow", "chain tools", "automate files", "pipeline", "batch recipe", "scan enhance compress"],
    patterns: [/\b(workflow\s*builder|multi[- ]?step|chain\s+tools|pipeline|recipe\s+hub)\b/i],
    settings: {},
  },
];

/**
 * Extracts natural-language parameters (target KB/MB, pixel dimensions, paper size, format)
 * from a search query and merges them cleanly onto the matched intent preset.
 */
export function extractNaturalSettings(query: string, slug: string): Partial<Settings> {
  const q = query.toLowerCase();
  const patch: Partial<Settings> = {};

  const sizeMatch = q.match(/\b(\d+(?:\.\d+)?)\s*(kb|mb)\b/);
  if (sizeMatch) {
    const kb = Math.round(Number(sizeMatch[1]) * (sizeMatch[2] === "mb" ? 1000 : 1));
    if (kb >= 5 && kb <= 80000) {
      if (slug === "compress-pdf" || slug === "images-to-pdf" || slug === "document-scanner") {
        patch.targetPdfKB = String(kb);
      } else if (slug === "smart-prep" || slug === "compress-image" || slug === "photo-workflow" && kb <= 25000) {
        patch.target = String(Math.min(25000, kb));
      } else if (slug === "check-file") {
        patch.maxKB = String(kb);
      }
    }
  }

  const dimsMatch = q.match(/\b(\d{2,4})\s*[x×]\s*(\d{2,4})\b/);
  if (dimsMatch) {
    const w = Number(dimsMatch[1]);
    const h = Number(dimsMatch[2]);
    if (w >= 16 && h >= 16 && w <= 6000 && h <= 6000) {
      if (slug === "resize-image") {
        patch.width = String(w);
        patch.height = String(h);
      } else if (slug === "smart-prep" || slug === "compress-image" || slug === "photo-workflow") {
        patch.compressWidth = String(w);
        patch.compressHeight = String(h);
      }
    }
  }

  if (/\bletter\b/.test(q) && ["images-to-pdf", "document-scanner", "id-card-scanner"].includes(slug)) {
    patch.pageSize = "letter";
  } else if (/\ba4\b/.test(q) && ["images-to-pdf", "document-scanner", "id-card-scanner"].includes(slug)) {
    patch.pageSize = "a4";
  }

  if (/\bside[- ]by[- ]side\b|\bhorizontal\b/.test(q) && slug === "id-card-scanner") {
    patch.idLayout = "side-by-side";
  }

  if (/\b(to|as|make(?:\s+a)?)\s+png\b/.test(q) && slug === "convert-image") {
    patch.format = "image/png";
  } else if (/\bwebp\b/.test(q)) {
    if (slug === "convert-image" || slug === "compress-image") patch.format = "image/webp";
    if (slug === "smart-prep") patch.smartFormat = "image/webp";
  } else if (/\b(to|as|make(?:\s+a)?)\s+jpe?g\b/.test(q)) {
    if (slug === "convert-image" || slug === "compress-image") patch.format = "image/jpeg";
    if (slug === "smart-prep") patch.smartFormat = "image/jpeg";
  }

  if (/\bgrayscale\b|\bblack\s*(?:and|&)\s*white\b|\bb&w\b/.test(q)) {
    if (slug === "compress-pdf") patch.grayscale = true;
    if (slug === "document-scanner") patch.scanFilter = /\bb&w\b|\bblack\s*(?:and|&)\s*white\b/.test(q) ? "bw" : "grayscale";
  }

  return patch;
}

function tokenizeQuery(input: string): string[] {
  return (input.toLowerCase().match(/[a-z0-9]+/g) || []).filter(Boolean);
}

/**
 * Matches a natural-language user query against the structured Intent Alias Dictionary,
 * returning high-confidence pre-configured tool intents ranked by specificity.
 */
export function matchIntentAliases(query: string, catalog?: Tool[]): IntentMatch[] {
  const normalized = query.trim().toLowerCase().replace(/\s+/g, " ");
  if (normalized.length < 2) return [];
  if (/\b(?:not|never|don't|do not)\b/.test(normalized)) return [];

  const qTokens = tokenizeQuery(normalized);
  const validSlugs = catalog ? new Set([...catalog.map(t => t.slug), "__workflows__"]) : null;
  const results: IntentMatch[] = [];

  for (const rule of INTENT_ALIAS_DICTIONARY) {
    if (validSlugs && !validSlugs.has(rule.slug)) continue;
    let bestScore = 0;

    for (const phrase of rule.phrases) {
      if (normalized === phrase) {
        bestScore = Math.max(bestScore, 100);
      } else if (normalized.includes(phrase)) {
        bestScore = Math.max(bestScore, 88);
      } else if (phrase.includes(normalized) && normalized.length >= 4) {
        bestScore = Math.max(bestScore, 74);
      } else {
        const pTokens = tokenizeQuery(phrase);
        if (pTokens.length > 0 && qTokens.length > 0) {
          const hitCount = qTokens.filter(qt => pTokens.some(pt => pt === qt || (qt.length >= 3 && pt.startsWith(qt)))).length;
          if (hitCount === qTokens.length && hitCount >= 2) {
            bestScore = Math.max(bestScore, 78);
          } else if (hitCount >= 2 && hitCount / pTokens.length >= 0.66) {
            bestScore = Math.max(bestScore, 64);
          }
        }
      }
    }

    if (rule.patterns) {
      for (const pattern of rule.patterns) {
        if (pattern.test(normalized)) {
          bestScore = Math.max(bestScore, 84);
        }
      }
    }

    if (bestScore >= 62) {
      const extracted = extractNaturalSettings(normalized, rule.slug);
      const mergedSettings = { ...rule.settings, ...extracted };
      const limitBadge = mergedSettings.targetPdfKB
        ? `${mergedSettings.targetPdfKB} KB Target`
        : mergedSettings.target && extracted.target
          ? `${mergedSettings.target} KB Limit`
          : mergedSettings.compressWidth && mergedSettings.compressHeight
            ? `${mergedSettings.compressWidth}×${mergedSettings.compressHeight} px`
            : rule.badge;

      results.push({
        id: rule.id,
        slug: rule.slug,
        title: rule.title,
        subtitle: rule.subtitle,
        badge: limitBadge,
        settings: mergedSettings,
        score: bestScore + (Object.keys(extracted).length > 0 ? 6 : 0),
      });
    }
  }

  results.sort((a, b) => b.score - a.score);
  // Deduplicate by slug+id keeping top 4 intent presets
  const seen = new Set<string>();
  return results.filter(item => {
    const key = item.slug + ":" + item.badge;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 4);
}

/**
 * Ranks catalog tools combining exact title/short/description matching, search keywords,
 * and structured intent alias boosts so the Liquid-Glass Search Bar feels instantaneous.
 */
export function searchCatalogWithIntents(
  query: string,
  tools: Tool[],
  keywords: Record<string, string> = {}
): { intents: IntentMatch[]; tools: Tool[] } {
  const trimmed = query.trim();
  if (!trimmed) return { intents: [], tools };

  const intents = matchIntentAliases(trimmed, tools);
  const intentBoost = new Map<string, number>();
  for (const intent of intents) {
    if (intent.slug !== "__workflows__") {
      intentBoost.set(intent.slug, Math.max(intentBoost.get(intent.slug) || 0, intent.score));
    }
  }

  const words = trimmed.toLowerCase().split(/\s+/).filter(Boolean);
  const scored: { tool: Tool; score: number }[] = [];

  for (const tool of tools) {
    const title = tool.title.toLowerCase();
    const short = tool.short.toLowerCase();
    const haystack = [title, short, tool.group, tool.description, tool.slug.replace(/-/g, " "), keywords[tool.slug] || ""]
      .join(" ")
      .toLowerCase();

    const everyWord = words.every(w => haystack.includes(w));
    const aliasScore = intentBoost.get(tool.slug) || 0;
    if (!everyWord && aliasScore === 0) continue;

    let score = aliasScore;
    if (title === trimmed.toLowerCase()) score += 120;
    else if (title.startsWith(trimmed.toLowerCase())) score += 80;
    else if (title.includes(trimmed.toLowerCase())) score += 55;
    for (const w of words) {
      if (title.includes(w)) score += 25;
      else if (short.includes(w)) score += 12;
      else if (haystack.includes(w)) score += 5;
    }
    scored.push({ tool, score });
  }

  scored.sort((a, b) => b.score - a.score);
  return { intents, tools: scored.map(s => s.tool) };
}
