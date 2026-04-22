# Outdated PHP Packages

**Project:** Web CMS (Laravel Backend)  
**Generated:** 2026-03-27  
**Command:** `composer outdated --direct --minor-only`

## Legend

| Symbol | Meaning |
|--------|---------|
| `!` | Patch or minor release available - update recommended |
| `~` | Major release available - update possible |

## Outdated Direct Dependencies

| Package | Current | Latest | Status | Description |
|---------|---------|--------|--------|-------------|
| filament/filament | 4.8.4 | 4.9.1 | ! | A collection of full-stack components for accelerated Laravel app development |
| laravel/boost | 2.3.1 | 2.4.1 | ! | Laravel Boost accelerates AI-assisted development |
| laravel/framework | 12.54.1 | 12.56.0 | ! | The Laravel Framework |
| laravel/sail | 1.53.0 | 1.55.0 | ! | Docker files for running a basic Laravel Sail environment |
| livewire/livewire | 3.7.11 | 3.7.12 | ! | A front-end framework for Laravel |

## Recommendations

### High Priority Updates
1. **filament/filament** (4.8.4 → 4.9.1)
   - Minor version update with potential bug fixes and features
   - Check [Filament changelog](https://github.com/filamentphp/filament/releases) before updating

2. **laravel/framework** (12.54.1 → 12.56.0)
   - Framework patch update
   - Usually safe to update, review [Laravel release notes](https://github.com/laravel/framework/releases)

### Medium Priority Updates
3. **livewire/livewire** (3.7.11 → 3.7.12)
   - Patch update, likely contains bug fixes
   - Review [Livewire releases](https://github.com/livewire/livewire/releases)

4. **laravel/boost** (2.3.1 → 2.4.1)
   - Laravel AI development tools update

5. **laravel/sail** (1.53.0 → 1.55.0)
   - Docker environment update
   - Only affects local development

## Update Command

```bash
cd backend
composer update filament/filament laravel/framework livewire/livewire laravel/boost laravel/sail --with-all-dependencies
```
