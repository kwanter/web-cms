#!/usr/bin/env python3
import os
import shutil
import subprocess
import hashlib
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[2]
BUILD_DIR = PROJECT_ROOT / ".cpanel-split-build"

def compute_sha256(file_path):
    h = hashlib.sha256()
    with open(file_path, "rb") as f:
        while chunk := f.read(8192):
            h.update(chunk)
    return h.hexdigest()

def package_backend():
    print("==> Packaging backend-only...")
    backend_staging = BUILD_DIR / "backend"
    if backend_staging.exists():
        shutil.rmtree(backend_staging, ignore_errors=True)
    backend_staging.mkdir(parents=True)
    
    # 1. Sync backend files
    # We exclude the dev vendor folder and run production install in the staging area to avoid polluting dev environment.
    exclude_list = [
        ".env*",
        ".git", ".gitignore", ".gitattributes", ".editorconfig",
        "phpunit.xml", "phpunit*.xml", ".phpunit.cache", "phpstan*", "tests",
        "storage/logs", "storage/framework/cache/data", "storage/framework/cache/facade-*",
        "storage/framework/testing",
        "storage/framework/sessions", "storage/framework/views",
        "bootstrap/cache", "storage/app/updates", "storage/app/backups",
        "storage/app/testing", "storage/app/public", "storage/app/private",
        "storage/app/temp", "storage/app/purifier", "public/storage", "public/hot*",
        "node_modules", "vendor", "check_schema.php", "vite.config.js",
        "bun.lock", "/web-cms", ".DS_Store", ".phpunit.result.cache",
        # Local-only tool artifacts (parity with cpanel-package.sh's rsync
        # excludes — CI builds never see them, local dirty trees do).
        ".atlas/", ".remember/", "graphify-out/", "1",
        "README.md", "package.json",
        # Local dev database must never ship (prod runs MySQL; matches
        # cpanel-package.sh's database/*.sqlite* exclusion).
        "database/database.sqlite", "database/*.sqlite*", "database/*.sqlite",
    ]
    
    # Build rsync exclude flags
    rsync_cmd = ["rsync", "-a"]
    for item in exclude_list:
        rsync_cmd.extend(["--exclude", item])
    rsync_cmd.extend([str(PROJECT_ROOT / "backend") + "/", str(backend_staging) + "/"])
    
    subprocess.run(rsync_cmd, check=True)

    # Public-disk hardening, same template cpanel-package.sh ships. The rsync
    # above excludes public/storage, so install only the .htaccess here.
    storage_htaccess = backend_staging / "public/storage/.htaccess"
    storage_htaccess.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(PROJECT_ROOT / "ops/bootstrap/storage-htaccess.txt", storage_htaccess)
    if storage_htaccess.stat().st_size == 0:
        raise RuntimeError("storage hardening rule missing from backend package")
    
    # 2. Recreate empty storage/bootstrap folders
    (backend_staging / "storage/app/public").mkdir(parents=True, exist_ok=True)
    (backend_staging / "storage/logs").mkdir(parents=True, exist_ok=True)
    (backend_staging / "storage/framework/cache/data").mkdir(parents=True, exist_ok=True)
    (backend_staging / "storage/framework/sessions").mkdir(parents=True, exist_ok=True)
    (backend_staging / "storage/framework/views").mkdir(parents=True, exist_ok=True)
    (backend_staging / "bootstrap/cache").mkdir(parents=True, exist_ok=True)
    
    # 3. Stage packages/ next to backend — composer.json declares
    # web-cms/updater as a path repository at ../packages/updater, which
    # must resolve relative to backend_staging for install to succeed.
    shutil.copytree(
        PROJECT_ROOT / "packages",
        BUILD_DIR / "packages",
        dirs_exist_ok=True,
    )

    # 4. Clean composer install inside backend_staging
    print("==> Running production Composer install on staging backend...")
    composer_cmd = [
        "composer", "install",
        "--no-dev",
        "--prefer-dist",
        "--optimize-autoloader",
        "--no-scripts",
        "--no-interaction",
        "--no-plugins"
    ]
    subprocess.run(composer_cmd, cwd=backend_staging, check=True)

    # 4b. Purge vendor-shipped dev artifacts. The rsync excludes above only
    # filter the source tree — composer install recreates vendor/ inside the
    # staging area from dist archives, which ship phpunit.xml, tests/, and
    # phpstan configs. The monolith packager (cpanel-package.sh) strips the
    # same patterns via its post-install rsync excludes; mirror that here so
    # check-artifact-forbidden.sh passes.
    purge_patterns = [
        "phpunit.xml", "phpunit.xml.dist", "phpstan*", ".phpunit.cache",
        ".phpunit.result.cache", ".DS_Store",
    ]
    for pattern in purge_patterns:
        subprocess.run(
            ["find", ".", "-name", pattern, "-prune", "-exec", "rm", "-rf", "{}", "+"],
            cwd=backend_staging, check=True,
        )
    subprocess.run(
        ["find", ".", "-type", "d", "-name", "tests", "-prune", "-exec", "rm", "-rf", "{}", "+"],
        cwd=backend_staging, check=True,
    )

    # 5. Generate backend zip archive (at repo root, roots directly at archive root)
    zip_path = PROJECT_ROOT / "web-cms-backend-cpanel.zip"
    if zip_path.exists():
        zip_path.unlink()
        
    print(f"==> Zipping backend to {zip_path.name}...")
    # Zip all files directly inside backend_staging
    subprocess.run(
        ["zip", "-qr", str(zip_path), "."],
        cwd=backend_staging,
        check=True
    )
    
    # Write sha256 sidecar
    sha = compute_sha256(zip_path)
    (PROJECT_ROOT / "web-cms-backend-cpanel.zip.sha256").write_text(sha + "\n")
    print(f"==> Backend ZIP ready: {sha}")

def package_frontend():
    print("==> Packaging frontend-only...")
    guard = PROJECT_ROOT / "frontend/scripts/check-browser-artifact.mjs"
    subprocess.run(["node", str(guard), str(PROJECT_ROOT / "frontend")], check=True)
    frontend_staging = BUILD_DIR / "frontend"
    if frontend_staging.exists():
        shutil.rmtree(frontend_staging, ignore_errors=True)
    frontend_staging.mkdir(parents=True)
    
    standalone_path = PROJECT_ROOT / "frontend" / ".next" / "standalone"
    if not standalone_path.exists():
        raise RuntimeError("Next.js standalone build not found! Run npm run build:cpanel first.")
        
    # 1. Copy standalone server files
    subprocess.run(["rsync", "-a", str(standalone_path) + "/", str(frontend_staging) + "/"], check=True)
    
    # 2. Copy static files into .next/static
    static_dst = frontend_staging / ".next" / "static"
    static_dst.mkdir(parents=True, exist_ok=True)
    subprocess.run([
        "rsync", "-a",
        str(PROJECT_ROOT / "frontend" / ".next" / "static") + "/",
        str(static_dst) + "/"
    ], check=True)
    
    # 3. Copy public assets
    public_dst = frontend_staging / "public"
    public_dst.mkdir(parents=True, exist_ok=True)
    subprocess.run([
        "rsync", "-a",
        str(PROJECT_ROOT / "frontend" / "public") + "/",
        str(public_dst) + "/"
    ], check=True)

    # Standalone tracing may include dotenv files. Runtime configuration must
    # be supplied by the operator, never copied into a distributable ZIP.
    for dotenv in frontend_staging.rglob(".env*"):
        if dotenv.is_file() or dotenv.is_symlink():
            dotenv.unlink()
    shutil.copy2(
        PROJECT_ROOT / "frontend/.next/browser-artifact.json",
        frontend_staging / ".next/browser-artifact.json",
    )
    subprocess.run(["node", str(guard), str(frontend_staging)], check=True)
    
    # 4. Generate frontend zip archive (at repo root, roots directly at archive root)
    # Strip Finder metadata the plain rsync copies can carry over.
    subprocess.run(
        ["find", ".", "-name", ".DS_Store", "-prune", "-exec", "rm", "-rf", "{}", "+"],
        cwd=frontend_staging, check=True,
    )
    zip_path = PROJECT_ROOT / "web-cms-frontend-cpanel.zip"
    if zip_path.exists():
        zip_path.unlink()
        
    print(f"==> Zipping frontend to {zip_path.name}...")
    subprocess.run(
        ["zip", "-qr", str(zip_path), "."],
        cwd=frontend_staging,
        check=True
    )
    
    # Write sha256 sidecar
    sha = compute_sha256(zip_path)
    (PROJECT_ROOT / "web-cms-frontend-cpanel.zip.sha256").write_text(sha + "\n")
    print(f"==> Frontend ZIP ready: {sha}")

def main():
    BUILD_DIR.mkdir(parents=True, exist_ok=True)
    try:
        package_backend()
        package_frontend()
    finally:
        shutil.rmtree(BUILD_DIR, ignore_errors=True)
        print("==> Cleanup build staging directory.")

if __name__ == "__main__":
    main()
