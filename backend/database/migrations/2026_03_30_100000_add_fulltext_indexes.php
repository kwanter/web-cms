<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (! in_array(DB::getDriverName(), ['mysql', 'mariadb'])) {
            return;
        }

        DB::statement('ALTER TABLE posts ADD FULLTEXT INDEX posts_search_fulltext (title, excerpt, content)');
        DB::statement('ALTER TABLE applications ADD FULLTEXT INDEX applications_search_fulltext (name, description)');
    }

    public function down(): void
    {
        if (! in_array(DB::getDriverName(), ['mysql', 'mariadb'])) {
            return;
        }

        DB::statement('ALTER TABLE posts DROP INDEX posts_search_fulltext');
        DB::statement('ALTER TABLE applications DROP INDEX applications_search_fulltext');
    }
};
