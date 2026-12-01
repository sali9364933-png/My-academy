import React, { lazy, Suspense, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
  User,
} from 'lucide-react';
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
  const [loginMethod, setLoginMethod] = useState<'credentials' | 'google'>('credentials');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [claimMode, setClaimMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [emailAuthDisabled, setEmailAuthDisabled] = useState(false);
  const [offerRedirectFallback, setOfferRedirectFallback] = useState(false);
  const [unauthorizedHost, setUnauthorizedHost] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/auth/admin-status')
      .then((res) => {
        const ct = res.headers.get('content-type') || '';
        if (!ct.includes('application/json')) throw new Error('Non-JSON');
        return res.json();
      })
      .then((data: AdminStatusResponse) => {
        setStatus(data);
        if (data.mode !== 'unclaimed' && data.username) {
          setUsername((prev) => prev || data.username);
        }
      })
      .catch(() => {
        setStatus({ configured: false, mode: 'unclaimed', username: '' });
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
    setEmailAuthDisabled(false);

    const cleanUser = username.trim();
    if (cleanUser.length < 2) {
      setNotice('Please enter a valid username (minimum 2 characters).');
      return;
    }

    if (claimMode) {
      if (password !== confirmPassword) {
        setNotice('Passwords do not match.');
        return;
      }
      if (password.length < 6) {
        setNotice('Administrator password must be at least 6 characters.');
        return;
      }
    }

    setLoading(true);
    try {
      const res = claimMode
        ? await claimInitialAdmin(cleanUser, password)
        : await loginAdminWithCredentials(cleanUser, password);

      if (!res.emailAuthEnabled) {
        setEmailAuthDisabled(true);
        setNotice(
          'Username/Password sign-in requires Email/Password to be enabled in Firebase Console -> Authentication -> Sign-in method (একবার চালু করলেই গুগল ছাড়া লগইন কাজ করবে). You can also use Google Sign-In below right now.'
        );
        showToast('info', 'Enable Email/Password in Firebase', 'Turn on Email/Password provider in Firebase Auth.');
        return;
      }

      showToast('success', 'Admin Authenticated', 'Welcome to the Academy Control Panel.');
    } catch (error) {
      const err = error as Error & { code?: string };
      if (err.code === 'EMAIL_AUTH_DISABLED') {
        setEmailAuthDisabled(true);
        setNotice(
          'Email/Password sign-in is disabled in Firebase Console. Enable Email/Password under Authentication -> Sign-in method, or sign in with Google.'
        );
      } else if (err.code === 'ADMIN_UNCLAIMED') {
        setClaimMode(true);
        setNotice(
          'No admin account found for that username. Create your initial admin Username & Password below, or ask the Owner Admin to create your credentials in the Dashboard.'
        );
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
    setEmailAuthDisabled(false);
    setGoogleLoading(true);
    try {
      const signedInUser = await loginWithGoogle();
      showToast('success', 'Google Sign-In Successful', signedInUser.email || 'Checking admin authorization...');
    } catch (error) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code)
          : '';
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
          'Google popup was blocked or closed on this browser. Tap "Sign in with Google (Redirect Mode)" below to sign in without a popup.'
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
                  Sign in with your Admin Username &amp; Password or Google account.
                </p>
              </div>

              {authReady && user && role === 'admin' && !adminFirestoreAuthorized && (
                <div className="mt-5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-200 space-y-2">
                  <p className="font-semibold">Firestore Admin Record Pending Authorization</p>
                  <p>
                    Signed in as <span className="font-mono-tabular">{user.email}</span>. Sign in
                    once as Owner Admin via Google and add this username in Dashboard &rarr; Authorize
                    Teacher / Co-Admin.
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
                    Sign out and try another account
                  </button>
                </div>
              )}

              {(notice || authError) && (
                <div
                  role="alert"
                  className="mt-5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200 leading-relaxed space-y-2.5"
                >
                  <p>{notice || authError}</p>
                  {emailAuthDisabled && (
                    <a
                      href={`https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0B3D91] px-3 py-2 text-xs font-semibold text-white hover:bg-[#134db3]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Open Firebase Sign-in Providers (Enable Email/Password)</span>
                    </a>
                  )}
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

              {/* Method Switcher */}
              <div className="mt-6 grid grid-cols-2 rounded-xl border border-white/10 bg-[#070B14] p-1 gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setLoginMethod('credentials');
                    setNotice(null);
                  }}
                  className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                    loginMethod === 'credentials'
                      ? 'bg-[#0B3D91] text-white shadow'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Username &amp; Password
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLoginMethod('google');
                    setNotice(null);
                  }}
                  className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                    loginMethod === 'google'
                      ? 'bg-[#0B3D91] text-white shadow'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Google Sign-In
                </button>
              </div>

              {loginMethod === 'credentials' ? (
                <form onSubmit={handleCredentialSubmit} className="mt-5 space-y-4">
                  <div>
                    <label
                      htmlFor="admin-username"
                      className="block text-sm font-medium text-slate-200 mb-1.5"
                    >
                      Administrator Username
                    </label>
                    <div className="relative">
                      <User className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="admin-username"
                        type="text"
                        required
                        autoComplete="username"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="e.g. Rabin or sir_karim"
                        className="w-full rounded-lg border border-white/15 bg-[#070B14] pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#A855F7] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="admin-password"
                      className="block text-sm font-medium text-slate-200 mb-1.5"
                    >
                      {claimMode ? 'Create Admin Password' : 'Password'}
                    </label>
                    <div className="relative">
                      <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="admin-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={claimMode ? 6 : 4}
                        autoComplete={claimMode ? 'new-password' : 'current-password'}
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
                        Confirm Password
                      </label>
                      <div className="relative">
                        <KeyRound className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          id="admin-confirm-password"
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          autoComplete="new-password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Re-enter password"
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
                          ? 'Set Up & Sign In as Admin'
                          : 'Sign In as Administrator'}
                    </span>
                  </button>

                  {status?.mode === 'unclaimed' && !claimMode && (
                    <button
                      type="button"
                      onClick={() => {
                        setClaimMode(true);
                        setNotice(null);
                      }}
                      className="w-full text-center text-xs text-[#22D3EE] hover:underline"
                    >
                      First time? Set initial Admin Username &amp; Password
                    </button>
                  )}

                  {claimMode && (
                    <button
                      type="button"
                      onClick={() => {
                        setClaimMode(false);
                        setNotice(null);
                      }}
                      className="w-full text-center text-xs text-slate-400 hover:text-white"
                    >
                      Already have an account? Switch to Sign In
                    </button>
                  )}

                  <p className="text-[11px] text-center text-slate-400 leading-relaxed">
                    Teachers &amp; Co-Admins created from the Admin Dashboard can log in directly here
                    without Google.
                  </p>
                </form>
              ) : (
                <div className="mt-5 space-y-3">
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
                    Works directly for Owner Admin (
                    <span className="font-mono-tabular">asbcompany24@gmail.com</span>) &amp;
                    authorized teachers.
                  </p>
                </div>
              )}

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
