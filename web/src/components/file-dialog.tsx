/* Copyright (C) 2026 Saaim Sohail
 * SPDX-License-Identifier: GPL-3.0-only
 */
"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { closeWithMotion, stopRouteMotion } from "../lib/motion";
import { X } from "lucide-react";

export function FileDialog({ label, children, onClose }: { label: string; children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const stopClosing = useRef<(() => void) | void>(undefined);
  function dismiss() {
    const dialog = ref.current;
    if (dialog?.open && !dialog.dataset.closing) stopClosing.current = closeWithMotion(dialog, () => { dialog.close(); onClose(); });
  }
  useEffect(() => {
    stopRouteMotion();
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      stopClosing.current?.();
      if (dialog?.open) dialog.close();
    };
  }, []);
  return <dialog className="file-dialog" ref={ref} aria-label={label}
    onCancel={(event) => { event.preventDefault(); dismiss(); }}
    onClick={(event) => { if (event.target === event.currentTarget) dismiss(); }}>
    <div className="dialog-content">
      <button className="icon-button dialog-close" type="button" aria-label="Close" onClick={dismiss}><X size={20} /></button>
      {children}
    </div>
  </dialog>;
}
