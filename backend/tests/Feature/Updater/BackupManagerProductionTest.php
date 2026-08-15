<?php

namespace Tests\Feature\Updater;

use App\Models\SystemUpdate;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;
use WebCms\Updater\BackupManager;
use WebCms\Updater\UpdaterException;

class BackupManagerProductionTest extends TestCase
{
    use RefreshDatabase;

    public function test_production_requires_a_real_backup_command(): void
    {
        config(['updater.backup_command' => '']);
        $this->app->detectEnvironment(fn () => 'production');

        try {
            $update = SystemUpdate::query()->create([
                'version' => '1.0.0-test',
                'status' => 'pending',
            ]);

            $this->expectException(UpdaterException::class);
            $this->expectExceptionMessage('required in production');

            app(BackupManager::class)->create($update);
        } finally {
            $this->app->detectEnvironment(fn () => 'testing');
        }
    }

    public function test_local_environment_still_creates_marker_backup(): void
    {
        config(['updater.backup_command' => '']);
        $this->app->detectEnvironment(fn () => 'testing');

        $update = SystemUpdate::query()->create([
            'version' => '1.0.0-test',
            'status' => 'pending',
        ]);

        $path = app(BackupManager::class)->create($update);

        $this->assertFileExists($path.'/README.txt');
    }
}
