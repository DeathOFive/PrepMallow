# PrepMallow 2.0.0 release procedure

## 1. Candidate artifacts

Open the [development checks](https://github.com/DeathOFive/PrepMallow/actions/workflows/v2-checks.yml). Use the successful run for the intended source commit. Download the artifact named `PrepMallow-2.0.0-android-candidates`.

- `candidate/PrepMallow-2.0.0-preview-debug.apk`: debug-signed, separate application ID; for testing only.
- `candidate/PrepMallow-2.0.0-unsigned.apk`: default release variant; sign locally.
- `candidate-wasm/PrepMallow-2.0.0-wasm-unsigned.apk`: optional WASM build; not default distribution.
- SHA256SUMS and BUILD-INFO.txt describe candidate bytes and source checkout. These are not official signed release hashes.

CI checks version, package ID, SDK bounds and no INTERNET permission. Complete [device tests](device-test-matrix.md).

## 2. Sign locally with the new distribution key

The signing key used for the v1.0.1 GitHub APK was lost when its build workspace was cleaned up. Version 2.0.0 keeps the same package ID and starts a new signing history. Existing users must uninstall v1.0.1 before installing 2.0.0. Keep historical releases intact.

Generate a new release keystore once. Choose a password at the local prompt and store a secure backup of the keystore. Use the same key for future GitHub APKs.

```sh
keytool -genkeypair -storetype PKCS12 -keystore /private/path/to/prepmallow-release.p12 -alias prepmallow-release -keyalg RSA -keysize 3072 -validity 10950
```

Verify the signing certificate of the historical v1.0.1 APK so the signing change can be documented. The v1.1.0 and v1.0.1 release assets have the same SHA-256 according to GitHub metadata.

```sh
aapt dump badging PrepMallow-v1.0.1.apk
apksigner verify --verbose --print-certs PrepMallow-v1.0.1.apk
```

Sign the candidate locally with Android SDK Build Tools 36.0.0. Enter passwords at the prompts.

```sh
zipalign -P 16 -f 4 PrepMallow-2.0.0-unsigned.apk aligned.apk
apksigner sign --ks /private/path/to/prepmallow-release.p12 --ks-type PKCS12 --ks-key-alias prepmallow-release --out PrepMallow-v2.0.0.apk aligned.apk
apksigner verify --verbose --print-certs PrepMallow-v2.0.0.apk
zipalign -c -P 16 4 PrepMallow-v2.0.0.apk
bash scripts/check-apk.sh PrepMallow-v2.0.0.apk
sha256sum PrepMallow-v2.0.0.apk > PrepMallow-v2.0.0.apk.sha256
```

Confirm that the verified APK signer is the new release certificate and differs from v1.0.1. On a test device, verify that Android rejects an in-place install over v1.0.1 and that a fresh install works. On Windows, use Android SDK .bat/.exe tools and PowerShell `Get-FileHash -Algorithm SHA256`.

## 3. Publish after approval

Merge candidate PR after checks pass; build and verify the exact intended main commit and test its signed APK. Create a new tag v2.0.0 at that matching source commit, then draft a GitHub release with the signed APK, its SHA-256 sidecar and release notes. Record the new verified signer SHA-256 and explain the reinstall in the release notes. Review artifacts before publishing. Update website download link only after publishing. Never attach unsigned/debug artifact to official release.
