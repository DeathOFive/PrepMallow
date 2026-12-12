// SPDX-License-Identifier: GPL-3.0-only
import * as js from "/js.js";
import * as wasm from "/wasm.js";

async function measure() {
  const image = await createImageBitmap(await (await fetch("/fixture.png")).blob());
  const start = performance.now();
  if (!await wasm.initializeKernel()) throw new Error("WASM failed to initialize.");
  const report = { browser: navigator.userAgent, wasmInitMs: performance.now() - start, cases: [] };
  for (const [width, height] of [[127, 129], [257, 255], [1024, 1024]]) {
    const canvas = document.createElement("canvas");
    canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, width, height);
    const input = ctx.getImageData(0, 0, width, height);
    const times = { js: [], wasm: [] };
    let expected;
    for (let run = 0; run < 8; run++) {
      for (const [key, module] of (run % 2 ? [["wasm", wasm], ["js", js]] : [["js", js], ["wasm", wasm]])) {
        ctx.putImageData(input, 0, 0);
        const signal = new AbortController().signal;
        const start = performance.now();
        module.grayscaleCanvas(ctx, width, height, signal);
        const elapsed = performance.now() - start;
        if (run) times[key].push(elapsed);
        const actual = ctx.getImageData(0, 0, width, height).data;
        if (expected && actual.some((v, i) => v !== expected[i])) throw new Error("Pixel mismatch at " + width);
        expected ??= actual;
      }
    }
    report.cases.push({ width, height, times });
  }
  return report;
}
const output = document.getElementById("output");
try { output.textContent = JSON.stringify(await measure(), null, 2); }
catch (error) { output.textContent = "Failed: " + error.message; }
