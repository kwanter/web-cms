<?php

namespace App\Support\Visitors;

use App\Models\VisitorEvent;
use App\Models\VisitorStat;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;

class VisitorStatsService
{
    /** @return array{total: int, today: int, week: int, month: int} */
    public function snapshot(?Carbon $today = null): array
    {
        $today ??= today();

        return [
            'total' => $this->uniqueCount(),
            'today' => $this->uniqueCount($today->copy()->startOfDay(), $today->copy()->endOfDay()),
            'week' => $this->uniqueCount($today->copy()->startOfWeek(), $today->copy()->endOfWeek()),
            'month' => $this->uniqueCount($today->copy()->startOfMonth(), $today->copy()->endOfMonth()),
        ];
    }

    public function rollup(?Carbon $today = null): array
    {
        $today ??= today();
        $snapshot = $this->snapshot($today);

        $this->upsertStat($today->copy()->startOfDay(), 'daily', $snapshot['today']);
        $this->upsertStat($today->copy()->startOfWeek()->startOfDay(), 'weekly', $snapshot['week']);
        $this->upsertStat($today->copy()->startOfMonth()->startOfDay(), 'monthly', $snapshot['month']);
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
