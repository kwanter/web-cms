<?php

namespace App\Support\Imports\WordPress;

use App\Models\User;

/**
 * Resolves WordPress author IDs to local CMS users.
 *
 * ponytail: the current import flow uses a single fallback author for all
 * imported content. When per-author mapping is needed, extend resolveAuthorId
 * to accept the WP author ID and map it via ImportMapping or a config table.
 */
class WordPressUserResolver
{
    public function resolveAuthorId(): ?int
    {
        return User::query()->value('id');
    }
}
