<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\VisitorEvent;
use App\Services\Visitors\VisitorStatsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Rule;

class AdminVisitorController extends Controller
{
    public function __construct(
        private readonly VisitorStatsService $visitors,
    ) {}

    /** GET /admin/visitors/overview */
    public function overview(): JsonResponse
    {
        // Fresh on purpose: the dashboard is where an operator checks whether
        // the visit they just made was recorded. Serving the 60 s snapshot
        // cache here would show a stale zero and look like a broken counter.
        return response()->json(
            $this->visitors->snapshot(fresh: true),
        );
    }

    /** GET /admin/visitors?from=YYYY-MM-DD&to=YYYY-MM-DD */
    public function range(Request $request): JsonResponse
    {
        $data = $request->validate([
            'from' => ['required', 'date'],
            'to' => ['required', 'date', 'after_or_equal:from'],
        ]);

        $from = Carbon::parse($data['from'])->startOfDay();
        $to = Carbon::parse($data['to'])->endOfDay();

        $unique = $this->visitors->uniqueCountForRange($from, $to);

        $total = VisitorEvent::query()
            ->whereBetween('visited_at', [$from, $to])
            ->count();

        return response()->json([
            'from' => $from->toDateString(),
            'to' => $to->toDateString(),
            'unique_visitors' => $unique,
            'total_visits' => $total,
        ]);
    }

    /** GET /admin/visitors/breakdown?group=daily|monthly&year=YYYY[&month=M] */
    public function breakdown(Request $request): JsonResponse
    {
        $data = $request->validate([
            'group' => ['required', Rule::in(['daily', 'monthly'])],
            'year' => ['required', 'integer', 'min:2020', 'max:2100'],
            'month' => ['nullable', 'integer', 'min:1', 'max:12'],
        ]);

        $rows = $this->visitors->breakdown(
            $data['group'],
            (int) $data['year'],
            isset($data['month']) ? (int) $data['month'] : null,
        );

        return response()->json([
            'group' => $data['group'],
            'year' => (int) $data['year'],
            'month' => $data['month'] ?? null,
            'data' => $rows,
        ]);
    }
}
