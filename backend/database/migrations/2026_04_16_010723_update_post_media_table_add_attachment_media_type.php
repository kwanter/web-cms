<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        // MySQL enum columns cannot be altered via Schema builder — use raw DDL
        // Skip for SQLite as it doesn't support ENUM syntax
        if (DB::getDriverName() === 'mysql') {
            DB::statement(
                "ALTER TABLE post_media MODIFY COLUMN media_type"
                . " ENUM('image', 'video_upload', 'video_embed', 'attachment') NOT NULL DEFAULT 'image'"
            );
        }
    }

    public function down(): void
    {
        // Only rollback on MySQL
        if (DB::getDriverName() === 'mysql') {
            DB::statement(
                "ALTER TABLE post_media MODIFY COLUMN media_type"
                . " ENUM('image', 'video_upload', 'video_embed') NOT NULL DEFAULT 'image'"
            );
        }
    }
};
