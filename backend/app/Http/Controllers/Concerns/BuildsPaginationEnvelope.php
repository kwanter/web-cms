<?php

declare(strict_types=1);

namespace App\Http\Controllers\Concerns;

use Illuminate\Pagination\LengthAwarePaginator;

/**
 * Hand-rolled admin pagination envelope (links + meta). PostController and
 * PageController emit the full shape; keep it byte-identical when consuming
 * so the admin API wire shape does not change.
 */
trait BuildsPaginationEnvelope
{
    /**
     * @param  LengthAwarePaginator<array-key, mixed>  $paginator
     *
     * @return array{links: array{first: string, last: string, prev: string|null, next: string|null}, meta: array{current_page: int, from: int|null, last_page: int, links: array<int, mixed>, path: string, per_page: int, to: int|null, total: int}}
     */
    private function buildPaginationEnvelope(LengthAwarePaginator $paginator): array
    {
        return [
            'links' => [
                'first' => $paginator->url(1),
                'last' => $paginator->url($paginator->lastPage()),
                'prev' => $paginator->previousPageUrl(),
                'next' => $paginator->nextPageUrl(),
            ],
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'from' => $paginator->firstItem(),
                'last_page' => $paginator->lastPage(),
                'links' => $paginator->linkCollection()->toArray(),
                'path' => $paginator->path(),
                'per_page' => $paginator->perPage(),
                'to' => $paginator->lastItem(),
                'total' => $paginator->total(),
            ],
        ];
    }
}
