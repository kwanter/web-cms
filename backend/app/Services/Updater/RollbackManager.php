<?php

namespace App\Services\Updater;

use App\Models\SystemUpdate;
use Symfony\Component\Process\Process;

class RollbackManager
{
    public function rollback(?string $version = null): void
    {
        $target = $version ?: SystemUpdate::query()->where('status', 'completed')->latest('id')->skip(1)->value('version');
        if (! $target) {
            throw new UpdaterException('No rollback target found.');
        }
        $base = rtrim((string) config('updater.base_path'), '/');
        foreach (['backend', 'frontend'] as $app) {
            $release = "{$base}/{$app}/releases/{$target}";
            if (! is_dir($release)) {
                throw new UpdaterException("Rollback release missing: {$release}");
            }
            (new Process(['ln', '-sfn', $release, "{$base}/{$app}/current"]))->mustRun();
        }
        $service = (string) config('updater.frontend_service');
        if ($service !== '') {
            (new Process(['systemctl', 'restart', $service]))->mustRun();
        }
    }
}
