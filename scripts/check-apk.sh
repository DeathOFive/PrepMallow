#!/usr/bin/env bash
# Validate built Android APK metadata and the model installer permission.
set -euo pipefail
apk="${1:?usage: bash scripts/check-apk.sh APK [PACKAGE] [VERSION]}"
package="${2:-com.saaimsohail.prepmallow.mobile}"
version="${3:-3.1.4}"
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
: "${sdk:?Set ANDROID_HOME or ANDROID_SDK_ROOT}"
aapt="$sdk/build-tools/36.0.0/aapt"
test -f "$apk"
badging="$("$aapt" dump badging "$apk")"
package_line="$(printf '%s\n' "$badging" | grep '^package: ' | head -n 1)"
[[ "$package_line" == *"name='$package'"* ]]
[[ "$package_line" == *"versionCode='16'"* ]]
[[ "$package_line" == *"versionName='$version'"* ]]
grep -Fx "sdkVersion:'29'" <<< "$badging"
grep -Fx "targetSdkVersion:'36'" <<< "$badging"
permissions="$("$aapt" dump permissions "$apk")"
grep -Fq "android.permission.INTERNET" <<< "$permissions"
printf '%s\n' "$package_line" "$permissions"
echo "APK metadata and model installer permission checks passed."
