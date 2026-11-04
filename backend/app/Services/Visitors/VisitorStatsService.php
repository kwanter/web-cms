<?php

namespace App\Services\Visitors;

use App\Models\VisitorEvent;
use App\Models\VisitorStat;
use Illuminate\Database\Query\Grammars\SQLiteGrammar;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;

class VisitorStatsService
{
    /**
     * Snapshot cache window. Short on purpose: the CMS dashboard is where
     * people check "today", and a five-minute blind spot reads as a broken
     * counter. The cached value still absorbs homepage render fan-out.
     */
    public const SNAPSHOT_CACHE_TTL = 60;

    public const CLIENT_IP_HEADER = 'X-Visitor-IP';

    public const CLIENT_UA_HEADER = 'X-Visitor-UA';

    /**
     * @param  bool  $fresh  Compute now and refresh the cache instead of
     *                       serving the cached snapshot. The admin dashboard
     *                       uses this so an operator who just visited the site
     *                       sees the visit immediately.
     * @return array{total: int, today: int, week: int, month: int, year: int}
     */
    public function snapshot(?Carbon $today = null, bool $fresh = false): array
    {
        $today ??= today();
        $key = $this->snapshotCacheKey($today);

        if ($fresh) {
            $snapshot = $this->computeSnapshot($today);
            Cache::put($key, $snapshot, self::SNAPSHOT_CACHE_TTL);

            return $snapshot;
        }

        return Cache::remember($key, self::SNAPSHOT_CACHE_TTL, function () use ($today) {
            return $this->computeSnapshot($today);
        });
    }

    public function rollup(?Carbon $today = null): array
    {
        $today ??= today();
        $snapshot = $this->computeSnapshot($today);

        $this->upsertStat($today->copy()->startOfDay(), 'daily', $snapshot['today']);
        $this->upsertStat($today->copy()->startOfWeek()->startOfDay(), 'weekly', $snapshot['week']);
        $this->upsertStat($today->copy()->startOfMonth()->startOfDay(), 'monthly', $snapshot['month']);
        $this->upsertStat($today->copy()->startOfYear()->startOfDay(), 'yearly', $snapshot['year']);
        $this->upsertTotal($snapshot['total']);

        Cache::put($this->snapshotCacheKey($today), $snapshot, self::SNAPSHOT_CACHE_TTL);

        return $snapshot;
    }

    public function sessionHash(Request $request): string
    {
        // Keyed HMAC over the same logical inputs (resolved visitor address +
        // UA). The salt makes the value server-specific so it is not a plain
        // SHA-256 dictionary target, while remaining deterministic so repeat
        // visits from the same client/IP+UA still dedupe via
        // COUNT(DISTINCT session_hash).
        //
        // Input set is IP + UA, deliberately different from ipPseudonym()
        // (IP-only). UA inclusion is what makes this a per-session dedup key
        // rather than a per-IP grouping key — do not unify the two input sets.
        return $this->hmac($this->clientIp($request).'|'.$this->clientUserAgent($request));
    }

    /**
     * Compact, schema-safe (string(45)) pseudonym for the visitor IP. Uses a
     * keyed HMAC encoded as base64url (43 chars for SHA-256) so the value is
     * not reversible and not a generic SHA-256 rainbow target. Same IP + salt
     * => same pseudonym, preserving distinct-visitor counts.
     *
     * Input set is IP-only, deliberately different from sessionHash()
     * (IP + UA). This column groups by visitor IP; session_hash handles
     * per-session dedup. Do not unify the two input sets.
     */
    public function ipPseudonym(Request $request): string
    {
        return $this->hmac($this->clientIp($request));
    }

    /**
     * Coarse browser/device family parsed from the raw User-Agent. Reduces a
     * high-entropy, often PII-bearing string to a short label (or null) so
     * distinctive raw tokens (exact versions, locale, build ids) are not
     * persisted. Length truncation alone is NOT sufficient and is avoided.
     */
    public function minimizedUserAgent(Request $request): ?string
    {
        $ua = $this->clientUserAgent($request);
        if ($ua === '') {
            return null;
        }

        // Order matters: Chrome/Edg/OPR must be checked before Safari because
        // all of them include the Safari compatibility token.
        return match (true) {
            str_contains($ua, 'Edg/') => 'edge',
            str_contains($ua, 'OPR/') => 'opera',
            str_contains($ua, 'Firefox/') => 'firefox',
            str_contains($ua, 'Chrome/') => 'chrome',
            str_contains($ua, 'Safari/') => 'safari',
            str_contains($ua, 'curl') => 'curl',
            str_contains($ua, 'Wget') => 'wget',
            default => 'other',
        };
    }

    protected function hmac(string $value): string
    {
        $salt = (string) config('app.visitor_pseudonym_salt');
        $raw = hash_hmac('sha256', $value, $salt, true);

        // base64url of SHA-256 = 43 chars, fits the existing string(45)
        // ip_address column without a schema migration.
        return rtrim(strtr(base64_encode($raw), '+/', '-_'), '=');
    }

    /**
     * The Next proxy forwards the browser's address; fall back to the socket peer
     * for direct/local calls. Invalid values are ignored rather than stored.
     */
    private function clientIp(Request $request): string
    {
        $forwarded = trim((string) $request->header(self::CLIENT_IP_HEADER));

        if ($forwarded !== '' && filter_var($forwarded, FILTER_VALIDATE_IP) !== false) {
            return $forwarded;
        }

        return $request->ip() ?: 'unknown-ip';
    }

    private function clientUserAgent(Request $request): string
    {
        $forwarded = $request->header(self::CLIENT_UA_HEADER);

        if (is_string($forwarded)) {
            return trim($forwarded);
        }

        return trim((string) $request->userAgent());
    }

    public function shouldIgnore(Request $request): bool
    {
        $userAgent = Str::lower($this->clientUserAgent($request));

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

    private function snapshotCacheKey(Carbon $today): string
    {
        return 'visitor_stats:snapshot:'.$today->toDateString();
    }

    /** @return array{total: int, today: int, week: int, month: int, year: int} */
    private function computeSnapshot(Carbon $today): array
    {
        $storedTotal = (int) (VisitorStat::query()->where('type', 'total')->value('count') ?? 0);

        // High-water mark: the daily visitors:purge can shrink the raw events,
        // so the all-time total never drops below the stored total. The (int)
        // cast matters for the published contract — max() is typed mixed, and
        // without it Scramble documents `total` as object|null.
        $total = max($this->uniqueCount(), $storedTotal);

        return [
            'total' => (int) $total,
            'today' => $this->uniqueCount($today->copy()->startOfDay(), $today->copy()->endOfDay()),
            'week' => $this->uniqueCount($today->copy()->startOfWeek(), $today->copy()->endOfWeek()),
            'month' => $this->uniqueCount($today->copy()->startOfMonth(), $today->copy()->endOfMonth()),
            'year' => $this->uniqueCount($today->copy()->startOfYear(), $today->copy()->endOfYear()),
        ];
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
                'count' => max((int) $total->getAttribute('count'), $count),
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
