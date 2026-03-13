<?php

namespace App\Console\Commands;

use App\Models\VisitorEvent;
use App\Models\VisitorStat;
use Illuminate\Console\Command;

class RollupVisitorStats extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'visitors:rollup';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Aggregate visitor events into daily, weekly, monthly, and total counts.';

    /**
     * Execute the console command.
     */
    public function handle(): int
    {
        $today = today();

        $dailyCount = VisitorEvent::query()
            ->whereBetween('visited_at', [$today->copy()->startOfDay(), $today->copy()->endOfDay()])
            ->distinct('session_hash')
            ->count('session_hash');

        $weeklyCount = VisitorEvent::query()
            ->whereBetween('visited_at', [$today->copy()->startOfWeek(), $today->copy()->endOfWeek()])
            ->distinct('session_hash')
            ->count('session_hash');

        $monthlyCount = VisitorEvent::query()
            ->whereBetween('visited_at', [$today->copy()->startOfMonth(), $today->copy()->endOfMonth()])
            ->distinct('session_hash')
            ->count('session_hash');

        $totalCount = VisitorEvent::query()->distinct('session_hash')->count('session_hash');

        VisitorStat::query()->updateOrCreate(
            ['date' => $today->toDateString(), 'type' => 'daily'],
            ['count' => $dailyCount]
        );
        VisitorStat::query()->updateOrCreate(
            ['date' => $today->copy()->startOfWeek()->toDateString(), 'type' => 'weekly'],
            ['count' => $weeklyCount]
        );
        VisitorStat::query()->updateOrCreate(
            ['date' => $today->copy()->startOfMonth()->toDateString(), 'type' => 'monthly'],
            ['count' => $monthlyCount]
        );
        VisitorStat::query()->updateOrCreate(
            ['date' => null, 'type' => 'total'],
            ['count' => $totalCount]
        );

        $this->info('Visitor stats rolled up successfully.');

        return self::SUCCESS;
    }
}
