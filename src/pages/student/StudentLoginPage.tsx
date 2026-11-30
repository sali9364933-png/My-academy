import React, { lazy, Suspense, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, Lock, LogIn, LogOut, User } from 'lucide-react';
import { AcademyLogo } from '../../components/AcademyLogo';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { formatReadableError } from '../../utils/batches';

const UnifiedScienceHero3D = lazy(() =>
  import('../../components/three/UnifiedScienceHero3D').then((m) => ({
    default: m.UnifiedScienceHero3D,
  }))
);

export function StudentLoginPage() {
  const {
    authReady,
    user,
    role,
    studentProfile,
    loginStudentWithId,
    logout,
  } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [studentId, setStudentId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (authReady && role === 'student' && studentProfile && studentProfile.status !== 'inactive') {
      navigate('/student/dashboard', { replace: true });
    }
  }, [authReady, role, studentProfile, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);
    try {
      await loginStudentWithId(studentId, password);
      showToast('success', 'Welcome Back', 'Signed in to your Student Portal.');
      navigate('/student/dashboard', { replace: true });
    } catch (error) {
      const msg = formatReadableError(error, 'Invalid Student ID or password.');
      setErrorMsg(msg);
      showToast('error', 'Sign In Failed', msg);
    } finally {
      setLoading(false);
    }
  };

  const isInactiveStudent =
    authReady && role === 'student' && studentProfile?.status === 'inactive';
  const isSignedInAsAdmin = authReady && Boolean(user) && role === 'admin';

  return (
    <div className="min-h-screen bg-[#070B14] bg-sci-grid text-[#E5E7EB] flex flex-col justify-center p-4 sm:p-6 lg:p-8">
      <div className="mx-auto w-full max-w-6xl">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-sm text-slate-300 hover:text-[#22D3EE] transition-colors mb-6"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Academy Homepage</span>
        </Link>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center">
          <div className="lg:col-span-5 order-1">
            <div className="rounded-2xl border border-white/10 bg-[#0D1525] p-6 sm:p-8 shadow-2xl">
          <div className="flex flex-col items-center text-center">
            <div className="rounded-2xl border border-white/10 bg-[#070B14] p-3">
              <AcademyLogo size="lg" />
            </div>
            <h1 className="mt-4 font-display text-2xl font-bold text-white">Student Portal Login</h1>
            <p className="font-bengali text-sm text-[#22D3EE] mt-0.5">মায়ের দোয়া একাডেমি</p>
            <p className="mt-2 text-xs text-slate-400 leading-relaxed">
              Enter your Student ID and Password provided by the academy to view your class routine,
              PDF homework, and notices.
            </p>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200 leading-relaxed"
            >
              {errorMsg}
            </div>
          )}

          {isInactiveStudent && (
            <div className="mt-5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-200 space-y-2">
              <p className="font-semibold">Account Inactive</p>
              <p>
                Your student account ({studentProfile?.studentId}) is currently marked inactive.
                Please contact the academy office.
              </p>
              <button
                type="button"
                onClick={() => void logout()}
                className="inline-flex items-center gap-1.5 underline text-white font-medium"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          )}

          {isSignedInAsAdmin && (
            <div className="mt-5 rounded-xl border border-[#A855F7]/40 bg-[#A855F7]/10 p-4 text-xs text-purple-100 space-y-2.5">
              <p>
                You are currently signed in as an Administrator (
                <span className="font-mono-tabular">{user?.email}</span>).
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  to="/admin/dashboard"
                  className="rounded-lg bg-[#0B3D91] px-3 py-1.5 font-semibold text-white hover:bg-[#134db3]"
                >
                  Open Admin Panel
                </Link>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="underline text-slate-200 hover:text-white"
                >
                  Sign Out Admin
                </button>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="student-id-input"
                className="block text-sm font-medium text-slate-200 mb-1.5"
              >
                Student ID
              </label>
              <div className="relative">
                <User className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="student-id-input"
                  type="text"
                  required
                  autoComplete="username"
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  placeholder="e.g. MDA-S2028-4821"
                  className="w-full rounded-lg border border-white/15 bg-[#070B14] pl-10 pr-4 py-2.5 text-sm font-mono-tabular uppercase text-white placeholder:text-slate-500 placeholder:normal-case focus:border-[#22D3EE] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="student-password-input"
                className="block text-sm font-medium text-slate-200 mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="student-password-input"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your portal password"
                  className="w-full rounded-lg border border-white/15 bg-[#070B14] pl-10 pr-11 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#22D3EE] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-1"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#0B3D91] px-5 py-3 text-sm font-semibold text-white hover:bg-[#134db3] disabled:opacity-60 transition-colors shadow-lg"
            >
              <LogIn className="h-4 w-4" />
              <span>{loading ? 'Signing In...' : 'Sign In to Student Portal'}</span>
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-white/10 flex items-center justify-between text-xs text-slate-400">
            <Link to="/#admission" className="hover:text-[#22D3EE] transition-colors">
              New student? Apply online
            </Link>
            <Link to="/admin/login" className="hover:text-[#A855F7] transition-colors">
              Teacher / Admin Login
            </Link>
          </div>
            </div>
          </div>

          <div className="lg:col-span-7 order-2 space-y-3">
            <Suspense
              fallback={
                <div className="w-full h-[300px] sm:h-[380px] lg:h-[500px] rounded-2xl border border-white/10 bg-[#0D1525] overflow-hidden">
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
                className="h-[300px] sm:h-[380px] lg:h-[500px]"
                titleBadge="Student Science Lab · Physics · Chemistry · Biology"
              />
            </Suspense>
          </div>
        </div>
      </div>
    </div>
  );
}
