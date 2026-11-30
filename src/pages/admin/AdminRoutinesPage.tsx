import React, { useEffect, useState } from 'react';
import { Clock, Globe, Pencil, Plus, Trash2, X } from 'lucide-react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  createRoutine,
  deleteRoutine,
  subscribeAdminRoutines,
  updateRoutine,
} from '../../services/firestoreService';
import type { BatchId, RoutineRecord, SubjectName } from '../../types';
import { getBatchLabel, PREDEFINED_BATCHES, SUBJECT_OPTIONS } from '../../utils/batches';
import {
  BANGLADESH_WEEKDAYS,
  formatBangladeshTimeRange,
  formatRoutineDay,
  getCurrentBangladeshDateTimeLabel,
  getCurrentBangladeshDay,
  parseTime24To12hParts,
  parts12hToTime24,
  resolveRoutineWeekday,
  type BangladeshWeekdayValue,
} from '../../utils/bangladeshTime';

const HOURS_12 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const MINUTES_60 = Array.from({ length: 60 }, (_, idx) => idx);

function BangladeshTimeSelect({
  label,
  value24,
  onChange,
}: {
  label: string;
  value24: string;
  onChange: (next24: string) => void;
}) {
  const { hour12, minute, period } = parseTime24To12hParts(value24);

  return (
    <div>
      <label className="block text-xs text-slate-300 mb-1">{label}</label>
      <div className="grid grid-cols-3 gap-1.5">
        <select
          aria-label={`${label} hour`}
          value={hour12}
          onChange={(e) => onChange(parts12hToTime24(Number(e.target.value), minute, period))}
          className="rounded-lg border border-white/15 bg-[#070B14] px-2 py-2 text-sm font-mono-tabular text-white"
        >
          {HOURS_12.map((h) => (
            <option key={h} value={h}>
              {String(h).padStart(2, '0')}
            </option>
          ))}
        </select>
        <select
          aria-label={`${label} minute`}
          value={minute}
          onChange={(e) => onChange(parts12hToTime24(hour12, Number(e.target.value), period))}
          className="rounded-lg border border-white/15 bg-[#070B14] px-2 py-2 text-sm font-mono-tabular text-white"
        >
          {MINUTES_60.map((m) => (
            <option key={m} value={m}>
              {String(m).padStart(2, '0')}
            </option>
          ))}
        </select>
        <select
          aria-label={`${label} AM or PM`}
          value={period}
          onChange={(e) =>
            onChange(parts12hToTime24(hour12, minute, e.target.value as 'AM' | 'PM'))
          }
          className="rounded-lg border border-white/15 bg-[#070B14] px-2 py-2 text-sm font-semibold text-[#22D3EE]"
        >
          <option value="AM">AM</option>
          <option value="PM">PM</option>
        </select>
      </div>
    </div>
  );
}

export function AdminRoutinesPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [routines, setRoutines] = useState<RoutineRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [batchFilter, setBatchFilter] = useState<'ALL' | BatchId>('ALL');
  const [bdClock, setBdClock] = useState(() => getCurrentBangladeshDateTimeLabel());
  const [currentBdDay, setCurrentBdDay] = useState<BangladeshWeekdayValue>(() =>
    getCurrentBangladeshDay()
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RoutineRecord | null>(null);
  const [batchId, setBatchId] = useState<BatchId>('SSC_2028');
  const [subject, setSubject] = useState<SubjectName>('Physics');
  const [classDay, setClassDay] = useState<BangladeshWeekdayValue>(() => getCurrentBangladeshDay());
  const [startTime, setStartTime] = useState('16:00');
  const [endTime, setEndTime] = useState('17:30');
  const [teacherName, setTeacherName] = useState('Sir Robin');
  const [instructions, setInstructions] = useState('');
  const [published, setPublished] = useState(true);
  const [saving, setSaving] = useState(false);

  const [deletingItem, setDeletingItem] = useState<RoutineRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setBdClock(getCurrentBangladeshDateTimeLabel());
      setCurrentBdDay(getCurrentBangladeshDay());
    }, 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    setLoading(true);
    const unsub = subscribeAdminRoutines(
      (list) => {
        setRoutines(list);
        setLoading(false);
      },
      (err) => {
        showToast('error', 'Failed to Load Routines', err.message);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [showToast]);

  const openCreateModal = () => {
    setEditing(null);
    setBatchId('SSC_2028');
    setSubject('Physics');
    setClassDay(getCurrentBangladeshDay());
    setStartTime('16:00');
    setEndTime('17:30');
    setTeacherName('Sir Robin');
    setInstructions('');
    setPublished(true);
    setModalOpen(true);
  };

  const openEditModal = (r: RoutineRecord) => {
    setEditing(r);
    setBatchId(r.batchId);
    setSubject(r.subject);
    setClassDay(resolveRoutineWeekday(r.classDate));
    setStartTime(r.startTime);
    setEndTime(r.endTime);
    setTeacherName(r.teacherName);
    setInstructions(r.instructions);
    setPublished(r.published);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (endTime <= startTime) {
      showToast(
        'error',
        'Invalid Time Range',
        'End Time (বাংলাদেশ সময়) must be later than Start Time.'
      );
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await updateRoutine(editing.id, {
          batchId,
          subject,
          classDate: classDay,
          startTime,
          endTime,
          teacherName,
          instructions,
          published,
        });
        showToast('success', 'Routine Updated', `${subject} schedule saved.`);
      } else {
        await createRoutine({
          batchId,
          subject,
          classDate: classDay,
          startTime,
          endTime,
          teacherName,
          instructions,
          published,
          createdBy: user.uid,
        });
        showToast('success', 'Routine Created', `${subject} class scheduled.`);
      }
      setModalOpen(false);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to save routine.';
      showToast('error', 'Save Failed', msg);
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (r: RoutineRecord) => {
    try {
      await updateRoutine(r.id, {
        batchId: r.batchId,
        subject: r.subject,
        classDate: resolveRoutineWeekday(r.classDate),
        startTime: r.startTime,
        endTime: r.endTime,
        teacherName: r.teacherName,
        instructions: r.instructions,
        published: !r.published,
      });
      showToast(
        'success',
        !r.published ? 'Routine Published' : 'Routine Unpublished',
        `${getBatchLabel(r.batchId)} · ${r.subject}`
      );
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to update status.';
      showToast('error', 'Status Update Failed', msg);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingItem) return;
    setDeleting(true);
    try {
      await deleteRoutine(deletingItem.id);
      setDeletingItem(null);
      showToast('success', 'Routine Deleted');
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Delete failed.';
      showToast('error', 'Delete Failed', msg);
    } finally {
      setDeleting(false);
    }
  };

  const filtered = routines.filter((r) => (batchFilter === 'ALL' ? true : r.batchId === batchFilter));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-[#22D3EE]">Weekly Schedule Controller · Bangladesh Time (BST)</p>
          <h1 className="mt-1 font-display text-2xl font-bold text-white">
            Class Routine Management
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            Create and publish weekly class routines by day (বার) and Bangladesh Standard Time.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-lg bg-[#0B3D91] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#134db3] self-start whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          <span>Create Routine</span>
        </button>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="max-w-xs w-full">
          <select
            value={batchFilter}
            onChange={(e) => setBatchFilter(e.target.value as 'ALL' | BatchId)}
            aria-label="Filter routines by batch"
            className="w-full rounded-lg border border-white/15 bg-[#0D1525] px-3 py-2 text-sm text-white"
          >
            <option value="ALL">All 16 Batches</option>
            {PREDEFINED_BATCHES.map((b) => (
              <option key={b.id} value={b.id}>
                {b.label}
              </option>
            ))}
          </select>
        </div>
        <div className="inline-flex items-center gap-2 rounded-lg border border-[#22D3EE]/25 bg-[#0D1525] px-3 py-2 text-xs text-slate-200 self-start">
          <Clock className="h-3.5 w-3.5 text-[#22D3EE] shrink-0" />
          <span className="font-mono-tabular">{bdClock}</span>
        </div>
      </div>

      <div className="rounded-2xl border border-white/10 bg-[#0D1525] overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-400">Loading routines...</div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            No routines created for the selected filter yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-white/10 text-xs text-slate-400">
                  <th className="py-3.5 px-4 font-medium">Batch</th>
                  <th className="py-3.5 px-4 font-medium">Subject</th>
                  <th className="py-3.5 px-4 font-medium">Day &amp; Time (বাংলাদেশ সময়)</th>
                  <th className="py-3.5 px-4 font-medium">Teacher</th>
                  <th className="py-3.5 px-4 font-medium">Status</th>
                  <th className="py-3.5 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {filtered.map((r) => {
                  const isToday = resolveRoutineWeekday(r.classDate) === currentBdDay;
                  return (
                    <tr key={r.id} className="hover:bg-white/[0.03]">
                      <td className="py-3 px-4 font-medium text-white whitespace-nowrap">
                        {getBatchLabel(r.batchId)}
                      </td>
                      <td className="py-3 px-4 text-[#22D3EE] whitespace-nowrap">{r.subject}</td>
                      <td className="py-3 px-4 text-xs text-slate-200 whitespace-nowrap">
                        <span className="font-medium text-white">{formatRoutineDay(r.classDate)}</span>
                        {isToday && (
                          <span className="ml-2 text-[11px] font-medium text-[#10B981]">
                            (আজ)
                          </span>
                        )}
                        <span className="mx-1.5 text-slate-500">·</span>
                        <span className="font-mono-tabular text-[#22D3EE]">
                          {formatBangladeshTimeRange(r.startTime, r.endTime)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-300">{r.teacherName}</td>
                      <td className="py-3 px-4 text-xs whitespace-nowrap">
                        <span className={r.published ? 'text-[#10B981] font-medium' : 'text-amber-400'}>
                          {r.published ? 'Published' : 'Draft'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleTogglePublish(r)}
                            title={r.published ? 'Unpublish' : 'Publish'}
                            className="p-2 rounded-lg text-slate-300 hover:text-[#10B981] hover:bg-white/10"
                          >
                            <Globe className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(r)}
                            title="Edit Routine"
                            className="p-2 rounded-lg text-slate-300 hover:text-[#22D3EE] hover:bg-white/10"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingItem(r)}
                            title="Delete Routine"
                            className="p-2 rounded-lg text-slate-300 hover:text-rose-400 hover:bg-rose-500/10"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl border border-white/15 bg-[#0D1525] p-6">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-white">
                {editing ? 'Edit Class Routine' : 'Create Class Routine'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Select Batch</label>
                  <select
                    value={batchId}
                    onChange={(e) => setBatchId(e.target.value as BatchId)}
                    className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-sm text-white"
                  >
                    {PREDEFINED_BATCHES.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Subject</label>
                  <select
                    value={subject}
                    onChange={(e) => setSubject(e.target.value as SubjectName)}
                    className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-sm text-white"
                  >
                    {SUBJECT_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">Class Day (বার)</label>
                <select
                  required
                  value={classDay}
                  onChange={(e) => setClassDay(e.target.value as BangladeshWeekdayValue)}
                  className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-sm text-white"
                >
                  {BANGLADESH_WEEKDAYS.map((day) => (
                    <option key={day.value} value={day.value}>
                      {day.labelBn} ({day.labelEn})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <BangladeshTimeSelect
                  label="Start Time (বাংলাদেশ সময়)"
                  value24={startTime}
                  onChange={setStartTime}
                />
                <BangladeshTimeSelect
                  label="End Time (বাংলাদেশ সময়)"
                  value24={endTime}
                  onChange={setEndTime}
                />
              </div>
              <p className="text-[11px] text-[#22D3EE] font-mono-tabular -mt-2">
                Selected Schedule: {formatRoutineDay(classDay)} ·{' '}
                {formatBangladeshTimeRange(startTime, endTime)}
              </p>

              <div>
                <label className="block text-xs text-slate-300 mb-1">Teacher Name</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={teacherName}
                  onChange={(e) => setTeacherName(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3.5 py-2 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Additional Instructions
                </label>
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="Topic chapters, lab notes, or preparation guidelines"
                  className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3.5 py-2 text-sm text-white"
                />
              </div>

              <label className="flex items-center gap-2.5 text-sm text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={published}
                  onChange={(e) => setPublished(e.target.checked)}
                  className="h-4 w-4 rounded border-white/20"
                />
                <span>Publish immediately to student batch dashboard</span>
              </label>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-white/15 text-sm text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-[#0B3D91] text-sm font-semibold text-white disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editing ? 'Update Routine' : 'Save Routine'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deletingItem)}
        title="Delete Class Routine"
        description={`Delete the ${deletingItem?.subject} routine scheduled on ${formatRoutineDay(deletingItem?.classDate ?? '')}?`}
        confirmLabel="Delete"
        destructive
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingItem(null)}
      />
    </div>
  );
}
