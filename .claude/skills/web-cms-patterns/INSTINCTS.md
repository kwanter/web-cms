---
id: web-cms-commit-convention
trigger: "when writing a commit message"
confidence: 0.92
domain: git
source: local-repo-analysis
analyzed_commits: 200
---

# Use scoped conventional commits

## Action
Prefix commit messages with `feat(module):`, `fix(module):`, `chore(deps):`, `chore(console):`, `docs:`, `refactor(module):`, `refactor(cms):`

## Evidence
- Analyzed 200 commits — ~95% follow scoped conventional format
- `feat(media):`, `feat(files):`, `feat(collections):`, `feat(editor):`, `fix(tests):`, `chore(deps):`, `refactor(cms):` all observed
- Module scope always lowercase kebab

## When
Apply to any code change commit in this repo.

---
id: web-cms-backend-structure
trigger: "when adding backend Laravel code"
confidence: 0.88
domain: backend
source: local-repo-analysis
analyzed_commits: 200
---

# Follow Laravel module structure

## Action
For new features: create migration + model + policy + form requests + controller + routes + tests together. Never create bare controllers.

## Evidence
- Every feature follows: migration → model → policy → form requests → controller → routes → test
- Form requests for validation, policies for auth
- API resources for JSON transformation
- Test files mirror controller path: `tests/Feature/Api/V1/Admin/[Resource]Test.php`

## When
Adding any backend feature to this CMS.

---
id: web-cms-frontend-structure
trigger: "when adding frontend Next.js/React code"
confidence: 0.88
domain: frontend
source: local-repo-analysis
analyzed_commits: 200
---

# Follow CMS component conventions

## Action
1. Add TypeScript types to `lib/cms-types.ts` or `lib/cms-admin-types.ts`
2. Add API client functions to `lib/cms-admin-client.ts` or `lib/cms-client.ts`
3. Add mappers to `lib/cms-mappers.ts` if API → component mapping needed
4. Create components in `components/cms/` (kebab-case.tsx)
5. Create pages in `app/(cms)/dashboard/[resource]/`
6. Co-locate tests: `Component.tsx` → `Component.test.tsx`

## Evidence
- Consistent file organization across 50+ frontend feature commits
- API client functions grouped by resource, not by HTTP method
- CMS components in `components/cms/`, shadcn primitives in `components/ui/`

## When
Adding any frontend CMS feature.

---
id: web-cms-api-routing
trigger: "when adding API endpoints"
confidence: 0.90
domain: api
source: local-repo-analysis
analyzed_commits: 200
---

# Follow API routing conventions

## Action
- Public read-only: `/api/v1/public/[resource]`
- Admin-only: `/api/v1/admin/[resource]`
- Form Request validation before controller logic
- Register Policies in `AuthServiceProvider`

## Evidence
- Consistent URL structure across all 14 admin + 14 public controllers
- Every controller action has a corresponding Form Request
- Every model with authorization has a Policy

## When
Adding any new API endpoint.

---
id: web-cms-media-tracking
trigger: "when adding media/file features"
confidence: 0.85
domain: backend
source: local-repo-analysis
analyzed_commits: 200
---

# Use soft deletes + usage tracking for media

## Action
Media files get: soft deletes, pivot usage tracking (which posts reference them), and metadata columns. Don't delete media files — track usage first.

## Evidence
- `media_files` table has soft deletes, metadata (name, size, type, dimensions), and usage tracking
- `collection_media` pivot table for collections
- `post_media` pivot for gallery sync
- All media controllers implement trash/restore/forceDelete

## When
Adding any media or file management feature.
