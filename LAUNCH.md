# PrepMallow 3.0.5 preview

The Android system splash uses the existing launcher icon. The app then plays a 2.6-second sequence over the loading workspace. The animated mascot is a vector drawing based on the original PrepMallow mark. Its eyes, body, plus sign, document cards and wordmark animate independently. The icon settles into the actual header position. Tap anywhere to skip. The animation uses no network, sound, video decoder or model.

MainActivity.AndroidBridge.takeIntro is exposed on the AndroidBridge and consumes a fresh launch flag once. Restored activities, incoming shared files, non-home routes, reduced motion and disabled Android animators skip the sequence. A 3.4-second cleanup timer removes the overlay if playback stalls during startup. Navigating or switching away also clears it.

The home screen groups SmartPrep, Photo workflows, Photos to PDF and Verify a download in one row. Pie remains above tool search. The Pie language selector is at the bottom of the tool list. Private processing and the optional models are unchanged from 3.0.3.

## Editing

Edit web/public/launch.js and launch.css. web/build.mjs copies the files and includes them before the workspace module. The current review APK uses the Android SDK build path described in PIE-OFFLINE.md, with the existing compiled web bundle updated for the revised home UI. No clean Gradle build or physical Android launch was tested. The MP4 renders browser animation frames at 30 fps. It excludes Android’s own splash and holds the home screen briefly after the animation.

The browser smoke test in web/tests/launch-review.py expects the built workspace served at http://127.0.0.1:8251/ and Python Playwright with Chromium. It simulates native launch flags. Verify timing, system splash transition, app updates and file sharing on a physical ARM64 phone before release.

## Dark appearance

The Android activity, dialogs, launch window, WebView canvas, app controls and workspace now use a fixed dark palette. Device light mode does not switch it. System-owned file pickers, keyboards and share sheets follow their own settings. User file colors and actual document backgrounds are preserved. The reduced-transparency and increased-contrast rules select opaque dark panels.

Run web/tests/dark-review.py with the same local server and Playwright as the launch test. It checks computed styles under both light and dark browser preferences, visits the 24 tools, opens sample files where available and runs image compression to verify the result panel. These checks do not measure performance on a physical Android device.
