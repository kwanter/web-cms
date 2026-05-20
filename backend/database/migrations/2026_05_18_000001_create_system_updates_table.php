<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('system_updates', function (Blueprint $table): void {
            $table->id();
            $table->string('version')->nullable();
            $table->string('from_version')->nullable();
            $table->string('git_sha')->nullable();
            $table->string('status')->index();
            $table->string('channel')->default('stable');
            $table->string('release_url')->nullable();
            $table->string('artifact_path')->nullable();
            $table->string('checksum')->nullable();
            $table->string('backup_path')->nullable();
            $table->foreignId('started_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('started_at')->nullable();
            $table->timestamp('finished_at')->nullable();
            $table->json('logs')->nullable();
            $table->json('manifest')->nullable();
            $table->text('error')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('system_updates');
    }
};
