// Copyright (C) 2026 Saaim Sohail
// SPDX-License-Identifier: GPL-3.0-only
import { useEffect, useRef, useState } from "react";
import { ArrowRight, FolderOpen } from "lucide-react";
import { chooseFiles, android } from "../android-bridge";
import { handoffFiles, kindOf, MAX_FILE_BYTES, MAX_FILES, MAX_TOTAL_BYTES } from "../lib/file-utils";
import { tools, toolBySlug } from "../lib/catalog";
import { mountChat } from "../lib/pie-chat";
import { signatureKind } from "../lib/pie-rules";
import type { Settings } from "../lib/settings";

type Plan = { slug: string; settings: Partial<Settings> };
type Language = "en" | "ur" | "es";
const words = {
  en: ["Ask Pie about PrepMallow", "Try “make a WebP under 200 KB”", "Find tool", "Suggest a tool for my files"],
  ur: ["بتائیں آپ کو کیا کرنا ہے", "انگریزی میں کام لکھیں", "ٹول تلاش کریں", "میری فائلوں کے لیے ٹول تجویز کریں"],
  es: ["¿Qué quieres preparar?", "Escribe una tarea en inglés", "Buscar herramienta", "Sugerir una herramienta para mis archivos"],
};
export function PiePanel({ open, language }: { open: (plan: Plan) => void; language: Language }) {
  const picker = useRef<HTMLInputElement>(null);
  const chat = useRef<HTMLDivElement>(null);
  const latest = useRef(open);
  latest.current = open;
  useEffect(() => mountChat(chat.current!, tools, (plan:Plan) => latest.current(plan), android, language), [language]);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [reason, setReason] = useState("");
  const [warning, setWarning] = useState("");
  const [busy, setBusy] = useState(false);
  const label = words[language];
  async function classify(selection: File[]) {
    if (!selection.length) return;
    setWarning(""); setPlan(null); setFiles([]); setReason("");
    if (selection.length > MAX_FILES || selection.some(f => f.size > MAX_FILE_BYTES) || selection.reduce((sum, f) => sum + f.size, 0) > MAX_TOTAL_BYTES) {
      setWarning("Choose up to 40 files, 80 MB each and 160 MB total."); return;
    }
    const kinds = selection.map(kindOf);
    const detected = await Promise.all(selection.map(async file =>
      signatureKind(new Uint8Array(await file.slice(0, 16).arrayBuffer()))));
    const conflict = detected.some((kind, i) => kind && kind !== kinds[i]);
    let slug: string, reason: string;
    if (conflict) {
      slug = "check-file"; reason = "A file header differs from its reported type. Inspect the selection before processing it.";
    } else if (kinds.every(k => k === "image")) {
      slug = selection.length > 1 ? "photo-workflow" : "smart-prep";
      reason = selection.length > 1 ? "These images can share a size limit and naming recipe." : "Set an upload limit for this image.";
    } else if (kinds.every(k => k === "pdf")) {
      slug = selection.length > 1 ? "merge-pdf" : "organize-pdf";
      reason = selection.length > 1 ? "Combine these PDFs in the order you choose." : "Review, reorder or rotate this PDF’s pages.";
    } else if (kinds.length === 1 && kinds[0] === "zip") {
      slug = "open-zip"; reason = "Browse the files inside this ZIP.";
    } else if (selection.length === 1 && /\.(txt|csv|md|json|log)$/i.test(selection[0].name)) {
      slug = "privacy-review"; reason = "Check this text for personal details before sharing.";
    } else {
      slug = selection.length > 1 ? "create-zip" : "check-file";
      reason = selection.length > 1 ? "Package these files into one ZIP." : "Inspect the file size and checksum.";
    }
    setFiles(selection); setPlan({ slug, settings: {} }); setReason(reason);
  }
  async function choose() {
    if (!android) { picker.current?.click(); return; }
    setBusy(true);
    try {
      const selection = await chooseFiles("any", true);
      await classify(selection.files);
      if (selection.warnings.length) setWarning(selection.warnings.join(" "));
    } catch { setWarning("Could not read the selection. Choose the files again."); } finally { setBusy(false); }
  }
  async function browserFiles(selection: File[]) {
    setBusy(true);
    try { await classify(selection); }
    catch { setWarning("Could not read the selection. Choose the files again."); }
    finally { setBusy(false); }
  }
  return <section className="pie-panel" aria-labelledby="pie-title">
    <h2 id="pie-title">Ask Pie</h2>
    <label htmlFor="pie-request" lang={language} dir={language === "ur" ? "rtl" : "ltr"}>{label[0]}</label>
    <div ref={chat} />
    <input type="file" hidden multiple ref={picker} onChange={e => { void browserFiles(Array.from(e.target.files || [])); e.target.value = ""; }} />
    <button className="link-button" type="button" disabled={busy} onClick={choose}><FolderOpen size={16} /><span lang={language}>{label[3]}</span></button>
    {warning && <p role="alert">{warning}</p>}
    {plan && <div aria-live="polite" className="pie-suggestion">
      <strong>{toolBySlug(plan.slug)?.title}</strong>
      <p>{reason || "Review the settings before running this tool."}
        {plan.settings.target && " Maximum " + plan.settings.target + " KB."}
        {plan.settings.targetPdfKB && " Target " + plan.settings.targetPdfKB + " KB."}
        {plan.settings.smartFormat && " " + plan.settings.smartFormat.split("/")[1].toUpperCase() + "."}
        {plan.settings.compressWidth && " " + plan.settings.compressWidth + " × " + plan.settings.compressHeight + " px."}</p>
      <button type="button" className="button button-dark" onClick={() => { handoffFiles(plan.slug, files); open(plan); }}>Open tool <ArrowRight size={16} /></button>
    </div>}
  </section>;
}
