import React, { useMemo, useState } from 'react';
import {
  CalendarCheck,
  Download,
  MessageCircle,
  Pencil,
  Plus,
  Trash2,
  UserCheck,
  Wallet,
  X,
} from 'lucide-react';
import {
  AttendanceStatus,
  PublicStoreSettings,
  StaffAdvance,
  StaffAdvanceType,
  StaffAttendance,
  StaffMember,
} from '../types/commerce';
import {
  buildWhatsAppLink,
  downloadSalarySlipPdf,
  formatINR,
} from '../utils/commerceHelpers';

interface StaffPayrollPanelProps {
  staffMembers: StaffMember[];
  attendance: StaffAttendance[];
  advances: StaffAdvance[];
  settings: PublicStoreSettings;
  onSaveStaff: (payload: {
    id?: string;
    name: string;
    role: string;
    phone: string;
    monthlySalary: number;
    joiningDate: string;
    status: 'active' | 'inactive';
    upiId: string;
    notes: string;
  }) => Promise<boolean>;
  onDeleteStaff: (staffId: string) => Promise<void>;
  onMarkAttendance: (payload: {
    staffId: string;
    staffName: string;
    dateStr: string;
    status: AttendanceStatus;
  }) => Promise<boolean>;
  onAddAdvance: (payload: {
    staffId: string;
    staffName: string;
    entryType: StaffAdvanceType;
    amount: number;
    mode: 'cash' | 'upi' | 'bank';
    dateStr: string;
    note: string;
  }) => Promise<boolean>;
  onDeleteAdvance: (advanceId: string) => Promise<void>;
}

const ATTENDANCE_LABELS: { status: AttendanceStatus; short: string; label: string; activeCls: string }[] = [
  { status: 'present', short: 'P', label: 'Present', activeCls: 'bg-emerald-900 text-white border-emerald-900' },
  { status: 'half_day', short: 'H', label: 'Half Day', activeCls: 'bg-amber-600 text-white border-amber-600' },
  { status: 'paid_leave', short: 'L', label: 'Paid Leave', activeCls: 'bg-blue-700 text-white border-blue-700' },
  { status: 'absent', short: 'A', label: 'Absent', activeCls: 'bg-rose-700 text-white border-rose-700' },
];

export function StaffPayrollPanel({
  staffMembers,
  attendance,
  advances,
  settings,
  onSaveStaff,
  onDeleteStaff,
  onMarkAttendance,
  onAddAdvance,
  onDeleteAdvance,
}: StaffPayrollPanelProps) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [selectedMonth, setSelectedMonth] = useState(todayStr.slice(0, 7));

  // Add / Edit Staff Form
  const [showAddStaff, setShowAddStaff] = useState(false);
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [staffName, setStaffName] = useState('');
  const [staffRole, setStaffRole] = useState('Sales Associate');
  const [staffPhone, setStaffPhone] = useState('');
  const [staffSalary, setStaffSalary] = useState('15000');
  const [staffJoinDate, setStaffJoinDate] = useState(todayStr);
  const [staffStatus, setStaffStatus] = useState<'active' | 'inactive'>('active');
  const [staffUpi, setStaffUpi] = useState('');
  const [staffNotes, setStaffNotes] = useState('');
  const [staffFeedback, setStaffFeedback] = useState('');
  const [savingStaff, setSavingStaff] = useState(false);

  // Add Advance / Bonus / Salary Paid Form
  const [advStaffId, setAdvStaffId] = useState('');
  const [advType, setAdvType] = useState<StaffAdvanceType>('advance');
  const [advAmount, setAdvAmount] = useState('');
  const [advMode, setAdvMode] = useState<'cash' | 'upi' | 'bank'>('cash');
  const [advDate, setAdvDate] = useState(todayStr);
  const [advNote, setAdvNote] = useState('');
  const [savingAdv, setSavingAdv] = useState(false);

  const daysInMonth = useMemo(() => {
    const [y, m] = selectedMonth.split('-').map(Number);
    if (!y || !m) return 30;
    return new Date(y, m, 0).getDate();
  }, [selectedMonth]);

  const attendanceForDate = useMemo(() => {
    const map = new Map<string, AttendanceStatus>();
    attendance
      .filter((a) => a.dateStr === selectedDate)
      .forEach((a) => map.set(a.staffId, a.status));
    return map;
  }, [attendance, selectedDate]);

  const payrollRows = useMemo(() => {
    return staffMembers.map((member) => {
      const monthAtt = attendance.filter(
        (a) => a.staffId === member.id && a.dateStr.startsWith(selectedMonth),
      );
      const presentDays = monthAtt.filter((a) => a.status === 'present').length;
      const halfDays = monthAtt.filter((a) => a.status === 'half_day').length;
      const paidLeaves = monthAtt.filter((a) => a.status === 'paid_leave').length;
      const absentDays = monthAtt.filter((a) => a.status === 'absent').length;
      const payableDays = presentDays + paidLeaves + halfDays * 0.5;
      const earnedSalary = Number(
        ((member.monthlySalary / Math.max(1, daysInMonth)) * payableDays).toFixed(2),
      );

      const monthAdv = advances.filter(
        (x) => x.staffId === member.id && x.dateStr.startsWith(selectedMonth),
      );
      const totalAdvances = monthAdv
        .filter((x) => x.entryType === 'advance')
        .reduce((s, x) => s + x.amount, 0);
      const totalBonuses = monthAdv
        .filter((x) => x.entryType === 'bonus')
        .reduce((s, x) => s + x.amount, 0);
      const totalPaid = monthAdv
        .filter((x) => x.entryType === 'salary_paid')
        .reduce((s, x) => s + x.amount, 0);

      const netPayable = Number(
        Math.max(0, earnedSalary + totalBonuses - totalAdvances - totalPaid).toFixed(2),
      );

      return {
        member,
        presentDays,
        halfDays,
        paidLeaves,
        absentDays,
        payableDays,
        earnedSalary,
        totalAdvances,
        totalBonuses,
        totalPaid,
        netPayable,
      };
    });
  }, [staffMembers, attendance, advances, selectedMonth, daysInMonth]);

  const totalNetPayable = useMemo(
    () => payrollRows.reduce((s, r) => s + r.netPayable, 0),
    [payrollRows],
  );

  const monthAdvances = useMemo(
    () =>
      advances
        .filter((x) => x.dateStr.startsWith(selectedMonth))
        .sort((a, b) => b.dateStr.localeCompare(a.dateStr)),
    [advances, selectedMonth],
  );

  const resetStaffForm = () => {
    setEditingStaffId(null);
    setStaffName('');
    setStaffRole('Sales Associate');
    setStaffPhone('');
    setStaffSalary('15000');
    setStaffJoinDate(todayStr);
    setStaffStatus('active');
    setStaffUpi('');
    setStaffNotes('');
  };

  const startEditStaff = (member: StaffMember) => {
    setEditingStaffId(member.id);
    setStaffName(member.name);
    setStaffRole(member.role);
    setStaffPhone(member.phone);
    setStaffSalary(String(member.monthlySalary));
    setStaffJoinDate(member.joiningDate || todayStr);
    setStaffStatus(member.status || 'active');
    setStaffUpi(member.upiId || '');
    setStaffNotes(member.notes || '');
    setStaffFeedback('');
    setShowAddStaff(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveStaffSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (staffName.trim().length < 2 || staffPhone.trim().length < 10) {
      setStaffFeedback('Please enter a valid name (min 2 chars) and 10-digit phone number.');
      return;
    }
    setSavingStaff(true);
    setStaffFeedback('');
    try {
      const ok = await onSaveStaff({
        ...(editingStaffId ? { id: editingStaffId } : {}),
        name: staffName.trim(),
        role: staffRole.trim() || 'Staff',
        phone: staffPhone.trim(),
        monthlySalary: Math.max(0, Number(staffSalary) || 0),
        joiningDate: staffJoinDate || todayStr,
        status: staffStatus,
        upiId: staffUpi.trim(),
        notes: staffNotes.trim(),
      });
      if (ok) {
        const msg = editingStaffId
          ? `Staff details updated for ${staffName.trim()}.`
          : `Added ${staffName.trim()} to staff directory.`;
        resetStaffForm();
        setShowAddStaff(false);
        setStaffFeedback(msg);
        window.setTimeout(() => setStaffFeedback(''), 3000);
      } else {
        setStaffFeedback('Could not save staff details. Please try again.');
      }
    } finally {
      setSavingStaff(false);
    }
  };

  const handleCreateAdvance = async (e: React.FormEvent) => {
    e.preventDefault();
    const member = staffMembers.find((m) => m.id === advStaffId);
    const amt = Number(advAmount);
    if (!member || !Number.isFinite(amt) || amt <= 0) return;
    setSavingAdv(true);
    try {
      const ok = await onAddAdvance({
        staffId: member.id,
        staffName: member.name,
        entryType: advType,
        amount: amt,
        mode: advMode,
        dateStr: advDate || todayStr,
        note: advNote.trim(),
      });
      if (ok) {
        setAdvAmount('');
        setAdvNote('');
      }
    } finally {
      setSavingAdv(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & KPI Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-stone-900 flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-emerald-800" />
            Staff Attendance &amp; Monthly Payroll
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            Track daily attendance, salary advances, bonuses, and export printable Salary Slip PDFs.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value || todayStr.slice(0, 7))}
            aria-label="Payroll month"
            className="px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg bg-white"
          />
          <button
            type="button"
            onClick={() => {
              if (showAddStaff) {
                resetStaffForm();
                setShowAddStaff(false);
              } else {
                resetStaffForm();
                setShowAddStaff(true);
              }
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-950 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            {showAddStaff ? 'Close Form' : 'Add Staff Member'}
          </button>
        </div>
      </div>

      {staffFeedback && (
        <p className="text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2">
          {staffFeedback}
        </p>
      )}

      {/* Add / Edit Staff Member Form */}
      {showAddStaff && (
        <form
          onSubmit={handleSaveStaffSubmit}
          className="bg-white border border-stone-200 rounded-xl p-4 sm:p-5 space-y-3 text-xs"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-stone-100">
            <h3 className="text-sm font-semibold text-stone-900">
              {editingStaffId ? `Edit Staff Details — ${staffName || 'Employee'}` : 'Add New Staff Member'}
            </h3>
            <button
              type="button"
              onClick={() => {
                resetStaffForm();
                setShowAddStaff(false);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-stone-200 text-stone-600 hover:bg-stone-50 text-[11px] font-semibold"
            >
              <X className="w-3.5 h-3.5" />
              Cancel
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-stone-500 mb-1">Full Name *</label>
              <input
                required
                minLength={2}
                maxLength={100}
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                placeholder="e.g. Rajesh Kumar"
                className="w-full px-2.5 py-2 border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-stone-500 mb-1">Role *</label>
              <input
                required
                minLength={2}
                maxLength={60}
                value={staffRole}
                onChange={(e) => setStaffRole(e.target.value)}
                placeholder="Cashier / Helper"
                className="w-full px-2.5 py-2 border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-stone-500 mb-1">Phone *</label>
              <input
                required
                minLength={10}
                maxLength={20}
                value={staffPhone}
                onChange={(e) => setStaffPhone(e.target.value)}
                placeholder="9876543210"
                className="w-full px-2.5 py-2 border border-stone-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-stone-500 mb-1">Monthly Salary (₹) *</label>
              <input
                required
                type="number"
                min={0}
                value={staffSalary}
                onChange={(e) => setStaffSalary(e.target.value)}
                className="w-full px-2.5 py-2 border border-stone-300 rounded-lg font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-stone-500 mb-1">Joining Date</label>
              <input
                type="date"
                value={staffJoinDate}
                onChange={(e) => setStaffJoinDate(e.target.value || todayStr)}
                className="w-full px-2.5 py-2 border border-stone-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-stone-500 mb-1">Status</label>
              <select
                value={staffStatus}
                onChange={(e) => setStaffStatus(e.target.value as 'active' | 'inactive')}
                className="w-full px-2.5 py-2 border border-stone-300 rounded-lg bg-white"
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
            <div>
              <label className="block text-stone-500 mb-1">UPI ID (optional)</label>
              <input
                maxLength={80}
                value={staffUpi}
                onChange={(e) => setStaffUpi(e.target.value)}
                placeholder="name@upi"
                className="w-full px-2.5 py-2 border border-stone-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-stone-500 mb-1">Notes (optional)</label>
              <input
                maxLength={240}
                value={staffNotes}
                onChange={(e) => setStaffNotes(e.target.value)}
                placeholder="Shift / ID / remarks"
                className="w-full px-2.5 py-2 border border-stone-300 rounded-lg"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                resetStaffForm();
                setShowAddStaff(false);
              }}
              className="px-4 py-2 border border-stone-300 text-stone-700 font-semibold rounded-lg hover:bg-stone-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingStaff}
              className="px-5 py-2 bg-emerald-900 text-white font-semibold rounded-lg hover:bg-emerald-950 disabled:opacity-50 whitespace-nowrap"
            >
              {savingStaff
                ? 'Saving...'
                : editingStaffId
                  ? 'Update Staff Details'
                  : 'Save Staff'}
            </button>
          </div>
        </form>
      )}

      {/* Daily Attendance Register */}
      <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-stone-200 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-stone-900 flex items-center gap-2">
            <CalendarCheck className="w-4 h-4 text-emerald-800" />
            Daily Attendance Register
          </h3>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value || todayStr)}
            aria-label="Attendance date"
            className="px-2.5 py-1.5 text-xs font-mono border border-stone-300 rounded-lg bg-white"
          />
        </div>
        {staffMembers.length === 0 ? (
          <p className="p-6 text-xs text-stone-500 text-center">
            Add your first staff member above to start marking attendance and generating salary slips.
          </p>
        ) : (
          <div className="divide-y divide-stone-100">
            {staffMembers.map((m) => {
              const currentStatus = attendanceForDate.get(m.id);
              return (
                <div
                  key={m.id}
                  className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-stone-900 flex flex-wrap items-center gap-1.5">
                      <span>{m.name}</span>
                      <span className="font-normal text-stone-500">· {m.role}</span>
                      {m.status === 'inactive' && (
                        <span className="px-1.5 py-0.5 rounded bg-stone-200 text-stone-700 text-[10px] font-semibold">
                          Inactive
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-stone-500 font-mono">
                      {m.phone} · Base {formatINR(m.monthlySalary)}/mo
                      {m.upiId ? ` · ${m.upiId}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {ATTENDANCE_LABELS.map((opt) => {
                      const active = currentStatus === opt.status;
                      return (
                        <button
                          key={opt.status}
                          type="button"
                          title={opt.label}
                          onClick={() =>
                            onMarkAttendance({
                              staffId: m.id,
                              staffName: m.name,
                              dateStr: selectedDate,
                              status: opt.status,
                            })
                          }
                          className={`px-2.5 py-1.5 text-[11px] font-bold rounded-lg border transition-colors whitespace-nowrap ${
                            active
                              ? opt.activeCls
                              : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
                          }`}
                        >
                          {opt.short} · {opt.label.split(' ')[0]}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => startEditStaff(m)}
                      title={`Edit ${m.name}`}
                      aria-label={`Edit ${m.name}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-stone-300 bg-white text-stone-700 hover:bg-stone-50 whitespace-nowrap"
                    >
                      <Pencil className="w-3 h-3" />
                      Edit
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Monthly Payroll Summary & Salary Slip PDF */}
      <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-stone-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-stone-900 flex items-center gap-2">
              <Wallet className="w-4 h-4 text-emerald-800" />
              Monthly Payroll Summary ({selectedMonth} · {daysInMonth} days)
            </h3>
            <p className="text-[11px] text-stone-500">
              Payable days = Present + Paid Leave + (0.5 × Half Day).
            </p>
          </div>
          <span className="text-sm font-bold text-emerald-950 tabular-nums">
            Total Net Payable: {formatINR(totalNetPayable)}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-stone-50 text-stone-500 text-left">
              <tr>
                <th className="px-4 py-2.5 font-medium">Staff</th>
                <th className="px-4 py-2.5 font-medium text-right">Base Salary</th>
                <th className="px-4 py-2.5 font-medium text-center">P / H / L / A</th>
                <th className="px-4 py-2.5 font-medium text-right">Earned</th>
                <th className="px-4 py-2.5 font-medium text-right">Bonus</th>
                <th className="px-4 py-2.5 font-medium text-right">Adv. / Paid</th>
                <th className="px-4 py-2.5 font-medium text-right">Net Payable</th>
                <th className="px-4 py-2.5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 tabular-nums">
              {payrollRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-6 text-center text-stone-500">
                    No employees added yet.
                  </td>
                </tr>
              ) : (
                payrollRows.map((r) => {
                  const waText = `Namaste ${r.member.name}, your ${settings.storeName} salary summary for ${selectedMonth}: Payable Days ${r.payableDays}/${daysInMonth}, Earned ${formatINR(r.earnedSalary)}, Bonus ${formatINR(r.totalBonuses)}, Advance ${formatINR(r.totalAdvances)}, Paid ${formatINR(r.totalPaid)}, Net Balance Payable ${formatINR(r.netPayable)}.`;
                  return (
                    <tr key={r.member.id}>
                      <td className="px-4 py-2.5">
                        <p className="font-semibold text-stone-900 flex items-center gap-1.5">
                          <span>{r.member.name}</span>
                          {r.member.status === 'inactive' && (
                            <span className="px-1.5 py-0.5 rounded bg-stone-200 text-stone-700 text-[9px] font-semibold">
                              Inactive
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-stone-500">{r.member.role}</p>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono">
                        {formatINR(r.member.monthlySalary)}
                      </td>
                      <td className="px-4 py-2.5 text-center font-mono text-[11px]">
                        {r.presentDays} / {r.halfDays} / {r.paidLeaves} / {r.absentDays}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono">
                        {formatINR(r.earnedSalary)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-emerald-800">
                        +{formatINR(r.totalBonuses)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-amber-800">
                        −{formatINR(r.totalAdvances + r.totalPaid)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold text-stone-900">
                        {formatINR(r.netPayable)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              downloadSalarySlipPdf({
                                settings,
                                staffName: r.member.name,
                                role: r.member.role,
                                phone: r.member.phone,
                                monthLabel: selectedMonth,
                                daysInMonth,
                                monthlySalary: r.member.monthlySalary,
                                presentDays: r.presentDays,
                                halfDays: r.halfDays,
                                paidLeaves: r.paidLeaves,
                                absentDays: r.absentDays,
                                payableDays: r.payableDays,
                                earnedSalary: r.earnedSalary,
                                bonuses: r.totalBonuses,
                                advances: r.totalAdvances,
                                alreadyPaid: r.totalPaid,
                                netPayable: r.netPayable,
                                upiId: r.member.upiId,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-900 text-white text-[11px] font-semibold rounded hover:bg-emerald-950 whitespace-nowrap"
                          >
                            <Download className="w-3 h-3" />
                            Slip PDF
                          </button>
                          <a
                            href={buildWhatsAppLink(r.member.phone, waText)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-1 border border-stone-300 text-stone-700 text-[11px] font-semibold rounded hover:bg-stone-50"
                            title="Share salary summary on WhatsApp"
                          >
                            <MessageCircle className="w-3 h-3 text-emerald-800" />
                          </a>
                          <button
                            type="button"
                            onClick={() => startEditStaff(r.member)}
                            aria-label={`Edit ${r.member.name}`}
                            title="Edit staff details"
                            className="p-1 rounded border border-stone-200 text-stone-600 hover:bg-stone-50 hover:text-emerald-900"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteStaff(r.member.id)}
                            aria-label={`Delete ${r.member.name}`}
                            className="p-1 text-stone-400 hover:text-rose-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Log Advance / Bonus / Salary Paid */}
      <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-stone-200">
          <h3 className="text-sm font-semibold text-stone-900">
            Log Staff Advance, Bonus or Salary Payment
          </h3>
        </div>
        <form
          onSubmit={handleCreateAdvance}
          className="p-4 bg-stone-50/50 border-b border-stone-200 flex flex-wrap items-end gap-2.5 text-xs"
        >
          <div className="min-w-[160px]">
            <label className="block text-stone-500 mb-1">Staff Member *</label>
            <select
              required
              value={advStaffId}
              onChange={(e) => setAdvStaffId(e.target.value)}
              className="w-full px-2.5 py-2 border border-stone-300 rounded-lg bg-white"
            >
              <option value="">Select employee...</option>
              {staffMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-stone-500 mb-1">Type</label>
            <select
              value={advType}
              onChange={(e) => setAdvType(e.target.value as StaffAdvanceType)}
              className="px-2.5 py-2 border border-stone-300 rounded-lg bg-white"
            >
              <option value="advance">Advance (−)</option>
              <option value="bonus">Bonus (+)</option>
              <option value="salary_paid">Salary Paid (−)</option>
            </select>
          </div>
          <div>
            <label className="block text-stone-500 mb-1">Amount (₹) *</label>
            <input
              required
              type="number"
              min={1}
              step="1"
              value={advAmount}
              onChange={(e) => setAdvAmount(e.target.value)}
              className="w-28 px-2.5 py-2 border border-stone-300 rounded-lg bg-white font-mono"
            />
          </div>
          <div>
            <label className="block text-stone-500 mb-1">Mode</label>
            <select
              value={advMode}
              onChange={(e) => setAdvMode(e.target.value as 'cash' | 'upi' | 'bank')}
              className="px-2.5 py-2 border border-stone-300 rounded-lg bg-white"
            >
              <option value="cash">Cash</option>
              <option value="upi">UPI</option>
              <option value="bank">Bank</option>
            </select>
          </div>
          <div>
            <label className="block text-stone-500 mb-1">Date</label>
            <input
              type="date"
              value={advDate}
              onChange={(e) => setAdvDate(e.target.value || todayStr)}
              className="px-2.5 py-2 border border-stone-300 rounded-lg bg-white font-mono"
            />
          </div>
          <div className="flex-1 min-w-[140px]">
            <label className="block text-stone-500 mb-1">Note</label>
            <input
              value={advNote}
              onChange={(e) => setAdvNote(e.target.value)}
              placeholder="Optional note"
              className="w-full px-2.5 py-2 border border-stone-300 rounded-lg bg-white"
            />
          </div>
          <button
            type="submit"
            disabled={savingAdv || !advStaffId || !advAmount}
            className="px-4 py-2 bg-stone-900 text-white font-semibold rounded-lg hover:bg-stone-800 disabled:opacity-40 whitespace-nowrap"
          >
            {savingAdv ? 'Saving...' : 'Save Entry'}
          </button>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-stone-50 text-stone-500 text-left">
              <tr>
                <th className="px-4 py-2 font-medium">Date</th>
                <th className="px-4 py-2 font-medium">Employee</th>
                <th className="px-4 py-2 font-medium">Type</th>
                <th className="px-4 py-2 font-medium">Mode</th>
                <th className="px-4 py-2 font-medium">Note</th>
                <th className="px-4 py-2 font-medium text-right">Amount</th>
                <th className="px-4 py-2 w-10"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 tabular-nums">
              {monthAdvances.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-5 text-center text-stone-500">
                    No advances, bonuses, or salary payouts recorded in {selectedMonth}.
                  </td>
                </tr>
              ) : (
                monthAdvances.map((a) => (
                  <tr key={a.id}>
                    <td className="px-4 py-2 font-mono text-stone-600">{a.dateStr}</td>
                    <td className="px-4 py-2 font-medium text-stone-900">{a.staffName}</td>
                    <td className="px-4 py-2 uppercase text-[10px] font-semibold text-stone-700">
                      {a.entryType.replace(/_/g, ' ')}
                    </td>
                    <td className="px-4 py-2 uppercase text-[10px] text-stone-500">{a.mode}</td>
                    <td className="px-4 py-2 text-stone-500">{a.note || '—'}</td>
                    <td className="px-4 py-2 text-right font-mono font-semibold">
                      {formatINR(a.amount)}
                    </td>
                    <td className="px-4 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => onDeleteAdvance(a.id)}
                        aria-label="Delete payroll entry"
                        className="text-stone-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
