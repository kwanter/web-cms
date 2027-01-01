"""Exercise the archive checks with real ZIP central directories, offline."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from zipfile import ZipFile


class LayoutTest(unittest.TestCase):
    def check_layout(self, kind, entries, expected, manifest=None, **metadata):
        with tempfile.TemporaryDirectory() as tmp:
            package = Path(tmp) / "fixture.zip"
            with ZipFile(package, "w") as archive:
                for name in entries:
                    archive.writestr(name, "fixture")
                if manifest is not None:
                    archive.writestr("backend/bootstrap-manifest.json", json.dumps({
                        "package_kind": "backend-bootstrap",
                        "bootstrap_protocol": 1,
                        "package_commit": "a" * 40,
                        "file_inventory": manifest,
                        **metadata,
                    }))
            command = [sys.executable, str(Path(__file__).with_name("verify-zip-layout.py")), kind, str(package)]
            if kind == "bootstrap":
                command.extend(["--commit", "a" * 40])
            result = subprocess.run(
                command,
                capture_output=True, text=True, check=False,
            )
            self.assertEqual(expected, result.returncode, result.stderr)

    def test_split_packages(self):
        for kind, required in (
            ("backend", ["artisan", "composer.json", "vendor/autoload.php"]),
            ("frontend", ["server.js", ".next/static/a.js", "public/image.png"]),
        ):
            with self.subTest(kind=kind):
                self.check_layout(kind, required, 0)
                self.check_layout(kind, required[1:], 1)
                self.check_layout(kind, ["./VERSION", *required], 1)
                self.check_layout(kind, ["docs/README", *required, *(f"app/{i}" for i in range(45000))], 1)

    def test_bootstrap_inventory_must_match_the_actual_payload(self):
        entries = ["backend/.env.example", "backend/artisan"]
        self.check_layout("bootstrap", entries, 0, ["artisan", ".env.example"])
        self.check_layout("bootstrap", entries, 1, ["artisan"])
        self.check_layout("bootstrap", entries, 1, ["artisan", ".env.example", "cache.php"])
        self.check_layout("bootstrap", entries + ["unexpected"], 1, ["artisan", ".env.example"])
        for invalid in ({"package_commit": "b" * 40}, {"bootstrap_protocol": 2}, {"package_kind": "release"}):
            with self.subTest(invalid=invalid):
                self.check_layout("bootstrap", entries, 1, ["artisan", ".env.example"], **invalid)


if __name__ == "__main__":
    unittest.main()
