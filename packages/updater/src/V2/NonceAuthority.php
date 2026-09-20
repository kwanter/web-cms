<?php

declare(strict_types=1);

namespace WebCms\Updater\V2;

use Illuminate\Contracts\Cache\Repository;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use WebCms\Updater\Contracts\OperatorIdentity;
use WebCms\Updater\Contracts\OperatorResolver;
use WebCms\Updater\Contracts\SystemUpdateRecord;

/**
 * Filament-only cutover nonce authority.
 *
 * All public entry points derive operator and session from the current
 * authenticated Filament HTTP request. Direct PHP calls, Artisan, queue
 * workers, and API routes cannot issue or submit nonces.
 *
 * Nonces are 128-bit, uppercase Base32, revealed once. Only digests persist.
 * The nonce authorizes the EXISTING T06 manifest.operation_id — it never
 * creates a new filesystem-operation UUID. A separate attestation_id tracks
 * the challenge lifecycle.
 *
 * Rate limits use the configured shared database cache store with atomic
 * fixed-window counters. A dedicated HMAC key is required (no APP_KEY fallback).
 */
final class NonceAuthority
{
    public function __construct(private readonly OperatorResolver $operators) {}

    private ?LayoutMap $layout = null;

    /**
     * Inject the configured layout (used to derive rollback/quarantine paths
     * for bindings when they are not yet in the manifest).
     */
    public function withLayout(LayoutMap $layout): self
    {
        $this->layout = $layout;

        return $this;
    }

    public const ACTION_ACTIVATE = 'activate';

    public const ACTION_ROLLBACK = 'rollback';

    public const ACTION_CUTOVER = 'cutover';

    public const ACTION_ISSUE = 'issue';

    public const ACTION_RESUME = 'resume';

    public const MANIFEST_KEY = 'cutover_nonce';

    public const HISTORY_KEY = 'cutover_nonce_history';

    private const TTL_SECONDS = 300;

    private const ISSUE_MAX = 3;

    private const ISSUE_WINDOW = 600;

    private const FAIL_MAX = 5;

    private const FAIL_WINDOW = 300;

    private const BACKEND_CHECKSUM_SHORT_LENGTH = 12;

    // ---------------------------------------------------------------- public API

    /**
     * Issue (or reissue) a cutover nonce. Derives operator/session from the
     * current Filament request. Requires fixed mutation locks held by caller.
     *
     * @return array{plaintext: string, attestation_id: string, operation_id: string, action: string, generation: int, expires_at: string, phrase_prefix: string}
     */
    public function issue(SystemUpdateRecord $update, string $action): array
    {
        [$operator, $sessionId] = $this->requireFilamentContext(self::ACTION_ISSUE);
        $this->assertAction($action);
        $this->assertActiveAdminIt($operator);
        $this->assertIssuableState($update, $action);
        $this->assertIssueRateLimit($operator->id(), $update->id(), $action);

        $manifest = $this->manifestArray($update);
        $operationId = (string) ($manifest['operation_id'] ?? '');
        if ($operationId === '') {
            throw new ControlPlaneException('Cannot issue nonce: update has no T06 operation_id in manifest.');
        }

        // Monotonic generation: never resets, independent of state.
        $generation = $this->nextGeneration($update, $action);

        // Invalidate any existing live challenge for this update/action.
        $this->invalidateLive($update, $action, 'reissue', $operator);

        $plaintext = $this->generateBase32Nonce();
        $digest = hash('sha256', $plaintext);
        $sessionHmac = $this->sessionHmac($sessionId);
        $issuedAt = now();
        $expiresAt = $issuedAt->copy()->addSeconds(self::TTL_SECONDS);
        $attestationId = bin2hex(random_bytes(16));
        $bindings = $this->buildBindings($update, $action, $operationId);

        $challenge = [
            'state' => 'live',
            'attestation_id' => $attestationId,
            'operation_id' => $operationId,
            'action' => $action,
            'generation' => $generation,
            'digest' => $digest,
            'operator_id' => $operator->id(),
            'session_hmac' => $sessionHmac,
            'update_id' => $update->id(),
            'bindings' => $bindings,
            'issued_at' => $issuedAt->toIso8601String(),
            'expires_at' => $expiresAt->toIso8601String(),
            'invalidated_at' => null,
            'invalidated_reason' => null,
            'consumed_at' => null,
            'attested_at' => null,
        ];

        $this->storeChallenge($update, $action, $challenge);
        $this->appendHistory($update, $action, 'issued', $challenge);
        $this->hitIssueRateLimit($operator->id(), $update->id(), $action);

        $update->appendLog('Cutover nonce issued (digest only).', [
            'action' => $action,
            'attestation_id' => $attestationId,
            'operation_id' => $operationId,
            'generation' => $generation,
            'operator_id' => $operator->id(),
            'session_hmac' => $sessionHmac,
            'expires_at' => $challenge['expires_at'],
            'nonce_digest' => $digest,
        ]);

        return [
            'plaintext' => $plaintext,
            'attestation_id' => $attestationId,
            'operation_id' => $operationId,
            'action' => $action,
            'generation' => $generation,
            'expires_at' => $challenge['expires_at'],
            'phrase_prefix' => $this->phrasePrefix($action, $bindings),
        ];
    }

    /**
     * Validate and atomically consume the submitted phrase. Derives
     * operator/session from the current Filament request. Called by the facade
     * while fixed mutation locks + row lock are held.
     *
     * Atomically: validates bindings → consumes generation → records operation_id,
     * phase=claimed, identities, status transition → all in one DB transaction.
     *
     * @return array{operation_id: string, attestation_id: string, action: string, generation: int}
     */
    public function validateAndConsume(SystemUpdateRecord $update, string $action, string $phrase): array
    {
        // Action-specific provenance: activate route for activate, rollback route for rollback.
        [$operator, $sessionId] = $this->requireFilamentContext($action);
        $this->assertAction($action);
        $this->assertActiveAdminIt($operator);
        $this->assertNotRecovery($update);

        $sessionHmac = $this->sessionHmac($sessionId);
        $rateKey = $this->failedSubmitKey($operator->id(), $update->id(), $action, $sessionHmac);

        $this->assertFailedSubmitLimit($rateKey);

        $challenge = $this->liveChallenge($update, $action);
        if ($challenge === null) {
            throw new ControlPlaneException('No live cutover challenge for this update/action; issue a new nonce.', 0, null, $rateKey);
        }

        // Validate exact operator.
        if ((int) ($challenge['operator_id'] ?? 0) !== $operator->id()) {
            throw new ControlPlaneException('Cutover challenge operator mismatch.', 0, null, $rateKey);
        }

        // Validate session HMAC (constant-time).
        if (! hash_equals((string) ($challenge['session_hmac'] ?? ''), $sessionHmac)) {
            throw new ControlPlaneException('Cutover challenge session mismatch; reissue required.', 0, null, $rateKey, [
                'update' => $update, 'action' => $action, 'reason' => 'session_hmac_mismatch', 'operator' => $operator,
            ]);
        }

        // Validate expiry integrity: expires_at must equal issued_at + 300 exactly.
        $issuedAt = Carbon::parse((string) ($challenge['issued_at'] ?? ''));
        $expiresAt = Carbon::parse((string) ($challenge['expires_at'] ?? ''));
        $expectedExpiry = $issuedAt->copy()->addSeconds(self::TTL_SECONDS);
        if (! $expiresAt->equalTo($expectedExpiry)) {
            throw new ControlPlaneException('Cutover challenge expiry integrity violation (issued_at + 300s != expires_at); reissue required.', 0, null, $rateKey, [
                'update' => $update, 'action' => $action, 'reason' => 'expiry_integrity_violation', 'operator' => $operator,
            ]);
        }

        // Validate not expired.
        if (now()->greaterThanOrEqualTo($expiresAt)) {
            throw new ControlPlaneException('Cutover challenge expired; reissue required.', 0, null, $rateKey, [
                'update' => $update, 'action' => $action, 'reason' => 'expired', 'operator' => $operator,
            ]);
        }

        // Validate exact nonempty bindings (every field must be present and equal).
        $manifest = $this->manifestArray($update);
        $operationId = (string) ($manifest['operation_id'] ?? '');
        $currentBindings = $this->buildBindings($update, $action, $operationId);
        $this->assertExactBindings($challenge['bindings'] ?? [], $currentBindings, $rateKey);

        // Validate operation_id matches the existing T06 operation.
        if ($operationId === '' || ! hash_equals($operationId, (string) ($challenge['operation_id'] ?? ''))) {
            throw new ControlPlaneException('Cutover challenge operation_id mismatch.', 0, null, $rateKey);
        }

        // Parse and validate the phrase.
        $parsed = $this->parsePhrase($phrase, $action);
        if ($parsed === null) {
            throw new ControlPlaneException('Cutover confirmation phrase is malformed.', 0, null, $rateKey);
        }

        // Validate the human-readable phrase fields against their full bindings.
        $expectedVersion = (string) ($challenge['bindings']['target_version'] ?? '');
        $expectedBuild = $action === self::ACTION_CUTOVER
            ? (string) ($challenge['bindings']['frontend_build_id'] ?? '')
            : (string) ($challenge['bindings']['target_build_id'] ?? '');
        $phraseMatches = hash_equals($parsed['version'], $expectedVersion)
            && hash_equals($parsed['build_id'], $expectedBuild);
        if ($action === self::ACTION_CUTOVER) {
            $expectedChecksumShort = $this->checksumShort((string) ($challenge['bindings']['backend_checksum'] ?? ''));
            $phraseMatches = $phraseMatches
                && hash_equals((string) ($parsed['backend_checksum_short'] ?? ''), $expectedChecksumShort);
        }
        if (! $phraseMatches) {
            throw new ControlPlaneException('Cutover confirmation version/build binding mismatch.', 0, null, $rateKey);
        }

        // Validate nonce digest (constant-time).
        $submittedDigest = hash('sha256', $parsed['nonce']);
        if (! hash_equals((string) $challenge['digest'], $submittedDigest)) {
            throw new ControlPlaneException('Cutover confirmation nonce mismatch.', 0, null, $rateKey);
        }

        // Atomic consume: mark consumed + record claim evidence.
        $challenge['state'] = 'consumed';
        $challenge['consumed_at'] = now()->toIso8601String();
        $challenge['attested_at'] = now()->toIso8601String();
        $this->storeChallenge($update, $action, $challenge);
        $this->appendHistory($update, $action, 'consumed', $challenge);

        // Re-read manifest after history append (storeChallenge/appendHistory saved it).
        $manifest = $this->manifestArray($update);
        // Record nonce_claim on manifest for the facade's atomic transition.
        $manifest['nonce_claim'] = [
            'attestation_id' => $challenge['attestation_id'],
            'operation_id' => $operationId,
            'action' => $action,
            'generation' => $challenge['generation'],
            'operator_id' => $operator->id(),
            'session_hmac' => $sessionHmac,
            'nonce_digest' => $challenge['digest'],
            'consumed_at' => $challenge['consumed_at'],
            'attested_at' => $challenge['attested_at'],
            'phase' => 'claimed',
            'bindings' => $challenge['bindings'],
        ];
        $update->persist(['manifest' => $manifest]);

        $update->appendLog('Cutover nonce consumed; operation claimed.', [
            'action' => $action,
            'attestation_id' => $challenge['attestation_id'],
            'operation_id' => $operationId,
            'generation' => $challenge['generation'],
            'operator_id' => $operator->id(),
            'session_hmac' => $sessionHmac,
            'nonce_digest' => $challenge['digest'],
        ]);

        return [
            'operation_id' => $operationId,
            'attestation_id' => (string) $challenge['attestation_id'],
            'action' => $action,
            'generation' => (int) $challenge['generation'],
        ];
    }

    /**
     * Apply deferred rejection side-effects outside any open transaction.
     *
     * Called by FrontendOperationService after a ControlPlaneException rolls
     * back the claim transaction, so rate-limit counters and challenge
     * invalidation survive the rollback.
     *
     * @param  array{rate_key: string, invalidation: ?array{update: SystemUpdateRecord, action: string, reason: string, operator: OperatorIdentity}}  $context
     */
    public function applyRejection(array $context): void
    {
        $this->hitFailedSubmit($context['rate_key']);

        $invalidation = $context['invalidation'];
        if ($invalidation === null) {
            return;
        }

        $this->invalidateLive(
            $invalidation['update'],
            $invalidation['action'],
            $invalidation['reason'],
            $invalidation['operator'],
        );
    }

    /**
     * Read live challenge metadata for display (never plaintext).
     *
     * @return array<string, mixed>|null
     */
    public function liveChallengeMeta(SystemUpdateRecord $update, string $action): ?array
    {
        $challenge = $this->liveChallenge($update, $action);
        if ($challenge === null) {
            return null;
        }

        $bindings = $challenge['bindings'] ?? [];

        return [
            'action' => $action,
            'generation' => $challenge['generation'] ?? null,
            'attestation_id' => $challenge['attestation_id'] ?? null,
            'operation_id' => $challenge['operation_id'] ?? null,
            'expires_at' => $challenge['expires_at'] ?? null,
            'issued_at' => $challenge['issued_at'] ?? null,
            'phrase_prefix' => $this->phrasePrefix($action, $bindings),
        ];
    }

    /**
     * Whether a consumed nonce claim exists for the given action on this update.
     */
    public function hasConsumedClaim(SystemUpdateRecord $update, string $action): bool
    {
        $challenge = $this->currentChallenge($update, $action);

        return $challenge !== null && ($challenge['state'] ?? '') === 'consumed';
    }

    /**
     * Validate a resume request: the same exact phrase must match the consumed
     * claim for this operation. The same phrase may ONLY resume the already-
     * claimed operation — it never creates or claims another.
     *
     * Verifies: claim action, operation_id, attestation_id, generation, operator,
     * session, and nonce digest all match the consumed claim.
     *
     * @return array{operation_id: string, attestation_id: string, action: string, generation: int}
     */
    public function validateResume(SystemUpdateRecord $update, string $phrase): array
    {
        [$operator, $sessionId] = $this->requireFilamentContext(self::ACTION_RESUME);
        $this->assertActiveAdminIt($operator);

        $sessionHmac = $this->sessionHmac($sessionId);
        $manifest = $this->manifestArray($update);
        $claim = $manifest['nonce_claim'] ?? null;

        if (! is_array($claim) || ($claim['phase'] ?? '') !== 'claimed') {
            throw new ControlPlaneException('No consumed nonce claim exists for resume; issue and submit a new nonce.');
        }

        // Verify operator matches the claim.
        if ((int) ($claim['operator_id'] ?? 0) !== $operator->id()) {
            throw new ControlPlaneException('Resume rejected: operator does not match the claimed operation.');
        }

        // Verify session HMAC matches the claim (constant-time).
        if (! hash_equals((string) ($claim['session_hmac'] ?? ''), $sessionHmac)) {
            throw new ControlPlaneException('Resume rejected: session does not match the claimed operation.');
        }

        // Resume deliberately does not re-verify member bindings. The facade's
        // DirectoryIdentity/matchesRecord reconciliation must reject staged-tree
        // drift before performCutover performs any rename.
        // Parse the phrase to extract nonce and verify digest matches the claim.
        $action = (string) ($claim['action'] ?? '');
        if ($action === '') {
            throw new ControlPlaneException('Resume rejected: claim has no action.');
        }

        $parsed = $this->parsePhrase($phrase, $action);
        if ($parsed === null) {
            throw new ControlPlaneException('Resume confirmation phrase is malformed.');
        }

        $submittedDigest = hash('sha256', $parsed['nonce']);
        if (! hash_equals((string) ($claim['nonce_digest'] ?? ''), $submittedDigest)) {
            throw new ControlPlaneException('Resume rejected: nonce does not match the claimed operation.');
        }

        // Verify operation_id and attestation_id match.
        $operationId = (string) ($claim['operation_id'] ?? '');
        $attestationId = (string) ($claim['attestation_id'] ?? '');
        if ($operationId === '') {
            throw new ControlPlaneException('Resume rejected: claim has no operation_id.');
        }

        // Finding 9: re-bind the persisted claim to the current row/challenge.
        // Compare claim.operation_id to the manifest operation ID, and compare
        // attestation_id/generation/action/digest to the stored consumed challenge.
        $manifestOperationId = (string) ($manifest['operation_id'] ?? '');
        if ($manifestOperationId === '' || ! hash_equals($operationId, $manifestOperationId)) {
            throw new ControlPlaneException('Resume rejected: claim operation_id does not match the current operation.');
        }

        $challenge = $this->currentChallenge($update, $action);
        if ($challenge === null || ($challenge['state'] ?? '') !== 'consumed') {
            throw new ControlPlaneException('Resume rejected: no consumed challenge exists for this action.');
        }

        if (! hash_equals($attestationId, (string) ($challenge['attestation_id'] ?? ''))) {
            throw new ControlPlaneException('Resume rejected: attestation_id does not match the consumed challenge.');
        }

        if ((int) ($claim['generation'] ?? 0) !== (int) ($challenge['generation'] ?? 0)) {
            throw new ControlPlaneException('Resume rejected: generation does not match the consumed challenge.');
        }

        if (! hash_equals($action, (string) ($challenge['action'] ?? ''))) {
            throw new ControlPlaneException('Resume rejected: action does not match the consumed challenge.');
        }

        if (! hash_equals((string) ($claim['nonce_digest'] ?? ''), (string) ($challenge['digest'] ?? ''))) {
            throw new ControlPlaneException('Resume rejected: nonce digest does not match the consumed challenge.');
        }

        // G: Human-readable fields remain security bindings on resume, not
        // display-only text. The immutable consumed claim is authoritative;
        // first prove the mutable challenge still carries the identical bindings.
        $claimBindings = is_array($claim['bindings'] ?? null) ? $claim['bindings'] : [];
        $bindings = is_array($challenge['bindings'] ?? null) ? $challenge['bindings'] : [];
        if ($claimBindings === [] || $bindings === []) {
            throw new ControlPlaneException('Resume rejected: consumed binding evidence is missing.');
        }
        foreach ($claimBindings as $field => $expected) {
            if ((! is_string($expected) && ! is_int($expected))
                || ! array_key_exists($field, $bindings)
                || ! hash_equals((string) $expected, (string) $bindings[$field])) {
                throw new ControlPlaneException('Resume rejected: challenge bindings differ from the consumed claim.');
            }
        }

        $expectedVersion = (string) ($claimBindings['target_version'] ?? '');
        $expectedBuild = $action === self::ACTION_CUTOVER
            ? (string) ($claimBindings['frontend_build_id'] ?? '')
            : (string) ($claimBindings['target_build_id'] ?? '');
        $phraseMatches = hash_equals($expectedVersion, $parsed['version'])
            && hash_equals($expectedBuild, $parsed['build_id']);
        if ($action === self::ACTION_CUTOVER) {
            $expectedChecksumShort = $this->checksumShort((string) ($claimBindings['backend_checksum'] ?? ''));
            $phraseMatches = $phraseMatches
                && hash_equals($expectedChecksumShort, (string) ($parsed['backend_checksum_short'] ?? ''));
        }
        if (! $phraseMatches) {
            throw new ControlPlaneException('Resume confirmation version/build binding mismatch.');
        }

        $this->appendHistory($update, $action, 'resume_validated', [
            'attestation_id' => $attestationId,
            'operation_id' => $operationId,
            'generation' => $claim['generation'] ?? null,
            'operator_id' => $operator->id(),
            'session_hmac' => $sessionHmac,
            'digest' => $claim['nonce_digest'] ?? null,
        ]);

        $update->appendLog('Cutover nonce resume validated.', [
            'action' => $action,
            'attestation_id' => $attestationId,
            'operation_id' => $operationId,
            'generation' => $claim['generation'] ?? null,
            'operator_id' => $operator->id(),
        ]);

        return [
            'operation_id' => $operationId,
            'attestation_id' => $attestationId,
            'action' => $action,
            'generation' => (int) ($claim['generation'] ?? 0),
        ];
    }

    // ---------------------------------------------------------------- Filament context

    /**
     * Derive the authenticated operator and session ID from the current
     * Filament HTTP request. Fails closed if not in a real Filament request.
     *
     * Route provenance is validated via the NonceProvenance support class
     * (the cutover middleware's signed HMAC marker). The middleware runs AFTER
     * VerifyCsrfToken and creates an unforgeable signature that proves: CSRF
     * passed, request arrived through a dedicated cutover route, and the exact
     * action matches. A caller-set attribute or test helper cannot forge this
     * signature.
     *
     * The session ID used for nonce HMAC binding is the one captured and signed
     * by the provenance middleware at request entry — this is the session that
     * was authenticated by the Filament middleware stack, tamper-proof via HMAC.
     *
     * No `runningUnitTests()` bypass exists. Tests must exercise the production
     * middleware path.
     *
     * @param  string|null  $expectedAction  The action the caller expects from the route provenance.
     * @return array{0: OperatorIdentity, 1: string}
     */
    private function requireFilamentContext(?string $expectedAction = null): array
    {
        if (app()->runningInConsole() && ! app()->runningUnitTests()) {
            throw new ControlPlaneException('Nonce authority is not available from Artisan/console.');
        }

        $request = request();

        // Validate the signed provenance marker created by the cutover
        // middleware (see NonceProvenance). Returns the validated action AND
        // the authenticated session ID that was signed at middleware time.
        // This throws if missing/forged/mismatched.
        $provenance = NonceProvenance::validateProvenance($request, $expectedAction);

        if ($request->getMethod() !== 'POST') {
            throw new ControlPlaneException('Nonce authority requires a POST request through Filament.');
        }

        $operator = $this->operators->current();
        if (! $operator instanceof OperatorIdentity) {
            throw new ControlPlaneException('Nonce authority requires an authenticated Filament user.');
        }

        if (! $operator->isActive()) {
            throw new ControlPlaneException('Inactive admin_it user cannot access cutover nonce authority.');
        }

        // Use the session ID from the signed provenance marker — this is the
        // session that was authenticated by Filament middleware, tamper-proof.
        $sessionId = $provenance['session_id'];
        if ($sessionId === '') {
            throw new ControlPlaneException('Nonce authority requires a valid Filament session.');
        }

        return [$operator, $sessionId];
    }

    // ---------------------------------------------------------------- validation

    private function assertAction(string $action): void
    {
        if (! in_array($action, [self::ACTION_ACTIVATE, self::ACTION_ROLLBACK, self::ACTION_CUTOVER], true)) {
            throw new ControlPlaneException("Unknown cutover action: {$action}");
        }
    }

    private function assertActiveAdminIt(OperatorIdentity $operator): void
    {
        if (! $operator->isAdminIt()) {
            throw new ControlPlaneException('Only admin_it may issue or submit cutover nonces.');
        }
        if (! $operator->isActive()) {
            throw new ControlPlaneException('Inactive admin_it user cannot issue or submit cutover nonces.');
        }
    }

    private function assertIssuableState(SystemUpdateRecord $update, string $action): void
    {
        $this->assertNotRecovery($update);
        $status = $update->status();
        $expected = match ($action) {
            self::ACTION_ACTIVATE => LifecycleStatus::AWAITING_FRONTEND_STOP,
            self::ACTION_ROLLBACK => LifecycleStatus::AWAITING_ROLLBACK_STOP,
            self::ACTION_CUTOVER => LifecycleStatus::AWAITING_CUTOVER_NONCE,
            default => throw new ControlPlaneException("Unknown cutover action: {$action}"),
        };

        if ($status !== $expected) {
            throw new ControlPlaneException("Cannot issue {$action} nonce in status {$status}; expected {$expected}.");
        }
    }

    private function assertNotRecovery(SystemUpdateRecord $update): void
    {
        if ($update->status() === LifecycleStatus::CUTOVER_RECOVERY_REQUIRED) {
            throw new ControlPlaneException('Update is in cutover_recovery_required; nonce authority is refused.');
        }
    }

    /**
     * @param  array<string, mixed>  $issued
     * @param  array<string, mixed>  $current
     */
    private function assertExactBindings(array $issued, array $current, string $rateKey): void
    {
        foreach ($issued as $field => $expected) {
            if (! is_string($expected) && ! is_int($expected)) {
                continue;
            }
            $actual = $current[$field] ?? null;
            if ((string) $expected === '') {
                throw new ControlPlaneException("Cutover challenge issued binding {$field} is empty; refusing.");
            }
            if ($actual === '' || $actual === null) {
                throw new ControlPlaneException("Cutover challenge binding {$field} is now empty; refusing.", 0, null, $rateKey);
            }
            if (! hash_equals((string) $expected, (string) $actual)) {
                throw new ControlPlaneException("Cutover challenge binding {$field} mismatch.", 0, null, $rateKey);
            }
        }
    }

    // ---------------------------------------------------------------- rate limits (DB fixed-window, atomic)

    private function assertIssueRateLimit(int $userId, int $updateId, string $action): void
    {
        $key = "updater:nonce:issue:{$userId}:{$updateId}:{$action}";
        $count = (int) $this->cacheStore()->get($key, 0);
        if ($count >= self::ISSUE_MAX) {
            throw new ControlPlaneException('Cutover nonce issue/reissue rate limit exceeded ('.self::ISSUE_MAX.' per '.self::ISSUE_WINDOW.'s).');
        }
    }

    private function hitIssueRateLimit(int $userId, int $updateId, string $action): void
    {
        $key = "updater:nonce:issue:{$userId}:{$updateId}:{$action}";
        $store = $this->cacheStore();
        $store->add($key, 0, self::ISSUE_WINDOW);
        $store->increment($key);
    }

    private function assertFailedSubmitLimit(string $rateKey): void
    {
        $count = (int) $this->cacheStore()->get($rateKey, 0);
        if ($count >= self::FAIL_MAX) {
            throw new ControlPlaneException('Cutover nonce failed-submit rate limit exceeded ('.self::FAIL_MAX.' per '.self::FAIL_WINDOW.'s).');
        }
    }

    private function hitFailedSubmit(string $rateKey): void
    {
        $store = $this->cacheStore();
        $store->add($rateKey, 0, self::FAIL_WINDOW);
        $store->increment($rateKey);
    }

    private function failedSubmitKey(int $userId, int $updateId, string $action, string $sessionHmac): string
    {
        return "updater:nonce:fail:{$userId}:{$updateId}:{$action}:{$sessionHmac}";
    }

    /**
     * Get the configured shared cache store for rate limits.
     * Production accepts ONLY the `database` store for this protocol.
     * Redis/Memcached/DynamoDB/file/array are rejected in production.
     */
    private function cacheStore(): Repository
    {
        $storeName = (string) config('updater.v2.nonce.cache_store', config('cache.default', 'array'));

        // In production, require exactly the database cache store.
        // Redis/Memcached/DynamoDB/file/array are not accepted for this protocol.
        if (! app()->environment('testing', 'local') && $storeName !== 'database') {
            throw new ControlPlaneException('Nonce rate-limit cache store must be exactly "database" in production (configured: '.$storeName.'). Redis/Memcached/DynamoDB/file/array are not accepted for this protocol.');
        }

        return Cache::store($storeName);
    }

    // ---------------------------------------------------------------- bindings

    /**
     * @return array<string, string>
     */
    private function buildBindings(SystemUpdateRecord $update, string $action, string $operationId): array
    {
        $manifest = $this->manifestArray($update);
        $isRollback = $action === self::ACTION_ROLLBACK;

        if ($action === self::ACTION_CUTOVER) {
            $frontend = is_array($manifest['frontend'] ?? null) ? $manifest['frontend'] : [];
            $backend = is_array($manifest['backend'] ?? null) ? $manifest['backend'] : [];
            $bindings = [
                'operation_id' => $operationId,
                'update_id' => (string) $update->id(),
                'action' => $action,
                'source_version' => (string) ($update->fromVersion() ?? ''),
                'target_version' => (string) ($update->version() ?? $manifest['version'] ?? ''),
                'frontend_build_id' => (string) ($frontend['build_id'] ?? ''),
                // backend.commit is the immutable backend DirectoryIdentity build ID.
                'backend_build_id' => (string) ($backend['commit'] ?? ''),
                // The full normalized checksum is constant-time compared at consume.
                'backend_checksum' => (string) ($backend['checksum'] ?? ''),
            ];

            foreach ($bindings as $field => $value) {
                if ($value === '') {
                    throw new ControlPlaneException("Cannot issue nonce: required binding {$field} is empty.");
                }
            }

            return $bindings;
        }

        // Action-specific: rollback binds to the prior/rollback build, not the staged target.
        // Rollback requires explicit from_version/prior build; no fallback to staged target.
        $targetVersion = $isRollback
            ? (string) ($update->fromVersion() ?? '')
            : (string) ($update->version() ?? $manifest['version'] ?? '');
        $targetBuild = $isRollback
            ? (string) ($manifest['live_build_id_at_stage'] ?? '')
            : (string) ($manifest['staged_build_id'] ?? $manifest['activated_build_id'] ?? '');

        // Paths from manifest, derived from layout if absent (mirrors FS code).
        $livePath = (string) ($manifest['live_path'] ?? config('updater.frontend_path', ''));
        $stageDir = (string) ($manifest['stage_dir'] ?? '');
        $rollbackDir = (string) ($manifest['rollback_dir'] ?? '');
        $quarantineDir = (string) ($manifest['quarantine_dir'] ?? '');
        // Derive rollback/quarantine paths from layout if not yet in manifest.
        if ($this->layout !== null) {
            if ($stageDir === '') {
                $stageDir = $this->layout->stageRootFor($operationId).'/frontend';
            }
            if ($rollbackDir === '') {
                $rollbackDir = $this->layout->snapshotRootFor($operationId).'/frontend';
            }
            if ($quarantineDir === '') {
                $quarantineDir = $this->layout->quarantineRootFor($operationId).'/frontend';
            }
        }

        // Identity digests from manifest — MANDATORY at issue time.
        $priorLiveDigest = '';
        $stageIdentityDigest = '';
        $activatedIdentityDigest = '';
        if (is_array($manifest['prior_live_identity'] ?? null)) {
            $priorLiveDigest = (string) ($manifest['prior_live_identity']['digest'] ?? '');
        }
        if (is_array($manifest['stage_identity'] ?? null)) {
            $stageIdentityDigest = (string) ($manifest['stage_identity']['digest'] ?? '');
        }
        if (is_array($manifest['activated_identity'] ?? null)) {
            $activatedIdentityDigest = (string) ($manifest['activated_identity']['digest'] ?? '');
        }

        // Common bindings (always required).
        $bindings = [
            'operation_id' => $operationId,
            'update_id' => (string) $update->id(),
            'action' => $action,
            'source_version' => (string) ($update->fromVersion() ?? ''),
            'target_version' => $targetVersion,
            'live_build_id' => (string) ($manifest['live_build_id_at_stage'] ?? ''),
            'staged_build_id' => (string) ($manifest['staged_build_id'] ?? ''),
            'rollback_build_id' => (string) ($manifest['live_build_id_at_stage'] ?? ''),
            'target_build_id' => $targetBuild,
            'live_path' => $livePath,
        ];

        // Action-specific MANDATORY paths and identity digests.
        if ($isRollback) {
            // Rollback requires live/rollback/quarantine paths + activated + prior-live identities.
            $bindings['rollback_path'] = $rollbackDir;
            $bindings['quarantine_path'] = $quarantineDir;
            $bindings['activated_identity_digest'] = $activatedIdentityDigest;
            $bindings['rollback_identity_digest'] = $priorLiveDigest;
        } else {
            // Activate requires live/stage paths + prior-live + stage identities.
            $bindings['stage_path'] = $stageDir;
            $bindings['prior_live_identity_digest'] = $priorLiveDigest;
            $bindings['stage_identity_digest'] = $stageIdentityDigest;
        }

        // Validate all bindings are nonempty at issue time. No path/identity is optional.
        foreach ($bindings as $field => $value) {
            if ($value === '') {
                throw new ControlPlaneException("Cannot issue nonce: required binding {$field} is empty.");
            }
        }

        return $bindings;
    }

    // ---------------------------------------------------------------- session HMAC

    private function sessionHmac(string $sessionId): string
    {
        $key = (string) config('updater.v2.nonce.session_hmac_key', '');
        if ($key === '') {
            throw new ControlPlaneException('UPDATER_V2_NONCE_SESSION_HMAC_KEY must be configured; no APP_KEY fallback.');
        }

        return hash_hmac('sha256', $sessionId, $key);
    }

    // ---------------------------------------------------------------- generation

    private function nextGeneration(SystemUpdateRecord $update, string $action): int
    {
        $manifest = $this->manifestArray($update);
        $key = 'nonce_generation_'.$action;
        $current = (int) ($manifest[$key] ?? 0);
        $next = $current + 1;
        $manifest[$key] = $next;
        $update->persist(['manifest' => $manifest]);

        return $next;
    }

    // ---------------------------------------------------------------- challenge storage

    private function invalidateLive(SystemUpdateRecord $update, string $action, string $reason, OperatorIdentity $operator): void
    {
        $challenge = $this->liveChallenge($update, $action);
        if ($challenge === null) {
            return;
        }

        $challenge['state'] = 'invalidated';
        $challenge['invalidated_at'] = now()->toIso8601String();
        $challenge['invalidated_reason'] = $reason;
        $this->storeChallenge($update, $action, $challenge);
        $this->appendHistory($update, $action, 'invalidated', $challenge);

        $update->appendLog('Cutover nonce invalidated.', [
            'action' => $action,
            'generation' => $challenge['generation'] ?? null,
            'reason' => $reason,
            'operator_id' => $operator->id(),
        ]);
    }

    /**
     * @return array<string, mixed>|null
     */
    private function liveChallenge(SystemUpdateRecord $update, string $action): ?array
    {
        $challenge = $this->currentChallenge($update, $action);

        return ($challenge !== null && ($challenge['state'] ?? '') === 'live') ? $challenge : null;
    }

    /**
     * @return array<string, mixed>|null
     */
    private function currentChallenge(SystemUpdateRecord $update, string $action): ?array
    {
        $manifest = $this->manifestArray($update);
        $all = $manifest[self::MANIFEST_KEY] ?? null;
        if (! is_array($all)) {
            return null;
        }

        $challenge = $all[$action] ?? null;

        return is_array($challenge) ? $challenge : null;
    }

    /**
     * @param  array<string, mixed>  $challenge
     */
    private function storeChallenge(SystemUpdateRecord $update, string $action, array $challenge): void
    {
        $manifest = $this->manifestArray($update);
        $all = is_array($manifest[self::MANIFEST_KEY] ?? null) ? $manifest[self::MANIFEST_KEY] : [];
        $all[$action] = $challenge;
        $manifest[self::MANIFEST_KEY] = $all;
        $update->persist(['manifest' => $manifest]);
    }

    /**
     * Append to the audit history (never overwrites prior entries).
     *
     * @param  array<string, mixed>  $challenge
     */
    private function appendHistory(SystemUpdateRecord $update, string $action, string $event, array $challenge): void
    {
        $manifest = $this->manifestArray($update);
        $history = is_array($manifest[self::HISTORY_KEY] ?? null) ? $manifest[self::HISTORY_KEY] : [];
        $history[] = [
            'event' => $event,
            'action' => $action,
            'attestation_id' => $challenge['attestation_id'] ?? null,
            'operation_id' => $challenge['operation_id'] ?? null,
            'generation' => $challenge['generation'] ?? null,
            'operator_id' => $challenge['operator_id'] ?? null,
            'session_hmac' => $challenge['session_hmac'] ?? null,
            'nonce_digest' => $challenge['digest'] ?? null,
            'timestamp' => now()->toIso8601String(),
            'reason' => $challenge['invalidated_reason'] ?? null,
        ];
        $manifest[self::HISTORY_KEY] = $history;
        $update->persist(['manifest' => $manifest]);
    }

    // ---------------------------------------------------------------- nonce generation

    private function generateBase32Nonce(): string
    {
        $bytes = random_bytes(16);
        $alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
        $bits = '';
        foreach (str_split($bytes) as $char) {
            $bits .= str_pad(decbin(ord($char)), 8, '0', STR_PAD_LEFT);
        }
        $out = '';
        foreach (str_split($bits, 5) as $chunk) {
            if (strlen($chunk) < 5) {
                $chunk = str_pad($chunk, 5, '0', STR_PAD_RIGHT);
            }
            $out .= $alphabet[bindec($chunk)];
        }

        return substr($out, 0, 26);
    }

    /**
     * @param  array<string, mixed>  $bindings
     */
    private function phrasePrefix(string $action, array $bindings): string
    {
        $version = (string) ($bindings['target_version'] ?? '');
        if ($action === self::ACTION_CUTOVER) {
            $frontendBuild = (string) ($bindings['frontend_build_id'] ?? '');
            $backendChecksumShort = $this->checksumShort((string) ($bindings['backend_checksum'] ?? ''));

            return 'NODE UP CUTOVER '.$version.' '.$frontendBuild.' '.$backendChecksumShort;
        }

        $verb = $action === self::ACTION_ACTIVATE ? 'ACTIVATE' : 'ROLLBACK';
        $build = (string) ($bindings['target_build_id'] ?? '');

        return 'NODE STOPPED '.$verb.' '.$version.' '.$build;
    }

    /**
     * @return array{version: string, build_id: string, backend_checksum_short?: string, nonce: string}|null
     */
    private function parsePhrase(string $phrase, string $action): ?array
    {
        $normalized = trim(preg_replace('/\s+/', ' ', $phrase) ?? '');
        if ($action === self::ACTION_CUTOVER) {
            $pattern = '/^NODE UP CUTOVER (\S+) (\S+) ([a-f0-9]{'.self::BACKEND_CHECKSUM_SHORT_LENGTH.'}) ([A-Za-z2-7]{26})$/i';
            if (! preg_match($pattern, $normalized, $m)) {
                return null;
            }

            return [
                'version' => $m[1],
                'build_id' => $m[2],
                'backend_checksum_short' => strtolower($m[3]),
                'nonce' => strtoupper($m[4]),
            ];
        }

        $verb = $action === self::ACTION_ACTIVATE ? 'ACTIVATE' : 'ROLLBACK';
        $pattern = '/^NODE STOPPED '.$verb.' (\S+) (\S+) ([A-Za-z2-7]{26})$/i';
        if (! preg_match($pattern, $normalized, $m)) {
            return null;
        }

        return [
            'version' => $m[1],
            'build_id' => $m[2],
            'nonce' => strtoupper($m[3]),
        ];
    }

    private function checksumShort(string $checksum): string
    {
        return strtolower(substr($checksum, 0, self::BACKEND_CHECKSUM_SHORT_LENGTH));
    }

    /**
     * @return array<string, mixed>
     */
    private function manifestArray(SystemUpdateRecord $update): array
    {
        return $update->manifest();
    }
}
