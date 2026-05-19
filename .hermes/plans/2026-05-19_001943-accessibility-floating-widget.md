# Accessibility Floating Widget Implementation Plan

> For Hermes: plan-only. Do not implement until user approves. When executing, use subagent-driven-development or focused inline TDD, then verify with browser/mobile checks.

Goal: Add a public-site accessibility feature as a floating button/panel at bottom-left, without breaking existing WhatsApp bottom-right float, header/footer, mobile layout, or CMS/admin routes.

Architecture: Reuse existing `AccessibilityControls` state/localStorage behavior, but convert it from inline pill controls into a compact bottom-left floating widget: trigger button -> accessible popover panel -> controls. Apply CSS vars/data attrs globally to public shell. Keep feature client-only, local-only, no backend migration unless later admin-config needed.

Tech Stack: Next.js 16, React 19, CSS in `frontend/src/app/globals.css`, Vitest + Testing Library.

---

## Current context

Existing pieces found:

- `frontend/src/components/accessibility-controls.tsx`
  - Already supports font scale + contrast.
  - Persists to `localStorage` keys:
    - `pn-font-scale`
    - `pn-contrast`
  - Applies:
    - `document.documentElement.style.setProperty("--user-font-scale", fontScale)`
    - `document.body.dataset.contrast = contrast`
- `frontend/src/components/public-chrome.tsx`
  - Public shell already has skip link.
  - Public layout ends with `WhatsAppButton` at line ~731.
  - `AccessibilityControls` is not currently imported/rendered.
- `frontend/src/app/globals.css`
  - Existing `.accessibility-controls` inline-pill styles around line ~1624.
  - Existing `.whatsapp-float` bottom-right fixed styles around line ~1730.
  - Existing focus styles + skip link already present.
- `frontend/src/lib/cms-types.ts`
  - `settings.accessibilityDefaults: Record<string,string>` exists.
- `frontend/src/lib/cms-mappers.ts`
  - Maps `accessibility_defaults` from backend settings.
- Backend seeder has default: `['fontScale' => '1', 'contrast' => 'normal']`.

Assumption: User wants public website feature: button hovering/floating at bottom-left. Initial feature should include text size + high contrast + reset. More modes optional later.

---

## UX + accessibility target

Widget behavior:

- Floating trigger fixed bottom-left.
- Button label visible enough: icon + short text `Aksesibilitas` on desktop, icon-only or compact on small mobile.
- Opens a panel above button.
- Panel is keyboard operable:
  - trigger is `<button>`
  - `aria-expanded`
  - `aria-controls`
  - Escape closes panel
  - clicking outside closes panel
  - focus remains sane; no trap needed because panel is small/non-modal
- Hit target min 44x44.
- Focus ring visible.
- Panel has heading: `Pengaturan aksesibilitas`.
- Controls use native buttons/selects with labels.
- No hover-only behavior; click/tap opens.
- Does not overlap WhatsApp bottom-right.
- At mobile widths, bottom-left panel max width = viewport minus safe padding.
- Respect reduced motion.

Feature behavior:

- Text scale options:
  - Normal `1`
  - Besar `1.1`
  - Sangat besar `1.2`
- Contrast:
  - Normal
  - Tinggi
- Optional but recommended quick toggles:
  - Garis bawah tautan (`links` dataset)
  - Kurangi animasi (`motion` dataset)
- Reset button clears localStorage + returns defaults.

---

## Files likely to change

Modify:

- `frontend/src/components/accessibility-controls.tsx`
- `frontend/src/components/public-chrome.tsx`
- `frontend/src/app/globals.css`
- `frontend/src/components/public-chrome.test.tsx`

Optional create if component grows too much:

- `frontend/src/components/accessibility-widget.tsx`

Prefer: keep existing filename `accessibility-controls.tsx`, export same component, reduce import churn.

---

## Step-by-step plan

### Task 1: Add tests for widget visibility + semantics

Objective: Lock desired public chrome integration before implementation.

Files:
- Modify: `frontend/src/components/public-chrome.test.tsx`

Steps:

1. Import user-event if needed:
   - `import userEvent from "@testing-library/user-event";`
2. Add test: renders floating accessibility trigger.
3. Assert:
   - `screen.getByRole("button", { name: /aksesibilitas/i })`
   - `aria-expanded="false"`
4. Add interaction test:
   - click trigger
   - expect heading/text `Pengaturan aksesibilitas`
   - expect controls `Ukuran teks`, `Kontras`, `Reset`
   - expect `aria-expanded="true"`
5. Add Escape test if practical:
   - open panel
   - press Escape
   - panel hidden / `aria-expanded=false`

Run:

```bash
cd /Users/macbook/Developer/php/web-cms/frontend
npm run test -- public-chrome
```

Expected initially: FAIL because widget not rendered / semantics absent.

---

### Task 2: Render accessibility controls in PublicChrome

Objective: Attach feature to all public pages only.

Files:
- Modify: `frontend/src/components/public-chrome.tsx`

Steps:

1. Add import:

```tsx
import { AccessibilityControls } from "@/components/accessibility-controls";
```

2. Render near bottom before WhatsApp button:

```tsx
<AccessibilityControls defaults={settings.accessibilityDefaults} />
<WhatsAppButton waNumber={settings.waNumber} />
```

Placement: after `</footer>` and before `WhatsAppButton`, inside `.public-shell`.

3. Keep WhatsApp unchanged.

Run test:

```bash
cd /Users/macbook/Developer/php/web-cms/frontend
npm run test -- public-chrome
```

Expected: still FAIL until component is upgraded.

---

### Task 3: Convert AccessibilityControls into floating widget

Objective: Build accessible trigger + panel using existing persistence logic.

Files:
- Modify: `frontend/src/components/accessibility-controls.tsx`

Implementation outline:

- Add state:
  - `const [open, setOpen] = useState(false);`
  - optional `const panelRef = useRef<HTMLDivElement>(null);`
- Import needed icons from `lucide-react`, e.g. `Accessibility`, `X`, `RotateCcw`.
- Keep `fontScale`, `contrast` localStorage behavior.
- Add reset function:

```tsx
const reset = () => {
  const nextFontScale = defaults?.fontScale ?? "1";
  const nextContrast = defaults?.contrast ?? "normal";
  setFontScale(nextFontScale);
  setContrast(nextContrast);
};
```

- Add Escape close effect:

```tsx
useEffect(() => {
  if (!open) return;
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") setOpen(false);
  };
  window.addEventListener("keydown", onKeyDown);
  return () => window.removeEventListener("keydown", onKeyDown);
}, [open]);
```

- Optional outside click effect if simple and robust.
- Mark panel `hidden={!open}` or conditionally render.
- Use stable id e.g. `accessibility-panel`.

Target JSX shape:

```tsx
<div className="accessibility-widget">
  <button
    type="button"
    className="accessibility-widget__trigger"
    aria-label="Buka pengaturan aksesibilitas"
    aria-expanded={open}
    aria-controls="accessibility-panel"
    onClick={() => setOpen((value) => !value)}
  >
    <Accessibility aria-hidden="true" size={20} />
    <span>Aksesibilitas</span>
  </button>

  {open ? (
    <section
      id="accessibility-panel"
      className="accessibility-widget__panel"
      aria-labelledby="accessibility-panel-title"
    >
      <div className="accessibility-widget__header">
        <h2 id="accessibility-panel-title">Pengaturan aksesibilitas</h2>
        <button type="button" ... aria-label="Tutup pengaturan aksesibilitas">...</button>
      </div>
      ...controls...
    </section>
  ) : null}
</div>
```

Controls:

- `label htmlFor="accessibility-font-scale"` -> select
- `label htmlFor="accessibility-contrast"` -> select
- reset button type button

Run:

```bash
cd /Users/macbook/Developer/php/web-cms/frontend
npm run test -- public-chrome
```

Expected: PASS.

---

### Task 4: Apply global visual/accessibility styles

Objective: Make widget bottom-left, polished, responsive, WCAG-friendly.

Files:
- Modify: `frontend/src/app/globals.css`

Replace/extend old `.accessibility-controls` block around line ~1624 with widget styles.

CSS goals:

```css
.accessibility-widget {
  position: fixed;
  left: max(16px, env(safe-area-inset-left));
  bottom: max(18px, env(safe-area-inset-bottom));
  z-index: 70;
  display: flex;
  flex-direction: column-reverse;
  align-items: flex-start;
  gap: 12px;
}
```

Panel:

- width: `min(320px, calc(100vw - 32px))`
- background: warm white
- text contrast: dark brown/gray
- border + shadow strong enough
- border-radius 18-20px
- no horizontal overflow

Trigger:

- min-height 52px
- min-width 52px
- padding 0 16px
- bg court maroon/gold or blue accessibility color; ensure contrast >4.5
- focus-visible outline `#fca311` or ring with visible offset

Responsive:

```css
@media (max-width: 480px) {
  .accessibility-widget__trigger span { display: none; }
  .accessibility-widget__trigger { width: 52px; padding: 0; }
}
```

High contrast dataset:

```css
body[data-contrast="high"] {
  --surface: #ffffff;
  --display: #000000;
  --muted: #111111;
}
body[data-contrast="high"] a { text-decoration-thickness: 2px; }
body[data-contrast="high"] .public-shell { background: #ffffff; color: #000000; }
```

Font scale hook:

Check existing use of `--user-font-scale`. If absent, add safe base:

```css
.public-shell {
  font-size: calc(1rem * var(--user-font-scale, 1));
}
```

Reduced motion optional:

- Avoid large animations on widget.
- Add `@media (prefers-reduced-motion: reduce)` for transitions if present.

Run:

```bash
cd /Users/macbook/Developer/php/web-cms/frontend
npm run test -- public-chrome
```

Expected: PASS.

---

### Task 5: Verify build + lint impact

Objective: Ensure no TS/build regressions.

Commands:

```bash
cd /Users/macbook/Developer/php/web-cms/frontend
npm run build
npm run lint
```

Expected:

- `npm run build`: PASS.
- `npm run lint`: ideally PASS. If fails, classify whether touched-file issue or existing baseline debt.

---

### Task 6: Browser QA desktop/mobile

Objective: Verify actual fixed position, no overlap/overflow, keyboard support.

Use running dev server if available; otherwise:

```bash
cd /Users/macbook/Developer/php/web-cms/frontend
npm run dev
```

Browser checks:

1. Desktop homepage:
   - button appears bottom-left.
   - WhatsApp remains bottom-right.
   - click opens panel above trigger.
   - Escape closes panel.
   - Tab reaches trigger, select controls, reset, close.
   - Focus ring visible.
2. Mobile widths: 360x780, 390x844, 430x932.
   - trigger compact bottom-left.
   - panel fits viewport.
   - no horizontal overflow.
3. Tablet: 810x1080, 1024x1366.
   - no header/footer regressions.
4. Console snippets:

```js
document.scrollingElement.scrollWidth <= document.documentElement.clientWidth
```

Expected: `true`.

```js
const el = document.querySelector('.accessibility-widget')
el && el.getBoundingClientRect().toJSON()
```

Expected: left/bottom inside viewport.

```js
getComputedStyle(document.querySelector('.public-shell')).fontSize
```

Expected: changes after text scale select.

```js
document.body.dataset.contrast
```

Expected: `high` after high contrast selected.

---

## Risks / tradeoffs

- Global font scaling can disturb tight layouts. Mitigation: cap at 1.2, verify mobile/header/footer.
- High contrast via broad CSS vars may not affect every custom section. Mitigation: improve main shell/text/link first; deeper WCAG audit can follow.
- Fixed bottom-left may overlap cookie banners or future bottom nav. Current site has WhatsApp bottom-right only.
- Existing `.accessibility-controls` styles may be intended for utility bar but currently component unused. Replacing is low risk.
- Automated tests cannot prove visual contrast/overflow; browser QA needed.

---

## Acceptance criteria

- Public pages show floating accessibility button at bottom-left.
- Click/tap opens accessibility settings panel.
- Keyboard can operate trigger + controls; Escape closes.
- Text size changes visibly and persists after reload.
- High contrast changes visibly and persists after reload.
- Reset returns defaults and persists reset.
- WhatsApp bottom-right still works.
- No horizontal overflow at mobile/tablet widths.
- `npm run test -- public-chrome` passes.
- `npm run build` passes.

---

## Future optional enhancements

- Add admin UI to configure default font scale/contrast via existing `accessibility_defaults` setting.
- Add `Dyslexia-friendly font` toggle if acceptable for branding.
- Add `Pause animations` toggle backed by body dataset.
- Add axe/pa11y CI scan for public routes.
- Full WCAG audit pass: alt text, heading hierarchy, contrast matrix, focus order, forms.
