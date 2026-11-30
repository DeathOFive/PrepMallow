/* Copyright (C) 2026 Saaim Sohail
 * SPDX-License-Identifier: GPL-3.0-only
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { searchImage } from "../src/lib/smart-search.js";

function scenario(options = {}) {
    let closes = 0;
    const controller = new AbortController();
    const config = {
        width: 600, height: 400, limit: 1000,
        formats: ["image/jpeg", "image/webp"], exact: false,
        signal: controller.signal,
        render(w, h) {
            return {
                encode(format, quality) {
                    const size = Math.ceil(w * h * quality * (format === "image/webp" ? .006 : .008));
                    return new Blob([new Uint8Array(size)], { type: format });
                },
                close() { closes++; },
            };
        },
        ...options,
    };
    return { config, controller, closes: () => closes };
}

test("automatic selection finds smaller candidate at highest tested quality", async () => {
    const s = scenario({ limit: 2000 });
    const r = await searchImage(s.config);
    assert.equal(r.format, "image/webp");
    assert.equal(r.quality, .94);
    assert.equal(r.width, 600);
    assert.ok(r.blob.size <= 2000);
    assert.equal(s.closes(), 1);
});

test("unlocked dimensions shrink until the actual byte limit is met", async () => {
    const s = scenario({ limit: 200 });
    const r = await searchImage(s.config);
    assert.ok(r.width < 600 && r.height < 400);
    assert.ok(r.blob.size <= 200);
    assert.ok(s.closes() > 1);
});

test("exact dimensions never silently shrink", async () => {
    const s = scenario({ exact: true, limit: 1 });
    await assert.rejects(searchImage(s.config), /Could not meet/);
    assert.equal(s.closes(), 1);
});

test("requested codec is respected", async () => {
    const s = scenario({ formats: ["image/jpeg"], limit: 2000 });
    assert.equal((await searchImage(s.config)).format, "image/jpeg");
});

test("wrong MIME from an unsupported encoder is rejected", async () => {
    const s = scenario({ render() { return { encode() { return new Blob(["x"], { type: "image/png" }); }, close() {} }; } });
    await assert.rejects(searchImage(s.config), /No requested/);
});

test("cancellation prevents a result and releases the canvas adapter", async () => {
    const s = scenario();
    const original = s.config.render;
    s.config.render = (w, h) => {
        const encoder = original(w, h);
        return { ...encoder, encode() { s.controller.abort(); return new Blob(["x"], { type: "image/jpeg" }); } };
    };
    await assert.rejects(searchImage(s.config), { name: "AbortError" });
    assert.equal(s.closes(), 1);
});
