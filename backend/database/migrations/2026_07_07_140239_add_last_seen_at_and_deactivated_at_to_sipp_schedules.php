<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('sipp_schedules', function (Blueprint $table): void {
            // Tracks when a row was last returned by a confident SIPP fetch.
            // Nullable for existing rows that predate the rolling-sync reconciler.
            $table->timestamp('last_seen_at')->nullable()->after('is_active');

            // Set when reconciliation marks the row inactive so stale transitions
            // stay auditable. null = row never explicitly deactivated.
            $table->timestamp('deactivated_at')->nullable()->after('last_seen_at');
        });
    }

    public function down(): void
    {
        Schema::table('sipp_schedules', function (Blueprint $table): void {
            $table->dropColumn(['last_seen_at', 'deactivated_at']);
        });
    }
};
