// Copyright (C) 2026 Saaim Sohail
// SPDX-License-Identifier: GPL-3.0-only
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, LayoutGrid, ArrowUpRight, Ellipsis, FileText, ImageDown, Files, Minus, Trash2 } from "lucide-react";
import { closeWithMotion, slide, stopRouteMotion } from "../lib/motion";
import { PieWait } from "./pie-wait";
import { android, chooseFiles, exportBlob } from "../android-bridge";
import { handoffFiles, kindOf, accepts, MAX_FILES, MAX_FILE_BYTES, MAX_TOTAL_BYTES, localGet, localSet } from "../lib/file-utils";
import { tools } from "../lib/catalog";
import { mountChat } from "../lib/pie-chat";
import { makeExecutor } from "../lib/pie-executor.js";
import { runTool } from "../lib/run-tool";
import { defaultSettings, type Settings } from "../lib/settings";

const executePie = makeExecutor(tools, defaultSettings, kindOf, runTool, accepts, MAX_FILES, MAX_FILE_BYTES, MAX_TOTAL_BYTES);
type Plan = { slug: string; settings: Partial<Settings> };
type Props = {
  expanded: boolean; minimize: () => void; onActivity: (activity: string) => void;
  incoming: File[] | null; consumed: () => void; open: (plan: Plan) => void;
};
const starters = [
  { Icon: ImageDown, slug: "compress-image", label: "Compress a photo" },
  { Icon: Files, slug: "merge-pdf", label: "Merge PDFs" },
  { Icon: FileText, slug: "file-summary", label: "Summarize a document" }
];

export function PiePanel({ open, incoming, consumed, expanded, minimize, onActivity }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const menu = useRef<HTMLDetailsElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const latest = useRef(open);
  latest.current = open;
  const session = useRef<ReturnType<typeof mountChat> | null>(null);
  const [language, setLanguage] = useState<string>(() => {
    const saved = localGet("pie-language");
    return saved === "ur" || saved === "es" ? saved : "en";
  });
  const [engaged, setEngaged] = useState(false);
  const [step, setStep] = useState<{back: boolean} | null>(null);
  const [mood, setMood] = useState("idle");
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState<"chat" | "file" | null>(null);
  const start = useRef<{x: number; y: number} | null>(null);
  const initialLanguage = useRef(language);
  const wasBusy = useRef(false);
  const isVisible = useRef(expanded);
  isVisible.current = expanded;

  // Keep one live chat and file session, including when a tool or the privacy screen is open.
  useEffect(() => {
    const chat = mountChat(root.current!, tools, (plan: Plan, files: File[]) => {
      if (files.length) handoffFiles(plan.slug, files);
      latest.current(plan);
    }, android, initialLanguage.current, chooseFiles, kindOf, executePie, exportBlob, defaultSettings, {
      mood: setMood,
      step: (back = false) => setStep({back}),
      waiting: setWaiting,
      change: (active: boolean, working: boolean) => {
        setEngaged(active);
        setBusy(working);
        if (working) onActivity("working");
        else if (wasBusy.current) onActivity(isVisible.current ? "idle" : "ready");
        wasBusy.current = working;
      }
    });
    session.current = chat;
    const outside = (event: Event) => {
      if (menu.current && !menu.current.contains(event.target as Node)) menu.current.open = false;
    };
    document.addEventListener("pointerdown", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      chat.dispose();
      session.current = null;
    };
  }, [onActivity]);

  useLayoutEffect(() => {
    if (!step || !dialog.current?.open || dialog.current.dataset.closing) return;
    const target = dialog.current.querySelector(dialog.current.dataset.engaged === "true" ? ".pie-scroll" : ".pie-welcome");
    slide(target, step.back, "pie");
  }, [step]);

  useLayoutEffect(() => {
    const sheet = dialog.current!;
    const close = () => {
      sheet.close();
      document.querySelector<HTMLElement>("#pie-opener")?.focus({ preventScroll: true });
    };
    if (expanded) {
      stopRouteMotion();
      if (!sheet.open) sheet.showModal();
      if (!wasBusy.current) onActivity("idle");
      session.current?.reveal();
    } else if (sheet.open) {
      if (menu.current) menu.current.open = false;
      session.current?.suspendView();
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      return closeWithMotion(sheet, close);
    }
  }, [expanded, onActivity]);

  useEffect(() => {
    if (!incoming || !session.current) return;
    let mounted = true;
    session.current.accept(incoming).then(() => { if (mounted) consumed(); });
    return () => { mounted = false; };
  }, [incoming, consumed]);

  const dismiss = () => {
    if (dialog.current?.dataset.closing) return;
    if (menu.current?.open) {
      menu.current.open = false;
      menu.current.querySelector("summary")?.focus();
    } else if (!session.current?.back()) minimize();
  };
  return <dialog id="pie-drawer" className="pie-panel" aria-labelledby="pie-title" ref={dialog}
    data-engaged={engaged} data-waiting={!!waiting} onCancel={e => { e.preventDefault(); dismiss(); }}
    onClick={e => { if (e.target === e.currentTarget && e.clientX < e.currentTarget.getBoundingClientRect().left) minimize(); }}>
    <header className="pie-top"
      onTouchStart={e => {const t = e.touches[0]; start.current = { x: t.clientX, y: t.clientY };}}
      onTouchEnd={e => {
        const t = e.changedTouches[0], from = start.current;
        start.current = null;
        if (from && t.clientX - from.x > 54 && Math.abs(t.clientY - from.y) < 36) minimize();
      }}>
      <div className="pie-headings">
        <h2 id="pie-title">PIE</h2>
        <span className="pie-presence">On device</span>
      </div>
      <details ref={menu} className="pie-settings">
        <summary aria-label="Chat options"><Ellipsis size={21} /></summary>
        <div>
          <label>PIE language
            <select value={language} onChange={e => {
              const next = e.target.value;
              setLanguage(next); localSet("pie-language", next); session.current?.setLanguage(next);
            }}><option value="en">English</option><option value="ur">اردو</option><option value="es">Español</option></select>
          </label>
          <button type="button" disabled={busy} onClick={() => {
            menu.current!.open = false;
            session.current?.reset();
            dialog.current?.querySelector<HTMLElement>(".pie-minimize")?.focus();
          }}><Trash2 size={16} /> Clear chat</button>
        </div>
      </details>
      <button type="button" className="pie-minimize" aria-label="Minimize PIE" onClick={minimize}><Minus size={21} /></button>
    </header>
    {!busy && <nav className="pie-nav" aria-label="PIE navigation">
      <button type="button" onClick={dismiss}><ArrowLeft size={18} aria-hidden="true" />Back</button>
      <button type="button" onClick={() => session.current?.browse()}><LayoutGrid size={16} aria-hidden="true" />Browse tools</button>
    </nav>}
    <div className="pie-welcome">
      <button type="button" className="pie-pet" data-state={mood} aria-label="Pet PIE"
        onClick={() => session.current?.pet()}>
        <img width="152" height="152" src="pie.png" alt="" draggable="false" />
      </button>
      <div className="pie-greeting">
        <h3>What can I help with?</h3>
        <p>Ask for advice or attach a file to prepare.</p>
        <div className="pie-starters">
          {starters.map(({Icon, slug, label}) =>
            <button type="button" key={slug} onClick={() => session.current?.suggest(slug)}>
              <Icon size={18} /><span>{label}</span><ArrowUpRight size={16} />
            </button>)}
        </div>
      </div>
    </div>
    {waiting && <PieWait key={waiting} mode={waiting} visible={expanded} />}
    <div className="pie-session" ref={root} />
  </dialog>;
}
