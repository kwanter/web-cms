<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Exceptions\ScanException;
use App\Services\Scan\ConfigurationValidator;
use App\Services\Scan\DatabaseHealthService;
use App\Services\Scan\DependencyAuditService;
use App\Services\Scan\SecurityAuditService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;
use Throwable;

final class ProjectScanCommand extends Command
{
    protected $signature = 'project:scan
        {--database : Run database health scan}
        {--security : Run security audit scan}
        {--dependencies : Run dependency audit scan}
        {--configuration : Run configuration validation scan}
        {--all : Run all scans}
        {--output= : Output file path for JSON report}
        {--pretty : Pretty print JSON output}';

    protected $description = 'Run comprehensive project scans and output JSON report';

    private array $results = [];

    private bool $hasErrors = false;

    public function handle(
        DatabaseHealthService $databaseHealth,
        SecurityAuditService $securityAudit,
        DependencyAuditService $dependencyAudit,
        ConfigurationValidator $configurationValidator
    ): int {
        $this->info('Starting project scan...');
        $this->newLine();

        $runAll = $this->option('all') || ! $this->hasAnySpecificOption();

        $startTime = microtime(true);

        if ($runAll || $this->option('database')) {
            $this->runScan('database', 'Database Health', fn () => $databaseHealth->healthCheck());
        }

        if ($runAll || $this->option('security')) {
            $this->runScan('security', 'Security Audit', fn () => $securityAudit->audit());
        }

        if ($runAll || $this->option('dependencies')) {
            $this->runScan('dependencies', 'Dependency Audit', fn () => $dependencyAudit->audit());
        }

        if ($runAll || $this->option('configuration')) {
            $this->runScan('configuration', 'Configuration Validation', fn () => $configurationValidator->validate());
        }

        $executionTime = round((microtime(true) - $startTime) * 1000, 2);

        $this->results['meta'] = [
            'scan_timestamp' => now()->toIso8601String(),
            'execution_time_ms' => $executionTime,
            'environment' => app()->environment(),
            'laravel_version' => app()->version(),
            'php_version' => PHP_VERSION,
        ];

        $this->results['summary'] = $this->generateSummary();

        $this->outputResults();

        return $this->hasErrors ? self::FAILURE : self::SUCCESS;
    }

    private function hasAnySpecificOption(): bool
    {
        return $this->option('database') ||
            $this->option('security') ||
            $this->option('dependencies') ||
            $this->option('configuration');
    }

    private function runScan(string $key, string $name, callable $scan): void
    {
        $this->output->write("<info>Running {$name}...</info>");

        try {
            $result = $scan();

            $this->results[$key] = $result;

            $status = $this->determineScanStatus($result);
            $this->output->writeln(" <comment>[{$status}]</comment>");

            if ($status === 'error' || $status === 'critical') {
                $this->hasErrors = true;
            }
        } catch (ScanException $e) {
            $this->results[$key] = [
                'status' => 'error',
                'error' => $e->getMessage(),
                'code' => $e->getCode(),
            ];

            $this->output->writeln(' <error>[ERROR]</error>');
            $this->error("  {$e->getMessage()}");
            $this->hasErrors = true;
        } catch (Throwable $e) {
            $this->results[$key] = [
                'status' => 'error',
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString(),
            ];

            $this->output->writeln(' <error>[ERROR]</error>');
            $this->error("  Unexpected error: {$e->getMessage()}");
            $this->hasErrors = true;
        }
    }

    private function determineScanStatus(array $result): string
    {
        if (isset($result['status'])) {
            return match ($result['status']) {
                'healthy', 'secure', 'completed', 'valid', 'up_to_date', 'connected' => 'ok',
                'warning', 'at_risk', 'outdated' => 'warning',
                'critical', 'vulnerable', 'error', 'insecure', 'failed' => 'critical',
                default => $result['status'],
            };
        }

        return 'unknown';
    }

    private function generateSummary(): array
    {
        $summary = [
            'overall_status' => $this->hasErrors ? 'issues_found' : 'healthy',
            'scans_run' => count($this->results) - 2,
            'issues' => [],
        ];

        if (isset($this->results['security']['findings_count'])) {
            $summary['issues']['security'] = [
                'total' => $this->results['security']['findings_count'],
                'critical' => $this->results['security']['critical_count'] ?? 0,
                'high' => $this->results['security']['high_count'] ?? 0,
                'medium' => $this->results['security']['medium_count'] ?? 0,
                'low' => $this->results['security']['low_count'] ?? 0,
            ];
        }

        if (isset($this->results['dependencies']['summary'])) {
            $depSummary = $this->results['dependencies']['summary'];
            $summary['issues']['dependencies'] = [
                'outdated' => $depSummary['outdated_packages'] ?? 0,
                'license_issues' => $depSummary['license_issues'] ?? 0,
                'vulnerabilities' => $depSummary['security_vulnerabilities'] ?? 0,
                'health_score' => $depSummary['health_score'] ?? 100,
            ];
        }

        if (isset($this->results['configuration']['findings_count'])) {
            $summary['issues']['configuration'] = [
                'total' => $this->results['configuration']['findings_count'],
                'critical' => $this->results['configuration']['critical_count'] ?? 0,
                'warning' => $this->results['configuration']['warning_count'] ?? 0,
                'info' => $this->results['configuration']['info_count'] ?? 0,
            ];
        }

        if (isset($this->results['database'])) {
            $dbHealth = $this->results['database'];
            $summary['issues']['database'] = [
                'connection_status' => $dbHealth['connection']['status'] ?? 'unknown',
                'unused_indexes' => count($dbHealth['indexes']['unused_indexes'] ?? []),
                'missing_indexes' => count($dbHealth['indexes']['missing_indexes'] ?? []),
            ];
        }

        return $summary;
    }

    private function outputResults(): void
    {
        $outputPath = $this->option('output');
        $prettyPrint = $this->option('pretty');

        $jsonOptions = $prettyPrint ? JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES : 0;
        $jsonOutput = json_encode($this->results, $jsonOptions | JSON_THROW_ON_ERROR);

        if ($outputPath) {
            $directory = dirname($outputPath);

            if (! File::isDirectory($directory)) {
                File::makeDirectory($directory, 0755, true);
            }

            File::put($outputPath, $jsonOutput);
            $this->newLine();
            $this->info("Report saved to: {$outputPath}");
        } else {
            $this->newLine();
            $this->line(str_repeat('=', 60));
            $this->info('Scan Results:');
            $this->line(str_repeat('=', 60));
            $this->newLine();
            $this->line($jsonOutput);
        }

        $this->newLine();
        $this->displaySummaryTable();
    }

    private function displaySummaryTable(): void
    {
        $summary = $this->results['summary'] ?? [];

        $this->table(
            ['Category', 'Status', 'Details'],
            $this->buildSummaryRows($summary)
        );
    }

    private function buildSummaryRows(array $summary): array
    {
        $rows = [];

        $rows[] = ['Overall', $this->formatStatus($summary['overall_status'] ?? 'unknown'), ''];

        if (isset($summary['issues']['security'])) {
            $sec = $summary['issues']['security'];
            $status = $sec['critical'] > 0 ? 'critical' : ($sec['high'] > 0 ? 'warning' : 'ok');
            $rows[] = [
                'Security',
                $this->formatStatus($status),
                "{$sec['total']} findings ({$sec['critical']} critical, {$sec['high']} high)",
            ];
        }

        if (isset($summary['issues']['dependencies'])) {
            $dep = $summary['issues']['dependencies'];
            $status = $dep['vulnerabilities'] > 0 ? 'critical' : ($dep['outdated'] > 0 ? 'warning' : 'ok');
            $rows[] = [
                'Dependencies',
                $this->formatStatus($status),
                "Score: {$dep['health_score']}, {$dep['outdated']} outdated, {$dep['vulnerabilities']} vulnerable",
            ];
        }

        if (isset($summary['issues']['configuration'])) {
            $cfg = $summary['issues']['configuration'];
            $status = $cfg['critical'] > 0 ? 'critical' : ($cfg['warning'] > 0 ? 'warning' : 'ok');
            $rows[] = [
                'Configuration',
                $this->formatStatus($status),
                "{$cfg['total']} findings ({$cfg['critical']} critical, {$cfg['warning']} warnings)",
            ];
        }

        if (isset($summary['issues']['database'])) {
            $db = $summary['issues']['database'];
            $status = $db['connection_status'] === 'healthy' ? 'ok' : 'warning';
            $rows[] = [
                'Database',
                $this->formatStatus($status),
                "Connection: {$db['connection_status']}",
            ];
        }

        return $rows;
    }

    private function formatStatus(string $status): string
    {
        return match ($status) {
            'ok', 'healthy', 'secure', 'connected' => '<info>✓ OK</info>',
            'warning', 'at_risk', 'outdated' => '<comment>⚠ Warning</comment>',
            'critical', 'error', 'vulnerable', 'insecure', 'failed' => '<error>✗ Critical</error>',
            'issues_found' => '<comment>⚠ Issues Found</comment>',
            default => "<fg=gray>? {$status}</>",
        };
    }
}
