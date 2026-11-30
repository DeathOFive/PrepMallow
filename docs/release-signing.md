# PrepMallow 2.0.0 release procedure

## 1. Candidate artifacts

Open the [development checks](https://github.com/DeathOFive/PrepMallow/actions/workflows/v2-checks.yml). Use the successful run for the intended source commit. Download the artifact named `PrepMallow-2.0.0-android-candidates`.

- `candidate/PrepMallow-2.0.0-preview-debug.apk`: debug-signed, separate application ID; for testing only.
- `candidate/PrepMallow-2.0.0-unsigned.apk`: default release variant; sign locally.
- `candidate-wasm/PrepMallow-2.0.0-wasm-unsigned.apk`: optional WASM build; not default distribution.
- SHA256SUMS and BUILD-INFO.txt describe candidate bytes and source checkout. These are not official signed release hashes.

CI checks version, package ID, SDK bounds and no INTERNET permission. Complete [device tests](device-test-matrix.md).

## 2. Sign locally using the existing distribution key

Use Android Studio **Build → Generate Signed Bundle / APK → APK → release**, selecting the existing official release keystore. Alternatively use Android SDK 36.0.0 build tools in a local terminal. Never upload the keystore or passwords to GitHub or chat. Do not generate a different key if the goal is an in-place upgrade.

Before signing, obtain a previously trusted official APK and verify its version code and certificate. The v1.1.0 and v1.0.1 release assets have the same SHA-256 according to GitHub metadata. Keep historical releases intact.

```sh
aapt dump badging PrepMallow-v1.0.1.apk
apksigner verify --verbose --print-certs PrepMallow-v1.0.1.apk
```

Confirm old version code is below 3. With build tools on PATH:

```sh
zipalign -f 4 PrepMallow-2.0.0-unsigned.apk aligned.apk
apksigner sign --ks /private/path/to/existing-release.jks --out PrepMallow-v2.0.0.apk aligned.apk
apksigner verify --verbose --print-certs PrepMallow-v2.0.0.apk
bash scripts/check-apk.sh PrepMallow-v2.0.0.apk
sha256sum PrepMallow-v2.0.0.apk > PrepMallow-v2.0.0.apk.sha256
```

Enter passwords locally at the signer prompt. Confirm signer matches the trusted prior APK, test upgrade and fresh install using the signed release APK. Do not proceed if signer or version is wrong. On Windows, use Android Studio or SDK .bat/.exe tools and PowerShell Get-FileHash -Algorithm SHA256.

## 3. Publish after approval

Merge candidate PR after checks pass; build and verify the exact intended main commit and test its signed APK. Create a new tag v2.0.0 at that matching source commit, then draft a GitHub release with the signed APK, its SHA-256 sidecar and release notes. Record verified signer SHA-256 in release notes; review artifacts before publishing. Update website download link only after publishing. Never attach unsigned/debug artifact to official release.
