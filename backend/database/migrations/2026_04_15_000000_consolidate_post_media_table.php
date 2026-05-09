<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('post_media')) {
            Schema::create('post_media', function (Blueprint $table): void {
                $table->id();
                $table->foreignId('post_id')->constrained()->cascadeOnDelete();
                $table->string('media_type')->default('image')->comment('image, video_upload, video_embed, attachment');
                $table->string('original_name')->nullable();
                $table->string('title')->nullable();
                $table->string('file_path')->nullable();
                $table->string('disk')->default('public');
                $table->string('embed_url')->nullable();
                $table->string('caption')->nullable();
                $table->string('alt_text')->nullable();
                $table->string('mime_type')->nullable();
                $table->unsignedBigInteger('size')->nullable();
                $table->unsignedInteger('sort_order')->default(0);
                $table->boolean('sync_to_gallery')->default(true);
                $table->json('metadata')->nullable();
                $table->boolean('is_active')->default(true);
                $table->timestamps();
            });
        } else {
            // Add missing columns to existing table safely (no data loss)
            if (! Schema::hasColumn('post_media', 'original_name')) {
                Schema::table('post_media', function (Blueprint $table): void {
                    $table->string('original_name')->nullable()->after('media_type');
                });
            }
            if (! Schema::hasColumn('post_media', 'sync_to_gallery')) {
                Schema::table('post_media', function (Blueprint $table): void {
                    $table->boolean('sync_to_gallery')->default(true)->after('sort_order');
                });
            }
            if (! Schema::hasColumn('post_media', 'metadata')) {
                Schema::table('post_media', function (Blueprint $table): void {
                    $table->json('metadata')->nullable()->after('sync_to_gallery');
                });
            }
            if (! Schema::hasColumn('post_media', 'is_active')) {
                Schema::table('post_media', function (Blueprint $table): void {
                    $table->boolean('is_active')->default(true)->after('metadata');
                });
            }
            // Extend ENUM for MySQL
            if (DB::getDriverName() === 'mysql') {
                DB::statement(
                    'ALTER TABLE post_media '
                    .'MODIFY COLUMN media_type '
                    ."ENUM('image','video_upload','video_embed','attachment') "
                    ."NOT NULL DEFAULT 'image' "
                    ."COMMENT 'image, video_upload, video_embed, attachment'"
                );
            }
        }
    }

    public function down(): void
    {
        // Only drop if we created the table from scratch
        if (Schema::hasColumn('post_media', 'is_active')
            && Schema::hasColumn('post_media', 'metadata')
            && Schema::hasColumn('post_media', 'sync_to_gallery')) {
            Schema::dropIfExists('post_media');
        }
    }
};
