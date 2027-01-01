"""Validate ZIP member names without early-exit pipelines or extraction."""
import argparse
import json
import re
from zipfile import ZipFile

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("kind", choices=["backend", "frontend", "bootstrap"])
parser.add_argument("zip")
parser.add_argument("--commit", help="Expected source commit for a bootstrap package")
args = parser.parse_args()

with ZipFile(args.zip) as package:
    names = [item.filename.removeprefix("./") for item in package.infolist()]
    if len(set(names)) != len(names):
        raise SystemExit("ZIP contains duplicate paths")

    if args.kind == "bootstrap":
        manifest = "backend/bootstrap-manifest.json"
        metadata = json.loads(package.read(manifest))
        if metadata.get("package_kind") != "backend-bootstrap":
            raise SystemExit("Wrong bootstrap package kind")
        if type(metadata.get("bootstrap_protocol")) is not int or metadata["bootstrap_protocol"] != 1:
            raise SystemExit("Wrong bootstrap protocol")
        if not re.fullmatch("[0-9a-f]{40}", args.commit or "") or metadata.get("package_commit") != args.commit:
            raise SystemExit("Bootstrap commit does not match the selected source")
        inventory = metadata.get("file_inventory")
        if not isinstance(inventory, list) or not inventory:
            raise SystemExit("Missing bootstrap file inventory")
        expected = ["backend/" + path for path in inventory] + [manifest]
        if sorted(names) != sorted(expected):
            raise SystemExit("Bootstrap inventory and packaged files differ")
    else:
        backend = args.kind == "backend"
        forbidden = ("ops/", "packages/", "docs/", "frontend/" if backend else "backend/")
        if any(name.startswith(forbidden) or name in {"manifest.json", "VERSION"} for name in names):
            raise SystemExit(f"Unexpected root in {args.kind} ZIP")
        required = {"artisan", "composer.json", "vendor/autoload.php"} if backend else {"server.js"}
        if not required.issubset(names):
            raise SystemExit(f"Missing application file in {args.kind} ZIP")
        if not backend:
            for prefix in (".next/static/", "public/"):
                if not any(name.startswith(prefix) and not name.endswith("/") for name in names):
                    raise SystemExit(f"No files under {prefix}")
