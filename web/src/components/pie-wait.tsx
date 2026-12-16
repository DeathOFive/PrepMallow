// SPDX-License-Identifier: GPL-3.0-only
import { useEffect, useState } from "react";
import { waitCaption } from "../lib/pie-wait";

export function PieWait({ mode, visible = true }: { mode: "chat" | "file"; visible?: boolean }) {
  const [step,setStep] = useState(0);
  useEffect(() => {
    if (!visible || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setStep(i => i + 1), 3600);
    return () => clearInterval(timer);
  }, [visible]);
  return <div className="pie-wait" role="status">
    <img src="pie.png" width="108" height="108" alt="" />
    <div className="pie-dots" aria-hidden="true"><i /><i /><i /></div>
    <span className="sr-only">{mode === "chat" ? "PIE is writing a reply." : "Preparing your files."}</span>
    <span key={step} aria-hidden="true">{waitCaption(mode,step)}</span>
  </div>;
}
