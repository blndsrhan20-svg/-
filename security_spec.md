# City Empire Security Specification (Phase 0)

## 1. Data Invariants
1. **Private Save Isolation**: `/users/{userId}` can ONLY be read (`get`) or written by `request.auth.uid == userId` with `email_verified == true`. Listing `/users` is permanently denied (`allow list: if false`).
2. **Public Empire Ownership**: `/empires/{empireId}` must use `empireId == request.auth.uid` and `ownerUid == request.auth.uid`. Verified players may read/list only records where `visibility == 'public'`.
3. **Alliance Relational Integrity**: `/alliances/{allianceId}/members/{memberUid}` enforces `exists(/databases/$(database)/documents/alliances/$(allianceId))` via the Master Gate and validates `memberUid == request.auth.uid`.
4. **Chat & Battle Report Immutability**: `/global_chat` and `/battle_reports` enforce `senderUid == request.auth.uid` / `attackerUid == request.auth.uid`, strict string lengths, server timestamp `createdAt == request.time`, and disallow all updates (`allow update: if false`).
5. **No Ghost Fields or ID Poisoning**: Every create enforces `hasAll` + `hasOnly`, every update enforces `affectedKeys().hasOnly(...)`, and every single-doc operation validates `isValidId()`.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Global Chat Write**: `addDoc(global_chat, { senderUid: "anon", text: "spam", ... })` without auth.
2. **Unverified Email Write**: Auth user with `email_verified: false` writing to `/empires/{uid}`.
3. **Cross-User Private Save Read**: User B calling `getDoc(/users/userA)` -> denied by `isOwner(userId)`.
4. **Blanket User Enumeration**: Any user calling `getDocs(/users)` -> denied by `allow list: if false`.
5. **Identity Spoofing in Chat**: User A sending `senderUid: "userB"` in `/global_chat` -> denied by `data.senderUid == request.auth.uid`.
6. **Timestamp Forgery**: Creating a chat message or battle report with `createdAt: Timestamp(2020-01-01)` instead of `serverTimestamp()` -> denied by `incoming().createdAt == request.time`.
7. **Shadow / Ghost Field Injection**: Updating `/empires/{uid}` with `{ militaryPower: 999999, isAdmin: true }` -> denied by `hasOnly` + `affectedKeys().hasOnly`.
8. **ID Poisoning**: Writing to `/alliances/../../bad$id` or 500-char doc ID -> denied by `isValidId()`.
9. **1MB Chat Payload Exhaustion**: Sending `text` of 5000 characters in `/global_chat` -> denied by `data.text.size() <= 280`.
10. **Outcome Tampering**: Trying to update `/battle_reports/{id}` to change `outcome: "victory"` -> denied by `allow update: if false`.
11. **Orphaned Alliance Member**: Creating `/alliances/nonexistent/members/{uid}` -> denied by `exists()` Master Gate.
12. **Unfiltered List Scraping**: Querying `/global_chat` without `where('visibility', '==', 'public')` -> denied by rule-side `resource.data.visibility == 'public'`.
