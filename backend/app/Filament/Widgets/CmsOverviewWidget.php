<?php

namespace App\Filament\Widgets;

use App\Models\Application;
use App\Models\Post;
use App\Models\Survey;
use Filament\Widgets\StatsOverviewWidget as BaseWidget;
use Filament\Widgets\StatsOverviewWidget\Stat;

class CmsOverviewWidget extends BaseWidget
{
    protected function getStats(): array
    {
        return [
            Stat::make('Konten terbit', (string) Post::query()->where('status', 'published')->count())
                ->description('Posts dan pages publik'),
            Stat::make('Inovasi aktif', (string) Application::query()->where('is_active', true)->count())
                ->description('Homepage dan sidebar'),
            Stat::make('Survei tersedia', (string) Survey::query()->count())
                ->description('SKM, IPK, SPKP'),
        ];
    }
}
