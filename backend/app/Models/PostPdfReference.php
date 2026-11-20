<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One /storage-relative path referenced by an anchor in a post body.
 *
 * The index exists so public PDF delivery answers with one lookup instead of
 * parsing every published post on each request.
 */
class PostPdfReference extends Model
{
    /**
     * @var list<string>
     */
    protected $fillable = [
        'post_id',
        'path',
    ];

    /** @return BelongsTo<Post, $this> */
    public function post(): BelongsTo
    {
        return $this->belongsTo(Post::class);
    }
}
