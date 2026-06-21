<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        $driver = Schema::getConnection()->getDriverName();

        if ($driver === 'sqlite') {
            // SQLite enums are CHECK constraints stored as strings; not enforced strictly.
            // No column modification needed.
            return;
        }

        // MySQL: drop unique, alter enum, re-add unique.
        Schema::table('visitor_stats', function (Blueprint $table) {
            $table->dropUnique('visitor_stats_date_type_unique');
        });

        DB::statement("ALTER TABLE visitor_stats MODIFY COLUMN type ENUM('daily', 'weekly', 'monthly', 'yearly', 'total') NOT NULL");

        Schema::table('visitor_stats', function (Blueprint $table) {
            $table->unique(['date', 'type']);
        });
    }

    public function down(): void
    {
        $driver = Schema::getConnection()->getDriverName();

        if ($driver === 'sqlite') {
            return;
        }

        Schema::table('visitor_stats', function (Blueprint $table) {
            $table->dropUnique('visitor_stats_date_type_unique');
        });

        DB::statement("ALTER TABLE visitor_stats MODIFY COLUMN type ENUM('daily', 'weekly', 'monthly', 'total') NOT NULL");

        Schema::table('visitor_stats', function (Blueprint $table) {
            $table->unique(['date', 'type']);
        });
    }
};
