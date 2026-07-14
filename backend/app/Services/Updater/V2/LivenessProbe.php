<?php

declare(strict_types=1);

namespace App\Services\Updater\V2;

use Illuminate\Support\Facades\Http;

/**
 * Direct-origin Node liveness probe used only as a positive veto.
 *
 * A response that proves the expected live build is still serving blocks
 * activation. A failed probe (timeout, connection error, unexpected body) is
 * diagnostic only and never authorizes cutover.
 */
final class LivenessProbe
{
    /**
     * @return array{reachable: bool, build_id: ?string, veto: bool, detail: string}
     */
    public function probe(?string $expectedBuildId = null): array
    {
        $url = trim((string) config('updater.v2.liveness_url', ''));

        if ($url === '') {
            return [
                'reachable' => false,
                'build_id' => null,
                'veto' => false,
                'detail' => 'liveness_url_not_configured',
            ];
        }

        $timeout = (int) config('updater.v2.liveness_timeout_seconds', 3);

        try {
            $response = Http::timeout($timeout)
                ->withHeaders(['Accept' => 'application/json, text/plain, */*'])
                ->get($url);
        } catch (\Throwable $e) {
            return [
                'reachable' => false,
                'build_id' => null,
                'veto' => false,
                'detail' => 'probe_failed: '.$e->getMessage(),
            ];
        }

        if (! $response->successful()) {
            return [
                'reachable' => false,
                'build_id' => null,
                'veto' => false,
                'detail' => 'http_'.$response->status(),
            ];
        }

        $body = (string) $response->body();
        $observed = $this->extractBuildId($response->json() ?? [], $body);

        $veto = $expectedBuildId !== null
            && $expectedBuildId !== ''
            && $observed !== null
            && hash_equals($expectedBuildId, $observed);

        return [
            'reachable' => true,
            'build_id' => $observed,
            'veto' => $veto,
            'detail' => $veto ? 'positive_liveness_veto' : 'reachable_no_veto',
        ];
    }

    /**
     * @param  array<string, mixed>  $json
     */
    private function extractBuildId(array $json, string $body): ?string
    {
        foreach (['build_id', 'buildId', 'BUILD_ID'] as $key) {
            if (isset($json[$key]) && is_string($json[$key]) && $json[$key] !== '') {
                return $json[$key];
            }
        }

        // Plain-text body that is just the build id.
        $trimmed = trim($body);

        if ($trimmed !== '' && ! str_contains($trimmed, "\n") && strlen($trimmed) < 128 && ! str_starts_with($trimmed, '{')) {
            return $trimmed;
        }

        return null;
    }
}
