# SmartFood — token decisions

Authoritative values. `apps/web/src/styles.css` is the implementation and must match this file. If they disagree, the stylesheet is wrong.

## Accent

**Ink violet**, `oklch(0.52 0.16 292)` at the base step.

The previous accent was `#1476d4` — a default blue, which is the single most recognisable "AI wrote this" tell, and it collided with the blue focus outline. Ink violet is far enough from the semantic green / amber / red family to never be mistaken for status, and at chroma 0.16 used flat it does not read as the purple-gradient cliché. The app is a *tool*: violet ink reads as precise, not as decoration.

Semantic colours are reserved for **status only**, always paired with a dot or a word, never as a large fill.

## Three layers

1. **Primitive** — `--sf-n-*` (neutral ramp), `--sf-a-*` (accent ramp), spacing, radius, type, shadow, motion, z-index. No component may reference a primitive directly.
2. **Semantic** — `--sf-bg-*`, `--sf-fg-*`, `--sf-border-*`, `--sf-status-*`. Components reference only these.
3. **Component** — the small set of composite tokens a component family shares (card padding, drawer width, focus ring width).

## Neutral ramp

Cool-neutral, OKLCH, hue 264, chroma ≤ 0.014. Cool enough to sit with the violet accent, neutral enough not to tint.

| Token | Light value | Role |
| --- | --- | --- |
| `--sf-n-0` | `oklch(1 0 0)` | surface |
| `--sf-n-50` | `oklch(0.977 0.003 264)` | canvas |
| `--sf-n-100` | `oklch(0.955 0.004 264)` | sunken / hover |
| `--sf-n-200` | `oklch(0.912 0.005 264)` | border default |
| `--sf-n-300` | `oklch(0.851 0.007 264)` | border strong |
| `--sf-n-400` | `oklch(0.722 0.010 264)` | disabled text |
| `--sf-n-500` | `oklch(0.596 0.012 264)` | subtle text |
| `--sf-n-600` | `oklch(0.482 0.013 264)` | muted text |
| `--sf-n-700` | `oklch(0.392 0.013 264)` | strong text |
| `--sf-n-900` | `oklch(0.224 0.012 264)` | ink |
| `--sf-n-950` | `oklch(0.171 0.011 264)` | ink max |

## Accent ramp

Hue 292. Steps 50/100/200 for tinted backgrounds, 600 for solid fills, 700 for accent text on light, 400 for accent text on dark.

`--sf-a-50 oklch(0.965 0.014 292)` · `--sf-a-100 oklch(0.926 0.032 292)` · `--sf-a-200 oklch(0.876 0.058 292)` · `--sf-a-400 oklch(0.652 0.165 292)` · `--sf-a-600 oklch(0.520 0.170 292)` · `--sf-a-700 oklch(0.452 0.152 292)`

## Type

```
--sf-font-sans: "Inter", ui-sans-serif, system-ui, -apple-system, "Segoe UI Variable Text", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif
--sf-font-mono: ui-monospace, "SF Mono", "Cascadia Code", "JetBrains Mono", Menlo, Consolas, monospace
```

Two families, both with a named role: **sans** for all UI text, **mono** reserved for numeric data in the macro rail and the comparison table so columns align even if the sans falls back to a wider face.

| Token | Size | Use |
| --- | --- | --- |
| `--sf-text-2xs` | 11 px | eyebrow labels, tracked |
| `--sf-text-xs` | 12 px | meta, timestamps |
| `--sf-text-sm` | 13 px | dense table cells, badge labels |
| `--sf-text-base` | 14 px | body, controls |
| `--sf-text-md` | 15 px | card titles |
| `--sf-text-lg` | 17 px | section headings |
| `--sf-text-xl` | 20 px | drawer headings |
| `--sf-text-2xl` | 24 px | app title |
| `--sf-text-3xl` | 30 px | hero prices |

Tracking: `--sf-track-tight: -0.022em` (≥ 24 px), `--sf-track-snug: -0.012em` (17–20 px), `--sf-track-normal: 0`, `--sf-track-wide: 0.07em` (11–12 px labels only).

Line heights: `--sf-leading-tight: 1.15` (≥ 24 px), `--sf-leading-snug: 1.3`, `--sf-leading-normal: 1.5`, `--sf-leading-relaxed: 1.62` (body paragraphs).

## Radius — varied on purpose

Uniform radius is a stamped-out look. Step deliberately:

| Token | Value | Used by |
| --- | --- | --- |
| `--sf-radius-xs` | 4 px | status dots, inline swatches |
| `--sf-radius-sm` | 6 px | inputs, chips, buttons, badges |
| `--sf-radius-md` | 10 px | product cards, notices, offer cards |
| `--sf-radius-lg` | 14 px | drawers, modals, filter sheet |
| `--sf-radius-pill` | 999 px | avatar / count bubbles only |

## Spacing

4 px base. `--sf-space-1: 4` … `--sf-space-2: 8` · `--sf-space-3: 12` · `--sf-space-4: 16` · `--sf-space-5: 20` · `--sf-space-6: 24` · `--sf-space-8: 32` · `--sf-space-10: 40` · `--sf-space-12: 48` · `--sf-space-16: 64`.

## Elevation — layered, never flat

Every shadow is ambient + direct. A border alone is not a surface.

```
--sf-shadow-xs:  0 1px 1px oklch(0.171 0.011 264 / .04)
--sf-shadow-sm:  0 1px 1px oklch(0.171 0.011 264 / .04), 0 1px 2px oklch(0.171 0.011 264 / .05)
--sf-shadow-md:  0 1px 1px oklch(0.171 0.011 264 / .04), 0 2px 4px oklch(0.171 0.011 264 / .05)
--sf-shadow-lg:  0 1px 2px oklch(0.171 0.011 264 / .05), 0 8px 16px -4px oklch(0.171 0.011 264 / .08)
--sf-shadow-xl:  0 2px 4px oklch(0.171 0.011 264 / .05), 0 24px 48px -12px oklch(0.171 0.011 264 / .18)
```

In dark mode shadows are nearly invisible; elevation there comes from a **surface tint** (`--sf-bg-raised` sits lighter than `--sf-bg-surface`) plus a hairline. Both layers stay.

## Motion

Decision ladder applied: hover / list navigation is under 150 ms, overlays are 260 ms in and 180 ms out. No bounce, no spring, no elastic.

```
--sf-dur-fast: 120ms    colour, opacity, border
--sf-dur-base: 180ms    hover, small UI
--sf-dur-slow: 260ms    overlays entering
--sf-dur-slower: 360ms  overlay display/visibility bookkeeping only

--sf-ease-standard:  cubic-bezier(0.2, 0, 1, 1)      decelerate — enters
--sf-ease-exit:      cubic-bezier(0.4, 0, 1, 1)      accelerate — exits
```

Exit duration is 180 ms against a 260 ms enter: **exit faster than enter**.

`@media (prefers-reduced-motion: reduce)` sets `--sf-dur-fast/base/slow/slower` to `0.01ms` and disables the skeleton shimmer, so the whole motion system collapses from one place instead of per-component overrides.

## Dark theme

Both schemes are authored, not inverted. Dark is a *different* set of choices:

- Neutrals re-stepped, not flipped: hue 264, chroma lowered, lightness spread wider so surfaces separate.
- The accent lightens to `--sf-a-400` for text and keeps `--sf-a-500`-ish for fills, so it does not vibrate on a dark ground.
- Semantic hues shift lighter and lose chroma, because a saturated `#0b6541` on `oklch(0.2)` fails contrast.
- Shadows drop to a hairline; elevation is carried by surface tint.

`color-scheme: light dark` is declared so native controls, scrollbars and the canvas behind the app follow.

## Semantic mapping (light)

```
--sf-bg-canvas:      --sf-n-50
--sf-bg-surface:     --sf-n-0
--sf-bg-raised:      --sf-n-0
--sf-bg-sunken:      --sf-n-50
--sf-bg-inset:       --sf-n-100
--sf-bg-hover:       --sf-n-100
--sf-bg-active:      --sf-n-200
--sf-bg-accent-subtle: --sf-a-50
--sf-fg-default:     --sf-n-900
--sf-fg-strong:      --sf-n-950
--sf-fg-muted:       --sf-n-600
--sf-fg-subtle:      --sf-n-500
--sf-fg-disabled:    --sf-n-400
--sf-fg-accent:      --sf-a-700
--sf-fg-onaccent:    --sf-n-0    see the dark note below
--sf-border-subtle:  --sf-n-100
--sf-border-default: --sf-n-200
--sf-border-strong:  --sf-n-300
```

Status (both schemes, hue fixed, only lightness/chroma move):

```
--sf-status-good:    oklch(0.523 0.121 155)   confirmed, fresh, cheaper
--sf-status-warn:    oklch(0.611 0.129 68)    stale price, low confidence
--sf-status-bad:     oklch(0.532 0.176 27)    conflict, flagged ingredient
--sf-status-neutral: --sf-n-400              unknown
```

`--sf-bg-active` is one step darker than `--sf-bg-hover`. It exists for
controls that sit *on* an inset surface (the search field's clear button), where
hovering needs to move away from the fill underneath rather than toward it.

`--sf-fg-onaccent` inverts in dark. The high-contrast fill is near-black in
light and near-white in dark, so the ink that sits on it inverts with it. The
light-theme value is the only one that would fail here; keeping the mapping
explicit is what stops a primary button rendering white-on-white.
```
