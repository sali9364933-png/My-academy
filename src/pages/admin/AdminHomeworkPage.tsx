import React, { useEffect, useState } from 'react';
import { Download, ExternalLink, Eye, FileText, Globe, Pencil, Plus, Trash2, Upload, X } from 'lucide-react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  createHomework,
  deleteHomework,
  extractFirestorePdfFileId,
  getFirestoreHomeworkPdfBlobUrl,
  subscribeAdminHomework,
  updateHomework,
  validatePdfFileAsync,
} from '../../services/firestoreService';
import type { BatchId, HomeworkRecord, SubjectName } from '../../types';
import {
  formatFileSize,
  formatReadableError,
  getBatchLabel,
  PREDEFINED_BATCHES,
  SUBJECT_OPTIONS,
} from '../../utils/batches';

export function AdminHomeworkPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [homework, setHomework] = useState<HomeworkRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [batchFilter, setBatchFilter] = useState<'ALL' | BatchId>('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<HomeworkRecord | null>(null);
  const [title, setTitle] = useState('');
  const [batchId, setBatchId] = useState<BatchId>('SSC_2028');
  const [subject, setSubject] = useState<SubjectName>('Physics');
  const [instructions, setInstructions] = useState('');
  const [publishDate, setPublishDate] = useState('');
  const [deadline, setDeadline] = useState('');
  const [published, setPublished] = useState(true);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [saving, setSaving] = useState(false);

  const [previewDoc, setPreviewDoc] = useState<{ hw: HomeworkRecord; url: string; isBlob: boolean } | null>(null);
  const [loadingPreviewId, setLoadingPreviewId] = useState<string | null>(null);

  const [deletingItem, setDeletingItem] = useState<HomeworkRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setLoading(true);
    const unsub = subscribeAdminHomework(
      (list) => {
        setHomework(list);
        setLoading(false);
      },
      (err) => {
        showToast('error', 'Failed to Load Homework', formatReadableError(err, err.message));
        setLoading(false);
      }
    );
    return () => unsub();
  }, [showToast]);

  useEffect(() => {
    return () => {
      if (previewDoc?.isBlob) {
        URL.revokeObjectURL(previewDoc.url);
      }
    };
  }, [previewDoc]);

  const closePreview = () => {
    if (previewDoc?.isBlob) {
      URL.revokeObjectURL(previewDoc.url);
    }
    setPreviewDoc(null);
  };

  const handleOpenPreview = async (hw: HomeworkRecord) => {
    setLoadingPreviewId(hw.id);
    try {
      const firestoreFileId = extractFirestorePdfFileId(hw.pdfStoragePath);
      if (firestoreFileId && !hw.published) {
        const blobUrl = await getFirestoreHomeworkPdfBlobUrl(hw.pdfStoragePath);
        setPreviewDoc({ hw, url: blobUrl, isBlob: true });
      } else {
        setPreviewDoc({ hw, url: hw.pdfUrl, isBlob: false });
      }
    } catch (error) {
      showToast('error', 'Preview Failed', formatReadableError(error, 'Unable to load PDF preview.'));
    } finally {
      setLoadingPreviewId(null);
    }
  };

  const openCreateModal = () => {
    const today = new Date().toISOString().slice(0, 10);
    setEditing(null);
    setTitle('');
    setBatchId('SSC_2028');
    setSubject('Physics');
    setInstructions('');
    setPublishDate(today);
    setDeadline(today);
    setPublished(true);
    setSelectedFile(null);
    setUploadProgress(0);
    setModalOpen(true);
  };

  const openEditModal = (hw: HomeworkRecord) => {
    setEditing(hw);
    setTitle(hw.title);
    setBatchId(hw.batchId);
    setSubject(hw.subject);
    setInstructions(hw.instructions);
    setPublishDate(hw.publishDate);
    setDeadline(hw.deadline);
    setPublished(hw.published);
    setSelectedFile(null);
    setUploadProgress(0);
    setModalOpen(true);
  };

  const acceptCandidateFile = async (file: File | null, resetInput?: () => void) => {
    if (!file) {
      setSelectedFile(null);
      return;
    }
    try {
      await validatePdfFileAsync(file);
      setSelectedFile(file);
    } catch (error) {
      const msg = formatReadableError(error, 'Invalid PDF file.');
      showToast('error', 'Invalid File', msg);
      resetInput?.();
      setSelectedFile(null);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0] ?? null;
    void acceptCandidateFile(file, () => {
      input.value = '';
    });
  };

  const handleDropFile = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0] ?? null;
    void acceptCandidateFile(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!editing && !selectedFile) {
      showToast('error', 'PDF Required', 'Please select a PDF file to upload.');
      return;
    }

    setSaving(true);
    setUploadProgress(selectedFile ? 5 : 0);
    try {
      if (editing) {
        await updateHomework(editing.id, {
          title,
          batchId,
          subject,
          instructions,
          publishDate,
          deadline,
          published,
          createdBy: user.uid,
          existingPdf: {
            pdfUrl: editing.pdfUrl,
            pdfStoragePath: editing.pdfStoragePath,
            pdfFileName: editing.pdfFileName,
            pdfFileSize: editing.pdfFileSize,
          },
          newFile: selectedFile,
          onProgress: (pct) => setUploadProgress(pct),
        });
        showToast('success', 'Homework Updated', title);
      } else if (selectedFile) {
        await createHomework({
          title,
          batchId,
          subject,
          instructions,
          publishDate,
          deadline,
          file: selectedFile,
          published,
          createdBy: user.uid,
          onProgress: (pct) => setUploadProgress(pct),
        });
        showToast('success', 'PDF Homework Uploaded', title);
      }
      setModalOpen(false);
    } catch (error) {
      const msg = formatReadableError(error, 'Failed to upload homework PDF.');
      showToast('error', 'Save Failed', msg);
    } finally {
      setSaving(false);
      setUploadProgress(0);
    }
  };

  const handleTogglePublish = async (hw: HomeworkRecord) => {
    try {
      await updateHomework(hw.id, {
        title: hw.title,
        batchId: hw.batchId,
        subject: hw.subject,
        instructions: hw.instructions,
        publishDate: hw.publishDate,
        deadline: hw.deadline,
        published: !hw.published,
        existingPdf: {
          pdfUrl: hw.pdfUrl,
          pdfStoragePath: hw.pdfStoragePath,
          pdfFileName: hw.pdfFileName,
          pdfFileSize: hw.pdfFileSize,
        },
      });
      showToast('success', !hw.published ? 'Homework Published' : 'Homework Unpublished', hw.title);
    } catch (error) {
      const msg = formatReadableError(error, 'Unable to toggle publish status.');
      showToast('error', 'Update Failed', msg);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingItem) return;
    setDeleting(true);
    try {
      await deleteHomework(deletingItem);
      setDeletingItem(null);
      showToast('success', 'Homework Deleted');
    } catch (error) {
      const msg = formatReadableError(error, 'Delete failed.');
      showToast('error', 'Delete Failed', msg);
    } finally {
      setDeleting(false);
    }
  };

  const filtered = homework.filter((h) => (batchFilter === 'ALL' ? true : h.batchId === batchFilter));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-[#A855F7]">Cloud Database PDF Assignments</p>
          <h1 className="mt-1 font-display text-2xl font-bold text-white">
            PDF Homework Management
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            Upload PDF assignments (max 10 MB), set deadlines, and publish directly to target batches.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-lg bg-[#0B3D91] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#134db3] self-start whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          <span>Upload PDF Homework</span>
        </button>
      </div>

      <div className="max-w-xs">
        <select
          value={batchFilter}
          onChange={(e) => setBatchFilter(e.target.value as 'ALL' | BatchId)}
          aria-label="Filter homework by batch"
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
          <div className="p-8 text-center text-sm text-slate-400">Loading assignments...</div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            No homework PDFs uploaded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-white/10 text-xs text-slate-400">
                  <th className="py-3.5 px-4 font-medium">Title</th>
                  <th className="py-3.5 px-4 font-medium">Batch</th>
                  <th className="py-3.5 px-4 font-medium">Subject</th>
                  <th className="py-3.5 px-4 font-medium">Deadline</th>
                  <th className="py-3.5 px-4 font-medium">File</th>
                  <th className="py-3.5 px-4 font-medium">Status</th>
                  <th className="py-3.5 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {filtered.map((hw) => (
                  <tr key={hw.id} className="hover:bg-white/[0.03]">
                    <td className="py-3 px-4 font-medium text-white">{hw.title}</td>
                    <td className="py-3 px-4 text-slate-300 whitespace-nowrap">
                      {getBatchLabel(hw.batchId)}
                    </td>
                    <td className="py-3 px-4 text-[#22D3EE] whitespace-nowrap">{hw.subject}</td>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-amber-300 whitespace-nowrap">
                      {hw.deadline}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-300 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => void handleOpenPreview(hw)}
                        disabled={loadingPreviewId === hw.id}
                        className="inline-flex items-center gap-1.5 text-[#22D3EE] hover:underline disabled:opacity-60"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>
                          {loadingPreviewId === hw.id
                            ? 'Loading...'
                            : formatFileSize(hw.pdfFileSize)}
                        </span>
                      </button>
                    </td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      <span className={hw.published ? 'text-[#10B981] font-medium' : 'text-amber-400'}>
                        {hw.published ? 'Published' : 'Draft'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleTogglePublish(hw)}
                          title={hw.published ? 'Unpublish' : 'Publish'}
                          className="p-2 rounded-lg text-slate-300 hover:text-[#10B981] hover:bg-white/10"
                        >
                          <Globe className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(hw)}
                          title="Edit Homework"
                          className="p-2 rounded-lg text-slate-300 hover:text-[#22D3EE] hover:bg-white/10"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingItem(hw)}
                          title="Delete Homework"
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
          <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#0D1525] p-6 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-white">
                {editing ? 'Edit PDF Homework' : 'Upload PDF Homework'}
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
              <div>
                <label className="block text-xs text-slate-300 mb-1">Assignment Title</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={160}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Vector Calculus & Motion Worksheet 03"
                  className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3.5 py-2 text-sm text-white"
                />
              </div>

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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Publication Date</label>
                  <input
                    type="date"
                    required
                    value={publishDate}
                    onChange={(e) => setPublishDate(e.target.value)}
                    className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Submission Deadline</label>
                  <input
                    type="date"
                    required
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">Instructions</label>
                <textarea
                  rows={3}
                  maxLength={2000}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="Write assignment solving instructions for students..."
                  className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3.5 py-2 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  PDF Document {editing ? '(optional replacement, max 10 MB)' : '(required, max 10 MB)'}
                </label>
                <label
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOver(true);
                  }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={handleDropFile}
                  className={`flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed p-5 text-center text-xs cursor-pointer transition-colors ${
                    dragOver
                      ? 'border-[#22D3EE] bg-[#22D3EE]/10 text-white'
                      : selectedFile
                        ? 'border-[#10B981]/60 bg-[#10B981]/5 text-emerald-200'
                        : 'border-white/20 bg-[#070B14] text-slate-300 hover:border-[#22D3EE]/60'
                  }`}
                >
                  <Upload className="h-5 w-5 text-[#22D3EE]" />
                  <span className="font-medium break-all">
                    {selectedFile
                      ? `${selectedFile.name} (${formatFileSize(selectedFile.size)})`
                      : editing
                        ? `Current: ${editing.pdfFileName}`
                        : 'Click or drag & drop PDF file here (.pdf)'}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Supports standard &amp; mobile PDF files up to 10 MB
                  </span>
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
              </div>

              {saving && uploadProgress > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-[#22D3EE]">
                    <span>Uploading PDF to Cloud Firestore...</span>
                    <span className="font-mono-tabular">{uploadProgress}%</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[#070B14] overflow-hidden border border-white/10">
                    <div
                      className="h-full bg-[#22D3EE] transition-all duration-200"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}

              <label className="flex items-center gap-2.5 text-sm text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={published}
                  onChange={(e) => setPublished(e.target.checked)}
                  className="h-4 w-4 rounded border-white/20"
                />
                <span>Publish immediately to student batch</span>
              </label>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-white/15 text-sm text-slate-300 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-[#0B3D91] text-sm font-semibold text-white hover:bg-[#134db3] disabled:opacity-60"
                >
                  {saving ? `Uploading (${uploadProgress || 10}%)...` : editing ? 'Save Changes' : 'Upload & Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* In-App PDF Preview Modal */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-6">
          <div className="w-full max-w-4xl h-[86vh] rounded-2xl border border-white/15 bg-[#0D1525] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <FileText className="h-5 w-5 text-[#22D3EE] shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white truncate">{previewDoc.hw.title}</p>
                  <p className="text-xs text-slate-400 truncate font-mono-tabular">
                    {previewDoc.hw.pdfFileName} · {formatFileSize(previewDoc.hw.pdfFileSize)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {!previewDoc.isBlob && (
                  <a
                    href={previewDoc.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/5"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Open Tab</span>
                  </a>
                )}
                <a
                  href={
                    previewDoc.isBlob
                      ? previewDoc.url
                      : `${previewDoc.url}${previewDoc.url.startsWith('/api/') ? '?download=1' : ''}`
                  }
                  download={previewDoc.hw.pdfFileName}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3D91] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#134db3]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download</span>
                </a>
                <button
                  type="button"
                  onClick={closePreview}
                  aria-label="Close PDF preview"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-[#070B14]">
              <iframe
                src={previewDoc.url}
                title={previewDoc.hw.title}
                className="w-full h-full border-0"
              />
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deletingItem)}
        title="Delete Homework Assignment"
        description={`Delete "${deletingItem?.title}" and its PDF file?`}
        confirmLabel="Delete"
        destructive
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingItem(null)}
      />
    </div>
  );
}
