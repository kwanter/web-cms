<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Add the document-level PDF viewer toggle (spec
     * spec-feature-pdf-viewer-toggle §3.1 REQ-001). Posts and pages share the
     * table, so one column covers both. Default true keeps today's behavior
     * for every existing row. The marker backfill ships as a separate
     * migration (REQ-006, plan Ticket-008).
     */
    public function up(): void
    {
        Schema::table('posts', function (Blueprint $table) {
            $table->boolean('pdf_viewer_enabled')->default(true)->after('is_featured');
        });
    }

    public function down(): void
    {
        Schema::table('posts', function (Blueprint $table) {
            $table->dropColumn('pdf_viewer_enabled');
        });
    }
};
