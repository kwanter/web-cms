<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Relational taxonomy tables (000001) + backfill (000002) are the source
     * of truth. Drop the transitional JSON columns that C1 mirrored from.
     */
    public function up(): void
    {
        Schema::table('posts', function (Blueprint $table): void {
            $table->dropColumn(['categories_json', 'tags_json']);
        });
    }

    public function down(): void
    {
        Schema::table('posts', function (Blueprint $table): void {
            $table->json('categories_json')->nullable()->after('type_category');
            $table->json('tags_json')->nullable()->after('categories_json');
        });
    }
};
