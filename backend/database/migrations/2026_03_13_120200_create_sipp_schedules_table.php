<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('sipp_schedules', function (Blueprint $table): void {
            $table->id();
            $table->string('external_id')->unique();
            $table->date('hearing_date')->nullable();
            $table->string('hearing_time')->nullable();
            $table->string('case_number');
            $table->string('agenda')->nullable();
            $table->string('courtroom')->nullable();
            $table->text('parties_summary')->nullable();
            $table->string('source_url');
            $table->json('raw_payload')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('sipp_schedules');
    }
};
