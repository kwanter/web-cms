<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('gallery_items', function (Blueprint $table): void {
            $table->foreignId('media_file_id')
                ->nullable()
                ->after('id')
                ->constrained('media_files')
                ->nullOnDelete();

            $table->softDeletes();
            $table->timestamp('trash_expires_at')->nullable()->after('deleted_at');
        });
    }

    public function down(): void
    {
        Schema::table('gallery_items', function (Blueprint $table): void {
            $table->dropForeign(['media_file_id']);
            $table->dropColumn(['media_file_id', 'deleted_at', 'trash_expires_at']);
        });
    }
};
