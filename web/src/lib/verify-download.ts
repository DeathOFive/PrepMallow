/* Copyright (C) 2026 Saaim Sohail; SPDX-License-Identifier: GPL-3.0-only */
import type { Output } from "./file-utils";
export async function verifyDownload(file: File, raw: string, signal: AbortSignal): Promise<Output> {
    const expected = raw.trim().toLowerCase();
    if (!/^[a-f0-9]{64}$/.test(expected)) throw new Error("Paste a 64-character SHA-256 digest from a trusted source.");
    if (!globalThis.crypto?.subtle) throw new Error("SHA-256 requires a secure context.");
    signal.throwIfAborted();
    const bytes = await file.arrayBuffer();
    signal.throwIfAborted();
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    signal.throwIfAborted();
    const actual = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
    const match = actual === expected;
    return { name: file.name, verdict: match ? "pass" : "review",
        facts: [["Expected SHA-256", expected], ["Actual SHA-256", actual], ["Match", match ? "Yes" : "No"]],
        warning: match ? "Bytes match the supplied digest. Publisher identity and APK signature are not checked." : "The file differs from the supplied digest. Check the source before using it." };
}
