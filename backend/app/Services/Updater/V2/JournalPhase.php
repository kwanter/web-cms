<?php

declare(strict_types=1);

namespace App\Services\Updater\V2;

/**
 * Canonical journal phase names recorded by the updater-v2 control plane.
 *
 * These mirror the durable phases the governing tech plan requires before/after
 * each rename and on every abort. They are intentionally open-ended constants
 * rather than an enum so bootstrap/cutover work can append additional phases
 * without widening this foundation type.
 */
final class JournalPhase
{
    public const PREFLIGHTED = 'preflighted';

    /** Durable Phase A claim: exact immutable tuple committed before stage work. */
    public const CLAIMED = 'claimed';

    public const STAGE_VALIDATED = 'stage_validated';

    public const MAINTENANCE_ENTERED = 'maintenance_entered';

    public const BACKEND_MOVED_TO_LIVE = 'backend_moved_to_live';

    public const BACKEND_POST_SWAP_VALIDATED = 'backend_post_swap_validated';

    public const BACKEND_CACHES_REGENERATED = 'backend_caches_regenerated';

    public const BACKEND_MIGRATED = 'backend_migrated';

    public const BACKEND_PROBED = 'backend_probed';

    public const MIGRATION_BATCH_RECORDED = 'migration_batch_recorded';

    public const MIGRATION_ROLLED_BACK = 'migration_rolled_back';

    public const BACKEND_ROLLBACK_MOVED_TO_LIVE = 'backend_rollback_moved_to_live';

    public const AWAITING_FRONTEND_STOP = 'awaiting_frontend_stop';

    public const BEFORE_LIVE_TO_SNAPSHOT = 'before_live_to_snapshot';

    public const LIVE_MOVED_TO_SNAPSHOT = 'live_moved_to_snapshot';

    public const BEFORE_STAGE_TO_LIVE = 'before_stage_to_live';

    public const STAGE_MOVED_TO_LIVE = 'stage_moved_to_live';

    public const COMPENSATION_STARTED = 'compensation_started';

    public const COMPENSATION_SUCCEEDED = 'compensation_succeeded';

    public const ABORTED_PRE_SWAP = 'aborted_pre_swap';

    public const RECOVERY_REQUIRED = 'recovery_required';

    public const ACTIVATING_FRONTEND = 'activating_frontend';

    public const ROLLING_BACK_FRONTEND = 'rolling_back_frontend';

    public const AWAITING_FRONTEND_START = 'awaiting_frontend_start';

    public const AWAITING_NODE_RESTART = 'awaiting_node_restart';

    public const BEFORE_LIVE_TO_ROLLBACK = 'before_live_to_rollback';

    public const LIVE_MOVED_TO_ROLLBACK = 'live_moved_to_rollback';

    public const BEFORE_ROLLBACK_TO_LIVE = 'before_rollback_to_live';

    public const ROLLBACK_MOVED_TO_LIVE = 'rollback_moved_to_live';

    public const AWAITING_ROLLBACK_STOP = 'awaiting_rollback_stop';

    public const AWAITING_ROLLBACK_START = 'awaiting_rollback_start';

    public const SMOKE_TESTING = 'smoke_testing';

    public const ROLLBACK_SMOKE_TESTING = 'rollback_smoke_testing';

    public const COMPLETED = 'completed';

    public const ROLLED_BACK = 'rolled_back';

    /**
     * Phases that indicate the operation has crossed the first rename, after
     * which the holder must finish or compensate while still holding flock.
     *
     * @return array<int, string>
     */
    public static function afterFirstRename(): array
    {
        return [
            self::LIVE_MOVED_TO_SNAPSHOT,
            self::BEFORE_STAGE_TO_LIVE,
            self::STAGE_MOVED_TO_LIVE,
            self::LIVE_MOVED_TO_ROLLBACK,
            self::BEFORE_ROLLBACK_TO_LIVE,
            self::ROLLBACK_MOVED_TO_LIVE,
        ];
    }
}
