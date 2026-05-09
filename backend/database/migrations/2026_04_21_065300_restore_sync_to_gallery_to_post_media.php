<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('post_media') && ! Schema::hasColumn('post_media', 'sync_to_gallery')) {
            Schema::table('post_media', function (Blueprint $table) {
                $table->boolean('sync_to_gallery')->default(true)->after('sort_order');
            });
        }
    }

    public function down(): void
    {
        Schema::table('post_media', function (Blueprint $table) {
            $table->dropColumn('sync_to_gallery');
        });
    }
};
