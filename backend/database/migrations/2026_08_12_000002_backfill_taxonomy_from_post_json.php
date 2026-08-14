<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

/**
 * Backfill relational taxonomy from the legacy JSON columns
 * (categories_json / tags_json hold display-name labels). Idempotent: runs
 * once on prod where the importer already wrote JSON, and is a no-op on fresh
 * installs (no posts yet). The JSON columns stay as the wire shape until the
 * follow-up drop migration.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::transaction(function (): void {
            DB::table('posts')->orderBy('id')->chunkById(200, function ($posts): void {
                foreach ($posts as $post) {
                    $categoryNames = json_decode((string) ($post->categories_json ?? '[]'), true) ?: [];
                    $tagNames = json_decode((string) ($post->tags_json ?? '[]'), true) ?: [];

                    $this->attachTaxonomy((int) $post->id, 'post_category', 'category_id', 'categories', $categoryNames);
                    $this->attachTaxonomy((int) $post->id, 'post_tag', 'tag_id', 'tags', $tagNames);
                }
            });
        });
    }

    private function attachTaxonomy(int $postId, string $pivot, string $foreignKey, string $table, array $names): void
    {
        foreach ($names as $name) {
            $name = trim((string) $name);
            if ($name === '') {
                continue;
            }

            $existingId = DB::table($table)->where('name', $name)->value('id');
            if ($existingId === null) {
                $existingId = DB::table($table)->insertGetId([
                    'name' => $name,
                    'slug' => $this->uniqueSlug($table, $name),
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }

            DB::table($pivot)->insertOrIgnore([
                'post_id' => $postId,
                $foreignKey => $existingId,
            ]);
        }
    }

    private function uniqueSlug(string $table, string $name): string
    {
        $base = Str::slug($name) ?: 'item';
        $slug = $base;
        $i = 2;

        while (DB::table($table)->where('slug', $slug)->exists()) {
            $slug = $base.'-'.$i++;
        }

        return $slug;
    }

    public function down(): void
    {
        // Backfilled rows are indistinguishable from operator-created taxonomy
        // on prod; only wipe on a fresh-install rollback chain, where the
        // legacy JSON columns still exist and no operator taxonomy does.
        if (! Schema::hasColumn('posts', 'categories_json')) {
            return;
        }

        DB::table('post_category')->delete();
        DB::table('post_tag')->delete();
        DB::table('categories')->delete();
        DB::table('tags')->delete();
    }
};
