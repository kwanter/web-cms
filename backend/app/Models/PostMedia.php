<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PostMedia extends Model
{
    use HasFactory;

    protected $fillable = [
        'post_id',
        'media_type',
        'file_path',
        'original_name',
        'mime_type',
        'size',
<<<<<<< Updated upstream
        'sort_order',
    ];

=======
        'sync_to_gallery',
        'sort_order',
    ];

    protected function casts(): array
    {
        return [
            'size' => 'integer',
            'sync_to_gallery' => 'boolean',
            'sort_order' => 'integer',
        ];
    }

>>>>>>> Stashed changes
    public function post(): BelongsTo
    {
        return $this->belongsTo(Post::class);
    }
}
