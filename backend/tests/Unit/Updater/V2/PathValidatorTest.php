<?php

declare(strict_types=1);

namespace Tests\Unit\Updater\V2;

use App\Services\Updater\V2\ControlPlaneException;
use App\Services\Updater\V2\PathValidator;
use PHPUnit\Framework\TestCase;

class PathValidatorTest extends TestCase
{
    private PathValidator $validator;

    private string $sandbox;

    protected function setUp(): void
    {
        parent::setUp();
        $this->validator = new PathValidator;
        $this->sandbox = sys_get_temp_dir().'/updater-v2-path-'.bin2hex(random_bytes(4));
        @mkdir($this->sandbox, 0700, true);
    }

    protected function tearDown(): void
    {
        $this->rmrf($this->sandbox);
        parent::tearDown();
    }

    public function test_normalize_collapses_segments_and_trailing_slashes(): void
    {
        $this->assertSame('/home/u/web-cms/backend', $this->validator->normalize('/home/u/web-cms/backend/'));
        $this->assertSame('/home/u/web-cms/backend', $this->validator->normalize('/home/u/./web-cms/../web-cms/backend'));
        $this->assertSame('/home/u', $this->validator->normalize('/home/u/inside/../../u'));
    }

    public function test_is_inside_detects_equality_and_descendants(): void
    {
        $this->assertTrue($this->validator->isInside('/a/b/c', '/a/b'));
        $this->assertTrue($this->validator->isInside('/a/b', '/a/b'));
        $this->assertFalse($this->validator->isInside('/a/bc', '/a/b'));
        $this->assertFalse($this->validator->isInside('/a/other', '/a/b'));
    }

    public function test_assert_outside_all_throws_when_overlapping_a_protected_root(): void
    {
        $this->expectException(ControlPlaneException::class);
        $this->validator->assertOutsideAll('/home/u/web-cms/backend', ['/home/u/web-cms'], 'control root');
    }

    public function test_assert_outside_all_passes_when_truly_outside(): void
    {
        $this->validator->assertOutsideAll('/home/u/.web-cms-control', ['/home/u/web-cms/backend', '/home/u/web-cms/frontend'], 'control root');
        $this->addToAssertionCount(1);
    }

    public function test_assert_inside_parent_rejects_dot_dot_escape(): void
    {
        $this->expectException(ControlPlaneException::class);
        $this->validator->assertInsideParent('/home/u/stage/../../etc', '/home/u/stage', 'stage');
    }

    public function test_assert_same_filesystem_passes_for_same_device(): void
    {
        @mkdir($this->sandbox.'/child', 0700, true);

        $this->validator->assertSameFilesystem($this->sandbox, $this->sandbox.'/child', 'live', 'stage');
        $this->addToAssertionCount(1);
    }

    public function test_assert_same_filesystem_throws_when_a_path_is_missing(): void
    {
        $missing = $this->sandbox.'/does-not-exist';
        $this->assertFalse(file_exists($missing));

        try {
            $this->validator->assertSameFilesystem($this->sandbox, $missing, 'live', 'stage');
            $this->fail('Expected ControlPlaneException for missing path');
        } catch (ControlPlaneException $e) {
            $this->assertStringContainsString('Unable to stat filesystem', $e->getMessage());
            $this->assertStringContainsString('does-not-exist', $e->getMessage());
        }
    }

    public function test_assert_no_symlink_rejects_a_link_segment(): void
    {
        $target = $this->sandbox.'/target';
        $link = $this->sandbox.'/link';

        @mkdir($target, 0700, true);

        if (@symlink($target, $link) === false) {
            $this->markTestSkipped('symlink creation unavailable on this host.');
        }

        $this->expectException(ControlPlaneException::class);
        $this->validator->assertNoSymlink($link, 'test root');
    }

    public function test_assert_absolute_rejects_relative_paths(): void
    {
        $this->expectException(ControlPlaneException::class);
        $this->validator->assertAbsolute('relative/control', 'control root');
    }

    public function test_assert_safe_segment_rejects_traversal_and_separators(): void
    {
        foreach (['', '.', '..', '../evil', 'a/b', "null\0byte", 'C:drive'] as $bad) {
            try {
                $this->validator->assertSafeSegment($bad, 'operation id');
                $this->fail('Expected ControlPlaneException for segment: '.$bad);
            } catch (ControlPlaneException) {
                // expected
            }
        }

        $this->validator->assertSafeSegment('op-abc123', 'operation id');
        $this->addToAssertionCount(1);
    }

    public function test_join_contained_keeps_result_inside_base_and_rejects_escape(): void
    {
        $joined = $this->validator->joinContained($this->sandbox, 'token path', 'tokens', 'op-1.json');
        $this->assertSame($this->sandbox.'/tokens/op-1.json', $joined);

        $this->expectException(ControlPlaneException::class);
        $this->validator->joinContained($this->sandbox, 'token path', '..', 'etc');
    }

    public function test_resolve_for_comparison_rejects_leaf_symlink(): void
    {
        $target = $this->sandbox.'/real-dir';
        $link = $this->sandbox.'/linked-dir';
        @mkdir($target, 0700, true);

        if (@symlink($target, $link) === false) {
            $this->markTestSkipped('symlink creation unavailable on this host.');
        }

        $this->expectException(ControlPlaneException::class);
        $this->validator->resolveForComparison($link, 'release root');
    }

    public function test_resolve_for_comparison_uses_nearest_existing_parent_for_planned_roots(): void
    {
        $parent = $this->sandbox.'/existing-parent';
        @mkdir($parent, 0700, true);
        $planned = $parent.'/planned/child';

        $resolved = $this->validator->resolveForComparison($planned, 'planned root');
        $realParent = realpath($parent);
        $this->assertNotFalse($realParent);
        $this->assertSame($this->validator->normalize($realParent.'/planned/child'), $resolved);
    }

    public function test_assert_existing_entry_safe_rejects_symlink_escape(): void
    {
        $root = $this->sandbox.'/root';
        $outside = $this->sandbox.'/outside';
        @mkdir($root, 0700, true);
        @mkdir($outside, 0700, true);

        if (@symlink($outside, $root.'/tokens') === false) {
            $this->markTestSkipped('symlink creation unavailable on this host.');
        }

        $this->expectException(ControlPlaneException::class);
        $this->validator->assertExistingEntrySafe($root.'/tokens', 'tokens', $root);
    }

    private function rmrf(string $path): void
    {
        if (! is_dir($path)) {
            return;
        }

        $entries = scandir($path) ?: [];

        foreach ($entries as $entry) {
            if ($entry === '.' || $entry === '..') {
                continue;
            }

            $child = $path.'/'.$entry;

            if (is_link($child) || is_file($child)) {
                @unlink($child);
            } else {
                $this->rmrf($child);
            }
        }

        @rmdir($path);
    }
}
