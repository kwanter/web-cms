<?php

namespace App\Models;

use App\Enums\ImportRunStatus;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ImportRun extends Model
{
    use HasFactory;

    protected $fillable = [
        'source_type',
        'source_path',
        'status',
        'imported_count',
        'skipped_count',
        'failed_count',
        'started_at',
        'finished_at',
        'error_message',
        'meta_json',
    ];

    protected $casts = [
        'status' => ImportRunStatus::class,
        'imported_count' => 'integer',
        'skipped_count' => 'integer',
        'failed_count' => 'integer',
        'started_at' => 'datetime',
        'finished_at' => 'datetime',
        'meta_json' => 'array',
    ];

    public function mappings(): HasMany
    {
        return $this->hasMany(ImportMapping::class);
    }
}
