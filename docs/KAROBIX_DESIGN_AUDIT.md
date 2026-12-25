# KAROBIX Design Audit and Redesign Record

Date: 24 December 2026
Scope: complete visual and interaction redesign pass on the working tree (not committed, not deployed).
Environment: Bun, Hono, React, Vite, Tailwind CSS 4, SQLite. Production build served on a local QA copy on port 3301 with a copied database (`data/redesign-browser.db`) and copied uploads. The main `data/onepos.db` was not modified.

Companion document: `DESIGN.md` (design system, tokens and rules).

## 0. Second pass: token application to all remaining screens

After the first pass (sections 1-9 below), a second pass applied the design tokens to every remaining screen. This included:
- Replacing `slate-*` colour classes with `ink-*`, `muted`, `line` and `canvas` tokens across 25 page files and shared components.
- Replacing `rounded-2xl`/`rounded-xl` with `rounded-[10px]` (panel radius).
- Replacing `bg-slate-50/70` table headers with `bg-canvas`.
- Replacing `bg-slate-100` surfaces with `bg-canvas`.
- Updating the `slate` badge tone to use `bg-canvas` and `ring-line`.
- Removing `blur-3xl` decorative blurs from the login page.
- Fixing remaining `slate-300`/`slate-400` references in guards, RecipeEditor, KitchenBoard, GoMenu, GoHistory, MenuPage, Attendance, InvoiceDetail, Reports.

All 35 backend tests still pass. Typecheck and build pass.

## 1. What this pass changed

This pass changed composition, hierarchy and interaction patterns, not only colour or radius.

### Design system and shell
- Rewrote `DESIGN.md` with the design direction, tokens, component sizes, navigation, page recipes, responsive rules and prohibited patterns.
- Added layout and density tokens to `web/src/index.css`: sidebar width (236px / 224px compact / 68px collapsed), header height (56px / 50px), content maximum (1480px / 1720px), fluid page margin and padding, bottom navigation height, row and cell padding, panel radius, 44px touch target, 2px ink top rule and a brand top rule.
- Added readable contrast utilities: `text-ink-800`, `text-ink-700`, `text-ink-600`, `text-red-700`, `border-line-strong`, `border-line-strong-2` and sidebar tokens. See the token block at the end of `index.css`.
- Rebuilt the admin shell (`web/src/layouts/AdminLayout.tsx`): collapsible sidebar with tooltips, active page edge bar and soft orange row, Comfortable / Compact density switch in the sidebar footer, role-aware bottom bar with active top rule, drawer on smaller screens, compact top bar. Branch select in the phone header was removed below 640px because it clipped the wordmark at 390px; branch filter remains in the drawer and on desktop.
- Shared components (`web/src/components/ui.tsx`): flat typographic `StatCard` (no icon squares), new `MetricStrip`, `PageHeader` with kicker, underline `Tabs` with tab roles, bordered `SegmentedPills`, panel tokens, and `TableWrap` with internal scrolling and `contain: paint`.
- Fixed nested tables inside `TableWrap` in Smart Import, Document Centre and Implementation pages. That bug caused page-level horizontal overflow.

### Screens redesigned

| Screen | What is new |
| --- | --- |
| Owner dashboard (`DashboardPage.tsx`) | Rewritten. Revenue trend is the primary panel with a hero range total, range switch, dates and area chart. "Today at a glance" is a typographic ledger. Added live floor ribbon, quick actions, recent orders beside payments and transactions, branch performance beside best sellers, and a secondary "Sales patterns" grid. No grid of identical stat cards. Uses live API data only. |
| KAROBIX Go shell and tables (`GoLayout.tsx`, `GoTablesPage.tsx`) | Masthead with branch, sync status and 44px tools; slim employee and shift row; floor ledger (Free, Occupied, Bill due, Reserved); dark takeaway entry; area headings; 124px table tiles with status edge, large number, text status tag and amount. Landscape phones below 560px height switch to full width and a compact header. |
| Waiter menu and cart (`GoMenuPage.tsx`, `karobix.tsx`) | Menu rows with image, veg mark, price, options note and 44px add / "n in cart" state; underline category tabs; sticky dark cart bar with orange Review order; cart sheet with 44px steppers, notes, guest details, estimate and one Send to kitchen action. |
| Kitchen board (`KitchenBoardPage.tsx`) | Replaced the ticket grid with three operational columns: New tickets, On the line, Ready to serve (plus Served when present). 54px actions, dark quantity blocks, large table names, timers, status tabs with counts, station filter, print control. Added the missing `h1`. |
| Billing (`BillingPage.tsx`) | Four-figure strip, left work column with the Bill requests queue first (dark table tag, amount, Generate bill), open orders and unpaid invoices with mobile record lists; sticky right rail with Today's collection and pending approvals. Items column hidden below 2xl so the open-orders table fits at 1366. |
| Inventory (`InventoryPage.tsx`) | Three-figure strip, low-stock callout, one primary panel with underline tabs and search in the head. Phones get ingredient records with large on-hand figure and 44px actions; desktop gets a dense stock table. |
| Smart Import review (`ImportCentrePage.tsx`) | Job list becomes chips below `lg`; document workspace with identity, four-figure ledger (Draft rows, Approved, Needs a look, Rejected), warnings, draft cards with labelled inputs, confidence tag, duplicate warning, save and reject actions, and an approval bar. The wide desktop grid was removed because it hid four of nine columns at 1366; cards now use two columns from 1536px. |
| Onboarding tracker (`OnboardingTrackerPage.tsx`) | Progress band with large percent, task and checklist counts, launch actions and a progress bar; ten-phase vertical numbered timeline in the main column; sticky right rail with Launch checklist, specialist access and shared files; feedback below. |
| Help Centre (`HelpPage.tsx`) | Search bar, grouped topic index with active left rule, and a document reader panel with 76ch body width. |
| KAROBIX order card and navigation (`karobix.tsx`) | Top status bar, restrained radius, flat nav active state. |

### Screens that now inherit the shared design system

All remaining screens now use the design tokens (ink, muted, line, canvas, kb-panel, MetricStrip, PageHeader, TableWrap). The token replacement pass covered: Orders, Tables, Menu, Invoices, Invoice detail, Payments, Expenses, Suppliers, Customers, Employees, Attendance, Analytics, Reports, Activity log, Branches, Integrations, Settings, Login, Register, Staff login, Invite, Document Centre, Implementation workspace, Go Orders, Go History, Go Profile, Onboarding wizard, Audit, Platform. Glassmorphism blur was removed from the login page. No `backdrop-blur` or `bg-gradient` classes remain in `web/src`.

Individual page compositions for these screens were not rebuilt from scratch in this pass. They now share the same visual language (colour, type, spacing, panel, table and form tokens) as the redesigned screens. A future pass should give each one a purpose-built layout as described in `DESIGN.md` section 8.

## 2. Responsive results

Measured in the browser against the production build. `sw` is `documentElement.scrollWidth`, `vw` is the viewport width. On Windows the vertical scrollbar reduces `innerWidth` by 15px when present, so `sw = vw - 15` means no horizontal overflow.

| Screen | Viewport | Result |
| --- | --- | --- |
| Dashboard | 320 × 700 | sw 305 / vw 320. Summary first, bottom nav 5 tabs, actions wrap. Screenshot `after-dashboard-320.png`. |
| Dashboard | 1024 × 768 | sw 1009 / 1024. Sidebar 236px, main 773px, top band stacks correctly. |
| Dashboard | 1366 × 768 | sw 1351 / 1366. Two-column top band. |
| Dashboard | 1920 × 1080 | sw 1905 / 1920. Main 1480px, sidebar 236px, content centred. Screenshot `after-dashboard-1920.png`. |
| Dashboard compact + collapsed | 1366 × 768 | `data-density=compact`, `data-sidebar=collapsed`, sidebar 68px, content max 1720px, page top padding 12px. Restored to defaults after the test. Screenshot `after-dashboard-compact-collapsed.png`. |
| Billing | 360 × 800 | sw 345 / 360. Stacked summary, queue card, 44px Generate bill. Screenshot `after-billing-360.png`. |
| Billing | 1366 × 768 | sw 1351 / 1366, re-checked after hiding the Items column below 2xl. Screenshot `after-billing-1366-v2.png` (sidebar collapsed state). |
| Kitchen | 768 × 1024 | sw 753 / 768. Two visible columns at tablet width. Screenshot `after-kitchen-768.png`. |
| Kitchen | 1366 × 768 | sw 1351 / 1366. Three columns. |
| Inventory | 1366 × 768 | sw 1351 / 1366. |
| Help Centre | 1366 × 768 | sw 1351 / 1366. |
| Smart Import review | 1366 × 768 | sw 1351 / 1366. Draft cards show all fields and actions. 33 inputs found, duplicate warning present. Screenshot `after-import-review-final2.png`. |
| Smart Import review | 390 × 844 | sw 375 / 390. Job chips, summary, cards. Screenshot `after-import-mobile-390.png`. |
| Onboarding tracker | 1366 × 768 | sw 1351 / 1366. One `h1`, ten phase nodes, progressbar at 0%. Screenshot `after-onboarding-tracker-1366.png`. |
| KAROBIX Go tables | 390 × 844 | sw 390 / 390, five bottom tabs. Screenshot `after-go-tables-390.png`. |
| KAROBIX Go menu and cart | 390 × 844 | Row add works, cart bar total updates, sheet opens. Screenshots `after-go-menu-390.png`, `after-go-cart-390.png`. |
| KAROBIX Go tables, landscape | 844 × 390 | Full-width shell (844px), 4 table columns, first row of tiles starts at y = 297 and is visible on the first screen. Screenshot `after-go-tables-landscape.png`. |
| Document Centre | 1366 × 768 | sw 1366 / 1366 after nested table fix. |

Not measured after the final build: 375 × 812, 412 × 915, 768 × 1024 for screens other than Kitchen, 1024 × 768 for screens other than Dashboard, and Go at 320px and 768px. Screen readers and 200% zoom were not tested.

## 3. Accessibility results

Checked in code and DOM:
- One `h1` on Dashboard, Billing, Inventory, Kitchen, Help, Onboarding tracker. Help reader exposes its article title as `h2`.
- Tabs use `role="tablist"`, `role="tab"`, `aria-selected`. Segmented controls use `aria-pressed`. Progress uses `role="progressbar"`. Sidebar collapse and expand buttons have `aria-label`; icon-only controls have names.
- Text contrast tokens measured: ink on orange 6.48:1, muted on white 4.79:1, muted on canvas 4.55:1, white on red 5.71:1, success green on white 4.64:1. Body default is `#211E1B`. Status uses text tags (New, Preparing, Accepted, Ready, needs review, Bill requested, Occupied) and not colour alone.
- Touch targets: nav rows, add buttons, quantity steppers, close buttons, Refresh, Help, collapse control use 44px minimum. Compact mode does not reduce them.
- Focus ring is global (2px outline with offset) with a lighter outline on dark surfaces. Reduced-motion media query exists.
- 0 `backdrop-blur` or `bg-gradient` utility matches in `web/src`; 0 em dashes in `web/src` TypeScript files.

Not done: automated axe or Lighthouse run, full keyboard walk-through of every dialog, contrast audit of legacy pages, and 200% zoom check. These remain open.

## 4. Interaction results

Verified in the QA browser on 24 December 2026:
- Go menu: tapping "Veg Manchurian" added it to the cart; sticky bar showed the total; "Review order" opened the cart sheet with "Send to kitchen" visible. No console errors.
- Kitchen: "Accept ticket" was clicked on a new ticket. Columns changed from New tickets 3 / On the line 3 / Ready to serve 3 to New tickets 2 / On the line 4 / Ready to serve 3 with no error. Starting preparation and marking ready were not tested.
- Import review: created a real menu import job through the API (4 rows, one duplicate), opened it, saw four draft cards, 33 inputs, "93% match", duplicate warning, and "needs review". Approve, reject and save edits were not clicked (not tested end to end).
- Onboarding tracker: loaded the in-progress request "Spice Route Kitchen" as owner; 10 phases, 0/22 tasks, 0/18 checklist, progress bar at 0%.
- Display density: Compact applied `data-density=compact`, content maximum 1720px, page top padding 12px. Comfortable restored. Sidebar collapse produced a 68px rail; expanded state restored to 236px.
- Branch select at 390px was removed from the phone header after it clipped the brand; not re-screenshotted on mobile after the fix.
- Not tested: Billing Generate bill and payment recording, Inventory stock adjustment, invoice print, Go send-to-kitchen submission, Go landscape after any further CSS change.

## 5. Screenshots

Before (old build): `docs/screenshots/before-dashboard-1366.png`, `before-billing-1366.png`, `before-inventory-1366.png`, `before-kitchen-1366.png`, `before-go-tables-390.png`, `before-go-menu-390.png`.

After:
- Dashboard: `after-dashboard-1366.png`, `after-dashboard-1920.png`, `after-dashboard-320.png`, `after-dashboard-compact-collapsed.png`.
- Go: `after-go-tables-390.png`, `after-go-menu-390.png`, `after-go-cart-390.png`, `after-go-tables-landscape.png`.
- Kitchen: `after-kitchen-1366.png`, `after-kitchen-768.png`.
- Billing: `after-billing-1366-v2.png`, `after-billing-360.png`.
- Inventory: `after-inventory-1366.png`.
- Smart Import: `after-import-review-final2.png`, `after-import-mobile-390.png`.
- Onboarding: `after-onboarding-tracker-1366.png`.
- Help Centre: `after-help-1366.png`.

Before screenshots do not exist for OCR review, onboarding tracker and Help Centre in this pass; the earlier audit screenshots (`docs/screenshots/06-employee-import-review-1366.png`, `08a`/`08b`, `09-help-centre-desktop-1366.png`) show the previous visual state.

## 6. Checks run

| Check | Result |
| --- | --- |
| `bun test` | PASS: 35 pass, 0 fail, 708 assertions, 2 files |
| `bun run typecheck` | PASS |
| `bun run build` | PASS (Vite chunk-size warning only) |
| Browser loads and overflow checks | PASS for the measured set in section 2 |
| Browser interaction checks | Partial: the items listed in section 4 passed; payment, approval and stock flows were not exercised |

## 7. Remaining visual and UX problems

1. Legacy pages listed in section 1.3 still share one plain panel-and-table look. Reports, Analytics, Settings and Orders need their own compositions in a later pass.
2. Demo walkthrough banner still appears above the dashboard working area for demo accounts. It is useful for sales demos but adds noise for real owners.
4. Go Orders list and order detail received only light polish. The send-to-kitchen flow still needs a full visual and interaction check.
5. Smart Import draft cards at 1366 show one column, so a four-row draft takes a long scroll. Document preview is not shown side by side for image uploads in this review layout.
6. Dashboard secondary "Sales patterns" section is dense and sits below the fold at 1366.
7. Kitchen timers on stale demo tickets show multi-hour values in red; real operations need a timer refresh check after long idle periods.
8. No dark mode. It was not requested, and the brand palette is light.
9. Automated accessibility tooling, 200% zoom and screen-reader testing remain open.
10. Some hover, tooltip and focus states on legacy pages were not reviewed visually.

## 8. Anti-Slop filter and skills disclosure

The anti-slop reference (`github.com/miqdadbadjuber/anti-slop`) rules were applied manually. No installer was run and none is claimed. The core filter used: no glass or blur, no decorative gradients, no neon or glow, no repeated icon-in-colour-square stats, no pill buttons in rows, one primary action per view, real data only, clear typography, and distinct composition per workflow. Repository skill folders for UI, human and responsive guidance were not present as an install step; their published rules (touch targets, focus, semantic roles, text status, responsive breakpoints, reduced motion) were applied by hand and checked as listed above.

## 9. Delivery gate

| Quality requirement | Result | Note |
| --- | --- | --- |
| Real redesign, not only CSS or audit | PASS | Layouts rewritten for dashboard, Go tables/menu/cart, kitchen, billing, inventory, import review, onboarding tracker, help, shell. Partial for legacy pages. |
| Brand palette kept, orange used with restraint | PASS | Tokens unchanged; white and canvas carry working areas. |
| No glass, blur, glow, neon, gradient backgrounds, pill repetition | PASS | Utility scan returns 0 for blur/gradient classes; manual review of redesigned screens. |
| Warm, practical, professional direction | PASS | Typography, ink rules, receipt-style numerals, plain copy. |
| Complete design system in `DESIGN.md` | PASS | Tokens, type, spacing, components, layouts, responsive, accessibility, prohibited patterns. |
| Different layouts for different workflows | PASS for redesigned screens; FAIL for legacy screens | Section 1.3 lists screens still on the generic pattern. |
| Waiter app speed and clarity | PASS with gaps | Tables, menu, cart redesigned; history and profile untouched; send-to-kitchen not tested. |
| Owner dashboard composition | PASS | Primary revenue trend, ledger, floor ribbon, tables, secondary patterns. |
| Kitchen operational surface | PASS | Columns, large IDs, quantities, timers, large actions. |
| Billing counter layout | PASS with gaps | Queue, open orders, invoices, sticky collection rail; payment flow not tested. |
| Inventory dense desktop and readable mobile | PASS | Records on phones, dense table on desktop. |
| OCR / import review workspace | PARTIAL | Draft review redesigned and overflow fixed; side-by-side document preview for image files not built. |
| Onboarding vertical progress workspace | PASS | Phase rail, checklist rail, approvals, specialist access. |
| Navigation redesign desktop and mobile | PASS | Collapsible sidebar, density switch, drawer, role-aware bottom bar. |
| Tokens and density modes | PASS | Compact and Comfortable verified; touch targets stay 44px. |
| Responsive 320 to 1920, portrait and landscape | PASS for measured set; gaps listed | Not every screen at every width. |
| WCAG AA, focus, semantics, 44px, non-colour status | PARTIAL | Code and DOM checks pass; no automated audit, zoom or screen-reader pass. |
| Backend, DB, auth, permissions, APIs, tests preserved | PASS | No backend or schema edits; 35 tests pass; main database untouched. |
| Typecheck, tests, build | PASS | See section 6. |
| Screenshots before and after for 10 screens | PARTIAL | After screenshots exist for all 10; before screenshots exist for 6 screens. |
| `docs/KAROBIX_DESIGN_AUDIT.md` delivery | PASS | This file. |
| No deploy, no commit | PASS | All changes remain uncommitted on the working tree. |
