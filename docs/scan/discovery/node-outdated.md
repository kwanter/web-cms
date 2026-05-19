# Outdated Bun Packages

**Project:** Web CMS (Next.js Frontend)  
**Generated:** 2026-03-27  
**Command:** `bun outdated`

## Outdated Packages Summary

| Package | Current | Wanted | Latest | Location | Depended By |
|---------|---------|--------|--------|----------|-------------|
| @types/node | 22.19.15 | 22.19.15 | 25.5.0 | node_modules/@types/node | frontend |
| eslint | 9.39.4 | 9.39.4 | 10.1.0 | node_modules/eslint | frontend |
| eslint-config-next | 16.1.6 | 16.2.1 | 16.2.1 | node_modules/eslint-config-next | frontend |
| jsdom | 26.1.0 | 26.1.0 | 29.0.1 | node_modules/jsdom | frontend |
| next | 16.1.6 | 16.2.1 | 16.2.1 | node_modules/next | frontend |
| recharts | 3.8.0 | 3.8.1 | 3.8.1 | node_modules/recharts | frontend |
| typescript | 5.9.3 | 5.9.3 | 6.0.2 | node_modules/typescript | frontend |
| vitest | 3.2.4 | 3.2.4 | 4.1.2 | node_modules/vitest | frontend |

## Analysis by Category

### Compatible Updates (Wanted ≠ Current)
These updates should be safe to apply with `bun update`:

| Package | Current → Wanted | Notes |
|---------|------------------|-------|
| eslint-config-next | 16.1.6 → 16.2.1 | Minor update, should be compatible |
| next | 16.1.6 → 16.2.1 | Minor update, review Next.js changelog |
| recharts | 3.8.0 → 3.8.1 | Patch update, likely safe |

### Major Version Updates (Latest > Wanted)
These require manual intervention and compatibility checking:

| Package | Current → Latest | Risk Level |
|---------|------------------|------------|
| @types/node | 22.19.15 → 25.5.0 | Medium - Node.js type definitions |
| eslint | 9.39.4 → 10.1.0 | High - Major version, config may need updates |
| jsdom | 26.1.0 → 29.0.1 | Medium - 3 major versions behind |
| typescript | 5.9.3 → 6.0.2 | High - Major version, check for breaking changes |
| vitest | 3.2.4 → 4.1.2 | Medium - Major version, test compatibility |

## Recommendations

### Immediate Actions (Safe Updates)
```bash
cd frontend
bun update eslint-config-next next recharts
```

### Planned Updates (Require Testing)

1. **Next.js 16.1.6 → 16.2.1**
   - Review [Next.js 16.2 release notes](https://nextjs.org/blog)
   - Test all pages and API routes
   - Check for any deprecated features

2. **ESLint 9 → 10**
   - Major version change
   - Review [ESLint migration guide](https://eslint.org/docs/latest/use/migrate-to-10.0.0)
   - Update eslint.config.js if needed

3. **TypeScript 5.9 → 6.0**
   - Major version change
   - Review [TypeScript 6.0 breaking changes](https://devblogs.microsoft.com/typescript/)
   - Run `tsc --noEmit` to check for type errors

4. **Vitest 3 → 4**
   - Check [Vitest migration guide](https://vitest.dev/guide/migration.html)
   - Run full test suite after update

5. **jsdom 26 → 29**
   - May affect test behavior
   - Run tests to verify compatibility

### Update Strategy

1. **Phase 1:** Apply compatible updates (eslint-config-next, next, recharts)
2. **Phase 2:** Update @types/node to match your Node.js version
3. **Phase 3:** Plan major updates (eslint, typescript, vitest, jsdom) with thorough testing
