<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;

/**
 * Seed data moved to Database\Seeders\DefaultDataSeeder (A2).
 * This migration is a no-op; fresh installs seed via `composer setup`
 * (`db:seed --class=DefaultDataSeeder`), prod already has the rows.
 */
return new class extends Migration
{
    public function up(): void
    {
        // no-op — see DefaultDataSeeder
    }

    public function down(): void
    {
        // no-op — see DefaultDataSeeder
    }
};
