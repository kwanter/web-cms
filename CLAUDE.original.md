# CLAUDE.md

**Quick-start guide — complete details in linked docs**

---

## Project Overview

**Tech Stack**:
- Backend: Laravel 12 + Filament v4 + Sanctum SPA auth, PHP 8.2
- Frontend: Next.js 16 + React 19 + TypeScript + Tailwind CSS v4 + shadcn/ui
- Database: SQLite (local) / MySQL (prod)
- API: REST, public (read-only) + admin (Sanctum + role guard)

**API Base**: `http://localhost:8000/api/v1`
**Admin**: Filament at `/admin`, NIP-based login

---

## Session Start Protocol

**MANDATORY** at start of each session (in order):

```bash
# 1. Mem0 bootstrap — load relevant context (~200 tokens)
mem0.search memories: "web-cms current feature auth frontend backend"

# 2. Read essential docs (~800 tokens — 2 min)
✓ .claude/COMMON_MISTAKES.md      # ⚠️ CRITICAL — Read FIRST
✓ .claude/QUICK_START.md          # Essential commands
✓ .claude/ARCHITECTURE_MAP.md     # File locations

# 3. Check graph stats (zero tokens if up-to-date)
code-review-graph list_graph_stats
```

**At task completion:**
- Save Mem0 observation: key decisions, bugs fixed, patterns discovered
- Create completion doc in `.claude/completions/YYYY-MM-DD-task-name.md`
- Use template: `.claude/templates/completion-template.md`

---

## MCP-First Workflow

**Codebase exploration** (always use these before Grep/Glob):
- `code-review-graph semantic_search_nodes` — find functions/classes by name
- `code-review-graph query_graph` — trace callers, callees, imports
- `code-review-graph get_impact_radius` — understand blast radius before changes
- `code-review-graph detect_changes` — review code with risk scoring

**Documentation** (use instead of WebSearch for library docs):
- `context7` — Laravel, Next.js, TypeScript, Tailwind, shadcn/ui, Filament
- `mem0 search_memories` — past decisions and bugs (search before asking)

**Context management**:
- `context7 ctx_batch_execute` — run multiple commands + auto-index output
- `context7 ctx_search` — search indexed content (~50 tokens/result vs 200+ raw)
- Compress natural language files: `/caveman:compress <filepath>`

---

## Quick Start Commands

```bash
# Backend
php artisan serve
php artisan test
php artisan migrate:fresh --seed
php artisan optimize:clear

# Frontend
bun run dev    # localhost:3000
bun run test
bun run lint
bun run build

# DB reset
php artisan migrate:fresh --seed
```

---

## Critical Rules

- **MCP first**: graph tools before Grep/Glob for code exploration
- **Mem0 at start**: bootstrap context before reading anything
- **Compress docs**: natural language files get token-bombed — compress early
- **Verify before commit**: lint + tests + typecheck

---

**Last Updated**: 2026-04-25
**Optimized with**: [Claude Token Optimizer](https://github.com/nadimtuhin/claude-token-optimizer)