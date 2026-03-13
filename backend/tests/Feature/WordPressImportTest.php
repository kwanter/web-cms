<?php

namespace Tests\Feature;

use App\Models\ImportRun;
use App\Models\Menu;
use App\Models\Post;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\File;
use Tests\TestCase;

class WordPressImportTest extends TestCase
{
    use RefreshDatabase;

    public function test_wordpress_import_is_idempotent_for_posts_pages_and_menus(): void
    {
        $path = storage_path('app/testing/wordpress-export.xml');
        File::ensureDirectoryExists(dirname($path));
        File::put($path, <<<'XML'
            <rss version="2.0"
              xmlns:excerpt="http://wordpress.org/export/1.2/excerpt/"
              xmlns:content="http://purl.org/rss/1.0/modules/content/"
              xmlns:wp="http://wordpress.org/export/1.2/">
              <channel>
                <item>
                  <title>Featured Image</title>
                  <wp:post_id>10</wp:post_id>
                  <wp:post_type>attachment</wp:post_type>
                  <wp:attachment_url>https://example.test/uploads/featured.jpg</wp:attachment_url>
                </item>
                <item>
                  <title>Berita WordPress</title>
                  <category nicename="berita">Berita</category>
                  <content:encoded><![CDATA[<p>Isi berita dari WP</p>]]></content:encoded>
                  <excerpt:encoded><![CDATA[Ringkasan berita dari WP]]></excerpt:encoded>
                  <wp:post_id>20</wp:post_id>
                  <wp:post_type>post</wp:post_type>
                  <wp:status>publish</wp:status>
                  <wp:post_name>berita-wordpress</wp:post_name>
                  <wp:post_date>2026-03-10 10:00:00</wp:post_date>
                  <wp:postmeta><wp:meta_key>_thumbnail_id</wp:meta_key><wp:meta_value>10</wp:meta_value></wp:postmeta>
                </item>
                <item>
                  <title>Profil Layanan</title>
                  <content:encoded><![CDATA[<p>Isi halaman dari WP</p>]]></content:encoded>
                  <wp:post_id>21</wp:post_id>
                  <wp:post_type>page</wp:post_type>
                  <wp:status>publish</wp:status>
                  <wp:post_name>profil-layanan</wp:post_name>
                  <wp:post_date>2026-03-09 09:00:00</wp:post_date>
                </item>
                <item>
                  <title>Menu Profil</title>
                  <wp:post_id>30</wp:post_id>
                  <wp:post_type>nav_menu_item</wp:post_type>
                  <wp:status>publish</wp:status>
                  <wp:menu_order>1</wp:menu_order>
                  <wp:postmeta><wp:meta_key>_menu_item_type</wp:meta_key><wp:meta_value>post_type</wp:meta_value></wp:postmeta>
                  <wp:postmeta><wp:meta_key>_menu_item_object</wp:meta_key><wp:meta_value>page</wp:meta_value></wp:postmeta>
                  <wp:postmeta><wp:meta_key>_menu_item_object_id</wp:meta_key><wp:meta_value>21</wp:meta_value></wp:postmeta>
                </item>
              </channel>
            </rss>
        XML);

        $this->artisan('wordpress:import', ['source' => $path])
            ->assertSuccessful();

        $this->assertDatabaseHas('posts', [
            'slug' => 'berita-wordpress',
            'post_type' => 'post',
        ]);

        $this->assertDatabaseHas('posts', [
            'slug' => 'profil-layanan',
            'post_type' => 'page',
        ]);

        $this->assertDatabaseHas('menus', [
            'label' => 'Menu Profil',
        ]);

        $this->artisan('wordpress:import', ['source' => $path])
            ->assertSuccessful();

        $this->assertSame(2, Post::query()->count());
        $this->assertSame(1, Menu::query()->count());
        $this->assertNotNull(ImportRun::query()->latest()->first());
    }
}
