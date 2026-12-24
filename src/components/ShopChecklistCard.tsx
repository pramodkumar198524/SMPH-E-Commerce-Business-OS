import React, { useMemo, useState } from 'react';
import { CheckSquare, Plus, Square, Trash2 } from 'lucide-react';
import { ShopTask, ShopTaskShift } from '../types/commerce';

interface ShopChecklistCardProps {
  tasks: ShopTask[];
  isAdmin: boolean;
  onCreateTask: (payload: {
    dateStr: string;
    shift: ShopTaskShift;
    title: string;
    assignedTo?: string;
    handoverNote?: string;
  }) => Promise<boolean>;
  onToggleTask: (task: ShopTask) => Promise<void>;
  onDeleteTask: (id: string) => Promise<void>;
}

const SHIFT_META: Record<ShopTaskShift, { label: string; cls: string }> = {
  opening: { label: 'Opening', cls: 'bg-amber-50 text-amber-800' },
  day: { label: 'Day Shift', cls: 'bg-blue-50 text-blue-700' },
  closing: { label: 'Closing', cls: 'bg-zinc-200 text-zinc-800' },
};

export function ShopChecklistCard({
  tasks,
  isAdmin,
  onCreateTask,
  onToggleTask,
  onDeleteTask,
}: ShopChecklistCardProps) {
  const today = new Date().toISOString().slice(0, 10);
  const [shiftFilter, setShiftFilter] = useState<'all' | ShopTaskShift>('all');
  const [title, setTitle] = useState('');
  const [shift, setShift] = useState<ShopTaskShift>('opening');
  const [assignedTo, setAssignedTo] = useState('');
  const [handoverNote, setHandoverNote] = useState('');
  const [saving, setSaving] = useState(false);

  const visibleTasks = useMemo(() => {
    return tasks
      .filter((t) => (shiftFilter === 'all' ? true : t.shift === shiftFilter))
      .sort((a, b) => Number(a.completed) - Number(b.completed) || b.dateStr.localeCompare(a.dateStr));
  }, [tasks, shiftFilter]);

  const completedCount = tasks.filter((t) => t.completed).length;

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    const ok = await onCreateTask({
      dateStr: today,
      shift,
      title: title.trim(),
      assignedTo: assignedTo.trim() || undefined,
      handoverNote: handoverNote.trim() || undefined,
    });
    setSaving(false);
    if (ok) {
      setTitle('');
      setAssignedTo('');
      setHandoverNote('');
    }
  };

  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-4 shadow-xs sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-100 text-zinc-800">
            <CheckSquare className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-zinc-900">
              Daily Shop Checklist &amp; Shift Handover
            </h3>
            <p className="text-xs text-zinc-500 tabular-nums">
              {completedCount} / {tasks.length} tasks done · Shared live with staff
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          {(['all', 'opening', 'day', 'closing'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setShiftFilter(s)}
              className={`whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium ${
                shiftFilter === s
                  ? 'bg-zinc-900 text-white'
                  : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
              }`}
            >
              {s === 'all' ? 'All' : SHIFT_META[s].label}
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={handleAdd} className="mt-3 space-y-2 rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs">
        <div className="flex flex-wrap gap-2">
          <select
            value={shift}
            onChange={(e) => setShift(e.target.value as ShopTaskShift)}
            className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5"
          >
            <option value="opening">Opening</option>
            <option value="day">Day Shift</option>
            <option value="closing">Closing</option>
          </select>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={160}
            placeholder="e.g. Tally cash drawer, check cold-storage temp, close shutter..."
            className="min-w-[180px] flex-1 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5"
          />
          <button
            type="submit"
            disabled={saving || !title.trim()}
            className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Add
          </button>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <input
            value={assignedTo}
            onChange={(e) => setAssignedTo(e.target.value)}
            maxLength={80}
            placeholder="Assigned staff name (optional)"
            className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5"
          />
          <input
            value={handoverNote}
            onChange={(e) => setHandoverNote(e.target.value)}
            maxLength={300}
            placeholder="Handover note for next shift (optional)"
            className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5"
          />
        </div>
      </form>

      <div className="mt-3 space-y-1.5">
        {visibleTasks.length === 0 ? (
          <div className="rounded-lg border border-dashed border-zinc-200 py-5 text-center text-xs text-zinc-500">
            No tasks in this shift yet.
          </div>
        ) : (
          visibleTasks.slice(0, 12).map((t) => (
            <div
              key={t.id}
              className={`flex items-start justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                t.completed ? 'border-zinc-100 bg-zinc-50/50 opacity-75' : 'border-zinc-200 bg-white'
              }`}
            >
              <button
                type="button"
                onClick={() => void onToggleTask(t)}
                className="flex min-w-0 flex-1 items-start gap-2 text-left"
              >
                {t.completed ? (
                  <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <Square className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" />
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`font-medium ${t.completed ? 'line-through text-zinc-400' : 'text-zinc-900'}`}>
                      {t.title}
                    </span>
                    <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${SHIFT_META[t.shift].cls}`}>
                      {SHIFT_META[t.shift].label}
                    </span>
                    {t.assignedTo && (
                      <span className="text-[10px] text-zinc-500">· {t.assignedTo}</span>
                    )}
                  </div>
                  {t.handoverNote && (
                    <p className="mt-0.5 text-[11px] text-zinc-500">Note: {t.handoverNote}</p>
                  )}
                </div>
              </button>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => void onDeleteTask(t.id)}
                  className="rounded p-1 text-zinc-400 hover:bg-rose-50 hover:text-rose-600"
                  title="Delete task"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </section>
  );
}
