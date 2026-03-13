<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('youtube_items', function (Blueprint $table): void {
            $table->id();
            $table->string('source_name')->nullable();
            $table->string('source_url');
            $table->string('video_id')->unique();
            $table->string('title');
            $table->string('watch_url');
            $table->string('embed_url');
            $table->string('thumbnail_url')->nullable();
            $table->text('summary')->nullable();
            $table->timestamp('published_at')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('youtube_items');
    }
};
