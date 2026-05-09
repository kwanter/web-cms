<?php

use Illuminate\Support\Facades\DB;

require __DIR__.'/vendor/autoload.php';

$app = require_once __DIR__.'/bootstrap/app.php';

$columns = DB::select('SHOW COLUMNS FROM post_media');

echo "PostMedia Table Columns:\n";
echo str_repeat('-', 40)."\n";
foreach ($columns as $column) {
    echo "- {$column->Field} ({$column->Type})\n";
}
