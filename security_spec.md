# Security Specification & Threat Model — HG94K Domain & Web Services

## 1. Data Invariants
1. **Deny-by-Default**: All Firestore paths not explicitly matched are denied (`allow read, write: if false`).
2. **Non-Escalable Roles**: New registrants creating `/users/{userId}` MUST have `role == 'customer'` and `status == 'active'`. Customers cannot modify `role`, `uid`, `email`, `status`, or `createdAt`.
3. **PII Isolation**: `/users/{userId}` contains `email` and `phone`. Only the document owner (`request.auth.uid == userId`) or a verified Admin may read it. Non-admin users cannot list `/users`.
4. **Order Ownership & State Integrity**: Customers can only create `/orders/{orderId}` where `userId == request.auth.uid`, `status == 'pending'`, `isSandbox == true`, and `tldId` exists in `/domains`. Customers cannot approve or reject orders and cannot modify orders once terminal (`approved`, `rejected`, `cancelled`).
5. **Admin-Only Catalog & Audit Trail**: Only verified Admins can create/update/delete `/domains/{domainId}`, approve/reject `/orders/{orderId}`, list `/users`, or create/read `/auditLogs/{logId}`. Audit logs are immutable (no update or delete).
6. **Server Secrets Protection**: `ADMIN_EMAIL`, `ADMIN_USERNAME`, and `ADMIN_PASSWORD` exist solely in server `process.env` and are never emitted to HTML, client JS bundles, Firestore documents, or API responses.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Self-Admin Registration**: `POST /users/{uid}` with `{ role: "admin", ... }` by non-admin user -> DENIED.
2. **Profile Role Escalation**: `PATCH /users/{uid}` changing `{ role: "admin" }` by profile owner -> DENIED.
3. **Cross-User PII Read**: `GET /users/{otherUid}` by signed-in customer -> DENIED.
4. **User Directory Scrape**: `LIST /users` by signed-in customer -> DENIED.
5. **Shadow Field Injection on User**: `POST /users/{uid}` with extra field `{ isSuperAdmin: true }` -> DENIED.
6. **Spoofed Order Owner**: `POST /orders/{orderId}` with `{ userId: "victimUid" }` -> DENIED.
7. **Pre-Approved Order Forge**: `POST /orders/{orderId}` with `{ status: "approved" }` -> DENIED.
8. **Orphaned TLD Reference**: `POST /orders/{orderId}` with `{ tldId: "nonexistent-tld" }` -> DENIED.
9. **Terminal State Bypass**: `PATCH /orders/{orderId}` changing `status: "pending"` when existing `status == "approved"` by customer -> DENIED.
10. **Cross-Customer Order Scrape**: `LIST /orders` without `userId == request.auth.uid` filter by customer -> DENIED.
11. **Unauthorized Domain Price Tampering**: `PATCH /domains/com` setting `registerPriceThb: 1` by customer -> DENIED.
12. **Audit Log Tampering**: `UPDATE` or `DELETE /auditLogs/{logId}` even by Admin -> DENIED.
