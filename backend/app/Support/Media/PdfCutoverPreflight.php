<?php

declare(strict_types=1);

namespace App\Support\Media;

/**
 * Fail-closed release gate for the private-PDF cutover (Ticket-14 local slice).
 *
 * The gate consumes a redacted evidence manifest produced by the operator's
 * per-layout host rehearsal. It never contacts a host: it only decides whether
 * the recorded proof is sufficient to allow production activation. Any missing
 * or unverifiable proof refuses activation; there is no "warn only" path.
 *
 * @phpstan-type DenyProof array<string, mixed>
 * @phpstan-type LayoutEvidence array<string, mixed>
 */
final class PdfCutoverPreflight
{
    /** Both cPanel layouts named by the plan must be rehearsed. */
    private const REQUIRED_LAYOUTS = ['split-domain', 'public_html-all-in'];

    /**
     * @param  array<string, mixed>|null  $manifest
     * @return array{ok: bool, refusals: list<array{scope: string, reason: string, layout: string|null}>}
     */
    public function evaluate(?array $manifest): array
    {
        $refusals = [];
        $refuse = function (string $scope, string $reason, ?string $layout = null) use (&$refusals): void {
            $refusals[] = ['scope' => $scope, 'reason' => $reason, 'layout' => $layout];
        };

        if ($manifest === null || $manifest === []) {
            $refuse('manifest', 'manifest_missing');

            return ['ok' => false, 'refusals' => $refusals];
        }

        $operator = $manifest['operator'] ?? null;
        if (! is_array($operator) || ($operator['authorized'] ?? false) !== true) {
            $refuse('operator', 'operator_authorization_missing');
        }

        $capturedAt = $manifest['captured_at'] ?? null;
        if (! is_string($capturedAt) || trim($capturedAt) === '') {
            // Freshness itself is an operator control (the gate cannot know the
            // rehearsal window); presence is still required so evidence cannot
            // be an unlabelled blob.
            $refuse('manifest', 'evidence_timestamp_missing');
        } elseif (! $this->isIso8601WithTimezone(trim($capturedAt))) {
            // The runbook promises an ISO-8601 timestamp with timezone; a
            // malformed value would otherwise pass as non-empty evidence.
            $refuse('manifest', 'evidence_timestamp_invalid');
        }

        $inventory = $manifest['inventory'] ?? null;
        if (! is_array($inventory)) {
            $refuse('inventory', 'inventory_evidence_missing');
            $inventory = [];
        } else {
            if (($inventory['reconciled'] ?? false) !== true) {
                $refuse('inventory', 'inventory_not_reconciled');
            }
            $unresolved = $inventory['unresolved'] ?? [];
            if (! is_array($unresolved) || $unresolved !== []) {
                $refuse('inventory', 'inventory_unresolved_paths');
            }
        }

        $requiredProxyRoots = ['attachments', 'media'];
        $manifestProxyRoots = $inventory['required_proxy_roots'] ?? null;
        $manifestProxyRoots = is_array($manifestProxyRoots)
            ? array_values(array_unique(array_filter($manifestProxyRoots, 'is_string')))
            : [];
        sort($manifestProxyRoots);
        if ($manifestProxyRoots !== $requiredProxyRoots) {
            // The required set is fixed by the delivery/proxy contract — a
            // manifest cannot redefine the surface it is supposed to prove.
            $refuse('inventory', 'proxy_roots_mismatch');
        }

        $layouts = $manifest['layouts'] ?? null;
        if (! is_array($layouts) || $layouts === []) {
            $refuse('layouts', 'layout_evidence_missing');

            return ['ok' => false, 'refusals' => $refusals];
        }

        $byName = [];
        foreach ($layouts as $layout) {
            if (! is_array($layout) || ! is_string($layout['name'] ?? null)) {
                continue;
            }
            if (isset($byName[$layout['name']])) {
                // A duplicated layout entry could otherwise hide a bad first
                // entry behind a later good one.
                $refuse('layouts', 'duplicate_layout_evidence', $layout['name']);
            }
            $byName[$layout['name']] = $layout;
        }

        foreach (self::REQUIRED_LAYOUTS as $requiredLayout) {
            if (! isset($byName[$requiredLayout])) {
                $refuse('layouts', 'layout_evidence_missing', $requiredLayout);
            }
        }

        foreach ($byName as $name => $layout) {
            $this->evaluateLayout($layout, $name, $requiredProxyRoots, $refuse);
        }

        return ['ok' => $refusals === [], 'refusals' => $refusals];
    }

    /** ISO-8601 with an explicit timezone (Z or ±HH:MM), per the rehearsal contract. */
    private function isIso8601WithTimezone(string $value): bool
    {
        if (preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/', $value) !== 1) {
            return false;
        }

        try {
            new \DateTimeImmutable($value);
        } catch (\Throwable) {
            return false;
        }

        return true;
    }

    /**
     * @param  array<string, mixed>  $layout
     * @param  list<string>  $requiredProxyRoots
     * @param  callable(string, string, ?string): void  $refuse
     */
    private function evaluateLayout(array $layout, string $name, array $requiredProxyRoots, callable $refuse): void
    {
        $deny = $layout['deny_proof'] ?? null;
        if (! is_array($deny)) {
            $refuse('deny', 'deny_proof_missing', $name);
        } else {
            $denyComplete = ($deny['verified'] ?? false) === true
                && ($deny['normal_pdf_blocked'] ?? false) === true
                && ($deny['atypical_extension_blocked'] ?? false) === true
                && ($deny['alias_blocked'] ?? false) === true;
            if (! $denyComplete) {
                $refuse('deny', 'deny_proof_incomplete', $name);
                $refuse('layout', 'layout_failed', $name);
            }
            if (($deny['non_pdf_baseline_restored'] ?? false) !== true) {
                $refuse('deny', 'non_pdf_baseline_not_restored', $name);
            }
        }

        $proxyDeny = $layout['proxy_deny_proof'] ?? null;
        if (! is_array($proxyDeny) || ($proxyDeny['verified'] ?? false) !== true) {
            $refuse('proxy', 'proxy_deny_proof_missing', $name);
        }

        $routing = $layout['routing_proof'] ?? null;
        if (! is_array($routing)
            || ($routing['verified'] ?? false) !== true
            || ($routing['reaches_laravel'] ?? false) !== true) {
            $refuse('routing', 'routing_proof_missing', $name);
        }

        if (($layout['residual_public_pdf_bytes'] ?? null) !== 0) {
            $refuse('residual', 'residual_public_pdf_bytes', $name);
        }

        $unknownPaths = $layout['unknown_paths'] ?? null;
        if (! is_array($unknownPaths) || $unknownPaths !== []) {
            $refuse('unknown', 'unknown_paths_present', $name);
        }

        $testedRoots = $layout['proxy_roots_tested'] ?? null;
        if (! is_array($testedRoots)) {
            $refuse('proxy', 'proxy_roots_untested', $name);

            return;
        }

        foreach ($requiredProxyRoots as $root) {
            if (! in_array($root, $testedRoots, true)) {
                $refuse('proxy', 'untested_proxy_root:'.$root, $name);
            }
        }
    }
}
