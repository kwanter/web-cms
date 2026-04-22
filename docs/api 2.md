# Public API Documentation

**Base URL**: `/api/v1/public`
**Auth**: None (public endpoints). Preview routes require signed URLs.
**Rate Limiting**: All endpoints are throttled (default 60 req/min per IP). Stricter limits apply to `/search` (30/min) and `/visitors` (10/min).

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
    "innovation_banners": [ ... ],
    "survey_links": [ { "survey_type": "skm", "period": "2026-Q1", "score": 91.2, ... } ],
    "announcements": [ ... ],
    "achievements": [ ... ]
  },
  "statistics": { "highlights": [ { "period": "2026-03", "case_type": "pidana", "classification": "...", "count": 148 } ] },
  "gallery": [ { "title": "...", "file_path": "...", "media_type": "image" } ],
  "surveys": [ ... ],
  "visitor_stats": { "total": 1000, "today": 50, "week": 300, "month": 900 },
  "integrations": {
    "rss_items": [ { "title": "...", "link_url": "...", "summary": "...", ... } ],
    "youtube_items": [ { "title": "...", "watch_url": "...", "embed_url": "...", ... } ],
    "sipp_items": [ { "hearing_date": "2026-03-29", "case_number": "...", "agenda": "...", ... } ]
  }
}
```

---

### GET /posts

Lists published posts with optional category filter.

**Parameters**:
| Name | In | Type | Required | Description |
|------|-----|------|----------|-------------|
| `category` | query | string | No | Filter by `type_category` (e.g. `berita`, `pengumuman`, `relaas`) |
| `page` | query | integer | No | Page number (default 1) |

**Response** `200`: Laravel paginated JSON. Each post includes `media` and `author` relations. 9 per page.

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
  "last_page": 5,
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

**Response** `200`: JSON array of Application objects.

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

**Response** `200`: JSON array of CaseStatistic objects.

```json
[
  { "id": 1, "period": "2026-03", "case_type": "pidana", "classification": "Perkara Masuk", "count": 148 }
]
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

Full-text search across posts, pages, and applications.

**Parameters**:
| Name | In | Type | Required | Description |
|------|-----|------|----------|-------------|
| `q` | query | string | Yes | Search query |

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
| `keyword` | query | string | No | Fuzzy search on case number, agenda, parties, courtroom |
| `date` | query | string | No | Filter by hearing date (YYYY-MM-DD) |
| `page` | query | integer | No | Page number (default 1) |

**Response** `200`: Laravel paginated JSON of SippSchedule records. 12 per page.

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

**Rate Limit**: 10 requests per minute.

**Response** `202`:
```json
{ "status": "recorded" }
```

**Notes**: IP address, user agent, and timestamp are captured server-side. Session hash is derived from `SHA-256(IP + User-Agent + path)`.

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
