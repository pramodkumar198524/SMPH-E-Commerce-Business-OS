/**
 * Phase 0 Security Rules Verification Spec (Dirty Dozen Adversarial Payloads)
 * Each case documents a hostile payload that MUST be rejected by firestore.rules.
 */

export interface AdversarialTestCase {
  id: number;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expectedOutcome: 'PERMISSION_DENIED';
  payload: Record<string, unknown>;
  enforcedByRule: string;
}

export const DIRTY_DOZEN_CASES: AdversarialTestCase[] = [
  {
    id: 1,
    name: 'Shadow Field Injection on Order Create',
    collection: '/orders/ord_shadow_1',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { orderNumber: 'VB-1001', isAdminApproved: true },
    enforcedByRule: 'isValidOrder(incoming()) -> data.keys().hasOnly([...])',
  },
  {
    id: 2,
    name: 'Identity Spoofing on Order Create',
    collection: '/orders/ord_spoof_2',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { customerId: 'victim_uid_999', status: 'pending' },
    enforcedByRule: 'incoming().customerId == request.auth.uid',
  },
  {
    id: 3,
    name: 'Unverified Email Admin Spoof',
    collection: '/products/prod_spoof_3',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { authEmail: 'pramodkumar198524@gmail.com', email_verified: false },
    enforcedByRule: 'isVerifiedSignedIn() -> request.auth.token.email_verified == true',
  },
  {
    id: 4,
    name: 'PII Blanket Read on Customers',
    collection: '/customers',
    operation: 'list',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { requesterUid: 'random_customer_123' },
    enforcedByRule: "('ownerUid' in existing() && existing().ownerUid == request.auth.uid) || isAdmin()",
  },
  {
    id: 5,
    name: 'Orphaned Khata Entry Create',
    collection: '/khataEntries/khata_orphan_5',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { customerId: 'non_existent_customer_id', entryType: 'debit', amount: 500 },
    enforcedByRule: 'exists(/databases/$(database)/documents/customers/$(incoming().customerId))',
  },
  {
    id: 6,
    name: 'Orphaned Service Booking Create',
    collection: '/serviceBookings/book_orphan_6',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { serviceId: 'non_existent_service_id', status: 'booked' },
    enforcedByRule: 'exists(/databases/$(database)/documents/services/$(incoming().serviceId))',
  },
  {
    id: 7,
    name: 'Client Timestamp Forgery',
    collection: '/orders/ord_time_7',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    enforcedByRule: 'incoming().createdAt == request.time',
  },
  {
    id: 8,
    name: 'Immutable CustomerId Mutation on Update',
    collection: '/orders/ord_mut_8',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { customerId: 'hijacked_uid' },
    enforcedByRule: 'incoming().customerId == existing().customerId',
  },
  {
    id: 9,
    name: 'Terminal State Bypass by Delivery Boy',
    collection: '/orders/ord_delivered_9',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { existingStatus: 'delivered', newStatus: 'cancelled' },
    enforcedByRule: "existing().status != 'delivered' && existing().status != 'cancelled'",
  },
  {
    id: 10,
    name: 'ID Poisoning & Oversized String Exhaustion',
    collection: '/products/' + 'a'.repeat(160),
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { name: 'X'.repeat(500) },
    enforcedByRule: 'isValidId(productId) && data.name.size() <= 140',
  },
  {
    id: 11,
    name: 'Unbounded Line Items Array Overflow',
    collection: '/orders/ord_items_11',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { itemsLength: 100 },
    enforcedByRule: 'data.items is list && data.items.size() >= 1 && data.items.size() <= 50',
  },
  {
    id: 12,
    name: 'Privilege Escalation into Admins / Private Integrations',
    collection: '/admins/attacker_uid',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { email: 'attacker@example.com' },
    enforcedByRule: 'isAdmin()',
  },
];
