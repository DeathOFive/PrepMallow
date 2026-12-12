#!/usr/bin/env bash
# Validate built Android APK metadata and offline release permissions.
set -euo pipefail
apk="${1:?usage: bash scripts/check-apk.sh APK [PACKAGE] [VERSION]}"
package="${2:-com.saaimsohail.prepmallow.mobile}"
version="${3:-3.0.5}"
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
: "${sdk:?Set ANDROID_HOME or ANDROID_SDK_ROOT}"
aapt="$sdk/build-tools/36.0.0/aapt"
test -f "$apk"
badging="$("$aapt" dump badging "$apk")"
package_line="$(printf '%s\n' "$badging" | grep '^package: ' | head -n 1)"
[[ "$package_line" == *"name='$package'"* ]]
[[ "$package_line" == *"versionCode='9'"* ]]
[[ "$package_line" == *"versionName='$version'"* ]]
grep -Fx "sdkVersion:'29'" <<< "$badging"
grep -Fx "targetSdkVersion:'36'" <<< "$badging"
permissions="$("$aapt" dump permissions "$apk")"
if [[ "$package" != *.piechat ]] && grep -Fq "android.permission.INTERNET" <<< "$permissions"; then
  echo "Unexpected INTERNET permission" >&2
  exit 1
fi
printf '%s\n' "$package_line" "$permissions"
echo "APK metadata and variant permission checks passed."
