<div align="center">
  <img src="fastlane/metadata/android/en-US/images/icon.png" width="112" height="112" alt="PrepMallow official app icon" />
  <h1>PrepMallow</h1>
  <p><strong>Your files. Your device. Your privacy.</strong></p>
  <p>Prepare photos, PDFs and ZIPs for real-world upload requirements — without uploading your files to a processing server.</p>
  <p><a href="https://saaimsohail.com/prepmallow/">Web tools</a> · <a href="https://github.com/DeathOFive/PrepMallow/releases">Android downloads</a> · <a href="BUILDING.md">Build from source</a> · <a href="CONTRIBUTING.md">Contribute</a></p>
  <p><a href="https://github.com/DeathOFive/PrepMallow/actions/workflows/v2-checks.yml"><img alt="Development checks" src="https://github.com/DeathOFive/PrepMallow/actions/workflows/v2-checks.yml/badge.svg?branch=main"></a> <a href="LICENSE"><img alt="GPL-3.0-only" src="https://img.shields.io/badge/License-GPL--3.0--only-blue"></a> <a href="https://github.com/DeathOFive/PrepMallow/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/DeathOFive/PrepMallow"></a></p>
</div>

**Original creator and upstream maintainer:** [Saaim Sohail (@DeathOFive)](https://github.com/DeathOFive). Copyright (C) 2026 Saaim Sohail and respective contributors. This is the canonical PrepMallow repository. Independent forks are welcome under GPL-3.0-only; see [NOTICE](NOTICE) and the [project branding policy](TRADEMARK.md) to distinguish unofficial builds from official releases.

## [PrepMallow PIE 3.1.4 • Android](https://github.com/DeathOFive/PrepMallow/releases/tag/v3.1.4)

Ask “Lossy or lossless?” for an immediate explanation and recommended formats. Then try “Make this JPEG 640 × 480 under 100 KB” and “Actually 65 KB”. PIE keeps your dimensions and format, adjusts the size limit and lets you review the settings before processing a copy.

This ARM64 preview has 60 tools. The local model needs a one-time download of about 145 MB. Read the [installation and update notes](PIE-OFFLINE.md) before installing. Android 10+ and WebView 110+ are required.

## Built for the moment a website says “your file is too large”

Need a JPEG under 200 KB at exactly 600 × 600 pixels? Need to combine document photos into a PDF or remove location metadata before sharing? PrepMallow brings the file preparation steps together in a local workspace.

| Where | Get started |
| --- | --- |
| Browser | [Open the web tools](https://saaimsohail.com/prepmallow/) |
| Android | [PIE 3.1.4 for ARM64](https://github.com/DeathOFive/PrepMallow/releases/tag/v3.1.4) |
| Android stable | [Download PrepMallow v2.0.0](https://github.com/DeathOFive/PrepMallow/releases/tag/v2.0.0) or [build the current source](BUILDING.md) |
| Developers and AI agents | [Try the local JSON CLI](cli/README.md) (development preview) |

## Android interface

<p align="center">
  <img src="fastlane/metadata/android/en-US/images/phoneScreenshots/1.png" alt="PrepMallow Android home screen" width="245" />
  <img src="fastlane/metadata/android/en-US/images/phoneScreenshots/2.png" alt="PrepMallow Android tool screen" width="245" />
</p>

*Screenshots from an earlier Android release.*

## What you can do

| Task | Tools |
| --- | --- |
| Photos | Target-size compression, resize, format conversion (including HEIC input), crop, rotate, flip, collage, metadata removal |
| PDFs | Photos to PDF, merge, reorder, rotate, extract pages, split, render to images, compress scans, page numbers, extract selectable text |
| File utilities | Watermark, batch rename, create and extract ZIPs, inspect file details and upload limits |
| Documents | Convert Word and text files, extract text with OCR, compare documents, summarize and export copies |
| Workflows | SmartPrep, reusable photo workflows, local SHA-256 comparison |

The Android preview downloads and verifies the required PIE model on first use. Local chat and file processing then work offline. See [Pie setup](PIE-OFFLINE.md). It has no accounts, advertising or analytics SDKs. The web tools process selected files in your browser; the separately hosted website may not have every Android feature.

## PrepMallow 3.1.4

This release includes PIE recommendations and English commands, local image OCR,
sensitive-text checks, named workflow presets, and a desktop MCP adapter. See the
[V3 implementation and test notes](docs/v3-review.md). The release APK is signed with the PrepMallow 2027 release certificate. The release build uses the stable application ID `com.saaimsohail.prepmallow.mobile`.

## PrepMallow 2.0

The [official Android v2.0.0 release](https://github.com/DeathOFive/PrepMallow/releases/tag/v2.0.0) includes the signed APK, its SHA-256 checksum and the new signing certificate fingerprint. If you already use v1.0.1, follow the [fresh-install instructions](#installing-200-after-v101).

- **SmartPrep:** choose a file size limit, optional exact dimensions and JPEG/WebP format; compare encodings and verify the result.
- **Photo workflows:** combine grayscale, watermark, SmartPrep, numbered filenames and ZIP export; remember settings on the device.
- **Verify a download:** compare a local file with a trusted SHA-256 digest; a match alone does not prove publisher identity.
- **Agent-friendly CLI:** local JSON commands for inspection, verification, photo preparation and desktop image OCR.
- **Optional Rust/WASM:** grayscale kernel with a JavaScript fallback; benchmark results are not yet available.
- **Refreshed workspace:** task shortcuts and motion respecting reduced-motion preferences.

[Public roadmap](ROADMAP.md) · [2.0 release checklist](docs/v2-release.md) · [Architecture](docs/architecture.md)

## Install on Android

Requires Android 10+ and Android System WebView 110+. Download the signed APK from the [v2.0.0 release page](https://github.com/DeathOFive/PrepMallow/releases/tag/v2.0.0). Open the APK on the device, grant install permission to the app opening it if prompted, and complete installation. Pick a tool, select files, then Save or Share the result. The stable application ID is `com.saaimsohail.prepmallow.mobile`.

### Installing 2.0.0 after v1.0.1

The signing key for the v1.0.1 GitHub APK was lost when its build workspace was cleaned up. PrepMallow 2.0.0 uses a new signing key and keeps the same app ID. Android requires a fresh install, including for users who installed the v1.0.1 APK from the historical v1.1.0 release.

Save anything you want to keep outside the app before uninstalling v1.0.1. Uninstalling removes app settings and files stored inside the app. Files already saved to shared storage, such as Downloads, stay on your device. Then install the signed v2.0.0 APK. [Get it on GitHub](https://github.com/DeathOFive/PrepMallow/releases/tag/v2.0.0).

### PrepMallow 3.1.4 signing-key reset

The previous release keystore password could not be recovered. PrepMallow 3.1.4 is therefore signed with a newly generated PKCS12 release keystore. Its signing certificate SHA-256 fingerprint is:

`46:95:A4:1F:FB:D1:39:39:00:CD:F5:33:DF:7E:46:77:AE:95:B2:78:F8:C5:FB:97:D9:AC:D9:5F:64:E2:F8:4C`

Android only permits an in-place update when the signing certificate matches the installed app. Because this certificate is new, users of earlier PrepMallow APKs signed with a different key must back up any app-private data, uninstall the earlier app, and then install 3.1.4. Files saved in shared storage remain available. The new keystore and its password must be backed up securely; neither belongs in this repository.

F-Droid packaging is requested, not approved: [tracking request #4865](https://gitlab.com/fdroid/rfp/-/work_items/4865) · [packaging notes](FDROID.md).

## Use it from a terminal

From a checkout of the development source, Python 3.11+:

```sh
python cli/prepmallow.py inspect document.pdf
python cli/prepmallow.py prepare photo.png --output ready.jpg --max-kb 200 --width 600 --height 600
python cli/prepmallow.py ocr scan.png --lang eng
```

Photo preparation requires Pillow; OCR requires locally installed Tesseract and language data. OCR is desktop image-only for now. See [CLI setup and JSON contract](cli/README.md). There is no MCP server yet.

## Privacy, limits and trust

Originals are left untouched. File selection uses Android's system document picker; exports are explicit Save/Share actions. See the [web privacy page](https://saaimsohail.com/prepmallow/privacy/) and [security policy](SECURITY.md). Encrypted PDFs, password-protected ZIPs and ZIP64 are unsupported. Compression depends on the input; Android OCR is not yet integrated. Verify the signing certificate for an APK separately from its checksum.

## Build and contribute

```sh
git clone https://github.com/DeathOFive/PrepMallow.git
cd PrepMallow/web
npm ci
npm test
npm run build
```

For Android SDK setup and Gradle instructions, see [BUILDING.md](BUILDING.md). The historical v1.0.1 tag predates complete source publication; build from the current source commit, not that tag.

New contributors are welcome: [good first issues](https://github.com/DeathOFive/PrepMallow/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22), [open issues](https://github.com/DeathOFive/PrepMallow/issues), [contribution guide](CONTRIBUTING.md), [community conduct](CODE_OF_CONDUCT.md). If PrepMallow helps you, a star or a concrete bug report is appreciated.

## License

Copyright (C) 2026 Saaim Sohail. PrepMallow's own source is [GPL-3.0-only](LICENSE). Third-party components retain their respective licenses; see [THIRD_PARTY.md](THIRD_PARTY.md) and [LICENSES](LICENSES/). The optional Rust and CLI code also identify GPL-3.0-only.
