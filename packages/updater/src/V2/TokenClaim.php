<?php

declare(strict_types=1);

namespace WebCms\Updater\V2;

/**
 * Atomic deployment-token claim for the updater-v2 control plane.
 *
 * Mirrors the bootstrap token protocol: an operator arms a fresh high-entropy
 * token out of band; the runner seeds only its SHA-256 digest; a later POST
 * atomically claims the operation before preflight, compares the submitted
 * token in constant time, never stores or logs plaintext, and is single-use.
 *
 * The claim is the atomic exclusive-create of a per-operation marker file, so
 * two concurrent POSTs produce exactly one claimant. The expected digest and
 * lifecycle live in a sibling record file; plaintext never touches disk.
 */
final class TokenClaim
{
    public const MAX_FAILED_ATTEMPTS = 5;

    public function __construct(
        private readonly ControlRoot $root,
        private readonly AtomicFile $files,
    ) {}

    /**
     * Arm an expected token for an operation, storing only its digest. Idempotent
     * while the token is still in the seeded state; fails once claimed, consumed,
     * or invalidated so a live authority can never be silently replaced.
     *
     * @param  array<string, mixed>  $bindings  Operation bindings (version, build id, ...).
     *
     * @throws ControlPlaneException When the token is already armed with a
     *                               different digest or has progressed past seeding.
     */
    public function seed(string $operationId, string $expectedToken, array $bindings = []): void
    {
        // C1: enforce the configured entropy floor — a short token would make
        // the SHA-256 digest brute-forceable and defeat the claim protocol.
        $minBytes = (int) config('updater.bootstrap.token_min_bytes', 32);
        if (strlen($expectedToken) < $minBytes) {
            throw new ControlPlaneException("Token for operation {$operationId} is shorter than the {$minBytes}-byte minimum (updater.bootstrap.token_min_bytes).");
        }

        $recordPath = $this->root->tokenPath($operationId);
        $existing = $this->files->readJson($recordPath);
        $digest = hash('sha256', $expectedToken);

        if ($existing !== null) {
            $state = TokenState::tryFrom((string) ($existing['state'] ?? '')) ?? TokenState::Seeded;

            if ($state !== TokenState::Seeded) {
                throw new ControlPlaneException("Token for operation {$operationId} is already {$state->value}; will not re-seed.");
            }

            if (isset($existing['expected_digest']) && ! hash_equals((string) $existing['expected_digest'], $digest)) {
                throw new ControlPlaneException("Token for operation {$operationId} is already armed with a different digest.");
            }
        }

        $this->files->writeJson($recordPath, [
            'operation_id' => $operationId,
            'state' => TokenState::Seeded->value,
            'expected_digest' => $digest,
            'bindings' => $bindings,
            'seeded_at' => $this->now(),
            'claimed_at' => null,
            'consumed_at' => null,
            'invalidated_reason' => null,
            'failed_attempts' => (int) ($existing['failed_attempts'] ?? 0),
            'generation' => (int) ($existing['generation'] ?? 0),
        ], 0600);
    }

    /**
     * Attempt to claim the operation's token with a submitted plaintext token.
     *
     * The claim is the exclusive creation of a marker file, so only the first
     * concurrent caller wins. The submitted token's digest is compared to the
     * armed digest in constant time. On mismatch the claim is consumed and the
     * record invalidated so the operation requires a fresh token.
     */
    public function claim(string $operationId, string $submittedToken): ClaimOutcome
    {
        $recordPath = $this->root->tokenPath($operationId);
        $record = $this->files->readJson($recordPath);

        if ($record === null) {
            return ClaimOutcome::NotSeeded;
        }

        $currentState = TokenState::tryFrom((string) ($record['state'] ?? ''));
        if ($currentState !== TokenState::Seeded) {
            return ClaimOutcome::AlreadyClaimed;
        }

        $markerPath = $this->markerPath($operationId);
        // Exclusive-create guard: one claimant across concurrent POSTs.
        $marker = @fopen($markerPath, 'xb');
        if ($marker === false) {
            return ClaimOutcome::AlreadyClaimed;
        }
        if (fflush($marker) === false || fsync($marker) === false) {
            fclose($marker);

            throw new ControlPlaneException("Unable to persist token claim marker for operation {$operationId}.");
        }
        fclose($marker);

        $expected = (string) ($record['expected_digest'] ?? '');
        $submitted = hash('sha256', $submittedToken);
        $matched = $expected !== '' && hash_equals($expected, $submitted);

        if (! $matched) {
            @unlink($markerPath);
            $attempts = ((int) ($record['failed_attempts'] ?? 0)) + 1;
            $limitReached = $attempts >= self::MAX_FAILED_ATTEMPTS;
            $changes = $limitReached
                ? ['failed_attempts' => $attempts, 'invalidated_reason' => 'claim_token_mismatch_limit']
                : ['failed_attempts' => $attempts];
            $this->transition($recordPath, $record, $limitReached ? TokenState::Invalidated : TokenState::Seeded, $changes);

            return ClaimOutcome::Mismatch;
        }

        $this->transition($recordPath, $record, TokenState::Claimed, [
            'claimed_at' => $this->now(),
        ]);

        return ClaimOutcome::Won;
    }

    /**
     * Mark a claimed token consumed after the operation it authorized completes
     * or definitively aborts, so it can never authorize a later attempt.
     *
     * @throws ControlPlaneException When the token is not currently claimed.
     */
    public function consume(string $operationId): void
    {
        $this->transitionState($operationId, TokenState::Consumed, TokenState::Claimed, [
            'consumed_at' => $this->now(),
        ], 'consume');
    }

    /**
     * Invalidate a token immediately, recording the reason. Used on preflight
     * or activation abort so the operation requires a fresh armed token.
     */
    public function invalidate(string $operationId, string $reason): void
    {
        $recordPath = $this->root->tokenPath($operationId);
        $record = $this->files->readJson($recordPath);

        if ($record === null) {
            return;
        }

        $this->transition($recordPath, $record, TokenState::Invalidated, [
            'invalidated_reason' => $reason,
        ]);
    }

    /**
     * @return array<string, mixed>|null
     */
    public function record(string $operationId): ?array
    {
        return $this->files->readJson($this->root->tokenPath($operationId));
    }

    public function state(string $operationId): ?TokenState
    {
        $record = $this->record($operationId);

        if ($record === null) {
            return null;
        }

        return TokenState::tryFrom((string) ($record['state'] ?? ''));
    }

    public function markerPath(string $operationId): string
    {
        return $this->root->tokenPath($operationId).'.claim';
    }

    /**
     * @param  array<string, mixed>  $record
     * @param  array<string, mixed>  $changes
     */
    private function transition(string $recordPath, array $record, TokenState $state, array $changes): void
    {
        $record['state'] = $state->value;

        foreach ($changes as $key => $value) {
            $record[$key] = $value;
        }

        $this->files->writeJson($recordPath, $record, 0600);
    }

    /**
     * @param  array<string, mixed>  $changes
     *
     * @throws ControlPlaneException When the record is missing or the current
     *                               state is not the required prior state.
     */
    private function transitionState(string $operationId, TokenState $target, TokenState $required, array $changes, string $action): void
    {
        $recordPath = $this->root->tokenPath($operationId);
        $record = $this->files->readJson($recordPath);

        if ($record === null) {
            throw new ControlPlaneException("Cannot {$action} token: operation {$operationId} has no record.");
        }

        $current = TokenState::tryFrom((string) ($record['state'] ?? ''));
        $found = $current instanceof TokenState ? $current->value : 'unknown';

        if ($current !== $required) {
            throw new ControlPlaneException("Cannot {$action} token for operation {$operationId}: expected {$required->value}, found {$found}.");
        }

        $this->transition($recordPath, $record, $target, $changes);
    }

    private function now(): string
    {
        return now()->toIso8601String();
    }
}
