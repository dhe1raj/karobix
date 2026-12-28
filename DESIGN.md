# KAROBIX Design System

Version 3, 28 December 2026. This file is the direction for every KAROBIX screen. Code tokens live in `web/src/index.css` (`@theme` and the layout token block).

Version 3 note: the public website (`karobix.in`) now uses the same tokens and type families as the app. The live tokens are burnt clay `#b6562d` (primary action), warm paper `#f7f4ee` (canvas), white surfaces, espresso `#1d1a17` (text, sidebar and footer), `#6e675e` muted text and `#e8e1d6` lines. Headlines use the self-hosted Newsreader serif and body text uses DM Sans. Small labels and table heads are sentence case at readable sizes, not tracked uppercase. The older hex values printed in sections 2 and 3 are superseded by these tokens and by `web/src/index.css`.

## 1. Product personality

KAROBIX is daily operating software for Indian restaurants and small businesses. It is used at a billing counter, on a phone in a busy dining room, and on a kitchen screen.

It should feel practical, warm, orderly and calm. It speaks in plain words and receipts-style facts. It should not feel like a futuristic AI product, a marketing site or a pile of cards.

Four rules guide layout choices:

1. Each screen follows its job. A kitchen board, an invoice, a floor plan and a document review must not look the same.
2. Numbers are first-class content: right-aligned, tabular, with a clear unit and a clear label.
3. Orange marks action and selection. White and warm off-white carry the work.
4. When a border, alignment and type weight can do the job, do not add a box or a shadow.

## 2. Colour

Brand colours are fixed.

| Token | Hex | Use |
| --- | --- | --- |
| `primary` | `#E99652` | Primary button fill, selected marks, focus accents, chart line |
| `primary-soft` | `#FCE8D5` | Soft fill for active navigation row and selected option |
| `canvas` | `#FFF8F1` | Application background |
| `surface` | `#FFFFFF` | Panels, table surfaces, sheets |
| `ink` | `#292521` | Primary text, dark bars, strong rules |
| `muted` | `#79716B` | Secondary text, labels, hints (never below 12px) |
| `line` | `#F0E2D5` | Panel borders and row dividers |
| `line-strong` | `#8F8276` | Input, select and secondary button borders |
| `success` | `#25845B` | Paid, ready, settled |
| `warning` | `#D99536` | Attention, bill requested, low stock |
| `error` | `#D34F4F` (text/fills use `#B33E3E`/`#8F3030`) | Failed, rejected, due |

Measured contrast: `#211E1B` on `#E99652` = 6.48:1; `#292521` on white = 14.6:1; `#79716B` on white = 4.79:1 and on canvas = 4.55:1; white on `#B33E3E` = 5.71:1; `#25845B` on white = 4.64:1; sidebar text `#E0D8D0` on `#292521` > 9:1.

Rules: never place white text on primary orange. Orange fills carry dark ink. Never signal status by colour alone: use a word or icon as well.

## 3. Typography

Family: `Inter`, then system UI, Segoe UI, Roboto, Noto Sans. No web font request. This keeps the PWA fast and offline-safe.

| Role | Size | Weight | Notes |
| --- | --- | --- | --- |
| Display figure (hero total, progress %) | `clamp(28px, 24px + 1.1vw, 40px)` | 700 | `.kb-display`, tabular |
| Page title `h1` | `clamp(20px, 17px + 0.5vw, 26px)` | 700 | One per page |
| Panel title `h2` | 15px | 600 | Sentence case |
| Section / list title | 13.5 to 14px | 600 | |
| Body | 13.5 to 14px | 400/500 | Line height 1.45 to 1.55 |
| Small / hint | 11.5 to 12.5px | 400/500 | Never below 11px |
| Table head | 11.5px | 600 | Muted, sentence case, no uppercase tracking |
| Kitchen item name | 15.5px | 700 | Read at 1 to 2 metres |
| Kitchen table / token | 24px | 700 | |
| Kicker | 12px | 600 | Muted or brand-800, sentence case |

All money, counts, dates and table numbers use `.kb-num` (`font-variant-numeric: tabular-nums`). No letter-spacing except the logo wordmark. No decorative oversized headlines on working screens.

## 4. Spacing and proportions

Base scale: 2, 4, 8, 12, 16, 20, 24, 32, 40, 48px.

CSS layout tokens (`:root`):

| Token | Comfortable | Compact | Purpose |
| --- | --- | --- | --- |
| `--kb-sidebar-w` | 236px | 224px | Desktop sidebar width |
| `--kb-sidebar-collapsed` | 68px | 68px | Icon rail |
| `--kb-header-h` | 56px | 50px | Sticky top bar |
| `--kb-content-max` | 1480px | 1720px | Main content maximum |
| `--kb-page-x` | `clamp(12px, 0.9vw + 9px, 32px)` | same | Page side margin |
| `--kb-page-y` | `clamp(14px, 0.8vw + 8px, 24px)` | 12px | Page top padding |
| `--kb-nav-h` | 64px | 64px | Mobile bottom navigation height |
| `--kb-row-pad-y` | 11px | 7px | Table and ledger row height |
| `--kb-cell-pad-x` | 16px | 12px | Table cell side padding |
| `--kb-panel-r` | 10px | 10px | Panel corner radius |
| `--kb-touch` | 44px | 44px | Minimum touch target (not reduced by compact) |

Density is a user choice in the sidebar footer (Comfortable / Compact), stored in `localStorage` (`kb_density`) and applied as `data-density` on `<html>`. Compact changes paddings, sidebar width, header height and row height only. Touch targets stay at 44px. Sidebar collapse is stored in `kb_sidebar_collapsed` and applied as `data-sidebar="collapsed"`.

## 5. Surfaces, borders and elevation

- Panel = `.kb-panel`: white surface, 1px `line` border, 10px radius. No shadow.
- Primary working panel = `.kb-panel-primary`: adds a 2px ink rule on top. Use once per view.
- Table rows use hairline dividers. No alternating colours. Hover is a 6% brand tint.
- Shadows exist only on floating layers (dropdowns, dialog, mobile drawer, Go shell on desktop). Never on page panels.
- Radius: controls 7 to 8px, panels and sheets 10px, dialogs 14px. No pill shapes except count dots.

## 6. Components

**Buttons.** Height: small 36px on pointer screens (44px on phones), medium 44px, large 48px. Padding 12 to 20px. Radius 7px. Font 13 to 15px, 600 to 700. Variants: primary (orange fill, dark ink), secondary (white, strong border), ghost, danger (`#B33E3E`), dark (`ink-900`). Loading shows a spinner and disables the control. Focus ring is always visible.

**Forms.** Label above the field, 13px medium. Controls are 44px on phones, 40px on desktop, border `line-strong`, radius 8px, 14 to 15px text. Hints use muted 12px. Errors are written below the field in red-700. Related fields sit in a responsive grid that becomes one column under 480px where text is long. Primary form action sits at the end of the form; mobile sheets keep it in a pinned footer.

**Panels and lists.** A panel has a head (title, one-line description, actions) and a body. Lists use dividers and 11px vertical rhythm (7px in compact). Do not nest a card inside a card. Use `MetricStrip` for a row of figures: label, value, note, hairline dividers, no icons in coloured squares.

**Tables.** `TableWrap` scrolls horizontally inside the panel only (`overflow-x: auto; contain: paint`). Headers are sentence case and 11.5px. Numeric columns are right aligned. Row actions are right aligned. Desktop-only columns use `kb-hide-compact` or a breakpoint class. Where a wide editable table would hide key controls, show record cards instead (Inventory stock on phones, Smart Import draft rows at every width).

**Order tickets.** White panel, 10px radius, 5px status bar on top, 1px border. Table name 24px bold, timer 15px mono, item quantity in a dark 32px block, note in an amber left-ruled strip, action button 54px tall and full width.

**Dialogs and sheets.** Centred modal above 640px, bottom sheet below. Solid scrim `ink-950/55`, no blur. Escape and backdrop close. Close target 44px. Titles are `h2`.

## 7. Navigation

**Desktop (1024px and wider).** Dark ink sidebar (`#292521`) with logo, workspace name, grouped navigation (Overview, Operations, Finance, Supply chain, People, Insights, Workspace, Setup & help), the Go shortcut card, a density switch and a collapse control. The active row is primary-soft with bold ink text and a 3px brand edge bar. Sidebar collapses to a 68px icon rail with tooltips (`title`). Header is white, 56px, with breadcrumb (workspace / business), branch filter, notifications and account menu.

**Tablet and mobile (below 1024px).** Header holds a labelled "Menu" button, compact brand, notifications and account. Navigation lives in a left drawer (full grouped list, branch select, density). A fixed bottom bar holds the four most-used screens for the role plus More: Overview, Orders, Billing, Kitchen (or Tables), More. Implementation specialists get Customers, Help, More. Active tab has a 3px brand rule at the top and bold label.

**KAROBIX Go.** Waiter shell is a 440px phone frame on larger screens and full width on phones. Landscape phones below 560px height use the full width. Masthead: logo, business and branch, sync status, Help and Sign out (all 44px), then a slim row with employee name and shift chip. Bottom tabs: Tables, Menu, Orders, History, Profile.

**Kitchen.** No sidebar. Masthead with brand + "Kitchen", live clock, refresh, back to workspace (if permitted), sign out. Below: status tabs with counts and station filter. Board columns read New tickets → On the line → Ready to serve → Served (when present).

## 8. Page recipes

- **Owner dashboard:** page title "Today's sales"; two-column top band with the revenue trend as the primary panel (hero range total, range switch, dates, area chart) and a typographic "Today at a glance" ledger beside it. Below: live floor ribbon (tables, bill requests, kitchen tickets, low stock), quick action links, recent orders against payments/transactions, branch performance beside best sellers, then a secondary "Sales patterns" grid. No row of eight identical stat cards.
- **Billing:** four-figure strip → left work column (priority Bill requests queue, Open orders, Unpaid invoices) and a right sticky counter rail (Today's collection hero, settlement note, Pending approvals). Phones stack in that order with record rows instead of tables.
- **Inventory:** three-figure strip → low stock callout → one primary panel with underline tabs (Stock, Stock ledger, Transfers, Recipes), search in the panel head. Phones show ingredient records with big on-hand figure and 44px actions; tablets/desktop show a dense stock ledger table.
- **Smart Import review:** tabs (New import, Review drafts and history). History is a 300px job list beside a document workspace: file identity, four-figure review summary (drafts, approved, needs a look, rejected), warnings, then draft cards with labelled inputs, confidence tag, warning strip, Save/Reject, and an approval bar. No wide editable grid that pushes columns off screen.
- **Onboarding tracker:** progress band (percent, task and checklist counts, launch actions, progress bar), then main column with pending approvals, a ten-phase vertical timeline (numbered nodes, per-phase completion, task cards) and feedback; sticky right rail with Launch checklist, specialist access (authorise / active scope / revoke / sessions) and shared files.
- **Help Centre:** search bar, then a 290px topic index grouped by category with an active left rule, and a document reader panel with title, summary and 76ch body width.
- **Waiter tables:** title and refresh, four-part floor ledger (Free, Occupied, Bill due, Reserved), full-width dark "New takeaway order" bar, area headings, 124px table tiles with a 4px status edge, large table number, plain status tag, amount and item count or seat count.
- **Waiter menu and cart:** title with table context, search, underline category tabs, one bordered panel of dish rows (56px thumb, veg mark, name, price, options note, add button or "n in cart"). Sticky dark cart bar with orange "Review order" block. Cart sheet lists lines with 44px quantity controls, notes, guest and order fields, estimate panel, and one full-width "Send to kitchen" action.

## 9. Charts and data

Recharts only. Orange line with soft orange area for money over time; ink or brown bars for periods; thin dotted warm grid lines, no vertical grid for time series. Axis text 10 to 11px muted. Tooltips: white, 8px radius, 1px border, small shadow. Every chart has a title, the period and, where useful, the total in the head. Payment methods use labelled bars with amounts, not a pie alone. Empty charts show a sentence, not an empty plot.

## 10. Responsive behaviour

Breakpoints: 320–359 small phone, 360–390 phone, 391–480 large phone, 481–767 small tablet, 768–1023 tablet, 1024–1279 small laptop, 1280–1599 desktop, 1600+ large desktop. Tailwind breakpoints used: `sm` 640, `md` 768, `lg` 1024, `xl` 1280, `2xl` 1536, plus targeted `min-[400px]` for card fields and `min-[1536px]` for two-column review cards.

- No fixed page width. Main content uses fluid margins and a token max width.
- Grid and flex children shrink (`min-width: 0`); tables scroll inside their own wrap with `contain: paint`.
- KAROBIX Go uses its own shell: phone portrait, phone landscape full-width compact header, tablet/desktop phone frame.
- Kitchen board is one column on phones, two on tablets, three or four on desktop.
- Touch targets: minimum 44px on phones, including nav rows, quantity steppers, sheet close, icon buttons.

## 11. Accessibility

- WCAG AA contrast for text and UI borders; measured pairs in section 2 and in the audit.
- Visible 2px focus outline everywhere; lighter outline on dark surfaces.
- Semantic landmarks: `header`, `nav` with labels, `main`, `aside`, `section` with `aria-labelledby` where a heading exists. One `h1` per page.
- Tabs use `role="tablist"`, `role="tab"`, `aria-selected`. Segmented controls use `aria-pressed`. Progress bars expose `role="progressbar"` with values. Inputs have labels or `aria-label`. Icon-only buttons have `aria-label`. Decorative icons are `aria-hidden`.
- Status always has text. Motion respects `prefers-reduced-motion`. Print rules hide navigation and controls.
- Zoom to 200%: layout uses rem-free fixed pixel sizes only for small labels; panels wrap; not fully verified (see audit).

## 12. Prohibited patterns

- Glassmorphism, frosted panels, backdrop blur, translucent floating cards, glow, neon.
- Gradients as background decoration (chart area fills are the only gradient).
- Purple-blue palettes, mesh backgrounds, decorative doodles, sparkle icons.
- White on primary orange; red-500 fills with white text; muted text below 12px.
- Identical card grids for unrelated workflows; icon inside a coloured square beside every number.
- Em dashes in copy. Wide-tracked uppercase labels.
- Decorative pills for filters and tabs; radius above 14px outside modals.
- Fake statistics, testimonials, logos or security claims.
- Placebo controls. Every button performs its real action.
