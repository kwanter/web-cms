<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PostMedia extends Model
{
    use HasFactory;

    protected $fillable = [
        'post_id',
        'media_type',
        'title',
        'file_path',
        'disk',
        'embed_url',
        'caption',
        'alt_text',
        'mime_type',
        'size',
        'sort_order',
        'sync_to_gallery',
    ];

    protected function casts(): array
    {
        return [
            'sync_to_gallery' => 'boolean',
        ];
    }

    public function post(): BelongsTo
    {
        return $this->belongsTo(Post::class);
    }
}
