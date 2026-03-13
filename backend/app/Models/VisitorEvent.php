<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Factories\HasFactory;

class VisitorEvent extends Model
{
    use HasFactory;

    protected $fillable = [
        'session_hash',
        'path',
        'ip_address',
        'user_agent',
        'referer',
        'visited_at',
    ];

    protected function casts(): array
    {
        return [
            'visited_at' => 'datetime',
        ];
    }
}
