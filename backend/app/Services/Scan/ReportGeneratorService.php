<?php

declare(strict_types=1);

namespace App\Services\Scan;

use App\Models\ScanFinding;
use App\Models\ScanResult;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Log;
use Throwable;

final class ReportGeneratorService
{
    private string $reportVersion = '1.0.0';

    public function generateFullReport(?string $outputPath = null): array
    {
        $startTime = microtime(true);
        $startedAt = now()->toIso8601String();

        $report = [
            'version' => $this->reportVersion,
            'project_name' => config('app.name'),
            'generated_at' => $startedAt,
            'environment' => app()->environment(),
            'php_version' => PHP_VERSION,
            'laravel_version' => app()->version(),
            'summary' => $this->generateSummary(),
            'findings' => $this->collectFindings(),
            'scan_history' => $this->getRecentScanHistory(),
            'recommendations' => $this->generateRecommendations(),
        ];

        $executionTime = round((microtime(true) - $startTime) * 1000, 2);
        $report['execution_time_ms'] = $executionTime;

        if ($outputPath) {
            $this->writeReportToFile($report, $outputPath);
        }

        return $report;
    }

    public function generateSummary(): array
    {
        $totalFindings = ScanFinding::unresolved()->count();
        $findingsBySeverity = ScanFinding::unresolved()
            ->selectRaw('severity, COUNT(*) as count')
            ->groupBy('severity')
            ->pluck('count', 'severity')
            ->toArray();

        $findingsByCategory = ScanFinding::unresolved()
            ->selectRaw('category, COUNT(*) as count')
            ->groupBy('category')
            ->pluck('count', 'category')
            ->toArray();

        $recentScans = ScanResult::recent(7)->count();
        $resolvedThisWeek = ScanFinding::where('is_resolved', true)
            ->where('resolved_at', '>=', now()->subDays(7))
            ->count();

        $overallStatus = $this->determineOverallStatus($findingsBySeverity);

        return [
            'overall_status' => $overallStatus,
            'total_findings' => $totalFindings,
            'severity_breakdown' => [
                'critical' => $findingsBySeverity['critical'] ?? 0,
                'high' => $findingsBySeverity['high'] ?? 0,
                'medium' => $findingsBySeverity['medium'] ?? 0,
                'low' => $findingsBySeverity['low'] ?? 0,
                'info' => $findingsBySeverity['info'] ?? 0,
            ],
            'category_breakdown' => $findingsByCategory,
            'scans_last_7_days' => $recentScans,
            'resolved_last_7_days' => $resolvedThisWeek,
            'health_score' => $this->calculateHealthScore($findingsBySeverity, $totalFindings),
        ];
    }

    public function collectFindings(?string $severity = null): array
    {
        $query = ScanFinding::with('scanResult')
            ->unresolved()
            ->orderByRaw("FIELD(severity, 'critical', 'high', 'medium', 'low', 'info')")
            ->orderBy('created_at', 'desc');

        if ($severity) {
            $query->where('severity', $severity);
        }

        return $query->get()
            ->map(fn (ScanFinding $finding) => $finding->toExportArray())
            ->toArray();
    }

    public function getRecentScanHistory(int $limit = 10): array
    {
        return ScanResult::with('findingsList')
            ->orderBy('created_at', 'desc')
            ->limit($limit)
            ->get()
            ->map(fn (ScanResult $result) => [
                'scan_id' => $result->scan_id,
                'scan_type' => $result->scan_type,
                'status' => $result->status,
                'severity' => $result->severity,
                'findings_count' => $result->findingsList()->unresolved()->count(),
                'execution_time_ms' => $result->execution_time_ms,
                'created_at' => $result->created_at?->toIso8601String(),
                'completed_at' => $result->completed_at?->toIso8601String(),
            ])
            ->toArray();
    }

    public function generateRecommendations(): array
    {
        $recommendations = [];
        $findingsByCategory = ScanFinding::unresolved()
            ->selectRaw('category, severity, COUNT(*) as count')
            ->groupBy('category', 'severity')
            ->get();

        foreach ($findingsByCategory as $group) {
            $recommendation = $this->getCategoryRecommendation($group->category, $group->severity, $group->count);
            if ($recommendation) {
                $recommendations[] = $recommendation;
            }
        }

        $criticalCount = ScanFinding::unresolved()->critical()->count();
        if ($criticalCount > 0) {
            array_unshift($recommendations, [
                'priority' => 1,
                'category' => 'security',
                'severity' => 'critical',
                'message' => "Address {$criticalCount} critical finding(s) immediately. These pose immediate risk to application security.",
                'action' => 'Review and fix all critical findings within 24 hours.',
            ]);
        }

        $highCount = ScanFinding::unresolved()->high()->count();
        if ($highCount > 0) {
            $recommendations[] = [
                'priority' => 2,
                'category' => 'security',
                'severity' => 'high',
                'message' => "Address {$highCount} high-severity finding(s) within the next week.",
                'action' => 'Create tickets for each high-severity finding and assign to the appropriate team.',
            ];
        }

        usort($recommendations, fn ($a, $b) => $a['priority'] <=> $b['priority']);

        return $recommendations;
    }

    private function determineOverallStatus(array $findingsBySeverity): string
    {
        if (($findingsBySeverity['critical'] ?? 0) > 0) {
            return 'critical';
        }

        if (($findingsBySeverity['high'] ?? 0) > 0) {
            return 'at_risk';
        }

        if (($findingsBySeverity['medium'] ?? 0) > 0) {
            return 'warning';
        }

        if (($findingsBySeverity['low'] ?? 0) > 0) {
            return 'stable';
        }

        return 'healthy';
    }

    private function calculateHealthScore(array $findingsBySeverity, int $totalFindings): int
    {
        if ($totalFindings === 0) {
            return 100;
        }

        $penalty = 0;
        $penalty += ($findingsBySeverity['critical'] ?? 0) * 25;
        $penalty += ($findingsBySeverity['high'] ?? 0) * 10;
        $penalty += ($findingsBySeverity['medium'] ?? 0) * 3;
        $penalty += ($findingsBySeverity['low'] ?? 0) * 1;

        $score = max(0, 100 - $penalty);

        return (int) $score;
    }

    private function getCategoryRecommendation(string $category, string $severity, int $count): ?array
    {
        $priority = match ($severity) {
            'critical' => 1,
            'high' => 2,
            'medium' => 3,
            'low' => 4,
            default => 5,
        };

        $messages = [
            'security' => "Review {$count} security-related finding(s) to protect against vulnerabilities.",
            'database' => "Optimize database based on {$count} finding(s) to improve performance.",
            'configuration' => "Update configuration to address {$count} finding(s) for better security and stability.",
            'dependency' => "Update dependencies to resolve {$count} finding(s) and reduce technical debt.",
            'code_quality' => "Refactor code to address {$count} finding(s) and improve maintainability.",
            'performance' => "Optimize application performance based on {$count} finding(s).",
        ];

        $actions = [
            'security' => 'Run security audit and apply patches for identified vulnerabilities.',
            'database' => 'Review index usage, query patterns, and table sizes.',
            'configuration' => 'Update environment variables and configuration files.',
            'dependency' => 'Run composer outdated and npm outdated to identify updates.',
            'code_quality' => 'Run static analysis tools and address reported issues.',
            'performance' => 'Profile application and optimize critical paths.',
        ];

        if (! isset($messages[$category])) {
            return null;
        }

        return [
            'priority' => $priority,
            'category' => $category,
            'severity' => $severity,
            'message' => $messages[$category],
            'action' => $actions[$category] ?? 'Review and address the findings.',
        ];
    }

    private function writeReportToFile(array $report, string $path): void
    {
        try {
            $directory = dirname($path);

            if (! File::isDirectory($directory)) {
                File::makeDirectory($directory, 0755, true);
            }

            $content = json_encode($report, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
            File::put($path, $content);

            Log::info('Scan report generated', ['path' => $path]);
        } catch (Throwable $e) {
            Log::error('Failed to write scan report', [
                'path' => $path,
                'error' => $e->getMessage(),
            ]);

            throw $e;
        }
    }

    public function exportToMarkdown(array $report): string
    {
        $lines = [];

        $lines[] = '# Project Scan Report';
        $lines[] = '';
        $lines[] = "**Generated:** {$report['generated_at']}";
        $lines[] = "**Environment:** {$report['environment']}";
        $lines[] = "**Health Score:** {$report['summary']['health_score']}/100";
        $lines[] = '';

        $lines[] = '## Summary';
        $lines[] = '';
        $lines[] = '| Severity | Count |';
        $lines[] = '|----------|-------|';

        foreach ($report['summary']['severity_breakdown'] as $severity => $count) {
            $lines[] = "| {$severity} | {$count} |";
        }

        $lines[] = '';
        $lines[] = '## Findings';
        $lines[] = '';

        if (empty($report['findings'])) {
            $lines[] = 'No unresolved findings.';
        } else {
            foreach (array_slice($report['findings'], 0, 50) as $finding) {
                $lines[] = "### {$finding['title']}";
                $lines[] = '';
                $lines[] = "- **Severity:** {$finding['severity']}";
                $lines[] = "- **Category:** {$finding['category']}";

                if ($finding['location']) {
                    $lines[] = "- **Location:** `{$finding['location']}`";
                }

                if ($finding['description']) {
                    $lines[] = "- **Description:** {$finding['description']}";
                }

                if ($finding['recommendation']) {
                    $lines[] = "- **Recommendation:** {$finding['recommendation']}";
                }

                $lines[] = '';
            }

            if (count($report['findings']) > 50) {
                $remaining = count($report['findings']) - 50;
                $lines[] = "... and {$remaining} more findings.";
            }
        }

        $lines[] = '## Recommendations';
        $lines[] = '';

        foreach ($report['recommendations'] as $rec) {
            $lines[] = "{$rec['priority']}. **{$rec['category']}** ({$rec['severity']}): {$rec['message']}";
            $lines[] = "   - Action: {$rec['action']}";
            $lines[] = '';
        }

        return implode("\n", $lines);
    }
}
