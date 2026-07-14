<?php

declare(strict_types=1);

namespace Tests\Feature\Updater\V2\Concerns;

use App\Models\SystemUpdate;
use App\Services\Updater\V2\AtomicFile;
use App\Services\Updater\V2\ControlRoot;
use App\Services\Updater\V2\DirectoryIdentity;
use App\Services\Updater\V2\FaultInjection;
use App\Services\Updater\V2\FrontendOperationService;
use App\Services\Updater\V2\FrontendStageValidator;
use App\Services\Updater\V2\Journal;
use App\Services\Updater\V2\LayoutMap;
use App\Services\Updater\V2\LivenessProbe;
use App\Services\Updater\V2\PathValidator;
use App\Services\Updater\V2\RecoveryMarker;
use App\Services\Updater\V2\StartVerifier;
use Illuminate\Support\Facades\File;
use PharData;

/**
 * Shared sandbox fixture for V2 facade tests. Tests exercise only the public
 * FrontendOperationService operations plus FaultInjection — no subclass or
 * reflection wrapper may expose mutation internals.
 */
trait HasV2FrontendSandbox
{
    protected string $sandbox;

    protected string $control;

    protected string $liveFrontend;

    protected string $liveBackend;

    protected PathValidator $paths;

    protected function setUpSandbox(string $tag): void
    {
        FaultInjection::reset();

        $this->sandbox = sys_get_temp_dir().'/updater-v2-'.$tag.'-'.bin2hex(random_bytes(4));
        $this->rmrf($this->sandbox);
        @mkdir($this->sandbox, 0700, true);
        $this->paths = new PathValidator;

        $this->liveBackend = $this->sandbox.'/public_html/src';
        $this->liveFrontend = $this->sandbox.'/public_html/frontend';
        $this->control = $this->sandbox.'/control';

        File::ensureDirectoryExists($this->liveBackend.'/storage/framework');
        File::ensureDirectoryExists($this->liveBackend.'/bootstrap/cache');
        File::ensureDirectoryExists($this->liveBackend.'/vendor');
        file_put_contents($this->liveBackend.'/artisan', <<<'PHP'
#!/usr/bin/env php
<?php
$action = $argv[1] ?? '';
$down = __DIR__.'/storage/framework/down';
if ($action === 'down') {
    file_put_contents($down, 'down');
} elseif ($action === 'up') {
    @unlink($down);
}
PHP);
        file_put_contents($this->liveBackend.'/vendor/autoload.php', '<?php');
        file_put_contents($this->liveBackend.'/.env', 'APP_KEY=test');
        File::ensureDirectoryExists($this->sandbox.'/public_html/storage');
        File::ensureDirectoryExists($this->liveFrontend.'/.next/server/app');
        file_put_contents($this->sandbox.'/public_html/index.php', "<?php require __DIR__.'/src/vendor/autoload.php';\n");
        $this->seedLiveBuild('live-build-aaa');

        config([
            'updater.enabled' => true,
            'updater.driver' => 'cpanel',
            'updater.v2_enabled' => true,
            'updater.control_root' => $this->control,
            'updater.backend_path' => $this->liveBackend,
            'updater.frontend_path' => $this->liveFrontend,
            'updater.mutation_lock' => 'system-update',
            'updater.mutation_lock_lease_seconds' => 1800,
            'updater.mutation_lock_block_seconds' => 1,
            'updater.v2.release_root' => $this->sandbox.'/releases',
            'updater.v2.required_protocol' => 2,
            'updater.v2.liveness_url' => null,
            'updater.v2.backend_probe_skip_remote' => true,
            'updater.v2.verify_skip_remote' => true,
            'updater.v2.dispatch_lock' => 'system-update-dispatch',
            'updater.v2.cache_lock' => 'system-update-v2',
            'updater.v2.frontend_required_files' => ['package.json', 'BUILD_ID', '.next/BUILD_ID', 'server.js'],
            'filesystems.disks.public.root' => $this->sandbox.'/public_html/storage',
        ]);

        (new ControlRoot($this->control))->ensure();
    }

    protected function tearDownSandbox(): void
    {
        FaultInjection::reset();
        $this->rmrf($this->sandbox);
    }

    protected function seedLiveBuild(string $buildId): void
    {
        file_put_contents($this->liveFrontend.'/BUILD_ID', $buildId);
        file_put_contents($this->liveFrontend.'/.next/BUILD_ID', $buildId);
        file_put_contents($this->liveFrontend.'/package.json', '{"name":"live"}');
        file_put_contents($this->liveFrontend.'/server.js', 'live');
        file_put_contents($this->liveFrontend.'/keep-live.txt', 'live-content');
    }

    protected function makeOps(): FrontendOperationService
    {
        $paths = new PathValidator;
        $root = new ControlRoot($this->control, $paths);
        $layout = new LayoutMap(
            $this->liveBackend,
            $this->liveFrontend,
            $this->sandbox.'/public_html/storage',
            $this->liveBackend.'/storage',
            $this->sandbox.'/public_html',
            $paths,
            $this->sandbox.'/releases',
        );
        $files = new AtomicFile;
        $journal = new Journal($root, $files);
        $identities = new DirectoryIdentity($files);
        $validator = new FrontendStageValidator($paths);

        return new FrontendOperationService(
            $root,
            $layout,
            $journal,
            new RecoveryMarker($root, $files),
            $validator,
            $identities,
            new LivenessProbe,
            new StartVerifier(new LivenessProbe, $validator),
            $paths,
        );
    }

    protected function controlRoot(): ControlRoot
    {
        return new ControlRoot($this->control, $this->paths);
    }

    /**
     * @param  array<string, mixed>  $manifest
     */
    protected function makeUpdate(array $manifest = [], string $status = 'staging_frontend', ?string $checksum = null): SystemUpdate
    {
        return SystemUpdate::create([
            'version' => (string) ($manifest['version'] ?? '6.0.0'),
            'from_version' => '1.0.0',
            'status' => $status,
            'channel' => 'stable',
            'manifest' => array_merge([
                'package_kind' => 'combined',
                'requires_updater_protocol' => 2,
                'version' => '6.0.0',
                'frontend' => [
                    'commit' => str_repeat('a', 40),
                    'checksum' => str_repeat('b', 64),
                    'build_id' => 'frontend-fixture',
                    'inventory' => ['package.json'],
                ],
                'backend' => [
                    'commit' => str_repeat('b', 40),
                    'checksum' => hash('sha256', "F\0vendor/autoload.php\0".hash('sha256', '<?php')."\n"),
                    'source_version' => '1.0.0',
                    'migrates' => false,
                    'rollback_safe' => true,
                    'inventory' => ['vendor/autoload.php'],
                ],
            ], $manifest),
            'checksum' => $checksum ?? ('c-'.bin2hex(random_bytes(2))),
            'started_at' => now(),
        ]);
    }

    protected function buildArtifact(string $buildId, string $checksumSeed = ''): string
    {
        $pkg = $this->sandbox.'/pkg-'.bin2hex(random_bytes(2));
        File::ensureDirectoryExists($pkg.'/frontend/.next/server/app');
        file_put_contents($pkg.'/frontend/BUILD_ID', $buildId);
        file_put_contents($pkg.'/frontend/.next/BUILD_ID', $buildId);
        file_put_contents($pkg.'/frontend/package.json', '{"name":"staged"}');
        file_put_contents($pkg.'/frontend/server.js', 'staged');
        file_put_contents($pkg.'/frontend/staged-only.txt', 'from-stage');
        File::ensureDirectoryExists($pkg.'/backend/storage/framework');
        File::ensureDirectoryExists($pkg.'/backend/bootstrap/cache');
        File::ensureDirectoryExists($pkg.'/backend/vendor');
        file_put_contents($pkg.'/backend/artisan', <<<'PHP'
#!/usr/bin/env php
<?php
$action = $argv[1] ?? '';
$down = __DIR__.'/storage/framework/down';
if ($action === 'down') {
    file_put_contents($down, 'down');
} elseif ($action === 'up') {
    @unlink($down);
}
PHP);
        file_put_contents($pkg.'/backend/vendor/autoload.php', '<?php');
        $tar = $this->sandbox.'/r-'.bin2hex(random_bytes(2)).'.tar';
        $gz = $tar.'.gz';
        @unlink($tar);
        @unlink($gz);
        $p = new PharData($tar);
        $p->buildFromDirectory($pkg);
        $p->compress(\Phar::GZ);
        unset($p);
        @unlink($tar);

        return $gz;
    }

    protected function rmrf(string $path): void
    {
        if (! is_dir($path) && ! is_link($path)) {
            @unlink($path);

            return;
        }
        if (is_link($path)) {
            @unlink($path);

            return;
        }
        foreach (scandir($path) ?: [] as $e) {
            if ($e === '.' || $e === '..') {
                continue;
            }
            $c = $path.'/'.$e;
            is_dir($c) && ! is_link($c) ? $this->rmrf($c) : @unlink($c);
        }
        @rmdir($path);
    }
}
