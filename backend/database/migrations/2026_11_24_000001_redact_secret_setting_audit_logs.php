<?php

use App\Models\Setting;
use App\Support\AuditLogger;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Scrub historical plaintext secret setting values from audit_logs.
 *
 * Prior to SEC-03 remediation, AuditObserver recorded raw Setting::value
 * changes for keys such as sipp_api_key, youtube_api_key, and status_page_token.
 * cPanel hosts run migrations in-process without terminal access, so shipping
 * this scrub as a data migration guarantees cleanup during deploy.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('audit_logs') || ! Schema::hasTable('settings')) {
            return;
        }

        $secretSettingIds = DB::table('settings')
            ->get(['id', 'key'])
            ->filter(static fn (object $row): bool => AuditLogger::isSensitiveSettingKey((string) $row->key))
            ->pluck('id')
            ->map(static fn (mixed $id): int => (int) $id)
            ->all();

        $secretIdLookup = array_fill_keys($secretSettingIds, true);

        DB::table('audit_logs')
            ->where(static function ($query): void {
                $query->where('record_type', Setting::class)
                    ->orWhere('module', 'settings');
            })
            ->whereNotNull('changes_json')
            ->orderBy('id')
            ->chunkById(200, static function ($rows) use ($secretIdLookup): void {
                foreach ($rows as $row) {
                    $decoded = is_string($row->changes_json)
                        ? json_decode($row->changes_json, true)
                        : null;

                    if (! is_array($decoded) || ! array_key_exists('value', $decoded)) {
                        continue;
                    }

                    $value = $decoded['value'];
                    if ($value === null || $value === '' || $value === '[REDACTED]') {
                        continue;
                    }

                    $matchesById = $row->record_id !== null && isset($secretIdLookup[(int) $row->record_id]);
                    $matchesByKey = isset($decoded['key']) && is_string($decoded['key'])
                        && AuditLogger::isSensitiveSettingKey($decoded['key']);

                    if (! $matchesById && ! $matchesByKey) {
                        continue;
                    }

                    $decoded['value'] = '[REDACTED]';

                    DB::table('audit_logs')
                        ->where('id', $row->id)
                        ->update([
                            'changes_json' => json_encode($decoded, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
                        ]);
                }
            });
    }

    public function down(): void
    {
        // Redacted secret values are intentionally unrecoverable.
    }
};
