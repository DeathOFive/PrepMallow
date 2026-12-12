# PrepMallow Pie 3.0.3

The preview uses the same package name and signing certificate as Pie 3.0.2. The new shared Android stylesheet is web/src/app/glass.css. The home screen keeps offline installation visible and moves online chat, pack removal and clearing the conversation into Options. The app uses live backdrop blur on the floating header, Pie, the folder illustration and open menus. Long lists use translucent fills and shadows. System contrast and reduced transparency preferences have an opaque fallback on supporting WebViews.

Browser QA covered all 24 tool routes at 320, 390, 620 and 820 CSS pixels. No horizontal document overflow appeared. The browser tests used simulated Android bridges, including pack state, stopping, removal, Qwen success and fallback. The Node suite passed 13 tests. The home screenshot represents the initial state before model download.

This private ARM64 APK uses the Android SDK build path described in PIE-OFFLINE.md with the new chat and style layers applied to the existing web bundle. No clean Gradle rebuild or physical Android testing was performed. Device frame rate and real-model inference remain unverified. The source tree contains the Gradle project and editable UI sources. The private signing key is excluded.
