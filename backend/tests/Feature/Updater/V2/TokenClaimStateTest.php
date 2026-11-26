<?php

declare(strict_types=1);

namespace Tests\Feature\Updater\V2;

use Illuminate\Support\Facades\File;
use Tests\TestCase;
use WebCms\Updater\V2\AtomicFile;
use WebCms\Updater\V2\ClaimOutcome;
use WebCms\Updater\V2\ControlPlaneException;
use WebCms\Updater\V2\ControlRoot;
use WebCms\Updater\V2\PathValidator;
use WebCms\Updater\V2\TokenClaim;
use WebCms\Updater\V2\TokenState;

class TokenClaimStateTest extends TestCase
{
    private string $sandbox;

    private string $controlRoot;

    private PathValidator $paths;

    protected function setUp(): void
    {
        parent::setUp();
        $this->sandbox = storage_path('framework/testing/updater-v2-token/'.bin2hex(random_bytes(4)));
        File::ensureDirectoryExists($this->sandbox);
        $this->controlRoot = $this->sandbox.'/control-root';
        File::ensureDirectoryExists($this->controlRoot);
        $this->paths = new PathValidator([
            'control_root' => $this->controlRoot,
            'backend' => $this->sandbox.'/backend',
            'frontend' => $this->sandbox.'/frontend',
        ]);
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->sandbox);
        parent::tearDown();
    }

    public function test_consumed_token_cannot_be_reclaimed(): void
    {
        $root = new ControlRoot($this->controlRoot, $this->paths);
        $root->ensure();
        $tokens = new TokenClaim($root, new AtomicFile);

        $operationId = 'token-state-test';
        $token = bin2hex(random_bytes(32));

        $tokens->seed($operationId, $token);
        $this->assertSame(ClaimOutcome::Won, $tokens->claim($operationId, $token));
        $tokens->consume($operationId);

        // AUD-54: even with the claim marker gone, a consumed token must not
        // authorize a second claim.
        $this->assertSame(ClaimOutcome::AlreadyClaimed, $tokens->claim($operationId, $token));
    }

    public function test_invalidated_token_cannot_be_claimed(): void
    {
        $root = new ControlRoot($this->controlRoot, $this->paths);
        $root->ensure();
        $tokens = new TokenClaim($root, new AtomicFile);

        $operationId = 'token-state-test-2';
        $token = bin2hex(random_bytes(32));

        $tokens->seed($operationId, $token);
        $tokens->invalidate($operationId, 'test_invalidation');

        $this->assertSame(ClaimOutcome::AlreadyClaimed, $tokens->claim($operationId, $token));
    }

    public function test_seed_rejects_token_shorter_than_configured_minimum(): void
    {
        $root = new ControlRoot($this->controlRoot, $this->paths);
        $root->ensure();
        $tokens = new TokenClaim($root, new AtomicFile);

        $this->expectException(ControlPlaneException::class);
        $this->expectExceptionMessage('minimum');
        $tokens->seed('token-min-test', 'short-token');
    }

    public function test_single_mismatch_does_not_lock_out_genuine_operator_before_retry_threshold(): void
    {
        $root = new ControlRoot($this->controlRoot, $this->paths);
        $root->ensure();
        $tokens = new TokenClaim($root, new AtomicFile);

        $operationId = 'token-retry-test';
        $token = bin2hex(random_bytes(32));
        $tokens->seed($operationId, $token);

        $this->assertSame(ClaimOutcome::Mismatch, $tokens->claim($operationId, 'wrong-token-attempt-1'));
        $this->assertSame(TokenState::Seeded, $tokens->state($operationId));
        $this->assertSame(ClaimOutcome::Won, $tokens->claim($operationId, $token));
    }

    public function test_reaching_mismatch_threshold_invalidates_token(): void
    {
        $root = new ControlRoot($this->controlRoot, $this->paths);
        $root->ensure();
        $tokens = new TokenClaim($root, new AtomicFile);

        $operationId = 'token-threshold-test';
        $token = bin2hex(random_bytes(32));
        $tokens->seed($operationId, $token);

        for ($i = 0; $i < TokenClaim::MAX_FAILED_ATTEMPTS; $i++) {
            $this->assertSame(ClaimOutcome::Mismatch, $tokens->claim($operationId, 'wrong-token-'.$i));
        }

        $this->assertSame(TokenState::Invalidated, $tokens->state($operationId));
        $this->assertSame(ClaimOutcome::AlreadyClaimed, $tokens->claim($operationId, $token));
    }
}
