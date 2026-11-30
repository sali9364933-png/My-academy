import { useEffect, useState } from 'react';
import { CalendarClock, Clock, Search } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { subscribeStudentRoutines } from '../../services/firestoreService';
import type { RoutineRecord, SubjectName } from '../../types';
import { getBatchLabel, SUBJECT_OPTIONS } from '../../utils/batches';
import {
  formatBangladeshTimeRange,
  formatRoutineDay,
  getCurrentBangladeshDateTimeLabel,
  getCurrentBangladeshDay,
  resolveRoutineWeekday,
  type BangladeshWeekdayValue,
} from '../../utils/bangladeshTime';

export function StudentRoutinePage() {
  const { studentProfile } = useAuth();
  const [routines, setRoutines] = useState<RoutineRecord[]>([]);
  const [subjectFilter, setSubjectFilter] = useState<'ALL' | SubjectName>('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [bdClock, setBdClock] = useState(() => getCurrentBangladeshDateTimeLabel());
  const [currentBdDay, setCurrentBdDay] = useState<BangladeshWeekdayValue>(() =>
    getCurrentBangladeshDay()
  );

  useEffect(() => {
    const timer = window.setInterval(() => {
      setBdClock(getCurrentBangladeshDateTimeLabel());
      setCurrentBdDay(getCurrentBangladeshDay());
    }, 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!studentProfile?.batchId) return;
    setLoading(true);
    const unsub = subscribeStudentRoutines(
      studentProfile.batchId,
      (items) => {
        setRoutines(items);
        setLoading(false);
      },
      () => setLoading(false)
    );
    return () => unsub();
  }, [studentProfile?.batchId]);

  if (!studentProfile) return null;

  const filtered = routines.filter((r) => {
    if (subjectFilter !== 'ALL' && r.subject !== subjectFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    const dayLabel = formatRoutineDay(r.classDate).toLowerCase();
    return (
      r.subject.toLowerCase().includes(q) ||
      r.teacherName.toLowerCase().includes(q) ||
      dayLabel.includes(q) ||
      r.instructions.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs text-[#22D3EE]">Weekly Batch Schedule · বাংলাদেশ সময়</p>
          <h1 className="mt-1 font-display text-2xl font-bold text-white">
            Class Routine — {getBatchLabel(studentProfile.batchId)}
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            Showing published weekly class days and Bangladesh Standard Time (BST) for your batch.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-lg border border-[#22D3EE]/25 bg-[#0D1525] px-3 py-2 text-xs text-slate-200 self-start">
          <Clock className="h-3.5 w-3.5 text-[#22D3EE] shrink-0" />
          <span className="font-mono-tabular">{bdClock}</span>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by subject, teacher, or day (e.g. Saturday, শনিবার)..."
            className="w-full rounded-lg border border-white/15 bg-[#0D1525] pl-10 pr-4 py-2 text-sm text-white placeholder:text-slate-500 focus:border-[#22D3EE] focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(['ALL', ...SUBJECT_OPTIONS] as const).map((sub) => (
            <button
              key={sub}
              type="button"
              onClick={() => setSubjectFilter(sub)}
              className={`px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                subjectFilter === sub
                  ? 'bg-[#0B3D91] text-white'
                  : 'border border-white/10 bg-[#0D1525] text-slate-300 hover:text-white'
              }`}
            >
              {sub === 'ALL' ? 'All Subjects' : sub}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-white/10 bg-[#0D1525] p-8 text-center text-sm text-slate-400">
          Loading class routine...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#0D1525] p-10 text-center">
          <CalendarClock className="h-8 w-8 text-slate-500 mx-auto" />
          <p className="mt-3 text-sm font-medium text-white">No Matching Class Routines</p>
          <p className="mt-1 text-xs text-slate-400">
            Published schedules for {getBatchLabel(studentProfile.batchId)} will appear here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((item) => {
            const isToday = resolveRoutineWeekday(item.classDate) === currentBdDay;
            return (
              <div
                key={item.id}
                className={`rounded-xl border bg-[#0D1525] p-5 space-y-3 ${
                  isToday ? 'border-[#10B981]/45' : 'border-white/10'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs text-slate-400">
                      {getBatchLabel(item.batchId)} · Published
                    </p>
                    <h2 className="mt-0.5 font-display text-lg font-bold text-white">
                      {item.subject}
                    </h2>
                  </div>
                  <div className="text-right">
                    <span className="text-xs font-semibold text-[#22D3EE] block">
                      {formatRoutineDay(item.classDate)}
                    </span>
                    {isToday && (
                      <span className="text-[11px] font-medium text-[#10B981]">Today · আজ</span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-white/10 text-xs">
                  <div>
                    <p className="text-slate-400">Class Time (বাংলাদেশ সময়)</p>
                    <p className="mt-0.5 font-mono-tabular text-white font-medium">
                      {formatBangladeshTimeRange(item.startTime, item.endTime)}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400">Instructor</p>
                    <p className="mt-0.5 text-white font-medium">{item.teacherName}</p>
                  </div>
                </div>

                {item.instructions && (
                  <div className="pt-2 border-t border-white/10 text-xs text-slate-300 leading-relaxed">
                    <span className="text-slate-400">Instructions: </span>
                    {item.instructions}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
