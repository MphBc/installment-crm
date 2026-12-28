# Compact Customer Detail — 2026-12-27

Customer Detail reuses the existing financial card renderer, ledger calculations, history renderer and actions. No financial calculation, API, database, permission or other modal changes are part of this layout update.

- Header: 44px product thumbnail; product name first; original capacity/color details and contract link underneath. Status remains on the right. Editing now uses only the shared identity-card button (2026-12-27 follow-up).
- Primary and secondary financial summaries share equal column widths, gaps and left alignment. Four columns above 900px, two columns at 900px or narrower. Primary figures remain 28px; secondary amounts remain 20px. Next due date is the fourth secondary value, visible without expansion, including the existing red overdue date/days/periods.
- Progress remains calculated centrally, is 6px tall and shares a line with the existing Milestone button. No repeated percentage is added.
- The secondary summary uses a thin divider instead of a gray nested panel. Native `details` / `summary` contains installment type, frequency/rule, minimum, start date and elapsed days. It starts collapsed on render and supports pointer/Enter/Space without a new handler or request. The due date is not duplicated there.
- Customer history follows the contract section with smaller gaps, padding and rows. Existing behavior, statement, edit/void actions, notes and 20/50/100 pagination remain. The current application already loads a shared authorized state snapshot; this UI change does not introduce server pagination or extra history requests. The table retains its own horizontal overflow on narrow screens; no constrained vertical scroll area or fixed card height was added, so an internal sticky header is unnecessary here.
- All CSS is scoped to Customer Detail. Contract Detail, Quick Payment and the Milestone modal retain their own layouts and functions. Each existing contract card has its own independent disclosure; no change to contract creation limits.

## Measured before and after

Real local headless Edge, same synthetic fixture: one 24,900-baht daily contract, 30 actual 100-baht receipts, same expanded desktop navigation and scroll position at page top. The first page still contains 20 rows. Counts below include only fully visible data rows, not headers or partly visible rows. Measurements depend on font, content length, number of contracts and viewport.

| Viewport | Card before → after | Reduction | Visible history rows before → after | History table top before → after |
| --- | --- | --- | --- | --- |
| 1440×900 | 498.1 → 326.4px | 34.5% | 0 → 2 | 972.8 → 770px |
| 1366×768 | 498.1 → 326.4px | 34.5% | 0 → 0 | 972.8 → 770px |
| 768×1024 | 498.1 → 460.8px | 7.5% | 0 → 0 | 1083.7 → 1011.3px |
| 390×844 | 727 → 504.5px | 30.6% | 0 → 0 | 1413.9 → 1156.4px |

The desktop card meets the 30–40% reduction target. Tablet uses two readable columns instead of the previous four, so its height reduction is smaller. Smaller viewports and multiple contracts still require page scrolling; this change does not promise a scroll-free customer page or hide identity/contract information to achieve one.

Machine-readable results: [compact-customer-detail-measurements.json](compact-customer-detail-measurements.json).

## Verification

`tests/compact-customer-detail.cjs` runs through the existing disposable local browser harness. In PowerShell:

```powershell
$env:CRM_TEST_COMPACT_DETAIL='after'
node tests/interest-browser.cjs
Remove-Item Env:CRM_TEST_COMPACT_DETAIL
```

The original `before` measurement was captured before editing source. Subsequent `after` runs compare against that local artifact or the recorded baseline JSON above. Screenshots stay in ignored test artifacts. Tests check column alignment and breakpoints, 44px thumbnail, 6px inline progress, no page overflow, default disclosure, keyboard expansion, no requests on expansion/pagination, unchanged contract/transaction/financial snapshots, preserved 20/50/100 paging and history controls. The full existing browser regression separately checks multiple contracts, weekly/monthly overdue rules, correct contract editor, Milestone, payment, reports and statement exports.

These are disposable local browser/Node tests. No live shop financial writes, Supabase migration, Git push or production deployment is performed.

## Files changed for this layout task

- `contract-financial-ui.js`: customer card header, due-date placement and native disclosure markup.
- `customer-payments.js`: customer contract/history section classes, retaining all original render and action functions.
- `ui-theme.css`: scoped compact card, aligned responsive grids, typography and history spacing.
- `tests/compact-customer-detail.cjs`: actual browser measurements, disclosure/keyboard, alignment, pagination, long text and multiple-contract checks.
- `tests/interest-browser.cjs`: focused measurement entry point and updated layout assertions in the existing full regression.
- `docs/requirements.md`, `docs/architecture.md`, `docs/changes.md`: current layout requirements, implementation and verified changes.
- This guide and `docs/compact-customer-detail-measurements.json`: reproducible comparison and measured limits.
