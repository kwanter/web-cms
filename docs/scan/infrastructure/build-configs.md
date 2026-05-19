# Build Configuration Audit

**Generated:** 2026-03-27  
**Project:** Web CMS (Laravel + Next.js)

---

## 1. GitHub Actions CI/CD

**Status:** NOT CONFIGURED

No `.github/workflows/` directory exists. CI/CD pipelines are not automated via GitHub Actions.

**Recommendation:** Consider adding GitHub Actions workflows for:
- Automated testing on PR
- Lint checking (Pint, ESLint)
- Build verification
- Deployment automation

---

## 2. Backend Build Configuration

### 2.1 composer.json Scripts Section

| Script | Purpose |
|--------|---------|
| `setup` | Full project setup: install deps, generate key, migrate, build assets |
| `dev` | Concurrent dev servers (Laravel, Queue, Logs, Vite) with colored output |
| `test` | Clear config and run PHPUnit tests |
| `post-autoload-dump` | Package discovery + Filament upgrade |
| `post-update-cmd` | Publish Laravel assets |
| `post-root-package-install` | Copy .env if missing |
| `post-create-project-cmd` | Key generate, create SQLite, migrate |
| `pre-package-uninstall` | Cleanup before package removal |

**Key Dependencies:**
- PHP ^8.2
- Laravel ^12.0
- Filament ^4.0
- PHPUnit ^11.5.50 (dev)
- Laravel Pint ^1.24 (dev)

### 2.2 vite.config.js

```javascript
// Build tool: Vite with Laravel plugin
plugins: [
    laravel({
        input: ['resources/css/app.css', 'resources/js/app.js'],
        refresh: true,  // Hot reload enabled
    }),
    tailwindcss(),
]

server: {
    watch: {
        ignored: ['**/storage/framework/views/**'],
    },
}
```

**Build Inputs:**
- `resources/css/app.css` - Main stylesheet
- `resources/js/app.js` - Main JavaScript entry

**Features:**
- Hot Module Replacement (HMR) enabled
- TailwindCSS integration
- View cache files ignored from watch

### 2.3 phpunit.xml

**Test Suites:**
| Suite | Directory |
|-------|-----------|
| Unit | tests/Unit |
| Feature | tests/Feature |

**Test Environment Configuration:**
```xml
APP_ENV=testing
BCRYPT_ROUNDS=4              # Faster hashing for tests
CACHE_STORE=array            # In-memory cache
DB_CONNECTION=sqlite         # In-memory SQLite
DB_DATABASE=:memory:         
MAIL_MAILER=array            # No actual emails
QUEUE_CONNECTION=sync        # Synchronous queues
SESSION_DRIVER=array         # Array session storage
PULSE_ENABLED=false          # Disable monitoring
TELESCOPE_ENABLED=false      # Disable debugging
NIGHTWATCH_ENABLED=false     # Disable monitoring
```

---

## 3. Frontend Build Configuration

### 3.1 package.json Scripts Section

| Script | Command | Purpose |
|--------|---------|---------|
| `dev` | `next dev` | Development server |
| `build` | `next build` | Production build |
| `start` | `next start` | Production server (requires build) |
| `start:standalone` | `node .next/standalone/server.js` | Standalone server mode |
| `lint` | `eslint . --ext .ts,.tsx` | TypeScript linting |
| `test` | `vitest run` | Run test suite |

**Key Dependencies:**
- Next.js ^16.0.0
- React ^19.0.0
- Recharts ^3.8.0 (charts)
- TypeScript ^5.7.0

**Dev Dependencies:**
- ESLint ^9.0.0 with Next.js config
- Vitest ^3.2.4
- Testing Library (React, Jest-DOM)

### 3.2 next.config.ts

```typescript
const nextConfig: NextConfig = {
  output: "standalone",           // Standalone output for deployment
  images: {
    formats: ["image/avif", "image/webp"],
    unoptimized: true,           // No Next.js image optimization
  },
  poweredByHeader: false,        // Remove X-Powered-By header
  turbopack: {
    root: path.resolve(__dirname),
  },
};
```

**Build Settings:**
- **Output Mode:** Standalone (self-contained Node.js server)
- **Image Formats:** AVIF, WebP
- **Image Optimization:** Disabled (`unoptimized: true`)
- **Security Header:** `X-Powered-By` removed
- **Bundler:** Turbopack enabled

### 3.3 vitest.config.ts

```typescript
export default defineConfig({
  test: {
    environment: "jsdom",           // Browser-like environment
    setupFiles: ["./vitest.setup.tsx"],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),  // Path alias
    },
  },
});
```

**Test Configuration:**
- Environment: jsdom (DOM simulation)
- Setup file: `vitest.setup.tsx`
- Path alias: `@/` maps to `src/`

### 3.4 eslint.config.mjs

```javascript
import nextVitals from "eslint-config-next/core-web-vitals";
export default nextVitals;
```

**Linting:**
- Base config: Next.js Core Web Vitals
- Extensions checked: `.ts`, `.tsx`

---

## 4. Build Process Summary

### Development Workflow

1. **Backend:** `composer dev` - Runs Laravel, Queue, Logs, Vite concurrently
2. **Frontend:** `bun run dev` - Next.js dev server with Turbopack

### Production Build

1. **Backend:**
   ```bash
   composer install --no-dev --optimize-autoloader
   php artisan optimize
   php artisan migrate --force
   ```

2. **Frontend:**
   ```bash
   bun install --frozen-lockfile
   bun run build  # Outputs to .next/standalone/
   ```

---

## 5. Findings & Recommendations

| Finding | Severity | Recommendation |
|---------|----------|----------------|
| No CI/CD pipeline | Medium | Add GitHub Actions for automated testing |
| No pre-commit hooks | Low | Add husky + lint-staged for code quality |
| Images unoptimized | Low | Consider enabling Next.js image optimization for production |
| CORS allowed origins wildcard | Medium | Review and restrict CORS origins for production |
