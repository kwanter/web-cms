<?php

namespace App\Support\Visitors;

use App\Models\VisitorEvent;
use App\Models\VisitorStat;
use Illuminate\Database\Query\Grammars\SQLiteGrammar;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;

class VisitorStatsService
{
    /** @return array{total: int, today: int, week: int, month: int, year: int} */
    public function snapshot(?Carbon $today = null): array
    {
        $today ??= today();

        return [
            'total' => $this->uniqueCount(),
            'today' => $this->uniqueCount($today->copy()->startOfDay(), $today->copy()->endOfDay()),
            'week' => $this->uniqueCount($today->copy()->startOfWeek(), $today->copy()->endOfWeek()),
            'month' => $this->uniqueCount($today->copy()->startOfMonth(), $today->copy()->endOfMonth()),
            'year' => $this->uniqueCount($today->copy()->startOfYear(), $today->copy()->endOfYear()),
        ];
    }

    public function rollup(?Carbon $today = null): array
    {
        $today ??= today();
        $snapshot = $this->snapshot($today);

        $this->upsertStat($today->copy()->startOfDay(), 'daily', $snapshot['today']);
        $this->upsertStat($today->copy()->startOfWeek()->startOfDay(), 'weekly', $snapshot['week']);
        $this->upsertStat($today->copy()->startOfMonth()->startOfDay(), 'monthly', $snapshot['month']);
        $this->upsertStat($today->copy()->startOfYear()->startOfDay(), 'yearly', $snapshot['year']);
        $this->upsertTotal($snapshot['total']);

        return $snapshot;
    }

    public function sessionHash(Request $request, string $path): string
    {
        return hash('sha256', implode('|', [
            $request->ip() ?: 'unknown-ip',
            Str::limit((string) $request->userAgent(), 255, ''),
        ]));
    }

    public function shouldIgnore(Request $request): bool
    {
        $userAgent = Str::lower((string) $request->userAgent());

        if ($userAgent === '') {
            return false;
        }

        return Str::contains($userAgent, [
            'bot',
            'crawler',
            'spider',
            'slurp',
            'curl',
            'wget',
            'python-requests',
            'uptime',
            'monitor',
        ]);
    }

    public function clearHomepageCache(): void
    {
        Cache::forget('homepage:payload');
    }

    /** Unique visitor count for an arbitrary date range. */
    public function uniqueCountForRange(Carbon $from, Carbon $to): int
    {
        return $this->uniqueCount($from, $to);
    }

    /**
     * Grouped breakdown for charts.
     *
     * @param  string  $group  'daily' or 'monthly'
     * @param  int  $year  4 digit year
     * @param  int|null  $month  1 to 12 (daily group only, optional)
     * @return array<int, array{label: string, value: int}>
     */
    public function breakdown(string $group, int $year, ?int $month = null): array
    {
        $yearStart = Carbon::create($year, 1, 1)->startOfDay();
        $yearEnd = $yearStart->copy()->endOfYear();

        if ($group === 'daily' && $month !== null) {
            $start = Carbon::create($year, $month, 1)->startOfDay();
            $end = $start->copy()->endOfMonth();

            return VisitorEvent::query()
                ->whereBetween('visited_at', [$start, $end])
                ->selectRaw('DATE(visited_at) as label')
                ->selectRaw('COUNT(DISTINCT session_hash) as value')
                ->groupBy('label')
                ->orderBy('label')
                ->get()
                ->map(fn ($row) => ['label' => $row->label, 'value' => (int) $row->value])
                ->all();
        }

        if ($group === 'daily') {
            return VisitorEvent::query()
                ->whereBetween('visited_at', [$yearStart, $yearEnd])
                ->selectRaw('DATE(visited_at) as label')
                ->selectRaw('COUNT(DISTINCT session_hash) as value')
                ->groupBy('label')
                ->orderBy('label')
                ->get()
                ->map(fn ($row) => ['label' => $row->label, 'value' => (int) $row->value])
                ->all();
        }

        // Monthly breakdown for the year
        $monthExpr = VisitorEvent::query()->getQuery()->getGrammar() instanceof SQLiteGrammar
            ? "strftime('%m', visited_at)"
            : "DATE_FORMAT(visited_at, '%m')";

        return VisitorEvent::query()
            ->whereBetween('visited_at', [$yearStart, $yearEnd])
            ->selectRaw("{$monthExpr} as label")
            ->selectRaw('COUNT(DISTINCT session_hash) as value')
            ->groupBy('label')
            ->orderBy('label')
            ->get()
            ->map(fn ($row) => ['label' => $row->label, 'value' => (int) $row->value])
            ->all();
    }

    protected function uniqueCount(?Carbon $start = null, ?Carbon $end = null): int
    {
        return VisitorEvent::query()
            ->when($start && $end, fn ($query) => $query->whereBetween('visited_at', [$start, $end]))
            ->distinct('session_hash')
            ->count('session_hash');
    }

    protected function upsertStat(Carbon $date, string $type, int $count): void
    {
        VisitorStat::query()->updateOrCreate(
            ['date' => $date, 'type' => $type],
            ['count' => $count]
        );
    }

    protected function upsertTotal(int $count): void
    {
        $total = VisitorStat::query()
            ->where('type', 'total')
            ->orderBy('id')
            ->first();

        if ($total) {
            VisitorStat::query()
                ->where('type', 'total')
                ->whereKeyNot($total->getKey())
                ->delete();

            $total->update([
                'date' => null,
                'count' => $count,
            ]);

            return;
        }

        VisitorStat::query()->create([
            'date' => null,
            'type' => 'total',
            'count' => $count,
        ]);
    }
}
