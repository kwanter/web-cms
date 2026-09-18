<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        $dupes = DB::table('surveys')
            ->select('survey_type', 'period', DB::raw('COUNT(*) as aggregate'))
            ->groupBy('survey_type', 'period')
            ->having('aggregate', '>', 1)
            ->get();

        if ($dupes->isNotEmpty()) {
            $list = $dupes->map(fn ($row) => $row->survey_type.'/'.$row->period)->implode(', ');
            throw new RuntimeException('Cannot add unique key to surveys: duplicate rows exist for: '.$list.'. Dedupe before deploying.');
        }

        Schema::table('surveys', function (Blueprint $table): void {
            $table->dropIndex(['survey_type', 'period']);
            $table->unique(['survey_type', 'period']);
        });
    }

    public function down(): void
    {
        Schema::table('surveys', function (Blueprint $table): void {
            $table->dropUnique(['survey_type', 'period']);
            $table->index(['survey_type', 'period']);
        });
    }
};
