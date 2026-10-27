<?php

declare(strict_types=1);

namespace Tests\Feature;

use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class HomepageSlideMysqlForeignKeyTest extends TestCase
{
    #[DataProvider('parentKeyVariants')]
    public function test_migration_matches_parent_key_and_detaches_on_delete(bool $unsigned): void
    {
        $original = DB::getDefaultConnection();
        $connection = 'slider_fk_regression';
        $config = config('database.connections.'.$original);
        $config['prefix'] = 'slider_fk_'.bin2hex(random_bytes(6)).'_';
        if (($config['driver'] ?? null) === 'sqlite') {
            $config['database'] = ':memory:';
            $config['foreign_key_constraints'] = true;
        }
        config(['database.connections.'.$connection => $config]);
        DB::purge($connection);
        DB::setDefaultConnection($connection);

        try {
            Schema::create('media_files', function (Blueprint $table) use ($unsigned): void {
                $table->bigInteger('id')->unsigned($unsigned)->primary();
            });
            $migration = require database_path('migrations/2026_10_26_000001_create_homepage_slides_table.php');
            $migration->up();
            DB::table('media_files')->insert(['id' => 1]);
            DB::table('homepage_slides')->insert([
                'media_file_id' => 1, 'image_alt' => 'Fixture', 'title' => 'Fixture',
                'description' => 'Fixture', 'sort_order' => 0, 'is_active' => false,
            ]);
            DB::table('media_files')->where('id', 1)->delete();
            $this->assertNull(DB::table('homepage_slides')->value('media_file_id'));
            $this->assertSame(1, DB::table('homepage_slides')->count());
        } finally {
            Schema::dropIfExists('homepage_slides');
            Schema::dropIfExists('media_files');
            DB::setDefaultConnection($original);
            DB::purge($connection);
        }
    }

    public static function parentKeyVariants(): array
    {
        return ['signed bigint' => [false], 'unsigned bigint' => [true]];
    }
}
