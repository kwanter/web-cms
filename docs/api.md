# Public API Documentation

**Base URL**: `/api/v1/public`
**Auth**: None (public endpoints). Preview routes require signed URLs.
**Rate Limiting**: All endpoints share the `public-read` limiter (300 req/min per IP in production, 600 in local development). Stricter limits apply to `/search` (30/min) and `/visitors` (10/min).

---

## Endpoints

### GET /navigation

Returns the header and footer navigation menus as hierarchical trees.

**Parameters**: None

**Response** `200`:
```json
{
  "header": [
    {
      "label": "Beranda",
      "url": "/",
      "target": "_self",
      "children": [
        { "label": "Profil", "url": "/halaman/profil", "target": "_self", "children": [] }
      ]
    }
  ],
  "footer": [
    { "label": "Hubungi Kami", "url": "/hubungi-kami", "target": "_self", "children": [] }
  ]
}
```

---

### GET /chrome

Returns the site chrome (public settings, navigation trees, and visitor stats) in one cached request.

**Parameters**: None

**Response** `200` (cached 55s server-side):
```json
{
  "settings": { "site_title": "...", ... },
  "navigation": {
    "header": [ ... ],
    "footer": [ ... ]
  },
  "visitor_stats": { "total": 1000, "today": 50, "week": 300, "month": 900 }
}
```

---

### GET /homepage

Returns the full homepage payload in a single request.

**Parameters**: None

**Response** `200`:
```json
{
  "settings": { "site_title": "...", "tagline": "...", ... },
  "navigation": [ ... ],
  "hero": {
    "title": "Melayani Transparan, Akuntabel, dan Responsif",
    "tagline": "...",
    "quick_links": [ { "name": "PTSP Online", "slug": "ptsp-online", "url_link": "/ptsp-online", ... } ]
  },
  "latest_topics": {
    "berita": [ { "id": 1, "title": "...", "slug": "...", ... } ],
    "pengumuman": [ ... ],
    "relaas": [ ... ]
  },
  "sidebar": {
    "office_panels": [ { "title": "Jam Pelayanan", "description": "...", "meta": "..." } ],
    "personnel_profiles": [ { "id": 1, "category": "role_model", "name": "...", "position": "...", "period": "2026", "photo_url": "https://...", "href": "/halaman/profil-role-model" } ],
    "innovation_banners": [ ... ],
    "survey_links": [ { "survey_type": "skm", "period": "2026-Q1", "score": 91.2, ... } ],
    "ucapan": [ ... ],
    "achievements": [ ... ]
  },
  "statistics": { "highlights": [ { "period": "2026-03", "case_type": "pidana", "classification": "Pidana Biasa", "sisa_bulan_lalu": 10, "perkara_masuk": 3, "putus": 9, "minutasi": 7, "belum_minutasi": 2, "sisa": 4, ... } ] },
  "gallery": [ { "title": "...", "file_path": "...", "media_type": "image" } ],
  "surveys": [ ... ],
  "visitor_stats": { "total": 1000, "today": 50, "week": 300, "month": 900 },
  "integrations": {
    "rss_items": [ { "title": "...", "link_url": "...", "summary": "...", ... } ],
    "youtube_items": [ { "title": "...", "watch_url": "...", "embed_url": "...", ... } ],
    "sipp_items": [ { "hearing_date": "2026-03-29", "case_number": "...", "agenda": "...", ... } ],
    "health": { "rss": { ... }, "youtube": { ... }, "sipp": { ... } }
  }
}
```

---

### GET /posts

Lists published posts with optional category filter.

**Parameters**:
| Name | In | Type | Required | Description |
|------|-----|------|----------|-------------|
| `category` | query | string | No | Filter by `type_category` (e.g. `berita`, `pengumuman`, `relaas`) or `Category` name |
| `page` | query | integer | No | Page number (default 1) |

A successful response (HTTP 200) includes paginated JSON with `media`
and `author` relations. Page sizes depend on the category.

- `berita`, `pengumuman`, `kegiatan`, `artikel`, `liputan` and `ucapan`
  return one lead post plus up to 12 cards on page one. Later pages
  return up to 12 cards. The lead counts toward `total` and the first
  page's `per_page` value of 13.
- `relaas` and `prestasi` return up to 12 cards on every page.
- Other categories and unfiltered requests return up to 9 posts.

Use `last_page` for navigation. Posts with equal publication times
are ordered by descending ID.

```json
{
  "current_page": 1,
  "data": [
    {
      "id": 1,
      "title": "...",
      "slug": "...",
      "excerpt": "...",
      "content": "...",
      "post_type": "post",
      "type_category": "berita",
      "status": "published",
      "published_at": "2026-03-28T00:00:00.000000Z",
      "author": { "id": 1, "name": "Humas" },
      "media": [ { "id": 1, "file_path": "...", "media_type": "image", "sort_order": 0 } ]
    }
  ],
  "last_page": 4,
  "total": 42
}
```

---

### GET /posts/{slug}

Returns a single published post by slug.

**Parameters**:
| Name | In | Type | Required | Description |
|------|-----|------|----------|-------------|
| `slug` | path | string | Yes | Post slug |

**Response** `200`:
```json
{
  "post": { "id": 1, "title": "...", "slug": "...", "media": [...], "author": {...}, ... },
  "related": [ { "id": 2, "title": "...", "media": [...], ... } ]
}
```

**Errors**: `404` if not found or not a published post.

---

### GET /pages/{slug}

Returns a single published static page by slug.

**Parameters**:
| Name | In | Type | Required | Description |
|------|-----|------|----------|-------------|
| `slug` | path | string | Yes | Page slug |

**Response** `200`:
```json
{ "page": { "id": 5, "title": "Profil Pengadilan", "slug": "profil-pengadilan", "media": [...], "author": {...}, ... } }
```

**Errors**: `404` if not found or not a published page.

---

### GET /applications

Lists active application entries.

**Parameters**:
| Name | In | Type | Required | Description |
|------|-----|------|----------|-------------|
| `location` | query | string | No | Filter by location (`homepage`, `sidebar`) |

**Response** `200`: typed envelope `{ "data": [...] }` where each item is an Application object.

```json
{ "data": [ { "id": 1, "name": "Aplikasi Contoh", "slug": "aplikasi-contoh", "location": "homepage", "is_active": true, ... } ] }
```

---

### GET /gallery

Lists public gallery items.

**Parameters**:
| Name | In | Type | Required | Description |
|------|-----|------|----------|-------------|
| `page` | query | integer | No | Page number (default 1) |

**Response** `200`: Laravel paginated JSON. 12 per page.

---

### GET /case-statistics

Returns case statistics with optional filters.

**Parameters**:
| Name | In | Type | Required | Description |
|------|-----|------|----------|-------------|
| `period` | query | string | No | Period filter (e.g. `2026-03`) |
| `case_type` | query | string | No | Case type filter (`pidana`, `perdata`) |

**Response** `200`: typed envelope `{ "data": [...] }` with one CaseStatistic object per period + case type + classification.

```json
{ "data": [ { "id": 1, "period": "2026-03", "case_type": "pidana", "classification": "Pidana Biasa", "sisa_bulan_lalu": 10, "perkara_masuk": 3, "putus": 9, "minutasi": 7, "belum_minutasi": 2, "sisa": 4, "created_at": "...", "updated_at": "..." } ] }
```

---

### GET /surveys/latest

Returns the latest survey result per survey type.

**Parameters**: None

**Response** `200`:
```json
{
  "skm": { "id": 1, "survey_type": "skm", "period": "2026-Q1", "score": 91.2, "link_detail": "/survei" },
  "ipk": { ... },
  "spkp": { ... }
}
```

---

### GET /search

Substring (`LIKE`) search across posts, pages, and applications (max 10 posts + 5 applications per query).

**Parameters**:
| Name | In | Type | Required | Description |
|------|-----|------|----------|-------------|
| `q` | query | string | No | Search query (max 255 chars; an empty query returns empty results) |

**Rate Limit**: 30 requests per minute.

**Response** `200`:
```json
{
  "query": "pelayanan",
  "results": [
    { "type": "page", "title": "Profil Pelayanan", "slug": "profil-pelayanan", "excerpt": "..." },
    { "type": "berita", "title": "Pelayanan Terpadu", "slug": "pelayanan-terpadu", "excerpt": "..." },
    { "type": "application", "title": "PTSP Online", "slug": "ptsp-online", "excerpt": "..." }
  ]
}
```

---

### GET /jadwal-sidang

Lists court hearing schedules from SIPP integration.

**Parameters**:
| Name | In | Type | Required | Description |
|------|-----|------|----------|-------------|
| `keyword` | query | string | No | Substring (`LIKE`) search on case number, agenda, parties, courtroom |
| `date` | query | string | No | Filter by hearing date (YYYY-MM-DD) |
| `page` | query | integer | No | Page number (default 1) |
| `per_page` | query | integer | No | Items per page (default 12, max 50) |

**Response** `200`: Laravel paginated JSON of SippSchedule records. Default 12 per page.

---

### GET /rss

Lists public RSS feed items (news pulled from Mahkamah Agung / Badilum).

**Parameters**:
| Name | In | Type | Required | Description |
|------|-----|------|----------|-------------|
| `source` | query | string | No | Filter by `source_name` |
| `page` | query | integer | No | Page number (default 1) |
| `per_page` | query | integer | No | Items per page (default 10, max 50) |

**Response** `200` (`Cache-Control: public, max-age=300`; items cached 5 minutes server-side):
```json
{
  "data": [
    { "id": 1, "source_name": "Mahkamah Agung", "title": "...", "link_url": "...", "summary": "...", "published_at": "2026-03-29T08:00:00+00:00" }
  ],
  "meta": { "total": 12, "per_page": 10, "current_page": 1, "last_page": 2, "has_more": true }
}
```

---

### GET /previews/posts/{id}

Returns a post for preview. **Requires a valid signed URL**.

**Parameters**:
| Name | In | Type | Required | Description |
|------|-----|------|----------|-------------|
| `id` | path | integer | Yes | Post ID |
| `signature` | query | string | Yes | HMAC signature |
| `expires` | query | integer | Yes | Expiration timestamp |

**Named route**: `api.v1.public.previews.posts`

**Response** `200`: Same as `GET /posts/{slug}`.

**Errors**: `403` if signature is invalid or expired. `404` if not a post.

---

### GET /previews/pages/{id}

Returns a page for preview. **Requires a valid signed URL**.

**Parameters**: Same as preview posts above.

**Named route**: `api.v1.public.previews.pages`

**Response** `200`: Same as `GET /pages/{slug}`.

**Errors**: `403` if signature is invalid or expired. `404` if not a page.

---

### POST /visitors

Records a visitor page view event.

**Parameters**:
| Name | In | Type | Required | Description |
|------|-----|------|----------|-------------|
| `path` | body | string | Yes | Page path visited (max 255 chars) |
| `referer` | body | string | No | Referrer URL (max 255 chars) |
| `X-Visitor-IP` | header | string | No | Browser address forwarded by the signing proxy; must be a valid IPv4/IPv6 literal, ignored otherwise |
| `X-Visitor-UA` | header | string | No | Browser user agent forwarded by the signing proxy; falls back to the request `User-Agent` |

**Rate Limit**: 10 requests per minute.

**Response** `202`:
```json
{ "status": "recorded" }
```

Known bot/crawler user agents are filtered and answered with `202`:
```json
{ "status": "ignored" }
```

**Notes**: Timestamps are captured server-side. The IP address is stored as a keyed-HMAC pseudonym, the user agent as a coarse family, and the session hash is likewise a keyed HMAC (not plain SHA-256). Referer query strings are stripped before storage. Because the request arrives from the signing frontend, the forwarded identity headers decide who the visit belongs to; without them every proxied visit shares one server address and one empty user agent. The `total` statistic never decreases — it is the larger of the live distinct count and the stored high-water mark, so the daily retention purge cannot reset it.

---

## Common Response Codes

| Code | Meaning |
|------|---------|
| `200` | Success |
| `202` | Accepted (visitor tracking) |
| `403` | Forbidden (invalid preview signature) |
| `404` | Resource not found |
| `422` | Validation error |
| `429` | Rate limit exceeded |

## Pagination Format

Paginated endpoints return Laravel's standard JSON structure:

```json
{
  "current_page": 1,
  "data": [ ... ],
  "first_page_url": "...",
  "from": 1,
  "last_page": 5,
  "last_page_url": "...",
  "links": [ ... ],
  "next_page_url": "...",
  "path": "...",
  "per_page": 9,
  "prev_page_url": null,
  "to": 9,
  "total": 42
}
```
