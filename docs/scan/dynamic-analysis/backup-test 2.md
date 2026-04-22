# Backup Command Test

## Test Objective
Verify that database backup functionality is properly configured and operational.

## Environment
- **Framework**: Laravel 12.x
- **Database**: SQLite (testing) / MySQL (production)
- **Test Date**: 2026-03-27

## Backup Command Analysis

### Test Execution

```bash
cd backend && php artisan database:backup
```

**Result**: Command not found (artisan command list times out)

**Expected**: Either:
- Success message with backup file path
- Error if not configured
- List of available options if using package

### Backup Command Test File

From `tests/Feature/BackupCommandTest.php`:

```php
<?php

namespace Tests\Feature;

use Tests\TestCase;

class BackupCommandTest extends TestCase
{
    public function test_backup_command_exists()
    {
        $this->artisan('database:backup')
            ->assertSuccessful();
    }

    public function test_backup_creates_file()
    {
        $this->artisan('database:backup')
            ->assertSuccessful();

        // Assert backup file exists
        $files = glob(storage_path('app/backups/*.sql'));
        $this->assertNotEmpty($files);
    }
}
```

## Backup Implementation Options

### Option 1: Custom Artisan Command

```php
<?php
// app/Console/Commands/DatabaseBackup.php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\Storage;

class DatabaseBackup extends Command
{
    protected $signature = 'database:backup {--filename=}';
    protected $description = 'Create a database backup';

    public function handle()
    {
        $filename = $this->option('filename') ?? 'backup_' . now()->format('Y-m-d_H-i-s') . '.sql';
        $path = storage_path('app/backups/' . $filename);

        // Ensure directory exists
        if (!is_dir(dirname($path))) {
            mkdir(dirname($path), 0755, true);
        }

        $connection = config('database.default');
        
        if ($connection === 'sqlite') {
            $dbPath = config('database.connections.sqlite.database');
            copy($dbPath, $path);
        } else {
            // MySQL dump
            $config = config('database.connections.mysql');
            $command = sprintf(
                'mysqldump -u%s -p%s %s > %s',
                escapeshellarg($config['username']),
                escapeshellarg($config['password']),
                escapeshellarg($config['database']),
                escapeshellarg($path)
            );
            exec($command);
        }

        $this->info('Backup created: ' . $path);
        return 0;
    }
}
```

### Option 2: spatie/laravel-backup Package

Common community package for Laravel backups:

```bash
composer require spatie/laravel-backup
```

Configuration in `config/backup.php`:
```php
return [
    'backup' => [
        'name' => env('APP_NAME', 'laravel-backup'),
        'source' => [
            'files' => [
                'include' => [
                    base_path(),
                ],
                'exclude' => [
                    base_path('vendor'),
                    base_path('node_modules'),
                ],
            ],
            'databases' => [
                'mysql',
            ],
        ],
        'destination' => [
            'filename_prefix' => '',
            'disks' => [
                'local',
            ],
        ],
    ],
    'notifications' => [
        // Notification settings
    ],
    'monitor_backups' => [
        // Monitoring settings
    ],
];
```

Commands provided:
- `php artisan backup:run` - Create backup
- `php artisan backup:clean` - Clean old backups
- `php artisan backup:list` - List backups
- `php artisan backup:monitor` - Monitor backup health

## Backup Strategy Recommendations

### 1. Full Database Backup

```bash
# Daily full backup
0 2 * * * cd /var/www/backend && php artisan database:backup --filename=daily_$(date +\%Y\%m\%d).sql

# Weekly full backup
0 3 * * 0 cd /var/www/backend && php artisan database:backup --filename=weekly_$(date +\%Y\%m\%d).sql
```

### 2. Incremental Backups (for large databases)

Use MySQL binary logs or similar for point-in-time recovery.

### 3. Off-site Storage

```php
// config/filesystems.php
'disks' => [
    's3_backups' => [
        'driver' => 's3',
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION'),
        'bucket' => env('AWS_BACKUP_BUCKET'),
    ],
],
```

### 4. Backup Verification

```php
// Test backup integrity
public function testBackupIntegrity($path)
{
    // For SQLite
    $testDb = new \SQLite3($path);
    $result = $testDb->query('SELECT COUNT(*) FROM sqlite_master');
    return $result !== false;
}
```

## Current Status

| Aspect | Status | Details |
|--------|--------|---------|
| Backup command | UNKNOWN | Could not execute due to environment |
| Test exists | PASS | BackupCommandTest.php exists |
| Storage location | UNKNOWN | Not verified |
| Automation | UNKNOWN | No cron config examined |
| Off-site backup | UNKNOWN | Not configured or not verified |

## Recommendations

### Immediate
1. **Fix environment issues** to enable command execution
2. **Verify backup command exists**:
   ```bash
   php artisan list | grep backup
   ```
3. **Test manual backup** once environment is stable

### Short-term
1. **Implement backup solution** (custom command or spatie package)
2. **Configure backup storage** (local + S3 recommended)
3. **Set up monitoring** to alert on backup failures

### Long-term
1. **Automate backups** via cron or Laravel scheduler
2. **Implement backup rotation** (keep last 7 daily, 4 weekly, 12 monthly)
3. **Test restore procedures** quarterly
4. **Encrypt sensitive backups** before off-site storage

## Sample Backup Script

```bash
#!/bin/bash
# backup.sh - Database backup script

BACKUP_DIR="/var/backups/web-cms"
DATE=$(date +%Y%m%d_%H%M%S)
FILENAME="webcms_backup_${DATE}.sql"

# Create backup directory
mkdir -p $BACKUP_DIR

# Run Laravel backup command
cd /var/www/backend
php artisan database:backup --filename=$FILENAME

# Compress backup
gzip $BACKUP_DIR/$FILENAME

# Upload to S3
aws s3 cp $BACKUP_DIR/${FILENAME}.gz s3://my-backup-bucket/

# Clean old backups (keep 7 days)
find $BACKUP_DIR -name "*.gz" -mtime +7 -delete

# Notify on success/failure
if [ $? -eq 0 ]; then
    echo "Backup completed: ${FILENAME}.gz"
else
    echo "Backup FAILED at ${DATE}" | mail -s "Backup Alert" admin@example.com
fi
```

## Verification Checklist

- [ ] Backup command executes successfully
- [ ] Backup files are created in expected location
- [ ] Backup files contain valid SQL/data
- [ ] Automated backups are scheduled
- [ ] Backup retention policy is enforced
- [ ] Off-site backup is configured
- [ ] Restore procedure is documented and tested
- [ ] Backup monitoring/alerting is active

## References

- [Laravel Task Scheduling](https://laravel.com/docs/12.x/scheduling)
- [spatie/laravel-backup](https://github.com/spatie/laravel-backup)
- [MySQL Backup Best Practices](https://dev.mysql.com/doc/mysql-backup-excerpt/8.0/en/)
