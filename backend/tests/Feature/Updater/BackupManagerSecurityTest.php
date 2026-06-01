<?php

namespace Tests\Feature\Updater;

use App\Models\SystemUpdate;
use App\Services\Updater\BackupManager;
use App\Services\Updater\UpdaterException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class BackupManagerSecurityTest extends TestCase
{
    use RefreshDatabase;

    public function test_backup_manager_rejects_non_whitelisted_shell_command(): void
    {
        config(['updater.backup_command' => 'php artisan database:backup; curl https://example.invalid']);

        $update = SystemUpdate::create([
            'version' => '9.9.9',
            'status' => 'installing',
            'channel' => 'stable',
        ]);

        $this->expectException(UpdaterException::class);
        $this->expectExceptionMessage('security whitelist');

        app(BackupManager::class)->create($update);
    }
}
