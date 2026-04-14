# F4 Scope Fidelity — Decisions

## D1: Task 3 Alignment Buttons → NON-COMPLIANT

**Decision**: Task 3's explicit "What to do" was NOT implemented. The spec requires 3 named alignment toolbar buttons. Zero were added.

**Rationale**: The plan's verification criteria states "everything in the spec was built." Task 3's spec is unambiguous — "Add 3 toolbar buttons: Align Image Left, Align Image Center, Align Image Right" with exact `containerStyle`/`wrapperStyle` values. The implementation contains no alignment buttons.

**Alternative considered**: Alignment IS available via the extension's overlay handles (`PositionController`). A lenient interpretation could say "the goal was achieved differently." However, the spec is explicit and the toolbar buttons were a specific UX requirement, not just the underlying functionality.

**Decision**: Task 3 = MAJOR SCOPE DEVIATION. This triggers REJECT.

---

## D2: Scope Expansion in Task 7 → Accepted as Informational

**Decision**: Resize/Alt/Crop toolbar buttons were added beyond what was explicitly specced in Task 3 (which only mentioned alignment buttons).

**Rationale**: While not 1:1 with the spec, these buttons are directly in scope for the overall image editing feature goal. They implement functionality from Tasks 4, 5, 6, and 7's wiring requirements. The deviation is additive (useful features) not substitutive (replacing required functionality).

**Decision**: Log as informational, not a reject factor.

---

## D3: Cross-Contamination → CLEAN

**Decision**: post-editor.tsx, page-editor.tsx, sanitize-html.ts, and all backend files were NOT modified.

**Rationale**: All "Must NOT do" contamination checks passed.

---

## D4: Commit Structure → Informational

**Decision**: All 7 tasks committed in single commit `10ada05` rather than 3 planned commits. Plus Sisyphus tracking files in implementation commit.

**Rationale**: Process deviation, not scope deviation. Does not affect whether the code is correct.

---

## D5: Implementation Quality → Sound

**Decision**: Despite Task 3 non-compliance, the implementation quality of all 6 compliant tasks is high.

**Evidence**:
- Extension swap done correctly with proper config
- All 3 dialogs properly typed and wired
- Aspect ratio lock implemented correctly
- Crop canvas flow matches spec exactly
- `handleImageCropComplete` follows the exact async/await pattern from the spec
- All state management properly scoped
- No forbidden features (lightbox, lazy loading, optimization) added

---

## D6: Overall Assessment

**Image editing feature goal**: ACHIEVED (resize handles, numeric resize dialog, alt text dialog, crop dialog — all functional)

**1:1 spec fidelity**: PARTIAL (Task 3 alignment toolbar buttons missing)

**Verdict basis**: The plan's own instruction — "everything in the spec was built, nothing beyond spec was built" — is the governing standard. Task 3 explicitly required alignment toolbar buttons that were never added. This is a material scope gap.
