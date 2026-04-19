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
        Schema::table('media_files', function (Blueprint $table) {
            $table->string('alt_text')->nullable()->after('path');
            $table->text('description')->nullable()->after('alt_text');
            $table->boolean('is_favorite')->default(false)->after('description');
            $table->timestamp('deleted_at')->nullable()->after('is_favorite');
            $table->timestamp('trash_expires_at')->nullable()->after('deleted_at');

            $table->index('deleted_at');
            $table->index('is_favorite');
            $table->index(['mime_type', 'deleted_at']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('media_files', function (Blueprint $table) {
            $table->dropIndex(['mime_type', 'deleted_at']);
            $table->dropIndex('is_favorite');
            $table->dropIndex('deleted_at');

            $table->dropColumn('trash_expires_at');
            $table->dropColumn('deleted_at');
            $table->dropColumn('is_favorite');
            $table->dropColumn('description');
            $table->dropColumn('alt_text');
        });
    }
};
