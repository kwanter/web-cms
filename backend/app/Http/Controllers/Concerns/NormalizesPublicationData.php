<?php

declare(strict_types=1);

namespace App\Http\Controllers\Concerns;

use App\Models\Post;

/**
 * Shared publication-status → published_at normalization between the
 * PostController and PageController CRUD paths.
 */
trait NormalizesPublicationData
{
    /**
     * @param  array<string, mixed>  $validated
     * @return array<string, mixed>
     */
    private function normalizePublicationData(array $validated, ?Post $existing = null): array
    {
        if (($validated['status'] ?? null) === 'published') {
            $validated['published_at'] = $validated['published_at']
                ?? $existing?->published_at
                ?? now();
        }

        if (($validated['status'] ?? null) === 'draft') {
            $validated['published_at'] = null;
        }

        return $validated;
    }
}
