<?php

namespace App\Support;

use App\Models\AuditLog;
use Illuminate\Database\Eloquent\Model;

class AuditLogger
{
    /**
     * Keys whose values must never be persisted in the audit trail.
     */
    private const REDACTED_KEYS = ['password', 'api_token', 'remember_token', 'secret', 'token'];

    public static function log(string $actionType, string $module, ?Model $record = null, ?array $changes = null): void
    {
        // Get the actual database ID (not the auth identifier which is 'nip')
        $userId = auth()->check() ? auth()->user()->getUserId() : null;
        AuditLog::query()->create([
            'user_id' => $userId,
            'action_type' => $actionType,
            'module' => $module,
            'record_type' => $record ? $record::class : null,
            'record_id' => $record?->getKey(),
            'ip_address' => request()?->ip(),
            'user_agent' => request()?->userAgent(),
            'changes_json' => static::redact($changes),
        ]);
    }

    /**
     * Replace secret-bearing values (e.g. bcrypt password hashes) with a
     * placeholder so the audit trail never stores credential material.
     *
     * @param  array<string, mixed>|null  $changes
     * @return array<string, mixed>|null
     */
    protected static function redact(?array $changes): ?array
    {
        if ($changes === null) {
            return null;
        }

        foreach (static::REDACTED_KEYS as $key) {
            foreach ($changes as $field => $value) {
                if (str_contains(strtolower((string) $field), $key)) {
                    $changes[$field] = '[REDACTED]';
                }
            }
        }

        return $changes;
    }
}
