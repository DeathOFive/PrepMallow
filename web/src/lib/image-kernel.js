/* Copyright (C) 2026 Saaim Sohail; SPDX-License-Identifier: GPL-3.0-only */
import bytes from "pm-rust-kernel";
let kernel;
let initialization;
export function initializeKernel() {
    initialization ??= (async () => {
        if (!bytes) return false;
        try {
            const { instance } = await WebAssembly.instantiate(bytes);
            const k = instance.exports;
            if (typeof k.gray !== "function" || typeof k.buffer_ptr !== "function" || !(k.memory instanceof WebAssembly.Memory)) return;
            const pointer = k.buffer_ptr();
            if (pointer < 0 || pointer + 65536 > k.memory.buffer.byteLength) return;
            kernel = k;
            return true;
        } catch { /* always retain the JS implementation */ }
    })();
    return initialization;
}
export function grayscaleCanvas(context, width, height, signal) {
    const rows = Math.max(1, Math.floor(65536 / (width * 4)));
    for (let y = 0; y < height; y += rows) {
        signal.throwIfAborted();
        const image = context.getImageData(0, y, width, Math.min(rows, height - y));
        const data = image.data;
        if (kernel && data.length <= 65536) {
            const buffer = new Uint8Array(kernel.memory.buffer, kernel.buffer_ptr(), data.length);
            buffer.set(data);
            if (kernel.gray(data.length) === 1) {
                data.set(buffer);
                context.putImageData(image, 0, y);
                continue;
            }
        }
        for (let i = 0; i < data.length; i += 4) {
            const gray = (77 * data[i] + 150 * data[i + 1] + 29 * data[i + 2] + 128) >> 8;
            data[i] = data[i + 1] = data[i + 2] = gray;
        }
        context.putImageData(image, 0, y);
    }
}
