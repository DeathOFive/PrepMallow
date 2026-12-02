# Contributing to PrepMallow

Thanks for helping make private, local file preparation better. Contributions from first-time open-source developers, testers, translators and accessibility reviewers are welcome.

## Start here

Search [open issues](https://github.com/DeathOFive/PrepMallow/issues) before opening one. Pick a small issue and comment with your approach; for larger changes, propose a design first. No assignment is required to begin a small fix. Please do not reserve issues you are not actively working on.

Fork the repository, branch from current main, make a focused change, and open a pull request against main. Link the issue, explain user impact, include screenshots for UI changes, and state which tests actually ran. Keep unrelated formatting or generated artifacts out of the diff.

## Maintainer review and attribution

All proposed changes should go through a pull request for upstream maintainer review. Opening an issue, forking the repository, or contributing code does not confer repository write access, ownership, or authority to publish official releases. Contributors retain their respective copyrights and license their contributions under the applicable project license; no copyright assignment is implied. Preserve existing copyright and license notices. See [NOTICE](NOTICE) and [project branding guidance](TRADEMARK.md).

## Local checks

Use Node.js 22.13+, Python 3.11+ and (for Android) JDK 17/21, Android SDK 36 and the checked-in Gradle wrapper. See [BUILDING.md](BUILDING.md).

```sh
cd web
npm ci
npm test
npm run build
cd ..
python -m unittest discover -s cli -p "test_*.py"
./gradlew --no-daemon assembleRelease lintRelease
```

Install Pillow in a virtual environment to exercise the CLI preparation tests; install Tesseract and language data for OCR. Optional Rust commands: `cargo test --manifest-path engine/Cargo.toml` and the WASM build in [the release checklist](docs/v2-release.md). Report skipped tests honestly.

## Project constraints

- Keep Android processing offline, without Internet permission, telemetry, ads or account requirements. Propose any dependency in advance and document source, license and packaging impact.
- Preserve originals; validate sizes and types; respect cancellation and memory limits; use generated or openly licensed test files with no personal information.
- Keep WebView bridge method names, CSP, origin restrictions and resource limits intact; do not hide build failures.
- Respect accessibility: keyboard navigation, accessible names, contrast and reduced motion. Test small screens.
- Preserve GPL-3.0-only and third-party notices. Submit only code and assets you have permission to contribute under the project license. Do not submit signing keys, secrets, private documents or proprietary code.

See [architecture](docs/architecture.md), [roadmap](ROADMAP.md), [security policy](SECURITY.md) and [code of conduct](CODE_OF_CONDUCT.md).
