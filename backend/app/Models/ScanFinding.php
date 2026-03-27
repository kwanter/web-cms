<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

final class ScanFinding extends Model
{
    use HasFactory;

    protected $fillable = [
        'scan_result_id',
        'finding_id',
        'category',
        'severity',
        'title',
        'description',
        'file_path',
        'line_number',
        'column_number',
        'evidence',
        'recommendation',
        'references',
        'metadata',
        'is_resolved',
        'resolved_at',
        'resolved_by',
    ];

    protected $casts = [
        'references' => 'array',
        'metadata' => 'array',
        'is_resolved' => 'boolean',
        'resolved_at' => 'datetime',
        'line_number' => 'integer',
        'column_number' => 'integer',
    ];

    public static function boot(): void
    {
        parent::boot();

        static::creating(function (self $model): void {
            if (empty($model->finding_id)) {
                $prefix = strtolower(substr($model->category ?? 'find', 0, 3));
                $model->finding_id = sprintf(
                    '%s-%s-%s',
                    $prefix,
                    now()->format('Ymd'),
                    Str::random(8)
                );
            }
        });
    }

    public function scanResult(): BelongsTo
    {
        return $this->belongsTo(ScanResult::class, 'scan_result_id');
    }

    public function severity(): Attribute
    {
        return Attribute::make(
            get: fn (?string $value) => $value ?? 'info',
            set: fn (?string $value) => $value ?? 'info',
        );
    }

    public function location(): Attribute
    {
        return Attribute::make(
            get: function () {
                if (empty($this->file_path)) {
                    return null;
                }

                $location = $this->file_path;

                if ($this->line_number) {
                    $location .= ':' . $this->line_number;

                    if ($this->column_number) {
                        $location .= ':' . $this->column_number;
                    }
                }

                return $location;
            },
        );
    }

    public function isCritical(): bool
    {
        return $this->severity === 'critical';
    }

    public function isHigh(): bool
    {
        return $this->severity === 'high';
    }

    public function resolve(string $resolvedBy): void
    {
        $this->update([
            'is_resolved' => true,
            'resolved_at' => now(),
            'resolved_by' => $resolvedBy,
        ]);
    }

    public function reopen(): void
    {
        $this->update([
            'is_resolved' => false,
            'resolved_at' => null,
            'resolved_by' => null,
        ]);
    }

    public function scopeByCategory($query, string $category)
    {
        return $query->where('category', $category);
    }

    public function scopeBySeverity($query, string $severity)
    {
        return $query->where('severity', $severity);
    }

    public function scopeCritical($query)
    {
        return $query->where('severity', 'critical');
    }

    public function scopeHigh($query)
    {
        return $query->where('severity', 'high');
    }

    public function scopeUnresolved($query)
    {
        return $query->where('is_resolved', false);
    }

    public function scopeResolved($query)
    {
        return $query->where('is_resolved', true);
    }

    public function scopeRecent($query, int $days = 7)
    {
        return $query->where('created_at', '>=', now()->subDays($days));
    }

    public function scopeInFile($query, string $filePath)
    {
        return $query->where('file_path', 'like', "%{$filePath}%");
    }

    public static function createFromArray(array $data, int $scanResultId): self
    {
        return self::create([
            'scan_result_id' => $scanResultId,
            'finding_id' => $data['id'] ?? null,
            'category' => $data['category'] ?? 'general',
            'severity' => $data['severity'] ?? 'info',
            'title' => $data['title'] ?? 'Untitled Finding',
            'description' => $data['description'] ?? null,
            'file_path' => $data['file'] ?? $data['file_path'] ?? null,
            'line_number' => $data['line'] ?? $data['line_number'] ?? null,
            'column_number' => $data['column'] ?? $data['column_number'] ?? null,
            'evidence' => $data['evidence'] ?? null,
            'recommendation' => $data['recommendation'] ?? $data['recommendation'] ?? null,
            'references' => $data['references'] ?? null,
            'metadata' => $data['metadata'] ?? null,
        ]);
    }

    public function toExportArray(): array
    {
        return [
            'id' => $this->finding_id,
            'category' => $this->category,
            'severity' => $this->severity,
            'title' => $this->title,
            'description' => $this->description,
            'location' => $this->location,
            'evidence' => $this->evidence,
            'recommendation' => $this->recommendation,
            'is_resolved' => $this->is_resolved,
            'created_at' => $this->created_at?->toIso8601String(),
            'resolved_at' => $this->resolved_at?->toIso8601String(),
        ];
    }
}
