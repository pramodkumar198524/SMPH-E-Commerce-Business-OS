# Security Specification — VyaparBazaar Firestore Rules

## 1. Data Invariants
1. **Default Deny**: Every unmatched path is denied (`allow read, write: if false`).
2. **Verified Admin Bootstrapping**: Admin access requires `request.auth != null && request.auth.token.email_verified == true` and either the bootstrapped owner email (`pramodkumar198524@gmail.com`) or existence in `/admins/{uid}`.
3. **PII Isolation**: Orders, CRM customers, Khata entries, service bookings, abandoned carts, delivery boys, and private integrations are NEVER publicly readable or blanket-readable by arbitrary signed-in users. Reads are strictly restricted to `isAdmin()`, the owning `customerId == request.auth.uid`, or the assigned `deliveryBoyUid == request.auth.uid`.
4. **Relational Integrity**: Every `khataEntries` create verifies `exists(/databases/$(database)/documents/customers/$(incoming().customerId))`. Every `serviceBookings` create verifies `exists(/databases/$(database)/documents/services/$(incoming().serviceId))`.
5. **Temporal Integrity**: `createdAt` must equal `request.time` on create and remain immutable on update; `updatedAt` must equal `request.time` on create and update.
6. **Terminal State Lock**: Once an order reaches `delivered` or `cancelled`, or a service booking reaches `completed` or `cancelled`, non-admin users cannot alter it.
7. **Strict Keys & Size Bounds**: Every document write validates `hasAll`, `hasOnly`, `isValidId()`, string `.size()`, list `.size()`, numeric ranges, and regex patterns matching `firebase-blueprint.json`.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return PERMISSION_DENIED)
1. **Shadow Field Injection**: Create order with extra ghost field `isAdminApproved: true`.
2. **Identity Spoofing**: Non-admin creates order with `customerId` set to another user's UID.
3. **Email Spoofing**: Unverified token (`email_verified: false`) attempting admin write using owner email.
4. **PII Blanket Read**: Non-owner signed-in user calling `get` or `list` on `/customers` or another user's `/orders/{id}`.
5. **Orphaned Khata Entry**: Admin creating a `/khataEntries/{id}` pointing to a non-existent `customerId`.
6. **Orphaned Service Booking**: User creating a `/serviceBookings/{id}` pointing to a non-existent `serviceId`.
7. **Timestamp Forgery**: Create order with client-forged `createdAt` instead of `request.time`.
8. **Immutable Field Mutation**: Non-admin attempting to mutate `customerId` or `createdAt` during an order update.
9. **Terminal State Bypass**: Delivery boy updating an order whose status is already `delivered`.
10. **Resource Exhaustion / ID Poisoning**: Creating a product with a 200-char ID or 2000-char `name`.
11. **Array Overflow**: Creating an order with > 50 line items or invalid non-map item.
12. **Privilege Escalation**: Non-admin attempting to write to `/admins/{uid}` or `/privateIntegrations/config`.
