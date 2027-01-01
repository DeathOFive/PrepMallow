/* Copyright (C) 2026 Saaim Sohail
 * SPDX-License-Identifier: GPL-3.0-only
 */
import { useEffect, useRef, useState } from "react";
import { Eraser, PenTool, Stamp, Upload } from "lucide-react";
import { decodeImage, makeCanvas } from "../lib/images";
import { rasterPage, withPdf } from "../lib/pdfs";
import { renderStampPng } from "../lib/sign-stamp";
import type { Settings } from "../lib/settings";
import { triggerHaptic } from "../android-bridge";

const INK_COLORS = [
  ["#1a1528", "Midnight"],
  ["#173f8f", "Royal Blue"],
  ["#4d2a86", "Aubergine"],
] as const;

export function SignatureStudio({
  file,
  settings,
  busy,
  update,
}: {
  file?: File;
  settings: Settings;
  busy: boolean;
  update: (patch: Partial<Settings>) => void;
}) {
  const padRef = useRef<HTMLCanvasElement>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const drawingRef = useRef<{ x: number; y: number } | null>(null);
  const [pagePreview, setPagePreview] = useState<{ url: string; total: number } | null>(null);
  const [stampUrl, setStampUrl] = useState("");
  const [draggingItem, setDraggingItem] = useState<"sign" | "stamp" | null>(null);

  // Render live stamp preview
  useEffect(() => {
    let active = true;
    let url = "";
    (async () => {
      const blob = await renderStampPng(settings);
      if (!active || !blob) {
        if (active) setStampUrl("");
        return;
      }
      url = URL.createObjectURL(blob);
      setStampUrl(url);
    })();
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [settings.stampPreset, settings.stampText, settings.stampDate]);

  // Render target PDF page preview
  useEffect(() => {
    if (!file) {
      setPagePreview(null);
      return;
    }
    const controller = new AbortController();
    const targetPage = Math.max(1, Number(settings.signPage) || 1);
    (async () => {
      try {
        await withPdf(file, controller.signal, async (pdf) => {
          const clamped = Math.min(pdf.numPages, targetPage);
          const page = await pdf.getPage(clamped);
          const { canvas } = await rasterPage(page, 96, 1100, controller.signal);
          try {
            const url = canvas.toDataURL("image/jpeg", 0.8);
            if (!controller.signal.aborted) {
              setPagePreview({ url, total: pdf.numPages });
            }
          } finally {
            canvas.width = 1;
            page.cleanup();
          }
        });
      } catch {
        if (!controller.signal.aborted) setPagePreview(null);
      }
    })();
    return () => controller.abort();
  }, [file, settings.signPage]);

  function clearPad() {
    const canvas = padRef.current;
    const ctx = canvas?.getContext("2d");
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    update({ signature: "" });
  }

  function exportSignatureFromPad() {
    const canvas = padRef.current;
    if (!canvas) return;
    update({ signature: canvas.toDataURL("image/png") });
  }

  function getPadCoords(e: React.PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * e.currentTarget.width,
      y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * e.currentTarget.height,
    };
  }

  async function importSignatureFile(sigFile: File) {
    try {
      const decoded = await decodeImage(sigFile);
      try {
        const w = Math.min(600, decoded.width);
        const h = Math.max(1, Math.round((decoded.height * w) / decoded.width));
        const { canvas, context } = makeCanvas(w, h);
        context.clearRect(0, 0, w, h);
        context.drawImage(decoded.source, 0, 0, w, h);
        update({ signature: canvas.toDataURL("image/png") });
        canvas.width = 1;
        triggerHaptic("confirm");
      } finally {
        decoded.close();
      }
    } catch { /* ignore invalid image */ }
  }

  function updatePlacement(kind: "sign" | "stamp", clientX: number, clientY: number) {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;
    const px = Math.round(Math.max(5, Math.min(92, ((clientX - rect.left) / rect.width) * 100)));
    const py = Math.round(Math.max(5, Math.min(94, ((clientY - rect.top) / rect.height) * 100)));
    if (kind === "sign") update({ signX: String(px), signY: String(py) });
    else update({ stampX: String(px), stampY: String(py) });
  }

  return (
    <div className="pm-sign-studio">
      <div className="pm-sign-pad-card">
        <div className="pm-sign-pad-header">
          <strong><PenTool size={16} /> Handwritten Signature</strong>
          <div className="pm-ink-pills" role="group" aria-label="Signature ink color">
            {INK_COLORS.map(([hex, name]) => (
              <button
                key={hex}
                type="button"
                className="pm-ink-dot"
                aria-label={`${name} ink`}
                aria-pressed={settings.signInk === hex}
                style={{ "--ink-hex": hex } as React.CSSProperties}
                onClick={() => update({ signInk: hex })}
              />
            ))}
          </div>
        </div>

        <canvas
          ref={padRef}
          width={560}
          height={190}
          className="pm-sign-canvas"
          aria-label="Draw your signature here"
          onPointerDown={(e) => {
            if (busy) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            const pt = getPadCoords(e);
            drawingRef.current = pt;
            const ctx = e.currentTarget.getContext("2d");
            if (ctx) {
              ctx.strokeStyle = settings.signInk || "#1a1528";
              ctx.lineWidth = 4.2;
              ctx.lineCap = "round";
              ctx.lineJoin = "round";
              ctx.beginPath();
              ctx.moveTo(pt.x, pt.y);
            }
          }}
          onPointerMove={(e) => {
            if (!drawingRef.current || busy) return;
            const pt = getPadCoords(e);
            const ctx = e.currentTarget.getContext("2d");
            if (ctx) {
              const midX = (drawingRef.current.x + pt.x) / 2;
              const midY = (drawingRef.current.y + pt.y) / 2;
              ctx.quadraticCurveTo(drawingRef.current.x, drawingRef.current.y, midX, midY);
              ctx.stroke();
            }
            drawingRef.current = pt;
          }}
          onPointerUp={() => {
            if (drawingRef.current) {
              drawingRef.current = null;
              exportSignatureFromPad();
            }
          }}
          onPointerCancel={() => { drawingRef.current = null; }}
        />

        <div className="pm-sign-pad-actions">
          <input
            ref={importRef}
            type="file"
            accept="image/png,image/webp,image/jpeg"
            hidden
            disabled={busy}
            onChange={(e) => {
              const f = e.currentTarget.files?.[0];
              if (f) void importSignatureFile(f);
              e.currentTarget.value = "";
            }}
          />
          <button type="button" className="button button-outline button-small" disabled={busy} onClick={() => importRef.current?.click()}>
            <Upload size={15} /> Import transparent PNG
          </button>
          <button type="button" className="button button-outline button-small" disabled={busy} onClick={clearPad}>
            <Eraser size={15} /> Clear pad
          </button>
        </div>
      </div>

      {pagePreview && (
        <div className="pm-sign-placement">
          <div className="pm-sign-pad-header">
            <strong><Stamp size={16} /> Drag to position on Page {Math.min(pagePreview.total, Math.max(1, Number(settings.signPage) || 1))} of {pagePreview.total}</strong>
          </div>
          <div
            ref={stageRef}
            className="pm-sign-page-stage"
            onPointerMove={(e) => {
              if (draggingItem) updatePlacement(draggingItem, e.clientX, e.clientY);
            }}
            onPointerUp={() => setDraggingItem(null)}
            onPointerCancel={() => setDraggingItem(null)}
          >
            <img src={pagePreview.url} alt="PDF page placement preview" draggable={false} />
            {settings.signature && (
              <div
                className="pm-placed-overlay pm-placed-sign"
                style={{
                  left: `${settings.signX}%`,
                  top: `${settings.signY}%`,
                  width: `${settings.signScale}%`,
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  setDraggingItem("sign");
                }}
              >
                <img src={settings.signature} alt="Placed signature" draggable={false} />
              </div>
            )}
            {stampUrl && (
              <div
                className="pm-placed-overlay pm-placed-stamp"
                style={{
                  left: `${settings.stampX}%`,
                  top: `${settings.stampY}%`,
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  setDraggingItem("stamp");
                }}
              >
                <img src={stampUrl} alt="Placed stamp" draggable={false} />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
