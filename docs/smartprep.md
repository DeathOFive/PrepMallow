# SmartPrep — first PrepMallow 2.0 milestone

The Android offline workspace now has a SmartPrep tool for batch photo upload
requirements. Choose a maximum size (decimal KB), optional exact width and
height, and JPG, WebP or automatic format. The existing picker, Save and Share
flows remain unchanged. Originals are not overwritten.

The engine compares actual encoded byte sizes on a finite quality ladder.
Automatic mode chooses the smaller candidate at the first successful quality
level. If the dimensions are not specified, it may lower resolution before
retrying. Exact dimensions never shrink silently. Encoder quality settings
are not a perceptual quality metric; the result is a heuristic, not a global
optimum. Re-encoding creates a fresh copy without copying original EXIF/GPS
tags. It verifies MIME, bytes and re-decoded dimensions before returning a
passing result. It does not check application-specific photo composition rules.

Run `cd web && npm test` to exercise the search using synthetic encoders, then
`npm ci && npm run build` and the Android release build in BUILDING.md. Device
test real JPG, PNG, HEIC and WebP inputs, exact padded/cropped sizes,
impossible limits, batch processing, cancellation, unsupported encoders,
Save/Share and metadata inspection. Test on Android WebView 110 and a current
WebView. Synthetic tests do not validate real encoding or device compatibility.

No new dependencies, network permission, analytics or server processing.
This development milestone does not change the stable APK version or deploy
the WordPress website. Update release metadata and tool counts at release time.
