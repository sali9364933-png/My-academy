import { useEffect, useState } from 'react';
import { AlertTriangle, Bell, Calendar, Layers, Search, Users, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { subscribeStudentAnnouncements } from '../../services/firestoreService';
import type { AnnouncementRecord } from '../../types';
import { getBatchLabel } from '../../utils/batches';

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

export function StudentNoticesPage() {
  const { studentProfile } = useAuth();
  const [notices, setNotices] = useState<AnnouncementRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'important' | 'general' | 'batch'>('all');
  const [search, setSearch] = useState('');
  const [selectedNotice, setSelectedNotice] = useState<AnnouncementRecord | null>(null);

  useEffect(() => {
    if (!studentProfile?.batchId) return;
    setLoading(true);
    setErrorMsg(null);
    const unsub = subscribeStudentAnnouncements(
      studentProfile.batchId,
      (items) => {
        setNotices(items);
        setLoading(false);
      },
      (err) => {
        setErrorMsg(err.message);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [studentProfile?.batchId]);

  if (!studentProfile) return null;

  const batchLabel = getBatchLabel(studentProfile.batchId);

  const filtered = notices.filter((n) => {
    if (filter === 'important' && n.priority !== 'important') return false;
    if (filter === 'general' && n.targetType !== 'all') return false;
    if (filter === 'batch' && n.targetType !== 'batch') return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q);
  });

  const importantCount = notices.filter((n) => n.priority === 'important').length;
  const batchOnlyCount = notices.filter((n) => n.targetType === 'batch').length;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs text-[#10B981]">Official Notice Board</p>
        <h1 className="mt-1 font-display text-2xl font-bold text-white">
          Notices &amp; Announcements — {batchLabel}
        </h1>
        <p className="mt-1 text-sm text-slate-300">
          View all academy-wide announcements and notices specific to your batch in real time.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-white/10 bg-[#0D1525] p-4">
          <p className="text-xs text-slate-400">Total Notices</p>
          <p className="mt-1 font-mono-tabular text-2xl font-bold text-white">
            {loading ? '—' : notices.length}
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#0D1525] p-4">
          <p className="text-xs text-slate-400">Important Alerts</p>
          <p className="mt-1 font-mono-tabular text-2xl font-bold text-amber-300">
            {loading ? '—' : importantCount}
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#0D1525] p-4">
          <p className="text-xs text-slate-400">{batchLabel} Specific</p>
          <p className="mt-1 font-mono-tabular text-2xl font-bold text-[#22D3EE]">
            {loading ? '—' : batchOnlyCount}
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search notices by title or message..."
            className="w-full rounded-lg border border-white/15 bg-[#0D1525] pl-10 pr-4 py-2 text-sm text-white placeholder:text-slate-500 focus:border-[#22D3EE] focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: 'All Notices' },
              { id: 'important', label: 'Important' },
              { id: 'general', label: 'All Students' },
              { id: 'batch', label: batchLabel },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                filter === tab.id
                  ? 'bg-[#0B3D91] text-white'
                  : 'border border-white/10 bg-[#0D1525] text-slate-300 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-white/10 bg-[#0D1525] p-8 text-center text-sm text-slate-400">
          Loading notices...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#0D1525] p-10 text-center">
          <Bell className="h-8 w-8 text-slate-500 mx-auto" />
          <p className="mt-3 text-sm font-medium text-white">No Notices Found</p>
          <p className="mt-1 text-xs text-slate-400">
            Official notices published by Academy Administrators will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((notice) => {
            const isImportant = notice.priority === 'important';
            return (
              <article
                key={notice.id}
                onClick={() => setSelectedNotice(notice)}
                className={`cursor-pointer rounded-xl border p-5 transition-colors ${
                  isImportant
                    ? 'border-amber-400/40 bg-[#0D1525] hover:border-amber-400/70'
                    : 'border-white/10 bg-[#0D1525] hover:border-[#22D3EE]/50'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 font-medium ${
                        isImportant ? 'text-amber-300' : 'text-[#10B981]'
                      }`}
                    >
                      {isImportant ? (
                        <AlertTriangle className="h-3.5 w-3.5" />
                      ) : (
                        <Bell className="h-3.5 w-3.5" />
                      )}
                      <span>{isImportant ? 'Important Notice' : 'Official Notice'}</span>
                    </span>
                    <span aria-hidden="true" className="text-slate-600">
                      ·
                    </span>
                    <span className="inline-flex items-center gap-1 text-[#22D3EE]">
                      {notice.targetType === 'all' ? (
                        <>
                          <Users className="h-3.5 w-3.5" />
                          <span>All Students</span>
                        </>
                      ) : (
                        <>
                          <Layers className="h-3.5 w-3.5" />
                          <span>{getBatchLabel(notice.targetBatchId || '')}</span>
                        </>
                      )}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 font-mono-tabular text-slate-400">
                    <Calendar className="h-3.5 w-3.5" />
                    <span>{formatNoticeDate(notice.createdAt)}</span>
                  </span>
                </div>

                <h2 className="mt-2 font-display text-lg font-bold text-white">{notice.title}</h2>
                <p className="mt-1.5 text-sm text-slate-300 leading-relaxed whitespace-pre-line">
                  {notice.content}
                </p>
              </article>
            );
          })}
        </div>
      )}

      {selectedNotice && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="student-notice-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
        >
          <div className="w-full max-w-2xl rounded-2xl border border-white/15 bg-[#0D1525] p-6 shadow-2xl max-h-[85vh] flex flex-col">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/10">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span
                    className={
                      selectedNotice.priority === 'important'
                        ? 'text-amber-300 font-medium'
                        : 'text-[#10B981] font-medium'
                    }
                  >
                    {selectedNotice.priority === 'important' ? 'Important Notice' : 'Official Notice'}
                  </span>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <span className="text-[#22D3EE]">
                    {selectedNotice.targetType === 'all'
                      ? 'All Students'
                      : getBatchLabel(selectedNotice.targetBatchId || '')}
                  </span>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <span className="font-mono-tabular text-slate-400">
                    {formatNoticeDate(selectedNotice.createdAt)}
                  </span>
                </div>
                <h2
                  id="student-notice-modal-title"
                  className="font-display text-xl font-bold text-white"
                >
                  {selectedNotice.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedNotice(null)}
                aria-label="Close notice details"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 shrink-0"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 overflow-y-auto text-sm sm:text-base text-slate-200 leading-relaxed whitespace-pre-line">
              {selectedNotice.content}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
