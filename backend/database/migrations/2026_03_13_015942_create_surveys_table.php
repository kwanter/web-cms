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
        Schema::create('surveys', function (Blueprint $table) {
            $table->id();
            $table->enum('survey_type', ['skm', 'ipk', 'spkp']);
            $table->string('period');
            $table->decimal('score', 5, 2)->nullable();
            $table->string('link_detail')->nullable();
            $table->text('summary')->nullable();
            $table->timestamps();

            $table->index(['survey_type', 'period']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('surveys');
    }
};
