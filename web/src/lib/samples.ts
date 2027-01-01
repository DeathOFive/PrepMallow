/* Copyright (C) 2026 Saaim Sohail
 * SPDX-License-Identifier: GPL-3.0-only
 */
import type { Tool } from "./catalog";
import { encode, makeCanvas } from "./images";

export async function samplePhoto(name = "weekend-photo.jpg", variant = 0, format: "image/jpeg" | "image/png" | "image/webp" = "image/jpeg") {
  const { canvas, context } = makeCanvas(1600, 1100);
  const colors = variant ? ["#d4e5b2", "#f7eedc", "#405044", "#638576"] : ["#e9dcfb", "#fff1d8", "#514482", "#b4a0e5"];
  const wash = context.createLinearGradient(0, 0, 1600, 1100);
  wash.addColorStop(0, colors[0]);
  wash.addColorStop(1, colors[1]);
  context.fillStyle = wash;
  context.fillRect(0, 0, 1600, 1100);
  context.fillStyle = colors[3];
  context.beginPath();
  context.arc(1250, 300, 194, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = colors[2];
  context.beginPath();
  context.moveTo(0, 1050);
  context.quadraticCurveTo(350, 380, 762, 790);
  context.quadraticCurveTo(1100, 350, 1600, 855);
  context.lineTo(1600, 1100);
  context.lineTo(0, 1100);
  context.fill();
  context.fillStyle = "#272237";
  context.font = "700 100px system-ui";
  context.fillText(variant ? "Field notes" : "Weekend notes", 100, 235);
  context.font = "400 33px system-ui";
  context.fillText("A PrepMallow sample image", 106, 298);
  const blob = await encode(canvas, format, .96);
  canvas.width = 1;
  return new File([blob], name, { type: blob.type });
}

export async function sampleDocumentPhoto(name = "scanned-letter.jpg", pageNum = 1) {
  const { canvas, context } = makeCanvas(1200, 1600);
  // Desk surface background with a slightly skewed illuminated paper sheet
  context.fillStyle = "#2a2438";
  context.fillRect(0, 0, 1200, 1600);
  context.save();
  context.beginPath();
  context.moveTo(96, 84);
  context.lineTo(1112, 112);
  context.lineTo(1088, 1516);
  context.lineTo(74, 1492);
  context.closePath();
  const paperGrad = context.createLinearGradient(80, 80, 1100, 1500);
  paperGrad.addColorStop(0, "#fdfcf8");
  paperGrad.addColorStop(0.65, "#f3efe6");
  paperGrad.addColorStop(1, "#ded8cb"); // Simulated corner shadow for Auto Enhance to clean!
  context.fillStyle = paperGrad;
  context.fill();
  context.clip();

  context.fillStyle = "#1c1826";
  context.font = "700 44px system-ui, sans-serif";
  context.fillText("PREPMALLOW FIELD DISPATCH", 150, 220);
  context.fillStyle = "#5c4b7d";
  context.fillRect(150, 248, 860, 4);

  context.fillStyle = "#221e2e";
  context.font = "400 28px system-ui, sans-serif";
  const lines = [
    `Document Reference: PM-2026-0${pageNum}`,
    "Processed locally on device — zero cloud uploads.",
    "",
    "1. Automatic perspective straightening aligns corners.",
    "2. Illumination normalization removes desk shadows.",
    "3. Searchable OCR embeds an invisible text layer.",
    "",
    "Total Amount Due: $148.50",
    "Status: Ready for local verification and export.",
  ];
  lines.forEach((line, idx) => {
    context.fillText(line, 150, 330 + idx * 54);
  });
  context.restore();
  const blob = await encode(canvas, "image/jpeg", .92);
  canvas.width = 1;
  return new File([blob], name, { type: blob.type });
}

export async function sampleIdCardSide(side: "front" | "back") {
  const { canvas, context } = makeCanvas(1020, 644);
  const bg = context.createLinearGradient(0, 0, 1020, 644);
  bg.addColorStop(0, side === "front" ? "#efe8fb" : "#ebf3dc");
  bg.addColorStop(1, "#fdfcf9");
  context.fillStyle = bg;
  context.fillRect(0, 0, 1020, 644);
  context.strokeStyle = "#5c439e";
  context.lineWidth = 10;
  context.strokeRect(18, 18, 984, 608);

  context.fillStyle = "#271e3a";
  context.fillRect(18, 18, 984, 96);
  context.fillStyle = "#d8f696";
  context.font = "700 32px system-ui, sans-serif";
  context.fillText(side === "front" ? "SPECIMEN IDENTITY CARD · FRONT" : "SPECIMEN IDENTITY CARD · BACK", 52, 78);

  if (side === "front") {
    context.fillStyle = "#d6c5f5";
    context.fillRect(60, 165, 220, 270);
    context.fillStyle = "#4d387a";
    context.font = "700 24px system-ui, sans-serif";
    context.fillText("PHOTO", 125, 310);

    context.fillStyle = "#1f192e";
    context.font = "700 30px system-ui, sans-serif";
    context.fillText("Name: Amina Tariq", 330, 215);
    context.font = "500 26px ui-monospace, monospace";
    context.fillText("ID No: 00000-0000000-0", 330, 285);
    context.font = "400 25px system-ui, sans-serif";
    context.fillText("Issued: 2026-01-15   Expires: 2036-01-15", 330, 355);
    context.fillText("Card Standard: ISO/IEC 7810 ID-1 (85.6 × 54 mm)", 330, 420);
  } else {
    context.fillStyle = "#1f192e";
    context.font = "600 26px system-ui, sans-serif";
    context.fillText("Verification Address: Local Workspace Sandbox", 60, 200);
    context.fillText("Registrar Authority: Specimen Demo Card", 60, 255);
    // Simulated MRZ lines
    context.fillStyle = "#e8e3f0";
    context.fillRect(50, 440, 920, 136);
    context.fillStyle = "#241d33";
    context.font = "600 28px ui-monospace, monospace";
    context.fillText("IDPAK0000000000<<<<<<<<<<<<<<<", 74, 495);
    context.fillText("9601010F3601155PAK<<<<<<<<<<<4", 74, 545);
  }
  const blob = await encode(canvas, "image/jpeg", .94);
  canvas.width = 1;
  return new File([blob], `sample-id-${side}.jpg`, { type: blob.type });
}

async function samplePdf(name: string, captions: string[]) {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  for (const [i, caption] of captions.entries()) {
    const page = doc.addPage([460, 580]);
    const palette = [rgb(.90,.86,.97), rgb(.86,.92,.75), rgb(.98,.90,.79)];
    page.drawRectangle({ x: 22, y: 22, width: 416, height: 536, color: palette[i % palette.length] });
    page.drawText("PREPMALLOW  /  SAMPLE", { x: 54, y: 498, font, size: 10 });
    page.drawText(caption, { x: 54, y: 390, font, size: 32, color: rgb(.17,.12,.24) });
    page.drawText("Page " + (i + 1), { x: 54, y: 64, font, size: 14 });
  }
  return new File([Uint8Array.from(await doc.save())], name, { type: "application/pdf" });
}

async function sampleScan() {
  const { PDFDocument } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  for (const index of [0, 1, 2]) {
    const photo = await samplePhoto("scan.jpg", index % 2);
    const image = await doc.embedJpg(await photo.arrayBuffer());
    doc.addPage([504, 346.5]).drawImage(image, { x: 0, y: 0, width: 504, height: 346.5 });
  }
  return new File([Uint8Array.from(await doc.save())], "sample-scan.pdf", { type: "application/pdf" });
}

export async function sampleFiles(tool: Tool) {
  if (tool.slug === "privacy-review") return [new File(["Contact sam@example.org for the schedule."], "sample-note.txt", { type: "text/plain" })];
  if (tool.slug === "document-scanner" || tool.slug === "searchable-pdf" || tool.slug === "image-ocr") {
    return [await sampleDocumentPhoto("scanned-page-1.jpg", 1)];
  }
  if (tool.slug === "id-card-scanner") {
    return Promise.all([sampleIdCardSide("front"), sampleIdCardSide("back")]);
  }
  if (tool.slug === "compress-image") return [await samplePhoto("weekend-photo.png", 0, "image/png")];
  if (tool.slug === "open-zip") {
    const { sampleArchive } = await import("./archives");
    return [await sampleArchive()];
  }
  if (tool.slug === "compress-pdf") return [await sampleScan()];
  if (tool.slug === "watermark-file") return Promise.all([samplePhoto(), samplePdf("sample-document.pdf", ["Document copy"])]);
  if (tool.slug === "merge-pdf") {
    return Promise.all([samplePdf("cover.pdf", ["Cover sheet"]), samplePdf("notes.pdf", ["Notes", "Next steps"])]);
  }
  if (tool.intake === "pdf") return [await samplePdf("sample-pages.pdf", ["First page", "Second page", "Third page"])];
  if (tool.slug === "rename-files" || tool.slug === "create-zip") {
    return ["notes-final.txt", "ideas-old.txt", "checklist-copy.txt"].map((name) => new File(["PrepMallow sample file.\n"], name, { type: "text/plain" }));
  }
  if (tool.slug === "images-to-pdf" || tool.slug === "image-collage") return Promise.all([samplePhoto(), samplePhoto("field-notes.jpg", 1)]);
  return [await samplePhoto()];
}
