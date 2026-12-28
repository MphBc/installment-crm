# Wide customer editor and customer soft deletion

Product editing update (2026-12-28): the same editor now includes shared searchable Product/SKU and Price selectors for unpaid contracts with explicit undelivered confirmation and a reason. Current product/price/custom sale default correctly, previews reuse the central financial/image components, and server snapshots/revisions/audit commit through the original catalog mutation. Any transaction history (including voids), delivery already recorded or approved legal interest terms requires a separate replacement workflow and remains blocked. Supabase requires the separate reviewed SQL; see [setup and limits](../supabase/contract-product-edit/README.md). This supersedes the earlier note that all product editing remained pending; archive/restore is unchanged.

## Current archive/restore behavior (2026-12-28)

This section supersedes the historical deletion restrictions documented below. Admin may archive every customer status, including active debt, overdue contracts, fully paid accounts and customers with voided financial history. Contract status, debt, cash, fees, discounts, snapshots and files are retained; financial reports continue to include their original contracts and transactions.

The original editor switches to a compact ยืนยันการลบลูกค้า view with customer/code, contract count, ledger debt, transaction history count and ready attachment count. Enter a reason and confirm once. Cancel returns to the untouched editor/drafts. Success returns to Customer List without reload. Errors retain the reason. New receipt pickers/direct entry and backend new-contract/receipt validation reject archived customers.

Customer List → ลูกค้าที่ลบ is Admin-only: select a customer, enter the restore reason and confirm. The same customer UUID/code returns without changing financial history or releasing codes for reuse. Existing JSON metadata stores restoredAt/restoredBy/restoreReason alongside deletion metadata; restore clears the active deletion fields and the audit retains full before/after evidence.

API: existing POST /api/catalog accepts isolated customer_delete or customer_restore with revision/idempotency keys; server checks fresh Admin access and commits audit atomically. GET /api/customers/archived lists archived identities/date/reason for Admin. GET delete-check returns counts and central ledger debt; Supabase attachment count calls the existing private crm_backend_attachment RPC (count action). Attachment setup failure blocks the check rather than inventing a zero. SQLite has no attachment store and reports zero.

No table/field/RPC/RLS change or migration is required. Audit actions customer.soft_delete/customer.restore record authenticated UUID, server time and reason. Generic catalog updates cannot forge reserved archive/restore fields. Existing private attachment SQL must already be installed on Supabase for the confirmation count.

Product replacement remains pending: the repository has handover percentage eligibility but no actual device-delivery status or approved contract revision/replacement workflow. Asked the operator whether to implement only contracts with no historical transactions first. Until that answer and post-receipt rules are supplied, existing snapshots remain immutable; no product carryover/refund or replacement preview logic is introduced.

Verification uses disposable local API/browser data and mocked Supabase transport. Includes seven responsive widths (320–1920px), confirmation/cancel, archive/restore reason and duplicate guards, persistent metadata, role denial, concurrent stale changes, failed atomic commits, unchanged ledger/snapshots/financial reports and existing editor restoration. Live Supabase writes/files and physical devices remain untested. No production deployment or automatic SQL execution.

## Historical implementation notes (superseded where stated above)

Responsive update (2026-12-28): form fields now use 4 columns above 1200px, 3 up to 1200px, 2 up to 1000px and 1 up to 600px. The modal uses available width capped at 1200px/95vw. Explicitly sized grid tracks and wrapper-anchored hidden native selects prevent horizontal overflow even with long unbroken product names and long contract options; vertical scrolling remains inside the body. The original measurement table below describes the earlier layout before this update. Updated targeted Edge checks passed at 1920×1080, 1366×768, 1024×768, 768×1024, 560×800, 390×844 and 320×640.

Product replacement limitation: all available customer-editor Git revisions (64c16af, 135620d and ef485c2) show read-only product/price inputs and terms-only save drafts. Current catalog validation rejects editing existing product/price/options/sale/cost snapshots. No lost editable product workflow was found to restore. The searchable new-customer SKU/price workflow remains unchanged. Existing-contract product replacement, including contracts without transactions, needs a separately reviewed workflow; this CSS update does not enable it.

The existing customer editor is 1,200px wide, capped at 95vw/95dvh. Desktop customer/term fields use a compact grid; product, capacity, color, selected price and financial values use read-only summary text. Original hidden field IDs, contract selector, per-contract drafts and save functions remain. Only the body scrolls; header/footer stay visible. Changing master product data cannot change contract snapshots through this form.

## Deletion workflow and storage

Admin opens the editor → automatic eligibility check → ลบลูกค้า → enter reason → ยืนยันลบลูกค้า. The final click is the only confirmation. Loading blocks duplicate submission; errors retain the reason. A stale revision refreshes the eligibility check before retry. Successful deletion closes the editor and updates the current list without reload.

- `GET /api/customers/{customerCode}/delete-check`: authenticated Admin-only eligibility read.
- `POST /api/catalog`: existing revision/idempotency route with `{ revision, customer_delete: { customer_id, reason } }`. Cannot mix deletion with other catalog edits.
- Fresh backend Admin checks and atomic mutation reject any active contract or historical financial record, including voided/deleted transactions. A closed/cancelled/void contract with no financial history may remain linked to an archived customer; documents and attachments are retained.
- Customer JSON receives `deletedAt`, `deletedBy`, `deleteReason`; existing Supabase `metadata.crm.model` or SQLite `data_json` stores these fields. Audit action is `customer.soft_delete`, with before/after, authenticated actor and server time. No new table, column, migration, RPC or RLS policy is required.
- The tombstone remains in state for code uniqueness and reference integrity. Follow-up/list/profile/editor presentation excludes it. Generic catalog updates cannot set/change reserved deletion fields or edit an archived customer. New contracts and new financial receipts against the customer are blocked by the backend.
- No automatic contract/transaction/file deletion, financial replay, running-number reset or customer-code reuse occurs.

## Verification

| Viewport | Modal width | Body content / visible height | Result |
| --- | ---: | ---: | --- |
| 1366×768 | 1200px | 462 / 462px | No vertical scroll |
| 1920×1080 | 1200px | 462 / 462px | No vertical scroll |
| 768×1024 | 728px | 552 / 552px | No vertical scroll |
| 390×844 | 370px | 717 / 591px | Only body scrolls |

All measured layouts kept header/footer visible and avoided page horizontal overflow. Long product details also scroll inside the body rather than being cut off.

249 Node tests and the full local Edge regression passed. New tests cover one inline confirmation, reason validation, duplicate click prevention, immediate list refresh, persisted tombstones, role denial, historical financial records, unchanged documents/ledger, concurrent catalog revisions, audit and idempotent retries. Supabase adapter tests use mocked remote storage and verify failure leaves no partial commit. Browser/API tests use disposable SQLite data, not shop records. Live Supabase deletion and physical mobile devices remain untested. No production deployment or SQL execution was performed.
