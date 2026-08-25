<?php

namespace App\Support;

use Illuminate\Queue\Events\JobFailed;

/**
 * Queue::failing hook: ping the ops heartbeat when a job fails permanently.
 * Fail-soft by contract — a heartbeat outage must not mask the job failure
 * itself. No job payload is logged or transmitted: payloads may hold
 * visitor PII.
 */
final class QueueFailureHeartbeat
{
    public function handle(JobFailed $event): void
    {
        Heartbeat::ping(config('backup.queue_fail_heartbeat_url'), ok: false);
    }
}
