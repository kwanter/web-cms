<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Schedule registration lives in bootstrap/app.php withSchedule() so the
// cPanel proc_open fallback can gate database:backup. Do not re-register
// commands here — it duplicates runs.
