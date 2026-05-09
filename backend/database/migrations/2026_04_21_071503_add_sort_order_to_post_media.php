<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('post_media') && ! Schema::hasColumn('post_media', 'sort_order')) {
            Schema::table('post_media', function (Blueprint $table) {
                $table->unsignedInteger('sort_order')->default(0)->after('size');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('post_media', 'sort_order')) {
            Schema::table('post_media', function (Blueprint $table) {
                $table->dropColumn('sort_order');
            });
        }
    }
};
