<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Support\Media\PdfCutoverPreflight;
use Illuminate\Console\Command;
use Throwable;

/**
 * Release gate for the private-PDF cutover.
 *
 * Reads the redacted per-layout evidence manifest produced by the operator
 * rehearsal and exits non-zero unless production activation is proven safe.
 * The command never contacts a host and never lifts a host guard itself.
 */
final class PdfCutoverPreflightCommand extends Command
{
    protected $signature = 'media:pdf-cutover-preflight
        {--manifest= : Path to the redacted evidence manifest JSON produced by the host rehearsal}';

    protected $description = 'Refuse the private-PDF production cutover unless per-layout denial, routing, and restoration evidence is complete';

    public function handle(PdfCutoverPreflight $preflight): int
    {
        $manifestPath = $this->option('manifest');
        if (! is_string($manifestPath) || $manifestPath === '') {
            $this->emit(['ok' => false, 'refusals' => [['scope' => 'manifest', 'reason' => 'manifest_missing', 'layout' => null]]]);

            return self::FAILURE;
        }

        if (! is_file($manifestPath)) {
            $this->emit(['ok' => false, 'refusals' => [['scope' => 'manifest', 'reason' => 'manifest_missing', 'layout' => null]]]);

            return self::FAILURE;
        }

        try {
            $decoded = json_decode((string) file_get_contents($manifestPath), true, 512, JSON_THROW_ON_ERROR);
        } catch (Throwable) {
            $this->emit(['ok' => false, 'refusals' => [['scope' => 'manifest', 'reason' => 'manifest_invalid', 'layout' => null]]]);

            return self::FAILURE;
        }

        if (! is_array($decoded)) {
            $this->emit(['ok' => false, 'refusals' => [['scope' => 'manifest', 'reason' => 'manifest_invalid', 'layout' => null]]]);

            return self::FAILURE;
        }

        try {
            $result = $preflight->evaluate($decoded);
        } catch (Throwable) {
            // Structurally malformed (but valid JSON) manifests must produce
            // the documented refusal, never a stack trace.
            $this->emit(['ok' => false, 'refusals' => [['scope' => 'manifest', 'reason' => 'manifest_invalid', 'layout' => null]]]);

            return self::FAILURE;
        }

        $this->emit($result);

        return $result['ok'] ? self::SUCCESS : self::FAILURE;
    }

    /** @param array<string, mixed> $result */
    private function emit(array $result): void
    {
        // Line-by-line so test expectations and log readers see discrete facts.
        foreach (explode("\n", (string) json_encode($result, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES)) as $line) {
            $this->line($line);
        }
    }
}
