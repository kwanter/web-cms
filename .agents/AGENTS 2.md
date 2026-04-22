## AtlasMemory — AI Agent Protocol (MANDATORY)

> **This project is indexed by AtlasMemory.** You have access to proof-backed codebase memory.
> Follow these rules strictly — they exist to prevent hallucination and context waste.

### Project Snapshot
- **web-cms**
- **AI Readiness:** 86/100
- **614 files** | 1830 symbols | 8735 evidence anchors
- **Stack:** php (402), TypeScript (206), JavaScript (6)

#### Architecture
```
.kilo/worktrees                217 files → BackupDatabase, handle, backupSqlite
backend/app                    177 files → SyncPostGalleryAction, execute, BackupDatabase
frontend/src                   148 files → POST, transformPastedHTML, useRotatingIndex
backend/database                38 files → ApplicationFactory, definition, CaseStatisticFactory
backend/config                  13 files
backend/bootstrap                7 files
backend/resources                4 files
backend/routes                   3 files
```

#### Key Files
- `frontend/src/lib/cms-types.ts` — Cms types: exports MenuItem, QuickLink, DetailItem +48 more (51 types)
- `.kilo/worktrees/fantasy-pantry/frontend/src/lib/cms-types.ts` — Cms types: exports MenuItem, QuickLink, DetailItem +44 more (47 types)
- `.kilo/worktrees/fantasy-pantry/frontend/src/data/site-content.ts` — Site content: exports MenuItem, QuickLink, DetailItem +41 more (6 types, 38 c...
- `.kilo/worktrees/fantasy-pantry/frontend/src/lib/cms-mappers.ts` — Cms mappers: exports quickLinkFallbackImages, galleryFallbackImages, getStrin...
- `frontend/src/lib/cms-mappers.ts` — Cms mappers: exports quickLinkFallbackImages, galleryFallbackImages, getStrin...
- `frontend/src/lib/cms-admin-client.ts` — Cms admin client: exports resolveAdminApiBaseUrl, resolveBackendBaseUrl, ensu...
- `frontend/src/lib/cms-admin-types.ts` — Cms admin types: exports UserRole, AuthUser, LoginRequest +29 more (32 types)
- `.kilo/worktrees/fantasy-pantry/backend/app/Services/Scan/ConfigurationValidator.php` — Configuration validator: exports ConfigurationValidator, __construct, validat...

### MUST DO:
1. **Start every session** with `handshake` to get project brief, memory, and risk map
2. **Before reading files**, call `search_repo` or `build_context` first — AtlasMemory already knows what each file does
3. **Never guess** about code structure — use `search_repo` to find the right files
4. **After making changes**, call `log_decision(files, summary, why, type)` to record what you did and why
5. **For complex tasks**, use `build_context(mode="task", objective="...")` to get proof-backed context within token budget
6. **Check impact** before modifying shared code — use `analyze_impact(symbol_name)` to see who depends on it
7. **Record constraints** with `remember(type="constraint", text="...")` so future sessions don't repeat mistakes
8. **Enrich files** when AI Readiness is below 80%:
   - **First choice:** call `enrich_files(limit=100)` — uses CLI backend automatically
   - **No CLI?** You can enrich manually: read a file, then call `upsert_file_card` with semantic tags and purpose
   - **After changes:** use `refresh_cards_for_changed_files` to find stale cards, then update them
   - High enrichment = dramatically better search quality for all future sessions

### MUST NOT:
- Do NOT read files one-by-one with grep/cat when `search_repo` can find them instantly
- Do NOT guess file purposes — every file has an evidence-backed card accessible via AtlasMemory
- Do NOT ignore drift warnings — if AtlasMemory reports DRIFT, re-index before proceeding
- Do NOT skip `log_decision` after changes — future agents lose context without it
- Do NOT leave enrichment at 0% — this severely degrades search quality for future sessions

### Quick Reference:
| Need | Tool | Example |
|------|------|---------|
| Find files | `search_repo` | `search_repo("authentication middleware")` |
| Get context | `build_context` | `build_context(mode="task", objective="fix login bug")` |
| Check impact | `analyze_impact` | `analyze_impact(symbol_name="handleLogin")` |
| Prove claims | `prove` | `prove(claims="handleLogin validates credentials")` |
| Record work | `log_decision` | `log_decision(files=["src/auth.ts"], summary="...", why="...", type="fix")` |
| Remember | `remember` | `remember(type="constraint", text="Do not modify legacy API")` |
| Enrich files | `enrich_files` | `enrich_files(limit=10)` or manually via `upsert_file_card` |

# web-cms

## Architecture Overview
- `.kilo/worktrees/` contains 217 files — key exports: BackupDatabase, handle, backupSqlite
- `backend/app/` contains 177 files — key exports: SyncPostGalleryAction, execute, BackupDatabase
- `frontend/src/` contains 148 files — key exports: POST, transformPastedHTML, useRotatingIndex
- `backend/database/` contains 38 files — key exports: ApplicationFactory, definition, CaseStatisticFactory
- `backend/config/` contains 13 files
- `backend/bootstrap/` contains 7 files
- `backend/resources/` contains 4 files
- `backend/routes/` contains 3 files
- `frontend/` contains 3 files — key exports: nextConfig
- `backend/` contains 2 files
- `backend/public/` contains 1 files
- `frontend/scripts/` contains 1 files — key exports: ScanOptions, ScanSummary, ScanReport

## Key Files to Reference
- `frontend/src/lib/cms-types.ts`: Cms types: exports MenuItem, QuickLink, DetailItem +48 more (51 types)
- `.kilo/worktrees/fantasy-pantry/frontend/src/lib/cms-types.ts`: Cms types: exports MenuItem, QuickLink, DetailItem +44 more (47 types)
- `.kilo/worktrees/fantasy-pantry/frontend/src/data/site-content.ts`: Site content: exports MenuItem, QuickLink, DetailItem +41 more (6 types, 38 c...
- `.kilo/worktrees/fantasy-pantry/frontend/src/lib/cms-mappers.ts`: Cms mappers: exports quickLinkFallbackImages, galleryFallbackImages, getStrin...
- `frontend/src/lib/cms-mappers.ts`: Cms mappers: exports quickLinkFallbackImages, galleryFallbackImages, getStrin...
- `frontend/src/lib/cms-admin-client.ts`: Cms admin client: exports resolveAdminApiBaseUrl, resolveBackendBaseUrl, ensu...
- `frontend/src/lib/cms-admin-types.ts`: Cms admin types: exports UserRole, AuthUser, LoginRequest +29 more (32 types)
- `.kilo/worktrees/fantasy-pantry/backend/app/Services/Scan/ConfigurationValidator.php`: Configuration validator: exports ConfigurationValidator, __construct, validat...
- `backend/app/Services/Scan/ConfigurationValidator.php`: Configuration validator: exports ConfigurationValidator, __construct, validat...
- `.kilo/worktrees/fantasy-pantry/backend/app/Services/Scan/SecurityAuditService.php`: Security audit service: exports SecurityAuditService, audit, scanForHardcoded...

## Technology
php (402), TypeScript (206), JavaScript (6)

## Project Conventions
- GitHub Actions CI/CD
- AtlasMemory indexed (.atlas/atlas.db)

---
*Auto-generated by AtlasMemory. Re-run `atlasmemory generate --format antigravity` to update.*