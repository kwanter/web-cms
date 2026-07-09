<?php

namespace Tests\Feature\Updater;

use App\Services\Updater\ReleaseInstaller;
use Illuminate\Support\Facades\File;
use Tests\TestCase;

class PublicHtmlLayoutExclusionsTest extends TestCase
{
    private string $root;

    protected function setUp(): void
    {
        parent::setUp();

        $this->root = storage_path('framework/testing/updater-public-html');
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->root);
        parent::tearDown();
    }

    /**
     * In the public_html-all-in layout, the backend lives at public_html/src
     * and the index.php at public_html/index.php references src/vendor/autoload.php.
     * The exclusion list must NOT include `public/storage` (no such path inside src).
     */
    public function test_excludes_public_storage_when_layout_is_split_domain(): void
    {
        File::ensureDirectoryExists($this->root.'/live/backend');
        File::ensureDirectoryExists($this->root.'/live/frontend');

        config([
            'updater.backend_path' => $this->root.'/live/backend',
            'updater.frontend_path' => $this->root.'/live/frontend',
        ]);

        $installer = $this->app->make(ReleaseInstaller::class);
        $reflection = new \ReflectionMethod($installer, 'cpanelBackendExclusions');
        $reflection->setAccessible(true);

        $exclusions = $reflection->invoke($installer);

        $this->assertContains('.env', $exclusions);
        $this->assertContains('storage', $exclusions);
        $this->assertContains('public/storage', $exclusions, 'split-domain layout must exclude public/storage');
    }

    public function test_excludes_only_storage_when_layout_is_public_html(): void
    {
        File::ensureDirectoryExists($this->root.'/live/src');
        File::ensureDirectoryExists($this->root.'/live/frontend');
        file_put_contents($this->root.'/live/index.php', "<?php require __DIR__.'/src/vendor/autoload.php';");

        config([
            'updater.backend_path' => $this->root.'/live/src',
            'updater.frontend_path' => $this->root.'/live/frontend',
        ]);

        $installer = $this->app->make(ReleaseInstaller::class);
        $reflection = new \ReflectionMethod($installer, 'cpanelBackendExclusions');
        $reflection->setAccessible(true);

        $exclusions = $reflection->invoke($installer);

        $this->assertContains('.env', $exclusions);
        $this->assertContains('storage', $exclusions);
        $this->assertNotContains('public/storage', $exclusions, 'public_html layout has no public/storage inside src');
    }
}
