<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Statistics are reconciled against the SIPP source classification ID,
     * not the label: SIPP reuses labels across distinct classifications
     * (IDs 33/34), so the previous (period, case_type, classification)
     * unique index cannot identify a row. Legacy manual rows keep NULL and
     * stay preserved — NULLs are distinct in the new unique index — until a
     * validated complete snapshot reconciles their period.
     */
    public function up(): void
    {
        Schema::table('case_statistics', function (Blueprint $table) {
            $table->unsignedInteger('sipp_classification_id')->nullable()->after('classification');

            $table->dropUnique('case_stats_unique');
            $table->unique(['period', 'sipp_classification_id'], 'case_stats_period_sipp_id_unique');
        });
    }

    public function down(): void
    {
        Schema::table('case_statistics', function (Blueprint $table) {
            $table->dropUnique('case_stats_period_sipp_id_unique');
            $table->dropColumn('sipp_classification_id');

            // Fails if snapshot rows reintroduced duplicate labels within a
            // period/case_type; the forward migration is the supported path.
            $table->unique(['period', 'case_type', 'classification'], 'case_stats_unique');
        });
    }
};
