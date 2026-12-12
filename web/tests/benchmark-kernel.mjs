// SPDX-License-Identifier: GPL-3.0-only
// Run with a release Rust kernel path. Open the printed local URL in the browser to measure.
import { build } from "esbuild";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";

const kernel = await readFile(process.argv[2]);
if (!WebAssembly.validate(kernel)) throw new Error("Expected a compiled release WASM module.");
const files = new Map();
for (const variant of ["js", "wasm"]) {
  const bundle = await build({
    entryPoints: [fileURLToPath(new URL("../src/lib/image-kernel.js", import.meta.url))],
    bundle: true, write: false, format: "esm", minify: true,
    plugins: [{ name: "benchmark-kernel", setup(builder) {
      builder.onResolve({ filter: /^pm-rust-kernel$/ }, () => ({ path: "kernel", namespace: "bench" }));
      builder.onLoad({ filter: /.*/, namespace: "bench" }, () => variant === "wasm"
        ? { loader: "binary", contents: kernel } : { loader: "js", contents: "export default null" });
    } }],
  });
  files.set("/" + variant + ".js", ["text/javascript", bundle.outputFiles[0].contents]);
}
files.set("/fixture.png", ["image/png", await readFile(new URL("../public/icon.png", import.meta.url))]);
files.set("/", ["text/html", '<meta charset="utf-8"><pre id="output">Running…</pre><script type="module" src="/bench.js"></script>']);
files.set("/bench.js", ["text/javascript", await readFile(new URL("measure-kernel.js", import.meta.url))]);
const server = createServer((req, res) => {
  const item = files.get(req.url);
  if (!item) { res.writeHead(404).end(); return; }
  res.writeHead(200, { "Content-Type": item[0] }).end(item[1]);
});
server.listen(0, "127.0.0.1", () => console.log("http://127.0.0.1:" + server.address().port));
