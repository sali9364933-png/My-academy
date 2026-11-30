import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Bell, Calendar, GraduationCap, Search, Users, X } from 'lucide-react';
import { subscribePublicAnnouncements } from '../../services/firestoreService';
import type { AnnouncementRecord } from '../../types';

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

export function PublicNoticesPage() {
  const [notices, setNotices] = useState<AnnouncementRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [priorityFilter, setPriorityFilter] = useState<'all' | 'important' | 'normal'>('all');
  const [search, setSearch] = useState('');
  const [selectedNotice, setSelectedNotice] = useState<AnnouncementRecord | null>(null);

  useEffect(() => {
    setLoading(true);
    setErrorMsg(null);
    const unsub = subscribePublicAnnouncements(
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
  }, []);

  const filtered = notices.filter((n) => {
    if (priorityFilter !== 'all' && n.priority !== priorityFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q);
  });

  const importantCount = notices.filter((n) => n.priority === 'important').length;

  return (
    <div className="bg-[#070B14] text-[#E5E7EB] min-h-[75vh]">
      <section className="border-b border-white/10 bg-sci-grid">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-medium text-[#22D3EE]">
                <Bell className="h-4 w-4" />
                <span>Official Academic Notice Board</span>
              </div>
              <h1 className="mt-2 font-display text-3xl sm:text-4xl font-bold text-white tracking-tight">
                Academy Notice Board
              </h1>
              <p className="mt-1.5 font-bengali text-base text-[#22D3EE]">
                মায়ের দোয়া একাডেমি — অফিশিয়াল নোটিশ বোর্ড (সকল ছাত্র-ছাত্রীদের জন্য)
              </p>
              <p className="mt-2 text-sm text-slate-300 max-w-2xl">
                Every official announcement published by Maayer Doya Academy administrators appears
                here in real time for all students and guardians.
              </p>
            </div>

            <Link
              to="/student/login"
              className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#0D1525] px-4 py-2.5 text-xs sm:text-sm font-medium text-slate-200 hover:border-[#22D3EE]/50 hover:text-white transition-colors self-start whitespace-nowrap shrink-0"
            >
              <GraduationCap className="h-4 w-4 text-[#22D3EE]" />
              <span>Student Portal (Batch Notices)</span>
            </Link>
          </div>

          <div className="mt-8 grid grid-cols-2 sm:grid-cols-3 gap-4">
            <div className="rounded-xl border border-white/10 bg-[#0D1525] p-4">
              <p className="text-xs text-slate-400">Total Published Notices</p>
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
            <div className="col-span-2 sm:col-span-1 rounded-xl border border-white/10 bg-[#0D1525] p-4">
              <p className="text-xs text-slate-400">Audience Scope</p>
              <p className="mt-1 font-display text-lg font-semibold text-[#10B981]">
                All Students
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search notices by title or keyword..."
              className="w-full rounded-lg border border-white/15 bg-[#0D1525] pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#22D3EE] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: 'All Notices' },
                { id: 'important', label: 'Important Only' },
                { id: 'normal', label: 'General' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPriorityFilter(tab.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  priorityFilter === tab.id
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
          <div className="rounded-2xl border border-white/10 bg-[#0D1525] p-10 text-center text-sm text-slate-400">
            Loading official notices...
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-[#0D1525] p-12 text-center">
            <Bell className="h-9 w-9 text-slate-500 mx-auto" />
            <p className="mt-3 text-base font-medium text-white">No Notices Found</p>
            <p className="mt-1 font-bengali text-sm text-slate-400">
              বর্তমানে কোন প্রকাশিত নোটিশ নেই। অ্যাডমিন নতুন নোটিশ দিলে এখানে সাথে সাথে দেখা যাবে।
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
                  className={`cursor-pointer rounded-2xl border p-5 sm:p-6 transition-colors ${
                    isImportant
                      ? 'border-amber-400/40 bg-[#0D1525] hover:border-amber-400/70'
                      : 'border-white/10 bg-[#0D1525] hover:border-[#22D3EE]/50'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span
                        className={`inline-flex items-center gap-1 font-medium ${
                          isImportant ? 'text-amber-300' : 'text-[#22D3EE]'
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
                      <span className="inline-flex items-center gap-1 text-[#10B981]">
                        <Users className="h-3.5 w-3.5" />
                        <span>All Students</span>
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1.5 font-mono-tabular text-slate-400">
                      <Calendar className="h-3.5 w-3.5" />
                      <span>{formatNoticeDate(notice.createdAt)}</span>
                    </span>
                  </div>

                  <h2 className="mt-2.5 font-display text-lg sm:text-xl font-bold text-white">
                    {notice.title}
                  </h2>

                  <p className="mt-2 text-sm text-slate-300 leading-relaxed whitespace-pre-line">
                    {notice.content}
                  </p>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {selectedNotice && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="public-notice-modal-title"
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
                        : 'text-[#22D3EE] font-medium'
                    }
                  >
                    {selectedNotice.priority === 'important' ? 'Important Notice' : 'Official Notice'}
                  </span>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <span className="text-[#10B981]">All Students</span>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <span className="font-mono-tabular text-slate-400">
                    {formatNoticeDate(selectedNotice.createdAt)}
                  </span>
                </div>
                <h2
                  id="public-notice-modal-title"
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
