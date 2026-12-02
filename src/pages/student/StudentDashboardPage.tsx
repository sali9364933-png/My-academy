import { lazy, Suspense, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Atom, Bell, CalendarClock, ChevronDown, ChevronUp, FileText } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  subscribeStudentAnnouncements,
  subscribeStudentHomework,
  subscribeStudentRoutines,
} from '../../services/firestoreService';
import type { AnnouncementRecord, HomeworkRecord, RoutineRecord } from '../../types';
import { getBatchLabel } from '../../utils/batches';
import { formatBangladeshTimeRange, formatRoutineDay } from '../../utils/bangladeshTime';

const UnifiedScienceHero3D = lazy(() =>
  import('../../components/three/UnifiedScienceHero3D').then((m) => ({
    default: m.UnifiedScienceHero3D,
  }))
);

export function StudentDashboardPage() {
  const { studentProfile } = useAuth();
  const [routines, setRoutines] = useState<RoutineRecord[]>([]);
  const [homework, setHomework] = useState<HomeworkRecord[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [show3DLab, setShow3DLab] = useState(true);

  useEffect(() => {
    if (!studentProfile?.batchId) return;
    setLoading(true);
    setErrorMsg(null);

    const unsubR = subscribeStudentRoutines(
      studentProfile.batchId,
      (items) => {
        setRoutines(items);
        setLoading(false);
      },
      (err) => {
        setErrorMsg(err.message);
        setLoading(false);
      }
    );

    const unsubH = subscribeStudentHomework(
      studentProfile.batchId,
      (items) => setHomework(items),
      (err) => setErrorMsg(err.message)
    );

    const unsubA = subscribeStudentAnnouncements(
      studentProfile.batchId,
      (items) => setAnnouncements(items),
      (err) => setErrorMsg(err.message)
    );

    return () => {
      unsubR();
      unsubH();
      unsubA();
    };
  }, [studentProfile?.batchId]);

  if (!studentProfile) return null;

  return (
    <div className="space-y-8">
      {/* Header Summary */}
      <div className="rounded-2xl border border-white/10 bg-[#0D1525] p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs text-[#22D3EE]">Student Academic Overview</p>
            <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-white">
              Welcome, {studentProfile.name}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs sm:text-sm text-slate-300">
              <span className="font-mono-tabular">ID: {studentProfile.studentId}</span>
              <span aria-hidden="true">·</span>
              <span>Enrolled Batch: {getBatchLabel(studentProfile.batchId)}</span>
              <span aria-hidden="true">·</span>
              <span>{studentProfile.program} Science Track</span>
            </div>
          </div>
          <Link
            to="/student/profile"
            className="inline-flex items-center justify-center rounded-lg border border-white/15 px-4 py-2 text-xs sm:text-sm font-medium text-white hover:bg-white/5 transition-colors self-start whitespace-nowrap"
          >
            View Full Profile
          </Link>
        </div>

        <div className="mt-5 pt-4 border-t border-white/10 flex items-center gap-3.5">
          <img
            src="/assets/aistudio/1796057166386_7bb98cc5.jpg"
            alt="Sir Rabin — Academy Science Instructor"
            className="h-12 w-12 rounded-xl object-cover object-top border border-[#22D3EE]/40 shrink-0"
          />
          <div className="min-w-0">
            <p className="text-xs text-[#22D3EE]">Academy Instructor · আপনার শিক্ষক (স্যার)</p>
            <p className="text-sm font-semibold text-white">
              Sir Rabin <span className="font-bengali text-xs text-slate-300">(রবিন স্যার)</span>
            </p>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Link
          to="/student/routine"
          className="block rounded-xl border border-white/10 bg-[#0D1525] p-5 hover:border-[#22D3EE]/50 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Published Classes</span>
            <CalendarClock className="h-4 w-4 text-[#22D3EE]" />
          </div>
          <p className="mt-2 font-mono-tabular text-3xl font-bold text-white">
            {loading ? '—' : routines.length}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Batch {getBatchLabel(studentProfile.batchId)} · View routine
          </p>
        </Link>

        <Link
          to="/student/homework"
          className="block rounded-xl border border-white/10 bg-[#0D1525] p-5 hover:border-[#A855F7]/50 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>PDF Homework</span>
            <FileText className="h-4 w-4 text-[#A855F7]" />
          </div>
          <p className="mt-2 font-mono-tabular text-3xl font-bold text-white">
            {loading ? '—' : homework.length}
          </p>
          <p className="mt-1 text-xs text-slate-400">Active batch assignments</p>
        </Link>

        <Link
          to="/student/notices"
          className="block rounded-xl border border-white/10 bg-[#0D1525] p-5 hover:border-[#10B981]/50 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Academy Notices</span>
            <Bell className="h-4 w-4 text-[#10B981]" />
          </div>
          <p className="mt-2 font-mono-tabular text-3xl font-bold text-white">
            {loading ? '—' : announcements.length}
          </p>
          <p className="mt-1 text-xs text-slate-400">View notice board</p>
        </Link>
      </div>

      {/* Interactive 3D Science Laboratory */}
      <section className="rounded-2xl border border-white/10 bg-[#0D1525] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#22D3EE]/30 bg-[#070B14] text-[#22D3EE]">
              <Atom className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                Interactive 3D Science Laboratory
              </h2>
              <p className="text-xs text-slate-400">
                Explore Physics atomic orbitals, Chemistry molecular lattice, and Biology DNA helix
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShow3DLab((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#070B14] px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-[#22D3EE]/50 hover:text-white transition-colors"
          >
            <span>{show3DLab ? 'Minimize 3D Lab' : 'Open 3D Lab'}</span>
            {show3DLab ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>

        {show3DLab && (
          <Suspense
            fallback={
              <div className="w-full h-[300px] sm:h-[360px] lg:h-[400px] rounded-2xl border border-white/10 bg-[#070B14] overflow-hidden">
                <img
                  src="/src/assets/images/hero_science_ecosystem_1796020394591.jpg"
                  alt="Maayer Doya Academy 3D Science Laboratory"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
            }
          >
            <UnifiedScienceHero3D
              className="h-[300px] sm:h-[360px] lg:h-[400px]"
              titleBadge="Student 3D Science Lab · Drag to Orbit"
            />
          </Suspense>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Upcoming Class Routine */}
        <section className="rounded-2xl border border-white/10 bg-[#0D1525] p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-lg font-semibold text-white">Upcoming Class Routine</h2>
            <Link
              to="/student/routine"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#22D3EE] hover:underline"
            >
              <span>View All</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {routines.length === 0 ? (
            <p className="text-sm text-slate-400 py-6 text-center">
              No published class routines for {getBatchLabel(studentProfile.batchId)} yet.
            </p>
          ) : (
            <div className="divide-y divide-white/10">
              {routines.slice(0, 4).map((r) => (
                <Link
                  key={r.id}
                  to="/student/routine"
                  className="block py-3.5 first:pt-0 last:pb-0 hover:bg-white/[0.02] transition-colors"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-white text-sm">{r.subject}</p>
                    <span className="text-xs text-[#22D3EE] text-right">
                      {formatRoutineDay(r.classDate)} ·{' '}
                      <span className="font-mono-tabular">
                        {formatBangladeshTimeRange(r.startTime, r.endTime)}
                      </span>
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-300">Instructor: {r.teacherName}</p>
                  {r.instructions && (
                    <p className="mt-1 text-xs text-slate-400 line-clamp-2">{r.instructions}</p>
                  )}
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Recent PDF Homework */}
        <section className="rounded-2xl border border-white/10 bg-[#0D1525] p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-lg font-semibold text-white">Recent PDF Homework</h2>
            <Link
              to="/student/homework"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#22D3EE] hover:underline"
            >
              <span>View All</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {homework.length === 0 ? (
            <p className="text-sm text-slate-400 py-6 text-center">
              No published homework assignments for {getBatchLabel(studentProfile.batchId)} yet.
            </p>
          ) : (
            <div className="divide-y divide-white/10">
              {homework.slice(0, 4).map((hw) => (
                <Link
                  key={hw.id}
                  to="/student/homework"
                  className="py-3.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3 hover:bg-white/[0.02] transition-colors"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-white text-sm truncate">{hw.title}</p>
                    <div className="mt-1 flex items-center gap-2 text-xs text-slate-400">
                      <span>{hw.subject}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular text-amber-300">
                        Due {hw.deadline}
                      </span>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-lg border border-[#22D3EE]/40 px-3 py-1.5 text-xs font-medium text-[#22D3EE]">
                    Open PDF
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Latest Announcements */}
      <section className="rounded-2xl border border-white/10 bg-[#0D1525] p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-lg font-semibold text-white">
            Latest Announcements & Academic Updates
          </h2>
          <Link
            to="/student/notices"
            className="inline-flex items-center gap-1 text-xs font-medium text-[#10B981] hover:underline whitespace-nowrap"
          >
            <span>Open Notice Board</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        {announcements.length === 0 ? (
          <p className="text-sm text-slate-400 py-4 text-center">
            No announcements published yet.
          </p>
        ) : (
          <div className="divide-y divide-white/10">
            {announcements.slice(0, 6).map((a) => (
              <Link
                key={a.id}
                to="/student/notices"
                className="block py-4 first:pt-0 last:pb-0 hover:bg-white/[0.02] transition-colors"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold text-white text-sm">{a.title}</h3>
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <span>
                      {a.targetType === 'all'
                        ? 'All Students'
                        : getBatchLabel(a.targetBatchId || '')}
                    </span>
                    {a.priority === 'important' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-amber-300 font-medium">Important</span>
                      </>
                    )}
                  </div>
                </div>
                <p className="mt-1.5 text-sm text-slate-300 leading-relaxed whitespace-pre-line">
                  {a.content}
                </p>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
