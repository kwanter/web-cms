<?php

namespace Tests\Feature\Updater;

use App\Models\SystemUpdate;
use App\Services\Updater\ReleaseInstaller;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use PharData;
use Tests\TestCase;

class CpanelReleaseInstallerTest extends TestCase
{
    use RefreshDatabase;

    public function test_cpanel_installer_copies_release_without_systemd_or_symlink_assumptions(): void
    {
        $root = storage_path('framework/testing/updater-cpanel');
        File::deleteDirectory($root);
        File::ensureDirectoryExists($root.'/live/backend/storage');
        File::ensureDirectoryExists($root.'/live/frontend');
        File::ensureDirectoryExists($root.'/package/backend');
        File::ensureDirectoryExists($root.'/package/frontend');

        file_put_contents($root.'/live/backend/.env', 'KEEP_ENV=1');
        file_put_contents($root.'/live/backend/storage/keep.txt', 'keep');
        file_put_contents($root.'/live/backend/old.php', 'old');
        file_put_contents($root.'/live/frontend/old.txt', 'old');
        file_put_contents($root.'/package/backend/new.php', 'new');
        file_put_contents($root.'/package/backend/.env', 'BAD_ENV=1');
        file_put_contents($root.'/package/backend/artisan', "#!/usr/bin/env php\n<?php exit(0);\n");
        file_put_contents($root.'/package/frontend/server.js', 'server');

        $tarPath = $root.'/release.tar';
        $gzPath = $tarPath.'.gz';
        @unlink($tarPath);
        @unlink($gzPath);
        $tar = new PharData($tarPath);
        $tar->buildFromDirectory($root.'/package');
        $tar->compress(\Phar::GZ);
        unset($tar);

        Http::fake(['*' => Http::response('ok', 200)]);

        config([
            'updater.enabled' => true,
            'updater.v2_enabled' => false,
            'updater.legacy_enabled' => true,
            'updater.smoke_base_url' => 'http://smoke.test',
            'updater.smoke_paths' => ['/ok'],
            'updater.backup_command' => '',
            'updater.driver' => 'cpanel',
            'updater.backend_path' => $root.'/live/backend',
            'updater.frontend_path' => $root.'/live/frontend',
            'updater.staging_path' => $root.'/staging',
            'updater.backup_path' => $root.'/backups',
            'updater.node_restart_command' => '',
        ]);

        $update = SystemUpdate::create(['version' => '9.9.9', 'status' => 'installing', 'channel' => 'stable']);

        app(ReleaseInstaller::class)->install($update, $gzPath);

        $this->assertFileExists($root.'/live/backend/new.php');
        $this->assertFileExists($root.'/live/frontend/server.js');
        $this->assertSame('KEEP_ENV=1', file_get_contents($root.'/live/backend/.env'));
        $this->assertSame('keep', file_get_contents($root.'/live/backend/storage/keep.txt'));
        $this->assertDirectoryExists($root.'/backups/'.$update->id);
        $this->assertTrue((bool) $update->fresh()->manifest['frontend_restart_required']);
    }
}
