<?php

namespace App\Filament\Widgets;

use App\Models\IntegrationRun;
use Filament\Widgets\StatsOverviewWidget as BaseWidget;
use Filament\Widgets\StatsOverviewWidget\Stat;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\File;

class IntegrationHealthWidget extends BaseWidget
{
    protected function getStats(): array
    {
        $rss = IntegrationRun::query()->latestFor('rss')->first();
        $youtube = IntegrationRun::query()->latestFor('youtube')->first();
        $sipp = IntegrationRun::query()->latestFor('sipp')->first();
        $latestBackup = collect(File::files(storage_path('app/backups')))
            ->sortByDesc(fn ($file) => $file->getMTime())
            ->first();

        return [
            Stat::make('RSS terakhir', $rss?->finished_at?->diffForHumans() ?? 'Belum pernah')
                ->description($rss?->status ? "Status: {$rss->status}" : 'Menunggu sinkronisasi'),
            Stat::make('YouTube terakhir', $youtube?->finished_at?->diffForHumans() ?? 'Belum pernah')
                ->description($youtube?->status ? "Status: {$youtube->status}" : 'Menunggu sinkronisasi'),
            Stat::make('SIPP terakhir', $sipp?->finished_at?->diffForHumans() ?? 'Belum pernah')
                ->description($sipp?->status ? "Status: {$sipp->status}" : 'Menunggu sinkronisasi'),
            Stat::make('Backup terakhir', $latestBackup ? Carbon::createFromTimestamp($latestBackup->getMTime())->diffForHumans() : 'Belum ada')
                ->description($latestBackup?->getFilename() ?? 'Jalankan database:backup'),
        ];
    }
}
