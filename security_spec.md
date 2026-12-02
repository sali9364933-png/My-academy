# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Strict Predefined Batches**: Only the 16 predefined batch IDs (`SSC_2028`..`SSC_2035`, `HSC_2028`..`HSC_2035`) are valid across `batches`, `students`, `routines`, `homework`, and `announcements`.
2. **Role Immutability & Separation**: Only authorized admins (`isAdmin()`) may create, update, or delete `admins`, `users`, `students`, `batches`, `routines`, `homework`, and `announcements`. Students cannot elevate roles or mutate their assigned `batchId`.
3. **PII Isolation**: Student profiles (`phone`, `address`, `authEmail`) in `/students/{uid}` can only be read by the owning student (`request.auth.uid == uid`) or an admin. Admissions (`/admissions/{id}`) containing applicant PII can only be read/listed by admins.
4. **Public Admission Validation**: Public admission submissions (`create` on `/admissions/{id}`) must contain only the 3 allowed fields (`studentName`, `phone`, `address`) plus system-validated fields (`applicationId`, `status: 'pending'`, `createdAt == request.time`, `updatedAt == request.time`). Self-approval (`status: 'approved'`) is blocked.
5. **Batch-Scoped Academic Content**: Students may only read published `routines`, `homework`, and `announcements` matching their own enrolled `batchId` (or `targetType == 'all'` for announcements).
6. **Temporal Integrity**: `createdAt` and `updatedAt` must equal `request.time` on creation, `createdAt` is immutable on update, and `updatedAt` must equal `request.time` on update.
7. **Site Visit Telemetry Integrity**: Public visitors may only create immutable `/siteVisits/{visitId}` entries containing non-PII device metadata (`visitId`, `visitorKey`, `deviceName`, `deviceType`, `os`, `browser`, `path`, `createdAt == request.time`). Only `isAdmin()` may read, list, or delete visit records; updates are disabled.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Student Read**: Anonymous `get(/students/stu_1)` -> `PERMISSION_DENIED`.
2. **Cross-Student PII Access**: Student A reads `/students/student_B` -> `PERMISSION_DENIED`.
3. **Batch Spoofing / Self-Transfer**: Student A updates `/students/student_A` with `{ batchId: 'HSC_2028' }` -> `PERMISSION_DENIED`.
4. **Privilege Escalation**: Student A creates `/admins/student_A` or updates `/users/student_A` with `{ role: 'admin' }` -> `PERMISSION_DENIED`.
5. **Email Spoofing Admin Bypass**: Token with `email: 'asbcompany24@gmail.com'` and `email_verified: false` attempts admin write -> `PERMISSION_DENIED`.
6. **Public Admission Self-Approval**: Unauthenticated caller creates `/admissions/adm_1` with `{ status: 'approved' }` -> `PERMISSION_DENIED`.
7. **Shadow Field Injection on Admission**: Unauthenticated caller adds `{ isAdmin: true }` or `{ note: 'hack' }` to `/admissions/adm_1` -> `PERMISSION_DENIED`.
8. **Public Admission Listing Scrape**: Unauthenticated caller or student queries `list(/admissions)` -> `PERMISSION_DENIED`.
9. **Unauthorized Batch Creation**: Even an admin attempts to create `/batches/SSC_2099` -> `PERMISSION_DENIED`.
10. **Cross-Batch Routine Scraping**: Student in `SSC_2028` attempts `get(/routines/hsc_routine_1)` -> `PERMISSION_DENIED`.
11. **Unpublished Homework Leak**: Student in `SSC_2028` attempts `get(/homework/draft_hw)` where `published == false` -> `PERMISSION_DENIED`.
12. **Resource Exhaustion / ID Poisoning**: Oversized document ID (>128 chars) or 50KB string in `studentName` -> `PERMISSION_DENIED`.
13. **Public Site Visit Read / Scrape**: Unauthenticated caller or student attempts `list(/siteVisits)` -> `PERMISSION_DENIED`.
14. **Site Visit Shadow Field / Mutation**: Unauthenticated caller adds `{ isAdmin: true }` to `/siteVisits/{id}` or tries `update` -> `PERMISSION_DENIED`.
