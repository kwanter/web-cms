# Laravel Artisan Command Inventory

**Project**: Web CMS Backend  
**Generated**: 2026-03-27  
**Laravel Version**: 12.x  
**PHP Version**: 8.5.4

---

## Command Categories

### `make:*` - Code Generation

| Command | Description |
|---------|-------------|
| `make:cast` | Create a new Eloquent cast class |
| `make:channel` | Create a new channel class |
| `make:command` | Create a new Artisan command |
| `make:component` | Create a new view component class |
| `make:controller` | Create a new controller class |
| `make:event` | Create a new event class |
| `make:exception` | Create a new custom exception class |
| `make:factory` | Create a new model factory |
| `make:job` | Create a new job class |
| `make:listener` | Create a new event listener class |
| `make:mail` | Create a new email class |
| `make:middleware` | Create a new middleware class |
| `make:migration` | Create a new migration file |
| `make:model` | Create a new Eloquent model class |
| `make:notification` | Create a new notification class |
| `make:observer` | Create a new observer class |
| `make:policy` | Create a new policy class |
| `make:provider` | Create a new service provider class |
| `make:request` | Create a new form request class |
| `make:resource` | Create a new resource |
| `make:rule` | Create a new validation rule |
| `make:scope` | Create a new scope class |
| `make:seeder` | Create a new seeder class |
| `make:test` | Create a new test class |
| `make:view` | Create a new view |

### `migrate:*` - Database Migrations

| Command | Description |
|---------|-------------|
| `migrate` | Run database migrations |
| `migrate:fresh` | Drop all tables and re-run migrations |
| `migrate:install` | Create migration repository |
| `migrate:refresh` | Reset and re-run all migrations |
| `migrate:reset` | Rollback all migrations |
| `migrate:rollback` | Rollback the last migration |
| `migrate:status` | Show migration status |

### `db:*` - Database Operations

| Command | Description |
|---------|-------------|
| `db:monitor` | Monitor the database |
| `db:seed` | Seed the database with records |
| `db:show` | Display information about the database |
| `db:table` | Display information about a database table |
| `db:wipe` | Drop all tables, views, and types |

### `cache:*` - Cache Management

| Command | Description |
|---------|-------------|
| `cache:clear` | Flush the application cache |
| `cache:forget` | Remove an item from the cache |
| `cache:prune-stale-tags` | Prune stale cache tags |
| `cache:table` | Create migration for cache database table |

### `config:*` - Configuration

| Command | Description |
|---------|-------------|
| `config:cache` | Create cache file for faster configuration loading |
| `config:clear` | Remove configuration cache file |
| `config:publish` | Publish configuration files |
| `config:show` | Display all values for a configuration file |

### `route:*` - Route Management

| Command | Description |
|---------|-------------|
| `route:cache` | Create route cache file |
| `route:clear` | Remove route cache file |
| `route:list` | List all registered routes |

### `event:*` - Events

| Command | Description |
|---------|-------------|
| `event:cache` | Cache events and listeners |
| `event:clear` | Clear cached events and listeners |
| `event:generate` | Generate missing events and listeners |
| `event:list` | List application's events and listeners |

### `key:*` - Application Keys

| Command | Description |
|---------|-------------|
| `key:generate` | Set application key |

### `optimize:*` - Optimization

| Command | Description |
|---------|-------------|
| `optimize` | Cache framework bootstrap, config, routes, and views |
| `optimize:clear` | Remove cached bootstrap files |

### `queue:*` - Queue Management

| Command | Description |
|---------|-------------|
| `queue:batches-table` | Create migration for queue batches database table |
| `queue:clear` | Delete all jobs from the queue |
| `queue:failed` | List failed queue jobs |
| `queue:failed-table` | Create migration for failed queue jobs database table |
| `queue:flush` | Flush all failed queue jobs |
| `queue:forget` | Delete a failed queue job |
| `queue:listen` | Listen to a given queue |
| `queue:monitor` | Monitor the size of the specified queues |
| `queue:prune-batches` | Prune stale entries from the batches table |
| `queue:prune-failed` | Prune stale entries from the failed jobs table |
| `queue:restart` | Restart queue worker daemons |
| `queue:retry` | Retry a failed queue job |
| `queue:retry-batch` | Retry the failed jobs for a batch |
| `queue:table` | Create migration for queue database table |
| `queue:work` | Start processing jobs on the queue |

### `schedule:*` - Task Scheduling

| Command | Description |
|---------|-------------|
| `schedule:interrupt` | Interrupt the current schedule run |
| `schedule:list` | List scheduled tasks |
| `schedule:run` | Run scheduled tasks |
| `schedule:test` | Run a scheduled command by name |
| `schedule:work` | Start schedule worker |

### `storage:*` - Storage

| Command | Description |
|---------|-------------|
| `storage:framework:clear` | Clear the framework cache files |
| `storage:link` | Create symbolic links |

### `vendor:*` - Vendor Packages

| Command | Description |
|---------|-------------|
| `vendor:publish` | Publish assets from vendor packages |

### `view:*` - Views

| Command | Description |
|---------|-------------|
| `view:cache` | Compile all Blade templates |
| `view:clear` | Clear all compiled view files |

### `auth:*` - Authentication

| Command | Description |
|---------|-------------|
| `auth:clear-resets` | Flush expired password reset tokens |

### `channel:*` - Broadcasting

| Command | Description |
|---------|-------------|
| `channel:list` | List all registered broadcasting channels |

### `component:*` - Components

| Command | Description |
|---------|-------------|
| `component:make` | Create a new view component class (Alias for make:component) |

### `env:*` - Environment

| Command | Description |
|---------|-------------|
| `env:decrypt` | Decrypt environment file |
| `env:encrypt` | Encrypt environment file |

### `filament:*` - Filament Admin (Installed)

| Command | Description |
|---------|-------------|
| `filament:cache-components` | Cache Filament components |
| `filament:clear-components` | Clear cached Filament components |
| `filament:install` | Install Filament components |
| `filament:make:cluster` | Create a new Filament cluster |
| `filament:make:exporter` | Create a new Filament exporter |
| `filament:make:form-layout` | Create a new Filament form layout component |
| `filament:make:importer` | Create a new Filament importer |
| `filament:make:page` | Create a new Filament page class |
| `filament:make:relation-manager` | Create a new Filament relation manager class |
| `filament:make:resource` | Create a new Filament resource class |
| `filament:make:table-column` | Create a new Filament table column |
| `filament:make:theme` | Create a new Filament theme |
| `filament:make:user` | Create a new Filament user |
| `filament:make:widget` | Create a new Filament widget class |
| `filament:upgrade` | Upgrade Filament to the latest version |

### `serve` - Development Server

| Command | Description |
|---------|-------------|
| `serve` | Serve the application on the PHP development server |

### `tinker` - REPL

| Command | Description |
|---------|-------------|
| `tinker` | Interact with the application |

### `up` / `down` - Maintenance Mode

| Command | Description |
|---------|-------------|
| `down` | Put the application into maintenance mode |
| `up` | Bring the application out of maintenance mode |

---

## Custom Commands

### Console Routes

Defined in `routes/console.php`:

| Command | Description |
|---------|-------------|
| `inspire` | Display an inspiring quote |

---

## Common Command Workflows

### Development Setup
```bash
composer install
cp .env.example .env
php artisan key:generate
php artisan migrate
php artisan db:seed
```

### Cache Clearing (All)
```bash
php artisan cache:clear
php artisan config:clear
php artisan route:clear
php artisan view:clear
```

### Production Optimization
```bash
php artisan config:cache
php artisan route:cache
php artisan view:cache
```

### Database Refresh
```bash
php artisan migrate:fresh --seed
```

---

*Note: This inventory documents standard Laravel 12.x commands plus Filament admin commands. Run `php artisan list` for real-time command availability.*
