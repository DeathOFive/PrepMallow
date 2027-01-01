/* Copyright (C) 2026 Saaim Sohail
 * SPDX-License-Identifier: GPL-3.0-only
 */
import type { Intake } from "./lib/catalog";
import { MAX_FILE_BYTES, MAX_TOTAL_BYTES } from "./lib/file-utils";

export type Imported = { id: string; name: string; mime: string; size?: number; relativePath?: string };
type ImportNotice = { source: "picker" | "share" | "scanner"; files: Imported[]; pdf?: Imported; warnings: string[] };
export type Selection = { files: File[]; pdf?: File; warnings: string[] };
export type ExportAction = "save" | "saveAs" | "share";

export type OcrBlock = {
  text: string;
  left?: number;
  top?: number;
  right?: number;
  bottom?: number;
};

export type NativeOcrResult = {
  text: string;
  width: number;
  height: number;
  blocks: OcrBlock[];
};

export type ScanSessionResult = {
  cancelled?: boolean;
  fallback?: boolean;
  files: File[];
  pdf?: File;
  warnings: string[];
};

export type WindowInsetsPayload = {
  top?: number;
  right?: number;
  bottom?: number;
  left?: number;
  imeBottom?: number;
  keyboardLift?: number;
  keyboardOpen?: boolean;
};

type WebMessagePortLike = {
  postMessage(message: string): void;
  onmessage?: ((event: MessageEvent<string>) => void) | null;
  addEventListener?: (type: "message", listener: (event: MessageEvent<string>) => void) => void;
};

type LegacyBridge = {
  ready?(): void;
  takeIntro?(): boolean;
  piePackState?(): string;
  piePackMessage?(): string;
  installPiePack?(): void;
  stopPiePack?(): void;
  clearPieContext?(): void;
  askLocalPie?(id: string, q: string, facts: string, history: string): void;
  pick?(kind: Intake, multiple: boolean, folder: boolean): void;
  beginExport?(action: string, name: string, mime: string, size: number): string;
  appendExport?(id: string, base64: string): boolean;
  finishExport?(id: string): boolean;
  cancelExport?(id: string): void;
  copy?(text: string): boolean;
};

export type ClientBridge = {
  readonly isWebMessage: boolean;
  init(): Promise<void>;
  ready(): void;
  takeIntro(): boolean;
  piePackState(): string;
  piePackMessage(): string;
  installPiePack(): void;
  stopPiePack(): void;
  clearPieContext(): void;
  askLocalPie(id: string, q: string, facts: string, history: string): void;
  pick(kind: Intake, multiple: boolean, folder: boolean): void;
  beginExport(action: ExportAction, name: string, mime: string, size: number): Promise<string>;
  appendExport(id: string, base64: string): Promise<boolean>;
  finishExport(id: string): Promise<boolean>;
  cancelExport(id: string): Promise<void>;
  copy(text: string): Promise<boolean>;
  haptic(kind?: "tick" | "confirm" | "reject"): void;
  startDocumentScan(pageLimit?: number, allowGallery?: boolean): Promise<ScanSessionResult>;
  recognizeText(imageBase64: string): Promise<{ fallback?: boolean; ocr?: NativeOcrResult }>;
};

declare global {
  interface Window {
    PrepMallowBridge?: WebMessagePortLike;
    PrepMallowAndroid?: LegacyBridge;
    prepmallowHandleBack?: () => boolean;
  }
}

function applyInsetsToCss(insets?: WindowInsetsPayload) {
  if (!insets || typeof document === "undefined") return;
  const root = document.documentElement;
  if (typeof insets.top === "number") root.style.setProperty("--pm-inset-top", `${Math.max(0, insets.top)}px`);
  if (typeof insets.right === "number") root.style.setProperty("--pm-inset-right", `${Math.max(0, insets.right)}px`);
  if (typeof insets.bottom === "number") root.style.setProperty("--pm-inset-bottom", `${Math.max(0, insets.bottom)}px`);
  if (typeof insets.left === "number") root.style.setProperty("--pm-inset-left", `${Math.max(0, insets.left)}px`);
  if (typeof insets.imeBottom === "number") root.style.setProperty("--pm-ime-bottom", `${Math.max(0, insets.imeBottom)}px`);
  if (typeof insets.keyboardLift === "number") root.style.setProperty("--pm-keyboard-lift", `${Math.max(0, insets.keyboardLift)}px`);
  if (typeof insets.keyboardOpen === "boolean") {
    if (insets.keyboardOpen) root.dataset.nativeKeyboard = "open";
    else delete root.dataset.nativeKeyboard;
  }
  syncKeyboardAttribute();
}

let vvLiftPx = 0;
function syncKeyboardAttribute() {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const open = root.dataset.nativeKeyboard === "open" || vvLiftPx > 88;
  if (open) root.dataset.keyboard = "open";
  else delete root.dataset.keyboard;
}

export function installViewportInsetsSync() {
  if (typeof window === "undefined" || typeof document === "undefined") return () => {};
  const vv = window.visualViewport;
  const update = () => {
    if (!vv) return;
    const lift = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
    vvLiftPx = lift;
    document.documentElement.style.setProperty("--pm-vv-lift", `${lift}px`);
    syncKeyboardAttribute();
  };
  vv?.addEventListener("resize", update);
  vv?.addEventListener("scroll", update);
  window.addEventListener("resize", update);
  update();
  return () => {
    vv?.removeEventListener("resize", update);
    vv?.removeEventListener("scroll", update);
    window.removeEventListener("resize", update);
  };
}

if (typeof window !== "undefined") {
  installViewportInsetsSync();
}

function createWebMessageBridge(port: WebMessagePortLike): ClientBridge {
  let seq = 0;
  let intro = false;
  let packState = "checking";
  let packMessage = "";
  const pending = new Map<string, (reply: Record<string, unknown>) => void>();

  const handleMessage = (event: MessageEvent<string>) => {
    if (typeof event.data !== "string" || !event.data) return;
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(event.data) as Record<string, unknown>;
    } catch {
      return;
    }
    const type = msg.type;
    if (type === "init") {
      intro = Boolean(msg.playIntro);
      if (typeof msg.piePackState === "string") packState = msg.piePackState;
      if (typeof msg.piePackMessage === "string") packMessage = msg.piePackMessage;
      applyInsetsToCss(msg.insets as WindowInsetsPayload | undefined);
      const id = typeof msg.id === "string" ? msg.id : "";
      const resolver = pending.get(id);
      if (resolver) {
        pending.delete(id);
        resolver(msg);
      }
      return;
    }
    if (type === "insets") {
      applyInsetsToCss(msg.insets as WindowInsetsPayload | undefined);
      return;
    }
    if (type === "backRequest") {
      const id = typeof msg.id === "string" ? msg.id : "";
      let handled = false;
      try {
        handled = Boolean(window.prepmallowHandleBack && window.prepmallowHandleBack());
      } catch {
        handled = false;
      }
      port.postMessage(JSON.stringify({ type: "backReply", id, handled }));
      return;
    }
    if (type === "import" && msg.detail) {
      window.dispatchEvent(new CustomEvent("prepmallow-import", { detail: msg.detail }));
      return;
    }
    if (type === "pie-pack" && msg.detail) {
      const detail = msg.detail as { type?: string; text?: string; state?: string };
      if (typeof detail.state === "string") packState = detail.state;
      if (typeof detail.text === "string" && (detail.type === "state" || detail.type === "download")) {
        packMessage = detail.text;
      }
      window.dispatchEvent(new CustomEvent("pie-pack", { detail }));
      return;
    }
    if (type === "reply") {
      const id = typeof msg.id === "string" ? msg.id : "";
      const resolver = pending.get(id);
      if (resolver) {
        pending.delete(id);
        resolver(msg);
      }
    }
  };

  if (typeof port.addEventListener === "function") {
    port.addEventListener("message", handleMessage);
  } else {
    port.onmessage = handleMessage;
  }

  function send(type: string, payload: Record<string, unknown> = {}, timeoutMs = 0) {
    const id = "pm-" + (++seq);
    return new Promise<Record<string, unknown>>((resolve) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      if (timeoutMs > 0) {
        timer = setTimeout(() => {
          if (pending.delete(id)) resolve({ ok: false, timeout: true });
        }, timeoutMs);
      }
      pending.set(id, (reply) => {
        if (timer) clearTimeout(timer);
        resolve(reply);
      });
      port.postMessage(JSON.stringify({ id, type, ...payload }));
    });
  }

  function fire(type: string, payload: Record<string, unknown> = {}) {
    port.postMessage(JSON.stringify({ id: "", type, ...payload }));
  }

  let initPromise: Promise<void> | undefined;

  return {
    isWebMessage: true,
    init() {
      initPromise ??= send("handshake", {}, 1500).then(() => undefined);
      return initPromise;
    },
    ready() { fire("ready"); },
    takeIntro() { const v = intro; intro = false; return v; },
    piePackState() { return packState; },
    piePackMessage() { return packMessage; },
    installPiePack() { fire("installPiePack"); },
    stopPiePack() { fire("stopPiePack"); },
    clearPieContext() { fire("clearPieContext"); },
    askLocalPie(requestId, question, facts, history) {
      fire("askLocalPie", { requestId, question, facts, history });
    },
    pick(kind, multiple, folder) {
      fire("pick", { kind, multiple, folder });
    },
    async beginExport(action, name, mime, size) {
      const reply = await send("beginExport", { action, name, mime, size }, 8000);
      return typeof reply.exportId === "string" ? reply.exportId : "";
    },
    async appendExport(exportId, chunk) {
      const reply = await send("appendExport", { exportId, chunk }, 15000);
      return Boolean(reply.ok);
    },
    async finishExport(exportId) {
      const reply = await send("finishExport", { exportId }, 120000);
      return Boolean(reply.ok);
    },
    async cancelExport(exportId) {
      fire("cancelExport", { exportId });
    },
    async copy(text) {
      const reply = await send("copy", { text }, 4000);
      return Boolean(reply.ok);
    },
    haptic(kind = "tick") {
      fire("haptic", { kind });
    },
    async startDocumentScan(pageLimit = 20, allowGallery = true) {
      const reply = await send("startDocumentScan", { pageLimit, allowGallery });
      if (reply.cancelled) return { cancelled: true, files: [], warnings: [] };
      if (reply.fallback || !reply.ok || !reply.scan) {
        return {
          fallback: true,
          files: [],
          warnings: typeof reply.error === "string" ? [reply.error] : [],
        };
      }
      const selection = await readSelection(reply.scan as ImportNotice);
      return { files: selection.files, pdf: selection.pdf, warnings: selection.warnings };
    },
    async recognizeText(imageBase64) {
      const reply = await send("recognizeText", { imageBase64 }, 45000);
      if (reply.ok && reply.ocr) return { ocr: reply.ocr as NativeOcrResult };
      return { fallback: true };
    },
  };
}

function createLegacyBridgeAdapter(legacy: LegacyBridge): ClientBridge {
  return {
    isWebMessage: false,
    async init() {},
    ready() { legacy.ready?.(); },
    takeIntro() { return Boolean(legacy.takeIntro?.()); },
    piePackState() { return legacy.piePackState?.() || "ready"; },
    piePackMessage() { return legacy.piePackMessage?.() || ""; },
    installPiePack() { legacy.installPiePack?.(); },
    stopPiePack() { legacy.stopPiePack?.(); },
    clearPieContext() { legacy.clearPieContext?.(); },
    askLocalPie(id, q, facts, history) { legacy.askLocalPie?.(id, q, facts, history); },
    pick(kind, multiple, folder) { legacy.pick?.(kind, multiple, folder); },
    async beginExport(action, name, mime, size) {
      return legacy.beginExport?.(action === "saveAs" ? "save" : action, name, mime, size) || "";
    },
    async appendExport(id, chunk) { return Boolean(legacy.appendExport?.(id, chunk)); },
    async finishExport(id) { return Boolean(legacy.finishExport?.(id)); },
    async cancelExport(id) { legacy.cancelExport?.(id); },
    async copy(text) { return Boolean(legacy.copy?.(text)); },
    haptic() {},
    async startDocumentScan() { return { fallback: true, files: [], warnings: [] }; },
    async recognizeText() { return { fallback: true }; },
  };
}

export const android: ClientBridge | undefined =
  typeof window !== "undefined" && window.PrepMallowBridge
    ? createWebMessageBridge(window.PrepMallowBridge)
    : typeof window !== "undefined" && window.PrepMallowAndroid
      ? createLegacyBridgeAdapter(window.PrepMallowAndroid)
      : undefined;

export function triggerHaptic(kind: "tick" | "confirm" | "reject" = "tick") {
  if (android) {
    android.haptic(kind);
    return;
  }
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(kind === "confirm" ? 14 : kind === "reject" ? [12, 24, 12] : 6);
    } catch { /* ignore unsupported environments */ }
  }
}

let pickerResult: ((notice: ImportNotice) => void) | undefined;

function onImportNotice(handler: (detail: ImportNotice) => void) {
  const listener = (event: Event) => handler((event as CustomEvent<ImportNotice>).detail);
  window.addEventListener("prepmallow-import", listener);
  return () => window.removeEventListener("prepmallow-import", listener);
}

if (typeof window !== "undefined") {
  onImportNotice(notice => {
    if (notice.source !== "picker") return;
    const resolve = pickerResult;
    pickerResult = undefined;
    resolve?.(notice);
  });
}

async function fetchImportedFile(source: Imported, currentTotal: number): Promise<File> {
  const response = await fetch("../import/" + encodeURIComponent(source.id), { cache: "no-store" });
  if (!response.ok || !response.body) throw new Error("This file could not be opened.");
  const reader = response.body.getReader();
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_FILE_BYTES || currentTotal + size > MAX_TOTAL_BYTES) {
        await reader.cancel();
        throw new Error("The selection exceeds the file size limit.");
      }
      parts.push(value as Uint8Array<ArrayBuffer>);
    }
  } finally {
    reader.releaseLock();
  }
  const file = new File(parts, source.name, { type: source.mime });
  if (source.relativePath) Object.defineProperty(file, "webkitRelativePath", { value: source.relativePath });
  return file;
}

async function readSelection(notice: ImportNotice): Promise<Selection> {
  const files: File[] = [];
  const warnings = (notice.warnings || []).slice();
  let total = 0;
  for (const source of notice.files || []) {
    try {
      const file = await fetchImportedFile(source, total);
      total += file.size;
      files.push(file);
    } catch (error) {
      warnings.push(source.name + " · " + (error instanceof Error ? error.message : "Could not read the file."));
    }
  }
  let pdf: File | undefined;
  if (notice.pdf) {
    try {
      pdf = await fetchImportedFile(notice.pdf, total);
    } catch {
      /* scanned JPEG pages remain usable even if PDF fetch is skipped */
    }
  }
  return { files, pdf, warnings };
}

export async function chooseFiles(kind: Intake, multiple: boolean, folder = false) {
  if (!android) return { files: [], warnings: ["Open PrepMallow on Android to choose files from your device."] };
  if (pickerResult) return { files: [], warnings: ["Finish the current file selection first."] };
  const notice = await new Promise<ImportNotice>(resolve => {
    pickerResult = resolve;
    android.pick(kind, multiple, folder);
  });
  return readSelection(notice);
}

export function watchSharedFiles(handler: (selection: Selection) => void) {
  return onImportNotice(notice => {
    if (notice.source === "share") void readSelection(notice).then(handler);
  });
}

export async function startNativeDocumentScan(pageLimit = 20, allowGallery = true): Promise<ScanSessionResult> {
  if (!android) return { fallback: true, files: [], warnings: [] };
  return android.startDocumentScan(pageLimit, allowGallery);
}

export async function recognizeTextWithNativeBridge(blob: Blob): Promise<NativeOcrResult | null> {
  if (!android) return null;
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const base64 = chunkToBase64(bytes);
  const res = await android.recognizeText(base64);
  if (res.fallback || !res.ocr) return null;
  return res.ocr;
}

const transferSize = 256 * 1024;

export function chunkToBase64(bytes: Uint8Array) {
  let raw = "";
  for (let start = 0; start < bytes.length; start += 8192) {
    raw += String.fromCharCode(...bytes.subarray(start, start + 8192));
  }
  return btoa(raw);
}

export function canShareFiles(): boolean {
  if (android) return true;
  return typeof navigator !== "undefined" && typeof navigator.share === "function";
}

export async function exportBlob(blob: Blob, name: string, action: ExportAction) {
  if (!android) {
    if (action === "share" && typeof navigator !== "undefined" && typeof navigator.share === "function") {
      const file = new File([blob], name, { type: blob.type || "application/octet-stream" });
      if (!navigator.canShare || navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: name });
          triggerHaptic("confirm");
          return;
        } catch (err) {
          if (err instanceof DOMException && err.name === "AbortError") return;
        }
      }
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    triggerHaptic("confirm");
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
    return;
  }
  const id = await android.beginExport(action, name, blob.type || "application/octet-stream", blob.size);
  if (!id) throw new Error("Could not start the export. Check available storage or try a smaller file.");
  try {
    for (let offset = 0; offset < blob.size; offset += transferSize) {
      const bytes = new Uint8Array(await blob.slice(offset, offset + transferSize).arrayBuffer());
      if (!(await android.appendExport(id, chunkToBase64(bytes)))) throw new Error("Could not prepare the file.");
    }
    if (!(await android.finishExport(id))) throw new Error("Could not open the export. Try again.");
    triggerHaptic("confirm");
  } catch (error) {
    await android.cancelExport(id);
    throw error;
  }
}

export async function copyToClipboard(text: string) {
  if (android) {
    if (!(await android.copy(text))) throw new Error("Text is too large for the clipboard.");
    triggerHaptic("confirm");
    return;
  }
  await navigator.clipboard.writeText(text);
  triggerHaptic("confirm");
}
