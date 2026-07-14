<?php

declare(strict_types=1);

namespace Tests\Feature\Updater\V2;

use App\Services\Updater\V2\ControlPlaneException;
use App\Services\Updater\V2\ControlRoot;
use App\Services\Updater\V2\LayoutMap;
use App\Services\Updater\V2\PathValidator;
use Tests\TestCase;

class ControlRootTest extends TestCase
{
    private string $sandbox;

    private PathValidator $paths;

    protected function setUp(): void
    {
        parent::setUp();
        $this->paths = new PathValidator;
        $this->sandbox = sys_get_temp_dir().'/updater-v2-control-'.bin2hex(random_bytes(4));
        @mkdir($this->sandbox, 0700, true);
    }

    protected function tearDown(): void
    {
        $this->rmrf($this->sandbox);
        parent::tearDown();
    }

    public function test_ensure_creates_root_and_subdirs_with_mode_0700(): void
    {
        $root = new ControlRoot($this->sandbox.'/control', $this->paths);

        $root->ensure();

        $this->assertFileExists($this->sandbox.'/control/locks');
        $this->assertFileExists($this->sandbox.'/control/tokens');
        $this->assertFileExists($this->sandbox.'/control/journal');
        $this->assertSame('0700', $this->perms($this->sandbox.'/control'));
        $this->assertSame('0700', $this->perms($this->sandbox.'/control/recovery'));
    }

    public function test_resolve_succeeds_when_outside_protected_roots(): void
    {
        [$layout] = $this->layout();
        $control = $this->sandbox.'/control';

        (new ControlRoot($control, $this->paths))->ensure();

        $real = (new ControlRoot($control, $this->paths))->resolve($layout);

        $this->assertSame(realpath($control), $real);
    }

    public function test_resolve_fails_when_control_root_overlaps_live_backend(): void
    {
        [$layout, $backend] = $this->layout();
        $insideBackend = $backend.'/.control-attempt';

        @mkdir($insideBackend, 0700, true);

        $this->expectException(ControlPlaneException::class);
        (new ControlRoot($insideBackend, $this->paths))->resolve($layout);
    }

    public function test_resolve_fails_when_control_root_overlaps_laravel_storage(): void
    {
        [$layout] = $this->layout();
        $storage = $layout->storagePath();
        $insideStorage = $storage.'/.nested-control';
        @mkdir($insideStorage, 0700, true);

        $this->expectException(ControlPlaneException::class);
        (new ControlRoot($insideStorage, $this->paths))->resolve($layout);
    }

    public function test_resolve_fails_when_control_root_overlaps_public_disk_root(): void
    {
        [$layout] = $this->layout();
        $publicDisk = $layout->publicDiskRoot();
        @mkdir($publicDisk, 0700, true);

        $this->expectException(ControlPlaneException::class);
        (new ControlRoot($publicDisk, $this->paths))->resolve($layout);
    }

    public function test_resolve_fails_when_control_root_is_missing(): void
    {
        [$layout] = $this->layout();

        $this->expectException(ControlPlaneException::class);
        (new ControlRoot($this->sandbox.'/does-not-exist', $this->paths))->resolve($layout);
    }

    public function test_resolve_fails_when_not_configured(): void
    {
        [$layout] = $this->layout();

        $this->expectException(ControlPlaneException::class);
        (new ControlRoot('', $this->paths))->resolve($layout);
    }

    public function test_resolve_fails_when_control_root_is_a_symlink(): void
    {
        [$layout] = $this->layout();
        $real = $this->sandbox.'/real-control';
        $link = $this->sandbox.'/linked-control';
        @mkdir($real, 0700, true);

        if (@symlink($real, $link) === false) {
            $this->markTestSkipped('symlink creation unavailable on this host.');
        }

        $this->expectException(ControlPlaneException::class);
        (new ControlRoot($link, $this->paths))->resolve($layout);
    }

    public function test_resolve_tightens_permissive_mode_to_0700(): void
    {
        [$layout] = $this->layout();
        $control = $this->sandbox.'/lax';
        @mkdir($control, 0755, true);

        (new ControlRoot($control, $this->paths))->resolve($layout);

        $this->assertSame('0700', $this->perms($control));
    }

    public function test_assert_protected_fails_when_protected_root_lives_under_control_root(): void
    {
        [$layout] = $this->layout();
        $control = $this->sandbox.'/control';
        @mkdir($control, 0700, true);

        // Place a protected root (web) beneath the control root.
        $webUnderControl = $control.'/.trapped-web';
        @mkdir($webUnderControl, 0700, true);

        $paths = $this->paths;
        $trappedLayout = new LayoutMap(
            $layout->backendPath(),
            $layout->frontendPath(),
            $layout->publicDiskRoot(),
            $layout->storagePath(),
            $paths->normalize($webUnderControl),
            $paths,
        );

        $this->expectException(ControlPlaneException::class);
        (new ControlRoot($control, $paths))->resolve($trappedLayout);
    }

    public function test_resolve_rejects_relative_control_root(): void
    {
        [$layout] = $this->layout();

        $this->expectException(ControlPlaneException::class);
        (new ControlRoot('relative/control', $this->paths))->resolve($layout);
    }

    public function test_resolve_rejects_control_root_inside_updater_v2_namespace(): void
    {
        [$layout] = $this->layout();
        $namespace = $layout->updaterNamespace();
        $inside = $namespace.'/control-attempt';
        @mkdir($inside, 0700, true);

        $this->expectException(ControlPlaneException::class);
        (new ControlRoot($inside, $this->paths))->resolve($layout);
    }

    public function test_derived_paths_reject_traversal_operation_ids(): void
    {
        $control = $this->sandbox.'/control';
        (new ControlRoot($control, $this->paths))->ensure();
        $root = new ControlRoot($control, $this->paths);

        $this->expectException(ControlPlaneException::class);
        $root->tokenPath('../escape');
    }

    public function test_derived_paths_stay_inside_control_root(): void
    {
        $control = $this->sandbox.'/control';
        (new ControlRoot($control, $this->paths))->ensure();
        $root = new ControlRoot($control, $this->paths);

        $token = $root->tokenPath('op-safe');
        $journal = $root->operationJournalDir('op-safe');
        $recovery = $root->recoveryMarkerPath('op-safe');

        $this->assertStringStartsWith($this->paths->normalize($control).'/', $token);
        $this->assertStringStartsWith($this->paths->normalize($control).'/', $journal);
        $this->assertStringStartsWith($this->paths->normalize($control).'/', $recovery);
        $this->assertStringNotContainsString('..', $token);
    }

    public function test_resolve_rejects_symlinked_control_subdirectory(): void
    {
        [$layout] = $this->layout();
        $control = $this->sandbox.'/control';
        $escape = $this->sandbox.'/escape-target';
        @mkdir($control, 0700, true);
        @mkdir($escape, 0700, true);

        // Plant a symlink where the tokens/ subdirectory should be.
        if (@symlink($escape, $control.'/tokens') === false) {
            $this->markTestSkipped('symlink creation unavailable on this host.');
        }

        // ensure() creates remaining subdirs then assertEntriesSafe must fail.
        $this->expectException(ControlPlaneException::class);
        (new ControlRoot($control, $this->paths))->ensure();
    }

    public function test_resolve_rejects_symlinked_global_lock_file(): void
    {
        [$layout] = $this->layout();
        $control = $this->sandbox.'/control-lock';
        $escape = $this->sandbox.'/escape-lock-target';
        @mkdir($control.'/locks', 0700, true);
        @mkdir($escape, 0700, true);
        file_put_contents($escape.'/global.lock', 'x');

        if (@symlink($escape.'/global.lock', $control.'/locks/global.lock') === false) {
            $this->markTestSkipped('symlink creation unavailable on this host.');
        }

        // Create the other required subdirs so ensure only trips on the lock symlink.
        foreach (['inbox', 'tokens', 'journal', 'identities', 'recovery'] as $subdir) {
            @mkdir($control.'/'.$subdir, 0700, true);
        }

        $this->expectException(ControlPlaneException::class);
        (new ControlRoot($control, $this->paths))->ensure();
    }

    public function test_accessor_rejects_post_setup_symlink_swap_of_tokens_subdir(): void
    {
        $control = $this->sandbox.'/control-swap';
        $escape = $this->sandbox.'/escape-swap';
        (new ControlRoot($control, $this->paths))->ensure();
        @mkdir($escape, 0700, true);

        // After a successful ensure, replace tokens/ with a symlink out of the root.
        $tokens = $control.'/tokens';
        $this->rmrf($tokens);

        if (@symlink($escape, $tokens) === false) {
            $this->markTestSkipped('symlink creation unavailable on this host.');
        }

        $root = new ControlRoot($control, $this->paths);

        $this->expectException(ControlPlaneException::class);
        $root->tokenPath('op-after-swap');
    }

    public function test_accessor_rejects_post_setup_symlink_swap_of_journal_subdir(): void
    {
        $control = $this->sandbox.'/control-swap-journal';
        $escape = $this->sandbox.'/escape-swap-journal';
        (new ControlRoot($control, $this->paths))->ensure();
        @mkdir($escape, 0700, true);

        $journal = $control.'/journal';
        $this->rmrf($journal);

        if (@symlink($escape, $journal) === false) {
            $this->markTestSkipped('symlink creation unavailable on this host.');
        }

        $root = new ControlRoot($control, $this->paths);

        $this->expectException(ControlPlaneException::class);
        $root->operationJournalDir('op-after-swap');
    }

    public function test_operation_journal_dir_rejects_nested_op_directory_symlink_swap(): void
    {
        $control = $this->sandbox.'/control-nested-journal';
        $escape = $this->sandbox.'/escape-nested-op';
        (new ControlRoot($control, $this->paths))->ensure();
        @mkdir($escape, 0700, true);

        $root = new ControlRoot($control, $this->paths);
        $opDir = $root->operationJournalDir('op-nested');
        @mkdir($opDir, 0700, true);
        $this->assertDirectoryExists($opDir);

        // After the op directory exists, replace it with a symlink out of the journal root.
        $this->rmrf($opDir);

        if (@symlink($escape, $opDir) === false) {
            $this->markTestSkipped('symlink creation unavailable on this host.');
        }

        $this->expectException(ControlPlaneException::class);
        $root->operationJournalDir('op-nested');
    }

    /**
     * @return array{0:LayoutMap,1:string}
     */
    private function layout(): array
    {
        $backend = $this->sandbox.'/web-cms/backend';
        $frontend = $this->sandbox.'/web-cms/frontend';
        @mkdir($backend.'/public/storage', 0700, true);
        @mkdir($backend.'/storage', 0700, true);
        @mkdir($frontend, 0700, true);

        $paths = $this->paths;
        $map = new LayoutMap(
            $paths->normalize($backend),
            $paths->normalize($frontend),
            $paths->normalize($backend.'/public/storage'),
            $paths->normalize($backend.'/storage'),
            $paths->normalize($backend.'/public'),
            $paths,
        );

        return [$map, $paths->normalize($backend)];
    }

    private function perms(string $path): string
    {
        $perms = @fileperms($path);

        return $perms === false ? '0000' : sprintf('%04o', $perms & 0777);
    }

    private function rmrf(string $path): void
    {
        if (! is_dir($path)) {
            return;
        }

        if (is_link($path)) {
            @unlink($path);

            return;
        }

        $entries = scandir($path) ?: [];

        foreach ($entries as $entry) {
            if ($entry === '.' || $entry === '..') {
                continue;
            }

            $child = $path.'/'.$entry;
            is_dir($child) && ! is_link($child) ? $this->rmrf($child) : @unlink($child);
        }

        @rmdir($path);
    }
}
