<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('posts', function (Blueprint $table) {
            $table->index(['post_type', 'status', 'published_at'], 'posts_type_status_published_idx');
            $table->dropIndex('posts_post_type_status_index');
        });
    }

    public function down(): void
    {
        Schema::table('posts', function (Blueprint $table) {
            $table->index(['post_type', 'status']);
            $table->dropIndex('posts_type_status_published_idx');
        });
    }
};
