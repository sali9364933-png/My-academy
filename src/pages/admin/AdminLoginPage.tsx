import React, { lazy, Suspense, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronDown, ExternalLink, Eye, EyeOff, KeyRound, Lock, ShieldCheck, User } from 'lucide-react';
import { AcademyLogo } from '../../components/AcademyLogo';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { firebaseConfig } from '../../firebase/config';

const UnifiedScienceHero3D = lazy(() =>
  import('../../components/three/UnifiedScienceHero3D').then((m) => ({
    default: m.UnifiedScienceHero3D,
  }))
);

interface AdminStatusResponse {
  configured: boolean;
  mode: 'env' | 'claimed' | 'unclaimed';
  username: string;
}

export function AdminLoginPage() {
  const {
    authReady,
    user,
    role,
    adminFirestoreAuthorized,
    authError,
    loginAdminWithCredentials,
    claimInitialAdmin,
    loginWithGoogle,
    loginWithGoogleRedirect,
    logout,
  } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [status, setStatus] = useState<AdminStatusResponse | null>(null);
  const [username, setUsername] = useState('Rabin');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [claimMode, setClaimMode] = useState(false);
  const [showLegacyForm, setShowLegacyForm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [offerRedirectFallback, setOfferRedirectFallback] = useState(false);
  const [unauthorizedHost, setUnauthorizedHost] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/auth/admin-status')
      .then((res) => res.json())
      .then((data: AdminStatusResponse) => {
        setStatus(data);
        if (data.username) setUsername(data.username);
        if (data.mode === 'unclaimed') {
          setClaimMode(true);
        }
      })
      .catch(() => {
        setStatus({ configured: false, mode: 'unclaimed', username: 'Rabin' });
      });
  }, []);

  useEffect(() => {
    if (authReady && user && role === 'admin' && adminFirestoreAuthorized) {
      navigate('/admin/dashboard', { replace: true });
    }
  }, [authReady, user, role, adminFirestoreAuthorized, navigate]);

  const handleCredentialSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);

    if (claimMode) {
      if (password !== confirmPassword) {
        setNotice('Passwords do not match.');
        return;
      }
      if (password.length < 8) {
        setNotice('Initial administrator password must be at least 8 characters.');
        return;
      }
    }

    setLoading(true);
    try {
      const res = claimMode
        ? await claimInitialAdmin(username, password)
        : await loginAdminWithCredentials(username, password);

      if (!res.emailAuthEnabled) {
        setNotice(
          'Username/Password login requires enabling Email/Password in Firebase Console -> Authentication -> Sign-in method. Use "Continue with Google" above right away without changing Firebase Console.'
        );
        showToast('info', 'Use Google Sign-In', 'Continue with Google works immediately without console setup.');
        return;
      }

      showToast('success', 'Admin Authenticated', 'Welcome to the Academy Control Panel.');
    } catch (error) {
      const err = error as Error & { code?: string };
      if (err.code === 'ADMIN_UNCLAIMED') {
        setClaimMode(true);
        setNotice('Initial administrator password has not been set yet. Create it below to claim the Rabin admin account.');
      } else {
        setNotice(err.message || 'Authentication failed.');
        showToast('error', 'Admin Login Failed', err.message);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleAdminSignIn = async () => {
    setNotice(null);
    setOfferRedirectFallback(false);
    setUnauthorizedHost(null);
    setGoogleLoading(true);
    try {
      const signedInUser = await loginWithGoogle();
      showToast('success', 'Google Sign-In Successful', signedInUser.email || 'Checking admin authorization...');
    } catch (error) {
      const code = typeof error === 'object' && error !== null && 'code' in error ? String((error as { code?: unknown }).code) : '';
      const rawMsg = error instanceof Error ? error.message : 'Google Sign-In failed.';

      if (code === 'auth/unauthorized-domain' || rawMsg.includes('unauthorized-domain')) {
        const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
        setUnauthorizedHost(host);
        setNotice(
          `Domain "${host}" is not authorized in Firebase Auth yet. Add "${host}" in Firebase Console -> Authentication -> Settings -> Authorized domains.`
        );
        showToast('error', 'Unauthorized Domain', `Add ${host} to Firebase Authorized Domains.`);
      } else if (
        code === 'auth/popup-blocked' ||
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        code === 'auth/operation-not-supported-in-this-environment'
      ) {
        setOfferRedirectFallback(true);
        setNotice(
          'Google popup was blocked or closed on this browser. Tap "Sign in with Google (Redirect)" below to sign in without a popup.'
        );
      } else {
        setNotice(rawMsg);
        showToast('error', 'Google Sign-In Failed', rawMsg);
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleGoogleRedirectSignIn = async () => {
    setNotice(null);
    setGoogleLoading(true);
    try {
      await loginWithGoogleRedirect();
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Google redirect sign-in failed.';
      setNotice(msg);
      showToast('error', 'Redirect Sign-In Failed', msg);
      setGoogleLoading(false);
    }
  };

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
            <h1 className="mt-4 font-display text-2xl font-bold text-white">
              Teacher &amp; Admin Panel
            </h1>
            <p className="font-bengali text-sm text-[#A855F7] mt-0.5">মায়ের দোয়া একাডেমি</p>
            <p className="mt-2 text-xs text-slate-400">
              Sign in directly with Google (Owner Admin or authorized Teacher / Co-Admin account).
            </p>
          </div>

          {authReady && user && role === 'admin' && !adminFirestoreAuthorized && (
            <div className="mt-5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-200 space-y-2">
              <p className="font-semibold">Firestore Admin Record Pending Authorization</p>
              <p>
                Signed in as <span className="font-mono-tabular">{user.email}</span>. Ask the owner
                admin to authorize your Google account from the Admin Dashboard.
              </p>
              <button
                type="button"
                onClick={() => void logout()}
                className="underline text-white font-medium"
              >
                Switch Account
              </button>
            </div>
          )}

          {authReady && user && role !== 'admin' && (
            <div className="mt-5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs text-rose-200 space-y-2">
              <p>
                Current account (<span className="font-mono-tabular">{user.email}</span>) does not
                have administrator privileges.
              </p>
              <button
                type="button"
                onClick={() => void logout()}
                className="underline text-white font-medium"
              >
                Sign out and try another Google account
              </button>
            </div>
          )}

          {(notice || authError) && (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200 leading-relaxed space-y-2.5"
            >
              <p>{notice || authError}</p>
              {unauthorizedHost && (
                <div className="space-y-2 pt-1">
                  <div className="rounded-lg border border-amber-400/30 bg-[#070B14] px-3 py-2 font-mono-tabular text-[11px] text-[#22D3EE] select-all">
                    {unauthorizedHost}
                  </div>
                  <a
                    href={`https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0B3D91] px-3 py-2 text-xs font-semibold text-white hover:bg-[#134db3]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Open Firebase Authorized Domains</span>
                  </a>
                </div>
              )}
              {offerRedirectFallback && (
                <button
                  type="button"
                  onClick={handleGoogleRedirectSignIn}
                  disabled={googleLoading}
                  className="w-full rounded-lg bg-[#0B3D91] px-3 py-2 text-xs font-semibold text-white hover:bg-[#134db3] disabled:opacity-60"
                >
                  Sign in with Google (Redirect Mode)
                </button>
              )}
            </div>
          )}

          <div className="mt-6 space-y-3">
            <button
              type="button"
              onClick={handleGoogleAdminSignIn}
              disabled={googleLoading}
              className="w-full inline-flex items-center justify-center gap-3 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-[#070B14] hover:bg-slate-100 disabled:opacity-60 transition-colors shadow-lg"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              <span>{googleLoading ? 'Connecting Google...' : 'Continue with Google'}</span>
            </button>
            <button
              type="button"
              onClick={handleGoogleRedirectSignIn}
              disabled={googleLoading}
              className="w-full text-center text-[11px] text-[#22D3EE] hover:underline disabled:opacity-60"
            >
              Popup blocked on mobile? Tap here to sign in via Redirect
            </button>
            <p className="text-[11px] text-center text-slate-400">
              Works directly for Owner Admin (<span className="font-mono-tabular">asbcompany24@gmail.com</span>) &amp; authorized teachers.
            </p>
          </div>

          <div className="mt-5 pt-4 border-t border-white/10">
            <button
              type="button"
              onClick={() => setShowLegacyForm((prev) => !prev)}
              className="w-full flex items-center justify-between text-xs text-slate-400 hover:text-slate-200 transition-colors"
            >
              <span>Username &amp; Password Login (Optional)</span>
              <ChevronDown
                className={`h-4 w-4 transition-transform ${showLegacyForm ? 'rotate-180' : ''}`}
              />
            </button>

            {showLegacyForm && (
              <form onSubmit={handleCredentialSubmit} className="mt-4 space-y-4">
                <div>
                  <label htmlFor="admin-username" className="block text-sm font-medium text-slate-200 mb-1.5">
                    Administrator Username
                  </label>
                  <div className="relative">
                    <User className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="admin-username"
                      type="text"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Rabin"
                      className="w-full rounded-lg border border-white/15 bg-[#070B14] pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#A855F7] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="admin-password" className="block text-sm font-medium text-slate-200 mb-1.5">
                    {claimMode ? 'Create Initial Admin Password' : 'Password'}
                  </label>
                  <div className="relative">
                    <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="admin-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={claimMode ? 8 : 4}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter administrator password"
                      className="w-full rounded-lg border border-white/15 bg-[#070B14] pl-10 pr-11 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#A855F7] focus:outline-none"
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

                {claimMode && (
                  <div>
                    <label
                      htmlFor="admin-confirm-password"
                      className="block text-sm font-medium text-slate-200 mb-1.5"
                    >
                      Confirm Initial Password
                    </label>
                    <div className="relative">
                      <KeyRound className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="admin-confirm-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter initial password"
                        className="w-full rounded-lg border border-white/15 bg-[#070B14] pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#A855F7] focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#0B3D91] px-5 py-3 text-sm font-semibold text-white hover:bg-[#134db3] disabled:opacity-60 transition-colors"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>
                    {loading
                      ? 'Verifying...'
                      : claimMode
                        ? 'Claim Initial Admin Account'
                        : 'Sign In as Administrator'}
                  </span>
                </button>

                {status?.mode !== 'unclaimed' && claimMode && (
                  <button
                    type="button"
                    onClick={() => setClaimMode(false)}
                    className="w-full text-center text-xs text-slate-400 hover:text-white"
                  >
                    Already claimed? Switch to Sign In
                  </button>
                )}
              </form>
            )}
          </div>

          <div className="mt-6 pt-5 border-t border-white/10 flex items-center justify-between text-xs text-slate-400">
            <Link to="/student/login" className="hover:text-[#22D3EE] transition-colors">
              Student Login
            </Link>
            <Link to="/" className="hover:text-white transition-colors">
              Public Website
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
                titleBadge="Admin 3D Science Ecosystem · Physics · Chemistry · Biology"
              />
            </Suspense>
          </div>
        </div>
      </div>
    </div>
  );
}
