# Plan: Footer Mobile Center Fix

## Objective

Center footer content in mobile layout.

## Problem

Footer accordion uses `margin: 0 -1rem` which extends content beyond center alignment. Content appears left-aligned rather than centered.

## Root Cause

`.footer-accordion` has negative margin pulling content outside parent bounds.

## Files to Modify

1. `src/app/globals.css` — fix footer alignment

## Steps

### Step 1: Center footer content in mobile

Remove negative margin from `.footer-accordion`:

```css
.footer-accordion {
  display: flex;
  flex-direction: column;
  padding: 0;
  /* Remove: margin: 0 -1rem; */
}
```

### Step 2: Ensure centered wrapper

`.site-footer` uses full width, content should be centered via padding or max-width:

```css
.site-footer {
  /* Add centered inner content */
  padding: 2rem 1rem 1.25rem;
}
```

## Verification

1. Build: `npm run build`
2. Browser: footer at 375px centered
3. Check accordion content aligned center