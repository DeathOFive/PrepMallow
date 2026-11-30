# SPDX-License-Identifier: GPL-3.0-only
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

CLI = Path(__file__).with_name("prepmallow.py")

class CliTests(unittest.TestCase):
    def run_cli(self, *args):
        result = subprocess.run([sys.executable, str(CLI), *map(str, args)], capture_output=True, text=True)
        return result.returncode, json.loads(result.stdout)

    def test_hash_match_mismatch_and_invalid(self):
        with tempfile.TemporaryDirectory() as directory:
            file = Path(directory) / "sample.txt"
            file.write_bytes(b"PrepMallow")
            expected = hashlib.sha256(b"PrepMallow").hexdigest()
            self.assertEqual(self.run_cli("inspect", file)[1]["result"]["sha256"], expected)
            self.assertEqual(self.run_cli("verify", file, "--sha256", expected)[0], 0)
            self.assertEqual(self.run_cli("verify", file, "--sha256", "0" * 64)[0], 2)
            self.assertEqual(self.run_cli("verify", file, "--sha256", "bad")[0], 1)

    def test_prepare_no_overwrite(self):
        try:
            from PIL import Image
        except ImportError:
            self.skipTest("Pillow not installed")
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "image.png"
            out = Path(directory) / "ready.jpg"
            Image.new("RGB", (800, 400), "white").save(source)
            args = ("prepare", source, "--output", out, "--max-kb", 50, "--width", 600, "--height", 600)
            code, result = self.run_cli(*args)
            self.assertEqual(code, 0)
            self.assertLessEqual(result["result"]["bytes"], 50000)
            with Image.open(out) as image:
                self.assertEqual(image.size, (600, 600))
            self.assertEqual(self.run_cli(*args)[0], 1)

if __name__ == "__main__":
    unittest.main()
