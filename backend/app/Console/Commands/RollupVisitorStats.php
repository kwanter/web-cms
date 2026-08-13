<?php

namespace App\Console\Commands;

use App\Services\Visitors\VisitorStatsService;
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
    public function handle(VisitorStatsService $visitors): int
    {
        $visitors->rollup();

        $this->info('Visitor stats rolled up successfully.');

        return self::SUCCESS;
    }
}
