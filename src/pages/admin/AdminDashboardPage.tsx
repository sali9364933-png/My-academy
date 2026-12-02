import React, { lazy, Suspense, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Atom,
  Bell,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Clock,
  FileText,
  GraduationCap,
  MonitorSmartphone,
  ShieldPlus,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  createAdminInviteByEmail,
  createUsernamePasswordAdmin,
  subscribeAdmissions,
  subscribeAdminHomework,
  subscribeAdminRoutines,
  subscribeAdminSiteVisits,
  subscribeAllStudents,
  subscribeStudentInvites,
} from '../../services/firestoreService';
import type {
  AdmissionRecord,
  HomeworkRecord,
  RoutineRecord,
  SiteVisitRecord,
  StudentInviteRecord,
  StudentProfile,
} from '../../types';

const UnifiedScienceHero3D = lazy(() =>
  import('../../components/three/UnifiedScienceHero3D').then((m) => ({
    default: m.UnifiedScienceHero3D,
  }))
);

export function AdminDashboardPage() {
  const { user, adminRecord } = useAuth();
  const { showToast } = useToast();

  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [invites, setInvites] = useState<StudentInviteRecord[]>([]);
  const [admissions, setAdmissions] = useState<AdmissionRecord[]>([]);
  const [homework, setHomework] = useState<HomeworkRecord[]>([]);
  const [routines, setRoutines] = useState<RoutineRecord[]>([]);
  const [siteVisits, setSiteVisits] = useState<SiteVisitRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [show3DLab, setShow3DLab] = useState(true);

  const [showSyncAdmin, setShowSyncAdmin] = useState(false);
  const [adminAddMode, setAdminAddMode] = useState<'credentials' | 'google'>('credentials');
  const [syncUsername, setSyncUsername] = useState('Rabin');
  const [syncName, setSyncName] = useState('Sir Rabin');
  const [syncEmail, setSyncEmail] = useState('');
  const [syncPassword, setSyncPassword] = useState('');
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    setLoading(true);
    const u1 = subscribeAllStudents(
      (list) => {
        setStudents(list);
        setLoading(false);
      },
      () => setLoading(false)
    );
    const u2 = subscribeAdmissions(
      (list) => setAdmissions(list),
      () => {}
    );
    const u3 = subscribeAdminHomework(
      (list) => setHomework(list),
      () => {}
    );
    const u4 = subscribeAdminRoutines(
      (list) => setRoutines(list),
      () => {}
    );
    const u5 = subscribeStudentInvites(
      (list) => setInvites(list),
      () => {}
    );
    const u6 = subscribeAdminSiteVisits(
      (list) => setSiteVisits(list),
      () => {}
    );
    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
      u6();
    };
  }, []);

  const pendingInvites = invites.filter((i) => i.status === 'pending');
  const totalStudents = students.length + pendingInvites.length;
  const totalSscStudents =
    students.filter((s) => s.program === 'SSC').length +
    pendingInvites.filter((i) => i.program === 'SSC').length;
  const totalHscStudents =
    students.filter((s) => s.program === 'HSC').length +
    pendingInvites.filter((i) => i.program === 'HSC').length;
  const pendingAdmissions = admissions.filter((a) => a.status === 'pending').length;
  const approvedAdmissions = admissions.filter((a) => a.status === 'approved').length;
  const rejectedAdmissions = admissions.filter((a) => a.status === 'rejected').length;
  const totalHomework = homework.length;
  const publishedRoutines = routines.filter((r) => r.published).length;

  const statCards = [
    {
      label: 'Total Students',
      value: totalStudents,
      icon: Users,
      accent: 'text-[#22D3EE]',
      to: '/admin/students',
    },
    {
      label: 'Total SSC Students',
      value: totalSscStudents,
      icon: GraduationCap,
      accent: 'text-[#22D3EE]',
      to: '/admin/students?program=SSC',
    },
    {
      label: 'Total HSC Students',
      value: totalHscStudents,
      icon: GraduationCap,
      accent: 'text-[#A855F7]',
      to: '/admin/students?program=HSC',
    },
    {
      label: 'Pending Admissions',
      value: pendingAdmissions,
      icon: Clock,
      accent: 'text-amber-400',
      to: '/admin/admissions?status=pending',
    },
    {
      label: 'Approved Admissions',
      value: approvedAdmissions,
      icon: CheckCircle2,
      accent: 'text-[#10B981]',
      to: '/admin/admissions?status=approved',
    },
    {
      label: 'Rejected Admissions',
      value: rejectedAdmissions,
      icon: XCircle,
      accent: 'text-rose-400',
      to: '/admin/admissions?status=rejected',
    },
    {
      label: 'Homework Assignments',
      value: totalHomework,
      icon: FileText,
      accent: 'text-[#A855F7]',
      to: '/admin/homework',
    },
    {
      label: 'Published Routines',
      value: publishedRoutines,
      icon: CalendarClock,
      accent: 'text-[#10B981]',
      to: '/admin/routines',
    },
    {
      label: 'Website Visits',
      value: siteVisits.length,
      icon: MonitorSmartphone,
      accent: 'text-[#22D3EE]',
      to: '/admin/visitors',
    },
  ];

  const handleSyncAdminEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSyncing(true);
    try {
      if (adminAddMode === 'credentials') {
        const created = await createUsernamePasswordAdmin({
          username: syncUsername,
          password: syncPassword,
          displayName: syncName,
        });
        showToast(
          'success',
          'Username & Password Admin Created',
          `Admin "${created.username}" can now sign in with Username & Password without Google.`
        );
        setSyncPassword('');
        setShowSyncAdmin(false);
      } else {
        if (!syncEmail.trim()) return;
        await createAdminInviteByEmail({
          email: syncEmail,
          username: syncUsername,
          displayName: syncName,
          adminUid: user.uid,
        });
        showToast(
          'success',
          'Co-Admin Authorized',
          `${syncEmail.trim().toLowerCase()} can now sign in with Google on the Admin page.`
        );
        setSyncEmail('');
        setShowSyncAdmin(false);
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to authorize co-admin.';
      showToast('error', 'Authorization Failed', msg);
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-[#A855F7]">Academy Operations</p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-white">
            Administrator Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            Signed in as {adminRecord?.displayName ?? 'Administrator'} · Real-time database metrics
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-center">
          <Link
            to="/admin/students?add=1"
            className="inline-flex items-center gap-2 rounded-lg bg-[#0B3D91] px-4 py-2 text-xs font-semibold text-white hover:bg-[#134db3] transition-colors whitespace-nowrap shadow-md"
          >
            <UserPlus className="h-4 w-4" />
            <span>Add Student Directly</span>
          </Link>
          <button
            type="button"
            onClick={() => setShowSyncAdmin((prev) => !prev)}
            className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#0D1525] px-4 py-2 text-xs font-medium text-slate-200 hover:border-[#A855F7]/60 transition-colors whitespace-nowrap"
          >
            <ShieldPlus className="h-4 w-4 text-[#A855F7]" />
            <span>Authorize Teacher / Co-Admin</span>
          </button>
        </div>
      </div>

      {showSyncAdmin && (
        <form
          onSubmit={handleSyncAdminEmail}
          className="rounded-2xl border border-[#A855F7]/40 bg-[#0D1525] p-6 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                Create or Authorize Teacher / Co-Admin
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {adminAddMode === 'credentials'
                  ? 'Set a Username and Password so a teacher/admin can sign in on the Admin page without Google.'
                  : 'Enter a co-admin or teacher Gmail address so they can sign in with Google.'}
              </p>
            </div>
            <div className="inline-grid grid-cols-2 rounded-lg border border-white/10 bg-[#070B14] p-1 gap-1 self-start">
              <button
                type="button"
                onClick={() => setAdminAddMode('credentials')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  adminAddMode === 'credentials'
                    ? 'bg-[#0B3D91] text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Username &amp; Password
              </button>
              <button
                type="button"
                onClick={() => setAdminAddMode('google')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  adminAddMode === 'google'
                    ? 'bg-[#0B3D91] text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Google Gmail
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              minLength={2}
              maxLength={64}
              value={syncUsername}
              onChange={(e) => setSyncUsername(e.target.value)}
              placeholder="Username (e.g. Rabin)"
              className="rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-xs text-white focus:border-[#A855F7] focus:outline-none"
            />
            <input
              type="text"
              required
              minLength={2}
              maxLength={100}
              value={syncName}
              onChange={(e) => setSyncName(e.target.value)}
              placeholder="Display Name (e.g. Sir Rabin)"
              className="rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-xs text-white focus:border-[#A855F7] focus:outline-none"
            />
            {adminAddMode === 'credentials' ? (
              <input
                type="password"
                required
                minLength={6}
                maxLength={128}
                value={syncPassword}
                onChange={(e) => setSyncPassword(e.target.value)}
                placeholder="Password (min 6 characters)"
                className="rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-xs text-white focus:border-[#A855F7] focus:outline-none"
              />
            ) : (
              <input
                type="email"
                required
                value={syncEmail}
                onChange={(e) => setSyncEmail(e.target.value)}
                placeholder="Teacher Gmail (e.g. rabin@gmail.com)"
                className="rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 text-xs text-white focus:border-[#A855F7] focus:outline-none"
              />
            )}
          </div>
          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={syncing}
              className="rounded-lg bg-[#0B3D91] px-4 py-2 text-xs font-semibold text-white hover:bg-[#134db3] disabled:opacity-60"
            >
              {syncing
                ? 'Saving...'
                : adminAddMode === 'credentials'
                  ? 'Create Username & Password Admin'
                  : 'Authorize Google Access'}
            </button>
            <button
              type="button"
              onClick={() => setShowSyncAdmin(false)}
              className="text-xs text-slate-400 hover:text-white"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* 8 Live Database Statistics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((stat) => {
          const Icon = stat.icon;
          return (
            <Link
              key={stat.label}
              to={stat.to}
              className="block rounded-xl border border-white/10 bg-[#0D1525] p-5 hover:border-[#22D3EE]/50 transition-colors"
            >
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="truncate">{stat.label}</span>
                <Icon className={`h-4 w-4 shrink-0 ${stat.accent}`} />
              </div>
              <p className="mt-2 font-mono-tabular text-3xl font-bold text-white">
                {loading ? '—' : stat.value}
              </p>
            </Link>
          );
        })}
      </div>

      {/* Academy 3D Scientific Ecosystem */}
      <section className="rounded-2xl border border-white/10 bg-[#0D1525] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#A855F7]/30 bg-[#070B14] text-[#A855F7]">
              <Atom className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                Academy 3D Scientific Ecosystem
              </h2>
              <p className="text-xs text-slate-400">
                Interactive Physics, Chemistry, and Biology 3D lab visualization for faculty &amp; admins
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShow3DLab((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#070B14] px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-[#A855F7]/50 hover:text-white transition-colors"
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
                  alt="Maayer Doya Academy 3D Science Ecosystem"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
            }
          >
            <UnifiedScienceHero3D
              className="h-[300px] sm:h-[360px] lg:h-[400px]"
              titleBadge="Admin 3D Science Lab · Drag to Orbit"
            />
          </Suspense>
        )}
      </section>

      {/* Quick Action Workflow Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        <Link
          to="/admin/students?add=1"
          className="rounded-2xl border border-[#22D3EE]/35 bg-[#0D1525] p-6 hover:border-[#22D3EE] transition-colors"
        >
          <UserPlus className="h-6 w-6 text-[#22D3EE]" />
          <h2 className="mt-3 font-display text-lg font-semibold text-white">
            Add Student Directly
          </h2>
          <p className="mt-1 text-xs text-slate-300 leading-relaxed">
            Enroll any student immediately with a custom or auto Student ID, batch &amp;
            password—no admission application required.
          </p>
        </Link>

        <Link
          to="/admin/students"
          className="rounded-2xl border border-white/10 bg-[#0D1525] p-6 hover:border-[#22D3EE]/50 transition-colors"
        >
          <Users className="h-6 w-6 text-[#22D3EE]" />
          <h2 className="mt-3 font-display text-lg font-semibold text-white">
            Student Directory
          </h2>
          <p className="mt-1 text-xs text-slate-300 leading-relaxed">
            Manage {totalStudents} enrolled students, edit batch assignments, or reset portal
            passwords.
          </p>
        </Link>

        <Link
          to="/admin/admissions"
          className="rounded-2xl border border-white/10 bg-[#0D1525] p-6 hover:border-[#22D3EE]/50 transition-colors"
        >
          <ClipboardCheck className="h-6 w-6 text-amber-400" />
          <h2 className="mt-3 font-display text-lg font-semibold text-white">
            Review Online Admissions
          </h2>
          <p className="mt-1 text-xs text-slate-300 leading-relaxed">
            {pendingAdmissions} pending applications waiting for batch assignment and Student ID
            activation.
          </p>
        </Link>

        <Link
          to="/admin/routines"
          className="rounded-2xl border border-white/10 bg-[#0D1525] p-6 hover:border-[#22D3EE]/50 transition-colors"
        >
          <CalendarClock className="h-6 w-6 text-[#22D3EE]" />
          <h2 className="mt-3 font-display text-lg font-semibold text-white">
            Manage Class Routines
          </h2>
          <p className="mt-1 text-xs text-slate-300 leading-relaxed">
            Schedule Physics, Chemistry, and Biology classes across the 16 predefined batches.
          </p>
        </Link>

        <Link
          to="/admin/homework"
          className="rounded-2xl border border-white/10 bg-[#0D1525] p-6 hover:border-[#A855F7]/50 transition-colors"
        >
          <FileText className="h-6 w-6 text-[#A855F7]" />
          <h2 className="mt-3 font-display text-lg font-semibold text-white">
            Upload PDF Homework
          </h2>
          <p className="mt-1 text-xs text-slate-300 leading-relaxed">
            Upload validated PDF assignments and publish deadlines by batch.
          </p>
        </Link>

        <Link
          to="/admin/announcements"
          className="rounded-2xl border border-white/10 bg-[#0D1525] p-6 hover:border-[#10B981]/50 transition-colors"
        >
          <Bell className="h-6 w-6 text-[#10B981]" />
          <h2 className="mt-3 font-display text-lg font-semibold text-white">
            Send Official Notice
          </h2>
          <p className="mt-1 text-xs text-slate-300 leading-relaxed">
            Broadcast notices to all students on the Notice Board or target a specific SSC/HSC
            batch.
          </p>
        </Link>

        <Link
          to="/admin/visitors"
          className="rounded-2xl border border-[#22D3EE]/35 bg-[#0D1525] p-6 hover:border-[#22D3EE] transition-colors"
        >
          <MonitorSmartphone className="h-6 w-6 text-[#22D3EE]" />
          <h2 className="mt-3 font-display text-lg font-semibold text-white">
            Visitors &amp; Device Names
          </h2>
          <p className="mt-1 text-xs text-slate-300 leading-relaxed">
            {siteVisits.length} total visits recorded
            {siteVisits.length > 0 ? ` · Latest: ${siteVisits[0].deviceName}` : ''}
          </p>
        </Link>
      </div>
    </div>
  );
}
