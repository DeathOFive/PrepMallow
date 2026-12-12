#!/usr/bin/env python3
# Copyright (C) 2026 Saaim Sohail; SPDX-License-Identifier: GPL-3.0-only
"""Local JSON CLI for PrepMallow. No network service or shell execution."""
import argparse
import hashlib
import hmac
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys

MAX_BYTES = 80_000_000


def local_file(value):
    path = Path(value).expanduser().resolve(strict=True)
    if not path.is_file() or path.stat().st_size > MAX_BYTES:
        raise ValueError("Choose a local regular file up to 80 MB.")
    return path


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def execute(args):
    path = local_file(args.file)
    if args.command == "inspect":
        return {"name": path.name, "bytes": path.stat().st_size, "sha256": digest(path)}
    if args.command == "verify":
        expected = args.sha256.lower()
        if not re.fullmatch(r"[a-f0-9]{64}", expected):
            raise ValueError("Expected a 64-character hexadecimal SHA-256.")
        actual = digest(path)
        return {"name": path.name, "sha256": actual, "match": hmac.compare_digest(actual, expected)}
    if args.command == "verify-signer":
        expected = args.sha256.replace(":", "").lower()
        if not re.fullmatch(r"[a-f0-9]{64}", expected):
            raise ValueError("Expected a SHA-256 signing certificate fingerprint.")
        tool = shutil.which("apksigner")
        if not tool:
            raise ValueError("Add Android SDK build-tools apksigner to PATH.")
        result = subprocess.run([tool, "verify", "--verbose", "--print-certs", str(path)],
                                capture_output=True, text=True, timeout=90, check=False)
        if result.returncode:
            raise ValueError("APK signature verification failed.")
        fingerprints = re.findall(r"^Signer #\d+ certificate SHA-256 digest: ([a-fA-F0-9]{64})$", result.stdout, re.M)
        if not fingerprints:
            raise ValueError("No verified signer fingerprints were returned.")
        signers = sorted({value.lower() for value in fingerprints})
        return {"name": path.name, "signers": signers, "match": signers == [expected]}
    if args.command == "prepare":
        try:
            from prepare import prepare
            return prepare(path, args.output, args.max_kb, args.width, args.height)
        except ImportError as error:
            raise ValueError("Install Pillow locally to use prepare.") from error
    if args.command == "ocr":
        if not re.fullmatch(r"[A-Za-z0-9_]+(?:\+[A-Za-z0-9_]+){0,3}", args.lang):
            raise ValueError("Choose installed OCR language codes, e.g. eng or eng+urd.")
        if path.suffix.lower() not in {".png", ".jpg", ".jpeg", ".tif", ".tiff", ".bmp", ".webp"}:
            raise ValueError("OCR accepts local image files, not PDFs. Convert scanned pages to images first.")
        tool = shutil.which("tesseract")
        if not tool:
            raise ValueError("Install Tesseract and the desired language data locally first.")
        result = subprocess.run([tool, str(path), "stdout", "-l", args.lang, "--psm", "3"],
                                capture_output=True, timeout=90, check=False)
        if result.returncode:
            raise ValueError("OCR failed. Check the image and installed language data.")
        text = result.stdout.decode("utf-8", errors="replace")
        return {"name": path.name, "language": args.lang, "text": text, "warning": "Review recognized text for errors."}
    raise ValueError("Unknown command.")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)
    for command in ("inspect", "verify", "verify-signer", "ocr", "prepare"):
        p = sub.add_parser(command)
        p.add_argument("file")
        if command in {"verify", "verify-signer"}:
            p.add_argument("--sha256", required=True)
        elif command == "prepare":
            p.add_argument("--output", required=True)
            p.add_argument("--max-kb", type=int, required=True)
            p.add_argument("--width", type=int, default=0)
            p.add_argument("--height", type=int, default=0)
        elif command == "ocr":
            p.add_argument("--lang", default="eng")
    args = parser.parse_args(argv)
    try:
        result = execute(args)
        print(json.dumps({"ok": True, "result": result}, ensure_ascii=True))
        return 2 if args.command in {"verify", "verify-signer"} and not result["match"] else 0
    except (OSError, ValueError, subprocess.TimeoutExpired) as error:
        print(json.dumps({"ok": False, "error": str(error)}, ensure_ascii=True))
        return 1


if __name__ == "__main__":
    sys.exit(main())
