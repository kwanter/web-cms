<?php

declare(strict_types=1);

namespace Tests\Feature\Updater\V2;

use App\Services\Updater\V2\ControlPlaneException;
use App\Services\Updater\V2\LayoutMap;
use App\Services\Updater\V2\LayoutType;
use App\Services\Updater\V2\PathValidator;
use Illuminate\Support\Facades\File;
use Tests\TestCase;

class LayoutMapTest extends TestCase
{
    private string $sandbox;

    protected function setUp(): void
    {
        parent::setUp();
        $this->sandbox = storage_path('framework/testing/updater-v2-layout/'.bin2hex(random_bytes(4)));
        File::ensureDirectoryExists($this->sandbox);
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->sandbox);
        parent::tearDown();
    }

    public function test_split_domain_fixture_detects_layout_and_in_tree_media(): void
    {
        [$backend, $frontend] = $this->buildSplitDomainFixture();
        $paths = new PathValidator;

        $map = new LayoutMap(
            $backend,
            $frontend,
            $paths->normalize($backend.'/public/storage'),
            $paths->normalize($backend.'/storage'),
            $paths->normalize($backend.'/public'),
            $paths,
        );

        $this->assertSame(LayoutType::SplitDomain->value, $map->detect()->value);
        $this->assertSame($paths->normalize($backend.'/public/bootstrap-v1.php'), $map->runnerPath());
        $this->assertTrue($map->mediaIsInTree());
        $this->assertNull($map->preservedExternalMedia());

        $mutable = $map->mutablePaths();
        $this->assertSame($paths->normalize($backend.'/.env'), $mutable['env']);
        $this->assertSame($paths->normalize($backend.'/storage'), $mutable['storage']);
        $this->assertSame($paths->normalize($backend.'/public/storage'), $mutable['media']);

        $map->validate();
        $map->assertPublicDiskConsistent();
    }

    public function test_public_html_fixture_detects_layout_and_external_media(): void
    {
        [$backend, $frontend] = $this->buildPublicHtmlFixture();
        $live = dirname($backend);
        $paths = new PathValidator;

        $map = new LayoutMap(
            $backend,
            $frontend,
            $paths->normalize($live.'/storage'),
            $paths->normalize($backend.'/storage'),
            $paths->normalize($live),
            $paths,
        );

        $this->assertSame(LayoutType::PublicHtml->value, $map->detect()->value);
        $this->assertSame($paths->normalize($live.'/bootstrap-v1.php'), $map->runnerPath());
        $this->assertFalse($map->mediaIsInTree());
        $this->assertSame($paths->normalize($live.'/storage'), $map->preservedExternalMedia());

        $mutable = $map->mutablePaths();
        $this->assertSame($paths->normalize($backend.'/.env'), $mutable['env']);
        $this->assertSame($paths->normalize($backend.'/storage'), $mutable['storage']);
        $this->assertSame($paths->normalize($live.'/storage'), $mutable['media']);
        $this->assertStringNotContainsString('/src/public/storage', $mutable['media']);
    }

    public function test_public_html_release_namespace_defaults_outside_web_root(): void
    {
        [$backend, $frontend] = $this->buildPublicHtmlFixture();
        $live = dirname($backend);
        $paths = new PathValidator;

        $map = new LayoutMap(
            $backend,
            $frontend,
            $paths->normalize($live.'/storage'),
            $paths->normalize($backend.'/storage'),
            $paths->normalize($live),
            $paths,
        );

        $namespace = $map->updaterNamespace();
        $web = $paths->normalize($live);

        $this->assertSame($paths->normalize(dirname($live).'/.web-cms-releases'), $namespace);
        $this->assertFalse($paths->isInside($namespace, $web));
        $this->assertStringNotContainsString('/live/.updater-v2', $namespace);

        foreach (['stage', 'snapshot', 'quarantine'] as $role) {
            $root = match ($role) {
                'stage' => $map->stageRootFor('op-1'),
                'snapshot' => $map->snapshotRootFor('op-1'),
                'quarantine' => $map->quarantineRootFor('op-1'),
            };
            $this->assertStringStartsWith($namespace.'/', $root);
            $this->assertFalse($paths->isInside($root, $web), "{$role} tree must not be under public_html");
        }

        $map->validate();
        $this->assertContains($namespace, $map->protectedRoots());
    }

    public function test_public_html_configured_release_root_is_used_when_outside_web_root(): void
    {
        [$backend, $frontend] = $this->buildPublicHtmlFixture();
        $live = dirname($backend);
        $paths = new PathValidator;
        $release = $paths->normalize($this->sandbox.'/releases-outside');

        $map = new LayoutMap(
            $backend,
            $frontend,
            $paths->normalize($live.'/storage'),
            $paths->normalize($backend.'/storage'),
            $paths->normalize($live),
            $paths,
            $release,
        );

        $this->assertSame($release, $map->updaterNamespace());
        $this->assertFalse($paths->isInside($map->stageRootFor('op-1'), $paths->normalize($live)));
        $map->assertReleaseNamespaceSafe();
    }

    public function test_public_html_rejects_release_root_inside_web_root(): void
    {
        [$backend, $frontend] = $this->buildPublicHtmlFixture();
        $live = dirname($backend);
        $paths = new PathValidator;

        $map = new LayoutMap(
            $backend,
            $frontend,
            $paths->normalize($live.'/storage'),
            $paths->normalize($backend.'/storage'),
            $paths->normalize($live),
            $paths,
            $paths->normalize($live.'/.updater-v2'),
        );

        $this->expectException(ControlPlaneException::class);
        $map->updaterNamespace();
    }

    public function test_public_html_rejects_relative_configured_release_root(): void
    {
        [$backend, $frontend] = $this->buildPublicHtmlFixture();
        $live = dirname($backend);
        $paths = new PathValidator;

        $map = new LayoutMap(
            $backend,
            $frontend,
            $paths->normalize($live.'/storage'),
            $paths->normalize($backend.'/storage'),
            $paths->normalize($live),
            $paths,
            'relative/releases',
        );

        $this->expectException(ControlPlaneException::class);
        $map->updaterNamespace();
    }

    public function test_public_html_rejects_release_root_overlapping_backend_or_media(): void
    {
        [$backend, $frontend] = $this->buildPublicHtmlFixture();
        $live = dirname($backend);
        $paths = new PathValidator;

        $map = new LayoutMap(
            $backend,
            $frontend,
            $paths->normalize($live.'/storage'),
            $paths->normalize($backend.'/storage'),
            $paths->normalize($live),
            $paths,
            $paths->normalize($backend.'/nested-releases'),
        );

        $this->expectException(ControlPlaneException::class);
        $map->assertReleaseNamespaceSafe();
    }

    public function test_split_domain_keeps_backend_parent_updater_namespace(): void
    {
        [$backend, $frontend] = $this->buildSplitDomainFixture();
        $paths = new PathValidator;
        $map = new LayoutMap(
            $backend,
            $frontend,
            $paths->normalize($backend.'/public/storage'),
            $paths->normalize($backend.'/storage'),
            $paths->normalize($backend.'/public'),
            $paths,
            // Configured release root must be ignored for split-domain.
            $paths->normalize($this->sandbox.'/should-be-ignored'),
        );

        $namespace = $map->updaterNamespace();
        $this->assertSame($paths->normalize(dirname($backend).'/.updater-v2'), $namespace);
        $this->assertFalse($paths->isInside($namespace, $paths->normalize($backend.'/public')));
        $map->validate();
    }

    public function test_validate_rejects_symlinked_backend_root(): void
    {
        [$backend, $frontend] = $this->buildSplitDomainFixture();
        $paths = new PathValidator;
        $link = $this->sandbox.'/linked-backend';

        if (@symlink($backend, $link) === false) {
            $this->markTestSkipped('symlink creation unavailable on this host.');
        }

        $map = new LayoutMap(
            $link,
            $frontend,
            $paths->normalize($backend.'/public/storage'),
            $paths->normalize($backend.'/storage'),
            $paths->normalize($backend.'/public'),
            $paths,
        );

        $this->expectException(ControlPlaneException::class);
        $map->validate();
    }

    public function test_public_html_rejects_symlinked_configured_release_root(): void
    {
        [$backend, $frontend] = $this->buildPublicHtmlFixture();
        $live = dirname($backend);
        $paths = new PathValidator;
        $realRelease = $paths->normalize($this->sandbox.'/real-releases');
        $linkRelease = $this->sandbox.'/linked-releases';
        File::ensureDirectoryExists($realRelease);

        if (@symlink($realRelease, $linkRelease) === false) {
            $this->markTestSkipped('symlink creation unavailable on this host.');
        }

        $map = new LayoutMap(
            $backend,
            $frontend,
            $paths->normalize($live.'/storage'),
            $paths->normalize($backend.'/storage'),
            $paths->normalize($live),
            $paths,
            $linkRelease,
        );

        $this->expectException(ControlPlaneException::class);
        $map->updaterNamespace();
    }

    public function test_public_html_rejects_release_root_whose_parent_symlink_escapes_under_web(): void
    {
        // Planned release root under a symlink that resolves inside public_html.
        [$backend, $frontend] = $this->buildPublicHtmlFixture();
        $live = dirname($backend);
        $paths = new PathValidator;
        $outside = $this->sandbox.'/outside-home';
        File::ensureDirectoryExists($outside);

        // Symlink at outside/web -> public_html (live). A planned root
        // outside/web/.web-cms-releases would resolve under the web root.
        $webLink = $outside.'/web';

        if (@symlink($live, $webLink) === false) {
            $this->markTestSkipped('symlink creation unavailable on this host.');
        }

        $map = new LayoutMap(
            $backend,
            $frontend,
            $paths->normalize($live.'/storage'),
            $paths->normalize($backend.'/storage'),
            $paths->normalize($live),
            $paths,
            $paths->normalize($webLink.'/.web-cms-releases'),
        );

        $this->expectException(ControlPlaneException::class);
        $map->assertReleaseNamespaceSafe();
    }

    public function test_assert_public_disk_consistent_throws_on_mismatch(): void
    {
        [$backend, $frontend] = $this->buildSplitDomainFixture();
        $paths = new PathValidator;

        $map = new LayoutMap(
            $backend,
            $frontend,
            $paths->normalize($this->sandbox.'/totally-elsewhere/storage'),
            $paths->normalize($backend.'/storage'),
            $paths->normalize($backend.'/public'),
            $paths,
        );

        $this->expectException(ControlPlaneException::class);
        $map->assertPublicDiskConsistent();
    }

    public function test_assert_public_disk_consistent_rejects_ancestor_or_descendant(): void
    {
        [$backend, $frontend] = $this->buildSplitDomainFixture();
        $paths = new PathValidator;

        // Ancestor of the media path (public/) is no longer accepted.
        $map = new LayoutMap(
            $backend,
            $frontend,
            $paths->normalize($backend.'/public'),
            $paths->normalize($backend.'/storage'),
            $paths->normalize($backend.'/public'),
            $paths,
        );

        $this->expectException(ControlPlaneException::class);
        $map->assertPublicDiskConsistent();
    }

    public function test_protected_roots_always_include_layout_release_namespace(): void
    {
        [$backend, $frontend] = $this->buildSplitDomainFixture();
        $paths = new PathValidator;
        $map = new LayoutMap(
            $backend,
            $frontend,
            $paths->normalize($backend.'/public/storage'),
            $paths->normalize($backend.'/storage'),
            $paths->normalize($backend.'/public'),
            $paths,
        );

        $namespace = $map->updaterNamespace();
        $this->assertContains($namespace, $map->protectedRoots());
        $this->assertStringEndsWith('/.updater-v2', $namespace);

        $opRoot = $map->stageRootFor('op-1');
        $this->assertStringStartsWith($namespace.'/', $opRoot);
        $this->assertStringEndsWith('/stage/op-1', $opRoot);
    }

    public function test_sibling_roots_reject_traversal_operation_ids(): void
    {
        [$backend, $frontend] = $this->buildSplitDomainFixture();
        $paths = new PathValidator;
        $map = new LayoutMap(
            $backend,
            $frontend,
            $paths->normalize($backend.'/public/storage'),
            $paths->normalize($backend.'/storage'),
            $paths->normalize($backend.'/public'),
            $paths,
        );

        $this->expectException(ControlPlaneException::class);
        $map->stageRootFor('../escape');
    }

    public function test_validate_rejects_overlapping_backend_and_frontend(): void
    {
        $paths = new PathValidator;
        $backend = $paths->normalize($this->sandbox.'/backend');

        File::ensureDirectoryExists($backend);

        $map = new LayoutMap(
            $backend,
            $paths->normalize($backend.'/frontend'),
            $paths->normalize($backend.'/public/storage'),
            $paths->normalize($backend.'/storage'),
            $paths->normalize($backend.'/public'),
            $paths,
        );

        $this->expectException(ControlPlaneException::class);
        $map->validate();
    }

    public function test_protected_roots_include_live_trees_media_storage_and_web(): void
    {
        [$backend, $frontend] = $this->buildSplitDomainFixture();
        $paths = new PathValidator;
        $public = $paths->normalize($backend.'/public/storage');
        $storage = $paths->normalize($backend.'/storage');
        $web = $paths->normalize($backend.'/public');

        $map = new LayoutMap($backend, $frontend, $public, $storage, $web, $paths);

        $protected = $map->protectedRoots();

        $this->assertContains($backend, $protected);
        $this->assertContains($frontend, $protected);
        $this->assertContains($public, $protected);
        $this->assertContains($storage, $protected);
        $this->assertContains($web, $protected);
    }

    /**
     * @return array{0:string,1:string}
     */
    private function buildSplitDomainFixture(): array
    {
        $backend = $this->sandbox.'/live/backend';
        $frontend = $this->sandbox.'/live/frontend';
        File::ensureDirectoryExists($backend.'/public/storage');
        File::ensureDirectoryExists($backend.'/storage');
        File::ensureDirectoryExists($frontend);
        $paths = new PathValidator;

        return [$paths->normalize($backend), $paths->normalize($frontend)];
    }

    /**
     * @return array{0:string,1:string}
     */
    private function buildPublicHtmlFixture(): array
    {
        $backend = $this->sandbox.'/live/src';
        $frontend = $this->sandbox.'/live/frontend';
        $live = $this->sandbox.'/live';
        File::ensureDirectoryExists($backend);
        File::ensureDirectoryExists($backend.'/storage');
        File::ensureDirectoryExists($frontend);
        File::ensureDirectoryExists($live.'/storage');
        file_put_contents($live.'/index.php', "<?php require __DIR__.'/src/vendor/autoload.php';");
        $paths = new PathValidator;

        return [$paths->normalize($backend), $paths->normalize($frontend)];
    }
}
