# SmartFood — design brief

## 1. Product

SmartFood is a Russian grocery catalogue that answers three questions, in this order:

1. **What does it cost** — best observed price across retail chains, with a freshness timestamp.
2. **What is inside it** — protein / fat / carbs / kcal per 100 g, and ingredient flags.
3. **How much do we trust that** — every value carries a confidence state (confirmed, likely, unknown, conflict) and an observation time.

It is a **tool**, not a marketing page. Users arrive with an intent ("which oatmeal is cheapest and has enough protein"), scan a grid, open one drawer, and compare up to three items side by side.

## 2. Audience

Price-conscious, ingredient-conscious shoppers in Russian-speaking retail markets. They read Cyrillic fluently, compare numbers, and distrust marketing claims. Low tolerance for decoration that competes with the numbers.

## 3. Design intent

**Design Read:** Reading this as: a dense catalogue tool for Russian-speaking shoppers, in an editorial price-list / quiet utility style, dial ENERGY 1 / RHYTHM 2 / MOTION 2.

**Editorial price-list, not dashboard.** The reference image is a printed grocery price tag or an ingredient label: aligned tabular columns, hairline rules, no colour noise, every number in the same place in every card. The grid should read as a *column of comparable rows*, not a collection of decorated boxes.

- **CRAFT_LEVEL 8** — run the Polish Pass.
- **VISUAL_DENSITY 7** — dense enough to compare 48 products without scrolling forever; not a spreadsheet.
- **MOTION_INTENSITY 4** — hovers, overlay enter/exit, and a quiet solid skeleton state. No scroll-jacking, no magnetic cursor, no parallax. A price tool must feel instant.
- **DESIGN_VARIANCE 5** — the card grid is symmetric on purpose (they are peer items in a collection, so uniformity is correct). The variance budget is spent on the *shell*: the sidebar gets a real brand mark, the toolbar gets a segmented sort control, and the card interior is composed rather than stacked.

## 4. Voice

Russian, plain, specific, second person. No marketing adjectives. Numbers carry the claim.

- Say what happened: «Часть цен могла устареть», not «Данные обновляются».
- Name the remedy: «Ослабьте health-фильтры», not «Попробуйте изменить параметры».
- No exclamation marks, no em-dash chains, no ALL-CAPS headings.
- Eyebrow labels are permitted at 11–12 px with wide tracking, but **at most one per three sections**. The filter panel is the only place they belong.

## 5. Constraints

- Stack is fixed: **React 19 + Vite + vanilla CSS in one global stylesheet** (`apps/web/src/styles.css`). Do not introduce Tailwind or CSS-in-JS. Every colour, size, duration and easing must come from a CSS custom property.
- Icons: **`lucide-react` only**. Never mix in a second icon set, never use emoji or text glyphs (`+`, `✓`) where an icon exists.
- No webfont download. The stack is a system font chain with `Inter` first, so a machine that has Inter gets it and a machine that does not still gets a correct system face. No `@font-face` CDN link, no FOUT.
- Copy stays Russian. No new copy in English.
- Motion must collapse under `prefers-reduced-motion: reduce`.
- Every interactive target is at least 44 × 44 px on touch widths.

## 6. Learned constraints


### No `mix-blend-mode` for product imagery

`mix-blend-mode: multiply` on `.product-image img` was meant to dissolve
white-background pack shots into the tile. It only works over a light
backdrop — over a dark one it multiplies the photo by the surface and the
product goes almost black. Shipped, it read as a rendering bug.

**Why:** a blend mode is a trick that couples a colour decision to the
surface behind it. Any surface that changes with the theme breaks it, and the
failure is silent — the image still "renders", it is just unreadable.

**How to apply:** to seat product photography, set an explicit light tile
(`--sf-bg-photo`: white in light, `oklch(0.906 0.004 264)` in dark) and use
plain `object-fit: contain`. Check any blend or filter rule against **both**
themes before shipping it.

### Fallback on load failure, not on a missing URL

The card rendered the monogram only when `imageUrl` was null. An exporter that
writes a placeholder host or a site logo produced an empty box that read as a
broken product. `ProductImage` swaps to the monogram on `onError`.

**Why:** the reliability of an image URL is a property of the exporter, not of
the data model, so the UI has to absorb the failure rather than assume the URL
resolved.

## 7. Signature detail

**The price-led card.** A shopper comparing oatmeal does not read cards, they
scan a column. So a card is three zones split by hairlines: identity (image,
name, brand), numbers (price as the largest element on the card, with the unit
price beside it, because two packs rarely cost the same per 100 g) and trust
(freshness dot and confidence dot sharing one line, then ingredient flags). The
four macro columns keep their hairline rules and tabular figures, so digits
align down the whole catalogue. Every row has a fixed height, which means a
long product name never shifts the price sideways.

**Why three columns.** At a 336 px minimum the catalogue rendered two columns
on a 1440 px screen, so scrolling started before any comparison was possible.
At 300 px it renders three: twelve products are visible at once, and the macro
rules of neighbouring cards line up into continuous vertical columns.

## 8. What this UI must never do

- No gradient hero, no glow, no blurred colour blobs, no glassmorphism.
- No colour-coded pill for a status a dot can carry.
- No identical "icon + heading + text" feature grid.
- No `transition: all`. Every transition lists its properties.
- No spring/bounce easing. Decelerate on enter, accelerate on exit, exit faster than enter.
- No accent-coloured large surfaces. The accent appears 3–5 times per viewport, on the primary action, the active sort state, the focus ring, and the selection check.
