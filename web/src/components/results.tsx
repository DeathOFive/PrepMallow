/* Copyright (C) 2026 Saaim Sohail
 * SPDX-License-Identifier: GPL-3.0-only
 */
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Download,
  Eye,
  Files,
  Info,
  LoaderCircle,
  Lock,
  Minimize2,
  PenTool,
  ScanText,
  Share2,
} from "lucide-react";
import { fileSize, type Output } from "../lib/file-utils";
import { canShareFiles, exportBlob, type ExportAction } from "../android-bridge";
import { slide } from "../lib/motion";
import { BeforeAfterSlider } from "./before-after";
import { FileDialog } from "./file-dialog";
import { TextResultActions } from "./workspace-additions";
import { checkReport } from "../lib/file-tools";
import type { RunResult } from "../lib/run-tool";

function useImageUrl(blob?: Blob) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!blob?.type.startsWith("image/")) { setUrl(""); return; }
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return url;
}

export function ExportButtons({
  blob,
  name,
  label = "Save",
  share = true,
}: {
  blob: Blob;
  name: string;
  label?: string;
  share?: boolean;
}) {
  const [working, setWorking] = useState<ExportAction>();
  const [error, setError] = useState("");
  const shareSupported = share && canShareFiles();

  async function send(action: ExportAction) {
    setWorking(action);
    setError("");
    try { await exportBlob(blob, name, action); }
    catch (problem) { setError(problem instanceof Error ? problem.message : "Could not export this file."); }
    finally { setWorking(undefined); }
  }

  return <>
    <button
      className="button button-outline button-small result-save"
      type="button"
      aria-label={label + " " + name}
      disabled={!!working}
      onClick={() => send("save")}
    >
      {working === "save" ? <LoaderCircle className="spin" size={17} /> : <Download size={17} />}
      {label}
    </button>
    {shareSupported && (
      <button
        className="button button-outline button-small"
        type="button"
        aria-label={"Share " + name}
        disabled={!!working}
        onClick={() => send("share")}
      >
        {working === "share" ? <LoaderCircle className="spin" size={17} /> : <Share2 size={17} />}
        Share
      </button>
    )}
    {error && <p className="notice notice-error" role="alert">{error}</p>}
  </>;
}

function PdfPreview({ blob, name }: { blob: Blob; name: string }) {
  const [page, setPage] = useState(0);
  const previous = useRef(0);
  const [preview, setPreview] = useState<{ source: string; total: number }>();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    async function render() {
      setLoading(true);
      setError("");
      try {
        const { withPdf, rasterPage } = await import("../lib/pdfs");
        const file = new File([blob], name, { type: "application/pdf" });
        await withPdf(file, signal, async pdf => {
          const pdfPage = await pdf.getPage(page + 1);
          const { canvas } = await rasterPage(pdfPage, 110, 1600, signal);
          try {
            const source = canvas.toDataURL("image/jpeg", .82);
            if (!signal.aborted) setPreview({ source, total: pdf.numPages });
          } finally {
            canvas.width = 1;
            pdfPage.cleanup();
          }
        });
      } catch (problem) {
        if (!signal.aborted) setError(problem instanceof Error ? problem.message : "Could not preview this PDF.");
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }
    void render();
    return () => controller.abort();
  }, [blob, name, page]);

  return <>
    {error && <p className="notice notice-error" role="alert">{error}</p>}
    {loading && <p className="field-note" role="status">Rendering page…</p>}
    {!loading && !error && preview && (
      <img
        key={page}
        className="app-preview-page"
        src={preview.source}
        alt={"PDF page " + (page + 1)}
        onLoad={e => {
          if (page !== previous.current) slide(e.currentTarget, page < previous.current, "preview");
          previous.current = page;
        }}
      />
    )}
    {preview && preview.total > 1 && (
      <div className="app-preview-pages">
        <button
          className="button button-outline button-small"
          type="button"
          disabled={loading || page === 0}
          aria-label="Previous page"
          onClick={() => setPage(page - 1)}
        >
          <ArrowLeft size={17} />
        </button>
        <span>{page + 1} / {preview.total}</span>
        <button
          className="button button-outline button-small"
          type="button"
          disabled={loading || page + 1 >= preview.total}
          aria-label="Next page"
          onClick={() => setPage(page + 1)}
        >
          <ArrowRight size={17} />
        </button>
      </div>
    )}
  </>;
}

function OutputItem({ item, sourceFile }: { item: Output; sourceFile?: File }) {
  const imageUrl = useImageUrl(item.blob);
  const [preview, setPreview] = useState(false);
  const blob = item.blob;
  const isPdf = blob?.type === "application/pdf";
  const showCompare = Boolean(blob && blob.type.startsWith("image/") && sourceFile && sourceFile.type.startsWith("image/"));
  const saving = blob && item.originalBytes ? Math.round((1 - blob.size / item.originalBytes) * 100) : 0;

  return (
    <article className="result-item">
      <div className="result-main">
        <div className="result-thumb">
          {imageUrl ? <img src={imageUrl} alt="" /> : item.facts ? <Info size={21} /> : <Files size={21} />}
        </div>
        <div className="result-info">
          <h3 title={item.name}>{item.name}</h3>
          {blob && (
            <p>
              {item.originalBytes ? fileSize(item.originalBytes) + " → " : ""}
              {fileSize(blob.size)}
              {item.detail ? " · " + item.detail : ""}
              {saving > 0 && <span className="saving-badge">{saving}% smaller</span>}
            </p>
          )}
          {item.originalName && <p>From {item.originalName}</p>}
        </div>
        {blob && (
          <div className="result-actions">
            {(imageUrl || isPdf) && slugAllowsPreview(item.name) && (
              <button
                className="icon-button"
                aria-label={"Preview " + item.name}
                type="button"
                onClick={() => setPreview(true)}
              >
                <Eye size={19} />
              </button>
            )}
            <ExportButtons blob={blob} name={item.name} />
          </div>
        )}
        {item.verdict && (
          <span className={"verdict " + item.verdict}>
            {item.verdict === "pass" ? "Meets requirements" : "Needs review"}
          </span>
        )}
      </div>

      {showCompare && blob && sourceFile && (
        <BeforeAfterSlider beforeFile={sourceFile} afterBlob={blob} afterName={item.name} />
      )}

      {item.textPreview && blob && <TextResultActions item={item} Dialog={FileDialog} />}
      {item.facts && (
        <dl className="result-facts">
          {item.facts.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {item.warning && <p className="result-warning"><Info size={15} /> {item.warning}</p>}
      {preview && blob && (
        <FileDialog label={"Preview " + item.name} onClose={() => setPreview(false)}>
          <h2 className="preview-title">{item.name}</h2>
          {isPdf ? (
            <PdfPreview blob={blob} name={item.name} />
          ) : (
            <img className="preview-image" src={imageUrl} alt={"Output preview of " + item.name} />
          )}
        </FileDialog>
      )}
    </article>
  );
}

function slugAllowsPreview(name: string) {
  return !/-locked\.pdf$/i.test(name);
}

export function Results({
  result,
  slug,
  sourceFiles = [],
  onHandoff,
}: {
  result: RunResult;
  slug: string;
  sourceFiles?: File[];
  onHandoff: (slug: string, items: Output[]) => void;
}) {
  const [zipping, setZipping] = useState(false);
  const [zipError, setZipError] = useState("");
  const downloads = result.items.filter((item): item is Output & { blob: Blob } => !!item.blob);
  const singlePdf = downloads.length === 1 && downloads[0].blob.type === "application/pdf" && slug !== "pdf-lock";
  const allImages = downloads.length > 0 && downloads.every(({ blob }) => blob.type.startsWith("image/"));

  async function saveAll() {
    setZipping(true);
    setZipError("");
    try {
      const { packArchive } = await import("../lib/archives");
      await exportBlob(await packArchive(downloads), "prepmallow-" + slug + ".zip", "save");
    } catch (error) { setZipError((error as Error).message); }
    finally { setZipping(false); }
  }

  return (
    <section className="result-section" aria-label="Results">
      <div className="results-head">
        <h2>
          {result.items.length
            ? slug === "privacy-review"
              ? "Privacy review complete"
              : slug === "check-file" || slug === "verify-download"
                ? "File check complete"
                : "Ready to save"
            : "Files need attention"}
        </h2>
        {slug === "check-file" && result.items.length > 0 && (
          <ExportButtons blob={checkReport(result)} name="prepmallow-file-report.csv" label="Save CSV" share={false} />
        )}
        {(downloads.length > 1 || (slug === "open-zip" && downloads.length > 0)) && (
          <button className="button button-dark" type="button" disabled={zipping} onClick={saveAll}>
            {zipping ? <LoaderCircle className="spin" size={16} /> : <Download size={16} />}{" "}
            {zipping ? "Packing…" : "Save all as ZIP"}
          </button>
        )}
      </div>

      {zipError && <p className="notice notice-error" role="alert">{zipError}</p>}
      {result.errors.length > 0 && (
        <div className="notice notice-error" role="alert">
          <strong>Some files could not be processed.</strong>
          <ul>{result.errors.map((error, index) => <li key={index}>{error}</li>)}</ul>
        </div>
      )}

      <div className="result-list">
        {result.items.map((item, i) => {
          const matchedSource =
            (item.originalName && sourceFiles.find(f => f.name === item.originalName)) ||
            (sourceFiles.length === result.items.length ? sourceFiles[i] : sourceFiles[0]);
          return <OutputItem key={i + ":" + item.name} item={item} sourceFile={matchedSource} />;
        })}
      </div>

      {downloads.length > 0 && (
        <div className="pm-handoff-shelf" aria-label="Continue with another tool">
          <span className="pm-handoff-label">Continue in one tap</span>
          <div className="pm-handoff-chips">
            {singlePdf && slug !== "compress-pdf" && (
              <button className="pm-handoff-chip" type="button" onClick={() => onHandoff("compress-pdf", downloads)}>
                <Minimize2 size={15} /> Compress PDF
              </button>
            )}
            {singlePdf && slug !== "pdf-lock" && (
              <button className="pm-handoff-chip" type="button" onClick={() => onHandoff("pdf-lock", downloads)}>
                <Lock size={15} /> Add Password
              </button>
            )}
            {singlePdf && slug !== "pdf-ocr" && slug !== "searchable-pdf" && (
              <button className="pm-handoff-chip" type="button" onClick={() => onHandoff("pdf-ocr", downloads)}>
                <ScanText size={15} /> Extract Text (OCR)
              </button>
            )}
            {singlePdf && slug !== "sign-stamp-pdf" && (
              <button className="pm-handoff-chip" type="button" onClick={() => onHandoff("sign-stamp-pdf", downloads)}>
                <PenTool size={15} /> Sign & Stamp
              </button>
            )}
            {singlePdf && slug !== "organize-pdf" && (
              <button className="pm-handoff-chip" type="button" onClick={() => onHandoff("organize-pdf", downloads)}>
                Organize PDF pages <ArrowRight size={14} />
              </button>
            )}
            {allImages && slug !== "images-to-pdf" && (
              <button className="pm-handoff-chip" type="button" onClick={() => onHandoff("images-to-pdf", downloads)}>
                Photos to PDF <ArrowRight size={14} />
              </button>
            )}
            {allImages && downloads.length === 1 && slug !== "image-ocr" && (
              <button className="pm-handoff-chip" type="button" onClick={() => onHandoff("image-ocr", downloads)}>
                <ScanText size={15} /> Extract Text (OCR)
              </button>
            )}
            {slug === "create-zip" && (
              <button className="pm-handoff-chip" type="button" onClick={() => onHandoff("open-zip", downloads)}>
                Open this ZIP <ArrowRight size={14} />
              </button>
            )}
            <button className="pm-handoff-chip" type="button" onClick={() => onHandoff("check-file", downloads)}>
              Check output <ArrowUpRight size={14} />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
