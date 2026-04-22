# Queue Worker Verification Test

## Test Objective
Verify that queue infrastructure is properly configured and operational for background job processing.

## Environment
- **Framework**: Laravel 12.x
- **Queue Driver**: database (configured in config/queue.php)
- **Default Connection**: database
- **Date**: 2026-03-27

## Queue Infrastructure

### 1. Database Tables

#### Jobs Table (`0001_01_01_000002_create_jobs_table.php`)
```php
Schema::create('jobs', function (Blueprint $table) {
    $table->bigIncrements('id');
    $table->string('queue')->index();
    $table->longText('payload');
    $table->unsignedTinyInteger('attempts');
    $table->unsignedInteger('reserved_at')->nullable();
    $table->unsignedInteger('available_at');
    $table->unsignedInteger('created_at');
});
```

#### Failed Jobs Table
```php
Schema::create('failed_jobs', function (Blueprint $table) {
    $table->id();
    $table->string('uuid')->unique();
    $table->text('connection');
    $table->text('queue');
    $table->longText('payload');
    $table->longText('exception');
    $table->timestamp('failed_at')->useCurrent();
});
```

#### Batch Jobs Table (for job batching)
```php
Schema::create('job_batches', function (Blueprint $table) {
    $table->string('id')->primary();
    $table->string('name');
    $table->integer('total_jobs');
    $table->integer('pending_jobs');
    $table->integer('failed_jobs');
    $table->text('failed_job_ids');
    $table->mediumText('options')->nullable();
    $table->integer('cancelled_at')->nullable();
    $table->integer('created_at');
    $table->integer('finished_at')->nullable();
});
```

### 2. Configuration

From `config/queue.php`:

```php
'default' => env('QUEUE_CONNECTION', 'database'),

'connections' => [
    'sync' => [
        'driver' => 'sync',
    ],
    
    'database' => [
        'driver' => 'database',
        'connection' => env('DB_QUEUE_CONNECTION'),
        'table' => env('DB_QUEUE_TABLE', 'jobs'),
        'queue' => env('DB_QUEUE', 'default'),
        'retry_after' => (int) env('DB_QUEUE_RETRY_AFTER', 90),
        'after_commit' => false,
    ],
    // ... other drivers
],
```

### 3. Environment Configuration

From `.env`:
```
QUEUE_CONNECTION=database
# DB_QUEUE_CONNECTION=null
# DB_QUEUE_TABLE=jobs
# DB_QUEUE=default
# DB_QUEUE_RETRY_AFTER=90
```

## Queue Commands Available

| Command | Description |
|---------|-------------|
| `php artisan queue:work` | Start a queue worker (long-running) |
| `php artisan queue:listen` | Listen for new jobs (restarts on code changes) |
| `php artisan queue:restart` | Restart all queue workers |
| `php artisan queue:retry all` | Retry all failed jobs |
| `php artisan queue:flush` | Flush all failed jobs |
| `php artisan queue:monitor` | Monitor queue sizes |

## Test Execution

### Status: UNABLE TO COMPLETE

Due to PHP execution environment issues (timeouts during autoloader operations), queue worker tests could not be executed.

### Attempted Commands

```bash
# Check queue status
cd backend && php artisan queue:monitor
d:
TIMEOUT

# List failed jobs
cd backend && php artisan queue:failed
d:
TIMEOUT
```

### Expected Behavior

1. **Queue Work Command**:
   ```bash
   php artisan queue:work --sleep=3 --tries=3
   ```
   Expected: Worker starts and listens for jobs

2. **Dispatch Test Job**:
   ```php
   // In tinker or route
   dispatch(function () {
       logger('Queue test job executed');
   });
   ```
   Expected: Job appears in `jobs` table, then processed by worker

## Job Classes in Application

Based on static analysis, the following jobs may exist or are expected:

| Job Class | Purpose | Status |
|-----------|---------|--------|
| ProcessImport | WordPress import processing | Expected |
| SyncExternalData | Integration synchronization | Expected |
| GenerateReport | Report generation | Expected |
| SendNotification | Email/push notifications | Expected |

## Supervisor Configuration (Production)

For production deployment, queue workers should be managed by Supervisor:

```ini
; /etc/supervisor/conf.d/laravel-worker.conf
[program:laravel-worker]
process_name=%(program_name)s_%(process_num)02d
command=php /var/www/backend/artisan queue:work --sleep=3 --tries=3 --max-time=3600
autostart=true
autorestart=true
stopasgroup=true
killasgroup=true
user=www-data
numprocs=2
redirect_stderr=true
stdout_logfile=/var/www/backend/storage/logs/worker.log
stopwaitsecs=3600
```

## Queue Monitoring

### Database Queries for Monitoring

```sql
-- Count pending jobs
SELECT COUNT(*) FROM jobs WHERE reserved_at IS NULL;

-- Count failed jobs
SELECT COUNT(*) FROM failed_jobs;

-- Recent failed jobs
SELECT * FROM failed_jobs ORDER BY failed_at DESC LIMIT 10;
```

### Laravel Horizon (Alternative)

For Redis-based queues, Laravel Horizon provides a dashboard:
- Real-time monitoring
- Throughput metrics
- Failed job management
- Auto-balancing workers

## Recommendations

### Immediate
1. Fix PHP execution environment to enable queue testing
2. Verify queue tables exist in database
3. Test basic job dispatch and processing

### Short-term
1. Implement queue monitoring (Horizon or custom)
2. Set up Supervisor configuration for production
3. Configure queue retry policies

### Long-term
1. Consider Redis for better queue performance
2. Implement job batching for bulk operations
3. Add queue-based event broadcasting

## Verification Checklist

| Item | Status | Notes |
|------|--------|-------|
| Migrations exist | PASS | 0001_01_01_000002_create_jobs_table.php |
| Configured driver | PASS | database |
| Tables migrated | UNKNOWN | Requires DB verification |
| Worker starts | UNKNOWN | Environment issues |
| Job dispatch works | UNKNOWN | Not tested |
| Failed job logging | UNKNOWN | Not tested |
| Retry mechanism | PASS | Configured (90s retry_after) |

## References

- [Laravel Queues Documentation](https://laravel.com/docs/12.x/queues)
- [Supervisor Configuration](https://laravel.com/docs/12.x/queues#supervisor-configuration)
- [Laravel Horizon](https://laravel.com/docs/12.x/horizon)
