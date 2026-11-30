import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Copy,
  Eye,
  EyeOff,
  Hash,
  Lock,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useToast } from '../../context/ToastContext';
import {
  createStudentManually,
  deleteStudentByAdmin,
  deleteStudentInviteByAdmin,
  subscribeAllStudents,
  subscribeStudentInvites,
  updateStudentProfileByAdmin,
} from '../../services/firestoreService';
import type { BatchId, StudentInviteRecord, StudentProfile } from '../../types';
import {
  formatReadableError,
  generateStudentId,
  generateStudentPassword,
  getBatchLabel,
  normalizeCustomStudentId,
  PREDEFINED_BATCHES,
} from '../../utils/batches';

export function AdminStudentsPage() {
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [invites, setInvites] = useState<StudentInviteRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [batchFilter, setBatchFilter] = useState<'ALL' | BatchId>('ALL');
  const [programFilter, setProgramFilter] = useState<'ALL' | 'SSC' | 'HSC'>('ALL');

  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [newBatchId, setNewBatchId] = useState<BatchId>('SSC_2028');
  const [newCustomId, setNewCustomId] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(true);
  const [addError, setAddError] = useState<string | null>(null);
  const [savingAdd, setSavingAdd] = useState(false);

  const openAddModal = useCallback(() => {
    setAddError(null);
    setNewCustomId(generateStudentId(newBatchId));
    setNewPassword(generateStudentPassword());
    setShowNewPassword(true);
    setAddOpen(true);
  }, [newBatchId]);

  const [issuedBanner, setIssuedBanner] = useState<{
    name: string;
    studentId: string;
    password: string;
    label: string;
  } | null>(null);

  const [editingStudent, setEditingStudent] = useState<StudentProfile | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editBatchId, setEditBatchId] = useState<BatchId>('SSC_2028');
  const [editStatus, setEditStatus] = useState<'active' | 'inactive'>('active');
  const [editNewPassword, setEditNewPassword] = useState('');
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  const [viewingStudent, setViewingStudent] = useState<StudentProfile | null>(null);
  const [deletingStudent, setDeletingStudent] = useState<StudentProfile | null>(null);
  const [deletingInvite, setDeletingInvite] = useState<StudentInviteRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setLoading(true);
    const u1 = subscribeAllStudents(
      (list) => {
        setStudents(list);
        setLoading(false);
      },
      (err) => {
        showToast('error', 'Failed to Load Students', err.message);
        setLoading(false);
      }
    );
    const u2 = subscribeStudentInvites(
      (list) => setInvites(list),
      () => {}
    );
    return () => {
      u1();
      u2();
    };
  }, [showToast]);

  useEffect(() => {
    const programParam = searchParams.get('program');
    if (programParam === 'SSC' || programParam === 'HSC') {
      setProgramFilter(programParam);
    }
    if (searchParams.get('add') === '1') {
      openAddModal();
      const next = new URLSearchParams(searchParams);
      next.delete('add');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams, openAddModal]);

  const pendingInvites = invites.filter((inv) => inv.status === 'pending');

  const filteredStudents = students.filter((s) => {
    if (programFilter !== 'ALL' && s.program !== programFilter) return false;
    if (batchFilter !== 'ALL' && s.batchId !== batchFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      s.name.toLowerCase().includes(q) ||
      s.studentId.toLowerCase().includes(q) ||
      s.phone.toLowerCase().includes(q) ||
      s.address.toLowerCase().includes(q)
    );
  });

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddError(null);
    setSavingAdd(true);
    try {
      const res = await createStudentManually({
        name: newName,
        phone: newPhone,
        address: newAddress,
        batchId: newBatchId,
        password: newPassword,
        customStudentId: newCustomId.trim() || undefined,
      });
      setIssuedBanner({
        name: newName.trim(),
        studentId: res.studentId,
        password: res.password,
        label: 'Student Credentials Issued',
      });
      setNewName('');
      setNewPhone('');
      setNewAddress('');
      setNewCustomId('');
      setNewPassword('');
      setAddOpen(false);
      showToast('success', 'Student Added', `Student ID: ${res.studentId}`);
    } catch (error) {
      const msg = formatReadableError(error, 'Unable to add student.');
      setAddError(msg);
      showToast('error', 'Add Student Failed', msg);
    } finally {
      setSavingAdd(false);
    }
  };

  const copyCredentials = async (studentId: string, password: string) => {
    const text = `Student ID: ${studentId}\nPassword: ${password}`;
    try {
      await navigator.clipboard.writeText(text);
      showToast('success', 'Copied', 'Student ID and password copied.');
    } catch {
      showToast('info', 'Copy Manual', text);
    }
  };

  const openEditModal = (s: StudentProfile) => {
    setEditingStudent(s);
    setEditName(s.name);
    setEditPhone(s.phone);
    setEditAddress(s.address);
    setEditBatchId(s.batchId);
    setEditStatus(s.status);
    setEditNewPassword('');
    setShowEditPassword(false);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudent) return;
    setSavingEdit(true);
    try {
      const res = await updateStudentProfileByAdmin(editingStudent.uid, {
        name: editName,
        phone: editPhone,
        address: editAddress,
        batchId: editBatchId,
        status: editStatus,
        newPassword: editNewPassword || undefined,
      });
      if (res.resetPassword) {
        setIssuedBanner({
          name: editName.trim(),
          studentId: editingStudent.studentId,
          password: res.resetPassword,
          label: 'Updated Portal Password',
        });
      }
      setEditingStudent(null);
      showToast('success', 'Student Updated', 'Profile and batch assignment saved.');
    } catch (error) {
      const msg = formatReadableError(error, 'Update failed.');
      showToast('error', 'Update Failed', msg);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDeleteStudent = async () => {
    if (!deletingStudent) return;
    setDeleting(true);
    try {
      await deleteStudentByAdmin(deletingStudent.uid);
      setDeletingStudent(null);
      showToast('success', 'Student Removed', 'Student profile removed from database.');
    } catch (error) {
      const msg = formatReadableError(error, 'Delete failed.');
      showToast('error', 'Delete Failed', msg);
    } finally {
      setDeleting(false);
    }
  };

  const handleConfirmDeleteInvite = async () => {
    if (!deletingInvite) return;
    setDeleting(true);
    try {
      await deleteStudentInviteByAdmin(deletingInvite.inviteId);
      setDeletingInvite(null);
      showToast('success', 'Legacy Invite Removed');
    } catch (error) {
      const msg = formatReadableError(error, 'Delete failed.');
      showToast('error', 'Delete Failed', msg);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-[#22D3EE]">Direct Enrollment · No Application Needed</p>
          <h1 className="mt-1 font-display text-2xl font-bold text-white">Student Management</h1>
          <p className="mt-1 text-sm text-slate-300">
            Create students directly with custom or auto-generated Student IDs and passwords—no
            online admission form required.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-2 rounded-lg bg-[#0B3D91] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#134db3] transition-colors self-start whitespace-nowrap shadow-lg"
        >
          <UserPlus className="h-4 w-4" />
          <span>Add Student Directly</span>
        </button>
      </div>

      {issuedBanner && (
        <div className="rounded-xl border border-[#10B981]/40 bg-[#10B981]/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs sm:text-sm text-emerald-100 space-y-1">
            <p className="font-semibold">
              {issuedBanner.label} for {issuedBanner.name}:
            </p>
            <p className="font-mono-tabular">
              Student ID: <strong>{issuedBanner.studentId}</strong> · Password:{' '}
              <strong>{issuedBanner.password}</strong>
            </p>
            <p className="text-xs text-emerald-200">
              The student can sign in immediately on the Student Portal using this Student ID &amp;
              Password.
            </p>
          </div>
          <div className="flex items-center gap-3 self-start sm:self-center">
            <button
              type="button"
              onClick={() => void copyCredentials(issuedBanner.studentId, issuedBanner.password)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#10B981]/40 bg-[#070B14]/60 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:text-white"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>Copy</span>
            </button>
            <button
              type="button"
              onClick={() => setIssuedBanner(null)}
              className="text-xs text-slate-300 hover:text-white underline"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Search & Filters */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-6 relative">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, Student ID, phone, or address..."
            className="w-full rounded-lg border border-white/15 bg-[#0D1525] pl-10 pr-4 py-2 text-sm text-white placeholder:text-slate-500 focus:border-[#22D3EE] focus:outline-none"
          />
        </div>
        <div className="md:col-span-3">
          <select
            value={programFilter}
            onChange={(e) => setProgramFilter(e.target.value as 'ALL' | 'SSC' | 'HSC')}
            aria-label="Filter by program"
            className="w-full rounded-lg border border-white/15 bg-[#0D1525] px-3 py-2 text-sm text-white focus:border-[#22D3EE] focus:outline-none"
          >
            <option value="ALL">All Programs (SSC &amp; HSC)</option>
            <option value="SSC">SSC Only</option>
            <option value="HSC">HSC Only</option>
          </select>
        </div>
        <div className="md:col-span-3">
          <select
            value={batchFilter}
            onChange={(e) => setBatchFilter(e.target.value as 'ALL' | BatchId)}
            aria-label="Filter by batch"
            className="w-full rounded-lg border border-white/15 bg-[#0D1525] px-3 py-2 text-sm text-white focus:border-[#22D3EE] focus:outline-none"
          >
            <option value="ALL">All 16 Batches</option>
            {PREDEFINED_BATCHES.map((b) => (
              <option key={b.id} value={b.id}>
                {b.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Enrolled Students Table */}
      <div className="rounded-2xl border border-white/10 bg-[#0D1525] overflow-hidden">
        <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold text-white">
            Enrolled Students ({filteredStudents.length})
          </h2>
        </div>
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-400">Loading students...</div>
        ) : filteredStudents.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            No students match the current filter criteria.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-white/10 text-xs text-slate-400">
                  <th className="py-3.5 px-4 font-medium">Student ID</th>
                  <th className="py-3.5 px-4 font-medium">Name</th>
                  <th className="py-3.5 px-4 font-medium">Batch</th>
                  <th className="py-3.5 px-4 font-medium">Phone</th>
                  <th className="py-3.5 px-4 font-medium">Status</th>
                  <th className="py-3.5 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {filteredStudents.map((s) => (
                  <tr key={s.uid} className="hover:bg-white/[0.03] transition-colors">
                    <td className="py-3 px-4 font-mono-tabular text-xs text-[#22D3EE] whitespace-nowrap">
                      {s.studentId}
                    </td>
                    <td className="py-3 px-4 font-medium text-white">{s.name}</td>
                    <td className="py-3 px-4 text-slate-300 whitespace-nowrap">
                      {getBatchLabel(s.batchId)}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-slate-300 whitespace-nowrap">
                      {s.phone}
                    </td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      <span
                        className={
                          s.status === 'active' ? 'text-[#10B981] font-medium' : 'text-rose-400'
                        }
                      >
                        {s.status === 'active' ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setViewingStudent(s)}
                          title="View Profile"
                          className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(s)}
                          title="Edit Student & Password"
                          className="p-2 rounded-lg text-slate-300 hover:text-[#22D3EE] hover:bg-white/10"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingStudent(s)}
                          title="Delete Student"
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

      {/* Legacy Pending Invites (only displayed if older invites remain in DB) */}
      {pendingInvites.length > 0 && (
        <div className="rounded-2xl border border-white/10 bg-[#0D1525] overflow-hidden">
          <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-slate-300">
              Legacy Unclaimed Invites ({pendingInvites.length})
            </h2>
          </div>
          <div className="divide-y divide-white/10">
            {pendingInvites.map((inv) => (
              <div
                key={inv.inviteId}
                className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
              >
                <div>
                  <span className="font-mono-tabular text-[#22D3EE] mr-2">{inv.studentId}</span>
                  <span className="text-white font-medium">{inv.name}</span>
                  <span className="text-slate-400 ml-2">({getBatchLabel(inv.batchId)})</span>
                </div>
                <button
                  type="button"
                  onClick={() => setDeletingInvite(inv)}
                  className="text-rose-400 hover:underline"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add Student Modal */}
      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl border border-white/15 bg-[#0D1525] p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">
                  Add Student Directly
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  No admission application required. Customize ID, batch &amp; portal password.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAddStudent} className="mt-4 space-y-4">
              {addError && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200 leading-relaxed"
                >
                  {addError}
                </div>
              )}
              <div>
                <label className="block text-xs text-slate-300 mb-1">Student Name</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Rahim Uddin"
                  className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3.5 py-2 text-sm text-white placeholder:text-slate-500"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Phone Number</label>
                  <input
                    type="tel"
                    required
                    minLength={6}
                    maxLength={24}
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder="e.g. 017XXXXXXXX"
                    className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3.5 py-2 text-sm text-white placeholder:text-slate-500"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Assign Batch</label>
                  <select
                    value={newBatchId}
                    onChange={(e) => setNewBatchId(e.target.value as BatchId)}
                    className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3.5 py-2 text-sm text-white"
                  >
                    {PREDEFINED_BATCHES.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Address</label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={300}
                  value={newAddress}
                  onChange={(e) => setNewAddress(e.target.value)}
                  placeholder="Student full address"
                  className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3.5 py-2 text-sm text-white placeholder:text-slate-500"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs text-slate-300">
                    Student ID (Auto or Custom, e.g. MDA-101)
                  </label>
                  <button
                    type="button"
                    onClick={() => setNewCustomId(generateStudentId(newBatchId))}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#22D3EE] hover:underline"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>Auto-Generate ID</span>
                  </button>
                </div>
                <div className="relative">
                  <Hash className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    maxLength={32}
                    value={newCustomId}
                    onChange={(e) => setNewCustomId(e.target.value)}
                    placeholder="Leave blank to auto-generate or enter custom ID"
                    className="w-full rounded-lg border border-white/15 bg-[#070B14] pl-9 pr-3.5 py-2 text-sm font-mono-tabular uppercase text-white placeholder:text-slate-500 placeholder:normal-case placeholder:font-sans"
                  />
                </div>
                {newCustomId.trim() && (() => {
                  try {
                    const preview = normalizeCustomStudentId(newCustomId);
                    return preview !== newCustomId.trim().toUpperCase() ? (
                      <p className="mt-1 text-[11px] text-[#22D3EE] font-mono-tabular">
                        Will save as: {preview}
                      </p>
                    ) : null;
                  } catch (err) {
                    return (
                      <p className="mt-1 text-[11px] text-amber-400">
                        {err instanceof Error ? err.message : 'Invalid Student ID format.'}
                      </p>
                    );
                  }
                })()}
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs text-slate-300">
                    Set Portal Password (min 6 chars)
                  </label>
                  <button
                    type="button"
                    onClick={() => setNewPassword(generateStudentPassword())}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#22D3EE] hover:underline"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>Auto-Generate</span>
                  </button>
                </div>
                <div className="relative">
                  <Lock className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    maxLength={128}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter student password"
                    className="w-full rounded-lg border border-white/15 bg-[#070B14] pl-9 pr-10 py-2 text-sm font-mono-tabular text-white placeholder:text-slate-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((p) => !p)}
                    aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-1"
                  >
                    {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="px-4 py-2 rounded-lg border border-white/15 text-sm text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingAdd}
                  className="px-4 py-2 rounded-lg bg-[#0B3D91] text-sm font-semibold text-white disabled:opacity-60"
                >
                  {savingAdd ? 'Creating...' : 'Create Student'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Student Modal */}
      {editingStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#0D1525] p-6">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-white">
                Edit Student ({editingStudent.studentId})
              </h2>
              <button
                type="button"
                onClick={() => setEditingStudent(null)}
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Student Name</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3.5 py-2 text-sm text-white"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Phone Number</label>
                  <input
                    type="tel"
                    required
                    minLength={6}
                    maxLength={24}
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3.5 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Batch</label>
                  <select
                    value={editBatchId}
                    onChange={(e) => setEditBatchId(e.target.value as BatchId)}
                    className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3.5 py-2 text-sm text-white"
                  >
                    {PREDEFINED_BATCHES.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Address</label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={300}
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3.5 py-2 text-sm text-white"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Status</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as 'active' | 'inactive')}
                    className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3.5 py-2 text-sm text-white"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs text-slate-300">Reset Password (Optional)</label>
                    <button
                      type="button"
                      onClick={() => {
                        setEditNewPassword(generateStudentPassword());
                        setShowEditPassword(true);
                      }}
                      className="text-[11px] font-medium text-[#22D3EE] hover:underline"
                    >
                      Generate
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showEditPassword ? 'text' : 'password'}
                      minLength={6}
                      maxLength={128}
                      value={editNewPassword}
                      onChange={(e) => setEditNewPassword(e.target.value)}
                      placeholder="Leave blank to keep"
                      className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3 pr-9 py-2 text-sm font-mono-tabular text-white placeholder:text-slate-500 placeholder:font-sans"
                    />
                    <button
                      type="button"
                      onClick={() => setShowEditPassword((p) => !p)}
                      aria-label={showEditPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-1"
                    >
                      {showEditPassword ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingStudent(null)}
                  className="px-4 py-2 rounded-lg border border-white/15 text-sm text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-4 py-2 rounded-lg bg-[#0B3D91] text-sm font-semibold text-white disabled:opacity-60"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Student Profile Modal */}
      {viewingStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#0D1525] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-white">Student Profile</h2>
              <button
                type="button"
                onClick={() => setViewingStudent(null)}
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 text-sm">
              <div>
                <p className="text-xs text-slate-400">Name</p>
                <p className="text-white font-medium">{viewingStudent.name}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Student ID</p>
                <p className="font-mono-tabular text-[#22D3EE]">{viewingStudent.studentId}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Enrolled Batch</p>
                <p className="text-white">{getBatchLabel(viewingStudent.batchId)}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Phone</p>
                <p className="font-mono-tabular text-white">{viewingStudent.phone}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Address</p>
                <p className="text-slate-200">{viewingStudent.address}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deletingStudent)}
        title="Delete Student Profile"
        description={`Remove ${deletingStudent?.name} (${deletingStudent?.studentId}) from active academy student records?`}
        confirmLabel="Delete Student"
        destructive
        loading={deleting}
        onConfirm={handleConfirmDeleteStudent}
        onCancel={() => setDeletingStudent(null)}
      />

      <ConfirmDialog
        open={Boolean(deletingInvite)}
        title="Remove Legacy Invite"
        description={`Remove unclaimed invite for ${deletingInvite?.name} (${deletingInvite?.studentId})?`}
        confirmLabel="Remove"
        destructive
        loading={deleting}
        onConfirm={handleConfirmDeleteInvite}
        onCancel={() => setDeletingInvite(null)}
      />
    </div>
  );
}
