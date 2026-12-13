# ProQuota Firestore Security Specification

## 1. Data Invariants & Relationship Map
- **Master Source of Truth**: `/users/{userId}` holds the authenticated owner's workspace preferences. Every subcollection (`/users/{userId}/quotas/{quotaId}`, `/users/{userId}/usageLogs/{logId}`, `/users/{userId}/alerts/{alertId}`) derives ownership from `{userId}` and requires the parent `/users/{userId}` document to exist (Master Gate).
- **Relational Integrity**: Every `UsageLog` and `QuotaAlert` must reference an existing `QuotaPool` document at `/users/{userId}/quotas/{quotaId}`.
- **Identity & Verification**: Only authenticated users with `request.auth.token.email_verified == true` and `request.auth.uid == userId` may read or write their own workspace. No PII (email, phone, address) is stored in Firestore documents; even so, reads are strictly owner-only.
- **Temporal & Immutability Integrity**: `createdAt` must equal `request.time` on create and remain immutable on update. `updatedAt` must equal `request.time` on create and update. `ownerId` is immutable. `UsageLog` entries are immutable audit records (no client update allowed).
- **Terminal State Locking**: Once a `QuotaAlert` transitions to `status == 'resolved'`, no subsequent updates are permitted.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Read/Write**: Missing `request.auth` on `/users/u1/quotas/q1` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoofing**: Authenticated user with `email_verified: false` attempting to create `/users/u1` -> `PERMISSION_DENIED`.
3. **Cross-Tenant Identity Spoofing (Create)**: User `u1` creating `/users/u1/quotas/q1` with `ownerId: "u2"` -> `PERMISSION_DENIED`.
4. **Cross-Tenant PII/Profile Read**: User `u2` attempting `get` on `/users/u1` -> `PERMISSION_DENIED`.
5. **Shadow / Ghost Field Injection (Create)**: Creating a `QuotaPool` with extra field `isAdmin: true` -> `PERMISSION_DENIED`.
6. **Shadow Field Injection (Update)**: Updating `QuotaPool` `used` while slipping in `planOverride: "unlimited"` -> `PERMISSION_DENIED`.
7. **ID Poisoning**: Creating `/users/u1/quotas/` with a 200-char or symbol-injected ID (`../admin$`) -> `PERMISSION_DENIED`.
8. **Orphaned Subcollection Write**: Creating `/users/u1/usageLogs/l1` referencing non-existent `quotaId: "ghost_quota"` -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: Creating a `UsageLog` with backdated `createdAt` != `request.time` -> `PERMISSION_DENIED`.
10. **Immutable Field Tampering**: Updating a `QuotaPool` to modify `createdAt` or `ownerId` -> `PERMISSION_DENIED`.
11. **Value Poisoning**: Updating `QuotaPool.used` to a negative number (`-50`) or string (`"999"`) or setting `warnPct >= criticalPct` -> `PERMISSION_DENIED`.
12. **Terminal State Violation**: Updating a `QuotaAlert` whose `existing().status == 'resolved'` back to `'active'` -> `PERMISSION_DENIED`.
