<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        // SQLite compatible approach: drop and recreate the table for media_type enum issue
        // Note: This is a destructive operation, but required for SQLite compatibility
        Schema::dropIfExists('post_media');

        Schema::create('post_media', function (Blueprint $table) {
            $table->id();
            $table->foreignId('post_id')->constrained()->cascadeOnDelete();
            $table->string('media_type')->default('image')->comment('image, video_upload, video_embed, attachment');
            $table->string('file_path');
            $table->string('original_name');
            $table->string('mime_type');
            $table->integer('size')->unsigned();
            $table->json('metadata')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        // Recreate table with original structure (simplified for SQLite)
        Schema::dropIfExists('post_media');

        Schema::create('post_media', function (Blueprint $table) {
            $table->id();
            $table->foreignId('post_id')->constrained()->cascadeOnDelete();
            $table->string('media_type')->default('image');
            $table->string('file_path');
            $table->string('original_name');
            $table->string('mime_type');
            $table->integer('size')->unsigned();
            $table->timestamps();
        });
    }
};
