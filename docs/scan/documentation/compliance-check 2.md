# Compliance Audit

## Generated: 2026-03-27

---

## 1. License File

### Status: ❌ MISSING

| Expected Location | Status |
|-------------------|--------|
| `LICENSE` at root | ❌ Not found |
| `LICENSE.md` at root | ❌ Not found |

### Third-Party Licenses Summary

#### Backend (composer.json)
- **Framework:** Laravel (MIT License)
- **Admin:** Filament (MIT License)
- **Base:** `laravel/laravel` skeleton (MIT License - line 7)

#### Frontend (package.json)
- **Framework:** Next.js (MIT License)
- **UI:** React (MIT License)
- **Charts:** Recharts (MIT License)

**No proprietary or copyleft licenses detected in dependencies.**

### Recommendation
Add a `LICENSE` file at the project root:
```
MIT License

Copyright (c) 2026 PN Tanah Grogot

Permission is hereby granted, free of charge, to any person obtaining a copy...
```

---

## 2. Privacy Policy

### Status: ❌ MISSING

| Expected Location | Status |
|-------------------|--------|
| `frontend/src/app/privacy-policy/page.tsx` | ❌ Not found |
| `frontend/src/app/privasi/page.tsx` | ❌ Not found |
| `frontend/src/app/kebijakan-privasi/page.tsx` | ❌ Not found |

### Compliance Risk: **HIGH**

Indonesian websites handling user data require:
- Privacy Policy (Kebijakan Privasi)
- Data collection disclosure
- Cookie usage disclosure
- User rights information

### Data Collection Points Identified

| Feature | Data Collected | Location |
|---------|---------------|----------|
| Visitor Tracking | Path, Referer | `cms-client.ts: trackVisitor()` |
| Contact Forms | User input | Hubungi Kami page |
| Search | Search queries | Pencarian page |

### Recommendation
Create `frontend/src/app/kebijakan-privasi/page.tsx` with:
1. What data is collected
2. How data is used
3. Data retention periods
4. User rights (access, delete)
5. Contact information for privacy concerns

---

## 3. Data Retention Policy

### Status: ⚠️ PARTIALLY IMPLEMENTED

| Aspect | Status | Evidence |
|--------|--------|----------|
| Backup retention | ✅ Configured | `BACKUP_RETENTION_DAYS=7` |
| Audit log retention | ❌ Not configured | No TTL in `AuditLog` model |
| Visitor stats retention | ❌ Not configured | No cleanup mechanism |
| Soft deletes | ✅ Implemented | `softDeletes()` in migrations |

### Code Review

#### Visitor Events (`visitor_events` table)
- No automatic purge mechanism
- No retention policy configuration

#### Audit Logs (`audit_logs` table)
- No automatic purge mechanism
- Could grow indefinitely

#### Scan Results (`scan_results` table)
- No retention policy
- Historical data accumulates

### Recommendation
Add scheduled cleanup tasks:
```php
// In app/Console/Kernel.php
$schedule->command('cleanup:visitor-events --days=90')->daily();
$schedule->command('cleanup:audit-logs --days=365')->daily();
$schedule->command('cleanup:scan-results --days=30')->daily();
```

---

## 4. SIPP Integration Compliance

### Status: ⚠️ NEEDS REVIEW

SIPP (Sistem Informasi Penelusuran Perkara) integration found:

| Component | Status | Location |
|-----------|--------|----------|
| SIPP Schedules table | ✅ | `sipp_schedules` migration |
| Jadwal Sidang page | ✅ | `/jadwal-sidang` route |
| API endpoint | ✅ | Likely exists |

### Compliance Considerations

**Court data sensitivity:**
- Case numbers are public information
- Party names may be sensitive
- Hearing schedules are public

### Gaps
1. **No data sync audit trail** - When was SIPP data last synced?
2. **No error handling documentation** - What happens if SIPP is down?
3. **No data accuracy disclaimer** - Should inform users data may be delayed

### Recommendation
Add to Jadwal Sidang page:
```tsx
<div className="text-sm text-gray-500">
  Data diambil dari SIPP Pengadilan Negeri Tanah Grogot. 
  Terakhir diperbarui: {lastSyncTime}
</div>
```

---

## 5. robots.txt

### Status: ❌ MISSING

| Expected Location | Status |
|-------------------|--------|
| `frontend/public/robots.txt` | ❌ Not found |
| `frontend/src/app/robots.ts` | ❌ Not found |

### Recommended robots.txt
```
User-agent: *
Allow: /

# Disallow admin routes
Disallow: /admin/
Disallow: /admin/*

# Disallow preview routes
Disallow: /preview/
Disallow: /preview/*

# Disallow API endpoints
Disallow: /api/

# Sitemap
Sitemap: https://example.com/sitemap.xml
```

---

## 6. Sitemap.xml

### Status: ❌ MISSING

| Expected Location | Status |
|-------------------|--------|
| `frontend/public/sitemap.xml` | ❌ Not found |
| `frontend/src/app/sitemap.ts` | ❌ Not found |
| Dynamic sitemap generation | ❌ Not implemented |

### SEO Impact: **HIGH**

Search engines cannot effectively crawl the site without a sitemap.

### Recommended Implementation

Create `frontend/src/app/sitemap.ts`:
```typescript
import { MetadataRoute } from 'next'
import { getPosts, getPages } from '@/lib/cms-client'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const posts = await getPosts()
  const pages = await getPages()
  
  return [
    { url: 'https://example.com', lastModified: new Date() },
    { url: 'https://example.com/berita', lastModified: new Date() },
    ...posts.data.map(post => ({
      url: `https://example.com/berita/${post.slug}`,
      lastModified: post.updated_at,
    })),
    // ... etc
  ]
}
```

---

## 7. Accessibility Compliance

### Status: ⚠️ PARTIALLY COMPLIANT

| Requirement | Status | Notes |
|-------------|--------|-------|
| WCAG 2.1 AA | ❌ Not verified | No audit performed |
| Screen reader support | ⚠️ Unknown | Needs testing |
| Keyboard navigation | ⚠️ Unknown | Needs testing |
| Color contrast | ⚠️ Unknown | Needs verification |
| Alt text for images | ⚠️ Partial | `resolveCmsAssetUrl` handles images |

### Accessibility Features Found
- Semantic HTML structure in mappers
- Proper heading hierarchy

### Gaps
- No accessibility statement page
- No skip-to-content link
- No focus indicators verification

### Recommendation
1. Add accessibility statement page
2. Conduct WCAG 2.1 AA audit
3. Add `axe-core` testing to CI

---

## 8. Terms of Service

### Status: ❌ MISSING

| Expected Location | Status |
|-------------------|--------|
| `frontend/src/app/syarat-ketentuan/page.tsx` | ❌ Not found |

### Recommendation
Create Terms of Service page covering:
1. Acceptance of terms
2. Use of website
3. Intellectual property
4. Limitation of liability
5. Governing law (Indonesian law)

---

## Summary

| Compliance Item | Status | Priority |
|-----------------|--------|----------|
| LICENSE file | ❌ Missing | Medium |
| Privacy Policy | ❌ Missing | **Critical** |
| Data Retention Policy | ⚠️ Partial | High |
| SIPP Compliance | ⚠️ Needs review | Medium |
| robots.txt | ❌ Missing | High |
| sitemap.xml | ❌ Missing | High |
| Accessibility | ⚠️ Partial | Medium |
| Terms of Service | ❌ Missing | Medium |

### Critical Actions Required

1. **Create Privacy Policy page** - Legal requirement for Indonesian government sites
2. **Create robots.txt** - SEO and security
3. **Create sitemap.xml** - SEO
4. **Document data retention policy** - Compliance
5. **Add LICENSE file** - Open source compliance

### Medium Priority
6. Create Terms of Service page
7. Add SIPP data freshness indicators
8. Implement data cleanup jobs
9. Conduct accessibility audit
