---
theme: editorial-court
colors:
  brand:
    deep: "#6b1111" # Courtly Deep Maroon
    main: "#8d1f16" # Primary Judicial Red
    bright: "#bf3d1f" # High-light Crimson
    gold: "#d67610" # Noble Court Gold Accent
  semantic:
    success: "#137a37" # Accent Green
    success-bg: "#deefe3" # Accent Green Soft
    warning: "#b97b15" # Accent Amber
  ui:
    background: "#ece7e0" # Page Background (warm paper texture)
    surface: "#f6f1eb" # Surface Container (warm cream card)
    surface-strong: "#fffaf5" # Selected Surface / Interactive base
    surface-muted: "#efe8df" # Muted layout wrapper
    text: "#362722" # Dark Charcoal reading color
    muted: "#765947" # Secondary body text
    line: "rgba(115, 74, 45, 0.12)" # Border line separator
typography:
  display:
    family: "Marcellus"
    usage: "Majestic display headers and screen titles"
  reading:
    family: "Lora"
    usage: "Readable, warm serif for editorial article body copy"
  body:
    family: "Source Sans 3"
    usage: "System navigation, metadata labels, inputs, and footers"
spacing:
  touch-target-min: "44px"
  gap-standard: "16px"
  gap-editorial: "24px"
elevation:
  soft: "0 16px 34px rgba(78, 30, 16, 0.08)"
  strong: "0 22px 44px rgba(37, 8, 5, 0.24)"
shapes:
  radius-card: "28px"
  radius-button: "12px"
---

# Visual System Contract — DESIGN.md

Welcome to the visual system contract for Pengadilan Negeri Tanah Grogot. This document outlines the design tokens, visual guidelines, and rationale for the public website.

## Overview
The "Editorial Indonesian Court" theme evokes the dignity, authority, and warmth of a modern legal gazette. It is clean, readable, and highly accessible, yet distinctive.

## Colors
- **Judicial Theme:** Crimson, Deep Maroon, and Gold accents reflect the official court identity.
- **Paper Backgrounds:** Warm cream and soft white card bases prevent glare and represent clean, transparent communication.

## Typography
- **Marcellus:** Elegant serif headings provide formal authority.
- **Lora:** Readable serif typeface optimized for long article reading sessions.
- **Source Sans 3:** Legible, modern sans-serif for UI elements, statistics, and metadata.

## Layout & Spacing
- **Responsive Grids:** Standard grid structures utilize 1-column on mobile (<768px), 2-columns on tablets (768px-1024px), and asymmetrical columns on desktop (>1024px) for content hierarchy.
- **Touch Usability:** All interactive components (buttons, links, search tools, form fields) enforce a minimum touch target size of **44x44px** with at least **8px** spacing from adjacent links.

## Components
- **Surface Cards:** Custom cream-shaded containers with thin lines, wide margins, and soft shadows (`--shadow-soft`).
- **Ketua Greeting Card:** A prominent editorial layout featuring a large drop-cap first letter (`::first-letter`), a clean two-column grid, and a custom cursive signature display block.
- **Reading Progress Bar:** A thin, fixed progress indicator at the top of detail screens in gold (`#d67610`).

## Accessibility
- **High Contrast:** Supports a native high-contrast alternate mode (`body[data-contrast="high"]`) shifting colors to extreme contrast values (`#ffffff` background, `#180f0b` text).
- **Tab Focus:** Highly visible gold outlines on all interactive elements during keyboard navigation.
