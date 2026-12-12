/* Copyright (C) 2026 Saaim Sohail
 * SPDX-License-Identifier: GPL-3.0-only
 */

// Search a finite quality ladder; do not assume byte size is monotonic.
// Codec quality values are encoder hints, not comparable perceptual metrics.
export async function searchImage({ width, height, limit, formats, exact, render, signal }) {
    if (![width, height, limit].every(n => Number.isSafeInteger(n) && n > 0) || !formats.length) {
        throw new Error("Invalid image requirements.");
    }
    const qualities = exact ? [.94, .86, .78, .70, .62, .54, .40, .28, .16, .06] : [.94, .86, .78, .70, .62, .54];
    const supported = new Set(formats);
    for (let round = 0; round < (exact ? 1 : 12); round++) {
        signal.throwIfAborted();
        const encoder = render(width, height);
        let smallest = Infinity;
        try {
            for (const quality of qualities) {
                const candidates = [];
                for (const format of supported) {
                    signal.throwIfAborted();
                    const blob = await encoder.encode(format, quality);
                    signal.throwIfAborted();
                    if (!blob || blob.type !== format || blob.size <= 0) {
                        supported.delete(format);
                        continue;
                    }
                    smallest = Math.min(smallest, blob.size);
                    if (blob.size <= limit) candidates.push({ blob, format, quality, width, height });
                }
                if (candidates.length) {
                    if (candidates.length > 1 && encoder.score) {
                        for (const candidate of candidates) {
                            signal.throwIfAborted();
                            candidate.error = await encoder.score(candidate.blob);
                        }
                    }
                    candidates.sort((a, b) => (a.error ?? 0) - (b.error ?? 0) || a.blob.size - b.blob.size);
                    return candidates[0];
                }
                if (!supported.size) throw new Error("No requested image encoder is available on this device.");
            }
        } finally {
            encoder.close();
        }
        if (exact || (width === 1 && height === 1)) break;
        const scale = Math.max(.35, Math.min(.85, .92 * Math.sqrt(limit / smallest)));
        width = Math.max(1, Math.floor(width * scale));
        height = Math.max(1, Math.floor(height * scale));
    }
    throw new Error("Could not meet the size limit with these requirements. Try a higher limit, WebP or smaller dimensions.");
}
