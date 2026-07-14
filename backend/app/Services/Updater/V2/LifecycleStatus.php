<?php

declare(strict_types=1);

namespace App\Services\Updater\V2;

/**
 * SystemUpdate.status values for the updater-v2 two-phase frontend lifecycle.
 *
 * Stored in the existing free-form status column; legacy statuses remain valid
 * for non-protocol-2 packages.
 */
final class LifecycleStatus
{
    public const QUEUED = 'queued';

    public const DOWNLOADING = 'downloading';

    public const VERIFYING = 'verifying';

    /** Durable Phase A claim committed before filesystem stage work. */
    public const CLAIMED = 'claimed';

    /** Pending claim: operation id + exact tuple committed before identity/CLAIMED journal. */
    public const CLAIM_PENDING_IDENTITY = 'claim_pending_identity';

    public const STAGING_FRONTEND = 'staging_frontend';

    public const STAGING_BACKEND = 'staging_backend';

    public const AWAITING_CUTOVER_NONCE = 'awaiting_cutover_nonce';

    public const ACTIVATING_BACKEND = 'activating_backend';

    public const AWAITING_NODE_RESTART = 'awaiting_node_restart';

    public const AWAITING_FRONTEND_STOP = 'awaiting_frontend_stop';

    public const ACTIVATING_FRONTEND = 'activating_frontend';

    public const AWAITING_FRONTEND_START = 'awaiting_frontend_start';

    public const SMOKE_TESTING = 'smoke_testing';

    public const COMPLETED = 'completed';

    public const AWAITING_ROLLBACK_STOP = 'awaiting_rollback_stop';

    public const ROLLING_BACK_FRONTEND = 'rolling_back_frontend';

    public const AWAITING_ROLLBACK_START = 'awaiting_rollback_start';

    public const ROLLBACK_SMOKE_TESTING = 'rollback_smoke_testing';

    public const ROLLED_BACK = 'rolled_back';

    public const CUTOVER_RECOVERY_REQUIRED = 'cutover_recovery_required';

    public const FAILED = 'failed';

    /**
     * Statuses that mean an operator/cPanel action is awaited and workers must
     * not hold locks.
     *
     * @return array<int, string>
     */
    public static function awaitingOperator(): array
    {
        return [
            self::AWAITING_CUTOVER_NONCE,
            self::AWAITING_NODE_RESTART,
            self::AWAITING_FRONTEND_STOP,
            self::AWAITING_FRONTEND_START,
            self::AWAITING_ROLLBACK_STOP,
            self::AWAITING_ROLLBACK_START,
        ];
    }

    /**
     * Non-terminal statuses that retain a durable claim and must not be
     * overwritten with terminal `failed` by RunSystemUpdate.
     *
     * @return array<int, string>
     */
    public static function postClaimResumable(): array
    {
        return [
            self::CLAIM_PENDING_IDENTITY,
            self::CLAIMED,
            self::STAGING_FRONTEND,
            self::STAGING_BACKEND,
            self::AWAITING_CUTOVER_NONCE,
            self::ACTIVATING_BACKEND,
            self::AWAITING_NODE_RESTART,
            self::AWAITING_FRONTEND_STOP,
            self::ACTIVATING_FRONTEND,
            self::AWAITING_FRONTEND_START,
            self::SMOKE_TESTING,
            self::AWAITING_ROLLBACK_STOP,
            self::ROLLING_BACK_FRONTEND,
            self::AWAITING_ROLLBACK_START,
            self::ROLLBACK_SMOKE_TESTING,
            self::CUTOVER_RECOVERY_REQUIRED,
        ];
    }

    /**
     * Terminal statuses that never resume automatically.
     *
     * @return array<int, string>
     */
    public static function terminal(): array
    {
        return [
            self::COMPLETED,
            self::ROLLED_BACK,
            self::FAILED,
            self::CUTOVER_RECOVERY_REQUIRED,
        ];
    }
}
