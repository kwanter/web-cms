# Decisions

- Use `DE-0` (`Homepage - Public`) as the single source of truth for shared header and shared footer style.
- For pages without root footer slots, insert a shared footer strip as an absolute bottom frame to ensure uniform visual structure across all pages/posts.
- Keep page body modules intact and only replace header/footer layers unless page-specific homepage image tasks require body reordering.

## 2026-03-12 Canonical Header/Footer Contract (DE-0)
- Freeze `OU-0` child-order contract as the reuse baseline for all public pages: `TS-0` (utility strip) -> `P3-0` (branding row) -> `PF-0` (main menu) -> page body modules -> `QP-0` (shared footer root).
- Shared header is defined as the ordered trio `TS-0`, `P3-0`, `PF-0`; replacements must preserve this sequence and keep each frame at full width `1440` to avoid alignment drift.
- Shared footer anchor is `QP-0` only (not body children); downstream rollout should insert/map this frame as the final structural sibling so footer behavior stays consistent even when body modules differ.
- Reusability rationale: these nodes are top-level siblings directly under one layout root (`OU-0`) with stable semantics and dimensions, making them deterministic to transplant without touching content modules (`PQ-0`, `QA-0`).
