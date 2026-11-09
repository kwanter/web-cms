<?php

declare(strict_types=1);

namespace App\Http\Controllers\Concerns;

use App\Models\Post;
use Illuminate\Support\Carbon;
use Illuminate\Validation\ValidationException;

/**
 * Publication-status → published_at normalization for the admin post and page
 * CRUD paths. Pages are posts with post_type=page and are served by the same
 * controller, so one rule set covers both.
 */
trait NormalizesPublicationData
{
    /**
     * @param  array<string, mixed>  $validated
     * @return array<string, mixed>
     */
    private function normalizePublicationData(array $validated, ?Post $existing = null): array
    {
        // Resolve the EFFECTIVE status: a PATCH that only touches published_at
        // must obey the rule of the status the row will keep, not skip it
        // because the key was omitted.
        $status = $validated['status'] ?? $existing?->status;

        if ($status === 'published') {
            $date = $validated['published_at']
                ?? $existing?->published_at
                ?? now();
            // scopePublished() hides rows whose date is in the future, so a
            // published row carrying a future date would look live in the CMS
            // and stay invisible on the public site. Publishing means live now.
            $validated['published_at'] = Carbon::parse($date)->greaterThan(now()) ? now() : $date;
        }

        if ($status === 'draft') {
            $validated['published_at'] = null;
        }

        if ($status === 'scheduled') {
            // A scheduled row without a date is never promoted by
            // posts:publish-scheduled (it only promotes due dates), so it would
            // stay invisible forever. Fall back to the stored date on update,
            // then refuse the write.
            $validated['published_at'] = $validated['published_at'] ?? $existing?->published_at;

            if ($validated['published_at'] === null) {
                throw ValidationException::withMessages([
                    'published_at' => 'Status scheduled memerlukan tanggal publish.',
                ]);
            }
        }

        return $validated;
    }
}
