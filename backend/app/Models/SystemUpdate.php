<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SystemUpdate extends Model
{
    use HasFactory;

    protected $fillable = [
        'version', 'from_version', 'git_sha', 'status', 'channel', 'release_url',
        'artifact_path', 'checksum', 'backup_path', 'started_by', 'started_at',
        'finished_at', 'logs', 'error', 'manifest',
    ];

    protected function casts(): array
    {
        return ['logs' => 'array', 'manifest' => 'array', 'started_at' => 'datetime', 'finished_at' => 'datetime'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'started_by');
    }

    public function appendLog(string $message, array $context = []): void
    {
        $logs = $this->logs ?? [];
        $logs[] = ['at' => now()->toISOString(), 'message' => $message, 'context' => $context];
        $this->forceFill(['logs' => $logs])->save();
    }
}
