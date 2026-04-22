# Hidden Configuration Files

**Generated:** 2026-03-27

## Root Directory (./)

| File | Purpose |
|------|---------|
| `.auto-claude-security.json` | Auto Claude security configuration |
| `.claude_settings.json` | Claude settings/preferences |
| `.DS_Store` | macOS folder metadata |
| `.gitignore` | Git ignore rules (root) |

---

## Backend Directory (backend/)

| File | Purpose |
|------|---------|
| `.DS_Store` | macOS folder metadata |
| `.editorconfig` | Editor configuration (indentation, encoding) |
| `.env` | Environment variables (local) |
| `.env.example` | Environment template (safe to commit) |
| `.gitattributes` | Git attributes (line endings, filters) |
| `.gitignore` | Git ignore rules (backend) |
| `.phpunit.result.cache` | PHPUnit test result cache |

---

## Frontend Directory (frontend/)

| File | Purpose |
|------|---------|
| `.DS_Store` | macOS folder metadata |
| `.env` | Environment variables (local) |
| `.env.example` | Environment template (safe to commit) |
| `.gitignore` | Git ignore rules (frontend) |

---

## Summary by Category

### Environment Files
| Location | Files |
|----------|-------|
| Root | - |
| Backend | `.env`, `.env.example` |
| Frontend | `.env`, `.env.example` |

### Git Configuration
| Location | Files |
|----------|-------|
| Root | `.gitignore` |
| Backend | `.gitignore`, `.gitattributes` |
| Frontend | `.gitignore` |

### Editor/IDE Configuration
| Location | Files |
|----------|-------|
| Backend | `.editorconfig` |

### Testing Configuration
| Location | Files |
|----------|-------|
| Backend | `.phpunit.result.cache` |

### Claude/AI Configuration
| Location | Files |
|----------|-------|
| Root | `.auto-claude-security.json`, `.claude_settings.json` |

### System Files (macOS)
| Location | Files |
|----------|-------|
| Root | `.DS_Store` |
| Backend | `.DS_Store` |
| Frontend | `.DS_Store` |

---

## Security Notes

**⚠️ Files that should NOT be committed to git:**
- `.env` (contains secrets, database credentials)
- `.phpunit.result.cache` (temporary test cache)
- `.DS_Store` (system metadata)
- Any `.local` or `.production` env files

**✅ Files that SHOULD be committed:**
- `.env.example` (template without secrets)
- `.gitignore` (version control rules)
- `.gitattributes` (line ending rules)
- `.editorconfig` (team coding standards)
