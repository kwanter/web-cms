<?php

use App\Support\Media\PdfReferenceIndexer;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Schema;

/**
 * Deploy-time backfill for the PDF reference index.
 *
 * cPanel hosts without a terminal run migrations through the browser
 * bootstrap runner, so the index cannot depend on an operator running
 * `media:index-pdf-references`. Without this, every embedded PDF would 404
 * after the 2026-11-20 release until someone could run the command.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('posts') || ! Schema::hasTable('post_pdf_references')) {
            return;
        }

        PdfReferenceIndexer::rebuildAll();
    }

    public function down(): void
    {
        // Derived data. The table is dropped by the create migration.
    }
};
