<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

use Illuminate\Support\Facades\Schedule;

Schedule::command('media:purge-expired-trash')->dailyAt('03:00');
Schedule::command('integrations:sync-rss')->hourly();
Schedule::command('integrations:sync-sipp')->daily();
Schedule::command('integrations:sync-youtube')->daily();
