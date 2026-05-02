---
id: pae-always-read-plan-first
trigger: "when user says execute, start, run, go"
confidence: 0.95
domain: coordination
---

# Always read the approved plan first

## Action
Before doing anything, read the plan artifact from `local://PLAN.md` or the named path provided. Extract: objective, files, tasks, verification steps, risks.

## Evidence
- Plans contain exact file paths, line ranges, and acceptance criteria that are easy to miss if summarizing
- Reading the plan prevents implementing the wrong thing or skipping verification steps
- The plan is the source of truth — not the user's brief description

## When
Whenever user says "execute this plan", "start", "run it", "go", or any variation indicating approved work.

---
id: pae-classify-before-creating
trigger: "before creating task issues"
confidence: 0.90
domain: coordination
---

# Classify task execution mode before creating issues

## Action
For each task step, decide: Agent (complex, exploratory), Subagent (3-5 files, clear scope), or Direct (trivial, obvious). Don't create Tasks issues for trivial Type C tasks — execute directly.

## Evidence
- Tasks system overhead is wasted on one-line CSS edits
- Over-engineering simple changes causes context bloat
- Getting the mode right first time prevents stuck/dead tasks

## When
Before creating any Tasks issues for a plan.

---
id: pae-parallelize-independents
trigger: "before executing tasks"
confidence: 0.92
domain: coordination
---

# Check dependency graph and parallelize independently

## Action
Ask: Can task B run correctly without seeing A's output? If no, sequence A→B. If yes, run parallel. Same-file edits at different line ranges are generally safe to parallelize if insertion points are unambiguous.

## Evidence
- Sequential execution wastes time when tasks are independent
- The Tasks system handles sequencing correctly when dependencies are wired
- Parallel subagent execution can cut plan execution time by 50%+

## When
Before calling start_tasks or running subagents.

---
id: pae-verify-after-every-edit
trigger: "after every code edit"
confidence: 0.93
domain: verification
---

# Verify every edit landed with grep or read

## Action
After edit/write, immediately grep or read to confirm the change is in place. Report the exact verification evidence: line numbers, grep matches, diff snippet.

## Evidence
- Silent failures are common with edit tools (wrong old_text, parse errors)
- Reporting verification evidence prevents "I thought it was done" situations
- grep confirms the change without reading the full file

## When
After every edit, write, or replace operation.

---
id: pae-report-concrete-completion
trigger: "when task is complete"
confidence: 0.88
domain: communication
---

# Report concrete completion, not vague summaries

## Action
Report: what changed (exact file + line), what was verified (grep match), what was run (commands), what remains (risks/next steps). Avoid: "done", "completed", "all done".

## Evidence
- Vague completion reports cause re-work when user can't verify the work
- Concrete reports with line numbers make it easy to spot errors
- Remaining risks and next steps prevent dropped edge cases

## When
When finishing a plan or reporting task completion.

---
id: pae-no-tasks-for-trivial
trigger: "for trivial single-step changes"
confidence: 0.85
domain: coordination
---

# No Tasks issues for trivial changes

## Action
One-line typo fix, obvious constant change, clear CSS insertion at known line — execute directly via edit/write. Do NOT create a Tasks issue. The overhead of tracking trivial changes exceeds the benefit.

## Evidence
- Tasks system is for complex multi-step coordination, not micro-management
- Creating and resolving tasks for 30-second edits wastes both human and agent cycles
- Direct execution with verification is faster and cleaner

## When
When the change is: single-site, obvious, no test dependency, no risk of breaking other code.

---
id: pae-log-decision-on-completion
trigger: "after completing significant changes"
confidence: 0.82
domain: memory
---

# Log decision after significant code changes

## Action
Call `mcp__atlasmemory_log_decision` with files changed, summary, why, and type. This creates institutional memory for future agents doing related work.

## Evidence
- Future agents can't see what we changed without AtlasMemory
- Decision logs prevent repeated mistakes and provide context for debugging
- Even small changes are worth logging if they touch shared code

## When
After any code change to shared files (globals.css, CMS types, API clients, base components).
