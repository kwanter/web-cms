<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // collections.slug has both unique() and index() — the plain index is
        // redundant since the unique index covers exact-match lookups.
        Schema::table('collections', function (Blueprint $table): void {
            $table->dropIndex(['slug']);
        });

        // visitor_stats allows NULL date, so UNIQUE(date, type) does not
        // dedupe 'total' rows. A generated sentinel key restores uniqueness
        // without touching existing rows (works on MySQL 8 and SQLite).
        $seen = [];
        foreach (DB::table('visitor_stats')->orderBy('id')->get(['id', 'date', 'type']) as $row) {
            $key = ($row->date ?? '1970-01-01').'|'.$row->type;
            if (isset($seen[$key])) {
                DB::table('visitor_stats')->where('id', $row->id)->delete();
            } else {
                $seen[$key] = true;
            }
        }

        Schema::table('visitor_stats', function (Blueprint $table): void {
            $table->date('date_key')->virtualAs("IFNULL(date, '1970-01-01')");
            $table->unique(['date_key', 'type']);
        });
    }

    public function down(): void
    {
        Schema::table('visitor_stats', function (Blueprint $table): void {
            $table->dropUnique(['date_key', 'type']);
            $table->dropColumn('date_key');
        });

        Schema::table('collections', function (Blueprint $table): void {
            $table->index('slug');
        });
    }
};
