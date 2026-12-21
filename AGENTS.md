---
description: Cocollab Desktop Client frontend design rules (Claude × macOS aesthetic, typography scale, warm neutral palette, and anti-clutter budgets).
---

# Cocollab Desktop Client Rules

## Frontend Design Standard (Mandatory)

Before changing any UI in `electron/shell.html`, `electron/study.css`, `electron/study.js`, or `plugins/brand-cocollab-ui/*`:

1. **Consult Skill & Spec**: Read `.agents/skills/frontend-design/SKILL.md` and `docs/FRONTEND_DESIGN_RULES.md`.
2. **Style Target**: **Claude editorial warmth × macOS desktop quiet layers × Linear high-signal restraint**. Use the unified warm-paper neutral ladder (`#FAF9F7` / `#F3F2EE` / `#FFFFFF`), warm charcoal ink (`#1C1B19` / `#57544E` / `#8A867E` / `#B5B1A8`), 1px translucent hairlines, and a single restrained accent token.
3. **Typography Discipline**:
   - Only 6 integer sizes: `24 / 16 / 14 / 13 / 12 / 11px` (desktop body baseline `13px`; zero fractional px; zero `< 11px`).
   - Only 3 weights: `400 / 500 / 600` (Windows CJK safe; never `450 / 550 / 650`).
   - Always enable `font-variant-numeric: tabular-nums` on counts, versions, and dates; use `…` (`U+2026`).
4. **Hard Anti-Clutter Budgets**:
   - **Max 1 `.primary` filled button per viewport**.
   - **Max 1 colored status badge per list row** (actionable states only; static attributes like kind/version/branch count stay quiet).
   - **Single-row breadcrumb header** (never duplicate `← 返回` bars or repeat sidebar links).
   - **Concise copy**: Verb buttons ≤ 4 chars; no repeated prefixes (e.g., `本地`), no decorative badges (`协作版`, `云端`, `/`), no toolbar `?` icons or tutorial subtitles.
   - **Surface & Geometry**: Strict `4/8/12/16/24/32px` grid, concentric radii (`6/8/12/16px`), no border-on-border card nesting.
5. **Pre-Ship Verification**: Run `node --test tests/study.test.cjs` and Electron `tests/study-ui.cjs`, then visually inspect captured screenshots before building or releasing.
