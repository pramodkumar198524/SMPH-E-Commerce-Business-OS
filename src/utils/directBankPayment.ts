import type { BankAccountType, DirectBankAccount, DirectBankConfig } from '../types/commerce';
import { isValidUpiId } from './upiPayment';

export const MAX_BANK_ACCOUNTS = 10;

export const DEFAULT_DIRECT_BANK_CONFIG: DirectBankConfig = {
  enabled: false,
  accounts: [],
  instructions:
    'IMPS, NEFT, RTGS या UPI से सीधे हमारे बैंक खाते में पेमेंट करें और ट्रांज़ैक्शन रेफरेंस / UTR नंबर दर्ज करें।',
  requireReferenceConfirmation: true,
  autoAcceptOnPayment: false,
};

export function isValidIfscCode(raw: string | undefined | null): boolean {
  const val = String(raw || '').trim().toUpperCase();
  return /^[A-Z]{4}0[A-Z0-9]{6}$/.test(val);
}

export function cleanIfscInput(raw: string): string {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 11);
}

export function isValidBankAccountNumber(raw: string | undefined | null): boolean {
  const cleaned = String(raw || '').replace(/\s+/g, '');
  return /^\d{6,20}$/.test(cleaned);
}

export function cleanAccountNumberInput(raw: string): string {
  return String(raw || '').replace(/\D/g, '').slice(0, 20);
}

export function isValidBankTransferRef(raw: string | undefined | null): boolean {
  const cleaned = String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return /^[A-Z0-9]{6,22}$/.test(cleaned);
}

export function cleanBankRefInput(raw: string): string {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 22);
}

export function maskBankAccountNumber(accountNumber: string): string {
  const clean = cleanAccountNumberInput(accountNumber);
  if (clean.length <= 4) return clean;
  return `••••${clean.slice(-4)}`;
}

export function generateBankAccountId(): string {
  return `bnk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function normalizeDirectBankAccount(
  raw?: Partial<DirectBankAccount> | null,
): DirectBankAccount | null {
  if (!raw || typeof raw !== 'object') return null;
  const id =
    typeof raw.id === 'string' && /^[a-zA-Z0-9_-]{3,48}$/.test(raw.id.trim())
      ? raw.id.trim()
      : generateBankAccountId();
  const accountHolderName = String(raw.accountHolderName || '').trim().slice(0, 100);
  const bankName = String(raw.bankName || '').trim().slice(0, 80);
  const accountNumber = cleanAccountNumberInput(String(raw.accountNumber || ''));
  const ifscCode = cleanIfscInput(String(raw.ifscCode || ''));
  if (!accountHolderName || !bankName || !accountNumber || !ifscCode) {
    return null;
  }
  const accountType: BankAccountType = raw.accountType === 'savings' ? 'savings' : 'current';
  const branchName = String(raw.branchName || '').trim().slice(0, 80);
  const linkedUpiRaw = String(raw.linkedUpiId || '').trim().slice(0, 80);
  const linkedUpiId = isValidUpiId(linkedUpiRaw) ? linkedUpiRaw : '';
  const note = String(raw.note || '').trim().slice(0, 160);

  return {
    id,
    enabled: raw.enabled !== false,
    isPrimary: Boolean(raw.isPrimary),
    accountHolderName,
    bankName,
    accountNumber,
    ifscCode,
    accountType,
    ...(branchName ? { branchName } : {}),
    ...(linkedUpiId ? { linkedUpiId } : {}),
    ...(note ? { note } : {}),
  };
}

export function normalizeDirectBankConfig(
  raw?: Partial<DirectBankConfig> | null,
): DirectBankConfig {
  const rawList = Array.isArray(raw?.accounts) ? raw.accounts : [];
  const seenIds = new Set<string>();
  const accounts: DirectBankAccount[] = [];
  for (const item of rawList) {
    if (accounts.length >= MAX_BANK_ACCOUNTS) break;
    const norm = normalizeDirectBankAccount(item);
    if (!norm) continue;
    let uniqueId = norm.id;
    if (seenIds.has(uniqueId)) {
      uniqueId = generateBankAccountId();
    }
    seenIds.add(uniqueId);
    accounts.push({ ...norm, id: uniqueId });
  }

  // Ensure at most one primary (prefer first enabled primary, else first enabled account)
  const primaryIdx = accounts.findIndex((a) => a.isPrimary && a.enabled);
  const fallbackPrimaryIdx =
    primaryIdx >= 0 ? primaryIdx : accounts.findIndex((a) => a.enabled);
  const normalizedAccounts = accounts.map((acc, idx) => ({
    ...acc,
    isPrimary: idx === (fallbackPrimaryIdx >= 0 ? fallbackPrimaryIdx : 0),
  }));

  const instructions =
    typeof raw?.instructions === 'string'
      ? raw.instructions.trim().slice(0, 300)
      : DEFAULT_DIRECT_BANK_CONFIG.instructions;

  return {
    enabled: Boolean(raw?.enabled),
    accounts: normalizedAccounts,
    instructions,
    requireReferenceConfirmation:
      typeof raw?.requireReferenceConfirmation === 'boolean'
        ? raw.requireReferenceConfirmation
        : DEFAULT_DIRECT_BANK_CONFIG.requireReferenceConfirmation,
    autoAcceptOnPayment:
      typeof raw?.autoAcceptOnPayment === 'boolean'
        ? raw.autoAcceptOnPayment
        : DEFAULT_DIRECT_BANK_CONFIG.autoAcceptOnPayment,
    ...(typeof raw?.updatedAtIso === 'string' && raw.updatedAtIso
      ? { updatedAtIso: raw.updatedAtIso.slice(0, 40) }
      : {}),
  };
}

export function getActiveBankAccounts(
  cfg?: Partial<DirectBankConfig> | null,
): DirectBankAccount[] {
  const norm = normalizeDirectBankConfig(cfg);
  return norm.accounts
    .filter((a) => a.enabled && isValidBankAccountNumber(a.accountNumber) && isValidIfscCode(a.ifscCode))
    .sort((a, b) => Number(Boolean(b.isPrimary)) - Number(Boolean(a.isPrimary)));
}

export function isDirectBankActive(cfg?: Partial<DirectBankConfig> | null): boolean {
  if (!cfg?.enabled) return false;
  return getActiveBankAccounts(cfg).length > 0;
}

export function formatBankTransferDeliveryNote(
  ref: string,
  accountLabel?: string,
  existingNote?: string,
): string {
  const cleanRef = cleanBankRefInput(ref);
  const cleanLabel = String(accountLabel || '').trim().slice(0, 48);
  const parts: string[] = [];
  if (isValidBankTransferRef(cleanRef)) {
    parts.push(`BANK UTR: ${cleanRef}${cleanLabel ? ` (${cleanLabel})` : ''} (Pending Verification)`);
  }
  const extra = String(existingNote || '').trim();
  if (extra) parts.push(extra);
  return parts.join(' | ').slice(0, 240);
}

export interface ExtractedPaymentRef {
  kind: 'upi' | 'bank';
  ref: string;
  label: string;
}

export function extractPaymentReference(note?: string): ExtractedPaymentRef | null {
  const text = String(note || '');
  const bankMatch = text.match(/BANK\s+UTR:\s*([A-Z0-9]{6,22})(?:\s*\(([^()]{1,48})\))?/i);
  if (bankMatch) {
    const rawLabel = (bankMatch[2] || '').trim();
    const isStatusLabel = /Pending Verification|Verify in Bank/i.test(rawLabel);
    return {
      kind: 'bank',
      ref: bankMatch[1].toUpperCase(),
      label: isStatusLabel ? '' : rawLabel,
    };
  }
  const upiMatch = text.match(/UTR:\s*([0-9]{12})/i);
  if (upiMatch) {
    return {
      kind: 'upi',
      ref: upiMatch[1],
      label: '',
    };
  }
  return null;
}
