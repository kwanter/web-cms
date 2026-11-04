<?php

declare(strict_types=1);

namespace App\Services\Integrations\Sipp;

use App\Support\Net\SafeOutboundUrl;
use GuzzleHttp\Cookie\CookieJar;
use GuzzleHttp\Psr7\Uri;
use GuzzleHttp\Psr7\UriResolver;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;

/**
 * Fills `parties_summary` from SIPP's per-hearing detail page.
 *
 * The listing table has no parties column, so a scraped row can never carry
 * them. The detail page carries source-labeled groups, sometimes empty when
 * SIPP withholds the names. Keep every published group and its capacity.
 *
 * Two requests per hearing, because SIPP's own flow is two steps: the tokened
 * URL answers 302 to `/index.php/detil_jadwal_sidang`, and *that* GET renders
 * the detail from the session the first request established. So one cookie jar
 * is primed from the listing page and reused; a cold request would only bounce.
 */
final class SippPartyDetailFetcher
{
    /** Labels that carry the parties, in SIPP's own wording (lowercased). */
    private const PARTY_LABELS = [
        'terdakwa' => 'Terdakwa',
        'penggugat' => 'Penggugat',
        'tergugat' => 'Tergugat',
        'turut tergugat' => 'Turut Tergugat',
        'pemohon' => 'Pemohon',
        'termohon' => 'Termohon',
        'pelawan' => 'Pelawan',
        'terlawan' => 'Terlawan',
        'turut terlawan' => 'Turut Terlawan',
        'pihak' => 'Pihak',
        'para pihak' => 'Para Pihak',
    ];

    /**
     * @param  (\Closure(string): array<string,mixed>)|null  $guardOptions
     *                                                                      Overrides the SSRF guard, which resolves DNS. Tests inject an
     *                                                                      array-returning closure so a fake host never needs to resolve.
     */
    public function __construct(
        private readonly int $throttleMicroseconds = 1_000_000,
        private readonly int $maxFetches = 250,
        private readonly ?\Closure $guardOptions = null,
    ) {}

    /**
     * Party text from one detail page, or null when SIPP published none.
     *
     * The cell's markup is handed to SippPartyText, so `<br>` between several
     * defendants survives as a newline and entities are decoded.
     */
    public function partiesFromHtml(string $html): ?string
    {
        if (trim($html) === '') {
            return null;
        }

        libxml_use_internal_errors(true);

        $document = new \DOMDocument;
        $document->loadHTML($html, LIBXML_NONET);

        $table = (new \DOMXPath($document))->query("//table[@id='infoPerkara']")->item(0);
        if (! $table instanceof \DOMElement) {
            return null;
        }

        $groups = [];

        foreach ((new \DOMXPath($document))->query('.//tr', $table) as $row) {
            if (! $row instanceof \DOMElement) {
                continue;
            }

            $cells = [];
            foreach ($row->getElementsByTagName('td') as $cell) {
                $cells[] = $cell;
            }

            if (count($cells) < 2) {
                continue;
            }

            $label = mb_strtolower(rtrim(trim(preg_replace('/\s+/u', ' ', $cells[0]->textContent) ?? ''), ' :'));
            if (! isset(self::PARTY_LABELS[$label])) {
                continue;
            }

            $markup = (string) $document->saveHTML($cells[1]);

            $names = SippPartyText::normalize($markup);
            if ($names !== null) {
                $groups[] = self::PARTY_LABELS[$label].":\n".$names;
            }
        }

        return $groups === [] ? null : implode("\n", $groups);
    }

    /**
     * Enriches the rows that still lack parties.
     *
     * @param  list<array<string,mixed>>  $rows
     * @param  array<string,string>  $tokens  lowercased case number => detail token
     * @return array{rows:list<array<string,mixed>>,warnings:list<string>,fetched:int,filled:int}
     */
    public function apply(array $rows, array $tokens, string $listingUrl, ?int $remainingBudget = null): array
    {
        $limit = min($this->maxFetches, $remainingBudget ?? $this->maxFetches);
        $pending = [];

        foreach ($rows as $index => $row) {
            if (($row['parties_summary'] ?? '') !== '') {
                continue;
            }

            $token = $tokens[mb_strtolower((string) ($row['case_number'] ?? ''))] ?? null;
            if ($token !== null && $token !== '') {
                $pending[] = $index;
            }
        }

        if ($pending === [] || $limit < 1) {
            return ['rows' => $rows, 'warnings' => [], 'fetched' => 0, 'filled' => 0];
        }

        $origin = $this->origin($listingUrl);
        if ($origin === null) {
            return ['rows' => $rows, 'warnings' => ['SIPP party details skipped: listing URL has no usable origin.'], 'fetched' => 0, 'filled' => 0];
        }

        $jar = new CookieJar;
        $warnings = [];
        $fetched = 0;
        $filled = 0;

        // The detail page only renders for a session started by the listing, so
        // prime the jar once instead of paying a bounce per hearing.
        try {
            Http::withOptions($this->fetchOptions($listingUrl) + ['cookies' => $jar])
                ->timeout(20)
                ->get($listingUrl);
        } catch (ConnectionException $exception) {
            return ['rows' => $rows, 'warnings' => ['SIPP party details skipped: '.$exception->getMessage()], 'fetched' => 0, 'filled' => 0];
        }

        foreach (array_slice($pending, 0, $limit) as $index) {
            if ($fetched > 0 && $this->throttleMicroseconds > 0) {
                usleep($this->throttleMicroseconds);
            }

            $fetched++;
            $caseNumber = (string) ($rows[$index]['case_number'] ?? '');
            $detailUrl = $origin.'/detil_jadwal_sidang/'.$tokens[mb_strtolower($caseNumber)];

            try {
                $html = $this->fetchDetail($detailUrl, $listingUrl, $jar);
            } catch (\Throwable $exception) {
                $warnings[] = "SIPP party detail failed for {$caseNumber}: ".$exception->getMessage();

                continue;
            }

            $parties = $this->partiesFromHtml($html);

            if ($parties === null) {
                // Empty `Pihak` rows are real: SIPP withheld the names.
                continue;
            }

            $rows[$index]['parties_summary'] = $parties;
            $filled++;
        }

        return ['rows' => $rows, 'warnings' => $warnings, 'fetched' => $fetched, 'filled' => $filled];
    }

    /**
     * Two-step fetch: the tokened URL redirects, and the redirect target renders
     * the detail. Redirects are followed by hand so the SSRF guard still pins
     * every hop, and only a same-origin Location is accepted.
     */
    private function fetchDetail(string $detailUrl, string $listingUrl, CookieJar $jar): string
    {
        $first = $this->request($detailUrl, $listingUrl, $jar);

        // Whatever URI the client actually rendered must still be ours: a client
        // that follows redirects on our behalf must never widen the guard.
        if ($this->origin((string) $first->effectiveUri()) !== $this->origin($detailUrl)) {
            throw new \RuntimeException('detail page redirected off-origin');
        }

        if ($first->successful()) {
            return $first->body();
        }

        // A 5xx or a 4xx is a real failure; only the provider's own hop counts
        // as "follow the flow".
        if (! $first->redirect()) {
            throw new \RuntimeException('detail page answered HTTP '.$first->status());
        }

        $location = (string) $first->header('Location');
        if ($location === '') {
            throw new \RuntimeException('detail page redirected without a location');
        }

        $location = (string) UriResolver::resolve(new Uri($detailUrl), new Uri($location));
        if ($this->origin($location) !== $this->origin($detailUrl)) {
            throw new \RuntimeException('detail page redirected off-origin');
        }

        $second = $this->request($location, $detailUrl, $jar);
        if (! $second->successful()) {
            throw new \RuntimeException('detail render answered HTTP '.$second->status());
        }

        return $second->body();
    }

    private function request(string $url, string $referer, CookieJar $jar): Response
    {
        return Http::withOptions($this->fetchOptions($url) + ['cookies' => $jar])
            ->withHeaders(['Referer' => $referer])
            ->timeout(20)
            ->get($url);
    }

    /** @return array<string,mixed> */
    private function fetchOptions(string $url): array
    {
        if ($this->guardOptions !== null) {
            return ($this->guardOptions)($url);
        }

        return SafeOutboundUrl::fetchOptions($url, (array) config('app.outbound_allowed_private_hosts', []));
    }

    private function origin(string $url): ?string
    {
        $parts = parse_url($url);

        if (! is_array($parts) || ! isset($parts['scheme'], $parts['host'])) {
            return null;
        }

        return $parts['scheme'].'://'.$parts['host'].(isset($parts['port']) ? ':'.$parts['port'] : '');
    }
}
