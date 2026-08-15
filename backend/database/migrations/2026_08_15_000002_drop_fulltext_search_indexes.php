<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// ponytail: FULLTEXT search branch removed 2026-08-15 (LIKE-only, CI mysql-leg
// fix); indexes are dead weight. If search ever needs fulltext again, restore
// via down() plus the SearchController branch from git history (7e471f3^).
return new class extends Migration
{
    public function up(): void
    {
        if (! in_array(DB::getDriverName(), ['mysql', 'mariadb'])) {
            return;
        }

        // Existence-guarded: DDL is non-atomic (implicit commits), so a bare
        // DROP INDEX errors (MySQL 1091) forever after any partial failure.
        foreach (['posts' => 'posts_search_fulltext', 'applications' => 'applications_search_fulltext'] as $table => $index) {
            if ($this->hasIndex($table, $index)) {
                DB::statement("ALTER TABLE {$table} DROP INDEX {$index}");
            }
        }
    }

    public function down(): void
    {
        if (! in_array(DB::getDriverName(), ['mysql', 'mariadb'])) {
            return;
        }

        foreach (['posts' => 'posts_search_fulltext', 'applications' => 'applications_search_fulltext'] as $table => $index) {
            if (! $this->hasIndex($table, $index)) {
                DB::statement('ALTER TABLE '.$table.' ADD FULLTEXT INDEX '.$index.' '.match ($table) {
                    'posts' => '(title, excerpt, content)',
                    'applications' => '(name, description)',
                });
            }
        }
    }

    private function hasIndex(string $table, string $index): bool
    {
        return collect(Schema::getIndexes($table))->contains(fn (array $idx): bool => ($idx['name'] ?? '') === $index);
    }
};
