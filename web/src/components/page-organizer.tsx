/* Copyright (C) 2026 Saaim Sohail
 * SPDX-License-Identifier: GPL-3.0-only
 */
"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { ArrowLeft, ArrowRight, ChevronDown, ChevronLeft, ChevronRight, FileText, GripVertical, RotateCw } from "lucide-react";
import { slide, useReorder } from "../lib/motion";
import { moveItem, pageSelection } from "../lib/file-utils";
import type { PageEdit } from "../lib/settings";
import { PageOrder } from "./workspace-additions";

const BATCH = 8;

export function PageOrganizer({ file, pages, onChange, busy }: { file: File; pages: PageEdit[]; onChange: (update: (current: PageEdit[]) => PageEdit[]) => void; busy: boolean }) {
  const [offset, setOffset] = useState(0);
  const [jump, setJump] = useState("");
  const [target, setTarget] = useState<number | null>(null);
  const [jumpError, setJumpError] = useState("");
  const previousOffset = useRef(0);
  const [pdf, setPdf] = useState<PDFDocumentProxy>();
  const [thumbs, setThumbs] = useState<Record<number, string>>({});
  const [previewError, setPreviewError] = useState(false);
  const visible = pages.slice(offset, offset + BATCH);
  const grid = useReorder<HTMLDivElement>(visible.map(page => page.index).join(","));
  const indices = visible.map(page => page.index).sort((a,b) => a - b).join(",");
  useLayoutEffect(() => {
    if (previousOffset.current !== offset) slide(grid.current, offset < previousOffset.current, "pages");
    previousOffset.current = offset;
  }, [offset]);

  // Keep one worker open for the selected file. Only retain the current batch of thumbnails.
  useEffect(() => {
    const worker = new AbortController();
    const { signal } = worker;
    import("../lib/pdfs").then(({ withPdf }) => withPdf(file, signal, async document => {
      if (signal.aborted) return;
      setPdf(document);
      await new Promise<void>(done => signal.addEventListener("abort", () => done(), {once:true}));
    })).catch(() => { if (!signal.aborted) setPreviewError(true); });
    return () => worker.abort();
  }, [file]);

  useEffect(() => {
    if (!pdf) return;
    const batch = new AbortController();
    const { signal } = batch;
    setThumbs({});
    setPreviewError(false);
    async function render(document: PDFDocumentProxy) {
      const { pageThumbnail } = await import("../lib/pdfs");
      for (const index of indices.split(",").map(Number)) {
        if (signal.aborted) return;
        try {
          const image = await pageThumbnail(document, index, signal);
          if (!signal.aborted) setThumbs(current => ({...current, [index]: image}));
        } catch {
          if (!signal.aborted) setPreviewError(true);
        }
      }
    }
    void render(pdf);
    return () => batch.abort();
  }, [pdf, indices]);

  function browse(next: number, page: number | null = null) {
    setOffset(next);
    setJump("");
    setJumpError("");
    setTarget(page);
    requestAnimationFrame(() => {
      const list = grid.current;
      if (!list) return;
      list.scrollTop = 0;
      if (page !== null) {
        const card = list.querySelector<HTMLElement>('[data-page="' + page + '"]');
        card?.focus({ preventScroll:true });
        card?.scrollIntoView({block:"nearest"});
      }
    });
  }

  function goToPage() {
    const number = Number(jump);
    const index = pages.findIndex(page => page.index === number - 1);
    if (index < 0) { setJumpError("Enter a page from 1 to " + pages.length + "."); return; }
    browse(Math.floor(index / BATCH) * BATCH, number);
  }

  const [range, setRange] = useState("");
  const [rangeError, setRangeError] = useState("");
  const kept = pages.filter((page) => page.keep).length;

  function edit(index: number, patch: Partial<PageEdit>) {
    if (!busy) onChange((current) => current.map((page) => page.index === index ? { ...page, ...patch } : page));
  }

  function movePage(index: number, direction: -1 | 1) {
    const to = pages.findIndex(page => page.index === index) + direction;
    if (to < offset || to >= offset + BATCH) browse(Math.floor(to / BATCH) * BATCH, index + 1);
    onChange((current) => {
      const from = current.findIndex((page) => page.index === index);
      return moveItem(current, from, from + direction);
    });
  }

  function rotatePage(index: number) {
    onChange((current) => current.map((page) =>
      page.index === index ? { ...page, rotation: (page.rotation + 90) % 360 } : page));
  }

  function applyRange() {
    try {
      const selected = new Set(pageSelection(range, pages.length));
      onChange((current) => current.map((page) => ({ ...page, keep: selected.has(page.index) })));
      setRangeError("");
    } catch (error) { setRangeError((error as Error).message); }
  }

  return <section className="page-organizer" aria-label="Edit PDF pages">
    <div className="page-organizer-title"><h3>Page order</h3><span>{kept} of {pages.length} kept</span></div>
    <details className="page-controls">
      <summary>Select, rotate or reorder <ChevronDown size={18} aria-hidden="true" /></summary>
      <div className="page-range">
        <label className="sr-only" htmlFor="page-range">Pages to keep</label>
        <input id="page-range" value={range} disabled={busy} placeholder="Keep pages, e.g. 2–4, 7"
          onChange={(event) => setRange(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); applyRange(); } }} />
        <button className="button button-outline button-small" type="button" disabled={busy} onClick={applyRange}>Select pages</button>
        <button className="link-button" type="button" disabled={busy} onClick={() => { setRange(""); setRangeError(""); onChange((current) => current.map((page) => ({ ...page, keep: true }))); }}>Keep all</button>
      </div>
      {rangeError && <p className="notice notice-error" role="alert">{rangeError}</p>}
      <PageOrder pages={pages} onChange={onChange} busy={busy} />
    </details>
    {pages.length > BATCH && <>
      <nav className="page-nav" aria-label="Browse PDF pages">
        <button type="button" aria-label="Previous pages" disabled={!offset} onClick={() => browse(offset - BATCH)}><ChevronLeft size={20}/></button>
        <span aria-live="polite">{offset + 1}{visible.length > 1 && "–" + (offset + visible.length)} of {pages.length}</span>
        <button type="button" aria-label="Next pages" disabled={offset + BATCH >= pages.length} onClick={() => browse(offset + BATCH)}><ChevronRight size={20}/></button>
      </nav>
      <div className="page-jump">
        <input aria-label="Go to page" type="text" inputMode="numeric" placeholder="Page number" value={jump}
          onChange={e => setJump(e.target.value)} onKeyDown={e => { if (e.key === "Enter") {e.preventDefault();goToPage();} }} />
        <button type="button" onClick={goToPage}>Go to page</button>
      </div>
      {jumpError && <p className="notice notice-error" role="alert">{jumpError}</p>}
    </>}
    {previewError && <p className="notice">Some previews are unavailable. You can still edit pages by number.</p>}
    <div className="pdf-page-grid" ref={grid}>
      {visible.map((page, position) => <article data-page={page.index + 1} tabIndex={-1} aria-current={target === page.index + 1 ? "page" : undefined} className={"pdf-page" + (page.keep ? "" : " page-excluded")} key={page.index}
        onDragOver={(event) => { if (!busy && event.dataTransfer.types.includes("application/x-prepmallow-page")) event.preventDefault(); }}
        onDrop={(event) => {
          if (busy || !event.dataTransfer.types.includes("application/x-prepmallow-page")) return;
          event.preventDefault();
          const index = Number(event.dataTransfer.getData("application/x-prepmallow-page"));
          onChange((current) => moveItem(current, current.findIndex((candidate) => candidate.index === index), current.findIndex((candidate) => candidate.index === page.index)));
        }}>
        <div className="page-art">
          {thumbs[page.index] ? <img src={thumbs[page.index]} alt="" style={{ transform: "rotate(" + page.rotation + "deg) scale(" + (page.rotation % 180 ? ".83" : "1") + ")" }} />
            : <FileText size={34} aria-hidden="true" />}
          <span className="page-drag" draggable={!busy} title="Drag to reorder" aria-hidden="true"
            onDragStart={(event) => { event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("application/x-prepmallow-page", String(page.index)); }}>
            <GripVertical size={17} />
          </span>
        </div>
        <label className="page-keep">
          <input type="checkbox" checked={page.keep} disabled={busy} onChange={(event) => edit(page.index, { keep: event.target.checked })} />
          <span>Page {page.index + 1}</span>
        </label>
        <div className="page-actions">
          <button className="icon-button" type="button" disabled={busy || offset + position === 0} aria-label={"Move page " + (page.index + 1) + " earlier"} onClick={() => movePage(page.index, -1)}><ArrowLeft size={15} /></button>
          <button className="icon-button" type="button" disabled={busy || offset + position === pages.length - 1} aria-label={"Move page " + (page.index + 1) + " later"} onClick={() => movePage(page.index, 1)}><ArrowRight size={15} /></button>
          <button className="icon-button" type="button" disabled={busy} aria-label={"Rotate page " + (page.index + 1) + " clockwise"} onClick={() => rotatePage(page.index)}><RotateCw size={15} /></button>
        </div>
      </article>)}
    </div>
  </section>;
}
