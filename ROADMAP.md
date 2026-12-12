# PrepMallow public roadmap

This is a living plan, not a release-date promise. Join the [issue tracker](https://github.com/DeathOFive/PrepMallow/issues) to help shape it.

## 2.0 — source implemented, release preparation

- [x] SmartPrep photo size, dimension and format verification.
- [x] Reusable photo workflows and optional ZIP packaging.
- [x] Local download checksum comparison.
- [x] Desktop JSON CLI, including Tesseract image OCR.
- [x] Optional Rust/WASM grayscale kernel and JavaScript fallback.
- [x] Initial home-screen refresh and task shortcuts.
- [ ] Verify full CI, release APK on representative Android devices, imports/exports, cancellation, memory limits and regression tests.
- [ ] Review F-Droid dependency/source provenance and confirm release metadata.
- [x] Align the candidate version name/code and listing metadata for 2.0.0.
- [ ] Confirm previous APK version and signer, sign official APK, publish verified hashes and signing fingerprints, and tag matching source.
- [ ] Update website and listing screenshots after device verification.

## After the release gate

Priorities are open to contributor input:

- Android-native offline OCR and source-buildable language data.
- Accessibility and localization foundation (start with a small translation sample).
- Real image fixtures, JS/WASM output parity and performance benchmarks.
- More configurable workflow presets and a documented agent-facing MCP adapter.
- F-Droid packaging review; do not claim approval until accepted.

Read [architecture](docs/architecture.md), [contribution guide](CONTRIBUTING.md) and [release checklist](docs/v2-release.md). All proposals must preserve offline processing and respect resource limits.

## 3.0 private development build

PIE commands and file recommendations, offline English OCR, privacy pattern
checks, named workflow recipes, the local MCP adapter, PIE label translations
and a repeatable grayscale parity benchmark are available for review. See the
[V3 build notes, limits and device checks](docs/v3-review.md).
