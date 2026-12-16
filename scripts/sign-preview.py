#!/usr/bin/env python3
"""Sign or check updates for the existing PrepMallow PIE public preview channel."""
# SPDX-License-Identifier: GPL-3.0-only
import argparse
import os
from pathlib import Path
import re
import subprocess
import tempfile

APP_ID = "com.saaimsohail.prepmallow.mobile.pie314"
CERTIFICATE = "3c20e2a2ec81f41d34f843747d8dc9b513ea37ae8f6e3682af5a67d4847e6d2d"
FIRST_CODE = 16


def sdk_tools():
    sdk = os.getenv("ANDROID_HOME") or os.environ["ANDROID_SDK_ROOT"]
    root = Path(sdk) / "build-tools" / "36.0.0"
    return root / ("aapt.exe" if os.name == "nt" else "aapt"), root / "lib" / "apksigner.jar"


def identity(path, signed=True):
    aapt, signer = sdk_tools()
    badge = subprocess.check_output([aapt, "dump", "badging", path], text=True)
    package = re.search(r"^package: name='([^']+)' versionCode='(\d+)'", badge, re.M)
    if not package or package[1] != APP_ID or int(package[2]) < FIRST_CODE:
        raise SystemExit(f"{path} has the wrong app ID or predates this channel. Expected {APP_ID}.")
    if "application-debuggable" in badge:
        raise SystemExit("Debug builds cannot update the public preview.")
    if signed:
        certs = subprocess.check_output(
            ["java", "-jar", signer, "verify", "--print-certs", path], text=True)
        fingerprints = re.findall(r"^Signer #\d+ certificate SHA-256 digest: ([a-fA-F0-9]+)$", certs, re.M)
        if [x.lower() for x in fingerprints] != [CERTIFICATE]:
            raise SystemExit("Wrong signing certificate. Recover the existing preview keystore.")
    return int(package[2])


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("apk", type=Path, help="Signed preview to check, or the unsigned Gradle preview with --out")
    cli.add_argument("--previous", type=Path, help="Last distributed signed preview APK")
    cli.add_argument("--out", type=Path, help="New signed APK. Requires --previous and --keystore")
    cli.add_argument("--keystore", type=Path, help="Private signing file outside the repository")
    args = cli.parse_args()
    if args.out and (not args.keystore or not args.previous):
        cli.error("Signing an update requires --previous and --keystore.")
    if args.keystore and not args.out:
        cli.error("Choose --out for signing, or omit --keystore to check the existing signature.")
    current = identity(args.apk, signed=not args.out)
    if args.previous:
        old = identity(args.previous)
        if current <= old:
            raise SystemExit(f"Increase versionCode. Candidate {current} does not advance {old}.")
    elif current > FIRST_CODE:
        cli.error("Provide --previous for an update.")
    if args.out:
        if args.out.exists():
            raise SystemExit("Choose a new output filename.")
        _, signer = sdk_tools()
        with tempfile.TemporaryDirectory(dir=args.out.parent) as directory:
            output = Path(directory) / "signed.apk"
            command = ["java", "-jar", signer, "sign", "--v4-signing-enabled", "false", "--ks", args.keystore]
            # Omit the password option for an interactive prompt.
            if os.getenv("PIE_PASSWORD_FILE"):
                command += ["--ks-pass", "file:" + os.environ["PIE_PASSWORD_FILE"]]
            subprocess.run(command + ["--out", output, args.apk], check=True)
            if identity(output) != current:
                raise SystemExit("Unexpected version change while signing.")
            output.rename(args.out)
    print(f"Verified {APP_ID} versionCode {current} and pinned preview certificate.")


if __name__ == "__main__":
    main()
