/* Copyright (C) 2026 Saaim Sohail
 * SPDX-License-Identifier: GPL-3.0-only
 */
import {documentTools} from "./doc-catalog.js";
export type Group = "Documents" | "Images" | "PDF" | "File utilities";
export type Intake = "image" | "pdf" | "zip" | "visual" | "any";

export type Tool = {
  slug: string;
  group: Group;
  title: string;
  short: string;
  seoTitle: string;
  description: string;
  intake: Intake;
  action: string;
  steps: [string, string, string];
  faq: [string, string];
  single?: boolean;
  accepts?: string[];
  fields?: string[];
  minimum?: number;
  maximum?: number;
  related?: string[];
};

const newTools: Tool[] = [
    {
        slug: "document-scanner", group: "Documents", title: "Smart document scanner",
        short: "Scan multi-page documents, books or receipts to crisp PDF.",
        seoTitle: "On-Device Multi-Page Document Scanner",
        description: "Capture or import up to 20 pages with automatic edge detection, 4-point perspective straightening, shadow cleanup, Book Spine split and thermal Receipt enhancement.",
        intake: "image", action: "Create scanned PDF",
        steps: ["Scan with camera or choose document photos.", "Adjust perspective corners, page order and enhancement filter.", "Export a clean PDF or JPEG set on your device."],
        faq: ["Does Smart document scanner require camera permission?", "On Android with Play Services it uses the system ML Kit scanner without requesting camera permission, and includes a full local perspective cropper on the web."],
        related: ["id-card-scanner", "searchable-pdf", "compress-pdf"],
    },
    {
        slug: "id-card-scanner", group: "Documents", title: "ID card & passport scanner",
        short: "Capture front and back onto one true-scale PDF page.",
        seoTitle: "Dual-Side CNIC, ID Card and Passport Scanner",
        description: "Guided front-and-back capture aligned to standard ID-1 card or passport proportions, stitched cleanly onto a single A4 or Letter sheet with an optional verification watermark.",
        intake: "image", action: "Create ID sheet",
        steps: ["Capture or choose the front and back of your card.", "Choose vertical or side-by-side layout on A4 or Letter.", "Optionally stamp a verification watermark and save your PDF."],
        faq: ["Will my CNIC or ID card print at true physical size?", "Yes. True-scale layout places standard ID-1 cards at 85.6 × 54 mm on A4 or US Letter paper."],
        related: ["document-scanner", "watermark-file", "pdf-lock"],
    },
    {
        slug: "searchable-pdf", group: "PDF", title: "Searchable PDF (OCR)",
        short: "Add an invisible selectable text layer to scans.",
        seoTitle: "Make Scanned PDFs and Photos Searchable Offline",
        description: "Recognize printed text on your device using ML Kit or local Tesseract OCR and embed a searchable, copyable text layer over scanned PDF pages or document images.",
        intake: "visual", action: "Create searchable PDF",
        steps: ["Choose a scanned PDF or document photos.", "Run on-device text recognition across pages.", "Save the searchable PDF and optional text transcript."],
        faq: ["How does a searchable PDF keep the original scan look?", "Each page keeps its crisp scanned image while an aligned invisible text layer lets you search and copy words."],
        related: ["document-scanner", "image-ocr", "pdf-ocr"],
    },
    {
        slug: "sign-stamp-pdf", group: "PDF", title: "Sign, stamp & annotate PDF",
        short: "Draw a transparent signature and place date stamps.",
        seoTitle: "Sign PDF and Add Date or Approval Stamps Locally",
        description: "Draw or import a transparent handwritten signature, drag to position and resize it on any PDF page, and add date stamps or custom approval badges.",
        intake: "pdf", single: true, action: "Apply signature & stamps",
        steps: ["Open a PDF and select the target page.", "Draw or import your signature and optional date or status stamp.", "Drag to position on the page preview and save a signed copy."],
        faq: ["Is Sign, stamp & annotate PDF a cryptographic certificate?", "It places a visual handwritten signature and stamp onto the page locally without sending your document anywhere."],
        related: ["pdf-lock", "document-scanner", "watermark-file"],
    },
    {
        slug: "pdf-lock", group: "PDF", title: "Lock PDF with password",
        short: "Encrypt a PDF locally before sharing it.",
        seoTitle: "Password Protect and Encrypt PDF Offline",
        description: "Protect a PDF with 128-bit standard password encryption directly on your device so recipients must enter your password to open it.",
        intake: "pdf", single: true, action: "Encrypt PDF",
        steps: ["Choose an unencrypted PDF.", "Enter and confirm a strong password.", "Save the encrypted PDF copy and store your password safely."],
        faq: ["Can PrepMallow recover a forgotten PDF password?", "No. Encryption happens locally on your device with no account or cloud recovery, so keep a note of your password."],
        related: ["pdf-unlock", "id-card-scanner", "privacy-review"],
    },
    {
        slug: "image-ocr", group: "Images", title: "Read text from an image",
        short: "Copy printed English text from a photo or screenshot.",
        seoTitle: "Offline Image OCR", description: "Read printed English using the bundled OCR model. Review, copy or save the recognized text.",
        intake: "image", action: "Read text", single: true,
        steps: ["Choose an image.", "Run offline recognition.", "Review and save the text."],
        faq: ["Which language is included?", "The bundled model reads printed English."],
        related: ["privacy-review", "extract-pdf-text"],
    },
    {
        slug: "privacy-review", group: "File utilities", title: "Review sensitive information",
        short: "Find likely personal details before sharing a file.",
        seoTitle: "Local File Privacy Review", description: "Check text, selectable PDF text or English text in images for email addresses, Pakistani CNIC patterns and possible payment card numbers. Only counts appear in the report.",
        intake: "any", action: "Review file", single: true,
        steps: ["Choose a text file, PDF or image.", "Run the local check.", "Review matches before sharing."],
        faq: ["Does this redact my file?", "This check reports patterns. It can miss information and does not redact your file."],
        related: ["remove-image-metadata", "image-ocr", "extract-pdf-text"],
    },
    {
        slug: "photo-workflow", group: "Images", title: "Photo workflows",
        short: "Resize and rename photos in one go.",
        seoTitle: "Batch Photo Preparation Workflow",
        description: "Combine optional grayscale and watermarking with SmartPrep size and dimension checks, sequential names, and ZIP packaging. Save your recipe on this device.",
        intake: "image", action: "Run workflow",
        steps: ["Select your photos.", "Set the recipe and upload requirements.", "Review verified outputs and save."],
        faq: ["Will the workflow overwrite my photos?", "No. It creates separate copies, and never packages failed files as successful results."],
        related: ["smart-prep", "create-zip", "check-file"],
    },
    {
        slug: "verify-download", group: "File utilities", title: "Verify a download",
        short: "Check a download against its original code.",
        seoTitle: "Verify a File SHA-256 Checksum",
        description: "Paste the expected SHA-256 from a trusted publisher and compare a selected file locally. A matching hash proves byte equality, not publisher identity.",
        intake: "any", single: true, action: "Verify checksum",
        steps: ["Find the publisher's trusted SHA-256.", "Select the downloaded file and paste the digest.", "Compare the result."],
        faq: ["Does a matching hash prove a file is safe?", "No. The expected hash must come from a trusted source; APK signing certificates must be verified separately."],
        related: ["check-file", "create-zip"],
    },
    {
        slug: "smart-prep", group: "Images", title: "SmartPrep",
        short: "Fit a photo to an upload form.",
        seoTitle: "Prepare Images for an Upload Size and Dimensions",
        description: "Enter a maximum file size, optional exact dimensions, and required format. SmartPrep compares supported encoders, creates fresh image copies, and checks the results before saving.",
        intake: "image", action: "Prepare photos",
        steps: ["Choose one or more photos.", "Enter the upload limit and any required dimensions or format.", "Review verified copies and save them."],
        faq: ["Will every photo meet the requirements?", "Only matching outputs are returned. If the constraints are too tight, SmartPrep explains what to change."],
        related: ["check-file", "compress-image", "remove-image-metadata"],
    },
    {
        slug: "image-collage", group: "Images", title: "Make a photo collage",
        short: "Combine photos into one tidy grid.",
        seoTitle: "Combine Photos Into a Collage",
        description: "Arrange multiple photos in a grid. Choose columns, spacing, tile size and background. Keep entire photos or crop them to fill each tile.",
        intake: "image", action: "Create collage",
        steps: ["Choose at least two photos.", "Arrange them and choose the grid layout.", "Create and save the combined image."],
        faq: ["Will the original photos change?", "No. The collage is a new file. Original photos stay untouched."],
        related: ["compress-image", "resize-image", "images-to-pdf"],
    },
    {
        slug: "number-pdf", group: "PDF", title: "Add PDF page numbers",
        short: "Add numbers and keep the text selectable.",
        seoTitle: "Add Page Numbers to a PDF",
        description: "Add centered footer numbers to all or selected pages, with a custom starting number and text size. Review pages that already have footer content.",
        intake: "pdf", single: true, action: "Add page numbers",
        steps: ["Choose an unencrypted PDF.", "Choose pages and starting number.", "Review and save the numbered copy."],
        faq: ["Can I skip the cover?", "Yes. Enter a range starting on page 2 and set the starting number to 1."],
        related: ["organize-pdf", "merge-pdf", "split-pdf"],
    },

    {
        slug: "crop-image",
        group: "Images",
        title: "Crop & rotate images",
        short: "Frame, rotate or flip a photo.",
        seoTitle: "Crop, Rotate & Flip Images Online",
        description: "Crop a photo with a live preview. Pick an aspect ratio, zoom and position the frame, then rotate or flip the image before downloading.",
        intake: "image",
        single: true,
        action: "Save cropped image",
        steps: ["Choose a photo and pick the shape of your crop.", "Zoom and position the frame. Rotate or flip the photo as needed.", "Choose an output format and save the cropped copy."],
        faq: ["How do I crop a photo into a square?", "Pick Square, then drag the preview or use the position sliders to frame the part of the photo you want to keep."],
        related: ["resize-image", "compress-image", "convert-image"],
    },
    {
        slug: "split-pdf",
        group: "PDF",
        title: "Split a PDF",
        short: "Make separate PDFs from pages or ranges.",
        seoTitle: "Split PDF by Page, Range or Chunk",
        description: "Split a PDF into individual pages, custom page ranges or parts of a fixed length. Download the new PDFs individually or together in a ZIP.",
        intake: "pdf",
        single: true,
        action: "Split PDF",
        steps: ["Choose a PDF.", "Split by individual page, custom page range or a fixed number of pages.", "Download the parts you need or save all of them in one ZIP."],
        faq: ["Can I get several multi-page PDFs out of one file?", "Yes. Choose Custom ranges and enter 1–3, 4–6, 8, for example. Each comma-separated range becomes its own PDF."],
        related: ["organize-pdf", "merge-pdf", "extract-pdf-text"],
    },
    {
        slug: "extract-pdf-text",
        group: "PDF",
        title: "Extract PDF text",
        short: "Copy or download selectable text.",
        seoTitle: "Extract Selectable Text From a PDF",
        description: "Extract selectable text from all or selected PDF pages. Preview and copy it, or save a single text file or one text file per page.",
        intake: "pdf",
        single: true,
        action: "Extract text",
        steps: ["Choose a PDF that contains selectable text.", "Choose a page range and whether to combine the text.", "Preview, copy or download the extracted text."],
        faq: ["Does this read text in scanned pages?", "This tool extracts text already embedded in a PDF. Image-only scans need optical character recognition (OCR) first."],
        related: ["pdf-to-images", "split-pdf", "organize-pdf"],
    },
    {
        slug: "open-zip",
        group: "File utilities",
        title: "Open a ZIP",
        short: "Pick files to take out of a ZIP.",
        seoTitle: "Open ZIP Files & Extract Selected Files",
        description: "Browse the files and folders in a ZIP, filter by name, and download only the entries you select. Selected files can also be packed into a new ZIP.",
        intake: "zip",
        single: true,
        action: "Extract selected files",
        steps: ["Choose a ZIP archive to see its contents.", "Search for the files you need and select them.", "Download the selected files or package them into a new ZIP."],
        faq: ["Which ZIPs can I open?", "PrepMallow opens standard, unencrypted ZIP archives that use Store or Deflate compression. ZIP64 and password-protected entries are unavailable."],
        related: ["create-zip", "rename-files", "check-file"],
    },
];

const updates: Record<string, Partial<Tool>> = {
    "compress-image": {
        description: "Shrink JPG, PNG, WebP and HEIC photos to a size limit such as 50 KB, 100 KB or 200 KB. Set a width, a height or both, and choose a background for transparent areas.",
        related: ["resize-image", "crop-image", "check-file"],
    },
    "resize-image": {
        description: "Resize a photo to exact pixel dimensions or fit it inside a box. Use presets, crop or pad to fit, and keep small images from being enlarged.",
        related: ["crop-image", "compress-image", "convert-image"],
    },
    "convert-image": {
        description: "Convert a batch of HEIC, JPG, PNG, WebP, AVIF, BMP or GIF images to JPG, PNG or WebP. Set the quality and keep or fill transparent areas.",
    },
    "images-to-pdf": {
        description: "Combine photos into a PDF. Set the paper size, margins and photo detail, and arrange one, two or four images on each sheet.",
        steps: ["Add your photos or photographed documents.", "Arrange them in order and choose the paper size, margins and layout.", "Create one PDF and review its pages before sharing."],
        faq: ["Can I put several photos on one PDF page?", "Yes. Choose two or four photos per sheet on a standard paper size. Match each photo uses a separate page for each image."],
    },
    "merge-pdf": {
        description: "Combine PDFs in your chosen order, with optional page ranges per file and blank pages for double-sided printing.",
        steps: ["Select two or more PDFs and arrange them in order.", "Optionally enter a page range for each document.", "Download the combined PDF."],
        related: ["split-pdf", "organize-pdf", "images-to-pdf"],
    },
    "organize-pdf": {
        description: "Preview PDF pages, change their order, rotate pages individually or in bulk, and export only the pages you select.",
        related: ["split-pdf", "merge-pdf", "pdf-to-images"],
    },
    "pdf-to-images": {
        description: "Render all or selected PDF pages as JPG, PNG or WebP. Choose a resolution, quality and filename prefix, then download the images.",
        related: ["extract-pdf-text", "split-pdf", "images-to-pdf"],
    },
    "compress-pdf": {
        description: "Shrink scans and photo-heavy PDFs. Choose the page range and detail, use grayscale if needed, and optionally aim for a maximum file size.",
        related: ["split-pdf", "organize-pdf", "check-file"],
    },
    "watermark-file": {
        description: "Add a visible text watermark to photos or selected PDF pages. Control the placement, text size, color and opacity in your browser.",
        faq: ["Can I watermark a copy for a specific recipient?", "Yes. Enter a note such as “For school registration only,” then choose its position, size and opacity. For PDFs, you can apply it to specific pages."],
    },
    "remove-image-metadata": {
        description: "Create fresh image copies without original EXIF, GPS or camera information. Keep the source format where supported or choose JPG, PNG or WebP.",
    },
    "rename-files": {
        description: "Rename a batch with numbering, prefixes, suffixes or text replacement. Change filename case and preview each name before downloading.",
    },
    "create-zip": {
        description: "Make a ZIP from individual files or a folder. Keep directory paths, choose a compression level and optionally add a top-level folder.",
        steps: ["Choose files or a folder you want to package.", "Name the archive and choose a compression level.", "Download the ZIP and attach it wherever ZIP files are accepted."],
        related: ["open-zip", "rename-files", "check-file"],
    },
    "check-file": {
        description: "Check size, format, image dimensions and PDF page limits before uploading. Generate SHA-256 checksums and download a CSV report.",
        related: ["compress-image", "resize-image", "compress-pdf"],
    },
};

export const homeDescription = "Free tools to crop and compress photos, merge or split PDFs, extract text, check files and open ZIP archives. PrepMallow processes files on your device.";

function upgradeCatalog(tools: Tool[]): Tool[] {
    return tools.map(tool => ({ ...tool, ...updates[tool.slug] })).concat(newTools);
}

export function relatedTools(tool: Tool, tools: Tool[]) {
    const others = tools.filter(item => item.slug !== tool.slug);
    const preferred = (tool.related || []).map(slug => others.find(item => item.slug === slug)).filter(Boolean);
    const remaining = others.filter(item => !preferred.includes(item));
    return preferred.concat(
        remaining.filter(item => item.group === tool.group),
        remaining.filter(item => item.group !== tool.group),
    ).slice(0, 3);
}

export function fileKindLabel(intake: Intake) {
    if (intake === "image") return "photo";
    if (intake === "pdf") return "PDF";
    if (intake === "zip") return "ZIP";
    return "file";
}

export const searchKeywords: Record<string, string> = {
    "smart-prep": "application form upload requirements passport photo target size verify batch automatic",
    "crop-image": "flip straighten square portrait landscape",
    "split-pdf": "separate burst cut break into parts",
    "extract-pdf-text": "copy pdf to txt plain text",
    "open-zip": "unzip unarchive extract unpack archive",
    "remove-image-metadata": "privacy remove location gps exif",
    "check-file": "inspect verify checksum sha256 upload limit",
};

export const tools = upgradeCatalog([
  {
    slug: "compress-image", group: "Images", title: "Compress images",
    short: "Make a photo small enough to upload.",
    seoTitle: "Compress Image to a Target Size in KB",
    description: "Shrink JPG, PNG, WebP and HEIC photos to a maximum file size, such as 50 KB, 100 KB or 200 KB. Set exact pixel dimensions too, and compare the result before downloading.",
    intake: "image", action: "Compress images",
    steps: ["Choose one or more photos.", "Set a maximum size in KB for each photo and pick JPG or WebP.", "Compare the new sizes and save your files."],
    faq: ["Can I get a photo under 100 KB?", "Yes. Set the limit to 100 KB and PrepMallow will check the actual exported size. Allow it to reduce pixel dimensions if your photo cannot reach the limit at its original size."],
  },
  {
    slug: "resize-image", group: "Images", title: "Resize images",
    short: "Set the width and height of a photo.",
    seoTitle: "Resize Image by Width and Height",
    description: "Resize a photo to exact pixel dimensions or fit it inside a box. Choose centered crop, padding or proportional scaling and export as JPG, PNG or WebP.",
    intake: "image", action: "Resize images",
    steps: ["Add your images.", "Enter a width and height in pixels, then choose how to fit the image.", "Preview and download the resized copies."],
    faq: ["How do I resize a photo without stretching it?", "Fit inside preserves the aspect ratio. Choose padding for an exact canvas size or center crop to fill the entire frame."],
  },
  {
    slug: "convert-image", group: "Images", title: "Convert images",
    short: "Switch between JPG, PNG and WebP.",
    seoTitle: "Convert HEIC, JPG, PNG and WebP Images",
    description: "Convert iPhone HEIC photos and other images to JPG, PNG or WebP in your browser. Convert a batch and download the results together.",
    intake: "image", action: "Convert images",
    steps: ["Choose HEIC, JPG, PNG, WebP, AVIF, BMP or GIF images.", "Pick a format. Use PNG or WebP to keep transparent areas.", "Download converted files individually or together as a ZIP."],
    faq: ["How do I turn an iPhone HEIC photo into a JPG?", "Choose your HEIC file, select JPG as the output format and run the conversion. The original stays on your device."],
  },
  {
    slug: "images-to-pdf", group: "PDF", title: "Photos to PDF",
    short: "Put your photos in a single PDF.",
    seoTitle: "Convert Photos to One PDF",
    description: "Combine JPG, PNG, HEIC and other photos into one PDF. Arrange the photos, pick A4 or US Letter, and set the page orientation and margins.",
    intake: "image", action: "Create PDF",
    steps: ["Add your photos or photographed documents.", "Arrange them in page order. Choose a page size and margins.", "Save a single PDF with one image per page."],
    faq: ["Can I make a PDF from several phone pictures?", "Yes. Add all the photos at once or in batches. Each image becomes a page, in the same order shown in the file list."],
  },
  {
    slug: "merge-pdf", group: "PDF", title: "Merge PDFs",
    short: "Combine PDFs in the order you choose.",
    seoTitle: "Merge PDF Files in Your Browser",
    description: "Combine multiple PDFs into a single PDF. Put the files in order and keep the original page sizes and selectable text.",
    intake: "pdf", action: "Merge PDFs",
    steps: ["Select two or more PDF files.", "Use the arrow buttons or drag the handles to arrange the documents.", "Download the combined PDF."],
    faq: ["Does merging turn PDF pages into pictures?", "PrepMallow copies the PDF pages so ordinary text stays selectable. Review the output if you rely on interactive forms, bookmarks or digital signatures."],
  },
  {
    slug: "organize-pdf", group: "PDF", title: "Organize PDF pages",
    short: "Reorder, rotate and extract pages.",
    seoTitle: "Reorder, Rotate & Extract PDF Pages",
    description: "See page previews, change PDF page order, rotate sideways scans or extract selected pages into a new PDF.",
    intake: "pdf", action: "Save PDF pages", single: true,
    steps: ["Choose a PDF to load the page previews.", "Move pages, rotate them or uncheck the ones you want to leave out.", "Download a PDF containing the pages you kept."],
    faq: ["Can I extract just a few pages from a PDF?", "Yes. Enter a range like 2–4, 7 or select pages individually. The export includes the selected pages in the order shown."],
  },
  {
    slug: "pdf-to-images", group: "PDF", title: "PDF to images",
    short: "Save pages as JPG or PNG.",
    seoTitle: "Convert PDF Pages to JPG or PNG",
    description: "Render all or selected PDF pages as individual JPG or PNG files. Choose a resolution and download them as a ZIP.",
    intake: "pdf", action: "Export images", single: true,
    steps: ["Open a PDF.", "Choose JPG or PNG, a resolution, and the pages you want.", "Save the images individually or in one ZIP."],
    faq: ["What resolution should I choose?", "120 DPI is a good starting point for sharing. Try 200 DPI for small text and finer detail, or 72 DPI for smaller files."],
  },
  {
    slug: "compress-pdf", group: "PDF", title: "Compress scanned PDFs",
    short: "Shrink a PDF made from scans.",
    seoTitle: "Compress Scanned PDFs in Your Browser",
    description: "Reduce the size of PDFs made from scans or photos. Choose image detail and optional grayscale, then compare the new file size.",
    intake: "pdf", action: "Compress PDFs",
    steps: ["Choose a PDF containing scans or photos.", "Select a detail level and optionally use grayscale.", "Check the size and readability of the downloaded PDF."],
    faq: ["What happens to selectable text and links?", "This tool rebuilds each page as an image. The new PDF has a visible copy of each page, with text, links and fields flattened."],
  },
  {
    slug: "watermark-file", group: "File utilities", title: "Add a watermark",
    short: "Stamp a note onto a photo or PDF.",
    seoTitle: "Add a Text Watermark to a PDF or Image",
    description: "Add a visible text watermark to photos and PDF pages. Control its placement, shade and opacity directly in your browser.",
    intake: "visual", action: "Add watermark",
    steps: ["Choose images, PDFs, or both.", "Type a watermark and pick a layout and opacity.", "Review and save the marked copies."],
    faq: ["Can I watermark a copy for a specific recipient?", "Yes. Enter text such as “For school registration only” and choose a diagonal, tiled or bottom placement. The mark is applied to each image or PDF page."],
  },
  {
    slug: "remove-image-metadata", group: "Images", title: "Remove photo metadata",
    short: "Share a copy without the location.",
    seoTitle: "Remove EXIF and GPS Metadata From Photos",
    description: "Create fresh copies of photos without their original EXIF, GPS and camera information. Review the photo and download a clean copy.",
    intake: "image", action: "Clean photos",
    steps: ["Choose the photos you want to share.", "Create fresh copies from the image pixels.", "Save the cleaned photos and keep the originals separately."],
    faq: ["Which metadata is removed?", "Original EXIF, GPS, IPTC and XMP data are dropped during re-encoding. Your browser may add standard format information such as image density."],
  },
  {
    slug: "rename-files", group: "File utilities", title: "Batch rename files",
    short: "Give a set of files consistent names.",
    seoTitle: "Batch Rename Files Online",
    description: "Rename files with a numbered sequence, an added prefix or a text replacement. Preview the new names and download a ZIP of the renamed copies.",
    intake: "any", action: "Rename copies",
    steps: ["Choose the files to rename.", "Set the naming rule and check the preview.", "Save the renamed copies in a ZIP or download them individually."],
    faq: ["Will it change the files in my folders?", "Your originals keep their names. PrepMallow creates downloads with the new names and preserves the original file extensions."],
  },
  {
    slug: "create-zip", group: "File utilities", title: "Create a ZIP",
    short: "Pack several files into one download.",
    seoTitle: "Create a ZIP File Online",
    description: "Make a standard ZIP archive from photos, PDFs and other files. Select files, give the archive a name and download it directly.",
    intake: "any", action: "Create ZIP",
    steps: ["Choose any files you want to package.", "Name your archive.", "Download the ZIP and attach it wherever ZIP files are accepted."],
    faq: ["Will a ZIP make photos and PDFs much smaller?", "ZIP is useful for packaging many files together. JPEG images and some PDFs are already compressed, so the reduction may be small."],
  },
  {
    slug: "check-file", group: "File utilities", title: "Check file details",
    short: "Check a file’s size, format and dimensions.",
    seoTitle: "Check File Size, Image Dimensions and PDF Pages",
    description: "Check whether a file fits a size cap, type or exact image dimensions. See image dimensions and PDF page counts without uploading your files.",
    intake: "any", action: "Check files",
    steps: ["Choose the files you plan to send.", "Enter any size, type or pixel requirements you need to check.", "Review the results and fix anything that does not fit."],
    faq: ["Can I check that a photo is under 200 KB and exactly 600 × 600 pixels?", "Yes. Enter 200 as the maximum KB, then enter 600 for the width and height. The results show which requirements the photo meets."],
  },
]);

export const groups: Group[] = ["Images", "PDF", "Documents", "File utilities"];
tools.push(...documentTools as Tool[]);
export const toolBySlug = (slug: string) => tools.find((tool) => tool.slug === slug);

export const brand = "PrepMallow";
