import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Lock,
  RefreshCw,
  Search,
  Trash2,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  approveAdmissionAndCreateStudent,
  deleteAdmission,
  rejectAdmission,
  subscribeAdmissions,
} from '../../services/firestoreService';
import type { AdmissionRecord, AdmissionStatus, BatchId } from '../../types';
import {
  formatReadableError,
  generateStudentPassword,
  getBatchLabel,
  PREDEFINED_BATCHES,
} from '../../utils/batches';

export function AdminAdmissionsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();

  const [admissions, setAdmissions] = useState<AdmissionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | AdmissionStatus>('ALL');

  useEffect(() => {
    const statusParam = searchParams.get('status');
    if (statusParam === 'pending' || statusParam === 'approved' || statusParam === 'rejected') {
      setStatusFilter(statusParam);
    }
  }, [searchParams]);

  const [approvingItem, setApprovingItem] = useState<AdmissionRecord | null>(null);
  const [assignBatchId, setAssignBatchId] = useState<BatchId>('SSC_2028');
  const [portalPassword, setPortalPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [approveError, setApproveError] = useState<string | null>(null);
  const [approving, setApproving] = useState(false);

  const [issuedAccount, setIssuedAccount] = useState<{
    name: string;
    studentId: string;
    batchLabel: string;
    password: string;
  } | null>(null);

  const [rejectingItem, setRejectingItem] = useState<AdmissionRecord | null>(null);
  const [deletingItem, setDeletingItem] = useState<AdmissionRecord | null>(null);
  const [processingAction, setProcessingAction] = useState(false);

  useEffect(() => {
    setLoading(true);
    const unsub = subscribeAdmissions(
      (list) => {
        setAdmissions(list);
        setLoading(false);
      },
      (err) => {
        showToast('error', 'Failed to Load Admissions', err.message);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [showToast]);

  const filtered = admissions.filter((a) => {
    if (statusFilter !== 'ALL' && a.status !== statusFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      a.studentName.toLowerCase().includes(q) ||
      a.phone.toLowerCase().includes(q) ||
      a.applicationId.toLowerCase().includes(q) ||
      a.address.toLowerCase().includes(q)
    );
  });

  const handleApproveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approvingItem || !user) return;
    setApproveError(null);
    setApproving(true);
    try {
      const res = await approveAdmissionAndCreateStudent({
        admission: approvingItem,
        batchId: assignBatchId,
        password: portalPassword,
        adminUid: user.uid,
      });
      setIssuedAccount({
        name: approvingItem.studentName,
        studentId: res.studentId,
        batchLabel: getBatchLabel(assignBatchId),
        password: res.password,
      });
      setApprovingItem(null);
      setPortalPassword('');
      showToast('success', 'Admission Approved', `Student ID ${res.studentId} created.`);
    } catch (error) {
      const msg = formatReadableError(error, 'Unable to approve admission.');
      setApproveError(msg);
      showToast('error', 'Approval Failed', msg);
    } finally {
      setApproving(false);
    }
  };

  const handleCopyIssued = async () => {
    if (!issuedAccount) return;
    const text = `Student ID: ${issuedAccount.studentId}\nPassword: ${issuedAccount.password}`;
    try {
      await navigator.clipboard.writeText(text);
      showToast('success', 'Copied', 'Student ID and password copied to clipboard.');
    } catch {
      showToast('info', 'Copy Manual', text);
    }
  };

  const handleConfirmReject = async () => {
    if (!rejectingItem || !user) return;
    setProcessingAction(true);
    try {
      await rejectAdmission(rejectingItem.id, user.uid);
      setRejectingItem(null);
      showToast('info', 'Application Rejected');
    } catch (error) {
      const msg = formatReadableError(error, 'Rejection failed.');
      showToast('error', 'Action Failed', msg);
    } finally {
      setProcessingAction(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingItem) return;
    setProcessingAction(true);
    try {
      await deleteAdmission(deletingItem.id);
      setDeletingItem(null);
      showToast('success', 'Admission Record Deleted');
    } catch (error) {
      const msg = formatReadableError(error, 'Delete failed.');
      showToast('error', 'Delete Failed', msg);
    } finally {
      setProcessingAction(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-[#22D3EE]">Applicant Queue</p>
          <h1 className="mt-1 font-display text-2xl font-bold text-white">Admission Management</h1>
          <p className="mt-1 text-sm text-slate-300">
            Review public online applications, assign SSC or HSC batches, or add a student directly
            without an application.
          </p>
        </div>
        <Link
          to="/admin/students?add=1"
          className="inline-flex items-center gap-2 rounded-lg bg-[#0B3D91] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#134db3] transition-colors self-start whitespace-nowrap shadow-md"
        >
          <UserPlus className="h-4 w-4" />
          <span>Add Student Directly</span>
        </Link>
      </div>

      {issuedAccount && (
        <div className="rounded-xl border border-[#10B981]/40 bg-[#10B981]/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs sm:text-sm text-emerald-100 space-y-1">
            <p className="font-semibold">
              Student Approved: {issuedAccount.name} ({issuedAccount.batchLabel})
            </p>
            <p className="font-mono-tabular">
              Student ID: <strong>{issuedAccount.studentId}</strong> · Password:{' '}
              <strong>{issuedAccount.password}</strong>
            </p>
            <p className="text-xs text-emerald-200">
              Share this Student ID &amp; Password with the student for direct portal login.
            </p>
          </div>
          <div className="flex items-center gap-3 self-start sm:self-center">
            <button
              type="button"
              onClick={handleCopyIssued}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#10B981]/40 bg-[#070B14]/60 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:text-white"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>Copy</span>
            </button>
            <button
              type="button"
              onClick={() => setIssuedAccount(null)}
              className="text-xs text-slate-300 hover:text-white underline"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Search & Status Filter */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by student name, phone number, or Application ID..."
            className="w-full rounded-lg border border-white/15 bg-[#0D1525] pl-10 pr-4 py-2 text-sm text-white placeholder:text-slate-500 focus:border-[#22D3EE] focus:outline-none"
          />
        </div>
        <div className="inline-flex items-center gap-1 p-1 rounded-xl border border-white/10 bg-[#0D1525] self-start">
          {(['ALL', 'pending', 'approved', 'rejected'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors ${
                statusFilter === status
                  ? 'bg-[#0B3D91] text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {status === 'ALL' ? 'All' : status}
            </button>
          ))}
        </div>
      </div>

      {/* Applications Table */}
      <div className="rounded-2xl border border-white/10 bg-[#0D1525] overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-400">Loading applications...</div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            No admission applications match your filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-white/10 text-xs text-slate-400">
                  <th className="py-3.5 px-4 font-medium">Application ID</th>
                  <th className="py-3.5 px-4 font-medium">Student Name</th>
                  <th className="py-3.5 px-4 font-medium">Phone</th>
                  <th className="py-3.5 px-4 font-medium">Address</th>
                  <th className="py-3.5 px-4 font-medium">Status</th>
                  <th className="py-3.5 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {filtered.map((a) => (
                  <tr key={a.id} className="hover:bg-white/[0.03]">
                    <td className="py-3 px-4 font-mono-tabular text-xs text-[#22D3EE] whitespace-nowrap">
                      {a.applicationId}
                    </td>
                    <td className="py-3 px-4 font-medium text-white">{a.studentName}</td>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-slate-300 whitespace-nowrap">
                      {a.phone}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-300 max-w-xs">{a.address}</td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      {a.status === 'pending' && (
                        <span className="text-amber-400 font-medium">Pending</span>
                      )}
                      {a.status === 'approved' && (
                        <span className="text-[#10B981] font-medium font-mono-tabular">
                          Approved ({a.assignedStudentId})
                        </span>
                      )}
                      {a.status === 'rejected' && (
                        <span className="text-rose-400 font-medium">Rejected</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {a.status === 'pending' && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setApprovingItem(a);
                                setAssignBatchId('SSC_2028');
                                setPortalPassword(generateStudentPassword());
                                setShowPassword(true);
                                setApproveError(null);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#10B981]/20 px-2.5 py-1.5 text-xs font-semibold text-[#10B981] hover:bg-[#10B981]/30"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setRejectingItem(a)}
                              className="inline-flex items-center gap-1 rounded-lg bg-rose-500/15 px-2.5 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/25"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              <span>Reject</span>
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => setDeletingItem(a)}
                          title="Delete Application"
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

      {/* Approve Admission Modal */}
      {approvingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#0D1525] p-6">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-white">
                Approve &amp; Assign Batch
              </h2>
              <button
                type="button"
                onClick={() => setApprovingItem(null)}
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-xs text-slate-300">
              Applicant: <strong className="text-white">{approvingItem.studentName}</strong> (
              {approvingItem.applicationId})
            </p>
            <form onSubmit={handleApproveSubmit} className="mt-4 space-y-4">
              {approveError && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200 leading-relaxed"
                >
                  {approveError}
                </div>
              )}
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Assign Predefined SSC / HSC Batch
                </label>
                <select
                  value={assignBatchId}
                  onChange={(e) => setAssignBatchId(e.target.value as BatchId)}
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
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs text-slate-300">
                    Set Initial Student Portal Password (min 6 chars)
                  </label>
                  <button
                    type="button"
                    onClick={() => setPortalPassword(generateStudentPassword())}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#22D3EE] hover:underline"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>Auto-Generate</span>
                  </button>
                </div>
                <div className="relative">
                  <Lock className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    maxLength={128}
                    value={portalPassword}
                    onChange={(e) => setPortalPassword(e.target.value)}
                    placeholder="Enter portal password"
                    className="w-full rounded-lg border border-white/15 bg-[#070B14] pl-9 pr-10 py-2 text-sm font-mono-tabular text-white placeholder:text-slate-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((p) => !p)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-1"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setApprovingItem(null)}
                  className="px-4 py-2 rounded-lg border border-white/15 text-sm text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={approving}
                  className="px-4 py-2 rounded-lg bg-[#10B981] text-sm font-semibold text-[#070B14] disabled:opacity-60"
                >
                  {approving ? 'Creating...' : 'Approve & Create Student'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(rejectingItem)}
        title="Reject Admission Application"
        description={`Mark application ${rejectingItem?.applicationId} (${rejectingItem?.studentName}) as Rejected?`}
        confirmLabel="Reject Application"
        destructive
        loading={processingAction}
        onConfirm={handleConfirmReject}
        onCancel={() => setRejectingItem(null)}
      />

      <ConfirmDialog
        open={Boolean(deletingItem)}
        title="Delete Application Record"
        description={`Permanently delete admission application ${deletingItem?.applicationId}?`}
        confirmLabel="Delete"
        destructive
        loading={processingAction}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingItem(null)}
      />
    </div>
  );
}
