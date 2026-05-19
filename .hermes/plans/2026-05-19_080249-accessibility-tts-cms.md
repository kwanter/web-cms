# Plan: Advanced Accessibility + Text-to-Speech + CMS Controls

## Goal

Make PN Tanah Grogot public website more accessible for users with disabilities, add browser-based text-to-speech (TTS) that can read hovered links/text and selected text, and expose clean admin controls in CMS for accessibility + TTS behavior.

Scope: plan only. No implementation yet.

## Current Context

Repo verified:

- `/Users/macbook/Developer/php/web-cms`
- Laravel 12 backend + Next.js 16 frontend.
- Existing public settings pipeline already includes `accessibility_defaults` from backend settings → public homepage mapping.
- Existing CMS nav: `frontend/src/app/cms/dashboard/layout.tsx`.
- Existing CMS settings page: `frontend/src/app/cms/dashboard/settings/page.tsx` uses generic tabs from `admin/settings`.
- Backend settings stored in `backend/app/Models/Setting.php`; admin controller only updates existing keys, so new keys must be seeded/migrated first.
- Previous skill ref exists: `web-cms-codebase/references/accessibility-floating-widget.md` for public accessibility floating widget pattern.

## UX Principle

Accessibility must be calm, predictable, keyboard-first, WCAG 2.1 AA oriented.

TTS must NOT annoy users:

- Disabled by default unless admin enables default behavior.
- User can enable/disable locally from floating widget.
- Hover-read requires delay + debounce.
- Selected-text read is explicit enough: speak after user selection with optional small popover/button, or direct read if setting enables it.
- Never auto-read massive blocks.
- Stop button always visible when speaking.
- Respect `prefers-reduced-motion`.
- Avoid focus/context changes on hover.

## Proposed Architecture

### 1. Backend settings model

Use settings table, no new complex model unless needed.

Add seed/migration keys:

Accessibility group:

- `accessibility_enabled` boolean public
- `accessibility_default_font_scale` string/number public
- `accessibility_default_contrast` enum: `normal | high | dark | yellow_black`
- `accessibility_default_motion` enum: `system | reduce`
- `accessibility_show_skip_links` boolean public
- `accessibility_show_reading_guide` boolean public
- `accessibility_show_focus_mode` boolean public
- `accessibility_show_dyslexia_font` boolean public

TTS group:

- `tts_enabled` boolean public
- `tts_provider` enum: `browser | ninerouter`
- `tts_default_voice` string public
- `tts_default_rate` number/string public
- `tts_default_pitch` number/string public
- `tts_hover_enabled` boolean public
- `tts_hover_delay_ms` integer public
- `tts_selection_enabled` boolean public
- `tts_max_chars` integer public
- `tts_ignore_selectors` JSON array public
- `tts_ninerouter_model` string public, only if server/proxy integration later

Important: v1 should use browser Web Speech API client-side. It avoids API keys, server audio latency, cost, cache, privacy risk. 9Router can be phase 2 via backend proxy if user wants higher-quality voices.

### 2. Public settings mapping

Extend:

- `frontend/src/lib/cms-types.ts`
- `frontend/src/lib/cms-mappers.ts`

Expose structured config:

```ts
accessibility: {
  enabled: boolean
  defaultFontScale: number
  defaultContrast: 'normal' | 'high' | 'dark' | 'yellow_black'
  defaultMotion: 'system' | 'reduce'
  features: {
    skipLinks: boolean
    readingGuide: boolean
    focusMode: boolean
    dyslexiaFont: boolean
  }
}

textToSpeech: {
  enabled: boolean
  provider: 'browser' | 'ninerouter'
  voice: string
  rate: number
  pitch: number
  hoverEnabled: boolean
  hoverDelayMs: number
  selectionEnabled: boolean
  maxChars: number
  ignoreSelectors: string[]
}
```

Preserve backward compatibility with existing `accessibilityDefaults`.

### 3. Public accessibility widget

Add/extend components:

- `frontend/src/components/accessibility/accessibility-provider.tsx`
- `frontend/src/components/accessibility/accessibility-widget.tsx`
- `frontend/src/components/accessibility/text-to-speech-controller.tsx`
- `frontend/src/components/accessibility/use-speech.ts`
- `frontend/src/components/accessibility/accessibility.css` or scoped CSS module/global CSS additions

Integrate in:

- `frontend/src/components/public-chrome.tsx`
- maybe root public layout under `frontend/src/app/(public)/layout.tsx` if available

Features:

- Floating button bottom-left / bottom-right, not blocking WhatsApp/fab if any.
- Panel with sections:
  - Tampilan: font +/-, contrast, dark/high contrast, spacing.
  - Navigasi: skip to content, focus outline, reading guide, reduce animation.
  - Teks ke Suara: enable TTS, read hovered text, read selected text, rate, voice, stop.
- LocalStorage user prefs override CMS defaults.
- ARIA: `role="dialog"` or popover semantics, labelled title, Escape closes, return focus to trigger.
- Keyboard: Tab/Shift+Tab usable, buttons real `<button>`, no keyboard trap unless modal-style.
- Live region for status: “Membaca teks”, “TTS dihentikan”.

### 4. TTS behavior

Browser Web Speech API v1:

- Detect support: `window.speechSynthesis && SpeechSynthesisUtterance`.
- If unsupported, show disabled state + message.
- Build `speak(text, source)` helper:
  - normalize whitespace
  - strip hidden/control text
  - clamp to `tts_max_chars`
  - cancel previous utterance before new utterance if setting says single-read mode
  - language default `id-ID`
- Hover read:
  - delegated `pointerenter`/`mouseover` capture or document listener
  - target text from closest readable element: `a, button, p, li, h1-h6, span, td, th, figcaption`
  - ignore selectors: admin bar, widget, forms, media controls, hidden aria, `[data-no-tts]`
  - delay default 700-1000ms
  - only when pointer is still on same element
  - no read while text selection exists
- Selection read:
  - on `selectionchange`/`mouseup`/`keyup`
  - if selected text length > 0 and not inside ignored selectors
  - safer UX: show small “Dengarkan pilihan” popover near selection; auto-speak optional via CMS setting if desired
  - stop on Escape or Stop button.

Avoid: reading every tiny hover instantly; it becomes unusable.

### 5. CMS admin menus

Add side-nav items in:

- `frontend/src/app/cms/dashboard/layout.tsx`

New admin pages:

- `/cms/dashboard/accessibility`
- `/cms/dashboard/text-to-speech`

Roles:

- `admin_it` only initially, because changes affect global public UX.

UI style:

- Reuse `operation-page` visual language if good, but settings pages should be calmer than importer/updater.
- Cards with preview + controls.
- Sticky save bar.
- Clear status badges: Aktif/Nonaktif.
- Inline help text in Indonesian.
- Test/preview area: sample paragraph + link + “Test suara”.

### 6. CMS settings page implementation options

Preferred: dedicated pages using existing `admin/settings` GET/PUT, not generic settings tab.

Potential files:

- `frontend/src/app/cms/dashboard/accessibility/page.tsx`
- `frontend/src/app/cms/dashboard/text-to-speech/page.tsx`
- `frontend/src/components/cms/settings/settings-switch.tsx`
- `frontend/src/components/cms/settings/settings-field-card.tsx`
- `frontend/src/components/cms/settings/accessibility-preview.tsx`
- `frontend/src/components/cms/settings/tts-preview.tsx`

Need robust parse/serialize helpers because settings values are currently strings/JSON strings.

### 7. Backend admin validation hardening

Current `SettingController@update` accepts any nullable values for existing keys. For safety, add validation layer for known keys OR at least sanitize/normalize accessibility/TTS keys.

Files:

- `backend/app/Http/Controllers/Api/V1/Admin/SettingController.php`
- optionally `backend/app/Support/Settings/SettingValueNormalizer.php`

Rules:

- booleans stored as JSON `true/false` or string `true/false` consistently.
- enum validation for contrast/provider/motion.
- clamp numeric values:
  - font scale 0.875–1.5
  - rate 0.5–1.5
  - pitch 0.5–1.5
  - hover delay 300–3000ms
  - max chars 40–1000
- ignore selectors only JSON array of strings, no script injection relevance but keep sane length.

### 8. Global accessibility baseline fixes

While adding widget, also audit public chrome for core a11y:

- Skip link to `#main-content`.
- Ensure `<main id="main-content">` exists once.
- Ensure visible focus ring globally.
- Ensure html/body classes respond to accessibility state:
  - `a11y-high-contrast`
  - `a11y-dark`
  - `a11y-yellow-black`
  - `a11y-reduced-motion`
  - `a11y-dyslexia-font`
  - `a11y-reading-guide`
- Avoid content reflow bugs at 320px.
- Ensure widget itself remains usable at 200% zoom.

## Files Likely To Change

Backend:

- `backend/database/seeders/DatabaseSeeder.php`
- new migration under `backend/database/migrations/*_add_accessibility_tts_settings.php`
- `backend/app/Http/Controllers/Api/V1/Admin/SettingController.php`
- tests under `backend/tests/Feature/Api/V1/Admin/SettingControllerTest.php` or existing admin tests

Frontend public:

- `frontend/src/components/public-chrome.tsx`
- `frontend/src/lib/cms-types.ts`
- `frontend/src/lib/cms-mappers.ts`
- `frontend/src/app/(public)/layout.tsx` if integration point is there
- `frontend/src/app/globals.css` or relevant CSS file
- new `frontend/src/components/accessibility/*`

Frontend CMS:

- `frontend/src/app/cms/dashboard/layout.tsx`
- new `frontend/src/app/cms/dashboard/accessibility/page.tsx`
- new `frontend/src/app/cms/dashboard/text-to-speech/page.tsx`
- new `frontend/src/components/cms/settings/*`
- `frontend/src/lib/cms-admin-types.ts` if typed settings helpers added

Tests:

- `frontend/src/components/accessibility/*.test.tsx`
- `frontend/src/components/public-chrome.test.tsx`
- maybe CMS page tests if current setup supports route component tests

Docs optional:

- `docs/accessibility-tts.md`

## Step-by-Step Plan

### Phase 0 — Inspect + baseline

1. Inspect existing public layout/chrome, global CSS, and homepage payload types.
2. Inspect settings API tests + admin auth behavior.
3. Record baseline frontend lint/build and backend focused tests if needed.

### Phase 1 — Backend settings foundation

1. Add migration or seeder-safe insertion for new accessibility/TTS settings.
2. Group keys as `accessibility` and `text_to_speech` for CMS tabs/pages.
3. Add value normalizer/validator for these keys in `SettingController@update`.
4. Add tests:
   - admin_it can see groups.
   - staff_humas forbidden remains.
   - invalid enum/numeric values rejected or clamped per chosen behavior.
   - public settings include public a11y/TTS keys.

### Phase 2 — Frontend mapping/types

1. Extend public site settings type.
2. Map DB settings into normalized frontend config.
3. Add fallbacks when backend does not yet have keys.
4. Add mapper tests for old + new setting shapes.

### Phase 3 — Public widget + TTS engine

1. Build `useSpeech` hook for browser speech synthesis.
2. Build provider storing effective settings: CMS defaults + localStorage user overrides.
3. Build floating widget UI.
4. Implement CSS classes for contrast/font/motion/reading guide.
5. Implement hover/selection TTS controller with debounce + ignore selectors.
6. Integrate into `public-chrome` or public layout.
7. Add tests:
   - renders widget when enabled.
   - local prefs override defaults.
   - hover calls speak after delay.
   - selection read clamps max chars.
   - ignore selectors respected.

### Phase 4 — CMS Accessibility page

1. Add nav item “Aksesibilitas”.
2. Build settings page with:
   - master enable switch
   - default font scale
   - default contrast mode
   - reduce motion default
   - feature toggles
   - live preview card
3. Save via existing `adminUpdateSettings`.
4. Ensure page labels, descriptions, focus order, errors accessible.

### Phase 5 — CMS Text-to-Speech page

1. Add nav item “Text to Speech”.
2. Build settings page with:
   - master enable switch
   - provider = browser for v1; show 9Router as planned/advanced if not implemented
   - voice/rate/pitch fields
   - hover read toggle + delay
   - selection read toggle
   - max chars
   - ignore selectors advanced textarea
   - test voice preview button
3. Save + validate.
4. UI copy in Indonesian, concise, non-technical.

### Phase 6 — Polish + verification

1. Keyboard-only test:
   - widget open/close
   - all controls reachable
   - Escape behavior
   - Stop TTS button reachable
2. Browser checks:
   - public desktop/mobile
   - 320px width no horizontal scroll
   - 200% zoom usable
   - contrast modes readable
3. Run verification:

```bash
cd /Users/macbook/Developer/php/web-cms/backend
php artisan test --filter=Setting
./vendor/bin/pint --test
php artisan route:cache

cd /Users/macbook/Developer/php/web-cms/frontend
npm run lint
npm run build
```

4. Optional automated a11y if dependencies exist or can be added later:
   - Lighthouse accessibility > 90
   - axe/playwright scan on homepage

## Risks / Tradeoffs

1. Browser TTS voices vary by OS/browser.
   - Mitigation: graceful fallback, voice dropdown loaded from browser, default `id-ID`.

2. Hover-to-read can be irritating.
   - Mitigation: off by default for users unless enabled; delay; stop control; ignore selectors; selection popover preferred.

3. Admin generic settings page currently renders every value as simple text input.
   - Mitigation: dedicated pages with switches/selects; leave generic page unchanged or hide these groups later.

4. Web Speech API unavailable in some browsers.
   - Mitigation: show unsupported notice; phase 2 backend/9Router proxy possible.

5. Full WCAG compliance cannot be guaranteed by widget alone.
   - Mitigation: also add baseline semantic/focus/skip-link fixes and test checklist.

6. If using 9Router directly from browser, API key exposure risk.
   - Mitigation: do NOT call 9Router directly from frontend. Use browser TTS for v1; if 9Router needed, add backend proxy with auth/rate limits/cache.

## Open Decisions For User

1. TTS v1 provider:
   - Recommended: browser Web Speech API now.
   - Later optional: 9Router backend proxy for premium voices.

2. Hover read default:
   - Recommended: feature available but user-controlled/off by default; admin can choose public default.

3. Selection read behavior:
   - Recommended: show small “Dengarkan pilihan” button after selecting text, not instant auto-speak.

4. Widget position:
   - Recommended: bottom-left, so it does not collide with common chat/WhatsApp floating buttons.

## Definition of Done

- Public website has accessibility floating menu.
- TTS can read selected text and optionally hovered readable elements.
- Users can stop speech quickly.
- User preferences persist locally.
- CMS has separate “Aksesibilitas” and “Text to Speech” menus/pages.
- Admin settings persist through backend settings API.
- Frontend build passes.
- Backend settings tests pass.
- Keyboard, zoom, mobile, focus, and reduced-motion behavior manually checked.
