# Security Specification — RBSE 90+ AI Board Master

## 1. Data Invariants
- Every student account is strictly isolated under `/users/{userId}` where `userId == request.auth.uid` and `request.auth.token.email_verified == true`.
- PII (`email`, `provider`) is isolated in `/users/{userId}/private/account` (Split Collection pattern).
- No collection allows blanket `isSignedIn()` reads or unscoped `list` queries.
- All mutable records validate `ownerId == request.auth.uid`, enforce strict `hasOnly()` / `hasAll()` keys on create and `affectedKeys().hasOnly()` on update, preserve immutable `ownerId` and `createdAt`, and validate server timestamps (`request.time`).
- `mockAttempts` are terminal immutable records: no `update` is allowed once created.
- All string fields enforce explicit `.size()` bounds; all arrays enforce `.size() <= MAX` and first-element type guards; all document IDs enforce `isValidId()`.

## 2. The "Dirty Dozen" Attack Payloads (Must Return PERMISSION_DENIED)
1. **Cross-User Profile Read**: Student B reads `/users/studentA`.
2. **Cross-User PII Read**: Student B reads `/users/studentA/private/account`.
3. **Unverified Email Write**: Auth token with `email_verified: false` creates `/users/studentA`.
4. **Owner Spoofing**: Student A writes `/users/studentA/studyTasks/t1` with `ownerId: "studentB"`.
5. **Ghost / Shadow Field Injection**: Student A creates `/users/studentA` with extra field `isAdmin: true`.
6. **Immutable Field Tampering**: Student A updates `/users/studentA` changing `createdAt` or `ownerId`.
7. **Forged Client Timestamp**: Student A creates `/users/studentA/studyTasks/t1` with past client `createdAt` instead of `request.time`.
8. **Mock Attempt Tampering**: Student A updates score on `/users/studentA/mockAttempts/m1`.
9. **ID Poisoning**: Student A writes `/users/studentA/studyTasks/<150-char-junk>` or ID with invalid characters.
10. **Oversized String Poisoning (DoW)**: Student A creates `/users/studentA/notes/n1` with `content` > 50,000 chars.
11. **Unbounded Array Poisoning**: Student A creates `/users/studentA/mockAttempts/m2` with `weakTopics` array of 50 elements.
12. **Blanket List Scraping**: Student B runs `list` on `/users` or `/users/studentA/studyTasks`.
