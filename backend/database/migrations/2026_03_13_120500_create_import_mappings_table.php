<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('import_mappings', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('import_run_id')->nullable()->constrained()->nullOnDelete();
            $table->string('source_type');
            $table->string('source_id');
            $table->string('entity_type');
            $table->unsignedBigInteger('entity_id')->nullable();
            $table->string('checksum')->nullable();
            $table->json('meta_json')->nullable();
            $table->timestamps();

            $table->unique(['source_type', 'source_id', 'entity_type']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('import_mappings');
    }
};
