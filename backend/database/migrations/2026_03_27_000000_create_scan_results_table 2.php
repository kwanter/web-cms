<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('scan_results', function (Blueprint $table): void {
            $table->id();
            $table->uuid('scan_id')->unique();
            $table->string('scan_type', 50)->index();
            $table->string('status', 20)->default('pending');
            $table->string('severity', 20)->nullable();
            $table->json('findings')->nullable();
            $table->json('metadata')->nullable();
            $table->integer('execution_time_ms')->nullable();
            $table->timestamp('started_at')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->string('triggered_by', 100)->nullable();
            $table->text('error_message')->nullable();
            $table->timestamps();

            $table->index(['scan_type', 'status']);
            $table->index(['severity', 'created_at']);
            $table->index('created_at');
        });

        Schema::create('scan_findings', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('scan_result_id')->constrained('scan_results')->cascadeOnDelete();
            $table->string('finding_id', 100)->unique();
            $table->string('category', 50)->index();
            $table->string('severity', 20)->index();
            $table->string('title');
            $table->text('description')->nullable();
            $table->string('file_path')->nullable();
            $table->integer('line_number')->nullable();
            $table->integer('column_number')->nullable();
            $table->text('evidence')->nullable();
            $table->text('recommendation')->nullable();
            $table->json('references')->nullable();
            $table->json('metadata')->nullable();
            $table->boolean('is_resolved')->default(false);
            $table->timestamp('resolved_at')->nullable();
            $table->string('resolved_by', 100)->nullable();
            $table->timestamps();

            $table->index(['severity', 'is_resolved']);
            $table->index(['category', 'severity']);
            $table->index('file_path');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('scan_findings');
        Schema::dropIfExists('scan_results');
    }
};
