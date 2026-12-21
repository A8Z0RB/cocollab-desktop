---
name: frontend-design
description: >-
  Craft calm, refined, high-signal desktop and web interfaces inspired by
  Claude (warm editorial clarity), macOS HIG (layered quiet surfaces and crisp
  hairlines), Linear (luminance hierarchy and restraint), and Vercel Web
  Interface Guidelines (micro-typography and optical precision). Use before
  designing, refactoring, or reviewing any Cocollab UI, CSS token, layout, or
  component.
---

# Frontend Design Skill (Claude × macOS × High-Signal Desktop Craft)

Apply this skill **before** writing or modifying any UI markup, CSS, or component layout. Its goal is to eliminate visual noise, badge soup, inconsistent typography, and generic "AI admin dashboard" aesthetics.

## 1. Pre-Code Design Commitment (Plan Before Editing)

Before touching CSS or templates, explicitly verify five decisions:
1. **Visual Anchor**: What is the **single** primary element the user's eye should land on first?
2. **Primary CTA Budget**: Which **one** button is `.primary` in this viewport? Every other button must step down to secondary, ghost, or overflow (`···` / dropdown).
3. **Surface Ladder**: Which layer is background canvas, which is quiet sidebar, and which is elevated content? Never place a bordered card inside another bordered card unless an explicit semantic split requires it.
4. **Copy Pruning**: Cut every decorative badge, repeated prefix, instructional subtitle, and `?` icon that does not prevent an irreversible mistake. Move secondary explanations to hover `title` or progressive disclosure.
5. **Token Compliance**: Use only approved tokens from `docs/FRONTEND_DESIGN_RULES.md` — zero arbitrary pixel sizes, zero half-pixel font sizes, zero non-standard font weights.

## 2. Four Core Design Pillars

### A. Claude Editorial Calm (Anthropic Design Language)
- **Warm Paper Neutrals over Cold Admin Grays**: Base canvases and sidebars use subtle warm stone/alabaster undertones (`#FAF9F7`, `#F4F3EF`) rather than sterile clinical blue-gray (`#F4F7FB`).
- **Soft Near-Black Ink**: Primary text uses warm charcoal (`#1C1B19`) instead of harsh `#000000` or navy-black, paired with 4 clear ink tiers (`primary / secondary / tertiary / muted`).
- **Generous Whitespace & Reading Rhythm**: Let content breathe. Separate sections with whitespace and subtle luminance shifts before reaching for borders.
- **Ring-First Depth**: Prefer hairline 1px translucent borders (`rgba(28, 25, 23, 0.08)`) and tight micro-rings over heavy blurred drop shadows.

### B. Apple macOS Human Interface Guidelines (Desktop Precision)
- **Desktop Baseline = 13px**: Desktop pointer UIs read best at `13px` body / `13px` control text, never bloated mobile sizes and never unreadable `< 11px` micro-text.
- **Strict 4px / 8px Spatial Grid**: All spacing, padding, and gaps follow `4 / 8 / 12 / 16 / 24 / 32px`.
- **Concentric Radii**: Child radius must always be strictly smaller than parent radius (`r_inner = max(4px, r_outer - padding)`).
- **Progressive Disclosure**: Secondary row actions (edit, delete, copy, more) stay quiet or reveal smoothly on hover rather than cluttering every row permanently.
- **Restrained Motion**: Transitions stay between `120ms–200ms` with smooth deceleration (`cubic-bezier(0.2, 0.8, 0.2, 1)`). Never bounce or float gratuitously.

### C. Linear & High-Signal Discipline (Anti-Clutter)
- **Luminance Over Color**: Organize 90%+ of the interface with neutral tonal steps. Reserve chromatic color strictly for the **single** brand accent and genuine semantic alerts (error / pending action).
- **No Badge Soup**: Status indicators default to a quiet `6px` dot or plain muted text. Colored pill badges are reserved for urgent states (e.g., pending approval, conflict, error) — never for static metadata like `"云端"`, `"主分支"`, `"/"`, or `"0"`.
- **Single Navigation Header**: Never stack two back bars or repeat sidebar navigation links in page headers.

### D. Vercel Web Interface Guidelines (Micro-Typography & Polish)
- **True Typographic Punctuation**: Use `…` (`U+2026`) instead of `...`; keep loading states stable in width with trailing `…` (e.g. `保存中…`).
- **Tabular Numerals**: Always set `font-variant-numeric: tabular-nums` on version numbers, counts, dates, timestamps, and metrics.
- **Heading Balance & Truncation**: Apply `text-wrap: balance` on display/page headings; ensure every flex text child has `min-width: 0` with `overflow: hidden; text-overflow: ellipsis` where single-line truncation is expected.
- **No Dead Click Zones**: Pad interactive list rows internally instead of leaving unclickable gaps between adjacent rows; keep icon buttons at least `28×28px` hit area with `aria-label` and `title`.
- **Cross-Platform Weight Safety**: Only use standard CSS weights `400`, `500`, `600` (avoid `450 / 550 / 650`, which snap unpredictably to `400` or `700` on Windows Microsoft YaHei).

## 3. Anti-AI-Slop Red Flags (Reject Immediately)

If a draft UI exhibits any of the following, stop and simplify before shipping:
- More than **1** filled `.primary` CTA button visible in the same viewport.
- More than **1** colored pill badge on a single list row.
- Decorative separator characters (`/`, `·`) wrapped in pill backgrounds.
- Repeated contextual prefixes (e.g., `"本地 · 工作区"` followed by `"本地规范"`, `"本地 Skills"`, `"本地资料"`).
- Explanatory sentences or `?` help circles scattered across normal toolbars.
- Arbitrary fractional font sizes (`10.5px`, `11.5px`, `12.5px`, `13.5px`, `14.5px`, `16.5px`) or mixing > 2 border-radius styles in the same group.
- Full-width bright primary buttons inside collection cards (use slim clickable rows or quiet ghost links instead).

## 4. Mandatory Verification Workflow

1. Audit touched screens against `docs/FRONTEND_DESIGN_RULES.md`.
2. Run unit tests and UI screenshot regression (`tests/study-ui.cjs`).
3. **Visually inspect every captured PNG screenshot** (`read_file`) to verify:
   - Clear 3-second visual hierarchy (title → primary content → secondary controls).
   - Zero overlapping labels, clipped Chinese text, or accidental horizontal scrollbars.
   - Calm neutral balance with strictly restrained accent usage.
