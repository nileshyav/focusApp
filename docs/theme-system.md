# Theme System & Charcoal Black Accessibility Specification

This document captures the agreed design for adding **Charcoal Black** (`data-theme="charcoal"`) as the default Workspace theme, resolving existing hardcoded styling issues across all 7 themes, and enforcing WCAG-verified font visibility and accessibility.

> Domain terminology (`Charcoal Black`, `Night Glass`, `Workspace`, `Workspace Snapshot`) is defined in [CONTEXT.md](../CONTEXT.md).

---

## 1. Problems Identified in the Current Styling

1. **Hardcoded Tailwind colors override DaisyUI themes**: [templates/index.html](../templates/index.html), [templates/performance.html](../templates/performance.html), [static/js/workspace.js](../static/js/workspace.js), [static/js/taskModal.js](../static/js/taskModal.js), and [static/js/formatters.js](../static/js/formatters.js) apply fixed classes such as `bg-slate-950`, `bg-slate-900/70`, `text-slate-100`, `text-slate-400`, `border-white/10`, and `text-indigo-400`. Changing `data-theme` only updates DaisyUI components while leaving backgrounds, cards, modals, and text stuck in `Night Glass` slate.
2. **Chart.js does not follow themes**: [static/js/charts.js](../static/js/charts.js) hardcodes `#cbd5e1` / `#94a3b8` text and `rgba(255, 255, 255, 0.05)` gridlines and does not update charts when `#theme-selector` changes on `/performance`.
3. **Default theme & snapshot fallback**: [static/js/uiShell.js](../static/js/uiShell.js) (`THEME_KEY = "pomodoro_ui_theme"`), [static/js/snapshotStore.js](../static/js/snapshotStore.js), both HTML templates, and [tests/test_app_shell.py](../tests/test_app_shell.py) currently assume `"night"` as the default theme and an exact 6-theme list.

---

## 2. Architecture: Semantic CSS Theme Tokens + DaisyUI v4

All themed surfaces, typography, borders, accents, focus rings, and chart colors will be driven by CSS custom properties scoped by `[data-theme="..."]` in [static/css/app.css](../static/css/app.css), paired with DaisyUI 4.7.2 OKLCH theme variables (`--p`, `--pc`, `--s`, `--sc`, `--b1`, `--b2`, `--b3`, `--bc`, `--in`, `--su`, `--wa`, `--er`, etc.).

### Core Semantic Token Contract

| Token | Purpose |
| :--- | :--- |
| `--surface-canvas` | Page `<body>` background color |
| `--surface-card` | Elevated panel / card / modal background (supports subtle translucent glass) |
| `--surface-elevated` | Nested inputs, controls, badges, and drag bars |
| `--surface-elevated-hover` | Hover state for nested items / task rows |
| `--bg-glow-1`, `--bg-glow-2` | Subtle ambient radial gradients on `<body>` |
| `--border-subtle`, `--border-strong` | Hairline dividers and interactive control borders |
| `--text-primary` | Main headings, body text, and task titles |
| `--text-secondary` | Subtitles, metadata labels, and secondary UI copy |
| `--text-muted` | Completed strikethrough text, empty states, placeholders |
| `--accent-primary` | Primary CTA backgrounds, active badges, focus outline |
| `--accent-contrast` | Foreground text/icon color rendered on `--accent-primary` |
| `--accent-text` | Accent text, timer digits, and interactive links |
| `--status-success`, `--status-warning`, `--status-error` | Semantic priority/alert foreground & border colors |
| `--chart-text`, `--chart-muted`, `--chart-grid`, `--chart-series-*` | Dynamic colors read by [static/js/charts.js](../static/js/charts.js) |

---

## 3. Charcoal Black (`data-theme="charcoal"`) Visual & WCAG Spec

### Design Direction
- **Default Theme**: First-time visitors start on `charcoal` (`🖤 Charcoal Black`, placed first in `#theme-selector`).
- **Subtle Tinted Glass**: Retains gentle frosted translucency (`rgba(26, 26, 31, 0.88)` with `backdrop-filter: blur`) and a restrained ambient glow over a deep charcoal canvas (`#121215`), keeping layer separation clear without background bleed hurting font edges.
- **Anti-Halation Typography**: Uses soft off-white (`#F4F4F5`) rather than pure `#FFFFFF` to reduce dark-mode eye strain/halation, paired with **Sky Cyan** (`#38BDF8` / `#7DD3FC`) for sharp readability on charcoal.

### Verified Contrast Ratios (WCAG 2.1)

| Foreground Token | Color | On Canvas (`#121215`) | On Card (`#1A1A1F`) | On Elevated (`#222228`) | Standard Met |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `--text-primary` | `#F4F4F5` | 17.01:1 | 15.77:1 | 14.39:1 | WCAG AAA |
| `--text-secondary` | `#B4B4BE` | 9.09:1 | 8.43:1 | 7.69:1 | WCAG AAA |
| `--text-muted` | `#9494A0` | 6.24:1 | 5.78:1 | 5.28:1 | WCAG AA |
| `--accent-text` | `#7DD3FC` | 11.22:1 | 10.40:1 | 9.49:1 | WCAG AAA |
| `--accent-primary` | `#38BDF8` | 8.73:1 | 8.09:1 | 7.38:1 | WCAG AAA |
| `--status-success` | `#34D399` | 9.73:1 | 9.02:1 | 8.23:1 | WCAG AAA |
| `--status-warning` | `#FBBF24` | 11.20:1 | 10.38:1 | 9.48:1 | WCAG AAA |
| `--status-error` | `#FB7185` | 6.95:1 | 6.44:1 | 5.88:1 | WCAG AA+ |
| `--accent-contrast` on `--accent-primary` | `#09090B` on `#38BDF8` | — | — | **9.29:1** | WCAG AAA |

---

## 4. Accessibility Ergonomics

1. **Solid High-Contrast Headings & CTAs**: `<h1>` page titles and primary navigation/action buttons render using solid `--text-primary` / `--accent-primary` + `--accent-contrast` tokens in `charcoal` (avoiding `bg-clip-text text-transparent` clipping artifacts).
2. **Native `color-scheme` Sync**:
   - `color-scheme: dark` on `charcoal`, `night`, `dracula`, `dim`, and `synthwave`.
   - `color-scheme: light` on `emerald` and `cyberpunk`.
   Ensures native `<select>` popups, scrollbars, and `<input type="date">` pickers stay legible.
3. **Keyboard `:focus-visible` Outlines**: Consistent `2px solid var(--accent-primary)` outline with `2px` offset across buttons, inputs, selects, checkboxes, `.timer-digit`, and clickable task titles.
4. **Reduced Motion**: Respect `@media (prefers-reduced-motion: reduce)` by disabling hover scale transforms and non-essential transitions.

---

## 5. Seven-Theme Parity, Pre-Paint Sync & Live Charts

- **Theme Selector Order** (identical across [templates/index.html](../templates/index.html) and [templates/performance.html](../templates/performance.html)):
  `["charcoal", "night", "dracula", "dim", "cyberpunk", "synthwave", "emerald"]`
  - `Night Glass` (`night`) retains its existing dark slate + indigo glass aesthetic.
  - `Dracula Dark` (`dracula`), `Nordic Dim` (`dim`), `Synthwave Retro` (`synthwave`), `Cyberpunk Glow` (`cyberpunk`), and `Emerald Mint` (`emerald`, light mode) each receive matching semantic token definitions so switching themes never leaves mismatched dark-slate panels or invisible text.
- **Pre-Paint Theme Sync (No Flash)**: Both HTML templates default to `data-theme="charcoal"` and run a small inline `<head>` script reading `localStorage.getItem("pomodoro_ui_theme")` (validating against the 7 allowed themes, falling back to `"charcoal"`) before first paint.
- **Snapshot Portability**: [static/js/snapshotStore.js](../static/js/snapshotStore.js) defaults exported `preferences.theme` to `"charcoal"` when unset and validates imported themes safely in [static/js/uiShell.js](../static/js/uiShell.js).
- **Live Chart.js Re-Theming**: [static/js/charts.js](../static/js/charts.js) reads computed CSS theme tokens from `document.documentElement` and updates/redraws active Chart.js instances whenever `#theme-selector` fires a theme change event.

---

## 6. Verification Checklist (When Implementing)

- Update [tests/test_app_shell.py](../tests/test_app_shell.py) (`test_theme_selector_parity_and_persistence`) to assert the 7-theme order and `"charcoal"` as the default `data-theme`.
- Verify [tests/test_snapshot_browser.py](../tests/test_snapshot_browser.py) passes with `"charcoal"` default export/import fallback and explicit theme preservation.
- Add Playwright checks confirming `charcoal` computed background/text colors, accessible contrast, `emerald` light-mode switch parity, and live Chart.js color updates on `/performance`.
- Run full test suite (`uv run pytest`).
