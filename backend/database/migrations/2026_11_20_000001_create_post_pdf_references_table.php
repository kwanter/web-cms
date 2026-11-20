<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Recovery from a failed first attempt: DDL is not transactional on
        // MySQL, so a rejected foreign key can leave an empty table behind.
        Schema::dropIfExists('post_pdf_references');

        Schema::create('post_pdf_references', function (Blueprint $table): void {
            $table->id();
            // No foreign key: production's posts.id predates this migration and
            // is not guaranteed to be bigint unsigned (error 3780). The index
            // is sufficient for lookups; PostPdfReferenceObserver removes rows
            // on delete.
            $table->unsignedBigInteger('post_id');
            $table->string('path', 255);
            $table->timestamps();
            $table->unique(['post_id', 'path']);
            $table->index('post_id');
            $table->index('path');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('post_pdf_references');
    }
};
