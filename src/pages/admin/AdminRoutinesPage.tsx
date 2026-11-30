import React, { useEffect, useState } from 'react';
import { Globe, Pencil, Plus, Trash2, X } from 'lucide-react';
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

export function AdminRoutinesPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [routines, setRoutines] = useState<RoutineRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [batchFilter, setBatchFilter] = useState<'ALL' | BatchId>('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RoutineRecord | null>(null);
  const [batchId, setBatchId] = useState<BatchId>('SSC_2028');
  const [subject, setSubject] = useState<SubjectName>('Physics');
  const [classDate, setClassDate] = useState('');
  const [startTime, setStartTime] = useState('16:00');
  const [endTime, setEndTime] = useState('17:30');
  const [teacherName, setTeacherName] = useState('Sir Robin');
  const [instructions, setInstructions] = useState('');
  const [published, setPublished] = useState(true);
  const [saving, setSaving] = useState(false);

  const [deletingItem, setDeletingItem] = useState<RoutineRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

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
    setClassDate(new Date().toISOString().slice(0, 10));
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
    setClassDate(r.classDate);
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
    setSaving(true);
    try {
      if (editing) {
        await updateRoutine(editing.id, {
          batchId,
          subject,
          classDate,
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
          classDate,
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
        classDate: r.classDate,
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
          <p className="text-xs text-[#22D3EE]">Schedule Controller</p>
          <h1 className="mt-1 font-display text-2xl font-bold text-white">
            Class Routine Management
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            Create, edit, publish, and manage batch-specific class schedules.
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

      <div className="max-w-xs">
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
                  <th className="py-3.5 px-4 font-medium">Date & Time</th>
                  <th className="py-3.5 px-4 font-medium">Teacher</th>
                  <th className="py-3.5 px-4 font-medium">Status</th>
                  <th className="py-3.5 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-white/[0.03]">
                    <td className="py-3 px-4 font-medium text-white whitespace-nowrap">
                      {getBatchLabel(r.batchId)}
                    </td>
                    <td className="py-3 px-4 text-[#22D3EE] whitespace-nowrap">{r.subject}</td>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-slate-300 whitespace-nowrap">
                      {r.classDate} · {r.startTime}–{r.endTime}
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
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#0D1525] p-6">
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

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Class Date</label>
                  <input
                    type="date"
                    required
                    value={classDate}
                    onChange={(e) => setClassDate(e.target.value)}
                    className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Start Time</label>
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">End Time</label>
                  <input
                    type="time"
                    required
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>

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
        description={`Delete the ${deletingItem?.subject} routine scheduled on ${deletingItem?.classDate}?`}
        confirmLabel="Delete"
        destructive
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingItem(null)}
      />
    </div>
  );
}
