<?php

declare(strict_types=1);

namespace App\Services\Scan;

use App\Support\Scan\EnvFileParser;
use App\Support\Scan\FindingsLedger;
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

    private FindingsLedger $ledger;

    public function __construct(?string $basePath = null)
    {
        $this->basePath = $basePath ?? base_path();
        $this->ledger = new FindingsLedger([
            'critical' => 'critical',
            'warning' => 'warning',
        ], 'valid');
    }

    public function validate(): array
    {
        $this->ledger->reset();

        $this->validateEnvironmentConfiguration();
        $this->validateRequiredEnvVars();
        $this->validateSecurityConfiguration();
        $this->validateDatabaseConnection();
        $this->validateCacheConfiguration();
        $this->validateQueueConfiguration();
        $this->validateSessionConfiguration();
        $this->validateLoggingConfiguration();

        $counts = $this->ledger->countBySeverity();

        return [
            'status' => $this->ledger->determineStatus(),
            'environment' => app()->environment(),
            'findings_count' => count($this->ledger->findings()),
            'critical_count' => $counts['critical'] ?? 0,
            'warning_count' => $counts['warning'] ?? 0,
            'info_count' => $counts['info'] ?? 0,
            'findings' => $this->ledger->findings(),
            'validated_at' => now()->toIso8601String(),
        ];
    }

    public function validateEnvironmentConfiguration(): array
    {
        $envFile = $this->basePath.'/.env';

        if (! File::exists($envFile)) {
            $this->ledger->addFinding('critical', 'environment', '.env file does not exist', ['recommendation' => 'Copy .env.example to .env and configure values']);

            return ['status' => 'missing'];
        }

        $envContent = File::get($envFile);
        $envVars = EnvFileParser::parse($envContent);

        if (empty($envVars)) {
            $this->ledger->addFinding('critical', 'environment', '.env file is empty', ['recommendation' => 'Configure required environment variables']);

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
                $this->ledger->addFinding('critical', 'required_env', "Required environment variable `{$var}` is not set", ['recommendation' => "Set `{$var}` in your .env file"]);
            } else {
                $present[] = $var;
            }
        }

        foreach ($this->recommendedEnvVars as $var) {
            $value = env($var);

            if ($value === null || $value === '') {
                $this->ledger->addFinding('info', 'recommended_env', "Recommended environment variable `{$var}` is not set", ['recommendation' => "Consider setting `{$var}` for better configuration"]);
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
            'status' => ($this->ledger->countBySeverity()['critical'] ?? 0) === 0 ? 'secure' : 'insecure',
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

            $this->ledger->addFinding('critical', 'database', "Database connection failed: {$e->getMessage()}", ['recommendation' => 'Check database credentials and ensure the database server is running']);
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
            $this->ledger->addFinding('warning', 'cache', 'Cache driver is set to "array" which does not persist data', ['recommendation' => 'Use redis, memcached, or database for production']);
        }

        if ($driver === 'file') {
            $this->ledger->addFinding('info', 'cache', 'Cache driver is set to "file"', ['recommendation' => 'Consider using redis or memcached for better performance in production']);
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
            $this->ledger->addFinding('warning', 'queue', 'Queue driver is set to "sync" which processes jobs synchronously', ['recommendation' => 'Use redis, database, or sqs for production']);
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
            $this->ledger->addFinding('info', 'session', 'Session driver is set to "file"', ['recommendation' => 'Consider using redis or database for production']);
        }

        if (app()->environment('production')) {
            if (! $secure) {
                $this->ledger->addFinding('warning', 'session', 'Session cookies are not set to secure in production', ['recommendation' => 'Set SESSION_SECURE_COOKIE=true']);
            }

            if ($sameSite === null || $sameSite === 'none') {
                $this->ledger->addFinding('warning', 'session', 'Session same-site setting may be insecure', ['recommendation' => 'Set SESSION_SAME_SITE=lax or strict']);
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
            $this->ledger->addFinding('info', 'logging', 'Using single log file in production', ['recommendation' => 'Consider using daily rotation or external logging service']);
        }

        return $result;
    }

    private function validateAppKey(): void
    {
        $key = config('app.key');

        if (empty($key)) {
            $this->ledger->addFinding('critical', 'app_key', 'Application key is not set', ['recommendation' => 'Run php artisan key:generate']);

            return;
        }

        if (! str_starts_with($key, 'base64:')) {
            $this->ledger->addFinding('warning', 'app_key', 'Application key format may be invalid', ['recommendation' => 'Key should start with "base64:"']);
        }

        $keyLength = strlen(str_replace('base64:', '', $key));
        if ($keyLength < 32) {
            $this->ledger->addFinding('warning', 'app_key', 'Application key appears to be too short', ['recommendation' => 'Regenerate with php artisan key:generate']);
        }
    }

    private function validateDebugMode(): void
    {
        $debug = config('app.debug');
        $env = app()->environment();

        if ($env === 'production' && $debug === true) {
            $this->ledger->addFinding('critical', 'debug_mode', 'Debug mode is enabled in production environment', ['recommendation' => 'Set APP_DEBUG=false in production']);
        }

        if ($debug === true) {
            $this->ledger->addFinding('info', 'debug_mode', 'Debug mode is enabled', ['recommendation' => 'Ensure APP_DEBUG=false in production']);
        }
    }

    private function validateAppUrl(): void
    {
        $url = config('app.url');

        if (empty($url)) {
            $this->ledger->addFinding('critical', 'app_url', 'Application URL is not set', ['recommendation' => 'Set APP_URL in .env file']);

            return;
        }

        if (! filter_var($url, FILTER_VALIDATE_URL)) {
            $this->ledger->addFinding('warning', 'app_url', 'Application URL is not a valid URL', ['recommendation' => 'Set a valid URL for APP_URL']);

            return;
        }

        if (app()->environment('production')) {
            $parsed = parse_url($url);

            if (($parsed['scheme'] ?? '') !== 'https') {
                $this->ledger->addFinding('warning', 'app_url', 'Application URL is not using HTTPS in production', ['recommendation' => 'Use HTTPS for production URLs']);
            }

            if (str_contains($url, 'localhost') || str_contains($url, '127.0.0.1')) {
                $this->ledger->addFinding('warning', 'app_url', 'Application URL contains localhost in production', ['recommendation' => 'Set the actual production URL']);
            }
        }
    }

    private function validateCORSConfiguration(): void
    {
        $paths = config('cors.paths', []);
        $allowedOrigins = config('cors.allowed_origins', []);
        $supportsCredentials = config('cors.supports_credentials', false);

        if (in_array('*', $allowedOrigins) && $supportsCredentials) {
            $this->ledger->addFinding('warning', 'cors', 'CORS allows all origins with credentials enabled', ['recommendation' => 'This is a security risk. Specify allowed origins explicitly']);
        }

        if (app()->environment('production')) {
            if (in_array('*', $allowedOrigins)) {
                $this->ledger->addFinding('info', 'cors', 'CORS allows all origins in production', ['recommendation' => 'Consider specifying allowed origins explicitly']);
            }
        }
    }

    private function validateTrustedProxies(): void
    {
        $proxies = config('trustedproxy.proxies');

        if ($proxies === '*' || $proxies === '**') {
            $this->ledger->addFinding('info', 'trusted_proxies', 'All proxies are trusted', ['recommendation' => 'Consider specifying trusted proxy IPs explicitly']);
        }
    }

    private function validateEncryptionSettings(): void
    {
        $cipher = config('app.cipher');

        if ($cipher !== 'AES-256-CBC') {
            $this->ledger->addFinding('info', 'encryption', "Encryption cipher is set to {$cipher}", ['recommendation' => 'AES-256-CBC is recommended for Laravel']);
        }
    }

    private function validateDatabaseCredentials(string $connection): void
    {
        $config = config("database.connections.{$connection}");

        if (empty($config['username']) && $config['driver'] !== 'sqlite') {
            $this->ledger->addFinding('warning', 'database', 'Database username is empty', ['recommendation' => 'Set DB_USERNAME in .env']);
        }

        if (empty($config['password']) && $config['driver'] !== 'sqlite') {
            $this->ledger->addFinding('info', 'database', 'Database password is empty', ['recommendation' => 'Consider setting a password for database access']);
        }
    }

    private function validateDatabaseCharset(string $connection): void
    {
        $charset = config("database.connections.{$connection}.charset");
        $collation = config("database.connections.{$connection}.collation");

        if ($charset && ! in_array($charset, ['utf8mb4', 'utf8'])) {
            $this->ledger->addFinding('info', 'database', "Database charset is {$charset}", ['recommendation' => 'utf8mb4 is recommended for full Unicode support']);
        }
    }

    private function validateRedisConnection(string $context): void
    {
        $host = config('database.redis.default.host');
        $password = config('database.redis.default.password');

        if (empty($host)) {
            $this->ledger->addFinding('warning', 'redis', "Redis host is not configured for {$context}", ['recommendation' => 'Set REDIS_HOST in .env']);
        }

        if (empty($password) && app()->environment('production')) {
            $this->ledger->addFinding('info', 'redis', 'Redis password is not set in production', ['recommendation' => 'Consider setting REDIS_PASSWORD']);
        }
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
                $this->ledger->addFinding('warning', 'env_syntax', "Invalid syntax at line {$lineNumber}: missing equals sign", ['recommendation' => 'Each line should be in KEY=VALUE format']);
            }

            if (preg_match('/^["\']/', trim($line))) {
                $this->ledger->addFinding('warning', 'env_syntax', "Invalid syntax at line {$lineNumber}: line starts with quote", ['recommendation' => 'Variable names cannot start with quotes']);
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
                $this->ledger->addFinding('warning', 'env_duplicate', "Duplicate variable `{$varName}` found at line {$lineNumber}", ['recommendation' => 'Remove duplicate variable definition']);
            } else {
                $vars[$varName] = $lineNumber;
            }
        }
    }
}
