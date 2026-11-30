# PrepMallow architecture

This describes the development source, not a claim that every published APK contains these features.

```mermaid
flowchart TD
    A[Android system document picker / Share] --> B[Java import layer]
    B --> C[Local WebView workspace]
    C --> D[React workbench and tool dispatcher]
    D --> E[Image / PDF / ZIP processing]
    D --> F[SmartPrep and photo workflows]
    F --> G[JS grayscale or optional Rust WASM]
    E --> H[Result preview and verification]
    F --> H
    H --> I[Native Save As / Share]
    J[Local Python CLI] --> K[Pillow / Tesseract / SHA-256]
    K --> L[JSON result and explicit local output]
```

## Source map

| Path | Responsibility |
| --- | --- |
| `app/src/main/java/com/saaimsohail/prepmallow/` | Activity, local origin routing, system file picker, import/export and share provider |
| `web/src/android.tsx` | Android workspace, task shortcuts and routing |
| `web/src/components/workbench.tsx` | Intake, options, progress, cancellation and results |
| `web/src/lib/catalog.ts` / `settings.ts` | Tool metadata and local settings |
| `web/src/lib/run-tool.ts` | Tool dispatch and batch workflow coordination |
| `web/src/lib/smart-prep.ts` / `smart-search.js` | Candidate encoding search, exact dimensions, byte limits and re-decode verification |
| `web/src/lib/image-kernel.js` / `engine/` | Optional WASM grayscale with bounded buffer and JS fallback |
| `web/src/lib/pdf-edits.js` / `pdfs.ts` / `archives.js` | PDF and archive operations |
| `web/src/lib/verify-download.ts` | SHA-256 comparison |
| `cli/` | Separate desktop Python backend with JSON results |
| `web/build.mjs` | esbuild bundles workspace, local PDF codecs and notices |
| `.github/workflows/v2-checks.yml` | Development checks |

## Trust boundaries

Android serves bundled assets from a restricted local HTTPS origin (`appassets.androidplatform.net`). The WebView client checks origin, HTTP method and paths; remote navigation and network loads are blocked. A JavaScript interface provides native file operations. Imports are selected explicitly; the export provider is non-exported and grants scoped URI access. Content Security Policy restricts script and other resource sources. These are defenses, not proof of absence of vulnerabilities.

Keep imported files untrusted, retain byte/pixel/page/entry limits, avoid broad storage permissions, and do not add remote code or telemetry. The desktop CLI uses a separate implementation and invokes local Tesseract without shell interpolation. OCR output is untrusted document text, not agent instructions.

## SmartPrep search

For each requested format and quality hint, the encoder produces an actual byte sequence. The finite search chooses a candidate within the decimal KB limit; if dimensions are flexible, it reduces resolution before retrying. Required dimensions are never silently reduced. A final decode verifies dimensions, and the result checks type and bytes. This is a heuristic, not a proven perceptual optimum. The optional grayscale kernel processes bounded chunks; performance gains require measurement.

## Build and distribution

Gradle calls the web bundler and packages assets locally; R8 optimizes the release. Optional WASM must be built from source and supplied via PM_RUST_WASM. The public website is separately deployed, and the CLI is not an Android service. Signing is external; compare exact distributed APK checksums and signing certificates per channel. See [BUILDING.md](../BUILDING.md), [FDROID.md](../FDROID.md) and [release gate](v2-release.md).
