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
        Schema::table('case_statistics', function (Blueprint $table) {
            $table->dropColumn('count');

            $table->unsignedInteger('sisa_bulan_lalu')->default(0)->after('classification');
            $table->unsignedInteger('perkara_masuk')->default(0)->after('sisa_bulan_lalu');
            $table->unsignedInteger('putus')->default(0)->after('perkara_masuk');
            $table->unsignedInteger('minutasi')->default(0)->after('putus');
            $table->unsignedInteger('belum_minutasi')->default(0)->after('minutasi');
            $table->unsignedInteger('sisa')->default(0)->after('belum_minutasi');

            $table->unique(['period', 'case_type', 'classification'], 'case_stats_unique');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('case_statistics', function (Blueprint $table) {
            $table->dropUnique('case_stats_unique');
            $table->dropColumn([
                'sisa_bulan_lalu',
                'perkara_masuk',
                'putus',
                'minutasi',
                'belum_minutasi',
                'sisa',
            ]);

            $table->unsignedInteger('count')->default(0)->after('classification');
        });
    }
};
