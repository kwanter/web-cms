<?php

namespace App\Support;

use App\Models\AuditLog;
use Illuminate\Database\Eloquent\Model;

class AuditLogger
{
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
            'changes_json' => $changes,
        ]);
    }
}
