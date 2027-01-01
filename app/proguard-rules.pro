# Copyright (C) 2026 Saaim Sohail
# SPDX-License-Identifier: GPL-3.0-only
# WebView communicates with MainActivity via AndroidX WebMessageListener over an
# origin-validated channel; keep native JNI bindings for the local PIE runtime.
# Do not add anti-debugging or device-integrity restrictions.
-keep class com.saaimsohail.prepmallow.PieModel { native <methods>; }

