# Android release test matrix — results pending

Record commit, APK SHA-256, signing certificate, device, Android and WebView versions, RAM, build variant, tester and date. Use synthetic test files. Test Android 10/WebView 110 where available, a current WebView and a low-memory device. Report skipped checks.

| Test | Acceptance criteria | Result |
| --- | --- | --- |
| Install/upgrade | Fresh install succeeds, in-place install over v1.0.1 is rejected, and app ID and version are correct | Pending |
| Offline launch | Airplane mode, no network required; all tools open | Pending |
| File/folder picker and incoming Share | Correct files selected; cancellation safe | Pending |
| SmartPrep | JPEG/WebP, exact 600×600, 50 KB, HEIC/PNG, impossible constraints rejected | Pending |
| Workflow | Grayscale, watermark, names, ZIP; failed entries not packaged as successful | Pending |
| Verification | Matching/mismatching SHA-256; invalid digest rejected | Pending |
| Existing tools | Regression test all 22 catalog entries; PDF/ZIP errors handled | Pending |
| Exports | Save As, outgoing Share, clipboard, cancellation, temporary files | Pending |
| Navigation/accessibility | Back, rotation, focus, small screens, reduced motion | Pending |
| Resource limits | Large inputs handled without crashes, responsive cancellation | Pending |
| Release hardening | R8 release works; native bridge functional; no INTERNET permission | Pending |
| Authenticity | Release signer is the new distribution certificate, differs from v1.0.1, and SHA-256 matches final bytes | Pending |

Android OCR is not part of this candidate. WASM parity/performance and F-Droid provenance are separate review tasks.
