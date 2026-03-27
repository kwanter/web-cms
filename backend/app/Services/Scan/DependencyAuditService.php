<?php

declare(strict_types=1);

namespace App\Services\Scan;

use App\Exceptions\ScanException;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Log;
use Symfony\Component\Process\Process;

final class DependencyAuditService
{
    private string $basePath;

    private array $licenseCompatibility = [
        'MIT' => ['MIT', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0', 'ISC', 'PHP-3.0', 'WTFPL'],
        'Apache-2.0' => ['MIT', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0', 'ISC'],
        'BSD-2-Clause' => ['MIT', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0', 'ISC'],
        'BSD-3-Clause' => ['MIT', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0', 'ISC'],
        'GPL-3.0' => ['MIT', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0', 'GPL-3.0', 'LGPL-3.0'],
        'LGPL-3.0' => ['MIT', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0', 'LGPL-3.0', 'GPL-3.0'],
    ];

    private array $problematicLicenses = [
        'GPL-2.0',
        'GPL-3.0',
        'AGPL-3.0',
        'LGPL-2.1',
        'LGPL-3.0',
        'MPL-2.0',
        'CDDL-1.0',
        'EPL-1.0',
    ];

    private array $securityAdvisoryPackages = [];

    public function __construct(?string $basePath = null)
    {
        $this->basePath = $basePath ?? base_path();
    }

    public function audit(): array
    {
        $this->validateComposerJson();

        return [
            'status' => 'completed',
            'dependencies' => $this->analyzeDependencies(),
            'outdated' => $this->detectOutdatedPackages(),
            'licenses' => $this->checkLicenseCompatibility(),
            'security' => $this->checkSecurityAdvisories(),
            'summary' => $this->generateSummary(),
            'timestamp' => now()->toIso8601String(),
        ];
    }

    public function analyzeDependencies(): array
    {
        $packages = $this->getInstalledPackages();

        return [
            'total_count' => $packages->count(),
            'direct_count' => $packages->where('direct', true)->count(),
            'dev_count' => $packages->where('dev', true)->count(),
            'packages' => $packages->map(fn ($pkg) => [
                'name' => $pkg['name'],
                'version' => $pkg['version'],
                'license' => $pkg['license'],
                'direct' => $pkg['direct'],
                'dev' => $pkg['dev'],
                'homepage' => $pkg['homepage'] ?? null,
                'description' => $pkg['description'] ?? null,
            ])->all(),
        ];
    }

    public function detectOutdatedPackages(): array
    {
        $outdated = $this->runComposerCommand(['outdated', '--format=json']);

        if (empty($outdated)) {
            return [
                'status' => 'up_to_date',
                'packages' => [],
            ];
        }

        $data = json_decode($outdated, true);
        $packages = collect($data['installed'] ?? []);

        return [
            'status' => $packages->isNotEmpty() ? 'outdated' : 'up_to_date',
            'count' => $packages->count(),
            'packages' => $packages->map(fn ($pkg) => [
                'name' => $pkg['name'],
                'current' => $pkg['version'] ?? 'unknown',
                'latest' => $pkg['latest'] ?? 'unknown',
                'latest_status' => $pkg['latest-status'] ?? 'unknown',
                'description' => $pkg['description'] ?? null,
                'abandoned' => $pkg['abandoned'] ?? false,
            ])->all(),
        ];
    }

    public function checkLicenseCompatibility(): array
    {
        $packages = $this->getInstalledPackages();
        $projectLicense = $this->getProjectLicense();
        $compatibleLicenses = $this->licenseCompatibility[$projectLicense] ?? [];

        $issues = [];
        $licenses = [];

        foreach ($packages as $package) {
            $pkgLicenses = (array) ($package['license'] ?? ['Unknown']);

            foreach ($pkgLicenses as $license) {
                if (! isset($licenses[$license])) {
                    $licenses[$license] = 0;
                }
                $licenses[$license]++;

                if ($projectLicense && ! in_array($license, $compatibleLicenses) && in_array($license, $this->problematicLicenses)) {
                    $issues[] = [
                        'package' => $package['name'],
                        'license' => $license,
                        'severity' => $this->getLicenseSeverity($license),
                        'message' => "Package `{$package['name']}` uses {$license} license which may be incompatible with project license {$projectLicense}",
                        'recommendation' => 'Review license compatibility or consider alternatives',
                    ];
                }
            }
        }

        return [
            'project_license' => $projectLicense,
            'found_licenses' => $licenses,
            'issues' => $issues,
            'issues_count' => count($issues),
        ];
    }

    public function checkSecurityAdvisories(): array
    {
        $auditResult = $this->runComposerCommand(['audit', '--format=json']);

        if (empty($auditResult)) {
            return [
                'status' => 'secure',
                'advisories' => [],
            ];
        }

        $data = json_decode($auditResult, true);

        if (json_last_error() !== JSON_ERROR_NONE) {
            return [
                'status' => 'unknown',
                'message' => 'Unable to parse security audit results',
                'advisories' => [],
            ];
        }

        $advisories = collect($data['advisories'] ?? []);

        $findings = [];
        foreach ($advisories as $package => $packageAdvisories) {
            foreach ($packageAdvisories as $advisory) {
                $findings[] = [
                    'package' => $package,
                    'cve' => $advisory['cve'] ?? null,
                    'title' => $advisory['title'] ?? 'Unknown vulnerability',
                    'severity' => $advisory['severity'] ?? 'unknown',
                    'link' => $advisory['link'] ?? null,
                    'reported_at' => $advisory['reportedAt'] ?? null,
                    'recommendation' => $advisory['recommendation'] ?? 'Update to a secure version',
                ];
            }
        }

        return [
            'status' => $findings ? 'vulnerable' : 'secure',
            'advisories_count' => count($findings),
            'advisories' => $findings,
        ];
    }

    private function validateComposerJson(): void
    {
        $composerJson = $this->basePath.'/composer.json';
        $composerLock = $this->basePath.'/composer.lock';

        if (! File::exists($composerJson)) {
            throw ScanException::fileAccessFailed($composerJson);
        }

        if (! File::exists($composerLock)) {
            throw ScanException::invalidConfiguration('composer.lock not found. Run composer install first.');
        }
    }

    private function getInstalledPackages(): Collection
    {
        $output = $this->runComposerCommand(['show', '--format=json', '--all']);

        if (empty($output)) {
            return collect();
        }

        $data = json_decode($output, true);

        if (json_last_error() !== JSON_ERROR_NONE) {
            Log::warning('Failed to parse composer show output', ['error' => json_last_error_msg()]);

            return collect();
        }

        $directDeps = $this->getDirectDependencies();

        return collect($data['installed'] ?? [])
            ->map(fn ($pkg) => [
                'name' => $pkg['name'],
                'version' => $pkg['version'] ?? 'unknown',
                'license' => $pkg['license'] ?? ['Unknown'],
                'direct' => in_array($pkg['name'], $directDeps['require']),
                'dev' => in_array($pkg['name'], $directDeps['require-dev']),
                'homepage' => $pkg['homepage'] ?? null,
                'source' => $pkg['source'] ?? null,
                'dist' => $pkg['dist'] ?? null,
                'description' => $pkg['description'] ?? null,
                'autoload' => $pkg['autoload'] ?? [],
                'require' => $pkg['require'] ?? [],
            ]);
    }

    private function getDirectDependencies(): array
    {
        $composerJson = json_decode(File::get($this->basePath.'/composer.json'), true);

        return [
            'require' => array_keys($composerJson['require'] ?? []),
            'require-dev' => array_keys($composerJson['require-dev'] ?? []),
        ];
    }

    private function getProjectLicense(): ?string
    {
        $composerJson = json_decode(File::get($this->basePath.'/composer.json'), true);

        $license = $composerJson['license'] ?? null;

        if (is_array($license)) {
            return $license[0] ?? null;
        }

        return $license;
    }

    private function runComposerCommand(array $arguments): string
    {
        $command = array_merge(['composer'], $arguments);

        $process = new Process($command, $this->basePath);
        $process->setTimeout(120);
        $process->run();

        if (! $process->isSuccessful()) {
            $errorOutput = $process->getErrorOutput();

            if (str_contains($errorOutput, 'No valid composer.json')) {
                throw ScanException::composerCommandFailed(implode(' ', $command), $errorOutput);
            }

            Log::warning('Composer command returned non-zero exit code', [
                'command' => implode(' ', $command),
                'exit_code' => $process->getExitCode(),
                'error' => $errorOutput,
            ]);

            return '';
        }

        return $process->getOutput();
    }

    private function getLicenseSeverity(string $license): string
    {
        return match ($license) {
            'AGPL-3.0' => 'critical',
            'GPL-2.0', 'GPL-3.0' => 'high',
            'LGPL-2.1', 'LGPL-3.0', 'MPL-2.0' => 'medium',
            default => 'low',
        };
    }

    private function generateSummary(): array
    {
        $packages = $this->getInstalledPackages();
        $outdated = $this->detectOutdatedPackages();
        $licenses = $this->checkLicenseCompatibility();
        $security = $this->checkSecurityAdvisories();

        $score = 100;

        $score -= count($outdated['packages'] ?? []) * 2;
        $score -= ($licenses['issues_count'] ?? 0) * 5;
        $score -= ($security['advisories_count'] ?? 0) * 20;

        $score = max(0, $score);

        return [
            'health_score' => $score,
            'total_packages' => $packages->count(),
            'outdated_packages' => count($outdated['packages'] ?? []),
            'license_issues' => $licenses['issues_count'] ?? 0,
            'security_vulnerabilities' => $security['advisories_count'] ?? 0,
            'recommendations' => $this->generateRecommendations($outdated, $licenses, $security),
        ];
    }

    private function generateRecommendations(array $outdated, array $licenses, array $security): array
    {
        $recommendations = [];

        if (! empty($security['advisories'])) {
            $recommendations[] = [
                'priority' => 'critical',
                'message' => 'Security vulnerabilities detected. Run `composer audit` for details and update affected packages immediately.',
            ];
        }

        if (! empty($outdated['packages'])) {
            $recommendations[] = [
                'priority' => 'high',
                'message' => count($outdated['packages']).' packages are outdated. Run `composer update` to update them.',
            ];
        }

        if (($licenses['issues_count'] ?? 0) > 0) {
            $recommendations[] = [
                'priority' => 'medium',
                'message' => 'License compatibility issues detected. Review packages with copyleft licenses.',
            ];
        }

        return $recommendations;
    }
}
