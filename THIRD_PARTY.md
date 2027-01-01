# Third-party software and assets

Copyright (C) 2026 Saaim Sohail. PrepMallow's own Android and bundled web-tool
source is licensed under GPL-3.0-only. Original PrepMallow app icons and
listing screenshots are distributed under the same license. This does not
replace the licenses of the third-party works below.

| Component | Version | License | Upstream source |
| --- | --- | --- | --- |
| React and React DOM | 19.2.6 | MIT | https://github.com/facebook/react |
| Scheduler | 0.27.0 | MIT | https://github.com/facebook/react |
| Lucide React | 1.71.0 | ISC | https://github.com/lucide-icons/lucide |
| pdf-lib | 1.17.1 | MIT | https://github.com/Hopding/pdf-lib |
| @pdf-lib/standard-fonts | 1.0.0 | MIT | https://github.com/Hopding/standard-fonts |
| @pdf-lib/upng | 1.0.1 | MIT | https://github.com/Hopding/upng |
| pako | 1.0.11 | MIT and Zlib | https://github.com/nodeca/pako |
| tslib | 1.14.1 | 0BSD | https://github.com/microsoft/tslib |
| PDF.js (pdfjs-dist) | 6.5.438 | Apache-2.0, with codec notices | https://github.com/mozilla/pdf.js |
| heic-to | 1.6.7 | LGPL-3.0 | https://github.com/hoppergee/heic-to |
| libheif, used by heic-to | 1.23.7 | LGPL-3.0 | https://github.com/strukturag/libheif |
| libde265, used by the HEIC decoder | See heic-to build instructions | LGPL-3.0 | https://github.com/strukturag/libde265 |
| fflate | 0.8.3 | MIT | https://github.com/101arrowz/fflate |
| esbuild (build tool) | 0.27.5 | MIT | https://github.com/evanw/esbuild |
| DM Sans | Fontsource 5.3.0 | OFL-1.1 | https://github.com/googlefonts/dm-fonts |
| Manrope | Fontsource 5.3.0 | OFL-1.1 | https://github.com/sharanda/manrope |
| Fraunces | Fontsource 5.3.0 | OFL-1.1 | https://github.com/undercasetype/Fraunces |
| AndroidX Activity, Core & WebKit | 1.10.1 / 1.16.0 / 1.13.0 | Apache-2.0 | https://android.googlesource.com/platform/frameworks/support |
| Google ML Kit Document Scanner (Android) | 16.0.0 | Google APIs Terms (on-device via Play Services; automatic FOSS fallback on Web/AOSP) | https://developers.google.com/ml-kit/vision/doc-scanner |
| Google ML Kit Text Recognition (Android) | 16.0.1 | Google APIs Terms (on-device; automatic local Tesseract fallback) | https://developers.google.com/ml-kit/vision/text-recognition/v2 |
| Gradle wrapper | 8.13 | Apache-2.0 | https://github.com/gradle/gradle/tree/v8.13.0 |

The bundled font license texts are in `LICENSES/`. Gradle's wrapper license is
also supplied there. `COPYING` and `COPYING.LESSER` contain the GPLv3 and LGPLv3
license texts for the HEIC dependency.

The application build copies dependency license texts into the APK's
`assets/workspace/licenses/` directory. PDF.js resource directories are copied
with their codec, CMap, color-profile, and standard-font notices intact.

PDF.js codec source and build instructions are maintained under
https://github.com/mozilla/pdf.js/tree/master/external, including `openjpeg`,
`qcms`, `jbig2`, and `quickjs`. Their exact bundled license notices are part of
the pinned `pdfjs-dist` package. The HEIC decoder's build instructions are in
https://github.com/hoppergee/heic-to#development-guide.

The source is provided to permit modification and rebuilding, including
replacement of LGPL components. F-Droid-specific verification of packaged
codecs is described in `FDROID.md`.

## Version 3 offline OCR

The Android workspace bundles the LSTM-only WebAssembly build of
`tesseract.js-core@6.1.2` (Apache-2.0). Its source tag is
`3d12e9b2d4e0e9e64bd0793e2c55b2d8f6404884`. Upstream documents the
recursive submodules and the `build-with-docker.sh` build. Build-time
npm integrity values are in the lockfile. The runtime loads only local
worker, model and engine assets. [Engine source](https://github.com/naptha/tesseract.js-core/tree/v6.1.2)

The English LSTM model is the `4.0.0_best_int` asset from
`@tesseract.js-data/eng@1.0.0`. The package manifest declares MIT for the
package. The build decompresses the weights at packaging time. The decoded
model SHA-256 is `5dc5d8d640a212c9d6184921ba103b186f50e0fed9ee716c53e6b312b400d747`.
The packaged WASM SHA-256 is `220e2e87551edccb85519796a170469f8ab2a8055216789e3b8b1ada18b7bc2b`.
Review the training-data license chain and rebuild equivalence before any
F-Droid submission. [Model distribution](https://github.com/naptha/tessdata)

The OCR assets total about 8.2 MB before APK compression. A worker handles
one image at a time and processes a raster of at most four megapixels.
Decoded input images, the raster and the WASM heap also consume memory.
Peak Android memory remains to be measured.
