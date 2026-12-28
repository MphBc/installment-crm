# Customer Attachments — manual review and setup

This pack adds one independent attachment table and a private Storage bucket. It does **not** run automatically, change existing financial RPCs, extend the financial snapshot or migrate existing data. Do not rerun the old schema/financial migrations. Do not run this pack in production before staging checks.

## Inspection evidence

On 2026-12-27, a read-only SDK check of the currently configured project returned `PGRST205` for `customer_attachments` (not exposed/found in the current Data API schema cache). Direct column-only SELECT checks against `customers`, `contracts`, `contract_documents` returned `42501`, consistent with the existing server-RPC-only grants; this does not verify their full DDL. The bucket lookup was unsuccessful (HTTP 400), so its actual state must be confirmed in SQL/Dashboard. No rows, customer details, credentials, objects or configuration were changed during this check.

The source's existing `contract_documents` mapping stores versioned generated template snapshots with `file_type='snapshot'`; it has no customer-upload lifecycle. It is therefore preserved and not reused as a generic file table. **Run 01 in SQL Editor first** to verify the actual schema/Storage policies before approving 02/03. If results differ from the existing reviewed customer-code/contract/profile/audit schema, stop and reconcile; do not guess or rerun earlier migrations.

## Run order in a staging Supabase project

1. `01_pre_migration_check.sql`: read-only actual columns, FKs, actor guard and Storage policies. Requires SQL Editor administrator access; direct server table SELECT is intentionally denied.
2. `02_schema_and_rpc.sql`: review/add `customer_attachments`, indexes, constraints/identity trigger, RLS and the server-only `crm_backend_attachment` RPC. It refuses to overwrite an existing attachment table. No other table/financial function is changed, apart from appending attachment events to the original audit log.
3. `03_private_storage.sql`: review/create **private** `customer-attachments` bucket, 10 MiB limit and the MIME allowlist. An existing bucket is preserved for explicit review; a public bucket aborts. The restrictive Storage policy denies this bucket to `anon`/`authenticated` even if an older broad permissive policy exists. Do not make the bucket public, grant browser RPC/table access or disable RLS. Use Storage SDK/API for object deletion, not raw DELETE on `storage.objects`.
4. `04_post_migration_check.sql`: read-only ACL, RLS, bucket, relationship/Storage consistency checks and pending cleanup review queue. Expected direct table/RPC browser flags are false; `server_rpc` is true, `server_direct` false. Bucket must be private with the intended MIME/size restrictions. Consistency counts should be zero; investigate pending/deleting lifecycle rows. Zero counts are not production approval.
5. `05_disable_feature.sql`: optional logical rollback revokes server RPC execution. Preserve table, files, policies and audits. Roll application source back separately after review. To re-enable, review/regrant only that RPC to `service_role`; do not rerun 02 or drop customer files.

## Added metadata and relationships

Requested fields: attachment UUID, customer UUID FK, nullable contract UUID FK, original/display file name, unique Storage path, MIME, bytes, optional note, actual profile UUIDs for creator/deleter, created/updated/deleted timestamps.

Additional fields are necessary for reliable cross-service writes: `sha256` pins the expected bytes across retries; `storage_state` tracks `pending → ready → deleting → deleted`; `upload_lease_until` and `upload_lease_token` serialize same-UUID uploads and block deletion during an active upload across backend instances. These are lifecycle metadata, not document contents, financial data or new permissions. SQL also verifies optional contract ownership and immutable UUID/customer/path/MIME/size/hash/creator. It uses the database customer UUID in `customers/{customer_uuid}/{attachment_uuid}.{extension}`. The frontend's customer running code is only resolved by RPC, never used as the folder identity.

## Backend / environment

- Keep the existing `CRM_STORAGE_PROVIDER=supabase`, Supabase URL/publishable key, backend-only secret and Auth/session/RPC configuration. Reuse the existing server SDK instance. No new key is needed and no secret goes to the browser.
- Optional `CRM_ATTACHMENT_MAX_BYTES=10485760` is the server limit and is returned as UI configuration. If changing it, review the private bucket limit and Supabase global upload limit together. Server configuration supports up to 25 MiB; the reviewed bucket defaults to 10 MiB. The existing server request timeout still applies on slow connections; a failed file can be retried.
- Restart the Local Node server after changing source/configuration. No SQL is automatically run at startup. Missing attachment RPC/table/bucket must produce an error; there is no SQLite/Local Storage fallback.

## Storage / authorization flow

Node verifies the real Supabase session, fresh active profile, role and original CSRF/origin checks on every request. RPC checks the original backend actor/session guard again. Existing `read` permission views/downloads, `payments` uploads, `edit` renames/notes, `delete` deletes. This maps to the unchanged role matrix: Admin/Manager manage, Cashier uploads/reads, Viewer reads.

Reserve the selected file UUID before transferring bytes. Node caps stream size, checks checksum and validates image/PDF/Office signatures/container structure before Storage upload (`upsert:false`). Office macro/encrypted/unsupported ZIP containers are rejected; this is **not an antivirus/content-safety scan**. Use a malware scanning service if shop policy requires one before production.

Each upload takes a two-minute database lease, finalized only after the Storage object metadata matches MIME/size. On partial failure, persistent pending metadata still tracks the exact path. Retrying the same file/UUID verifies an existing object and finalizes without duplicating Storage or the upload audit. A timeout/crash leaves a bounded lease, not an untracked file; stale pending rows are an operational review queue. There is no automatic cleanup cron in this change. After review and no active lease, an authorized operator can retry the existing UUID with its original bytes or use the normal authenticated DELETE endpoint for that customer/UUID. Do not delete arbitrary Storage paths.

Delete first marks the record inaccessible and audits intent, then removes the exact Storage object via SDK and finalizes soft deletion. Failed removals stay `deleting` with a retry action for Admin/Manager; repeated deletion is safe. No metadata/audit hard delete or financial mutation occurs. The post-check also flags any late/deleted leftover object for explicit reconciliation.

Viewing creates a 60-second signed URL **inside Node only**, fetches it server-side and returns no-store bytes through an authenticated endpoint. The browser never receives a reusable signed Storage URL, so disabled users and customer/attachment mismatches are checked on every new view/download. Browser previews use revocable Blob URLs; already downloaded documents cannot be recalled. See [Supabase private download guidance](https://supabase.com/docs/guides/storage/serving/downloads), [access policies](https://supabase.com/docs/guides/storage/security/access-control) and [file limits](https://supabase.com/docs/guides/storage/uploads/file-limits).

PDF uses the native browser viewer for a verified `application/pdf` Blob. It deliberately does not add an iframe sandbox that blocks native PDF viewers; HTML/Script uploads are not accepted or rendered. Word/Excel offer a download instead of a third-party viewer. Native PDF rendering/camera choice varies by browser; download remains available. See [MDN embedding guidance](https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Structuring_content/General_embedding_technologies).

## Tests / staging acceptance

Automated local tests use disposable records and mocked Supabase/Storage; SQL semantics are also tested in isolated PostgreSQL/WASM. They do **not** constitute live Supabase upload/RLS approval.

```powershell
node --test tests/customer-attachments.test.cjs tests/customer-attachments-sql.test.cjs
$env:CRM_TEST_ATTACHMENTS='true'
node tests/interest-browser.cjs
Remove-Item Env:CRM_TEST_ATTACHMENTS
```

`CRM_PGLITE_MODULE` may point to an existing temporary PGlite install for the SQL test; without it that test is explicitly skipped. It is not a project dependency. Full existing Node/Edge regressions continue to exercise finance, original history/actions and generated statement export separately.

Before production, use a staging Supabase project with real Admin/Manager/Cashier/Viewer plus disabled/anonymous accounts. Review/run 01–04 there; upload every supported format near the size boundary, verify actual native PDF/mobile camera behavior, rename/note/delete, cross-customer UUID mismatch, direct browser table/RPC/Storage denial, disabled/revoked sessions, concurrent uploads, failure between Storage and DB, retry/delete cleanup and persistence after logout/login. Verify the audit log has real Auth profile UUIDs and no document bytes/signed URLs. No real Supabase write, Storage upload, email, migration or production deploy was performed by this implementation task.
