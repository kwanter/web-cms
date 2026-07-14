<?php

declare(strict_types=1);

namespace App\Services\Updater\V2;

/**
 * Pre-activation checks for a staged complete frontend tree.
 *
 * Validates required files, build-ID coherence, no path escapes / symlinks,
 * same-filesystem with live, and that the Full Route Cache ownership path
 * (`.next/server/app`) and every non-symlink parent up to the frontend root are
 * traversable/writable by the configured Node uid+gid. Production requires BOTH
 * Node UID and GID; there is no optional bypass.
 */
final class FrontendStageValidator
{
    public function __construct(private readonly PathValidator $paths = new PathValidator) {}

    /**
     * @return array{build_id: string, required_files: array<int, string>}
     *
     * @throws ControlPlaneException When any invariant fails.
     */
    public function validate(string $stageDir, string $liveDir): array
    {
        $this->paths->assertAbsolute($stageDir, 'stage dir');
        $this->paths->assertAbsolute($liveDir, 'live frontend');
        $this->paths->assertNoSymlink($stageDir, 'stage dir');
        $this->paths->assertNoSymlink($liveDir, 'live frontend');

        if (! is_dir($stageDir)) {
            throw new ControlPlaneException('Staged frontend tree is missing: '.$stageDir);
        }
        if (! is_dir($liveDir)) {
            throw new ControlPlaneException('Live frontend tree is missing: '.$liveDir);
        }

        $this->paths->assertSameFilesystem($stageDir, $liveDir, 'stage', 'live frontend');
        $this->assertNoEscapingSymlinks($stageDir);

        $required = (array) config('updater.v2.frontend_required_files', [
            'package.json', 'BUILD_ID', '.next/BUILD_ID', 'server.js',
        ]);

        foreach ($required as $relative) {
            $relative = ltrim((string) $relative, '/');
            $full = $stageDir.'/'.$relative;
            if (! is_file($full)) {
                throw new ControlPlaneException("Staged frontend missing required file: {$relative}");
            }
            $this->paths->assertNoSymlink($full, 'required file '.$relative);
        }

        $buildId = $this->readBuildId($stageDir);
        $routeCache = (string) config('updater.v2.frontend_route_cache_path', '.next/server/app');
        $routeCachePath = $stageDir.'/'.ltrim($routeCache, '/');

        if (! is_dir($routeCachePath)) {
            if (! @mkdir($routeCachePath, 0755, true) && ! is_dir($routeCachePath)) {
                throw new ControlPlaneException('Unable to create Full Route Cache path: '.$routeCache);
            }
        }

        $this->assertNodeOwnership($routeCachePath);
        $this->assertNodeTraversalChain($routeCachePath, $stageDir);

        return [
            'build_id' => $buildId,
            'required_files' => array_values(array_map('strval', $required)),
        ];
    }

    /**
     * Read coherent root and `.next/BUILD_ID` values; both must exist and match.
     *
     * @throws ControlPlaneException When either is missing or they disagree.
     */
    public function readBuildId(string $treeDir): string
    {
        $rootPath = rtrim($treeDir, '/').'/BUILD_ID';
        $nextPath = rtrim($treeDir, '/').'/.next/BUILD_ID';

        if (! is_file($rootPath) || is_link($rootPath)) {
            throw new ControlPlaneException('Tree is missing a non-symlink root BUILD_ID: '.$treeDir);
        }
        if (! is_file($nextPath) || is_link($nextPath)) {
            throw new ControlPlaneException('Tree is missing a non-symlink .next/BUILD_ID: '.$treeDir);
        }

        $root = trim((string) file_get_contents($rootPath));
        $next = trim((string) file_get_contents($nextPath));

        if ($root === '' || $next === '') {
            throw new ControlPlaneException('Tree BUILD_ID values must be non-empty: '.$treeDir);
        }
        if (! hash_equals($root, $next)) {
            throw new ControlPlaneException("Tree BUILD_ID mismatch (root={$root}, .next={$next}): {$treeDir}");
        }

        return $root;
    }

    /**
     * Require the Node Full Route Cache path to be owned by the configured Node
     * uid+gid with owner-write and no world-write. Production requires BOTH
     * UPDATER_V2_NODE_UID and UPDATER_V2_NODE_GID; testing/local may fall back to
     * the process euid/egid pair. There is no production bypass.
     *
     * @throws ControlPlaneException
     */
    public function assertNodeOwnership(string $path): void
    {
        if (! file_exists($path)) {
            throw new ControlPlaneException('Cannot assert ownership of missing path: '.$path);
        }

        $stat = @stat($path);
        if ($stat === false) {
            throw new ControlPlaneException('Unable to stat path for ownership check: '.$path);
        }

        $mode = $stat['mode'] & 0777;
        if (($mode & 0002) !== 0) {
            throw new ControlPlaneException('Path is world-writable (mode '.sprintf('%04o', $mode).'); refusing: '.$path);
        }

        [$expectedUid, $expectedGid] = $this->requiredNodeIdentity();

        if ((int) $stat['uid'] !== $expectedUid) {
            throw new ControlPlaneException('Path uid '.(int) $stat['uid'].' does not match required Node uid '.$expectedUid.': '.$path);
        }
        if ((int) $stat['gid'] !== $expectedGid) {
            throw new ControlPlaneException('Path gid '.(int) $stat['gid'].' does not match required Node gid '.$expectedGid.': '.$path);
        }
    }

    /**
     * Compute traverse/write permission for the configured Node identity across
     * every non-symlink directory from the frontend root through the route cache.
     * Uses owner bits when UID matches, group bits when GID matches (and UID does
     * not), otherwise other bits. A root-owned 0700 parent for a different Node
     * UID must fail.
     *
     * @throws ControlPlaneException
     */
    public function assertNodeTraversalChain(string $routeCachePath, string $frontendRoot): void
    {
        [$expectedUid, $expectedGid] = $this->requiredNodeIdentity();
        $frontendRoot = rtrim($frontendRoot, '/');
        $routeCachePath = rtrim($routeCachePath, '/');

        // Collect the chain from frontend root (inclusive) down through every
        // intermediate directory to the route cache (inclusive). The walk is
        // containment-checked: every path must be the root itself or a
        // descendant of the root (routeCache under frontendRoot).
        if ($routeCachePath !== $frontendRoot
            && ! str_starts_with($routeCachePath, $frontendRoot.'/')) {
            throw new ControlPlaneException(
                "Route cache path is not under the frontend root: {$routeCachePath} not in {$frontendRoot}",
            );
        }

        $chain = [];
        $current = $routeCachePath;
        $guard = 0;
        while ($current !== '' && $current !== '/' && $current !== '.' && $guard++ < 64) {
            array_unshift($chain, $current);
            if ($current === $frontendRoot) {
                break;
            }
            $parent = dirname($current);
            if ($parent === $current) {
                break;
            }
            // Containment: parent must still be the frontend root or a descendant.
            if ($parent !== $frontendRoot && ! str_starts_with($parent, $frontendRoot.'/')) {
                // Climbed above the frontend root without matching it — refuse.
                throw new ControlPlaneException(
                    "Parent traversal escaped the frontend root while walking from {$routeCachePath}: {$parent}",
                );
            }
            $current = $parent;
        }

        if ($chain === [] || $chain[0] !== $frontendRoot) {
            throw new ControlPlaneException(
                "Parent traversal chain does not begin at the frontend root: {$frontendRoot}",
            );
        }

        foreach ($chain as $dir) {
            if (is_link($dir)) {
                throw new ControlPlaneException('Parent path is a symlink (forbidden for Node ownership): '.$dir);
            }
            if (! is_dir($dir)) {
                throw new ControlPlaneException('Parent directory missing during Node traversal chain: '.$dir);
            }

            $stat = @stat($dir);
            if ($stat === false) {
                throw new ControlPlaneException('Unable to stat parent for Node traversal: '.$dir);
            }

            $mode = $stat['mode'] & 0777;
            $uidMatches = (int) $stat['uid'] === $expectedUid;
            $gidMatches = (int) $stat['gid'] === $expectedGid;

            // Effective permission bits for the configured Node identity.
            if ($uidMatches) {
                $effective = ($mode >> 6) & 07;
            } elseif ($gidMatches) {
                $effective = ($mode >> 3) & 07;
            } else {
                $effective = $mode & 07;
            }

            // Every parent needs traverse (execute). The route cache leaf also
            // needs write. We require write on the leaf specifically.
            $isLeaf = $dir === $routeCachePath;

            if (($effective & 01) === 0) {
                throw new ControlPlaneException(
                    'Parent directory not traversable by Node identity (mode '.sprintf('%04o', $mode).', uid '
                    .$stat['uid'].', gid '.$stat['gid'].'): '.$dir,
                );
            }

            if ($isLeaf && ($effective & 02) === 0) {
                throw new ControlPlaneException(
                    'Full Route Cache path not writable by Node identity (mode '.sprintf('%04o', $mode).'): '.$dir,
                );
            }
        }
    }

    /**
     * @return array{0: int, 1: int}
     */
    private function requiredNodeIdentity(): array
    {
        $configuredUid = config('updater.v2.node_uid');
        $configuredGid = config('updater.v2.node_gid');

        if ($configuredUid !== null && $configuredUid !== ''
            && $configuredGid !== null && $configuredGid !== '') {
            return [(int) $configuredUid, (int) $configuredGid];
        }

        if (! app()->environment('testing', 'local')) {
            if ($configuredUid === null || $configuredUid === '') {
                throw new ControlPlaneException('UPDATER_V2_NODE_UID must be configured in production for Node ownership of Full Route Cache paths.');
            }
            if ($configuredGid === null || $configuredGid === '') {
                throw new ControlPlaneException('UPDATER_V2_NODE_GID must be configured in production for Node ownership of Full Route Cache paths.');
            }
        }

        // Testing/local fallback: process euid/egid so ownership checks are self-consistent.
        $uid = function_exists('posix_geteuid') ? (int) posix_geteuid() : (int) getmyuid();
        $gid = function_exists('posix_getegid') ? (int) posix_getegid() : (int) getmygid();

        if ($configuredUid !== null && $configuredUid !== '') {
            $uid = (int) $configuredUid;
        }
        if ($configuredGid !== null && $configuredGid !== '') {
            $gid = (int) $configuredGid;
        }

        return [$uid, $gid];
    }

    /**
     * @throws ControlPlaneException When a symlink is found under the stage tree.
     */
    private function assertNoEscapingSymlinks(string $stageDir): void
    {
        $iterator = new \RecursiveIteratorIterator(
            new \RecursiveDirectoryIterator($stageDir, \FilesystemIterator::SKIP_DOTS),
            \RecursiveIteratorIterator::SELF_FIRST,
        );

        foreach ($iterator as $file) {
            $path = $file->getPathname();
            if (is_link($path)) {
                throw new ControlPlaneException('Staged frontend contains a symlink (forbidden): '.$path);
            }
        }
    }
}
