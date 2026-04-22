# PHP Dependencies Tree

**Project:** Web CMS (Laravel Backend)  
**Generated:** 2026-03-27  
**Command:** `composer show --tree`

## Overview

The backend has a comprehensive dependency tree with the following direct dependencies:

### Direct Dependencies

| Package | Version | Description |
|---------|---------|-------------|
| fakerphp/faker | v1.24.1 | Faker is a PHP library that generates fake data |
| filament/filament | v4.8.4 | Full-stack components for Laravel app development |

### Key Dependency Categories

#### Core Framework
- **Laravel Framework** v12.54.1 - The Laravel Framework
  - PHP ^8.2
  - symfony/console ^7.2.0
  - symfony/http-foundation ^7.2.0
  - symfony/http-kernel ^7.2.0
  - symfony/routing ^7.2.0
  - illuminate/* packages

#### Filament Ecosystem
- **filament/filament** v4.8.4 with sub-packages:
  - filament/actions
  - filament/forms
  - filament/infolists
  - filament/notifications
  - filament/query-builder
  - filament/schemas
  - filament/support
  - filament/tables
  - filament/widgets

#### Supporting Libraries
- **Livewire** v3.7.11 - Front-end framework for Laravel
- **Guzzle** v7.10.0 - HTTP client
- **Monolog** v3.10.0 - Logging library
- **Carbon** v3.11.3 - Date/time library
- **League packages** (Flysystem, CommonMark, CSV, URI)

### Transitive Dependencies

The dependency tree is extensive with many transitive dependencies including:
- Symfony components (console, http-foundation, http-kernel, mailer, mime, etc.)
- PSR packages (container, http-message, log, etc.)
- Doctrine packages (inflector, lexer)
- League packages (URI, Flysystem, CSV)
- Nette packages (schema, utils, php-generator)

## Full Output

> **Note:** The complete dependency tree output (23,867 lines) is available in the tool output file at:
> `/Users/macbook/.local/share/kilo/tool-output/tool_d2ea30941001ddsblHGUJNT4kR`

## Sample Tree Structure

```
fakerphp/faker v1.24.1
|--php ^7.4 || ^8.0
|--psr/container ^1.0 || ^2.0
|  `--php >=7.4.0
`--symfony/deprecation-contracts ^2.2 || ^3.0
   `--php >=8.1

filament/filament v4.8.4
|--chillerlan/php-qrcode ^5.0
|--filament/actions self.version
|--filament/forms self.version
|--filament/infolists self.version
|--filament/notifications self.version
|--filament/query-builder self.version
|--filament/schemas self.version
|--filament/support self.version
|--filament/tables self.version
|--filament/widgets self.version
|--laravel/framework ^12.0
|--livewire/livewire ^3.5
`--php ^8.2
```
