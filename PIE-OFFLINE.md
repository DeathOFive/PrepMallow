# Pie 3.0.2 • ARM64 Android preview

Install over the 3.0.1 Pie preview. On Home choose Download offline AI, confirm, then wait for verification. Keep PrepMallow open. Allow 180 MB free space and use Wi-Fi. No API key is required. Download is a single HTTPS request chain to Hugging Face and its storage redirects. Interrupted downloads restart from zero. Quick answers work before download. Qwen is a separate opt-in mode.

## What runs on the phone

The pack uses SmolLM2 135M Instruct Q8_0 by Hugging Face, quantized by bartowski (Apache 2.0). The weights are downloaded separately and checked before installation. Model page https://huggingface.co/bartowski/SmolLM2-135M-Instruct-GGUF/blob/main/SmolLM2-135M-Instruct-Q8_0.gguf

The app maps the file read-only and uses one inference worker with ARM64 NEON matrix operations. This is a small general English model. Pie retrieves matching app instructions from its 24-tool catalog and includes them in the prompt. It is not fine-tuned. The previous exchange is included when space allows. The app limits total context to 320 tokens, generation to 72 tokens and inference to about two minutes. Answers can be wrong or incomplete. Check app guide shows the retrieval response. Only local rules create tool links or fill settings. Files are not supplied to the model. Stop response returns to the quick answer. Use quick answers bypasses generation. Remove pack deletes the downloaded file. The debug manifest enables installation and optional online Qwen. The release variant remains offline with quick answers only.

## Verification and limits

The preview was signed with the 3.0.1 review certificate. The Android shell was compiled from source with SDK 36, javac and D8. As in 3.0.1 the APK reuses compiled workspace assets from 3.0.0 with the new chat modules integrated. Normal Gradle builds use the source components. Clean Gradle build not tested. The earlier PIE-REVIEW.md describes the prior preview.

Passed 13 Node tests, simulated phone UI at 320 and 360 CSS pixels, host Java synthetic GGUF test (30 layers, controlled projection and EOS, cancellation, invalid digest), package and signature verification. No model weights could be downloaded from the build environment. The real model format, ARM64 JNI execution, quality, network download, battery use and latency still require phone testing. No device performance claims.

## Rebuild and test

Use the bundled ARM64 library or rebuild it from native/pie.S with the Android NDK in the project root.

    "$NDK/toolchains/llvm/prebuilt/linux-x86_64/bin/aarch64-linux-android29-clang" -shared -nostdlib -Wl,-z,max-page-size=16384 -Wl,-soname,libpie.so native/pie.S -o app/src/main/jniLibs/arm64-v8a/libpie.so
    (cd web && npm ci && npm test)
    ./gradlew assembleDebug

The preview used LLVM 19 via native/assemble-llvm.py and LLD. The portable host test uses JDK 17 or later. It creates a sparse synthetic fixture.

    mkdir -p build/host
    python3 native/tests/fixture.py build/test.gguf
    javac -d build/host app/src/main/java/com/saaimsohail/prepmallow/Pie{Model,Pack}.java native/tests/Check.java
    java -cp build/host com.saaimsohail.prepmallow.Check build/test.gguf

On a test phone confirm the download and restart in airplane mode. Ask how to convert a screenshot to text, then ask about language support. Check the tool opens, stop a response, remove the pack and verify quick answers still work. Record cold and warm latency, memory, heat and accuracy before release.
