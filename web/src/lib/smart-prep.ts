/* Copyright (C) 2026 Saaim Sohail
 * SPDX-License-Identifier: GPL-3.0-only
 */
import { boundedDimensions, decodeImage, encode, extension, makeCanvas } from "./images";
import { drawSource, drawWatermark } from "./image-edits";
import { grayscaleCanvas } from "./image-kernel";
import { fileSize, integer, MAX_EDGE, MAX_PIXELS, stemOf, type Output } from "./file-utils";
import type { ImageType, Settings } from "./settings";
import { searchImage } from "./smart-search";

// Compare the same five native-resolution patches in every encoder candidate.
function samples(source: CanvasImageSource, width: number, height: number) {
    const w = Math.min(32, width), h = Math.min(32, height);
    const { context, canvas } = makeCanvas(w * 5, h);
    try {
        const positions = [[.15, .15], [.85, .15], [.5, .5], [.15, .85], [.85, .85]];
        positions.forEach(([x, y], i) => context.drawImage(source, Math.round(x * (width-w)),
            Math.round(y * (height-h)), w, h, i*w, 0, w, h));
        return context.getImageData(0, 0, w*5, h).data;
    } finally { canvas.width = canvas.height = 1; }
}

export async function prepareImage(file: File, settings: Settings, signal: AbortSignal, workflow = false): Promise<Output> {
    const limit = integer(settings.target, "Maximum size", 5, 25000) * 1000;
    const hasWidth = Boolean(settings.compressWidth.trim());
    const hasHeight = Boolean(settings.compressHeight.trim());
    if (hasWidth !== hasHeight) throw new Error("Enter both exact dimensions or leave both blank.");
    const exact = hasWidth && hasHeight;
    const formats: ImageType[] = settings.smartFormat === "auto" ? ["image/jpeg", "image/webp"]
        : settings.smartFormat === "image/jpeg" || settings.smartFormat === "image/webp" ? [settings.smartFormat]
        : [];
    if (!formats.length) throw new Error("Choose a supported output format.");
    const matte = /^#[\da-f]{6}$/i.test(settings.background) ? settings.background : "#ffffff";
    signal.throwIfAborted();
    const source = await decodeImage(file);
    try {
        signal.throwIfAborted();
        let [width, height] = boundedDimensions(source.width, source.height);
        if (exact) {
            width = integer(settings.compressWidth, "Width", 1, MAX_EDGE);
            height = integer(settings.compressHeight, "Height", 1, MAX_EDGE);
            if (width * height > MAX_PIXELS) throw new Error("Choose dimensions within 24 megapixels.");
        }
        if (workflow && settings.smartGray) await (await import("./image-kernel")).initializeKernel();
        signal.throwIfAborted();
        const result = await searchImage({
            width, height, limit, formats, exact, signal,
            render(w: number, h: number) {
                const { canvas, context } = makeCanvas(w, h);
                try {
                    drawSource(context, source, w, h, exact ? (settings.compressFit === "crop" ? "crop" : "pad") : "stretch", matte);
                    if (workflow && settings.smartGray) grayscaleCanvas(context, w, h, signal);
                    if (workflow && settings.watermark.trim()) drawWatermark(context, w, h, { ...settings, watermark: settings.watermark.slice(0, 150) });
                } catch (error) {
                    canvas.width = canvas.height = 1;
                    throw error;
                }
                let reference: Uint8ClampedArray | undefined;
                return {
                    async score(blob: Blob) {
                        reference ??= samples(canvas, w, h);
                        const candidate = await decodeImage(new File([blob], "candidate", { type: blob.type }));
                        try {
                            const actual = samples(candidate.source, w, h);
                            let sum = 0;
                            for (let i = 0; i < actual.length; i++) sum += (actual[i] - reference[i]) ** 2;
                            return sum / actual.length;
                        } finally { candidate.close(); }
                    },
                    async encode(format: ImageType, quality: number) {
                        try { return await encode(canvas, format, quality); }
                        catch (error) {
                            signal.throwIfAborted();
                            if (formats.length === 1) throw error;
                            return null;
                        }
                    },
                    close() { canvas.width = canvas.height = 1; },
                };
            },
        });
        signal.throwIfAborted();
        const format = result.format as ImageType;
        const name = stemOf(file) + "-ready." + extension(format);
        if (result.blob.size > limit || result.blob.type !== format || !formats.includes(format)) throw new Error("Output verification failed.");
        const decoded = await decodeImage(new File([result.blob], name, { type: format }));
        try {
            signal.throwIfAborted();
            if (decoded.width !== result.width || decoded.height !== result.height ||
                (exact && (decoded.width !== width || decoded.height !== height))) throw new Error("Output dimensions did not match.");
            return {
                name, blob: result.blob, originalBytes: file.size, verdict: "pass",
                detail: decoded.width + " × " + decoded.height + " px",
                facts: [
                    ["Format", extension(format).toUpperCase()],
                    ["Size limit", fileSize(result.blob.size) + " / " + fileSize(limit)],
                    ["Verified dimensions", decoded.width + " × " + decoded.height + " px"],
                    ["Original metadata", "Fresh re-encoded copy"],
                ],
            };
        } finally { decoded.close(); }
    } finally { source.close(); }
}
