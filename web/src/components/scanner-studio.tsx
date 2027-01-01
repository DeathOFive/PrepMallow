/* Copyright (C) 2026 Saaim Sohail
 * SPDX-License-Identifier: GPL-3.0-only
 */
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  BookOpen,
  Camera,
  CreditCard,
  Crop,
  FileText,
  ImagePlus,
  Receipt,
  RotateCw,
  Sparkles,
  Trash2,
  Wand2,
} from "lucide-react";
import { android, startNativeDocumentScan, triggerHaptic } from "../android-bridge";
import { moveItem, type Entry } from "../lib/file-utils";
import { decodeImage, makeCanvas } from "../lib/images";
import { estimateDocumentQuad, FULL_QUAD } from "../lib/scanner-engine";
import type { QuadPoint, ScanFilter, Settings } from "../lib/settings";
import { FileDialog } from "./file-dialog";

const FILTER_LABELS: [ScanFilter, string][] = [
  ["auto", "Auto"],
  ["color", "Color"],
  ["grayscale", "Gray"],
  ["bw", "B&W"],
  ["original", "Raw"],
];

function PageThumb({
  entry,
  rotation,
  filter,
}: {
  entry: Entry;
  rotation: number;
  filter?: ScanFilter;
}) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const objectUrl = URL.createObjectURL(entry.file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [entry.file]);

  const cssFilter =
    filter === "bw"
      ? "grayscale(1) contrast(1.85) brightness(1.08)"
      : filter === "grayscale"
        ? "grayscale(1) contrast(1.18)"
        : filter === "color"
          ? "contrast(1.14) saturate(1.12)"
          : filter === "auto"
            ? "contrast(1.16) brightness(1.05)"
            : "none";

  return (
    <div className="pm-scan-thumb-box">
      {url && (
        <img
          src={url}
          alt={entry.file.name}
          draggable={false}
          style={{
            transform: rotation ? `rotate(${rotation}deg)` : undefined,
            filter: cssFilter,
          }}
        />
      )}
    </div>
  );
}

function PerspectiveCropDialog({
  entry,
  initialQuad,
  bookMode,
  bookSpine,
  onSave,
  onClose,
}: {
  entry: Entry;
  initialQuad?: QuadPoint[];
  bookMode: boolean;
  bookSpine: number;
  onSave: (quad: QuadPoint[], spine?: number) => void;
  onClose: () => void;
}) {
  const [imgUrl, setImgUrl] = useState("");
  const [quad, setQuad] = useState<QuadPoint[]>(
    initialQuad && initialQuad.length === 4 ? initialQuad : FULL_QUAD.map(p => [p[0], p[1]])
  );
  const [spine, setSpine] = useState(bookSpine);
  const [activeCorner, setActiveCorner] = useState<number | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const url = URL.createObjectURL(entry.file);
    setImgUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [entry.file]);

  useEffect(() => {
    if (initialQuad && initialQuad.length === 4) return;
    let mounted = true;
    (async () => {
      try {
        const decoded = await decodeImage(entry.file);
        try {
          const w = Math.min(480, decoded.width);
          const h = Math.max(1, Math.round((decoded.height * w) / decoded.width));
          const { canvas, context } = makeCanvas(w, h);
          context.drawImage(decoded.source, 0, 0, w, h);
          const detected = estimateDocumentQuad(context.getImageData(0, 0, w, h));
          canvas.width = 1;
          if (mounted) setQuad(detected);
        } finally {
          decoded.close();
        }
      } catch { /* keep full quad fallback */ }
    })();
    return () => { mounted = false; };
  }, [entry.file, initialQuad]);

  async function autoDetect() {
    try {
      const decoded = await decodeImage(entry.file);
      try {
        const w = Math.min(480, decoded.width);
        const h = Math.max(1, Math.round((decoded.height * w) / decoded.width));
        const { canvas, context } = makeCanvas(w, h);
        context.drawImage(decoded.source, 0, 0, w, h);
        const detected = estimateDocumentQuad(context.getImageData(0, 0, w, h));
        canvas.width = 1;
        setQuad(detected);
        triggerHaptic("tick");
      } finally {
        decoded.close();
      }
    } catch { /* ignore */ }
  }

  function updateCorner(index: number, clientX: number, clientY: number) {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;
    const nx = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    setQuad(prev => prev.map((pt, i) => (i === index ? [Number(nx.toFixed(4)), Number(ny.toFixed(4))] : pt)));
  }

  const pointsAttr = quad.map(([x, y]) => `${x * 100},${y * 100}`).join(" ");

  return (
    <FileDialog label={`Perspective crop ${entry.file.name}`} onClose={onClose}>
      <h2 className="preview-title">Adjust 4-point perspective</h2>
      <p className="pm-crop-sub">Drag each corner handle to align with the document edges.</p>

      <div
        ref={stageRef}
        className="pm-quad-stage"
        onPointerMove={(e) => {
          if (activeCorner !== null) updateCorner(activeCorner, e.clientX, e.clientY);
        }}
        onPointerUp={() => setActiveCorner(null)}
        onPointerCancel={() => setActiveCorner(null)}
      >
        {imgUrl && <img src={imgUrl} alt="Document perspective preview" draggable={false} />}
        <svg className="pm-quad-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <polygon points={pointsAttr} className="pm-quad-poly" />
          {bookMode && (
            <line
              x1={spine}
              y1={4}
              x2={spine}
              y2={96}
              className="pm-book-spine-line"
            />
          )}
        </svg>
        {quad.map(([x, y], idx) => (
          <button
            key={idx}
            type="button"
            className="pm-quad-handle"
            style={{ left: `${x * 100}%`, top: `${y * 100}%` }}
            aria-label={["Top-left corner", "Top-right corner", "Bottom-right corner", "Bottom-left corner"][idx]}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              setActiveCorner(idx);
            }}
          />
        ))}
      </div>

      {bookMode && (
        <label className="field pm-spine-slider">
          <span>Book center spine split · {spine}%</span>
          <input
            type="range"
            min={30}
            max={70}
            value={spine}
            onChange={(e) => setSpine(Number(e.target.value))}
          />
        </label>
      )}

      <div className="pm-quad-actions">
        <button type="button" className="button button-outline" onClick={autoDetect}>
          <Wand2 size={16} /> Auto-detect
        </button>
        <button
          type="button"
          className="button button-outline"
          onClick={() => setQuad(FULL_QUAD.map(p => [p[0], p[1]]))}
        >
          Full frame
        </button>
        <button
          type="button"
          className="button button-lime"
          onClick={() => {
            triggerHaptic("confirm");
            onSave(quad, bookMode ? spine : undefined);
            onClose();
          }}
        >
          Apply crop
        </button>
      </div>
    </FileDialog>
  );
}

export function ScannerStudio({
  slug,
  entries,
  settings,
  busy,
  onAddFiles,
  onChangeEntries,
  onUpdateSettings,
  onOpenGallery,
}: {
  slug: "document-scanner" | "id-card-scanner" | "images-to-pdf";
  entries: Entry[];
  settings: Settings;
  busy: boolean;
  onAddFiles: (files: File[]) => void;
  onChangeEntries: (next: Entry[]) => void;
  onUpdateSettings: (patch: Partial<Settings>) => void;
  onOpenGallery: () => void;
}) {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const sideInputRef = useRef<HTMLInputElement>(null);
  const [targetSide, setTargetSide] = useState<0 | 1>(0);
  const [scanningNative, setScanningNative] = useState(false);
  const [cropEntryId, setCropEntryId] = useState<string | null>(null);
  const [scanNotice, setScanNotice] = useState("");

  const cropEntry = entries.find(e => e.id === cropEntryId) || null;

  async function triggerCameraScan(maxPages = 20) {
    setScanNotice("");
    if (android) {
      setScanningNative(true);
      try {
        const res = await startNativeDocumentScan(maxPages, true);
        if (res.cancelled) return;
        if (res.files.length > 0) {
          onAddFiles(res.files);
          if (res.warnings.length) setScanNotice(res.warnings.join(" "));
          return;
        }
        // Play Services scanner unavailable on AOSP device -> fall through to local camera capture!
      } finally {
        setScanningNative(false);
      }
    }
    cameraInputRef.current?.click();
  }

  function rotateEntry(id: string) {
    triggerHaptic("tick");
    const current = settings.imagePageEdits?.[id] || { rotation: 0 };
    onUpdateSettings({
      imagePageEdits: {
        ...settings.imagePageEdits,
        [id]: { ...current, rotation: (current.rotation + 90) % 360 },
      },
    });
  }

  function setEntryFilter(id: string, filter: ScanFilter) {
    triggerHaptic("tick");
    const current = settings.imagePageEdits?.[id] || { rotation: 0 };
    onUpdateSettings({
      imagePageEdits: {
        ...settings.imagePageEdits,
        [id]: { ...current, filter },
      },
    });
  }

  function replaceSideFile(sideIndex: 0 | 1, file: File) {
    const entry: Entry = {
      id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${sideIndex}`,
      file,
      kind: "image",
    };
    const next = entries.slice(0, 2);
    if (sideIndex === 0) {
      next[0] = entry;
    } else if (next.length === 0) {
      next.push(entry);
    } else {
      next[1] = entry;
    }
    onChangeEntries(next);
  }

  if (slug === "id-card-scanner") {
    const isPassport = settings.idCardType === "passport";
    const front = entries[0];
    const back = entries[1];

    return (
      <div className="pm-scanner-studio">
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          multiple
          hidden
          disabled={busy}
          onChange={(e) => {
            const files = Array.from(e.currentTarget.files || []).slice(0, 2);
            if (files.length) onAddFiles(files);
            e.currentTarget.value = "";
          }}
        />
        <input
          ref={sideInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          disabled={busy}
          onChange={(e) => {
            const file = e.currentTarget.files?.[0];
            if (file) replaceSideFile(targetSide, file);
            e.currentTarget.value = "";
          }}
        />

        <div className="pm-mode-tabs" role="group" aria-label="Identity document format">
          <button
            type="button"
            aria-pressed={settings.idCardType === "id1"}
            onClick={() => onUpdateSettings({ idCardType: "id1" })}
          >
            <CreditCard size={16} /> ID Card / CNIC (Dual-Side)
          </button>
          <button
            type="button"
            aria-pressed={settings.idCardType === "passport"}
            onClick={() => onUpdateSettings({ idCardType: "passport" })}
          >
            <BookOpen size={16} /> Passport (TD3)
          </button>
        </div>

        <div className="pm-scan-capture-row">
          <button
            type="button"
            className="button button-lime"
            disabled={busy || scanningNative}
            onClick={() => triggerCameraScan(isPassport ? 1 : 2)}
          >
            <Camera size={18} />
            {scanningNative ? "Opening scanner…" : isPassport ? "Scan Passport" : "Scan Front & Back"}
          </button>
          {front && back && (
            <button
              type="button"
              className="button button-outline"
              disabled={busy}
              onClick={() => {
                triggerHaptic("tick");
                onChangeEntries([back, front]);
              }}
            >
              <ArrowLeftRight size={16} /> Swap sides
            </button>
          )}
        </div>

        <div className="pm-id-dual-grid">
          {([0, 1] as const).map((sideIdx) => {
            if (isPassport && sideIdx === 1 && !back) return null;
            const item = sideIdx === 0 ? front : back;
            const edit = item ? settings.imagePageEdits?.[item.id] : undefined;
            const label = sideIdx === 0 ? (isPassport ? "Passport Bio Page" : "Step 1 · Front Side") : "Step 2 · Back Side";
            const ratioClass = isPassport ? "ratio-passport" : "ratio-id1";

            return (
              <div key={sideIdx} className={`pm-id-slot ${ratioClass} ${item ? "is-filled" : ""}`}>
                <div className="pm-id-slot-head">
                  <strong>{label}</strong>
                  <span>{isPassport ? "125 × 88 mm" : "85.6 × 54 mm"}</span>
                </div>
                {item ? (
                  <>
                    <PageThumb entry={item} rotation={edit?.rotation || 0} filter={edit?.filter || (settings.scanFilter as ScanFilter)} />
                    <div className="pm-id-slot-tools">
                      <button type="button" className="icon-button" aria-label={`Perspective crop ${label}`} onClick={() => setCropEntryId(item.id)}>
                        <Crop size={17} />
                      </button>
                      <button type="button" className="icon-button" aria-label={`Rotate ${label}`} onClick={() => rotateEntry(item.id)}>
                        <RotateCw size={17} />
                      </button>
                      <button
                        type="button"
                        className="button button-outline button-small"
                        onClick={() => {
                          setTargetSide(sideIdx);
                          sideInputRef.current?.click();
                        }}
                      >
                        Retake
                      </button>
                      <button
                        type="button"
                        className="icon-button"
                        aria-label={`Remove ${label}`}
                        onClick={() => onChangeEntries(entries.filter(e => e.id !== item.id))}
                      >
                        <Trash2 size={17} />
                      </button>
                    </div>
                  </>
                ) : (
                  <button
                    type="button"
                    className="pm-id-frame-trigger"
                    disabled={busy}
                    onClick={() => {
                      setTargetSide(sideIdx);
                      sideInputRef.current?.click();
                    }}
                  >
                    <span className="pm-id-alignment-box" aria-hidden="true" />
                    <Camera size={22} />
                    <span>Capture {sideIdx === 0 ? "Front" : "Back"}</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {cropEntry && (
          <PerspectiveCropDialog
            entry={cropEntry}
            initialQuad={settings.scanQuads?.[cropEntry.id]}
            bookMode={false}
            bookSpine={50}
            onSave={(quad) =>
              onUpdateSettings({ scanQuads: { ...settings.scanQuads, [cropEntry.id]: quad } })
            }
            onClose={() => setCropEntryId(null)}
          />
        )}
      </div>
    );
  }

  return (
    <div className="pm-scanner-studio">
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        multiple
        hidden
        disabled={busy}
        onChange={(e) => {
          const files = Array.from(e.currentTarget.files || []);
          if (files.length) onAddFiles(files);
          e.currentTarget.value = "";
        }}
      />

      {slug === "document-scanner" && (
        <div className="pm-mode-tabs" role="group" aria-label="Scanner capture mode">
          <button
            type="button"
            aria-pressed={settings.scanMode === "document"}
            onClick={() => onUpdateSettings({ scanMode: "document", scanFilter: "auto" })}
          >
            <FileText size={16} /> Document
          </button>
          <button
            type="button"
            aria-pressed={settings.scanMode === "book"}
            onClick={() => onUpdateSettings({ scanMode: "book", scanFilter: "auto" })}
          >
            <BookOpen size={16} /> Book Spread
          </button>
          <button
            type="button"
            aria-pressed={settings.scanMode === "receipt"}
            onClick={() => onUpdateSettings({ scanMode: "receipt", scanFilter: "bw" })}
          >
            <Receipt size={16} /> Receipt B&W
          </button>
        </div>
      )}

      <div className="pm-scan-capture-row">
        <button
          type="button"
          className="button button-lime"
          disabled={busy || scanningNative}
          onClick={() => triggerCameraScan(Number(settings.scanPageLimit) || 20)}
        >
          <Camera size={18} />
          {scanningNative ? "Opening scanner…" : "Scan with Camera"}
        </button>
        <button
          type="button"
          className="button button-outline"
          disabled={busy}
          onClick={onOpenGallery}
        >
          <ImagePlus size={18} /> Add from Gallery
        </button>
      </div>

      {scanNotice && <p className="field-note">{scanNotice}</p>}

      {entries.length > 0 && (
        <div className="pm-page-grid" aria-label="Scanned pages">
          {entries.map((entry, idx) => {
            const edit = settings.imagePageEdits?.[entry.id];
            const activeFilter = edit?.filter || (slug === "document-scanner" ? (settings.scanFilter as ScanFilter) : "original");
            return (
              <div
                key={entry.id}
                className="pm-page-card"
                draggable={!busy}
                onDragStart={(e) => {
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("application/x-pm-page", String(idx));
                }}
                onDragOver={(e) => {
                  if (!busy && e.dataTransfer.types.includes("application/x-pm-page")) e.preventDefault();
                }}
                onDrop={(e) => {
                  if (busy || !e.dataTransfer.types.includes("application/x-pm-page")) return;
                  e.preventDefault();
                  const from = Number(e.dataTransfer.getData("application/x-pm-page"));
                  if (Number.isInteger(from)) onChangeEntries(moveItem(entries, from, idx));
                }}
              >
                <div className="pm-page-card-head">
                  <span className="pm-page-badge">
                    {settings.scanMode === "book" && slug === "document-scanner"
                      ? `Pages ${idx * 2 + 1}–${idx * 2 + 2}`
                      : `Page ${idx + 1}`}
                  </span>
                  <button
                    type="button"
                    className="icon-button"
                    disabled={busy}
                    aria-label={`Remove page ${idx + 1}`}
                    onClick={() => onChangeEntries(entries.filter(e => e.id !== entry.id))}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>

                <PageThumb entry={entry} rotation={edit?.rotation || 0} filter={activeFilter} />

                <div className="pm-page-card-actions">
                  <button
                    type="button"
                    className="icon-button"
                    disabled={busy || idx === 0}
                    aria-label={`Move page ${idx + 1} earlier`}
                    onClick={() => onChangeEntries(moveItem(entries, idx, idx - 1))}
                  >
                    <ArrowLeft size={16} />
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    disabled={busy}
                    aria-label={`Perspective crop page ${idx + 1}`}
                    onClick={() => setCropEntryId(entry.id)}
                  >
                    <Crop size={16} />
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    disabled={busy}
                    aria-label={`Rotate page ${idx + 1}`}
                    onClick={() => rotateEntry(entry.id)}
                  >
                    <RotateCw size={16} />
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    disabled={busy}
                    title="Cycle enhancement filter"
                    aria-label={`Cycle filter on page ${idx + 1}`}
                    onClick={() => {
                      const pos = FILTER_LABELS.findIndex(([f]) => f === activeFilter);
                      const next = FILTER_LABELS[(pos + 1) % FILTER_LABELS.length][0];
                      setEntryFilter(entry.id, next);
                    }}
                  >
                    <Sparkles size={16} />
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    disabled={busy || idx === entries.length - 1}
                    aria-label={`Move page ${idx + 1} later`}
                    onClick={() => onChangeEntries(moveItem(entries, idx, idx + 1))}
                  >
                    <ArrowRight size={16} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {cropEntry && (
        <PerspectiveCropDialog
          entry={cropEntry}
          initialQuad={settings.scanQuads?.[cropEntry.id]}
          bookMode={slug === "document-scanner" && settings.scanMode === "book"}
          bookSpine={Number(settings.bookSpine) || 50}
          onSave={(quad, spine) =>
            onUpdateSettings({
              scanQuads: { ...settings.scanQuads, [cropEntry.id]: quad },
              ...(spine !== undefined ? { bookSpine: String(spine) } : {}),
            })
          }
          onClose={() => setCropEntryId(null)}
        />
      )}
    </div>
  );
}
