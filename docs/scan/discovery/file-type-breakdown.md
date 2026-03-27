# File Type Breakdown

**Generated:** 2026-03-27

## Backend Files by Extension

| Extension | Count | Category |
|-----------|-------|----------|
| php | 13,308 | Code |
| svg | 1,332 | Assets |
| md | 402 | Documentation |
| json | 390 | Data/Config |
| css | 238 | Styling |
| js | 146 | Code |
| stub | 128 | Templates |
| rst | 37 | Documentation |
| xsd | 24 | Schema |
| yml | 21 | Config |
| gitignore | 20 | Git |
| dist | 20 | Distribution |
| txt | 15 | Text |
| woff2 | 14 | Fonts |
| DS_Store | 13 | macOS |
| tpl | 12 | Templates |
| xml | 6 | Data |
| ini | 6 | Config |
| conf | 6 | Config |
| png | 5 | Images |
| neon | 5 | Config |
| lock | 5 | Dependency |
| inc | 4 | Includes |
| gitkeep | 4 | Git |
| gitattributes | 4 | Git |
| sqlite | 3 | Database |
| editorconfig | 3 | Config |
| sh | 2 | Scripts |
| map | 2 | Source Maps |
| jpg | 2 | Images |

### Backend Summary
- **Total tracked file types:** 28
- **Primary language:** PHP (~13,308 files)
- **Documentation:** ~439 files (md + rst)
- **Configuration:** ~50 files (json, yml, ini, conf, neon)

---

## Frontend Files by Extension

| Extension | Count | Category |
|-----------|-------|----------|
| js | 15,478 | Code (Dependencies) |
| ts | 5,048 | TypeScript |
| map | 3,441 | Source Maps |
| json | 1,351 | Data/Config |
| md | 757 | Documentation |
| mjs | 751 | ES Modules |
| mts | 583 | TypeScript Modules |
| cjs | 297 | CommonJS |
| cts | 157 | TypeScript CommonJS |
| rsc | 133 | React Server Components |
| yml | 118 | Config |
| eslintrc | 110 | ESLint Config |
| nycrc | 98 | NYC Coverage Config |
| tsx | 71 | TypeScript React |
| editorconfig | 46 | Config |
| txt | 45 | Text |
| flow | 38 | Flow Type |
| html | 27 | Markup |
| jst | 25 | Templates |
| woff2 | 24 | Fonts |
| tsbuildinfo | 17 | TypeScript Build |
| meta | 17 | Metadata |
| DS_Store | 10 | macOS |
| h | 8 | Headers |
| cc | 7 | C++ |
| node | 6 | Node Binary |
| markdown | 6 | Documentation |
| css | 6 | Styling |
| xml | 5 | Data |
| jpg | 5 | Images |

### Frontend Summary
- **Total tracked file types:** 29
- **Primary language:** TypeScript (~5,048 .ts + 71 .tsx = 5,119 files)
- **Dependencies:** Heavy JS footprint (15,478 files in node_modules)
- **Configuration:** ~320 files (json, yml, eslintrc, etc.)

---

## Comparative Analysis

| Metric | Backend | Frontend |
|--------|---------|----------|
| Primary Code | PHP | TypeScript |
| Code Files | ~13,500 | ~5,100 |
| Config Files | ~50 | ~320 |
| Documentation | ~439 | ~763 |
| Asset Files | ~1,400 | ~40 |

**Observations:**
- Backend is **PHP-dominant** with significant Filament/Laravel assets
- Frontend has **heavier dependency tree** (more JS files from node_modules)
- Frontend uses **modern TypeScript/React** patterns with App Router
- Both have comprehensive **test coverage** (backend: PHPUnit, frontend: Vitest)
