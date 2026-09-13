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
            $table->unsignedInteger('respondents_female')->nullable()->after('respondents_total');
            $table->unsignedInteger('edu_tidak_sekolah')->nullable()->after('respondents_female');
            $table->unsignedInteger('edu_sd')->nullable()->after('edu_tidak_sekolah');
            $table->unsignedInteger('edu_smp')->nullable()->after('edu_sd');
            $table->unsignedInteger('edu_sma_smk')->nullable()->after('edu_smp');
            $table->unsignedInteger('edu_d1')->nullable()->after('edu_sma_smk');
            $table->unsignedInteger('edu_d2')->nullable()->after('edu_d1');
            $table->unsignedInteger('edu_d3')->nullable()->after('edu_d2');
            $table->unsignedInteger('edu_d4')->nullable()->after('edu_d3');
            $table->unsignedInteger('edu_s1')->nullable()->after('edu_d4');
            $table->unsignedInteger('edu_s2')->nullable()->after('edu_s1');
            $table->unsignedInteger('edu_s3')->nullable()->after('edu_s2');
        });
    }

    public function down(): void
    {
        Schema::table('surveys', function (Blueprint $table): void {
            $table->dropColumn([
                'respondents_total',
                'respondents_male',
                'respondents_female',
                'edu_tidak_sekolah',
                'edu_sd',
                'edu_smp',
                'edu_sma_smk',
                'edu_d1',
                'edu_d2',
                'edu_d3',
                'edu_d4',
                'edu_s1',
                'edu_s2',
                'edu_s3',
            ]);
        });
    }
};
