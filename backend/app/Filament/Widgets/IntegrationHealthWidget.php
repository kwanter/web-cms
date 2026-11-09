<?php

namespace App\Filament\Widgets;

use App\Console\Commands\BackupDatabase;
use App\Models\IntegrationRun;
use Filament\Widgets\StatsOverviewWidget as BaseWidget;
use Filament\Widgets\StatsOverviewWidget\Stat;
use Illuminate\Support\Carbon;

class IntegrationHealthWidget extends BaseWidget
{
    protected function getStats(): array
    {
        $rss = IntegrationRun::query()->latestFor('rss')->first();
        $youtube = IntegrationRun::query()->latestFor('youtube')->first();
        $sipp = IntegrationRun::query()->latestFor('sipp')->first();
        $backup = $this->backupLastRun();

        return [
            Stat::make('RSS terakhir', $rss?->finished_at?->diffForHumans() ?? 'Belum pernah')
                ->description($rss?->status ? "Status: {$rss->status->value}" : 'Menunggu sinkronisasi'),
            Stat::make('YouTube terakhir', $youtube?->finished_at?->diffForHumans() ?? 'Belum pernah')
                ->description($youtube?->status ? "Status: {$youtube->status->value}" : 'Menunggu sinkronisasi'),
            Stat::make('SIPP terakhir', $sipp?->finished_at?->diffForHumans() ?? 'Belum pernah')
                ->description($sipp?->status ? "Status: {$sipp->status->value}" : 'Menunggu sinkronisasi'),
            Stat::make('Backup terakhir', $backup['label'])
                ->description($backup['description']),
        ];
    }

    /**
     * @return array{label: string, description: string}
     */
    private function backupLastRun(): array
    {
        $marker = BackupDatabase::lastRunPath();
        if (! is_readable($marker)) {
            return ['label' => 'Belum pernah', 'description' => 'belum pernah berjalan'];
        }

        $run = json_decode((string) file_get_contents($marker), true);
        if (! is_array($run) || ($run['status'] ?? '') === '' || ($run['finished_at'] ?? '') === '') {
            return ['label' => 'Belum pernah', 'description' => 'belum pernah berjalan'];
        }

        return [
            'label' => Carbon::parse($run['finished_at'])->diffForHumans(),
            'description' => "Status: {$run['status']}",
        ];
    }
}
