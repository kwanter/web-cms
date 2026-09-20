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
     *
     * A fresh, unsaved model has no key; returning 0 would advertise an id
     * that can never exist in the table, so the missing-key case fails loud.
     */
    public function id(): int
    {
        // MUST NOT use getKey(): on an unpersisted model it routes through
        // Eloquent relation resolution, finds this same id() method, and
        // recurses until the stack dies. getAttributeValue() reads the raw
        // attribute only.
        $key = $this->getAttributeValue('id');
        if ($key === null) {
            throw new \LogicException('SystemUpdateRecord::id() called on an unpersisted SystemUpdate model.');
        }

        return (int) $key;
    }

    /**
     * Attribute-backed contract methods MUST read through getAttributeValue():
     * bare property access ($this->status) routes through Eloquent relation
     * resolution when the attribute is not loaded and re-enters this same
     * method, recursing until stack exhaustion.
     */
    public function status(): string
    {
        return (string) $this->getAttributeValue('status');
    }

    public function version(): ?string
    {
        $value = $this->getAttributeValue('version');

        return $value === null ? null : (string) $value;
    }

    public function fromVersion(): ?string
    {
        $value = $this->getAttributeValue('from_version');

        return $value === null ? null : (string) $value;
    }

    public function checksum(): ?string
    {
        $value = $this->getAttributeValue('checksum');

        return $value === null ? null : (string) $value;
    }

    public function artifactPath(): ?string
    {
        $value = $this->getAttributeValue('artifact_path');

        return $value === null ? null : (string) $value;
    }

    public function manifest(): array
    {
        return (array) ($this->getAttributeValue('manifest') ?? []);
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
