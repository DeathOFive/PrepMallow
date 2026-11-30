# PrepMallow 2.0 development release checklist

## Implemented in the release candidate
- SmartPrep and reusable photo workflow (optional grayscale, watermark, names,
  and ZIP packaging after all images pass).
- Download SHA-256 comparison tool; no embedded official digest or signer
  fingerprint until a real official signed artifact exists.
- New home design and task shortcuts, reduced-motion support.
- Desktop JSON CLI: inspect, verify, prepare and offline Tesseract OCR.
- Optional Rust/WASM grayscale kernel, built from source with JS fallback.
- CI definition for JS tests, CLI tests, Rust tests and Android release builds.

## Build both variants

Default JS implementation:
```sh
cd web && npm ci && npm test && npm run build
cd ..
./gradlew --no-daemon assembleRelease lintRelease
```

Optional WASM implementation (absolute path required):
```sh
rustup target add wasm32-unknown-unknown
cargo test --manifest-path engine/Cargo.toml
cargo build --manifest-path engine/Cargo.toml --target wasm32-unknown-unknown --release
PM_RUST_WASM="$PWD/engine/target/wasm32-unknown-unknown/release/prepmallow_kernel.wasm" ./gradlew --no-daemon assembleRelease lintRelease
```

Compare output pixels in JS and WASM, verify performance and cancellation
before calling the Rust path faster. Default distribution requires no Rust
toolchain; F-Droid packaging must review any enabled optional build.

## Release gate (not yet completed)
- Confirm CI results and build source provenance; fix any failures.
- Test actual Android devices with WebView 110 and recent WebView, including
  every existing tool, file picking, sharing, cancellation, rotations and Back.
- Test all new workflows, impossible requirements, ZIP partial failures and
  exact pixels, verify matching/mismatching hashes, inspect EXIF/GPS.
- Audit dependency licenses and codec provenance for F-Droid. No network
  permission or new tracking dependencies.
- Android OCR needs a separately reviewed, source-buildable local engine and
  language data; do not advertise it as shipped.
- Check touch targets, narrow screens and reduced motion; benchmark the WASM
  path rather than claiming unmeasured performance.
- Candidate version is 2.0.0 / code 3; listing metadata is updated. Verify the prior APK version code and run release checks before approval.
- Sign with the new local distribution key. Verify the APK with
  `apksigner verify --verbose --print-certs` and record its SHA-256.
  Test the fresh install and confirm that Android rejects the in-place install
  over v1.0.1. Publish the hash, new signer fingerprint and reinstall instructions
  through the official website or release page.
- Publish the new release from a tag containing matching source. The WordPress
  theme is separate and is not deployed by this branch.

Stable release and public licensing are unchanged.

See [release signing](release-signing.md) and [device test matrix](device-test-matrix.md).
