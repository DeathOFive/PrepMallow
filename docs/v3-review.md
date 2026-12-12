# PrepMallow 3.0 private review

The Android preview uses version code 4 and the separate
`com.saaimsohail.prepmallow.mobile.preview` package. Install it alongside the
official 2.0 app. An older *preview* signed with a different debug key may
conflict with it.

## Try PIE

- Enter “make a WebP under 120 KB at 640x480”, open the suggested tool, choose a photo and run SmartPrep. PIE carries the settings into the workbench. The encoder verifies the final bytes and dimensions.
- Choose “Suggest a tool for my files” on the home screen. PIE uses the file types, common file headers and batch composition to suggest a reviewable action.
- Choose “Read text from an image” for printed English. OCR uses a bundled Tesseract LSTM in a cancellable WebView worker. The output can be copied or saved. For scanned PDFs, export pages as images first.
- Choose “Review sensitive information” for images, UTF-8 text or a PDF with selectable text. The check reports counts for likely email addresses, formatted Pakistani CNICs and Luhn-valid card-number patterns. It does not redact or certify a document safe to share.
- In Photo workflows, expand “My workflow recipes”. Save up to 20 named presets, then apply one to a new batch. Files and OCR text are never stored as part of a recipe.
- Switch PIE’s input labels between English, Urdu and Spanish on the home screen. Commands are interpreted in English. The rest of the interface is in English.

## Implementation and checks

PIE matches explicit intents and constraints, then uses a compact local
nearest-neighbour classifier for paraphrases. The editable English examples are
in `web/src/lib/pie-intent.js`. OCR is the trained neural component. Compression
uses actual encodings and compares squared pixel error over five sampled patches
when both codecs fit at the same quality setting. These samples do not establish
a whole-image perceptual quality guarantee.

The desktop MCP adapter exposes scoped file inspection, checksum comparison,
OCR and image preparation over stdio. APK signer verification is available
in the desktop CLI. See [CLI usage](../cli/README.md).

Browser checks included the 640×480 command, an image-to-text export, file header
mismatch, a file recommendation carried through to processing, sensitive-pattern
counts, a named preset across reload, OCR cancellation and retry, and 360-pixel
layout with Urdu labels. The generated two-line English sample produced both
lines correctly. The browser test observed zero external requests. The sample
is a functional check, not an OCR accuracy benchmark.

To repeat the end-to-end check, run `npm ci && npm run build` in `web`,
then run `python web/tests/browser-review.py --chromium /path/to/chromium`
from the repository root with the Python Playwright package installed.
The browser and CLI tests use generated samples.

The optional Rust grayscale and JavaScript implementations produced identical
RGBA output at 127×129, 257×255 and 1024×1024 with the existing PNG icon as a fixture.
Seven timed runs followed one warmup per size in Linux x86-64 headless Chromium
140.0.7339.82. Initialization took 15 ms. Median JS/WASM times in milliseconds
were 0.2/0.3, 1.3/1.3 and 13.9/11.8 respectively. Timing varied substantially
on the shared host. Raw observations are in `kernel-review.json`.
Run `node web/tests/benchmark-kernel.mjs /path/to/prepmallow_kernel.wasm`
and open its loopback URL to repeat the measurement on another browser.

Physical Android picker/share behavior, WebView worker behavior, peak memory,
on-device OCR accuracy and native-language review of sample UI labels remain
release checks. The source uses WebAssembly OCR inside the Android workspace.
There is no JNI OCR backend. F-Droid provenance review remains open.
