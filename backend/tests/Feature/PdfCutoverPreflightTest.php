<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Support\Media\PdfCutoverPreflight;
use Tests\TestCase;

/**
 * Ticket-14 local slice: the release preflight must refuse production
 * activation unless per-layout host evidence proves denial, routing, and
 * non-PDF restoration. Host evidence itself stays operator-owned; these tests
 * only pin the fail-closed evaluator.
 */
class PdfCutoverPreflightTest extends TestCase
{
    private function completeManifest(): array
    {
        return [
            'captured_at' => '2026-09-24T00:00:00Z',
            'operator' => ['authorized' => true, 'name' => 'operator-1'],
            'inventory' => [
                'reconciled' => true,
                'unresolved' => [],
                'required_proxy_roots' => ['attachments', 'media'],
            ],
            'layouts' => [
                [
                    'name' => 'split-domain',
                    'deny_proof' => [
                        'verified' => true,
                        'normal_pdf_blocked' => true,
                        'atypical_extension_blocked' => true,
                        'alias_blocked' => true,
                        'non_pdf_baseline_restored' => true,
                    ],
                    'proxy_deny_proof' => ['verified' => true],
                    'routing_proof' => ['verified' => true, 'reaches_laravel' => true],
                    'residual_public_pdf_bytes' => 0,
                    'unknown_paths' => [],
                    'proxy_roots_tested' => ['attachments', 'media'],
                ],
                [
                    'name' => 'public_html-all-in',
                    'deny_proof' => [
                        'verified' => true,
                        'normal_pdf_blocked' => true,
                        'atypical_extension_blocked' => true,
                        'alias_blocked' => true,
                        'non_pdf_baseline_restored' => true,
                    ],
                    'proxy_deny_proof' => ['verified' => true],
                    'routing_proof' => ['verified' => true, 'reaches_laravel' => true],
                    'residual_public_pdf_bytes' => 0,
                    'unknown_paths' => [],
                    'proxy_roots_tested' => ['attachments', 'media'],
                ],
            ],
        ];
    }

    private function refusalReasons(PdfCutoverPreflight $preflight, array $manifest): array
    {
        $result = $preflight->evaluate($manifest);

        return array_column($result['refusals'], 'reason');
    }

    public function test_complete_evidence_for_both_layouts_is_accepted(): void
    {
        $result = (new PdfCutoverPreflight)->evaluate($this->completeManifest());

        $this->assertTrue($result['ok']);
        $this->assertSame([], $result['refusals']);
    }

    public function test_empty_or_missing_manifest_is_refused(): void
    {
        $preflight = new PdfCutoverPreflight;

        $empty = $preflight->evaluate([]);
        $this->assertFalse($empty['ok']);
        $this->assertNotEmpty($empty['refusals']);

        $null = $preflight->evaluate(null);
        $this->assertFalse($null['ok']);
    }

    public function test_unauthorized_operator_is_refused(): void
    {
        $manifest = $this->completeManifest();
        $manifest['operator']['authorized'] = false;

        $reasons = $this->refusalReasons(new PdfCutoverPreflight, $manifest);

        $this->assertContains('operator_authorization_missing', $reasons);
    }

    public function test_unreconciled_inventory_is_refused(): void
    {
        $manifest = $this->completeManifest();
        $manifest['inventory']['reconciled'] = false;
        $manifest['inventory']['unresolved'] = ['imports/wordpress/2026/07/legacy.bin'];

        $reasons = $this->refusalReasons(new PdfCutoverPreflight, $manifest);

        $this->assertContains('inventory_not_reconciled', $reasons);
        $this->assertContains('inventory_unresolved_paths', $reasons);
    }

    public function test_missing_layout_evidence_is_refused(): void
    {
        $manifest = $this->completeManifest();
        $manifest['layouts'] = [$manifest['layouts'][0]];

        $reasons = $this->refusalReasons(new PdfCutoverPreflight, $manifest);

        $this->assertContains('layout_evidence_missing', $reasons);
    }

    public function test_incomplete_deny_proof_is_refused_per_layout(): void
    {
        $manifest = $this->completeManifest();
        $manifest['layouts'][1]['deny_proof']['atypical_extension_blocked'] = false;
        $manifest['layouts'][1]['deny_proof']['alias_blocked'] = false;

        $reasons = $this->refusalReasons(new PdfCutoverPreflight, $manifest);

        $this->assertContains('deny_proof_incomplete', $reasons);
        $this->assertContains('layout_failed', $reasons);
    }

    public function test_missing_deny_proof_and_untested_proxy_roots_are_refused(): void
    {
        $manifest = $this->completeManifest();
        unset($manifest['layouts'][0]['deny_proof']);
        unset($manifest['layouts'][0]['proxy_roots_tested']);

        $reasons = $this->refusalReasons(new PdfCutoverPreflight, $manifest);

        $this->assertContains('deny_proof_missing', $reasons);
        $this->assertContains('proxy_roots_untested', $reasons);
    }

    public function test_layout_that_does_not_reach_laravel_is_refused(): void
    {
        $manifest = $this->completeManifest();
        $manifest['layouts'][0]['routing_proof'] = ['verified' => true, 'reaches_laravel' => false];

        $reasons = $this->refusalReasons(new PdfCutoverPreflight, $manifest);

        $this->assertContains('routing_proof_missing', $reasons);
    }

    public function test_missing_inventory_evidence_is_refused(): void
    {
        $manifest = $this->completeManifest();
        unset($manifest['inventory']);

        $reasons = $this->refusalReasons(new PdfCutoverPreflight, $manifest);

        $this->assertContains('inventory_evidence_missing', $reasons);
    }

    public function test_proxy_roots_must_match_the_fixed_contract_set(): void
    {
        $manifest = $this->completeManifest();
        $manifest['inventory']['required_proxy_roots'] = [];

        $reasons = $this->refusalReasons(new PdfCutoverPreflight, $manifest);
        $this->assertContains('proxy_roots_mismatch', $reasons);

        // A manifest cannot narrow or widen the proven surface.
        $manifest = $this->completeManifest();
        $manifest['inventory']['required_proxy_roots'] = ['attachments', 'media', 'uploads'];

        $reasons = $this->refusalReasons(new PdfCutoverPreflight, $manifest);
        $this->assertContains('proxy_roots_mismatch', $reasons);

        $manifest = $this->completeManifest();
        unset($manifest['inventory']['required_proxy_roots']);

        $reasons = $this->refusalReasons(new PdfCutoverPreflight, $manifest);
        $this->assertContains('proxy_roots_mismatch', $reasons);
    }

    public function test_duplicate_layout_evidence_is_refused(): void
    {
        $manifest = $this->completeManifest();
        $manifest['layouts'][] = $manifest['layouts'][0];

        $reasons = $this->refusalReasons(new PdfCutoverPreflight, $manifest);

        $this->assertContains('duplicate_layout_evidence', $reasons);
    }

    public function test_missing_evidence_timestamp_is_refused(): void
    {
        $manifest = $this->completeManifest();
        unset($manifest['captured_at']);

        $reasons = $this->refusalReasons(new PdfCutoverPreflight, $manifest);

        $this->assertContains('evidence_timestamp_missing', $reasons);
    }

    public function test_malformed_evidence_timestamp_is_refused(): void
    {
        foreach (['2026-09-24 00:00:00', '2026-09-24T00:00:00', '24-09-2026T00:00:00Z', 'yesterday'] as $capturedAt) {
            $manifest = $this->completeManifest();
            $manifest['captured_at'] = $capturedAt;

            $reasons = $this->refusalReasons(new PdfCutoverPreflight, $manifest);

            $this->assertContains('evidence_timestamp_invalid', $reasons, "captured_at: {$capturedAt}");
        }
    }

    public function test_missing_proxy_deny_or_routing_proof_is_refused(): void
    {
        $manifest = $this->completeManifest();
        $manifest['layouts'][0]['proxy_deny_proof']['verified'] = false;
        $manifest['layouts'][0]['routing_proof']['verified'] = false;

        $reasons = $this->refusalReasons(new PdfCutoverPreflight, $manifest);

        $this->assertContains('proxy_deny_proof_missing', $reasons);
        $this->assertContains('routing_proof_missing', $reasons);
    }

    public function test_residual_public_bytes_and_unknown_paths_are_refused(): void
    {
        $manifest = $this->completeManifest();
        $manifest['layouts'][0]['residual_public_pdf_bytes'] = 2048;
        $manifest['layouts'][0]['unknown_paths'] = ['storage/attachments/unknown.pdf'];

        $reasons = $this->refusalReasons(new PdfCutoverPreflight, $manifest);

        $this->assertContains('residual_public_pdf_bytes', $reasons);
        $this->assertContains('unknown_paths_present', $reasons);
    }

    public function test_untested_proxy_root_is_refused(): void
    {
        $manifest = $this->completeManifest();
        $manifest['layouts'][0]['proxy_roots_tested'] = ['attachments'];

        $reasons = $this->refusalReasons(new PdfCutoverPreflight, $manifest);

        $this->assertContains('untested_proxy_root:media', $reasons);
    }

    public function test_unrestored_non_pdf_baseline_is_refused(): void
    {
        $manifest = $this->completeManifest();
        $manifest['layouts'][0]['deny_proof']['non_pdf_baseline_restored'] = false;

        $reasons = $this->refusalReasons(new PdfCutoverPreflight, $manifest);

        $this->assertContains('non_pdf_baseline_not_restored', $reasons);
    }

    public function test_preflight_command_refuses_when_the_manifest_file_is_missing(): void
    {
        $path = sys_get_temp_dir().'/pdf-preflight-missing-'.bin2hex(random_bytes(6)).'.json';

        $this->artisan('media:pdf-cutover-preflight', ['--manifest' => $path])
            ->expectsOutputToContain('manifest_missing')
            ->assertExitCode(1);
    }

    public function test_preflight_command_refuses_invalid_json(): void
    {
        $path = $this->writeManifestFile('{not json');

        try {
            $this->artisan('media:pdf-cutover-preflight', ['--manifest' => $path])
                ->expectsOutputToContain('manifest_invalid')
                ->assertExitCode(1);
        } finally {
            @unlink($path);
        }
    }

    public function test_preflight_command_never_stack_traces_on_structurally_malformed_manifests(): void
    {
        // Valid JSON with wrong shapes must always produce the documented
        // refusal list (never an exception/stack trace).
        $manifests = [
            '{"operator": "not-an-object"}',
            '{"layouts": "not-a-list"}',
            '{"inventory": 42}',
            '{"layouts": [{"name": 7}], "inventory": {"required_proxy_roots": "attachments"}}',
        ];

        foreach ($manifests as $contents) {
            $path = $this->writeManifestFile($contents);

            try {
                $this->artisan('media:pdf-cutover-preflight', ['--manifest' => $path])
                    ->expectsOutputToContain('"refusals"')
                    ->expectsOutputToContain('"ok": false')
                    ->assertExitCode(1);
            } finally {
                @unlink($path);
            }
        }
    }

    public function test_preflight_command_accepts_a_complete_evidence_set(): void
    {
        $path = $this->writeManifestFile((string) json_encode($this->completeManifest()));

        try {
            $this->artisan('media:pdf-cutover-preflight', ['--manifest' => $path])
                ->expectsOutputToContain('"ok": true')
                ->assertExitCode(0);
        } finally {
            @unlink($path);
        }
    }

    public function test_preflight_command_refuses_incomplete_evidence_with_reasons(): void
    {
        $manifest = $this->completeManifest();
        $manifest['operator']['authorized'] = false;
        $path = $this->writeManifestFile((string) json_encode($manifest));

        try {
            $this->artisan('media:pdf-cutover-preflight', ['--manifest' => $path])
                ->expectsOutputToContain('operator_authorization_missing')
                ->assertExitCode(1);
        } finally {
            @unlink($path);
        }
    }

    private function writeManifestFile(string $contents): string
    {
        $path = sys_get_temp_dir().'/pdf-preflight-'.bin2hex(random_bytes(6)).'.json';
        file_put_contents($path, $contents);

        return $path;
    }
}
