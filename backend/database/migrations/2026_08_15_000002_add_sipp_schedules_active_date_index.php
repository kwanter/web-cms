<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('sipp_schedules', function (Blueprint $table): void {
            $table->index(['is_active', 'hearing_date']);
        });
    }

    public function down(): void
    {
        Schema::table('sipp_schedules', function (Blueprint $table): void {
            $table->dropIndex(['is_active', 'hearing_date']);
        });
    }
};
