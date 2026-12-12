# Copyright (C) 2026 Saaim Sohail
# SPDX-License-Identifier: GPL-3.0-only
# WebView resolves these methods by name from the bundled JavaScript.
# Keep the bridge methods and their runtime annotations; other code may shrink
# and be renamed. Do not add anti-debugging or device-integrity restrictions.
-keepattributes RuntimeVisibleAnnotations
-keepclassmembers class com.saaimsohail.prepmallow.MainActivity$AndroidBridge {
    @android.webkit.JavascriptInterface public <methods>;
}
-keep class com.saaimsohail.prepmallow.PieModel { native <methods>; }
