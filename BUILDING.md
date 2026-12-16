# Build PrepMallow for Android

The repository contains the complete Android application and its bundled offline
web-tool source. No WordPress installation or running website is needed.

## Toolchain

- OpenJDK 17 or 21
- Android SDK Platform 36 and Build Tools 36.0.0
- Node.js 22.13 or newer, with npm
- Gradle 8.13 (the checked-in wrapper downloads a distribution with a pinned SHA-256)

Set `ANDROID_HOME` to your Android SDK directory, or create an untracked
`local.properties` containing `sdk.dir=/absolute/path/to/android-sdk`.

## Build from a clean checkout

```sh
cd web
npm ci --no-audit --no-fund
cd ..
./gradlew --no-daemon assembleRelease lintRelease
```

The unsigned release APK is written to
`app/build/outputs/apk/release/app-release-unsigned.apk`.

Gradle invokes `web/build.mjs` before compiling the Android app. That script
bundles the TypeScript, React components, CSS, fonts, JavaScript dependencies,
PDF resources, and third-party notices into the APK. It does not download code
at runtime. No API keys or signing passwords are required for this build.

For a separately installable development build, use `./gradlew assembleDebug`.
Its application ID has the additional `.piechat` suffix.

## Verify the offline workspace separately

```sh
cd web
npm ci --no-audit --no-fund
npm run build
```

Generated files appear in `web/dist/`. The Android bridge is available in the
Android app; native picker, save, share, and clipboard integration require the
app. Ordinary file-processing code is in `web/src/lib/`.

## Signing and versioning

The stable application ID is `com.saaimsohail.prepmallow.mobile`.
Version 3.1.4 uses version code 16. The debug build defaults to the .piechat package suffix and adds -preview to the version.
The older `v1.0.1` tag predates source publication and contains documentation
only; use the current source commit rather than that old tag to build.

Release signing is deliberately external to the build. Private keystores,
passwords, local SDK configuration, dependency directories, and generated APKs
are excluded from Git. Distributors can sign their own build.

An APK signed with a different key cannot replace an installed GitHub APK
directly. Back up any results you need before changing distribution channels.

## Dependency sources

`web/package-lock.json` pins package versions, download URLs, and integrity
digests. `THIRD_PARTY.md` identifies the dependency licenses and source
repositories, including the HEIC decoder and PDF codec sources. Source-level
F-Droid verification of those codec builds is tracked in `FDROID.md`.

## Release optimization and authenticity

Release builds use standard Android R8 code shrinking and renaming, resource
shrinking, and the existing minified JavaScript bundle without source maps.
The JavaScript bridge methods retain their names and annotations. This is
ordinary build optimization, not a confidentiality boundary: the corresponding
GPL source remains public, and APK contents can still be inspected.

Before distributing a release, run `assembleRelease lintRelease`, then test a
signed release APK (not just the debug build) on Android 10 and a recent Android
version: file and folder picking, incoming Share, compression, PDF processing,
Save As, outgoing Share, clipboard, cancellation and Back navigation. Inspect
the merged manifest. INTERNET is required for the initial model download.
Keep R8 mapping files privately for crash diagnosis; do not publish them as APK
assets. Preserve all license notices and corresponding source.

After signing with the appropriate distribution key, verify the APK with
Android SDK Build Tools:

```sh
apksigner verify --verbose --print-certs PrepMallow.apk
sha256sum PrepMallow.apk
```

Publish the SHA-256 of the exact distributed APK and the SHA-256 signing
certificate fingerprint through the official release page. Compare the
certificate against a previously trusted official APK, not a fingerprint
provided by an untrusted download site. F-Droid may sign with a different key;
identify fingerprints and hashes by distribution channel. A checksum alone
does not prove publisher identity. Keep signing keys and passwords outside Git.

These changes do not claim F-Droid approval or reproducible build verification.

For the release candidate, see [signing and verification](docs/release-signing.md). CI artifacts are unsigned release builds and a separately installable debug-signed preview; neither is an official release.

## Preview assets

The [PIE 3.1.4 release](https://github.com/DeathOFive/PrepMallow/releases/tag/v3.1.4-preview) includes a separate source ZIP with the original generated workspace. Normal checkouts rebuild it from web source. Use the optional `-PuseReviewAssets` flag only with the snapshot extracted under `review/assets/workspace`. See [setup and validation](PIE-OFFLINE.md).

## Signing future PIE preview updates

PIE 3.1.4 starts the public preview channel with application ID `com.saaimsohail.prepmallow.mobile.pie314`. Keep this suffix fixed across releases. The stable package and local debug package are separate channels. Keep the original preview keystore and its password backed up outside the repository. A new keystore with the same alias still has a different certificate.

1. Increase `versionCode` and set the version name in `app/build.gradle`. Update the corresponding CI version checks.
2. Build with `./gradlew :app:assemblePreview`. Use the unsigned preview output in the following command. The verifier needs Android SDK build tools 36.0.0, Python 3 and Java.
3. Sign locally with the existing preview key and the last publicly distributed preview APK.

```sh
python3 scripts/sign-preview.py app/build/outputs/apk/preview/app-preview-unsigned.apk \
  --previous /private/previous.apk --keystore /private/preview.p12 --out /private/next.apk
```

The signing tool prompts for the password or reads a protected file named by `PIE_PASSWORD_FILE`. It checks the original signature, fixed preview certificate, application ID and increasing version code. A failed check leaves no candidate at the chosen output path.

To verify an already signed update, use `python3 scripts/sign-preview.py /private/next.apk --previous /private/previous.apk`. Test installation over the previous build on an ARM64 phone before distribution. Confirm that saved preferences and the verified model remain available. The 3.1.4 channel begins at code 16. Earlier 3.1.3 review builds have a different identity and cannot use this signing channel for in-place installation.
