import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, ExternalLink, Globe, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  createAnnouncement,
  deleteAnnouncement,
  subscribeAdminAnnouncements,
  updateAnnouncement,
} from '../../services/firestoreService';
import type { AnnouncementRecord, BatchId } from '../../types';
import { getBatchLabel, PREDEFINED_BATCHES } from '../../utils/batches';

function formatNoticeDate(ts?: AnnouncementRecord['createdAt']): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Just now';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(ts.toDate());
}

export function AdminAnnouncementsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft' | 'important'>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AnnouncementRecord | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [targetType, setTargetType] = useState<'all' | 'batch'>('all');
  const [targetBatchId, setTargetBatchId] = useState<BatchId>('SSC_2028');
  const [priority, setPriority] = useState<'normal' | 'important'>('normal');
  const [published, setPublished] = useState(true);
  const [saving, setSaving] = useState(false);

  const [deletingItem, setDeletingItem] = useState<AnnouncementRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setLoading(true);
    const unsub = subscribeAdminAnnouncements(
      (list) => {
        setAnnouncements(list);
        setLoading(false);
      },
      (err) => {
        showToast('error', 'Failed to Load Notices', err.message);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [showToast]);

  const openCreateModal = () => {
    setEditing(null);
    setTitle('');
    setContent('');
    setTargetType('all');
    setTargetBatchId('SSC_2028');
    setPriority('normal');
    setPublished(true);
    setModalOpen(true);
  };

  const openEditModal = (item: AnnouncementRecord) => {
    setEditing(item);
    setTitle(item.title);
    setContent(item.content);
    setTargetType(item.targetType);
    setTargetBatchId(item.targetBatchId ?? 'SSC_2028');
    setPriority(item.priority);
    setPublished(item.published);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      if (editing) {
        await updateAnnouncement(editing.id, {
          title,
          content,
          targetType,
          targetBatchId: targetType === 'batch' ? targetBatchId : undefined,
          priority,
          published,
        });
        showToast('success', 'Notice Updated');
      } else {
        await createAnnouncement({
          title,
          content,
          targetType,
          targetBatchId: targetType === 'batch' ? targetBatchId : undefined,
          priority,
          published,
          createdBy: user.uid,
        });
        showToast(
          'success',
          published ? 'Notice Published' : 'Notice Saved as Draft',
          published
            ? targetType === 'all'
              ? 'All students can now view this notice on the Notice Board.'
              : `Students in ${getBatchLabel(targetBatchId)} can now view this notice.`
            : undefined
        );
      }
      setModalOpen(false);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Save failed.';
      showToast('error', 'Save Failed', msg);
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (item: AnnouncementRecord) => {
    try {
      await updateAnnouncement(item.id, {
        title: item.title,
        content: item.content,
        targetType: item.targetType,
        targetBatchId: item.targetBatchId,
        priority: item.priority,
        published: !item.published,
      });
      showToast('success', !item.published ? 'Notice Published' : 'Notice Unpublished');
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to update notice.';
      showToast('error', 'Update Failed', msg);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingItem) return;
    setDeleting(true);
    try {
      await deleteAnnouncement(deletingItem.id);
      setDeletingItem(null);
      showToast('success', 'Notice Deleted');
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Delete failed.';
      showToast('error', 'Delete Failed', msg);
    } finally {
      setDeleting(false);
    }
  };

  const filtered = announcements.filter((a) => {
    if (statusFilter === 'published' && !a.published) return false;
    if (statusFilter === 'draft' && a.published) return false;
    if (statusFilter === 'important' && a.priority !== 'important') return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return a.title.toLowerCase().includes(q) || a.content.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-[#10B981]">Academic Bulletins</p>
          <h1 className="mt-1 font-display text-2xl font-bold text-white">
            Notice Board Management
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            Broadcast notices to all students on the public Notice Board &amp; Student Portal, or
            target a specific SSC/HSC batch.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 self-start">
          <Link
            to="/notices"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#0D1525] px-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-200 hover:border-[#22D3EE]/50 hover:text-white transition-colors whitespace-nowrap"
          >
            <ExternalLink className="h-4 w-4 text-[#22D3EE]" />
            <span>View Public Notice Page</span>
          </Link>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0B3D91] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#134db3] whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>Send Notice</span>
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search notices by title or content..."
            className="w-full rounded-lg border border-white/15 bg-[#0D1525] pl-10 pr-4 py-2 text-sm text-white placeholder:text-slate-500 focus:border-[#22D3EE] focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'published', label: 'Published' },
              { id: 'draft', label: 'Drafts' },
              { id: 'important', label: 'Important' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                statusFilter === tab.id
                  ? 'bg-[#0B3D91] text-white'
                  : 'border border-white/10 bg-[#0D1525] text-slate-300 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-white/10 bg-[#0D1525] p-8 text-center text-sm text-slate-400">
          Loading notices...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#0D1525] p-10 text-center text-sm text-slate-400">
          No notices match your current filter.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((a) => (
            <div
              key={a.id}
              className="rounded-2xl border border-white/10 bg-[#0D1525] p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
            >
              <div className="space-y-2 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <span className="text-[#22D3EE] font-medium">
                    {a.targetType === 'all'
                      ? 'All Students (Public & Student Portal)'
                      : getBatchLabel(a.targetBatchId || '')}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className={a.priority === 'important' ? 'text-amber-300' : ''}>
                    {a.priority === 'important' ? 'Important Notice' : 'Standard Notice'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className={a.published ? 'text-[#10B981]' : 'text-amber-400'}>
                    {a.published ? 'Published' : 'Draft'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-mono-tabular">
                    <Calendar className="h-3.5 w-3.5" />
                    <span>{formatNoticeDate(a.createdAt)}</span>
                  </span>
                </div>
                <h2 className="font-display text-lg font-bold text-white">{a.title}</h2>
                <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-line">
                  {a.content}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleTogglePublish(a)}
                  title={a.published ? 'Unpublish' : 'Publish'}
                  className="p-2 rounded-lg text-slate-300 hover:text-[#10B981] hover:bg-white/10"
                >
                  <Globe className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => openEditModal(a)}
                  title="Edit Notice"
                  className="p-2 rounded-lg text-slate-300 hover:text-[#22D3EE] hover:bg-white/10"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setDeletingItem(a)}
                  title="Delete Notice"
                  className="p-2 rounded-lg text-slate-300 hover:text-rose-400 hover:bg-rose-500/10"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#0D1525] p-6">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-white">
                {editing ? 'Edit Notice' : 'Send New Notice'}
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
                <label className="block text-xs text-slate-300 mb-1">Notice Title</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={160}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Exam Schedule Update / পরীক্ষার সময়সূচি"
                  className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3.5 py-2 text-sm text-white placeholder:text-slate-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Audience</label>
                  <select
                    value={targetType}
                    onChange={(e) => setTargetType(e.target.value as 'all' | 'batch')}
                    className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-sm text-white"
                  >
                    <option value="all">All Students (Public + Portal)</option>
                    <option value="batch">Selected Batch Only</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Priority</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as 'normal' | 'important')}
                    className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-sm text-white"
                  >
                    <option value="normal">Normal</option>
                    <option value="important">Important</option>
                  </select>
                </div>
              </div>

              {targetType === 'batch' && (
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Target Batch</label>
                  <select
                    value={targetBatchId}
                    onChange={(e) => setTargetBatchId(e.target.value as BatchId)}
                    className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-sm text-white"
                  >
                    {PREDEFINED_BATCHES.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs text-slate-300 mb-1">Message Content</label>
                <textarea
                  rows={5}
                  required
                  minLength={2}
                  maxLength={3000}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Write the full notice message here..."
                  className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3.5 py-2 text-sm text-white placeholder:text-slate-500"
                />
              </div>

              <label className="flex items-center gap-2.5 text-sm text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={published}
                  onChange={(e) => setPublished(e.target.checked)}
                  className="h-4 w-4 rounded border-white/20"
                />
                <span>Publish immediately so students see it right away</span>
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
                  {saving ? 'Saving...' : editing ? 'Save Notice' : 'Publish Notice'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deletingItem)}
        title="Delete Notice"
        description={`Delete "${deletingItem?.title}"?`}
        confirmLabel="Delete"
        destructive
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingItem(null)}
      />
    </div>
  );
}
