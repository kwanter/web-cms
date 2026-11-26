<?php

declare(strict_types=1);

namespace Tests\Feature\Updater\V2;

use Illuminate\Support\Facades\Cache;
use Tests\TestCase;
use WebCms\Updater\V2\AtomicFile;
use WebCms\Updater\V2\ClaimOutcome;
use WebCms\Updater\V2\ControlPlaneException;
use WebCms\Updater\V2\ControlRoot;
use WebCms\Updater\V2\ExternalFlock;
use WebCms\Updater\V2\TokenClaim;

class ConcurrencyTest extends TestCase
{
    private string $sandbox;

    private ControlRoot $root;

    protected function setUp(): void
    {
        parent::setUp();
        $this->sandbox = sys_get_temp_dir().'/updater-v2-concurrency-'.bin2hex(random_bytes(4));
        @mkdir($this->sandbox, 0700, true);
        $this->root = new ControlRoot($this->sandbox.'/control');
        $this->root->ensure();
    }

    protected function tearDown(): void
    {
        $this->rmrf($this->sandbox);
        parent::tearDown();
    }

    public function test_external_flock_admits_exactly_one_writer(): void
    {
        $path = $this->root->globalLockPath();
        $first = new ExternalFlock($path);
        $second = new ExternalFlock($path);

        $this->assertTrue($first->acquire());
        $this->assertFalse($second->acquire(), 'a second non-blocking acquire must fail while the first holds the lock');

        $first->release();
        $this->assertTrue($second->acquire(), 'the lock must be available again after release');

        $second->release();
    }

    public function test_external_flock_blocking_with_is_released_on_destruction(): void
    {
        $path = $this->root->globalLockPath();

        (new ExternalFlock($path))->acquire();

        // After the holder went out of scope, a fresh holder should be able to
        // acquire non-blockingly (destructor released it).
        $next = new ExternalFlock($path);
        $this->assertTrue($next->acquire());
        $next->release();
    }

    public function test_token_claim_produces_one_claimant(): void
    {
        $claim = new TokenClaim($this->root, new AtomicFile);
        $operation = 'op-'.bin2hex(random_bytes(4));
        $token = 'high-entropy-deployment-token-'.bin2hex(random_bytes(16));

        $claim->seed($operation, $token, ['version' => '1.2.3']);

        $first = $claim->claim($operation, $token);
        $second = $claim->claim($operation, $token);

        $this->assertSame(ClaimOutcome::Won->value, $first->value);
        $this->assertSame(ClaimOutcome::AlreadyClaimed->value, $second->value, 'a concurrent claim must not produce a second claimant');
    }

    public function test_token_claim_rejects_mismatch_in_constant_time_and_invalidates_at_threshold(): void
    {
        $claim = new TokenClaim($this->root, new AtomicFile);
        $operation = 'op-'.bin2hex(random_bytes(4));
        $expectedToken = 'expected-token-'.bin2hex(random_bytes(16));

        $claim->seed($operation, $expectedToken);

        for ($i = 0; $i < TokenClaim::MAX_FAILED_ATTEMPTS; $i++) {
            $this->assertSame(
                ClaimOutcome::Mismatch->value,
                $claim->claim($operation, 'wrong-token-'.bin2hex(random_bytes(16)))->value,
            );
        }

        // Exhausting failed attempts invalidates the claim; even the valid token is rejected.
        $this->assertSame(ClaimOutcome::AlreadyClaimed->value, $claim->claim($operation, $expectedToken)->value);
    }

    public function test_token_claim_reports_not_seeded_when_unarmed(): void
    {
        $claim = new TokenClaim($this->root, new AtomicFile);

        $this->assertSame(ClaimOutcome::NotSeeded->value, $claim->claim('op-unknown', 'any')->value);
    }

    public function test_token_claim_consumes_authority_so_it_cannot_authorize_a_new_attempt(): void
    {
        $claim = new TokenClaim($this->root, new AtomicFile);
        $operation = 'op-'.bin2hex(random_bytes(4));
        $token = 'consume-token-'.bin2hex(random_bytes(16));

        $claim->seed($operation, $token);
        $this->assertSame(ClaimOutcome::Won->value, $claim->claim($operation, $token)->value);
        $claim->consume($operation);

        $this->assertSame('consumed', $claim->state($operation)->value);
        $this->assertSame(ClaimOutcome::AlreadyClaimed->value, $claim->claim($operation, $token)->value);
    }

    public function test_cache_lock_admits_exactly_one_v2_writer(): void
    {
        $name = 'system-update-v2';
        $first = Cache::lock($name, 120);
        $second = Cache::lock($name, 120);

        $this->assertTrue($first->get());
        $this->assertFalse($second->get(), 'a second holder must not acquire while the lease is live');

        $first->release();
        $this->assertTrue($second->get());
        $second->release();
    }

    public function test_token_claim_rejects_symlinked_token_json_file(): void
    {
        $claim = new TokenClaim($this->root, new AtomicFile);
        $operation = 'op-'.bin2hex(random_bytes(4));
        $token = 'symlink-token-'.bin2hex(random_bytes(16));

        $claim->seed($operation, $token);
        $recordPath = $this->root->tokenPath($operation);
        $this->assertFileExists($recordPath);

        $escape = $this->sandbox.'/escape-token.json';
        file_put_contents($escape, '{"state":"seeded"}');
        @unlink($recordPath);

        if (@symlink($escape, $recordPath) === false) {
            $this->markTestSkipped('symlink creation unavailable on this host.');
        }

        $this->expectException(ControlPlaneException::class);
        $claim->claim($operation, $token);
    }

    private function rmrf(string $path): void
    {
        if (! is_dir($path) || is_link($path)) {
            @unlink($path);

            return;
        }

        foreach (scandir($path) ?: [] as $entry) {
            if ($entry === '.' || $entry === '..') {
                continue;
            }
            $child = $path.'/'.$entry;
            is_dir($child) && ! is_link($child) ? $this->rmrf($child) : @unlink($child);
        }

        @rmdir($path);
    }
}
