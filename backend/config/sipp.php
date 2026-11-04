<?php

declare(strict_types=1);

/*
|--------------------------------------------------------------------------
| SIPP schedule ingestion
|--------------------------------------------------------------------------
|
| SIPP's listing table carries no parties column, so the party names only
| exist on the per-hearing detail page. The sync fetches that page for rows
| that are missing parties; the knobs below bound that extra traffic.
|
| `throttle_ms` keeps the detail requests under SIPP's flood protection
| (mod_evasive answers with HTML 403 when they come too fast), and
| `max_per_run` caps a single rolling window at a predictable cost.
|
*/

return [
    'party_details' => [
        'enabled' => (bool) env('SIPP_PARTY_DETAILS_ENABLED', true),
        'throttle_ms' => (int) env('SIPP_PARTY_DETAILS_THROTTLE_MS', 1000),
        'max_per_run' => (int) env('SIPP_PARTY_DETAILS_MAX_PER_RUN', 250),
    ],
];
