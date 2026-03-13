<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Factories\HasFactory;

class VisitorStat extends Model
{
    use HasFactory;

    protected $fillable = [
        'date',
        'count',
        'type',
    ];

    protected function casts(): array
    {
        return [
            'date' => 'date',
        ];
    }
}
