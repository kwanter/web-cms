---
name: plan-and-execute
description: Break down approved plans into tracked tasks and execute via agent/subagent delegation
version: 1.0.0
source: custom
---

# Plan-and-Execute Skill

## What This Skill Does

When given an approved plan artifact (`local://PLAN.md`), this skill:
1. Reads the plan and extracts structured tasks
2. Creates Tasks issues with clear intent, dependencies, and acceptance criteria
3. Decides which tasks need agents vs. subagents vs. direct execution
4. Executes in parallel where possible, tracks progress, reports completion

## When to Trigger

Trigger this skill when:
- User says "execute this plan", "go", "start", "run it"
- An approved plan is ready (`local://PLAN.md` or `local://<title>.md`)
- A multi-step task needs coordinated execution with tracking

Do NOT trigger for: one-off questions, trivial single-step changes, or when user just wants explanation.

---

## Execution Protocol

### Step 1: Read the Plan

```typescript
// Read plan from local://PLAN.md or local://<title>.md
read("local://RESPONSIVE_PAGINATION_BUTTONS.md")
```

Extract:
- **Objective**: What success looks like
- **Files to modify**: Exact paths, line ranges
- **Tasks**: Ordered steps with acceptance criteria
- **Verification steps**: How to confirm each step is done
- **Risks/fallbacks**: What could go wrong and how to recover

### Step 2: Classify Tasks

For each task step, classify:

| Type | Criteria | Execution Mode |
|---|---|---|
| **A — Agent** | Cross-file, multi-component, complex logic, risk of breaking shared code | Create Tasks issue → start_tasks with `issuer`/`worker` pipeline |
| **B — Subagent** | 3-5 specific files, isolated changes, clear acceptance | Task tool with `worker` agent, max 3-5 files |
| **C — Direct** | One-line fix, obvious change, no test dependency | Edit/write tool directly, verify with grep |

> **Rule**: Never assign project-wide scope to subagents. Fan out to clusters instead.

### Step 3: Dependency Analysis

Before creating issues, determine:
1. **Sequential dependencies**: B depends on A's output → A must finish first
2. **Parallel independence**: C and D don't touch same files → run simultaneously
3. **Shared resource conflict**: E and F both edit `globals.css` → must serialize or merge

Build a **task graph**:
```
[Root Plan]
├── Task 1 (C — Direct)
├── Task 2 (B — Subagent) → Task 4 (B — Subagent)
├── Task 3 (B — Subagent) [parallel with Task 4]
└── Task 5 (A — Agent) → needs verification pass
```

### Step 4: Create Tasks Issues

```typescript
// Create issues via Tasks tool
tasks("create", {
  title: "Add responsive media queries for schedule-pagination",
  description: `## What
Add mobile (<640px) and tablet (641-1024px) media queries to globals.css for .schedule-pagination.

## Files
frontend/src/app/globals.css line ~2287 (after .schedule-pagination__btn:hover)

## Acceptance
- Mobile: .schedule-pagination stacks vertically, info centered, buttons full-width 44px touch targets
- Tablet: row maintained with 40px min-height buttons
- Desktop: unchanged`,
  scope: "small",
  depends_on: [] // or ["task-id-1"] if sequential
})

tasks("create", { /* Task 2 */ })
tasks("create", { /* Task 3 */ })
// Wire depends_on via tasks update if discovered after creation
```

### Step 5: Execute

#### Mode A — Tasks with Issuer/Worker Pipeline
```typescript
// For complex tasks needing exploration + implementation
start_tasks() // Starts all ready tasks — issuer reads issue, spawns worker
```

#### Mode B — Subagent (Task tool)
```typescript
task({
  agent: "worker",
  tasks: [
    {
      id: "AddResponsiveSchedule",
      assignment: `## Target
frontend/src/app/globals.css lines ~2287 (after .schedule-pagination__btn:hover)

## Change
Insert mobile/tablet media queries per plan. Read the file first to find exact insertion point.

## Acceptance
grep finds "min-height: 44px" inside @media (max-width: 640px) for .schedule-pagination`,
      description: "Responsive schedule-pagination"
    }
  ]
})
```

#### Mode C — Direct Execution
```typescript
// For obvious one-liners or confirmed file changes
edit({ path: "frontend/src/app/globals.css", edits: [...] })
```

**Parallelize aggressively**: Test if B can run without A's output? If yes, run parallel.

### Step 6: Track & Verify

- Use `todo_write` for personal tracking if needed
- After each task: verify with grep/read that the change landed
- Log decisions via `mcp__atlasmemory_log_decision` for significant changes
- Report: what changed, files affected, commands run, remaining risks

---

## Decision Tree

```
Is the plan approved and ready?
└── No → Ask user to confirm or clarify
└── Yes → Continue

Are there >3 tasks?
└── No → Execute directly, no task system needed
└── Yes → Create Tasks issues, wire dependencies

Do tasks need agent-level exploration (unclear file paths, complex logic)?
└── Yes → Use start_tasks with issuer/worker pipeline
└── No → Use subagents for parallel execution where tasks are file-scoped

Can tasks run in parallel?
└── Yes → Fan out to subagent cluster
└── No → Run sequentially, report progress between stages
```

---

## Common Patterns

### Pattern 1: CSS-only multi-component fix
```typescript
// All changes are CSS in same file → fan out by component section
parallel: [
  { id: "css-schedule", assignment: "lines ~2287 after .schedule-pagination__btn:hover" },
  { id: "css-jadwal", assignment: "lines ~2367 after .jadwal-widget-pagination__btn:hover" },
  { id: "css-rss", assignment: "lines ~3793 after .rss-pagination__btn:hover" },
  { id: "css-sidebar", assignment: "lines ~3981 after .sidebar-rss-pagination__btn:disabled" }
]
```

### Pattern 2: Backend + Frontend split
```typescript
// Backend changes depend on nothing → run first in parallel with frontend
backend: [{ assignment: "Backend: migrations, models, controllers" }]
frontend: [{ assignment: "Frontend: types, components, pages" }]
```

### Pattern 3: Migration with verification
```typescript
// Sequential: migrate → verify → test → report
sequence: [
  { step: "create migration", mode: "direct" },
  { step: "verify schema", mode: "grep" },
  { step: "write tests", mode: "subagent" },
  { step: "run PHPUnit", mode: "bash" }
]
```

---

## Anti-Patterns to Avoid

1. **Don't assign project-wide scope**: "update all pagination components" → fan out to per-component subagents
2. **Don't skip verification**: After edit, grep to confirm the change landed
3. **Don't create tasks for trivial changes**: One-line typo fix = direct edit, no task needed
4. **Don't run all tasks sequentially**: Check dependency graph first — parallelize where possible
5. **Don't report vague completion**: Report exact files changed, commands run, verification evidence

---

## Example Workflow

**Input**: Approved plan `local://RESPONSIVE_PAGINATION_BUTTONS.md`

**Step 1**: Read plan → 4 CSS tasks identified (all in same file, different line ranges)

**Step 2**: All Type C (direct CSS edit, no exploration needed) + all independent (no shared dependencies)

**Step 3**: No Tasks issues needed — execute directly since all changes are isolated CSS insertions

**Step 4**: Execute 4 edits in sequence (same file, but different insertion points are safe)
- edit 1: schedule-pagination responsive
- edit 2: jadwal-widget-pagination responsive  
- edit 3: rss-pagination responsive
- edit 4: sidebar-rss-pagination responsive

**Step 5**: Verify each with grep (grep for `min-height: 44px` patterns confirm all 4 blocks)

**Step 6**: Log decision, report completion
