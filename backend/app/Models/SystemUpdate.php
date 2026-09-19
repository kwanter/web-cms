<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use WebCms\Updater\Contracts\SystemUpdateRecord;

class SystemUpdate extends Model implements SystemUpdateRecord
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

    /**
     * Contract-port read of the primary key. Property access (`$model->id`)
     * must keep resolving the attribute — see SystemUpdateContractTest.
     */
    public function id(): int
    {
        return (int) $this->getKey();
    }

    public function status(): string
    {
        return (string) $this->status;
    }

    public function version(): ?string
    {
        return $this->version === null ? null : (string) $this->version;
    }

    public function fromVersion(): ?string
    {
        return $this->from_version === null ? null : (string) $this->from_version;
    }

    public function checksum(): ?string
    {
        return $this->checksum === null ? null : (string) $this->checksum;
    }

    public function artifactPath(): ?string
    {
        return $this->artifact_path === null ? null : (string) $this->artifact_path;
    }

    public function manifest(): array
    {
        return $this->manifest ?? [];
    }

    public function persist(array $attributes): void
    {
        $this->forceFill($attributes)->save();
    }

    public function appendLog(string $message, array $context = []): void
    {
        $logs = $this->logs ?? [];
        $logs[] = ['at' => now()->toISOString(), 'message' => $message, 'context' => $context];
        $this->forceFill(['logs' => $logs])->save();
    }
}
