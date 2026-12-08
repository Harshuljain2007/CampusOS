# CampusOS Firestore Security Specification

## 1. Data Invariants
1. Every document under `/students/{studentId}` and its subcollections (`subjects`, `timetable`, `assignments`, `exams`, `notes`, `roadmap`, `notifications`, `aiChats`) is strictly private to the authenticated student whose `request.auth.uid == studentId` and `request.auth.token.email_verified == true`.
2. Subcollection documents must verify via `exists()` / `get()` that the parent `/students/{studentId}` document exists and belongs to `request.auth.uid`, AND verify `ownerId == studentId`.
3. `createdAt`, `uid`, and `ownerId` are immutable after creation; `createdAt == request.time` on create and `updatedAt == request.time` on update.
4. All IDs match `^[a-zA-Z0-9_\-]+$` (`size() <= 128`). Every string field has strict `.size()` bounds; every enum field uses explicit `in [...]` checks; every array (`skills`) is bounded (`size() <= 10`) and checks index 0 type when non-empty.
5. No shadow/extra fields are allowed on create (`keys().hasAll(...) && keys().hasOnly(...)`) or update (`affectedKeys().hasOnly(...)`).
6. No blanket `isSignedIn()` reads or client-delegated `list` queries: `allow list` explicitly checks `studentId == request.auth.uid && resource.data.ownerId == request.auth.uid`.

## 2. Dirty Dozen Attack Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read of `/students/userA`
2. Cross-user read of `/students/userA/subjects/sub1` by `userB`
3. Unverified email write (`email_verified: false`) to `/students/userA`
4. Shadow field injection (`isAdmin: true`) on `/students/userA` create
5. Identity spoofing (`ownerId: "userB"`) when creating `/students/userA/subjects/sub1`
6. Path variable ID poisoning (`subId` > 128 chars or containing `$` / `.`)
7. Oversized string DoS (`content` > 8000 chars in `notes`)
8. Invalid enum (`status: "HACKED"`) on `/students/userA/assignments/a1`
9. Immutable field mutation (`ownerId` or `createdAt` altered on update)
10. Client-forged timestamp (`createdAt` != `request.time`)
11. Unbounded `skills` array (> 10 items) or non-string item in `roadmap`
12. Orphaned subcollection write before `/students/{studentId}` profile exists
