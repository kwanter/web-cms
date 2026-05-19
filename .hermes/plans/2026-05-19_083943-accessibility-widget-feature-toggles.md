# Plan: Add Skip Link, Reading Guide, Focus Mode, Dyslexia Font Toggles to Public Accessibility Widget

## Goal

Fix mismatch between CMS accessibility settings and public widget.

CMS already exposes/toggles:

- Skip link
- Reading guide
- Focus mode
- Font ramah disleksia

But public accessibility widget only exposes font size, contrast, motion, TTS. We will add those four controls to the widget and make each actually change public-site behavior.

## Current Context

Repo verified:

- `/Users/macbook/Developer/php/web-cms`

Relevant current files:

- `frontend/src/components/accessibility-controls.tsx`
- `frontend/src/components/public-chrome.tsx`
- `frontend/src/components/public-chrome.test.tsx`
- `frontend/src/app/globals.css`
- `frontend/src/lib/cms-types.ts`
- `frontend/src/lib/cms-mappers.ts`
- CMS page already exists: `frontend/src/app/cms/dashboard/accessibility/page.tsx`

Current implementation already has:

- `AccessibilityView.features.skipLinks`
- `AccessibilityView.features.readingGuide`
- `AccessibilityView.features.focusMode`
- `AccessibilityView.features.dyslexiaFont`
- CSS for contrast/motion/TTS
- existing skip link rendered by `PublicChrome`
- no widget controls for these feature flags yet
- no `body.dataset` flags for reading guide/focus mode/dyslexia font yet

## UX / Accessibility Requirements

- Use native inputs or real buttons, not clickable divs.
- Labels must be explicit and Indonesian.
- Controls must only appear if CMS enables the feature for public use.
- User preference persists via localStorage.
- Reset returns to CMS defaults.
- Keyboard usable; focus visible.
- No keyboard trap.
- Reading guide should not block clicks or text selection.
- Dyslexia font should not load external font; use local/system fallback for privacy/performance.

## Proposed Behavior

### 1. Skip link

Widget control label:

- `Tampilkan skip link`

Behavior:

- Store state in `pn-skip-link`.
- Apply `document.body.dataset.skipLink = "true" | "false"`.
- Existing `.skip-link` remains in DOM for accessibility if enabled.
- CSS hides it fully when `body[data-skip-link="false"]`.
- Default = CMS `features.skipLinks`.

Important nuance:

- Because skip link is most useful before opening the widget, CMS default should usually stay enabled.
- User can hide it if they don’t need it.

### 2. Reading guide

Widget control label:

- `Panduan baca`

Behavior:

- Store state in `pn-reading-guide`.
- Apply `document.body.dataset.readingGuide = "true" | "false"`.
- When enabled, render a non-interactive horizontal guide bar that follows pointer Y position.
- Use state `readingGuideY` in `AccessibilityControls`.
- Add `pointer-events: none` so it never blocks links/buttons.
- Hide on touch-only/mobile if no pointer movement? Keep harmless; only follows pointer when pointermove exists.

CSS:

- `.accessibility-reading-guide` fixed full-width or centered max-width bar.
- Height ~44px, subtle warm/yellow tint, top/bottom border.
- `z-index` below widget but above content.

### 3. Focus mode

Widget control label:

- `Mode fokus keyboard`

Behavior:

- Store state in `pn-focus-mode`.
- Apply `document.body.dataset.focusMode = "true" | "false"`.
- When enabled:
  - stronger `:focus-visible` outline for all interactive public elements
  - optionally underline focused links
  - high-contrast outline color
- Should improve keyboard navigation without changing layout.

CSS:

```css
body[data-focus-mode="true"] .public-shell :is(a, button, input, select, textarea, [tabindex]):focus-visible {
  outline: 4px solid #fca311;
  outline-offset: 4px;
  box-shadow: 0 0 0 7px rgba(0,0,0,.18);
}
```

### 4. Dyslexia-friendly font

Widget control label:

- `Font ramah disleksia`

Behavior:

- Store state in `pn-dyslexia-font`.
- Apply `document.body.dataset.dyslexiaFont = "true" | "false"`.
- When enabled, use system fonts with larger letter spacing/word spacing/line-height.
- Avoid external font dependency.

CSS:

```css
body[data-dyslexia-font="true"] .public-shell {
  font-family: Arial, Verdana, Tahoma, system-ui, sans-serif;
  letter-spacing: .02em;
  word-spacing: .08em;
  line-height: 1.7;
}
```

## Implementation Steps

### Phase 1 — Tests first

Update `frontend/src/components/public-chrome.test.tsx`:

1. Extend existing “opens settings panel” test to assert controls exist:
   - `Tampilkan skip link`
   - `Panduan baca`
   - `Mode fokus keyboard`
   - `Font ramah disleksia`

2. Add behavior test:
   - open widget
   - click `Panduan baca`
   - expect `document.body.dataset.readingGuide === "true"`
   - expect reading guide element exists
   - click `Mode fokus keyboard`
   - expect `document.body.dataset.focusMode === "true"`
   - click `Font ramah disleksia`
   - expect `document.body.dataset.dyslexiaFont === "true"`
   - click `Tampilkan skip link` off
   - expect `document.body.dataset.skipLink === "false"`

3. Ensure `window.localStorage.clear()` remains in helper to isolate state.

Run RED:

```bash
cd /Users/macbook/Developer/php/web-cms/frontend
bun run test -- public-chrome
```

Expected: fails because controls are missing.

### Phase 2 — Component state + UI

Modify `frontend/src/components/accessibility-controls.tsx`:

Add state:

- `skipLinkEnabled`
- `readingGuideEnabled`
- `focusModeEnabled`
- `dyslexiaFontEnabled`
- `readingGuideY`

Defaults:

- from `effectiveAccessibility.features.*`
- localStorage override keys:
  - `pn-skip-link`
  - `pn-reading-guide`
  - `pn-focus-mode`
  - `pn-dyslexia-font`

Apply datasets in existing effect:

- `document.body.dataset.skipLink`
- `document.body.dataset.readingGuide`
- `document.body.dataset.focusMode`
- `document.body.dataset.dyslexiaFont`

Persist localStorage in same effect.

Add widget controls conditionally:

```tsx
{effectiveAccessibility.features.skipLinks ? ... : null}
{effectiveAccessibility.features.readingGuide ? ... : null}
{effectiveAccessibility.features.focusMode ? ... : null}
{effectiveAccessibility.features.dyslexiaFont ? ... : null}
```

Add reset logic to restore CMS defaults.

Add reading guide render:

```tsx
{readingGuideEnabled ? <div className="accessibility-reading-guide" style={{ transform: `translateY(${readingGuideY}px)` }} /> : null}
```

Add pointer tracking effect:

- if reading guide enabled, `window.addEventListener("pointermove", ...)`
- update Y with `event.clientY`
- cleanup listener.

### Phase 3 — CSS behavior

Modify `frontend/src/app/globals.css`:

Add:

- hide skip link when disabled:
  - `body[data-skip-link="false"] .skip-link { display: none; }`

- reading guide:
  - `.accessibility-reading-guide { position: fixed; left:0; right:0; top:0; height:44px; pointer-events:none; ... }`

- focus mode:
  - stronger global public focus visible rule

- dyslexia font:
  - public shell font stack/spacing/line-height

- mobile safety:
  - reading guide width no overflow

- reduced motion compatibility:
  - no animated guide transitions when `data-motion=reduce`.

### Phase 4 — Verify

Run:

```bash
cd /Users/macbook/Developer/php/web-cms/frontend
bun run test -- public-chrome
bun run build
bunx eslint src/components/accessibility-controls.tsx src/components/public-chrome.test.tsx

git diff --check -- frontend/src/components/accessibility-controls.tsx frontend/src/components/public-chrome.test.tsx frontend/src/app/globals.css
```

If full ESLint hits unrelated baseline debt, report touched-file status separately.

Optional browser QA after implementation:

```js
document.body.dataset.readingGuide
document.querySelector('.accessibility-reading-guide') !== null
document.body.dataset.focusMode
document.body.dataset.dyslexiaFont
document.body.dataset.skipLink
```

## Files Likely To Change

- `frontend/src/components/accessibility-controls.tsx`
- `frontend/src/components/public-chrome.test.tsx`
- `frontend/src/app/globals.css`

No backend changes needed unless settings names or API shape are wrong. Current CMS settings already map these feature flags.

## Risks / Tradeoffs

1. Hiding skip link from widget can reduce keyboard accessibility if user accidentally disables it.
   - Mitigation: default enabled from CMS, reset restores it, setting is local only.

2. Reading guide may feel intrusive.
   - Mitigation: user-controlled, off by local default unless user enables, pointer-events none.

3. Dyslexia font is not a true OpenDyslexic font.
   - Mitigation: system-font strategy avoids external assets; improves spacing/readability without performance hit.

4. Focus mode must not affect CMS admin.
   - Mitigation: CSS scoped to `.public-shell`.

## Definition of Done

- Widget displays all four controls when CMS enables them.
- Each control changes actual public-site behavior.
- Preferences persist locally.
- Reset returns to CMS defaults.
- Tests pass.
- Frontend build passes.
- No horizontal overflow introduced.
