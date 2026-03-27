<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

final class ScanResult extends Model
{
    use HasFactory;

    protected $fillable = [
        'scan_id',
        'scan_type',
        'status',
        'severity',
        'findings',
        'metadata',
        'execution_time_ms',
        'started_at',
        'completed_at',
        'triggered_by',
        'error_message',
    ];

    protected $casts = [
        'findings' => 'array',
        'metadata' => 'array',
        'started_at' => 'datetime',
        'completed_at' => 'datetime',
    ];

    public static function boot(): void
    {
        parent::boot();

        static::creating(function (self $model): void {
            if (empty($model->scan_id)) {
                $model->scan_id = Str::uuid()->toString();
            }
        });
    }

    public function findingsList(): HasMany
    {
        return $this->hasMany(ScanFinding::class, 'scan_result_id');
    }

    public function severity(): Attribute
    {
        return Attribute::make(
            get: fn (?string $value) => $value ?? 'info',
            set: fn (?string $value) => $value ?? 'info',
        );
    }

    public function isCompleted(): bool
    {
        return in_array($this->status, ['completed', 'failed', 'cancelled'], true);
    }

    public function hasCriticalFindings(): bool
    {
        return $this->findingsList()
            ->where('severity', 'critical')
            ->where('is_resolved', false)
            ->exists();
    }

    public function hasHighFindings(): bool
    {
        return $this->findingsList()
            ->where('severity', 'high')
            ->where('is_resolved', false)
            ->exists();
    }

    public function getFindingsCountBySeverity(): array
    {
        return $this->findingsList()
            ->selectRaw('severity, COUNT(*) as count')
            ->where('is_resolved', false)
            ->groupBy('severity')
            ->pluck('count', 'severity')
            ->toArray();
    }

    public function markAsCompleted(array $findings, int $executionTimeMs): void
    {
        $this->update([
            'status' => 'completed',
            'findings' => $findings,
            'execution_time_ms' => $executionTimeMs,
            'completed_at' => now(),
        ]);
    }

    public function markAsFailed(string $errorMessage): void
    {
        $this->update([
            'status' => 'failed',
            'error_message' => $errorMessage,
            'completed_at' => now(),
        ]);
    }

    public function calculateOverallSeverity(): string
    {
        $counts = $this->getFindingsCountBySeverity();

        if (($counts['critical'] ?? 0) > 0) {
            return 'critical';
        }

        if (($counts['high'] ?? 0) > 0) {
            return 'high';
        }

        if (($counts['medium'] ?? 0) > 0) {
            return 'medium';
        }

        if (($counts['low'] ?? 0) > 0) {
            return 'low';
        }

        return 'info';
    }

    public function scopeByType($query, string $type)
    {
        return $query->where('scan_type', $type);
    }

    public function scopeBySeverity($query, string $severity)
    {
        return $query->where('severity', $severity);
    }

    public function scopeRecent($query, int $days = 7)
    {
        return $query->where('created_at', '>=', now()->subDays($days));
    }

    public function scopeUnresolved($query)
    {
        return $query->whereHas('findingsList', fn ($q) => $q->where('is_resolved', false));
    }
}
