<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('surveys', function (Blueprint $table): void {
            $table->unsignedInteger('respondents_total')->nullable()->after('summary');
            $table->unsignedInteger('respondents_male')->nullable()->after('respondents_total');
            $table->unsignedInteger('respondents_female')->nullable()->after('respondents_male');
            $table->json('education')->nullable()->after('respondents_female');
        });
    }

    public function down(): void
    {
        Schema::table('surveys', function (Blueprint $table): void {
            $table->dropColumn(['respondents_total', 'respondents_male', 'respondents_female', 'education']);
        });
    }
};
