# CMS Frontend Implementation Plan

**Branch:** `feature/cms-frontend`
**Date:** 2026-04-02
**Status:** In Progress
**Decisions:** Sanctum SPA Auth | Shadcn/ui + Radix | Parallel execution

## Goal

Add CMS admin functionality to the Next.js frontend: login, dashboard, content management, menu management, and homepage redesign. Currently all admin is handled by Filament at `/admin`. This plan brings admin capabilities to the public frontend.

---

## Architecture Decisions

### Auth Strategy: Laravel Sanctum SPA Authentication

**Why:** The backend uses session-based auth only. The Next.js frontend runs on a different port (3000 vs 8000). Sanctum's SPA authentication provides cookie-based session auth that works across origins with proper CORS.

**Key points:**
- Install `laravel/sanctum` in backend
- Cookie-based authentication (not API tokens)
- CSRF protection via Sanctum's cookie endpoint
- Sessions shared between Filament admin and API
- Two existing roles: `admin_it` (full access), `staff_humas` (content only)

### Frontend Auth Pattern

- Next.js middleware protects `/cms/*` routes
- Server-side session check via cookie forwarding
- Client-side auth context for UI state
- No JWT — use Sanctum's cookie-based sessions

### Route Structure

```
frontend/src/app/
├── (public)/          # Existing public site (unchanged)
└── (cms)/             # New CMS admin group
    ├── login/         # Login page (unauthenticated)
    └── dashboard/     # Authenticated CMS pages
        ├── page.tsx              # Dashboard overview
        ├── posts/                # Post management
        ├── pages/                # Page management
        ├── gallery/              # Gallery management
        ├── applications/         # Application management
        ├── menus/                # Menu management
        ├── users/                # User management (admin_it only)
        ├── surveys/              # Survey management
        ├── statistics/           # Case statistics
        ├── audit-logs/           # Audit log viewer
        └── settings/             # Site settings
```

---

## Phase 1: Backend API Auth Foundation

**Goal:** Install Sanctum, create auth endpoints, establish admin API pattern.

### 1.1 Install and Configure Sanctum

**Files to create/modify:**
- `backend/composer.json` — add `laravel/sanctum`
- `backend/config/sanctum.php` — configure stateful domains
- `backend/config/cors.php` — add CMS frontend origin, allow credentials
- `backend/bootstrap/app.php` — register Sanctum middleware
- `backend/.env.example` — add `SANCTUM_STATEFUL_DOMAINS`, `SESSION_DOMAIN`

**Tasks:**
- [ ] `composer require laravel/sanctum`
- [ ] Publish Sanctum config
- [ ] Configure stateful domains (`localhost:3000` for dev)
- [ ] Add CORS credentials support
- [ ] Ensure `EnsureFrontendRequestsAreStateful` middleware in API group
- [ ] Verify session cookie settings (`same_site`, `domain`)

### 1.2 Auth API Endpoints

**New routes in `backend/routes/api.php`:**

```
POST   /api/v1/auth/login       — Login with NIP + password
POST   /api/v1/auth/logout      — Logout (invalidate session)
GET    /api/v1/auth/user        — Get current authenticated user
GET    /api/v1/auth/check       — Check if session is valid
```

**New files:**
- `backend/app/Http/Controllers/Api/V1/Auth/LoginController.php`
- `backend/app/Http/Controllers/Api/V1/Auth/LogoutController.php`
- `backend/app/Http/Controllers/Api/V1/Auth/MeController.php`
- `backend/app/Http/Requests/Api/V1/Auth/LoginRequest.php`

**Auth flow:**
1. Frontend calls `GET /sanctum/csrf-cookie` → sets CSRF token cookie
2. Frontend calls `POST /api/v1/auth/login` with `{ nip, password }`
3. Backend authenticates, creates session, returns user + role
4. Subsequent requests include session cookie automatically
5. `GET /api/v1/auth/user` returns current user or 401

**Tasks:**
- [ ] Create `LoginController` with NIP-based auth
- [ ] Create `LoginRequest` form request validation
- [ ] Create `LogoutController` to invalidate session
- [ ] Create `MeController` to return current user
- [ ] Add auth routes with `auth:sanctum` middleware
- [ ] Update `last_login_at` on successful login
- [ ] Write feature tests for auth flow

### 1.3 Admin API Middleware

**New middleware:**
- `backend/app/Http/Middleware/RequireAdminRole.php` — check user role

**Tasks:**
- [ ] Create role-check middleware
- [ ] Register middleware in bootstrap/app.php
- [ ] Apply to admin API routes

### 1.4 Backend Tests

**New test files:**
- `backend/tests/Feature/Api/V1/Auth/LoginTest.php`
- `backend/tests/Feature/Api/V1/Auth/LogoutTest.php`
- `backend/tests/Feature/Api/V1/Auth/MeTest.php`

**Tasks:**
- [ ] Test successful login with NIP
- [ ] Test failed login (wrong credentials)
- [ ] Test login rate limiting
- [ ] Test logout invalidates session
- [ ] Test auth/user returns authenticated user
- [ ] Test auth/user returns 401 when unauthenticated
- [ ] Test role-based access restrictions

---

## Phase 2: Backend Admin CRUD API

**Goal:** Create admin API endpoints that mirror Filament resources.

### 2.1 Admin API Controller Pattern

**Base response format:**
```json
{
  "data": { ... },
  "message": "Success"
}
```

**Paginated list format:**
```json
{
  "data": [...],
  "meta": {
    "current_page": 1,
    "last_page": 5,
    "per_page": 15,
    "total": 45
  }
}
```

**Error format:**
```json
{
  "message": "Validation error",
  "errors": {
    "field": ["Error message"]
  }
}
```

### 2.2 Dashboard Stats API

**Endpoint:** `GET /api/v1/admin/dashboard/stats`

**Returns:**
- Total posts by status (draft, published, scheduled)
- Total pages
- Recent posts (last 5)
- Total gallery items
- Total applications
- Visitor stats summary (from VisitorStat model)

**Files:**
- `backend/app/Http/Controllers/Api/V1/Admin/DashboardController.php`

### 2.3 Posts Admin API

**Endpoints:**
```
GET    /api/v1/admin/posts              — List (paginated, filterable)
POST   /api/v1/admin/posts              — Create
GET    /api/v1/admin/posts/{post}       — Show single
PUT    /api/v1/admin/posts/{post}       — Update
DELETE /api/v1/admin/posts/{post}       — Delete
POST   /api/v1/admin/posts/{post}/media — Upload media
```

**Files:**
- `backend/app/Http/Controllers/Api/V1/Admin/PostController.php`
- `backend/app/Http/Requests/Api/V1/Admin/StorePostRequest.php`
- `backend/app/Http/Requests/Api/V1/Admin/UpdatePostRequest.php`
- `backend/app/Http/Resources/Api/V1/Admin/PostResource.php`

**Filters:** status, type_category, search (title), date range, author

### 2.4 Pages Admin API

**Reuses Post model with `post_type = 'page'`:**

```
GET    /api/v1/admin/pages              — List
POST   /api/v1/admin/pages              — Create
GET    /api/v1/admin/pages/{post}       — Show
PUT    /api/v1/admin/pages/{post}       — Update
DELETE /api/v1/admin/pages/{post}       — Delete
```

**Files:**
- `backend/app/Http/Controllers/Api/V1/Admin/PageController.php`
- `backend/app/Http/Requests/Api/V1/Admin/StorePageRequest.php`
- `backend/app/Http/Resources/Api/V1/Admin/PageResource.php`

### 2.5 Gallery Admin API

```
GET    /api/v1/admin/gallery              — List
POST   /api/v1/admin/gallery              — Create (with file upload)
GET    /api/v1/admin/gallery/{item}       — Show
PUT    /api/v1/admin/gallery/{item}       — Update
DELETE /api/v1/admin/gallery/{item}       — Delete
```

**Files:**
- `backend/app/Http/Controllers/Api/V1/Admin/GalleryController.php`
- `backend/app/Http/Requests/Api/V1/Admin/StoreGalleryItemRequest.php`
- `backend/app/Http/Resources/Api/V1/Admin/GalleryItemResource.php`

### 2.6 Menus Admin API

```
GET    /api/v1/admin/menus              — List (hierarchical tree)
POST   /api/v1/admin/menus              — Create
GET    /api/v1/admin/menus/{menu}       — Show
PUT    /api/v1/admin/menus/{menu}       — Update
DELETE /api/v1/admin/menus/{menu}       — Delete
PUT    /api/v1/admin/menus/reorder      — Bulk reorder
```

**Files:**
- `backend/app/Http/Controllers/Api/V1/Admin/MenuController.php`
- `backend/app/Http/Requests/Api/V1/Admin/StoreMenuRequest.php`
- `backend/app/Http/Resources/Api/V1/Admin/MenuResource.php`

### 2.7 Remaining Resources

Same CRUD pattern for:
- **Applications** — `GET/POST/PUT/DELETE /api/v1/admin/applications`
- **Surveys** — `GET/POST/PUT/DELETE /api/v1/admin/surveys`
- **Case Statistics** — `GET/POST/PUT/DELETE /api/v1/admin/case-statistics`
- **Users** — `GET/POST/PUT /api/v1/admin/users` (admin_it only)
- **Audit Logs** — `GET /api/v1/admin/audit-logs` (read-only)
- **Settings** — `GET/PUT /api/v1/admin/settings` (admin_it only)

### 2.8 File Upload Handling

**Approach:** Standard Laravel file upload to `storage/app/public/`

**Endpoints:**
```
POST /api/v1/admin/media/upload  — Upload file, return path
```

**Tasks:**
- [ ] Create `MediaUploadController`
- [ ] Validate file types (images, documents)
- [ ] Return storage path and URL

### 2.9 Phase 2 Tests

- [ ] Test each CRUD endpoint (list, create, show, update, delete)
- [ ] Test authorization (role restrictions)
- [ ] Test validation (required fields, formats)
- [ ] Test pagination and filters
- [ ] Test file uploads

---

## Phase 3: Frontend Auth Infrastructure

**Goal:** Build auth layer on the frontend — login page, session management, route protection.

### 3.1 API Client Extension

**New file:** `frontend/src/lib/cms-admin-client.ts`

- Extends the fetch pattern from `cms-client.ts`
- Includes credential forwarding (`credentials: 'include'`)
- CSRF token management
- 401 handling (redirect to login)
- Base URL: `http://localhost:8000/api/v1/admin`

### 3.2 TypeScript Auth Types

**New types in `cms-types.ts` or new `cms-admin-types.ts`:**

```typescript
// Auth types
interface AuthUser {
  id: number;
  nip: string;
  name: string;
  role: 'admin_it' | 'staff_humas';
  last_login_at: string | null;
}

interface LoginRequest {
  nip: string;
  password: string;
}

interface AuthState {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
}
```

### 3.3 Auth Context and Provider

**New files:**
- `frontend/src/contexts/auth-context.tsx` — React context for auth state
- `frontend/src/hooks/use-auth.ts` — Hook to access auth state

**Features:**
- Check session on mount (call `/auth/user`)
- Login/logout methods
- Role-based helper (`isAdminIt()`, `canManageContent()`)
- Loading state management

### 3.4 Login Page

**New file:** `frontend/src/app/(cms)/login/page.tsx`

- NIP + password form
- Error message display
- Redirect to dashboard on success
- Redirect away if already authenticated
- Client component (`'use client'`)

### 3.5 Route Protection Middleware

**New file:** `frontend/src/middleware.ts`

- Match `/cms/dashboard/*` routes
- Check for session cookie
- Redirect to `/cms/login` if not authenticated
- Skip for `/cms/login` route

### 3.6 CMS Layout Shell

**New files:**
- `frontend/src/app/(cms)/layout.tsx` — CMS layout wrapper
- `frontend/src/app/(cms)/dashboard/layout.tsx` — Dashboard layout with sidebar
- `frontend/src/components/cms/` — CMS-specific components

**Dashboard layout includes:**
- Sidebar navigation (role-aware)
- Header with user info and logout
- Breadcrumbs
- Responsive design

### 3.7 Phase 3 Tests

- [ ] Test login flow (success/failure)
- [ ] Test auth context provider
- [ ] Test middleware redirect behavior
- [ ] Test logout flow

---

## Phase 4: Frontend Dashboard and Content Management

**Goal:** Build the CMS admin UI screens.

### 4.1 Dashboard Overview Page

**File:** `frontend/src/app/(cms)/dashboard/page.tsx`

**Displays:**
- Quick stats cards (posts, pages, gallery items count)
- Recent posts list
- Quick action buttons (New Post, New Page, etc.)
- Visitor summary chart (reuse Recharts)

### 4.2 Posts Management

**Files:**
- `frontend/src/app/(cms)/dashboard/posts/page.tsx` — List view
- `frontend/src/app/(cms)/dashboard/posts/new/page.tsx` — Create
- `frontend/src/app/(cms)/dashboard/posts/[id]/edit/page.tsx` — Edit

**List view features:**
- Paginated table with status badges
- Search by title
- Filter by status and category
- Bulk actions (publish, delete)
- Click to edit

**Editor features:**
- Title, slug (auto-generated), excerpt
- Rich text content editor (consider Tiptap or similar)
- Featured image upload
- Media gallery (repeater)
- SEO fields (title, description)
- Status and scheduling
- Preview button

### 4.3 Pages Management

**Files:**
- `frontend/src/app/(cms)/dashboard/pages/page.tsx` — List
- `frontend/src/app/(cms)/dashboard/pages/new/page.tsx` — Create
- `frontend/src/app/(cms)/dashboard/pages/[id]/edit/page.tsx` — Edit

**Simpler than posts** — no category, no media repeater.

### 4.4 Gallery Management

**Files:**
- `frontend/src/app/(cms)/dashboard/gallery/page.tsx`
- `frontend/src/app/(cms)/dashboard/gallery/new/page.tsx`
- `frontend/src/app/(cms)/dashboard/gallery/[id]/edit/page.tsx`

**Features:**
- Grid view of gallery items
- Drag-and-drop reordering
- Image/video upload
- Thumbnail management

### 4.5 Menu Management

**File:** `frontend/src/app/(cms)/dashboard/menus/page.tsx`

**Features:**
- Hierarchical tree view (drag to reorder/nest)
- Add/edit/delete menu items
- Link type selector (route, page, post, external)
- Header/footer location toggle
- Live preview of menu structure

### 4.6 Remaining Admin Screens

Same CRUD pattern for:
- **Applications** — List + create/edit forms
- **Surveys** — List + create/edit forms
- **Case Statistics** — List + create/edit forms
- **Users** — List + create/edit (admin_it only)
- **Audit Logs** — Read-only list with filters
- **Settings** — Tabbed form matching Filament's 5-tab layout

### 4.7 Shared CMS Components

**Directory:** `frontend/src/components/cms/`

- `DataTable` — Reusable paginated table with sort/filter
- `FormInput` — Styled form fields
- `StatusBadge` — Draft/Published/Scheduled badges
- `MediaUploader` — File upload with preview
- `RichTextEditor` — WYSIWYG editor wrapper
- `ConfirmDialog` — Delete confirmation
- `Pagination` — Page navigation
- `SearchInput` — Debounced search
- `Sidebar` — Navigation sidebar
- `Breadcrumb` — Breadcrumb trail

### 4.8 Phase 4 Tests

- [ ] Test each admin page renders
- [ ] Test CRUD flows for posts
- [ ] Test menu hierarchical operations
- [ ] Test role-based visibility
- [ ] Test file upload flow

---

## Phase 5: Homepage Redesign

**Goal:** Redesign the public homepage with fresh layout and improved UX.

### 5.1 Design Decisions (User Input Needed)

- Visual style direction (modern/minimal/governmental)
- Hero section approach (video/image/slider)
- Content sections to feature
- Mobile-first priorities

### 5.2 Implementation Areas

- **Hero Section** — Updated hero with better CTA
- **Content Grid** — Better card layout for news/announcements
- **Quick Access** — Prominent links to key services
- **Statistics Widget** — Case statistics display
- **Gallery Preview** — Latest gallery items showcase
- **Footer Redesign** — Improved footer layout

### 5.3 Files to Modify

- `frontend/src/app/(public)/page.tsx` — Homepage data fetching
- `frontend/src/components/public-pages.tsx` — HomeScreen component
- `frontend/src/lib/cms-mappers.ts` — Homepage data mapping
- `frontend/src/lib/cms-types.ts` — Any new view model types
- `frontend/src/app/globals.css` — New styles

### 5.4 Phase 5 Tests

- [ ] Homepage renders without errors
- [ ] All sections display with real data
- [ ] Fallbacks work when API data is missing
- [ ] Mobile responsive layout verified

---

## Implementation Order

```
Phase 1 (Backend Auth)     ████████░░░░░░░░░░░░  Backend foundation
Phase 2 (Admin API)        ░░░░░░░░████████░░░░  Backend CRUD
Phase 3 (Frontend Auth)    ░░░░░░░░░░░░░░░████  Frontend auth layer
Phase 4 (CMS Screens)      ░░░░░░░░░░░░░░░░░░██  Frontend admin UI
Phase 5 (Homepage)         ░░░░░░░░░░░░░░░░░░░░  Homepage redesign
```

**Recommended execution:**
1. Phases 1 + 2 can be parallelized (auth + CRUD endpoints)
2. Phase 3 depends on Phase 1
3. Phase 4 depends on Phases 2 + 3
4. Phase 5 is independent — can start anytime

---

## Dependencies to Add

### Backend
- `laravel/sanctum` — API authentication

### Frontend
- Consider: Rich text editor (`@tiptap/react` or `react-quill`)
- Consider: Drag-and-drop (`@dnd-kit/core` for menu ordering)
- Consider: Toast notifications (`sonner` or `react-hot-toast`)
- Consider: Form validation (`zod` + `react-hook-form`)

### Existing (no new installs needed)
- `dompurify` — HTML sanitization (already installed)
- `recharts` — Charts for dashboard (already installed)

---

## Risk Assessment

| Risk | Impact | Mitigation |
|------|--------|------------|
| CORS/cookie issues in dev | High | Test auth flow early, configure `.env` carefully |
| Rich text editor complexity | Medium | Start with simple textarea, upgrade later |
| File upload edge cases | Medium | Follow Laravel conventions, validate server-side |
| Mobile responsiveness | Medium | Design mobile-first for CMS screens |
| Performance with large datasets | Low | Implement pagination from day one |

---

## Success Criteria

1. Admin can login via NIP and password on the frontend
2. Dashboard shows meaningful stats and recent activity
3. Posts/Pages can be fully managed (CRUD) from frontend
4. Menus can be managed with hierarchical drag-and-drop
5. Role-based access works (admin_it vs staff_humas)
6. All changes are tested (backend feature tests + frontend component tests)
7. Homepage has updated design
8. Existing public site functionality remains unchanged
