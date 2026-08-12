<?php

declare(strict_types=1);

namespace App\Services\Scan;

use App\Support\Scan\EnvFileParser;
use App\Support\Scan\FindingsLedger;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use RecursiveDirectoryIterator;
use RecursiveIteratorIterator;
use SplFileInfo;

/**
 * Service for performing security audits on the codebase.
 *
 * This service scans PHP files for security vulnerabilities including:
 * - Hardcoded secrets (API keys, passwords, tokens)
 * - SQL injection vectors
 * - Missing middleware on routes
 * - Input validation gaps
 * - Environment configuration issues
 */
final class SecurityAuditService
{
    private FindingsLedger $ledger;

    public function __construct()
    {
        $this->ledger = new FindingsLedger([
            'critical' => 'critical',
            'high' => 'at_risk',
            'medium' => 'warning',
        ], 'secure', true);
    }

    /**
     * Pattern definitions for detecting hardcoded secrets.
     *
     * Keys identify the secret type, values are regex patterns.
     *
     * @var array<string, string>
     */
    private array $secretPatterns = [
        'aws_access_key' => '/AKIA[0-9A-Z]{16}/',
        'aws_secret_key' => '/(?i)aws(.{0,20})?[\'"][0-9a-zA-Z\/+]{40}[\'"]/',
        'generic_api_key' => '/(?i)(api[_-]?key|apikey|api_secret)[\'"\s]*[:=][\'"\s]*[a-zA-Z0-9_\-]{20,}/',
        'private_key' => '/-----BEGIN (?:RSA |EC |DSA )?PRIVATE KEY-----/',
        'jwt_secret' => '/(?i)jwt[_-]?secret[\'"\s]*[:=][\'"\s]*[a-zA-Z0-9_\-]{16,}/',
        'password_hardcoded' => '/(?i)(password|passwd|pwd)[\'"\s]*[:=][\'"\s]*[^\s\'"<>]{8,}[\'"]/',
        'database_password' => '/(?i)(db_password|database_password|mysql_password)[\'"\s]*[:=][\'"\s]*[^\s\'"<>]{8,}/',
        'slack_webhook' => '/https:\/\/hooks\.slack\.com\/services\/T[A-Z0-9]{8}\/B[A-Z0-9]{8}\/[a-zA-Z0-9]{24}/',
        'github_token' => '/ghp_[a-zA-Z0-9]{36}/',
        'stripe_key' => '/sk_(?:live|test)_[a-zA-Z0-9]{24,}/',
        'mailgun_key' => '/key-[a-f0-9]{32}/',
        'sendgrid_key' => '/SG\.[a-zA-Z0-9_\-]{22}\.[a-zA-Z0-9_\-]{43}/',
    ];

    /**
     * Pattern definitions for detecting SQL injection vulnerabilities.
     *
     * @var array<string, string>
     */
    private array $sqlInjectionPatterns = [
        'raw_query_concat' => '/DB::(select|statement|unprepared)\s*\([^)]*\.\s*\$/',
        'where_raw_variable' => '/->whereRaw\s*\([^)]*\.\s*\$/',
        'having_raw_variable' => '/->havingRaw\s*\([^)]*\.\s*\$/',
        'order_by_raw_variable' => '/->orderByRaw\s*\([^)]*\.\s*\$/',
        'direct_sql_concat' => '/\$_(GET|POST|REQUEST)\[[^\]]+\][^;]*\.(?!.*PDO)/',
        'eval_with_input' => '/eval\s*\([^)]*\$_(GET|POST|REQUEST)/',
        'exec_with_input' => '/(exec|shell_exec|system|passthru|popen)\s*\([^)]*\$_(GET|POST|REQUEST)/',
    ];

    /**
     * Paths to exclude from security scanning.
     *
     * @var array<int, string>
     */
    private array $excludePaths = [
        'vendor',
        'node_modules',
        '.git',
        'storage/logs',
        'storage/framework',
        'bootstrap/cache',
        'tests/fixtures',
    ];

    /**
     * Middleware considered acceptable for route protection.
     *
     * @var array<int, string>
     */
    private array $allowedMiddleware = [
        'auth',
        'auth:sanctum',
        'auth:web',
        'auth:api',
        'verified',
        'password.confirm',
        'throttle',
        'signed',
        'can',
        'guest',
    ];

    /**
     * Run a complete security audit.
     *
     * @param  string|null  $basePath  Base path to scan (defaults to base_path())
     * @return array<string, mixed> Complete audit results with findings and summary
     */
    public function audit(?string $basePath = null): array
    {
        $this->ledger->reset();
        $basePath = $basePath ?? base_path();

        $this->scanForHardcodedSecrets($basePath);
        $this->validateEnvironmentVariables($basePath);
        $this->analyzeMiddlewareCoverage($basePath);
        $this->auditInputValidation($basePath);
        $this->detectSqlInjectionVectors($basePath);

        $counts = $this->ledger->countBySeverity();

        return [
            'status' => $this->ledger->determineStatus(),
            'findings_count' => count($this->ledger->findings()),
            'critical_count' => $counts['critical'] ?? 0,
            'high_count' => $counts['high'] ?? 0,
            'medium_count' => $counts['medium'] ?? 0,
            'low_count' => $counts['low'] ?? 0,
            'findings' => $this->ledger->findings(),
            'timestamp' => now()->toIso8601String(),
        ];
    }

    /**
     * Scan PHP files for hardcoded secrets.
     *
     * @param  string  $basePath  Base path to scan
     * @return array<int, array<string, mixed>> Findings for hardcoded secrets
     */
    public function scanForHardcodedSecrets(string $basePath): array
    {
        $phpFiles = $this->getPhpFiles($basePath);

        foreach ($phpFiles as $file) {
            $this->scanFileForSecrets($file, $basePath);
        }

        return array_values(array_filter($this->ledger->findings(), fn ($f) => $f['category'] === 'hardcoded_secret'));
    }

    /**
     * Validate environment variable configuration.
     *
     * Checks that required variables from .env.example are present
     * and that sensitive settings are properly configured.
     *
     * @param  string  $basePath  Base path containing .env files
     * @return array<int, array<string, mixed>> Findings for environment issues
     */
    public function validateEnvironmentVariables(string $basePath): array
    {
        $envExample = $basePath.'/.env.example';
        $envFile = $basePath.'/.env';

        if (File::exists($envExample)) {
            $requiredVars = EnvFileParser::parse(File::get($envExample));
            $currentVars = File::exists($envFile) ? EnvFileParser::parse(File::get($envFile)) : [];

            foreach ($requiredVars as $var => $exampleValue) {
                if (! isset($currentVars[$var])) {
                    $this->ledger->addFinding('high', 'environment', "Required environment variable `{$var}` is not set", [
                        'file' => '.env',
                        'recommendation' => "Add `{$var}` to your .env file",
                    ]);
                }
            }
        }

        $this->checkSensitiveEnvDefaults($basePath);

        return array_values(array_filter($this->ledger->findings(), fn ($f) => $f['category'] === 'environment'));
    }

    /**
     * Analyze route definitions for middleware coverage.
     *
     * @param  string  $basePath  Base path containing routes directory
     * @return array<int, array<string, mixed>> Findings for middleware issues
     */
    public function analyzeMiddlewareCoverage(string $basePath): array
    {
        $routesPath = $basePath.'/routes';

        if (! File::isDirectory($routesPath)) {
            return [];
        }

        $routeFiles = File::glob($routesPath.'/*.php');

        foreach ($routeFiles as $routeFile) {
            $this->analyzeRouteMiddleware($routeFile, $basePath);
        }

        return array_values(array_filter($this->ledger->findings(), fn ($f) => $f['category'] === 'middleware'));
    }

    /**
     * Audit controllers for input validation.
     *
     * Checks that store/update/destroy methods have proper validation.
     *
     * @param  string  $basePath  Base path containing app/Http/Controllers
     * @return array<int, array<string, mixed>> Findings for validation issues
     */
    public function auditInputValidation(string $basePath): array
    {
        $controllerPath = $basePath.'/app/Http/Controllers';

        if (! File::isDirectory($controllerPath)) {
            return [];
        }

        $controllers = $this->getPhpFiles($controllerPath);

        foreach ($controllers as $controller) {
            $this->analyzeControllerValidation($controller, $basePath);
        }

        return array_values(array_filter($this->ledger->findings(), fn ($f) => $f['category'] === 'input_validation'));
    }

    /**
     * Detect potential SQL injection vectors in PHP files.
     *
     * @param  string  $basePath  Base path to scan
     * @return array<int, array<string, mixed>> Findings for SQL injection risks
     */
    public function detectSqlInjectionVectors(string $basePath): array
    {
        $phpFiles = $this->getPhpFiles($basePath);

        foreach ($phpFiles as $file) {
            $this->scanFileForSqlInjection($file, $basePath);
        }

        return array_values(array_filter($this->ledger->findings(), fn ($f) => $f['category'] === 'sql_injection'));
    }

    /**
     * Get all PHP files in a directory recursively.
     *
     * @param  string  $path  Directory path to scan
     * @return Collection<int, string> Collection of file paths
     */
    private function getPhpFiles(string $path): Collection
    {
        $files = collect();

        if (! File::isDirectory($path)) {
            return $files;
        }

        $iterator = new RecursiveIteratorIterator(
            new RecursiveDirectoryIterator($path, RecursiveDirectoryIterator::SKIP_DOTS),
            RecursiveIteratorIterator::SELF_FIRST
        );

        foreach ($iterator as $file) {
            if ($file instanceof SplFileInfo && $file->isFile() && $file->getExtension() === 'php') {
                $relativePath = str_replace($path.'/', '', $file->getRealPath());

                if (! $this->shouldExcludePath($relativePath)) {
                    $files->push($file->getRealPath());
                }
            }
        }

        return $files;
    }

    /**
     * Check if a path should be excluded from scanning.
     *
     * @param  string  $path  Relative path to check
     * @return bool True if path should be excluded
     */
    private function shouldExcludePath(string $path): bool
    {
        foreach ($this->excludePaths as $excludePath) {
            if (Str::startsWith($path, $excludePath)) {
                return true;
            }
        }

        return false;
    }

    /**
     * Scan a single file for hardcoded secrets.
     *
     * @param  string  $filePath  Absolute path to the file
     * @param  string  $basePath  Base path for generating relative paths
     */
    private function scanFileForSecrets(string $filePath, string $basePath): void
    {
        $content = File::get($filePath);
        $relativePath = str_replace($basePath.'/', '', $filePath);

        foreach ($this->secretPatterns as $type => $pattern) {
            if (preg_match_all($pattern, $content, $matches, PREG_OFFSET_CAPTURE)) {
                foreach ($matches[0] as $match) {
                    $lineNumber = $this->getLineNumber($content, $match[1]);

                    $this->ledger->addFinding($this->getSecretSeverity($type), 'hardcoded_secret', "Potential hardcoded secret detected: {$type}", [
                        'type' => $type,
                        'file' => $relativePath,
                        'line' => $lineNumber,
                        'recommendation' => 'Move this secret to environment variables',
                    ]);
                }
            }
        }
    }

    /**
     * Scan a single file for SQL injection patterns.
     *
     * @param  string  $filePath  Absolute path to the file
     * @param  string  $basePath  Base path for generating relative paths
     */
    private function scanFileForSqlInjection(string $filePath, string $basePath): void
    {
        $content = File::get($filePath);
        $relativePath = str_replace($basePath.'/', '', $filePath);

        foreach ($this->sqlInjectionPatterns as $type => $pattern) {
            if (preg_match_all($pattern, $content, $matches, PREG_OFFSET_CAPTURE)) {
                foreach ($matches[0] as $match) {
                    $lineNumber = $this->getLineNumber($content, $match[1]);

                    $this->ledger->addFinding('critical', 'sql_injection', "Potential SQL injection vector: {$type}", [
                        'type' => $type,
                        'file' => $relativePath,
                        'line' => $lineNumber,
                        'recommendation' => 'Use parameterized queries or Eloquent instead of raw SQL with user input',
                    ]);
                }
            }
        }
    }

    /**
     * Analyze a route file for middleware coverage.
     *
     * @param  string  $filePath  Absolute path to the route file
     * @param  string  $basePath  Base path for generating relative paths
     */
    private function analyzeRouteMiddleware(string $filePath, string $basePath): void
    {
        $content = File::get($filePath);
        $relativePath = str_replace($basePath.'/', '', $filePath);

        if (preg_match_all('/Route::(get|post|put|patch|delete|any)\s*\([^)]+\)/', $content, $matches, PREG_OFFSET_CAPTURE)) {
            foreach ($matches[0] as $match) {
                $routeDefinition = $match[0];
                $offset = $match[1];

                if (! Str::contains($routeDefinition, 'middleware(')) {
                    $lineNumber = $this->getLineNumber($content, $offset);

                    $this->ledger->addFinding('medium', 'middleware', 'Route without explicit middleware', [
                        'file' => $relativePath,
                        'line' => $lineNumber,
                        'recommendation' => 'Consider adding appropriate middleware (auth, throttle, etc.)',
                    ]);
                }
            }
        }
    }

    /**
     * Analyze a controller for input validation in mutable methods.
     *
     * @param  string  $filePath  Absolute path to the controller file
     * @param  string  $basePath  Base path for generating relative paths
     */
    private function analyzeControllerValidation(string $filePath, string $basePath): void
    {
        $content = File::get($filePath);
        $relativePath = str_replace($basePath.'/', '', $filePath);

        if (! preg_match('/class\s+\w+Controller/', $content)) {
            return;
        }

        $hasFormRequest = Str::contains($content, 'FormRequest');
        $hasValidate = Str::contains($content, '$request->validate(');
        $hasValidated = Str::contains($content, '$request->validated()');

        if (preg_match_all('/public\s+function\s+(store|update|destroy)\s*\(/', $content, $matches, PREG_OFFSET_CAPTURE)) {
            foreach ($matches[0] as $match) {
                $methodName = $matches[1][array_search($match, $matches[0])][0] ?? 'unknown';
                $lineNumber = $this->getLineNumber($content, $match[1]);

                $methodStart = strpos($content, '{', $match[1]);
                $methodEnd = $this->findMethodEnd($content, $methodStart);
                $methodBody = substr($content, $methodStart, $methodEnd - $methodStart);

                $hasValidationInMethod = Str::contains($methodBody, 'validate(') ||
                    Str::contains($methodBody, 'validated()') ||
                    Str::contains($methodBody, 'validator(');

                if (! $hasFormRequest && ! $hasValidationInMethod) {
                    $this->ledger->addFinding('high', 'input_validation', "Controller method `{$methodName}` lacks input validation", [
                        'file' => $relativePath,
                        'line' => $lineNumber,
                        'recommendation' => 'Add Form Request validation or use $request->validate()',
                    ]);
                }
            }
        }
    }

    /**
     * Check for sensitive environment variable defaults.
     *
     * @param  string  $basePath  Base path containing .env file
     */
    private function checkSensitiveEnvDefaults(string $basePath): void
    {
        $envFile = $basePath.'/.env';

        if (! File::exists($envFile)) {
            return;
        }

        $content = File::get($envFile);

        if (preg_match('/APP_DEBUG=true/i', $content)) {
            $this->ledger->addFinding('high', 'environment', 'Debug mode is enabled in production environment', [
                'file' => '.env',
                'recommendation' => 'Set APP_DEBUG=false in production',
            ]);
        }

        if (! preg_match('/APP_KEY=base64:/m', $content)) {
            $this->ledger->addFinding('critical', 'environment', 'Application key is not properly set', [
                'file' => '.env',
                'recommendation' => 'Run php artisan key:generate',
            ]);
        }
    }

    /**
     * Get line number from character offset in content.
     *
     * @param  string  $content  File content
     * @param  int  $offset  Character offset
     * @return int Line number (1-indexed)
     */
    private function getLineNumber(string $content, int $offset): int
    {
        return substr_count(substr($content, 0, $offset), "\n") + 1;
    }

    /**
     * Find the end position of a method by matching braces.
     *
     * @param  string  $content  File content
     * @param  int  $start  Starting position (at opening brace)
     * @return int Ending position
     */
    private function findMethodEnd(string $content, int $start): int
    {
        $braceCount = 0;
        $length = strlen($content);

        for ($i = $start; $i < $length; $i++) {
            if ($content[$i] === '{') {
                $braceCount++;
            } elseif ($content[$i] === '}') {
                $braceCount--;

                if ($braceCount === 0) {
                    return $i;
                }
            }
        }

        return $length;
    }

    /**
     * Get severity level for a secret type.
     *
     * @param  string  $type  Secret type identifier
     * @return string Severity level (critical, high, medium, low)
     */
    private function getSecretSeverity(string $type): string
    {
        return match ($type) {
            'aws_access_key', 'aws_secret_key', 'private_key', 'github_token', 'stripe_key' => 'critical',
            'jwt_secret', 'database_password', 'password_hardcoded' => 'high',
            'generic_api_key', 'slack_webhook', 'mailgun_key', 'sendgrid_key' => 'medium',
            default => 'low',
        };
    }
}
