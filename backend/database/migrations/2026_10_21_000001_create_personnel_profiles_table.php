<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('personnel_profiles', function (Blueprint $table): void {
            $table->id();
            $table->enum('category', ['role_model', 'change_agent']);
            $table->string('name');
            $table->string('position');
            $table->string('period', 100);
            $table->string('photo_path');
            $table->unsignedInteger('sort_order')->default(0);
            $table->boolean('is_active')->default(false);
            $table->unsignedTinyInteger('active_role_model')->nullable()
                ->virtualAs("CASE WHEN category = 'role_model' AND is_active = 1 THEN 1 ELSE NULL END")
                ->unique();
            $table->timestamps();
            $table->index(['is_active', 'sort_order']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('personnel_profiles');
    }
};
