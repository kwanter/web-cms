<?php

declare(strict_types=1);

namespace Tests\Feature\Updater\V2;

use App\Services\Updater\V2\ControlPlaneException;
use App\Services\Updater\V2\InventoryDigest;
use Illuminate\Support\Facades\File;
use Symfony\Component\Process\Process;
use Tests\TestCase;

final class InventoryDigestTest extends TestCase
{
    private string $root;

    protected function setUp(): void
    {
        parent::setUp();
        $this->root = sys_get_temp_dir().'/inventory-digest-'.bin2hex(random_bytes(4));
        File::ensureDirectoryExists($this->root.'/app/Nested');
        file_put_contents($this->root.'/artisan', 'artisan');
        file_put_contents($this->root.'/app/Nested/A.php', '<?php A;');
        file_put_contents($this->root.'/app/B.php', '<?php B;');
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->root);
        parent::tearDown();
    }

    public function test_disjoint_siblings_under_one_top_level_segment_produce_a_stable_digest(): void
    {
        File::ensureDirectoryExists($this->root.'/bootstrap/cache');
        file_put_contents($this->root.'/bootstrap/app.php', '<?php app;');
        file_put_contents($this->root.'/bootstrap/providers.php', '<?php providers;');
        file_put_contents($this->root.'/bootstrap/cache/services.php', '<?php services;');

        $digest = new InventoryDigest;
        $first = $digest->compute($this->root, ['bootstrap/app.php', 'bootstrap/providers.php']);
        $second = $digest->compute($this->root, ['bootstrap/providers.php', 'bootstrap/app.php']);

        $this->assertSame($first, $second, 'disjoint sibling entries must hash deterministically');
    }

    public function test_exact_duplicate_and_ancestor_descendant_overlaps_fail_closed(): void
    {
        File::ensureDirectoryExists($this->root.'/bootstrap/cache');
        file_put_contents($this->root.'/bootstrap/app.php', '<?php app;');
        file_put_contents($this->root.'/bootstrap/cache/services.php', '<?php services;');

        $digest = new InventoryDigest;
        $cases = [
            'exact file duplicate' => ['artisan', 'artisan'],
            'exact directory duplicate' => ['app/', 'app/'],
            'directory ancestor of file' => ['bootstrap/', 'bootstrap/app.php'],
            'file ancestor implied by directory' => ['bootstrap/app.php', 'bootstrap/'],
            'slash-agnostic directory ancestor of file' => ['bootstrap', 'bootstrap/app.php'],
            'slash-agnostic file under directory' => ['bootstrap/app.php', 'bootstrap'],
            'slash-agnostic exact duplicate' => ['app/', 'app'],
            'slash-agnostic exact duplicate reversed' => ['app', 'app/'],
        ];

        foreach ($cases as $label => $inventory) {
            try {
                $digest->compute($this->root, $inventory);
                $this->fail("Expected overlap rejection for: {$label}");
            } catch (ControlPlaneException $exception) {
                $this->assertStringContainsString('overlapping', $exception->getMessage(), $label);
            }
        }
    }

    public function test_producer_real_sibling_shape_equals_consumer_digest(): void
    {
        $root = sys_get_temp_dir().'/digest-sibling-'.bin2hex(random_bytes(4));
        File::ensureDirectoryExists($root.'/bootstrap/cache');
        File::ensureDirectoryExists($root.'/public/storage');
        file_put_contents($root.'/bootstrap/app.php', '<?php app;');
        file_put_contents($root.'/bootstrap/providers.php', '<?php providers;');
        file_put_contents($root.'/bootstrap/cache/services.php', '<?php services;');
        file_put_contents($root.'/public/index.php', '<?php index;');
        file_put_contents($root.'/public/storage/ignore.bin', 'mutable');

        $inventory = [
            'bootstrap/app.php',
            'bootstrap/providers.php',
            'public/index.php',
        ];

        try {
            $digest = (new InventoryDigest)->compute($root, $inventory);

            $this->assertSame(
                $digest,
                (new InventoryDigest)->compute($root, array_reverse($inventory)),
            );

            file_put_contents($root.'/bootstrap/app.php', '<?php changed;');
            $this->assertNotSame(
                $digest,
                (new InventoryDigest)->compute($root, $inventory),
            );
        } finally {
            File::deleteDirectory($root);
        }
    }

    public function test_digest_is_inventory_order_and_metadata_independent(): void
    {
        $digest = new InventoryDigest;
        $first = $digest->compute($this->root, ['app/', 'artisan']);
        touch($this->root.'/artisan', 1_000_000_000);
        chmod($this->root.'/artisan', 0600);
        $second = $digest->compute($this->root, ['artisan', 'app/']);

        $this->assertSame($first, $second);
    }

    public function test_packaging_producer_equals_consumer_recomputation(): void
    {
        $inventoryPath = $this->root.'/inventory.json';
        file_put_contents($inventoryPath, json_encode(['artisan', 'app/'], JSON_THROW_ON_ERROR));
        $process = new Process([
            'php',
            base_path('../ops/scripts/backend-inventory-digest.php'),
            $this->root,
            $inventoryPath,
        ]);
        $process->mustRun();

        $this->assertSame(
            (new InventoryDigest)->compute($this->root, ['artisan', 'app/']),
            trim($process->getOutput()),
        );
    }

    public function test_packaging_producer_is_archive_metadata_and_order_independent(): void
    {
        $a = sys_get_temp_dir().'/digest-archive-'.bin2hex(random_bytes(4));
        $b = $a.'-copy';
        File::copyDirectory($this->root, $a);
        File::copyDirectory($this->root, $b);
        touch($a.'/app/Nested/A.php', 1_000_000_000);
        touch($b.'/app/Nested/A.php', 1_700_000_000);
        chmod($a.'/app/Nested', 0700);
        chmod($b.'/app/Nested', 0750);

        $digest = new InventoryDigest;
        $this->assertSame(
            $digest->compute($a, ['app/']),
            $digest->compute($b, ['app/']),
        );

        File::deleteDirectory($a);
        File::deleteDirectory($b);
    }

    public function test_fifo_and_socket_entries_fail_closed(): void
    {
        if (! function_exists('posix_geteuid') || posix_geteuid() === 0) {
            $this->markTestSkipped('FIFO/socket tests cannot run as root.');
        }

        $fifo = $this->root.'/fifo';
        if (! @\posix_mkfifo($fifo, 0600)) {
            $this->markTestSkipped('posix_mkfifo unavailable on this platform.');
        }

        try {
            (new InventoryDigest)->compute($this->root, ['fifo']);
            $this->fail('Expected unsupported special entry rejection.');
        } catch (ControlPlaneException) {
            $this->addToAssertionCount(1);
        } finally {
            @unlink($fifo);
        }
    }

    public function test_nested_file_change_alters_digest(): void
    {
        $digest = new InventoryDigest;
        $before = $digest->compute($this->root, ['app/']);
        file_put_contents($this->root.'/app/Nested/A.php', '<?php changed;');

        $this->assertNotSame($before, $digest->compute($this->root, ['app/']));
    }

    public function test_unsafe_missing_and_symlink_entries_fail_closed(): void
    {
        $digest = new InventoryDigest;
        foreach ([['../outside'], ['missing']] as $inventory) {
            try {
                $digest->compute($this->root, $inventory);
                $this->fail('Expected unsafe inventory rejection.');
            } catch (ControlPlaneException) {
                $this->addToAssertionCount(1);
            }
        }

        if (! @symlink($this->root.'/artisan', $this->root.'/linked')) {
            $this->markTestSkipped('Symlink creation is unavailable.');
        }

        $this->expectException(ControlPlaneException::class);
        $this->expectExceptionMessage('symlink');
        $digest->compute($this->root, ['linked']);
    }
}
