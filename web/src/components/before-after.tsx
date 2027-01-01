/* Copyright (C) 2026 Saaim Sohail
 * SPDX-License-Identifier: GPL-3.0-only
 */
import { useEffect, useRef, useState } from "react";
import { MoveHorizontal } from "lucide-react";
import { fileSize } from "../lib/file-utils";
import { triggerHaptic } from "../android-bridge";

type Props = {
  beforeFile: File;
  afterBlob: Blob;
  afterName: string;
};

export function BeforeAfterSlider({ beforeFile, afterBlob, afterName }: Props) {
  const [beforeUrl, setBeforeUrl] = useState("");
  const [afterUrl, setAfterUrl] = useState("");
  const [split, setSplit] = useState(50);
  const [broken, setBroken] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const crossedMidRef = useRef(true);

  useEffect(() => {
    if (!beforeFile.type.startsWith("image/") && !/\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(beforeFile.name)) {
      setBeforeUrl("");
      return;
    }
    const u1 = URL.createObjectURL(beforeFile);
    setBeforeUrl(u1);
    return () => URL.revokeObjectURL(u1);
  }, [beforeFile]);

  useEffect(() => {
    if (!afterBlob.type.startsWith("image/")) {
      setAfterUrl("");
      return;
    }
    const u2 = URL.createObjectURL(afterBlob);
    setAfterUrl(u2);
    return () => URL.revokeObjectURL(u2);
  }, [afterBlob]);

  if (!beforeUrl || !afterUrl || broken) return null;

  const updateFromClientX = (clientX: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const pct = Math.max(2, Math.min(98, Math.round(((clientX - rect.left) / rect.width) * 100)));
    if (Math.abs(pct - 50) <= 1 && !crossedMidRef.current) {
      crossedMidRef.current = true;
      triggerHaptic("tick");
    } else if (Math.abs(pct - 50) > 3) {
      crossedMidRef.current = false;
    }
    setSplit(pct);
  };

  const saving = beforeFile.size > 0 ? Math.round((1 - afterBlob.size / beforeFile.size) * 100) : 0;

  return (
    <figure className="pm-compare" aria-label={`Before and after comparison for ${afterName}`}>
      <div className="pm-compare-badges">
        <span className="pm-compare-tag before">Before · {fileSize(beforeFile.size)}</span>
        <span className="pm-compare-tag after">
          After · {fileSize(afterBlob.size)}
          {saving > 0 ? ` (${saving}% smaller)` : ""}
        </span>
      </div>
      <div
        ref={containerRef}
        className="pm-compare-stage"
        style={{ "--pm-split": `${split}%` } as React.CSSProperties}
        onPointerDown={(e) => {
          draggingRef.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          updateFromClientX(e.clientX);
        }}
        onPointerMove={(e) => {
          if (draggingRef.current) updateFromClientX(e.clientX);
        }}
        onPointerUp={() => { draggingRef.current = false; }}
        onPointerCancel={() => { draggingRef.current = false; }}
      >
        <img
          className="pm-compare-img pm-compare-after"
          src={afterUrl}
          alt={`Processed output ${afterName}`}
          draggable={false}
          onError={() => setBroken(true)}
        />
        <img
          className="pm-compare-img pm-compare-before"
          src={beforeUrl}
          alt={`Original ${beforeFile.name}`}
          draggable={false}
          onError={() => setBroken(true)}
        />
        <div className="pm-compare-divider" aria-hidden="true" />
        <button
          type="button"
          role="slider"
          className="pm-compare-handle"
          aria-label="Comparison split position"
          aria-valuemin={2}
          aria-valuemax={98}
          aria-valuenow={split}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") { e.preventDefault(); setSplit(s => Math.max(2, s - 4)); }
            else if (e.key === "ArrowRight") { e.preventDefault(); setSplit(s => Math.min(98, s + 4)); }
            else if (e.key === "Home") { e.preventDefault(); setSplit(5); }
            else if (e.key === "End") { e.preventDefault(); setSplit(95); }
          }}
        >
          <MoveHorizontal size={18} />
        </button>
      </div>
    </figure>
  );
}
