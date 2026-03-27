<?php

declare(strict_types=1);

namespace App\Services\Scan;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Throwable;

final class ConfigurationValidator
{
    private string $basePath;

    private array $requiredEnvVars = [
        'APP_NAME',
        'APP_ENV',
        'APP_KEY',
        'APP_URL',
        'DB_CONNECTION',
        'DB_HOST',
        'DB_DATABASE',
        'DB_USERNAME',
        'DB_PASSWORD',
    ];

    private array $productionRequiredEnvVars = [
        'APP_DEBUG' => 'false',
    ];

    private array $securityCriticalVars = [
        'APP_KEY',
        'JWT_SECRET',
        'SANCTUM_STATEFUL_DOMAINS',
    ];

    private array $recommendedEnvVars = [
        'CACHE_DRIVER',
        'QUEUE_CONNECTION',
        'SESSION_DRIVER',
        'LOG_CHANNEL',
        'MAIL_MAILER',
        'MAIL_HOST',
        'MAIL_PORT',
        'MAIL_USERNAME',
        'MAIL_PASSWORD',
        'MAIL_ENCRYPTION',
    ];

    private array $findings = [];

    public function __construct(?string $basePath = null)
    {
        $this->basePath = $basePath ?? base_path();
    }

    public function validate(): array
    {
        $this->findings = [];

        $this->validateEnvironmentConfiguration();
        $this->validateRequiredEnvVars();
        $this->validateSecurityConfiguration();
        $this->validateDatabaseConnection();
        $this->validateCacheConfiguration();
        $this->validateQueueConfiguration();
        $this->validateSessionConfiguration();
        $this->validateLoggingConfiguration();

        return [
            'status' => $this->determineStatus(),
            'environment' => app()->environment(),
            'findings_count' => count($this->findings),
            'critical_count' => $this->countBySeverity('critical'),
            'warning_count' => $this->countBySeverity('warning'),
            'info_count' => $this->countBySeverity('info'),
            'findings' => $this->findings,
            'validated_at' => now()->toIso8601String(),
        ];
    }

    public function validateEnvironmentConfiguration(): array
    {
        $envFile = $this->basePath.'/.env';

        if (! File::exists($envFile)) {
            $this->addFinding('critical', 'environment', '.env file does not exist', 'Copy .env.example to .env and configure values');

            return ['status' => 'missing'];
        }

        $envContent = File::get($envFile);
        $envVars = $this->parseEnvContent($envContent);

        if (empty($envVars)) {
            $this->addFinding('critical', 'environment', '.env file is empty', 'Configure required environment variables');

            return ['status' => 'empty'];
        }

        $this->validateEnvSyntax($envContent);
        $this->checkForDuplicateVars($envContent);

        return [
            'status' => 'valid',
            'variables_count' => count($envVars),
        ];
    }

    public function validateRequiredEnvVars(): array
    {
        $missing = [];
        $present = [];

        foreach ($this->requiredEnvVars as $var) {
            $value = env($var);

            if ($value === null || $value === '') {
                $missing[] = $var;
                $this->addFinding('critical', 'required_env', "Required environment variable `{$var}` is not set", "Set `{$var}` in your .env file");
            } else {
                $present[] = $var;
            }
        }

        foreach ($this->recommendedEnvVars as $var) {
            $value = env($var);

            if ($value === null || $value === '') {
                $this->addFinding('info', 'recommended_env', "Recommended environment variable `{$var}` is not set", "Consider setting `{$var}` for better configuration");
            }
        }

        return [
            'missing' => $missing,
            'present' => $present,
            'missing_count' => count($missing),
        ];
    }

    public function validateSecurityConfiguration(): array
    {
        $this->validateAppKey();
        $this->validateDebugMode();
        $this->validateAppUrl();
        $this->validateCORSConfiguration();
        $this->validateTrustedProxies();
        $this->validateEncryptionSettings();

        return [
            'status' => $this->countBySeverity('critical') === 0 ? 'secure' : 'insecure',
        ];
    }

    public function validateDatabaseConnection(): array
    {
        $connection = config('database.default');
        $driver = config("database.connections.{$connection}.driver");

        $result = [
            'connection' => $connection,
            'driver' => $driver,
            'status' => 'unknown',
        ];

        try {
            DB::connection($connection)->select('SELECT 1');
            $result['status'] = 'connected';

            $this->validateDatabaseCredentials($connection);
            $this->validateDatabaseCharset($connection);
        } catch (Throwable $e) {
            $result['status'] = 'failed';
            $result['error'] = $e->getMessage();

            $this->addFinding('critical', 'database', "Database connection failed: {$e->getMessage()}", 'Check database credentials and ensure the database server is running');
        }

        return $result;
    }

    public function validateCacheConfiguration(): array
    {
        $driver = config('cache.default');
        $stores = config('cache.stores');

        $result = [
            'driver' => $driver,
            'status' => 'valid',
        ];

        if ($driver === 'array') {
            $this->addFinding('warning', 'cache', 'Cache driver is set to "array" which does not persist data', 'Use redis, memcached, or database for production');
        }

        if ($driver === 'file') {
            $this->addFinding('info', 'cache', 'Cache driver is set to "file"', 'Consider using redis or memcached for better performance in production');
        }

        if ($driver === 'redis') {
            $this->validateRedisConnection('cache');
        }

        return $result;
    }

    public function validateQueueConfiguration(): array
    {
        $connection = config('queue.default');
        $driver = config("queue.connections.{$connection}.driver");

        $result = [
            'connection' => $connection,
            'driver' => $driver,
            'status' => 'valid',
        ];

        if ($driver === 'sync') {
            $this->addFinding('warning', 'queue', 'Queue driver is set to "sync" which processes jobs synchronously', 'Use redis, database, or sqs for production');
        }

        return $result;
    }

    public function validateSessionConfiguration(): array
    {
        $driver = config('session.driver');
        $lifetime = config('session.lifetime');
        $secure = config('session.secure');
        $sameSite = config('session.same_site');

        $result = [
            'driver' => $driver,
            'lifetime_minutes' => $lifetime,
            'secure' => $secure,
            'same_site' => $sameSite,
            'status' => 'valid',
        ];

        if ($driver === 'file') {
            $this->addFinding('info', 'session', 'Session driver is set to "file"', 'Consider using redis or database for production');
        }

        if (app()->environment('production')) {
            if (! $secure) {
                $this->addFinding('warning', 'session', 'Session cookies are not set to secure in production', 'Set SESSION_SECURE_COOKIE=true');
            }

            if ($sameSite === null || $sameSite === 'none') {
                $this->addFinding('warning', 'session', 'Session same-site setting may be insecure', 'Set SESSION_SAME_SITE=lax or strict');
            }
        }

        return $result;
    }

    public function validateLoggingConfiguration(): array
    {
        $channel = config('logging.default');
        $level = config('logging.level');

        $result = [
            'channel' => $channel,
            'level' => $level,
            'status' => 'valid',
        ];

        if ($channel === 'stack') {
            $channels = config('logging.channels.stack.channels', []);
            $result['stack_channels'] = $channels;
        }

        if (app()->environment('production') && $channel === 'single') {
            $this->addFinding('info', 'logging', 'Using single log file in production', 'Consider using daily rotation or external logging service');
        }

        return $result;
    }

    private function validateAppKey(): void
    {
        $key = config('app.key');

        if (empty($key)) {
            $this->addFinding('critical', 'app_key', 'Application key is not set', 'Run php artisan key:generate');

            return;
        }

        if (! str_starts_with($key, 'base64:')) {
            $this->addFinding('warning', 'app_key', 'Application key format may be invalid', 'Key should start with "base64:"');
        }

        $keyLength = strlen(str_replace('base64:', '', $key));
        if ($keyLength < 32) {
            $this->addFinding('warning', 'app_key', 'Application key appears to be too short', 'Regenerate with php artisan key:generate');
        }
    }

    private function validateDebugMode(): void
    {
        $debug = config('app.debug');
        $env = app()->environment();

        if ($env === 'production' && $debug === true) {
            $this->addFinding('critical', 'debug_mode', 'Debug mode is enabled in production environment', 'Set APP_DEBUG=false in production');
        }

        if ($debug === true) {
            $this->addFinding('info', 'debug_mode', 'Debug mode is enabled', 'Ensure APP_DEBUG=false in production');
        }
    }

    private function validateAppUrl(): void
    {
        $url = config('app.url');

        if (empty($url)) {
            $this->addFinding('critical', 'app_url', 'Application URL is not set', 'Set APP_URL in .env file');

            return;
        }

        if (! filter_var($url, FILTER_VALIDATE_URL)) {
            $this->addFinding('warning', 'app_url', 'Application URL is not a valid URL', 'Set a valid URL for APP_URL');

            return;
        }

        if (app()->environment('production')) {
            $parsed = parse_url($url);

            if (($parsed['scheme'] ?? '') !== 'https') {
                $this->addFinding('warning', 'app_url', 'Application URL is not using HTTPS in production', 'Use HTTPS for production URLs');
            }

            if (str_contains($url, 'localhost') || str_contains($url, '127.0.0.1')) {
                $this->addFinding('warning', 'app_url', 'Application URL contains localhost in production', 'Set the actual production URL');
            }
        }
    }

    private function validateCORSConfiguration(): void
    {
        $paths = config('cors.paths', []);
        $allowedOrigins = config('cors.allowed_origins', []);
        $supportsCredentials = config('cors.supports_credentials', false);

        if (in_array('*', $allowedOrigins) && $supportsCredentials) {
            $this->addFinding('warning', 'cors', 'CORS allows all origins with credentials enabled', 'This is a security risk. Specify allowed origins explicitly');
        }

        if (app()->environment('production')) {
            if (in_array('*', $allowedOrigins)) {
                $this->addFinding('info', 'cors', 'CORS allows all origins in production', 'Consider specifying allowed origins explicitly');
            }
        }
    }

    private function validateTrustedProxies(): void
    {
        $proxies = config('trustedproxy.proxies');

        if ($proxies === '*' || $proxies === '**') {
            $this->addFinding('info', 'trusted_proxies', 'All proxies are trusted', 'Consider specifying trusted proxy IPs explicitly');
        }
    }

    private function validateEncryptionSettings(): void
    {
        $cipher = config('app.cipher');

        if ($cipher !== 'AES-256-CBC') {
            $this->addFinding('info', 'encryption', "Encryption cipher is set to {$cipher}", 'AES-256-CBC is recommended for Laravel');
        }
    }

    private function validateDatabaseCredentials(string $connection): void
    {
        $config = config("database.connections.{$connection}");

        if (empty($config['username']) && $config['driver'] !== 'sqlite') {
            $this->addFinding('warning', 'database', 'Database username is empty', 'Set DB_USERNAME in .env');
        }

        if (empty($config['password']) && $config['driver'] !== 'sqlite') {
            $this->addFinding('info', 'database', 'Database password is empty', 'Consider setting a password for database access');
        }
    }

    private function validateDatabaseCharset(string $connection): void
    {
        $charset = config("database.connections.{$connection}.charset");
        $collation = config("database.connections.{$connection}.collation");

        if ($charset && ! in_array($charset, ['utf8mb4', 'utf8'])) {
            $this->addFinding('info', 'database', "Database charset is {$charset}", 'utf8mb4 is recommended for full Unicode support');
        }
    }

    private function validateRedisConnection(string $context): void
    {
        $host = config('database.redis.default.host');
        $password = config('database.redis.default.password');

        if (empty($host)) {
            $this->addFinding('warning', 'redis', "Redis host is not configured for {$context}", 'Set REDIS_HOST in .env');
        }

        if (empty($password) && app()->environment('production')) {
            $this->addFinding('info', 'redis', 'Redis password is not set in production', 'Consider setting REDIS_PASSWORD');
        }
    }

    private function parseEnvContent(string $content): array
    {
        $vars = [];
        $lines = explode("\n", $content);

        foreach ($lines as $line) {
            $line = trim($line);

            if (empty($line) || str_starts_with($line, '#')) {
                continue;
            }

            $parts = explode('=', $line, 2);

            if (count($parts) === 2) {
                $vars[trim($parts[0])] = trim($parts[1]);
            }
        }

        return $vars;
    }

    private function validateEnvSyntax(string $content): void
    {
        $lines = explode("\n", $content);
        $lineNumber = 0;

        foreach ($lines as $line) {
            $lineNumber++;

            if (empty(trim($line)) || str_starts_with(trim($line), '#')) {
                continue;
            }

            if (! str_contains($line, '=') && ! empty(trim($line))) {
                $this->addFinding('warning', 'env_syntax', "Invalid syntax at line {$lineNumber}: missing equals sign", 'Each line should be in KEY=VALUE format');
            }

            if (preg_match('/^["\']/', trim($line))) {
                $this->addFinding('warning', 'env_syntax', "Invalid syntax at line {$lineNumber}: line starts with quote", 'Variable names cannot start with quotes');
            }
        }
    }

    private function checkForDuplicateVars(string $content): void
    {
        $vars = [];
        $lines = explode("\n", $content);
        $lineNumber = 0;

        foreach ($lines as $line) {
            $lineNumber++;
            $line = trim($line);

            if (empty($line) || str_starts_with($line, '#')) {
                continue;
            }

            $parts = explode('=', $line, 2);
            $varName = trim($parts[0]);

            if (isset($vars[$varName])) {
                $this->addFinding('warning', 'env_duplicate', "Duplicate variable `{$varName}` found at line {$lineNumber}", 'Remove duplicate variable definition');
            } else {
                $vars[$varName] = $lineNumber;
            }
        }
    }

    private function addFinding(string $severity, string $category, string $message, string $recommendation): void
    {
        $this->findings[] = [
            'severity' => $severity,
            'category' => $category,
            'message' => $message,
            'recommendation' => $recommendation,
            'timestamp' => now()->toIso8601String(),
        ];
    }

    private function countBySeverity(string $severity): int
    {
        return count(array_filter($this->findings, fn ($f) => $f['severity'] === $severity));
    }

    private function determineStatus(): string
    {
        if ($this->countBySeverity('critical') > 0) {
            return 'critical';
        }

        if ($this->countBySeverity('warning') > 0) {
            return 'warning';
        }

        return 'valid';
    }
}
