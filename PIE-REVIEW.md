# PrepMallow Pie 3.0.1 preview

This private Android preview installs as com.saaimsohail.prepmallow.mobile.piechat. It uses its own review signature and storage. Existing PrepMallow settings do not migrate.

## Try it

Ask “My application needs a WebP under 200 KB at 600x600”, then “What about 150 KB instead?” Open SmartPrep to review. Also try “How do I copy text from a scanned PDF?” and “Will privacy review redact my file?”

Local mode uses English term weighting, typo correction, tool-specific rules, FAQs and the latest plan. It does not run a generative model. Tool buttons and settings are always determined locally. Verify the suggested action before running it. Unusual wording, negation and multi-step requests can produce incorrect guesses.

Enable Qwen opens a native key dialog. Enter your own OpenRouter key only in that dialog. It stays in memory until you leave the chat, change language, disable Qwen or close the app. Clear chat resets context but leaves online mode active. Switching modes resets chat. An in-flight request may still complete after clearing.

The preview sends questions and up to two previous successful online exchanges with app documentation and proposed settings to OpenRouter and its model provider. It never attaches chosen files or OCR output. Anything typed in the question is sent. Provider processing, retention, credit and rate limits apply. The client limits input to 360 characters and requests 350 output tokens. It displays six recent turns. A failed request falls back to local help. No automatic retries or background polling. No fine-tuning was performed.

## Build and validation

Use Node 24 for the tests. Run npm ci and npm test inside web, then ./gradlew assembleDebug at project root with the Android prerequisites in BUILDING.md. Debug includes the Internet permission. Release omits it and hides Qwen. The private APK was compiled with Android SDK 36 aapt2, javac and D8, using the previous 3.0.0 review APK's compiled workspace assets with the new chat modules and UI integrated directly because npm dependencies were unavailable. A clean Gradle build from this source has not been verified.

13 Node tests passed. Chromium at 360 px verified chat, follow-up values, navigation and simulated provider success and failure. Signature and package verified. Live provider calls, real Android installation, battery and phone performance remain unverified. Before distribution, test them on actual devices and review privacy disclosures. Do not embed a shared API key in the app.
