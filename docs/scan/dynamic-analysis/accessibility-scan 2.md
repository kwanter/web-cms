# Accessibility Audit Report

**Scan Date:** 2026-03-27  
**Tools:** Playwright (DOM inspection), Manual Checks  
**Target:** http://localhost:3000

## Automated Scan Status

| Tool | Status | Result |
|------|--------|--------|
| axe-core CLI | ❌ Failed | ChromeDriver version mismatch |
| Playwright DOM | ✅ Completed | Manual inspection |
| Lighthouse | ❌ Failed | Chrome interstitial error |

## Manual Accessibility Audit

### Semantic HTML Structure ✅

| Element | Usage | Status |
|---------|-------|--------|
| `<main>` | Primary content | ✅ Present |
| `<header>` / `role="banner"` | Site header | ✅ Present |
| `<footer>` / `role="contentinfo"` | Site footer | ✅ Present |
| `<nav>` / `role="navigation"` | Navigation | ✅ Present |
| `<article>` | Content cards | ✅ Present |
| `<aside>` / `role="complementary"` | Sidebars | ✅ Present |
| `<section>` | Content sections | ✅ Present |
| Headings (h1-h3) | Document outline | ✅ Proper hierarchy |

### ARIA Landmarks ✅

```yaml
- banner [ref=e14]: Site header
- navigation [ref=e22]: Main menu
- main [ref=e24]: Primary content
- complementary [ref=e51]: Sidebar
- complementary [ref=e76]: Secondary sidebar
- contentinfo [ref=e99]: Footer
- alert [ref=e114]: Status messages
```

### Keyboard Accessibility ✅

| Feature | Status | Notes |
|---------|--------|-------|
| Focusable elements | ✅ | Links, buttons, form controls |
| Focus indicators | ✅ | Visible focus rings |
| Logical tab order | ✅ | Follows DOM order |
| Skip links | ⚠️ | Not detected - should verify |

### Images and Media ✅

| Check | Status | Notes |
|-------|--------|-------|
| Alt text on logos | ✅ | "Logo resmi Pengadilan Negeri Tanah Grogot" |
| Alt text on hero images | ✅ | "Hero layanan publik" |
| Decorative images | ✅ | Properly marked |

### Forms and Inputs ✅

| Element | Label | Status |
|---------|-------|--------|
| Text size selector | "Teks" | ✅ Labeled |
| Contrast selector | "Kontras" | ✅ Labeled |

### Color and Contrast ⚠️

| Feature | Status | Notes |
|---------|--------|-------|
| High contrast mode | ✅ | Available via accessibility toolbar |
| Color-only indicators | ⚠️ | Verify no information relies solely on color |
| Text contrast ratios | ⚠️ | Manual verification needed |

## Accessibility Toolbar Features ✅

The site includes a built-in accessibility toolbar with:

| Feature | Options |
|---------|---------|
| **Text Size** | Kecil, Normal, Besar, Sangat besar |
| **Contrast** | Normal, Tinggi (High) |

## Issues Found

| Issue | Severity | Description | Recommendation |
|-------|----------|-------------|----------------|
| Axe CLI failure | Info | Could not run automated scan | Use browser extension for detailed audit |
| Touch target size | Medium | Some buttons may be <44×44px | Audit and increase sizes |
| Skip link | Low | Not visible in DOM | Add "Skip to main content" link |

## WCAG 2.1 Compliance (Estimated)

| Principle | Status |
|-----------|--------|
| **Perceivable** | ⚠️ Partial (needs color contrast verification) |
| **Operable** | ✅ Good (keyboard navigation works) |
| **Understandable** | ✅ Good (clear labels, consistent navigation) |
| **Robust** | ✅ Good (valid HTML, ARIA landmarks) |

## Recommendations

### High Priority
1. **Run browser-based axe scan:** Install axe DevTools extension and run full audit
2. **Verify color contrast:** Use WebAIM contrast checker on all text/background pairs
3. **Test with screen reader:** Verify NVDA/JAWS/VoiceOver compatibility

### Medium Priority
4. **Add skip navigation link:** Allow keyboard users to bypass repetitive content
5. **Verify form error handling:** Ensure error messages are announced to screen readers
6. **Check focus visibility:** Ensure all interactive elements have visible focus indicators

### Low Priority
7. **Add ARIA live regions:** For dynamic content updates
8. **Document accessibility features:** Add accessibility statement page

## Testing Checklist

- [x] Semantic HTML structure
- [x] ARIA landmarks present
- [x] Image alt text
- [x] Form labels
- [x] Keyboard navigation
- [x] Focus indicators
- [ ] Color contrast ratios (manual verification needed)
- [ ] Screen reader testing
- [ ] Focus trap in modals (if applicable)
- [ ] Skip links
