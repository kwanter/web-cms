<?php

declare(strict_types=1);

namespace App\Services\Updater\V2;

/**
 * Detects the cPanel deployment layout and resolves the mutable-path map and
 * protected roots that the control plane must keep the control root outside of.
 *
 * Layout detection mirrors the heuristic already used by the legacy cPanel
 * installer: in the public_html-all-in layout the backend lives at
 * `<web_root>/src` and the web root carries an `index.php` that references
 * `src/vendor/autoload.php`. Everything else is treated as the split-domain
 * layout.
 *
 * The mutable-path map is the contract that staging/activation will later use to
 * decide what to copy into staging and what to leave untouched. This class only
 * computes and validates the map; it performs no filesystem mutation.
 */
final class LayoutMap
{
    private readonly PathValidator $paths;

    /**
     * @param  string  $backendPath  Absolute live backend root.
     * @param  string  $frontendPath  Absolute live frontend root.
     * @param  string  $publicDiskRoot  Resolved PUBLIC_DISK_ROOT (real directory).
     * @param  string  $storagePath  Laravel runtime storage path.
     * @param  string  $webRoot  Web-accessible document root.
     * @param  string|null  $releaseRoot  Optional absolute public-html release namespace.
     */
    public function __construct(
        private readonly string $backendPath,
        private readonly string $frontendPath,
        private readonly string $publicDiskRoot,
        private readonly string $storagePath,
        private readonly string $webRoot,
        ?PathValidator $paths = null,
        private readonly ?string $releaseRoot = null,
    ) {
        $this->paths = $paths ?? new PathValidator;
    }

    /**
     * Build a layout map from application configuration. Paths that do not exist
     * on disk are normalized lexically so an uninstalled layout still fails safe
     * during validation rather than throwing during construction.
     */
    public static function fromConfig(?PathValidator $paths = null): self
    {
        $paths = $paths ?? new PathValidator;

        $backend = $paths->normalize((string) config('updater.backend_path', base_path()));
        $frontend = $paths->normalize((string) config('updater.frontend_path', dirname(base_path()).'/frontend'));
        $publicDisk = $paths->normalize((string) (config('filesystems.disks.public.root') ?? storage_path('app/public')));
        $storage = $paths->normalize(storage_path());
        $web = $paths->normalize(public_path());
        $release = trim((string) config('updater.v2.release_root', ''));
        $release = $release === '' ? null : $paths->normalize($release);

        return new self($backend, $frontend, $publicDisk, $storage, $web, $paths, $release);
    }

    /**
     * Detect the layout from the backend location and its web-root index.php.
     *
     * @throws ControlPlaneException When the backend path is empty.
     */
    public function detect(): LayoutType
    {
        if (trim($this->backendPath, '/') === '') {
            throw new ControlPlaneException('Updater backend path is not configured.');
        }

        $parent = $this->paths->normalize(dirname($this->backendPath));
        $parentIndex = rtrim($parent, '/').'/index.php';

        if (is_file($parentIndex)) {
            $contents = (string) file_get_contents($parentIndex);

            if (str_contains($contents, 'src/vendor/autoload.php')) {
                return LayoutType::PublicHtml;
            }
        }

        return LayoutType::SplitDomain;
    }

    public function backendPath(): string
    {
        return $this->paths->normalize($this->backendPath);
    }

    public function frontendPath(): string
    {
        return $this->paths->normalize($this->frontendPath);
    }

    public function publicDiskRoot(): string
    {
        return $this->paths->normalize($this->publicDiskRoot);
    }

    public function storagePath(): string
    {
        return $this->paths->normalize($this->storagePath);
    }

    public function webRoot(): string
    {
        return $this->paths->normalize($this->webRoot);
    }

    /**
     * Layout-specific temporary web path for the one-time browser runner.
     *
     * Split-domain: `backend/public/bootstrap-v1.php`.
     * Public-html:  `public_html/bootstrap-v1.php`.
     */
    public function runnerPath(): string
    {
        return match ($this->detect()) {
            LayoutType::PublicHtml => $this->paths->normalize(dirname($this->backendPath, 1).'/bootstrap-v1.php'),
            LayoutType::SplitDomain => $this->paths->normalize($this->backendPath.'/public/bootstrap-v1.php'),
        };
    }

    /**
     * Absolute mutable-path map (role => path). These are the only paths that
     * survive a version swap by being copied into staging or preserved in place.
     *
     * - `env`: the Laravel `.env` (copied between complete trees).
     * - `storage`: Laravel runtime `storage/` (copied between complete trees).
     * - `media`: public media root. In-tree `public/storage` for split-domain
     *   (copied); external `public_html/storage` for public-html (preserved).
     *
     * @return array<string, string>
     */
    public function mutablePaths(): array
    {
        $backend = $this->backendPath();

        $map = [
            'env' => $this->paths->normalize($backend.'/.env'),
            'storage' => $this->paths->normalize($backend.'/storage'),
        ];

        if ($this->detect() === LayoutType::SplitDomain) {
            $map['media'] = $this->paths->normalize($backend.'/public/storage');
        } else {
            $map['media'] = $this->paths->normalize(dirname($backend, 1).'/storage');
        }

        return $map;
    }

    /**
     * True when public media lives inside the backend tree and must be copied
     * (split-domain). False when it is external and preserved in place
     * (public-html).
     */
    public function mediaIsInTree(): bool
    {
        return $this->detect() === LayoutType::SplitDomain;
    }

    /**
     * The external media path for the public-html layout, or null for the
     * split-domain layout.
     */
    public function preservedExternalMedia(): ?string
    {
        if ($this->detect() === LayoutType::PublicHtml) {
            return $this->mutablePaths()['media'];
        }

        return null;
    }

    /**
     * The layout-specific release namespace that holds stage/snapshot/quarantine
     * trees. Split-domain uses the backend-parent `.updater-v2` namespace (outside
     * its document root). Public-html uses a configured absolute path, or
     * defaults to `<parent-of-public_html>/.web-cms-releases`, so complete
     * backend/vendor trees are never web-addressable under public_html.
     *
     * @throws ControlPlaneException When the resolved namespace is not absolute
     *                               or (for public-html) sits under the web root.
     */
    public function updaterNamespace(): string
    {
        return match ($this->detect()) {
            LayoutType::SplitDomain => $this->splitDomainReleaseNamespace(),
            LayoutType::PublicHtml => $this->publicHtmlReleaseNamespace(),
        };
    }

    /**
     * Operation-scoped sibling roots for staging, snapshot, and quarantine.
     * Each lives under the layout-specific release namespace so renames stay on
     * the live tree's filesystem without being web-addressable.
     */
    public function stageRootFor(string $operationId): string
    {
        return $this->siblingRoot('stage', $operationId);
    }

    public function snapshotRootFor(string $operationId): string
    {
        return $this->siblingRoot('snapshot', $operationId);
    }

    public function quarantineRootFor(string $operationId): string
    {
        return $this->siblingRoot('quarantine', $operationId);
    }

    /**
     * All roots the control root must live outside of: live backend/frontend,
     * the configured public media root, Laravel storage, the web root, and the
     * complete layout-specific release namespace (always, not only after
     * operation directories exist). Optionally also include a specific operation's
     * stage/snapshot/quarantine roots for extra clarity.
     *
     * @param  string|null  $operationId  When provided, include that op's sibling roots.
     * @return array<int, string>
     */
    public function protectedRoots(?string $operationId = null): array
    {
        $roots = [
            $this->backendPath(),
            $this->frontendPath(),
            $this->publicDiskRoot(),
            $this->storagePath(),
            $this->webRoot(),
            // Always protect the whole release namespace so the control root can
            // never be placed inside stage/snapshot/quarantine territory pre-op.
            $this->updaterNamespace(),
        ];

        if ($operationId !== null && $operationId !== '') {
            foreach (['stage', 'snapshot', 'quarantine'] as $role) {
                $roots[] = $this->siblingRoot($role, $operationId);
            }
        }

        return array_values(array_unique(array_filter(
            $roots,
            fn ($r): bool => $r !== '' && $r !== '/',
        )));
    }

    /**
     * Validate layout invariants that must hold before any mutation:
     *   - backend and frontend paths are set, absolute, and distinct;
     *   - leaf symlinks on every live/mutable/web/media/release root are rejected;
     *   - PUBLIC_DISK_ROOT exactly matches the layout media contract;
     *   - the layout-specific release namespace is outside web/mutable roots.
     *
     * All overlap comparisons use {@see PathValidator::resolveForComparison()} so
     * a symlink parent that lands under a web or mutable tree is visible.
     *
     * @throws ControlPlaneException On any layout inconsistency.
     */
    public function validate(): void
    {
        if (trim($this->backendPath, '/') === '') {
            throw new ControlPlaneException('Updater backend path is not configured.');
        }

        if (trim($this->frontendPath, '/') === '') {
            throw new ControlPlaneException('Updater frontend path is not configured.');
        }

        $backend = $this->paths->resolveForComparison($this->backendPath(), 'backend path');
        $frontend = $this->paths->resolveForComparison($this->frontendPath(), 'frontend path');
        $publicDisk = $this->paths->resolveForComparison($this->publicDiskRoot(), 'PUBLIC_DISK_ROOT');
        $storage = $this->paths->resolveForComparison($this->storagePath(), 'Laravel storage');
        $web = $this->paths->resolveForComparison($this->webRoot(), 'web root');

        // Force release-namespace resolution (rejects leaf symlinks / web escape).
        $this->paths->resolveForComparison($this->updaterNamespace(), 'release namespace');

        if ($this->paths->isInside($backend, $frontend) || $this->paths->isInside($frontend, $backend)) {
            throw new ControlPlaneException('Backend and frontend paths must not overlap.');
        }

        // Touch resolved roots so static analysis keeps them; overlap checks above
        // and the assert helpers below are the real consumers.
        unset($publicDisk, $storage, $web);

        $this->assertPublicDiskConsistent();
        $this->assertReleaseNamespaceSafe();
    }

    /**
     * Assert the layout-specific release namespace is absolute and never sits
     * under the web root, backend tree, media root, frontend tree, or Laravel
     * storage. Comparisons are canonical (nearest-existing-parent for planned
     * roots; leaf symlinks rejected).
     *
     * @throws ControlPlaneException When the namespace is unsafe.
     */
    public function assertReleaseNamespaceSafe(): void
    {
        $namespace = $this->paths->resolveForComparison($this->updaterNamespace(), 'release namespace');

        $forbidden = [
            'web root' => $this->webRoot(),
            'backend path' => $this->backendPath(),
            'frontend path' => $this->frontendPath(),
            'PUBLIC_DISK_ROOT' => $this->publicDiskRoot(),
            'Laravel storage' => $this->storagePath(),
        ];

        foreach ($forbidden as $label => $root) {
            if ($root === '' || $root === '/') {
                continue;
            }

            $canonicalRoot = $this->paths->resolveForComparison($root, $label);

            if ($this->paths->isInside($namespace, $canonicalRoot) || $this->paths->isInside($canonicalRoot, $namespace)) {
                throw new ControlPlaneException(
                    "Release namespace must not overlap {$label}: {$namespace} vs {$canonicalRoot}",
                );
            }
        }
    }

    /**
     * PUBLIC_DISK_ROOT must exactly match the layout's media path after
     * canonical comparison. In split-domain it is the in-tree
     * `backend/public/storage`; in public-html it is the external
     * `public_html/storage`. Ancestor/descendant relationships are not accepted
     * because they would let staging copy or omit the wrong media tree.
     *
     * @throws ControlPlaneException When PUBLIC_DISK_ROOT is not an exact match.
     */
    public function assertPublicDiskConsistent(): void
    {
        $expected = $this->paths->resolveForComparison($this->mutablePaths()['media'], 'layout media path');
        $actual = $this->paths->resolveForComparison($this->publicDiskRoot(), 'PUBLIC_DISK_ROOT');

        if ($expected !== $actual) {
            throw new ControlPlaneException(
                'PUBLIC_DISK_ROOT must exactly match the layout media path: configured '
                .$actual.' does not equal '.$expected,
            );
        }
    }

    /**
     * Assert two existing trees share a filesystem device so a rename between
     * them is atomic.
     */
    public function assertSameFilesystem(string $a, string $b, string $labelA = 'live', string $labelB = 'stage'): void
    {
        $this->paths->assertSameFilesystem($a, $b, $labelA, $labelB);
    }

    private function siblingRoot(string $role, string $operationId): string
    {
        $this->paths->assertSafeSegment($role, 'sibling role');
        $this->paths->assertSafeSegment($operationId, 'operation id');

        return $this->paths->joinContained(
            $this->updaterNamespace(),
            'sibling '.$role,
            $role,
            $operationId,
        );
    }

    /**
     * Split-domain release namespace: `<backend-parent>/.updater-v2`. The backend
     * parent is outside the split-domain document root (`backend/public`).
     */
    private function splitDomainReleaseNamespace(): string
    {
        $parent = $this->paths->normalize(dirname($this->backendPath()));

        return $this->paths->joinContained($parent, 'updater-v2 namespace', '.updater-v2');
    }

    /**
     * Public-html release namespace. Prefer the configured absolute
     * `updater.v2.release_root`; otherwise default to
     * `<parent-of-public_html>/.web-cms-releases` so complete backend/vendor
     * stage and snapshot trees never land under the document root.
     *
     * Configured and default roots are resolved via
     * {@see PathValidator::resolveForComparison()} so leaf symlinks fail and
     * planned roots inherit their nearest existing parent's realpath.
     *
     * @throws ControlPlaneException When the configured root is relative, a leaf
     *                               symlink, or sits under public_html.
     */
    private function publicHtmlReleaseNamespace(): string
    {
        $configured = $this->releaseRoot !== null ? trim($this->releaseRoot) : '';

        if ($configured !== '') {
            $this->paths->assertAbsolute($configured, 'UPDATER_V2_RELEASE_ROOT');
            $namespace = $this->paths->resolveForComparison($configured, 'UPDATER_V2_RELEASE_ROOT');
        } else {
            // public_html is the web root (parent of src). Its parent is the
            // cPanel home (or equivalent) and is never web-served.
            $publicHtml = $this->paths->resolveForComparison($this->webRoot(), 'web root');
            $parent = $this->paths->normalize(dirname($publicHtml));
            $namespace = $this->paths->resolveForComparison(
                $this->paths->joinContained($parent, 'public-html release namespace', '.web-cms-releases'),
                'public-html release namespace',
            );
        }

        $web = $this->paths->resolveForComparison($this->webRoot(), 'web root');

        if ($this->paths->isInside($namespace, $web)) {
            throw new ControlPlaneException(
                'Public-html release namespace must be outside the web root: '.$namespace,
            );
        }

        return $namespace;
    }
}
