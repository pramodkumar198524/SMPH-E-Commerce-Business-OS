import React, { useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Landmark,
  Loader2,
  Pencil,
  Plus,
  Power,
  ShieldAlert,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type { BankAccountType, DirectBankAccount, DirectBankConfig } from '../types/commerce';
import {
  cleanAccountNumberInput,
  cleanIfscInput,
  generateBankAccountId,
  isValidBankAccountNumber,
  isValidIfscCode,
  maskBankAccountNumber,
  MAX_BANK_ACCOUNTS,
  normalizeDirectBankConfig,
} from '../utils/directBankPayment';
import { isValidUpiId } from '../utils/upiPayment';
import { notifyError, notifySuccess } from '../utils/feedbackToast';

interface DirectBankSettingsCardProps {
  initialConfig?: DirectBankConfig;
  onSaveConfig: (next: DirectBankConfig | null) => Promise<void>;
}

interface AccountFormState {
  id: string;
  accountHolderName: string;
  bankName: string;
  accountNumber: string;
  ifscCode: string;
  branchName: string;
  accountType: BankAccountType;
  linkedUpiId: string;
  note: string;
  enabled: boolean;
  isPrimary: boolean;
}

function emptyForm(isFirst: boolean): AccountFormState {
  return {
    id: '',
    accountHolderName: '',
    bankName: '',
    accountNumber: '',
    ifscCode: '',
    branchName: '',
    accountType: 'current',
    linkedUpiId: '',
    note: '',
    enabled: true,
    isPrimary: isFirst,
  };
}

function formFromAccount(acc: DirectBankAccount): AccountFormState {
  return {
    id: acc.id,
    accountHolderName: acc.accountHolderName,
    bankName: acc.bankName,
    accountNumber: acc.accountNumber,
    ifscCode: acc.ifscCode,
    branchName: acc.branchName || '',
    accountType: acc.accountType || 'current',
    linkedUpiId: acc.linkedUpiId || '',
    note: acc.note || '',
    enabled: acc.enabled,
    isPrimary: Boolean(acc.isPrimary),
  };
}

export function DirectBankSettingsCard({
  initialConfig,
  onSaveConfig,
}: DirectBankSettingsCardProps) {
  const [config, setConfig] = useState<DirectBankConfig>(() =>
    normalizeDirectBankConfig(initialConfig),
  );
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<AccountFormState>(() => emptyForm(true));
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState('');
  const [showOptions, setShowOptions] = useState(false);
  const [instructionsDraft, setInstructionsDraft] = useState(
    () => normalizeDirectBankConfig(initialConfig).instructions || '',
  );
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    const next = normalizeDirectBankConfig(initialConfig);
    setConfig(next);
    setInstructionsDraft(next.instructions || '');
  }, [initialConfig]);

  const showNotice = (kind: 'ok' | 'err', text: string) => {
    setNotice({ kind, text });
    if (kind === 'ok') notifySuccess(text, 'Bank Settings Saved');
    else notifyError(text, 'Bank Settings Error');
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  };

  const persist = async (next: DirectBankConfig, successMsg: string): Promise<boolean> => {
    if (next.enabled && !next.accounts.some((a) => a.enabled)) {
      showNotice(
        'err',
        'Add and enable at least one bank account before turning ON Direct Bank Transfer.',
      );
      return false;
    }
    setSaving(true);
    try {
      const clean = normalizeDirectBankConfig({
        ...next,
        updatedAtIso: new Date().toISOString(),
      });
      await onSaveConfig(clean);
      setConfig(clean);
      setInstructionsDraft(clean.instructions || '');
      showNotice('ok', successMsg);
      return true;
    } catch (err) {
      showNotice(
        'err',
        err instanceof Error ? err.message : 'Could not save bank transfer settings.',
      );
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleToggleMaster = async () => {
    const nextEnabled = !config.enabled;
    const ok = await persist(
      { ...config, enabled: nextEnabled },
      nextEnabled
        ? 'Direct Bank Transfer payment option turned ON.'
        : 'Direct Bank Transfer payment option turned OFF.',
    );
    if (!ok && nextEnabled && config.accounts.length === 0) {
      openAddForm();
    }
  };

  const openAddForm = () => {
    if (config.accounts.length >= MAX_BANK_ACCOUNTS) {
      showNotice('err', `Maximum ${MAX_BANK_ACCOUNTS} bank accounts allowed.`);
      return;
    }
    setEditingId(null);
    setForm(emptyForm(config.accounts.length === 0));
    setShowForm(true);
    setConfirmDeleteId(null);
  };

  const openEditForm = (acc: DirectBankAccount) => {
    setEditingId(acc.id);
    setForm(formFromAccount(acc));
    setShowForm(true);
    setConfirmDeleteId(null);
  };

  const handleSubmitAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const holder = form.accountHolderName.trim();
    const bank = form.bankName.trim();
    const accNo = cleanAccountNumberInput(form.accountNumber);
    const ifsc = cleanIfscInput(form.ifscCode);
    const linkedUpi = form.linkedUpiId.trim();

    if (!holder) {
      showNotice('err', 'Enter the account holder name.');
      return;
    }
    if (!bank) {
      showNotice('err', 'Enter the bank name.');
      return;
    }
    if (!isValidBankAccountNumber(accNo)) {
      showNotice('err', 'Enter a valid bank account number (6 to 20 digits).');
      return;
    }
    if (!isValidIfscCode(ifsc)) {
      showNotice('err', 'Enter a valid 11-character IFSC code (e.g. HDFC0001234).');
      return;
    }
    if (linkedUpi && !isValidUpiId(linkedUpi)) {
      showNotice('err', 'Linked UPI ID format is invalid (e.g. name@okhdfcbank).');
      return;
    }

    const updatedAccount: DirectBankAccount = {
      id: editingId || generateBankAccountId(),
      enabled: form.enabled,
      isPrimary: form.isPrimary || config.accounts.length === 0,
      accountHolderName: holder.slice(0, 100),
      bankName: bank.slice(0, 80),
      accountNumber: accNo,
      ifscCode: ifsc,
      accountType: form.accountType,
      ...(form.branchName.trim() ? { branchName: form.branchName.trim().slice(0, 80) } : {}),
      ...(linkedUpi ? { linkedUpiId: linkedUpi.slice(0, 80) } : {}),
      ...(form.note.trim() ? { note: form.note.trim().slice(0, 160) } : {}),
    };

    let nextAccounts: DirectBankAccount[];
    if (editingId) {
      nextAccounts = config.accounts.map((a) => {
        if (a.id === editingId) return updatedAccount;
        return updatedAccount.isPrimary ? { ...a, isPrimary: false } : a;
      });
    } else {
      const existing = updatedAccount.isPrimary
        ? config.accounts.map((a) => ({ ...a, isPrimary: false }))
        : config.accounts;
      nextAccounts = [...existing, updatedAccount];
    }

    const ok = await persist(
      { ...config, accounts: nextAccounts },
      editingId ? 'Bank account updated.' : 'Bank account added.',
    );
    if (ok) {
      setShowForm(false);
      setEditingId(null);
      setForm(emptyForm(false));
    }
  };

  const handleToggleAccount = async (acc: DirectBankAccount) => {
    const nextEnabled = !acc.enabled;
    const nextAccounts = config.accounts.map((a) =>
      a.id === acc.id ? { ...a, enabled: nextEnabled } : a,
    );
    const anyActiveLeft = nextAccounts.some((a) => a.enabled);
    const nextMaster = config.enabled && !anyActiveLeft ? false : config.enabled;
    await persist(
      { ...config, enabled: nextMaster, accounts: nextAccounts },
      nextEnabled
        ? `${acc.bankName} (${maskBankAccountNumber(acc.accountNumber)}) turned ON.`
        : `${acc.bankName} (${maskBankAccountNumber(acc.accountNumber)}) turned OFF.${
            config.enabled && !anyActiveLeft ? ' Direct Bank Transfer auto-disabled.' : ''
          }`,
    );
  };

  const handleSetPrimary = async (acc: DirectBankAccount) => {
    const nextAccounts = config.accounts.map((a) => ({
      ...a,
      isPrimary: a.id === acc.id,
      enabled: a.id === acc.id ? true : a.enabled,
    }));
    await persist(
      { ...config, accounts: nextAccounts },
      `${acc.bankName} (${maskBankAccountNumber(acc.accountNumber)}) set as Primary.`,
    );
  };

  const handleDeleteAccount = async (acc: DirectBankAccount) => {
    const nextAccounts = config.accounts.filter((a) => a.id !== acc.id);
    const anyActiveLeft = nextAccounts.some((a) => a.enabled);
    const nextMaster = config.enabled && !anyActiveLeft ? false : config.enabled;
    const ok = await persist(
      { ...config, enabled: nextMaster, accounts: nextAccounts },
      `${acc.bankName} (${maskBankAccountNumber(acc.accountNumber)}) deleted.`,
    );
    if (ok) {
      setConfirmDeleteId(null);
      if (editingId === acc.id) {
        setShowForm(false);
        setEditingId(null);
      }
    }
  };

  const handleSaveOptions = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await persist(
      { ...config, instructions: instructionsDraft.trim().slice(0, 300) },
      'Direct Bank Transfer checkout options saved.',
    );
    if (ok) setShowOptions(false);
  };

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? '' : prev));
      }, 1600);
    } catch {
      showNotice('err', 'Copy failed. Please copy manually.');
    }
  };

  const activeCount = config.accounts.filter((a) => a.enabled).length;

  return (
    <div className="bg-white border border-stone-200 rounded-xl overflow-hidden shadow-xs">
      <div className="px-4 py-3 border-b border-stone-100 bg-stone-50/70 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-stone-900 text-white flex items-center justify-center shrink-0">
            <Landmark className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-bold text-stone-900">
                Direct Bank Transfer (No Payment Gateway)
              </h3>
              <span
                className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                  config.enabled && activeCount > 0
                    ? 'bg-emerald-100 text-emerald-900'
                    : 'bg-stone-200 text-stone-600'
                }`}
              >
                {config.enabled && activeCount > 0 ? `ON · ${activeCount} Active` : 'OFF'}
              </span>
            </div>
            <p className="text-[11px] text-stone-500">
              Receive online order payments directly into your bank accounts (IMPS / NEFT / RTGS / UPI) with 0% gateway fee.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleToggleMaster()}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors ${
              config.enabled
                ? 'bg-emerald-900 text-white border-emerald-900 hover:bg-emerald-950'
                : 'bg-white text-stone-800 border-stone-300 hover:bg-stone-100'
            }`}
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Power className="w-3.5 h-3.5" />
            )}
            {config.enabled ? 'Turn OFF' : 'Turn ON'}
          </button>

          <button
            type="button"
            onClick={openAddForm}
            disabled={saving || config.accounts.length >= MAX_BANK_ACCOUNTS}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 bg-stone-900 text-white hover:bg-stone-800 disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Bank Account
          </button>

          <button
            type="button"
            onClick={() => setShowOptions((v) => !v)}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 border border-stone-300 bg-white text-stone-800 hover:bg-stone-100"
          >
            {showOptions ? <X className="w-3.5 h-3.5" /> : <Pencil className="w-3.5 h-3.5" />}
            {showOptions ? 'Close Rules' : 'Checkout Rules'}
          </button>
        </div>
      </div>

      <div className="p-4 space-y-4">
        {notice && (
          <div
            className={`text-xs px-3 py-2 rounded-lg border flex items-center gap-2 ${
              notice.kind === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>{notice.text}</span>
          </div>
        )}

        <div className="flex items-start gap-2 text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-700" />
          <span>
            <strong>Security Note:</strong> Direct bank transfer details are shown on checkout so customers can send funds straight to your account. Orders remain <strong>Pending Verification</strong> until you match the customer&apos;s UTR / Bank Reference number in the Payment &amp; UTR Verification Queue.
          </span>
        </div>

        {/* Add / Edit Bank Account Form */}
        {showForm && (
          <form
            onSubmit={handleSubmitAccount}
            className="border-2 border-stone-900/15 rounded-xl p-4 bg-stone-50/60 space-y-3.5 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-bold text-stone-900 text-sm inline-flex items-center gap-1.5">
                <Building2 className="w-4 h-4 text-emerald-800" />
                {editingId ? 'Edit Bank Account' : 'Add New Bank Account'}
              </h4>
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setEditingId(null);
                }}
                className="p-1 rounded-md text-stone-500 hover:bg-stone-200/70"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-stone-700 mb-1">
                  Account Holder Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={form.accountHolderName}
                  onChange={(e) => setForm({ ...form, accountHolderName: e.target.value })}
                  placeholder="e.g. Sharma Trading Pvt Ltd"
                  className="w-full px-3 py-2 bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-900/20"
                />
              </div>

              <div>
                <label className="block font-semibold text-stone-700 mb-1">
                  Bank Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={form.bankName}
                  onChange={(e) => setForm({ ...form, bankName: e.target.value })}
                  placeholder="e.g. HDFC Bank / SBI / ICICI Bank"
                  className="w-full px-3 py-2 bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-900/20"
                />
              </div>

              <div>
                <label className="block font-semibold text-stone-700 mb-1">
                  Account Number *
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  maxLength={20}
                  value={form.accountNumber}
                  onChange={(e) =>
                    setForm({ ...form, accountNumber: cleanAccountNumberInput(e.target.value) })
                  }
                  placeholder="6 to 20 digits"
                  className="w-full px-3 py-2 font-mono bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-900/20"
                />
              </div>

              <div>
                <label className="block font-semibold text-stone-700 mb-1">
                  IFSC Code *
                </label>
                <input
                  type="text"
                  required
                  maxLength={11}
                  value={form.ifscCode}
                  onChange={(e) => setForm({ ...form, ifscCode: cleanIfscInput(e.target.value) })}
                  placeholder="e.g. HDFC0001234"
                  className="w-full px-3 py-2 font-mono uppercase bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-900/20"
                />
                {form.ifscCode && !isValidIfscCode(form.ifscCode) && (
                  <p className="text-[10px] text-rose-600 mt-1">
                    Format: 4 letters, 0, then 6 alphanumeric chars (e.g. SBIN0000456)
                  </p>
                )}
              </div>

              <div>
                <label className="block font-semibold text-stone-700 mb-1">
                  Account Type
                </label>
                <select
                  value={form.accountType}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      accountType: e.target.value === 'savings' ? 'savings' : 'current',
                    })
                  }
                  className="w-full px-3 py-2 bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-900/20"
                >
                  <option value="current">Current Account</option>
                  <option value="savings">Savings Account</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-stone-700 mb-1">
                  Branch Name (Optional)
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={form.branchName}
                  onChange={(e) => setForm({ ...form, branchName: e.target.value })}
                  placeholder="e.g. Connaught Place, New Delhi"
                  className="w-full px-3 py-2 bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-900/20"
                />
              </div>

              <div>
                <label className="block font-semibold text-stone-700 mb-1">
                  Linked UPI ID (Optional — shows instant QR)
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={form.linkedUpiId}
                  onChange={(e) => setForm({ ...form, linkedUpiId: e.target.value.trim() })}
                  placeholder="e.g. yourshop@okhdfcbank"
                  className="w-full px-3 py-2 font-mono bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-900/20"
                />
                {form.linkedUpiId && !isValidUpiId(form.linkedUpiId) && (
                  <p className="text-[10px] text-rose-600 mt-1">
                    Enter a valid UPI ID (example: shop@oksbi)
                  </p>
                )}
              </div>

              <div>
                <label className="block font-semibold text-stone-700 mb-1">
                  Transfer Note (Optional)
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={form.note}
                  onChange={(e) => setForm({ ...form, note: e.target.value })}
                  placeholder="e.g. Mention Order ID in remarks"
                  className="w-full px-3 py-2 bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-900/20"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.enabled}
                  onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
                />
                <span className="font-medium text-stone-800">Active (Show on Checkout)</span>
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isPrimary}
                  onChange={(e) => setForm({ ...form, isPrimary: e.target.checked })}
                />
                <span className="font-medium text-stone-800">Set as Primary Account</span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-stone-200">
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setEditingId(null);
                }}
                className="px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-stone-700 hover:bg-stone-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-1.5 rounded-lg bg-emerald-900 text-white font-semibold hover:bg-emerald-950 disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {editingId ? 'Save Changes' : 'Add Account'}
              </button>
            </div>
          </form>
        )}

        {/* Checkout Rules Form */}
        {showOptions && (
          <form
            onSubmit={handleSaveOptions}
            className="border border-stone-200 rounded-xl p-4 bg-stone-50/50 space-y-3 text-xs"
          >
            <div>
              <label className="block font-semibold text-stone-700 mb-1">
                Customer Checkout Instructions
              </label>
              <textarea
                rows={2}
                maxLength={300}
                value={instructionsDraft}
                onChange={(e) => setInstructionsDraft(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-900/20"
              />
            </div>

            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={config.requireReferenceConfirmation}
                onChange={(e) =>
                  setConfig({ ...config, requireReferenceConfirmation: e.target.checked })
                }
                className="mt-0.5"
              />
              <span>
                <strong className="text-stone-900">
                  Require Bank UTR / Transaction Ref &amp; Confirmation Before Placing Order
                </strong>
                <span className="block text-[10px] text-stone-500">
                  Customers must enter their IMPS/NEFT/RTGS/UPI reference number (6–22 characters) and tick confirmation.
                </span>
              </span>
            </label>

            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={config.autoAcceptOnPayment}
                onChange={(e) =>
                  setConfig({ ...config, autoAcceptOnPayment: e.target.checked })
                }
                className="mt-0.5"
              />
              <span>
                <strong className="text-stone-900">
                  Auto-Confirm Order Status After Reference Submission
                </strong>
                <span className="block text-[10px] text-stone-500">
                  Payment status remains Pending Verification until you verify the credit inside your bank statement.
                </span>
              </span>
            </label>

            <div className="flex justify-end gap-2 pt-2 border-t border-stone-200">
              <button
                type="button"
                onClick={() => {
                  setInstructionsDraft(config.instructions || '');
                  setShowOptions(false);
                }}
                className="px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-stone-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-1.5 rounded-lg bg-emerald-900 text-white font-semibold hover:bg-emerald-950 disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Save Rules
              </button>
            </div>
          </form>
        )}

        {/* Saved Bank Accounts List */}
        {config.accounts.length === 0 ? (
          <div className="border border-dashed border-stone-300 rounded-xl p-6 text-center space-y-2">
            <Landmark className="w-8 h-8 mx-auto text-stone-300" />
            <p className="text-xs font-semibold text-stone-700">No bank accounts added yet</p>
            <p className="text-[11px] text-stone-500">
              Add your business bank account so customers can transfer payments directly with zero gateway charges.
            </p>
            <button
              type="button"
              onClick={openAddForm}
              className="mt-1 px-3.5 py-1.5 rounded-lg bg-stone-900 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-stone-800"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Your First Bank Account
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {config.accounts.map((acc) => {
              const revealed = Boolean(revealedIds[acc.id]);
              const isDeleting = confirmDeleteId === acc.id;
              return (
                <div
                  key={acc.id}
                  className={`rounded-xl border p-3.5 text-xs transition-colors ${
                    acc.enabled
                      ? 'border-stone-200 bg-white'
                      : 'border-stone-200 bg-stone-50 opacity-75'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-stone-900 text-sm">{acc.bankName}</span>
                        <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-stone-100 text-stone-600">
                          {acc.accountType}
                        </span>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                            acc.enabled
                              ? 'bg-emerald-100 text-emerald-900'
                              : 'bg-stone-200 text-stone-600'
                          }`}
                        >
                          {acc.enabled ? 'ON' : 'OFF'}
                        </span>
                        {acc.isPrimary && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 inline-flex items-center gap-1">
                            <Star className="w-2.5 h-2.5 fill-amber-600 text-amber-600" />
                            Primary
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-1.5 text-[11px] text-stone-700">
                        <div>
                          <span className="text-stone-400 block text-[10px]">Account Holder</span>
                          <span className="font-semibold text-stone-900">
                            {acc.accountHolderName}
                          </span>
                        </div>

                        <div>
                          <span className="text-stone-400 block text-[10px]">Account Number</span>
                          <div className="inline-flex items-center gap-1.5">
                            <span className="font-mono font-bold text-stone-900">
                              {revealed ? acc.accountNumber : maskBankAccountNumber(acc.accountNumber)}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setRevealedIds((prev) => ({
                                  ...prev,
                                  [acc.id]: !prev[acc.id],
                                }))
                              }
                              className="text-stone-500 hover:text-stone-900"
                              title={revealed ? 'Hide number' : 'Show full number'}
                            >
                              {revealed ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleCopy(`${acc.id}_no`, acc.accountNumber)}
                              className="text-stone-500 hover:text-stone-900 inline-flex items-center gap-0.5"
                              title="Copy account number"
                            >
                              <Copy className="w-3 h-3" />
                              {copiedKey === `${acc.id}_no` && (
                                <span className="text-[9px] text-emerald-700 font-semibold">
                                  Copied
                                </span>
                              )}
                            </button>
                          </div>
                        </div>

                        <div>
                          <span className="text-stone-400 block text-[10px]">IFSC Code</span>
                          <div className="inline-flex items-center gap-1.5">
                            <span className="font-mono font-bold text-stone-900">
                              {acc.ifscCode}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleCopy(`${acc.id}_ifsc`, acc.ifscCode)}
                              className="text-stone-500 hover:text-stone-900 inline-flex items-center gap-0.5"
                              title="Copy IFSC code"
                            >
                              <Copy className="w-3 h-3" />
                              {copiedKey === `${acc.id}_ifsc` && (
                                <span className="text-[9px] text-emerald-700 font-semibold">
                                  Copied
                                </span>
                              )}
                            </button>
                          </div>
                        </div>
                      </div>

                      {(acc.branchName || acc.linkedUpiId || acc.note) && (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-stone-500 pt-0.5">
                          {acc.branchName && <span>Branch: {acc.branchName}</span>}
                          {acc.linkedUpiId && (
                            <span className="font-mono text-emerald-900">
                              Linked UPI: {acc.linkedUpiId}
                            </span>
                          )}
                          {acc.note && <span>Note: {acc.note}</span>}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleToggleAccount(acc)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 border transition-colors ${
                          acc.enabled
                            ? 'bg-emerald-900 text-white border-emerald-900 hover:bg-emerald-950'
                            : 'bg-white text-stone-800 border-stone-300 hover:bg-stone-100'
                        }`}
                      >
                        <Power className="w-3 h-3" />
                        {acc.enabled ? 'Turn OFF' : 'Turn ON'}
                      </button>

                      {!acc.isPrimary && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleSetPrimary(acc)}
                          className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 border border-stone-300 bg-white text-stone-700 hover:bg-stone-100"
                          title="Set as Primary account"
                        >
                          <Star className="w-3 h-3" />
                          Primary
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => openEditForm(acc)}
                        className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 border border-stone-300 bg-white text-stone-800 hover:bg-stone-100"
                      >
                        <Pencil className="w-3 h-3" />
                        Edit
                      </button>

                      {!isDeleting ? (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => setConfirmDeleteId(acc.id)}
                          className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 border border-rose-200 bg-white text-rose-700 hover:bg-rose-50"
                        >
                          <Trash2 className="w-3 h-3" />
                          Delete
                        </button>
                      ) : (
                        <div className="inline-flex items-center gap-1 bg-rose-50 border border-rose-200 rounded-lg px-2 py-1">
                          <span className="text-[10px] text-rose-800 font-medium">Delete?</span>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void handleDeleteAccount(acc)}
                            className="px-2 py-0.5 rounded bg-rose-700 text-white text-[10px] font-semibold"
                          >
                            Yes
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-0.5 rounded border border-stone-300 bg-white text-[10px]"
                          >
                            No
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
