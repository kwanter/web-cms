<?php

declare(strict_types=1);

namespace App\Services\Scan;

use App\Exceptions\ScanException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Throwable;

final class DatabaseHealthService
{
    private string $connectionName;

    public function __construct(?string $connectionName = null)
    {
        $this->connectionName = $connectionName ?? config('database.default');
    }

    public function healthCheck(): array
    {
        return [
            'connection' => $this->checkConnection(),
            'pool_status' => $this->getConnectionPoolStatus(),
            'performance' => $this->analyzePerformance(),
            'indexes' => $this->verifyIndexUsage(),
            'table_sizes' => $this->getTableSizes(),
            'timestamp' => now()->toIso8601String(),
        ];
    }

    public function checkConnection(): array
    {
        try {
            $start = microtime(true);
            DB::connection($this->connectionName)->select('SELECT 1 AS alive');
            $latency = round((microtime(true) - $start) * 1000, 2);

            return [
                'status' => 'healthy',
                'latency_ms' => $latency,
                'connection_name' => $this->connectionName,
                'driver' => config("database.connections.{$this->connectionName}.driver"),
            ];
        } catch (Throwable $e) {
            Log::error('Database health check failed', [
                'connection' => $this->connectionName,
                'error' => $e->getMessage(),
            ]);

            throw ScanException::databaseConnectionFailed($e->getMessage(), $e);
        }
    }

    public function getConnectionPoolStatus(): array
    {
        $driver = config("database.connections.{$this->connectionName}.driver");

        if ($driver !== 'mysql') {
            return [
                'status' => 'unsupported',
                'driver' => $driver,
                'message' => 'Connection pool status is only available for MySQL',
            ];
        }

        try {
            $status = DB::connection($this->connectionName)
                ->select('SHOW STATUS WHERE Variable_name IN (
                    "Threads_connected",
                    "Threads_running",
                    "Threads_cached",
                    "Max_used_connections",
                    "Aborted_connects",
                    "Connection_errors_max_connections"
                )');

            $metrics = collect($status)
                ->mapWithKeys(fn ($row) => [$row->Variable_name => (int) $row->Value])
                ->all();

            $maxConnections = $this->getMaxConnections();

            return [
                'status' => 'healthy',
                'threads_connected' => $metrics['Threads_connected'] ?? 0,
                'threads_running' => $metrics['Threads_running'] ?? 0,
                'threads_cached' => $metrics['Threads_cached'] ?? 0,
                'max_used_connections' => $metrics['Max_used_connections'] ?? 0,
                'aborted_connects' => $metrics['Aborted_connects'] ?? 0,
                'connection_errors' => $metrics['Connection_errors_max_connections'] ?? 0,
                'max_connections' => $maxConnections,
                'utilization_percent' => $maxConnections > 0
                    ? round((($metrics['Threads_connected'] ?? 0) / $maxConnections) * 100, 2)
                    : 0,
            ];
        } catch (Throwable $e) {
            Log::warning('Failed to get connection pool status', ['error' => $e->getMessage()]);

            return [
                'status' => 'error',
                'message' => $e->getMessage(),
            ];
        }
    }

    public function analyzePerformance(): array
    {
        $driver = config("database.connections.{$this->connectionName}.driver");

        if ($driver !== 'mysql') {
            return [
                'status' => 'unsupported',
                'driver' => $driver,
                'message' => 'Performance analysis is only available for MySQL',
            ];
        }

        try {
            $slowQueries = $this->getSlowQueryStats();
            $innodbStats = $this->getInnodbStats();
            $queryCache = $this->getQueryCacheStats();

            return [
                'status' => 'healthy',
                'slow_queries' => $slowQueries,
                'innodb' => $innodbStats,
                'query_cache' => $queryCache,
            ];
        } catch (Throwable $e) {
            Log::warning('Failed to analyze database performance', ['error' => $e->getMessage()]);

            return [
                'status' => 'error',
                'message' => $e->getMessage(),
            ];
        }
    }

    public function verifyIndexUsage(): array
    {
        $driver = config("database.connections.{$this->connectionName}.driver");

        if ($driver !== 'mysql') {
            return [
                'status' => 'unsupported',
                'driver' => $driver,
                'message' => 'Index verification is only available for MySQL',
            ];
        }

        try {
            $unusedIndexes = $this->findUnusedIndexes();
            $missingIndexes = $this->findMissingIndexes();
            $duplicateIndexes = $this->findDuplicateIndexes();

            return [
                'status' => 'healthy',
                'unused_indexes' => $unusedIndexes,
                'missing_indexes' => $missingIndexes,
                'duplicate_indexes' => $duplicateIndexes,
                'recommendations' => $this->generateIndexRecommendations($unusedIndexes, $missingIndexes),
            ];
        } catch (Throwable $e) {
            Log::warning('Failed to verify index usage', ['error' => $e->getMessage()]);

            return [
                'status' => 'error',
                'message' => $e->getMessage(),
            ];
        }
    }

    public function getTableSizes(): array
    {
        $driver = config("database.connections.{$this->connectionName}.driver");

        if ($driver !== 'mysql') {
            return [
                'status' => 'unsupported',
                'driver' => $driver,
                'message' => 'Table size monitoring is only available for MySQL',
            ];
        }

        try {
            $database = config("database.connections.{$this->connectionName}.database");

            $tables = DB::connection($this->connectionName)
                ->select("
                    SELECT
                        TABLE_NAME as table_name,
                        TABLE_ROWS as row_count,
                        ROUND(DATA_LENGTH / 1024 / 1024, 2) as data_size_mb,
                        ROUND(INDEX_LENGTH / 1024 / 1024, 2) as index_size_mb,
                        ROUND((DATA_LENGTH + INDEX_LENGTH) / 1024 / 1024, 2) as total_size_mb,
                        ROUND(DATA_FREE / 1024 / 1024, 2) as free_space_mb
                    FROM information_schema.TABLES
                    WHERE TABLE_SCHEMA = ?
                    AND TABLE_TYPE = 'BASE TABLE'
                    ORDER BY (DATA_LENGTH + INDEX_LENGTH) DESC
                ", [$database]);

            $totalSize = collect($tables)->sum('total_size_mb');

            return [
                'status' => 'healthy',
                'total_size_mb' => round($totalSize, 2),
                'table_count' => count($tables),
                'tables' => collect($tables)
                    ->map(fn ($table) => [
                        'name' => $table->table_name,
                        'row_count' => (int) $table->row_count,
                        'data_size_mb' => (float) $table->data_size_mb,
                        'index_size_mb' => (float) $table->index_size_mb,
                        'total_size_mb' => (float) $table->total_size_mb,
                        'free_space_mb' => (float) $table->free_space_mb,
                    ])
                    ->all(),
            ];
        } catch (Throwable $e) {
            Log::warning('Failed to get table sizes', ['error' => $e->getMessage()]);

            return [
                'status' => 'error',
                'message' => $e->getMessage(),
            ];
        }
    }

    private function getMaxConnections(): int
    {
        try {
            $result = DB::connection($this->connectionName)
                ->select('SELECT @@max_connections AS max_connections');

            return (int) ($result[0]->max_connections ?? 151);
        } catch (Throwable) {
            return 151;
        }
    }

    private function getSlowQueryStats(): array
    {
        try {
            $result = DB::connection($this->connectionName)
                ->select("
                    SHOW GLOBAL STATUS WHERE Variable_name IN (
                        'Slow_queries',
                        'Queries',
                        'Select_full_join',
                        'Select_scan',
                        'Sort_scan'
                    )
                ");

            $metrics = collect($result)
                ->mapWithKeys(fn ($row) => [$row->Variable_name => (int) $row->Value])
                ->all();

            $totalQueries = $metrics['Queries'] ?? 1;
            $slowQueries = $metrics['Slow_queries'] ?? 0;

            return [
                'slow_queries' => $slowQueries,
                'total_queries' => $totalQueries,
                'slow_query_percent' => $totalQueries > 0
                    ? round(($slowQueries / $totalQueries) * 100, 4)
                    : 0,
                'full_join_scans' => $metrics['Select_full_join'] ?? 0,
                'table_scans' => $metrics['Select_scan'] ?? 0,
                'sort_scans' => $metrics['Sort_scan'] ?? 0,
            ];
        } catch (Throwable $e) {
            return ['error' => $e->getMessage()];
        }
    }

    private function getInnodbStats(): array
    {
        try {
            $result = DB::connection($this->connectionName)
                ->select("
                    SHOW GLOBAL STATUS WHERE Variable_name IN (
                        'Innodb_buffer_pool_read_requests',
                        'Innodb_buffer_pool_reads',
                        'Innodb_buffer_pool_wait_free',
                        'Innodb_row_lock_waits',
                        'Innodb_row_lock_time_avg'
                    )
                ");

            $metrics = collect($result)
                ->mapWithKeys(fn ($row) => [$row->Variable_name => (int) $row->Value])
                ->all();

            $readRequests = $metrics['Innodb_buffer_pool_read_requests'] ?? 1;
            $reads = $metrics['Innodb_buffer_pool_reads'] ?? 0;
            $hitRate = $readRequests > 0
                ? round((1 - ($reads / $readRequests)) * 100, 2)
                : 0;

            return [
                'buffer_pool_hit_rate' => $hitRate,
                'buffer_pool_reads' => $reads,
                'buffer_pool_read_requests' => $readRequests,
                'buffer_pool_waits' => $metrics['Innodb_buffer_pool_wait_free'] ?? 0,
                'row_lock_waits' => $metrics['Innodb_row_lock_waits'] ?? 0,
                'avg_row_lock_time_ms' => round(($metrics['Innodb_row_lock_time_avg'] ?? 0) / 1000, 2),
            ];
        } catch (Throwable $e) {
            return ['error' => $e->getMessage()];
        }
    }

    private function getQueryCacheStats(): array
    {
        try {
            $result = DB::connection($this->connectionName)
                ->select("SHOW VARIABLES LIKE 'query_cache%'");

            $settings = collect($result)
                ->mapWithKeys(fn ($row) => [$row->Variable_name => $row->Value])
                ->all();

            $enabled = ($settings['query_cache_type'] ?? 'OFF') !== 'OFF';

            return [
                'enabled' => $enabled,
                'type' => $settings['query_cache_type'] ?? 'OFF',
                'size' => $settings['query_cache_size'] ?? 0,
            ];
        } catch (Throwable $e) {
            return ['error' => $e->getMessage()];
        }
    }

    private function findUnusedIndexes(): array
    {
        try {
            $database = config("database.connections.{$this->connectionName}.database");

            $indexes = DB::connection($this->connectionName)
                ->select("
                    SELECT
                        OBJECT_SCHEMA as schema_name,
                        OBJECT_NAME as table_name,
                        INDEX_NAME as index_name
                    FROM performance_schema.table_io_waits_summary_by_index_usage
                    WHERE INDEX_NAME IS NOT NULL
                    AND INDEX_NAME != 'PRIMARY'
                    AND COUNT_STAR = 0
                    AND OBJECT_SCHEMA = ?
                    ORDER BY OBJECT_SCHEMA, OBJECT_NAME
                ", [$database]);

            return collect($indexes)
                ->map(fn ($idx) => [
                    'table' => $idx->table_name,
                    'index' => $idx->index_name,
                ])
                ->all();
        } catch (Throwable) {
            return [];
        }
    }

    private function findMissingIndexes(): array
    {
        try {
            $database = config("database.connections.{$this->connectionName}.database");

            $suggestions = DB::connection($this->connectionName)
                ->select("
                    SELECT
                        TABLE_SCHEMA as schema_name,
                        TABLE_NAME as table_name,
                        COLUMN_NAME as column_name,
                        CARDINALITY
                    FROM information_schema.STATISTICS
                    WHERE TABLE_SCHEMA = ?
                    AND CARDINALITY > 1000
                    AND COLUMN_NAME LIKE '%_id'
                    AND INDEX_NAME = 'PRIMARY'
                    ORDER BY CARDINALITY DESC
                    LIMIT 20
                ", [$database]);

            return collect($suggestions)
                ->map(fn ($s) => [
                    'table' => $s->table_name,
                    'column' => $s->column_name,
                    'cardinality' => (int) $s->CARDINALITY,
                ])
                ->all();
        } catch (Throwable) {
            return [];
        }
    }

    private function findDuplicateIndexes(): array
    {
        try {
            $database = config("database.connections.{$this->connectionName}.database");

            $indexes = DB::connection($this->connectionName)
                ->select("
                    SELECT
                        TABLE_NAME as table_name,
                        GROUP_CONCAT(INDEX_NAME ORDER BY INDEX_NAME) as indexes,
                        GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) as columns
                    FROM information_schema.STATISTICS
                    WHERE TABLE_SCHEMA = ?
                    AND INDEX_NAME != 'PRIMARY'
                    GROUP BY TABLE_NAME, COLUMN_NAME
                    HAVING COUNT(*) > 1
                ", [$database]);

            return collect($indexes)
                ->map(fn ($idx) => [
                    'table' => $idx->table_name,
                    'indexes' => explode(',', $idx->indexes),
                    'columns' => explode(',', $idx->columns),
                ])
                ->all();
        } catch (Throwable) {
            return [];
        }
    }

    private function generateIndexRecommendations(array $unused, array $missing): array
    {
        $recommendations = [];

        foreach ($unused as $index) {
            $recommendations[] = [
                'type' => 'remove',
                'severity' => 'low',
                'message' => "Consider removing unused index `{$index['index']}` on table `{$index['table']}`",
            ];
        }

        foreach ($missing as $item) {
            $recommendations[] = [
                'type' => 'add',
                'severity' => 'medium',
                'message' => "Consider adding index on `{$item['table']}`.`{$item['column']}` (cardinality: {$item['cardinality']})",
            ];
        }

        return $recommendations;
    }
}
