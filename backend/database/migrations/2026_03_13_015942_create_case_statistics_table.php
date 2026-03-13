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
        Schema::create('case_statistics', function (Blueprint $table) {
            $table->id();
            $table->string('period');
            $table->enum('case_type', ['pidana', 'perdata']);
            $table->string('classification');
            $table->unsignedInteger('count')->default(0);
            $table->timestamps();

            $table->index(['period', 'case_type']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('case_statistics');
    }
};
