import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc, type DocumentSnapshot } from 'firebase/firestore';
import { auth, db, googleProvider } from '../firebase/config';
import {
  claimMatchingAdminInviteForGoogleUser,
  claimMatchingEmailInviteForGoogleUser,
  claimStudentInviteByCode,
  ensureAdminDocument,
  ensurePredefinedBatchesSeeded,
  fetchStudentPortalByKey,
  verifyStudentPortalCredentials,
} from '../services/firestoreService';
import type { AdminRecord, StudentProfile, UserRole } from '../types';

const BOOTSTRAP_OWNER_EMAIL = 'asbcompany24@gmail.com';

interface AuthContextValue {
  authReady: boolean;
  user: User | null;
  role: UserRole | null;
  studentProfile: StudentProfile | null;
  adminRecord: AdminRecord | null;
  adminFirestoreAuthorized: boolean;
  authError: string | null;
  loginStudentWithId: (studentId: string, password: string) => Promise<void>;
  loginStudentWithGoogle: () => Promise<User>;
  claimStudentWithCode: (studentId: string, activationCode: string) => Promise<void>;
  loginWithGoogle: () => Promise<User>;
  loginWithGoogleRedirect: () => Promise<void>;
  loginAdminWithCredentials: (
    username: string,
    password: string
  ) => Promise<{ emailAuthEnabled: boolean; errorCode?: string }>;
  claimInitialAdmin: (
    username: string,
    password: string
  ) => Promise<{ emailAuthEnabled: boolean; errorCode?: string }>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<UserRole | null>(null);
  const [studentProfile, setStudentProfile] = useState<StudentProfile | null>(null);
  const [adminRecord, setAdminRecord] = useState<AdminRecord | null>(null);
  const [adminFirestoreAuthorized, setAdminFirestoreAuthorized] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const inFlightProfileLoad = React.useRef<Map<string, Promise<void>>>(new Map());
  const activePortalKeyRef = React.useRef<string | null>(null);

  const loadUserRoleAndProfile = useCallback((firebaseUser: User | null): Promise<void> => {
    if (!firebaseUser) {
      const existingPortalRestore = inFlightProfileLoad.current.get('__student_portal__');
      if (existingPortalRestore) return existingPortalRestore;

      const restoreTask = (async () => {
        try {
          let portalKey = activePortalKeyRef.current;
          if (!portalKey) {
            const res = await fetch('/api/auth/student-session', { credentials: 'include' });
            if (res.ok) {
              const data = (await res.json()) as { authenticated?: boolean; portalKey?: string };
              if (data.authenticated && data.portalKey) {
                portalKey = data.portalKey;
              }
            }
          }

          if (portalKey) {
            const profile = await fetchStudentPortalByKey(portalKey);
            if (profile && profile.status === 'active') {
              activePortalKeyRef.current = portalKey;
              setRole('student');
              setStudentProfile(profile);
              setAdminRecord(null);
              setAdminFirestoreAuthorized(false);
              return;
            }
            activePortalKeyRef.current = null;
          }

          setRole(null);
          setStudentProfile(null);
          setAdminRecord(null);
          setAdminFirestoreAuthorized(false);
        } catch {
          setRole(null);
          setStudentProfile(null);
          setAdminRecord(null);
          setAdminFirestoreAuthorized(false);
        } finally {
          inFlightProfileLoad.current.delete('__student_portal__');
        }
      })();

      inFlightProfileLoad.current.set('__student_portal__', restoreTask);
      return restoreTask;
    }

    const existingTask = inFlightProfileLoad.current.get(firebaseUser.uid);
    if (existingTask) return existingTask;

    const task = (async () => {
      const isOwnerEmail =
        firebaseUser.email?.toLowerCase() === BOOTSTRAP_OWNER_EMAIL && firebaseUser.emailVerified;

      setAuthError(null);

      try {
        // 1. Check /admins/{uid}, bootstrapped owner, or pending adminInvite
        let adminSnap: DocumentSnapshot | null = null;
        try {
          adminSnap = await getDoc(doc(db, 'admins', firebaseUser.uid));
        } catch (err) {
          if (!isOwnerEmail) {
            throw err;
          }
        }

        if ((!adminSnap || !adminSnap.exists()) && !isOwnerEmail && firebaseUser.email && firebaseUser.emailVerified) {
          const claimedAdmin = await claimMatchingAdminInviteForGoogleUser(firebaseUser).catch(
            () => false
          );
          if (claimedAdmin) {
            adminSnap = await getDoc(doc(db, 'admins', firebaseUser.uid));
          }
        }
        if ((adminSnap && adminSnap.exists()) || isOwnerEmail) {
          if ((!adminSnap || !adminSnap.exists()) && isOwnerEmail) {
            await ensureAdminDocument(
              firebaseUser.uid,
              'OwnerAdmin',
              firebaseUser.displayName || 'Academy Administrator',
              firebaseUser.email || BOOTSTRAP_OWNER_EMAIL
            ).catch(() => {});
          }
          let refreshedAdminSnap: DocumentSnapshot | null = adminSnap && adminSnap.exists() ? adminSnap : null;
          if (!refreshedAdminSnap && isOwnerEmail) {
            refreshedAdminSnap = await getDoc(doc(db, 'admins', firebaseUser.uid)).catch(() => null);
          }

          const data = refreshedAdminSnap?.data();
          activePortalKeyRef.current = null;
          setAdminRecord({
            uid: firebaseUser.uid,
            username: String(data?.username ?? (isOwnerEmail ? 'OwnerAdmin' : 'Admin')),
            displayName: String(data?.displayName ?? firebaseUser.displayName ?? 'Academy Administrator'),
            email: String(data?.email ?? firebaseUser.email ?? ''),
            role: 'admin',
            createdAt: data?.createdAt,
          });
          setRole('admin');
          setStudentProfile(null);
          setAdminFirestoreAuthorized(true);
          void ensurePredefinedBatchesSeeded().catch(() => {});
          return;
        }

        // 2. Check /students/{uid} or auto-claim matching Gmail invite
        let studentSnap = await getDoc(doc(db, 'students', firebaseUser.uid));
        if (!studentSnap.exists() && firebaseUser.email && firebaseUser.emailVerified) {
          const claimed = await claimMatchingEmailInviteForGoogleUser(firebaseUser).catch(
            () => false
          );
          if (claimed) {
            studentSnap = await getDoc(doc(db, 'students', firebaseUser.uid));
          }
        }
        if (studentSnap.exists()) {
          const s = studentSnap.data();
          setStudentProfile({
            uid: firebaseUser.uid,
            studentId: String(s.studentId ?? ''),
            name: String(s.name ?? ''),
            phone: String(s.phone ?? ''),
            address: String(s.address ?? ''),
            batchId: s.batchId,
            program: s.program,
            authEmail: String(s.authEmail ?? firebaseUser.email ?? ''),
            status: s.status ?? 'active',
            inviteId: s.inviteId as string | undefined,
            createdAt: s.createdAt,
            updatedAt: s.updatedAt,
          });
          setRole('student');
          setAdminRecord(null);
          setAdminFirestoreAuthorized(false);
          return;
        }

        // 3. Check if logged in as mapped admin email without /admins doc yet
        if (firebaseUser.email?.toLowerCase() === 'rabin@admin.maayerdoya.academy') {
          setRole('admin');
          setAdminRecord({
            uid: firebaseUser.uid,
            username: 'Rabin',
            displayName: 'Sir Robin (Admin)',
            email: firebaseUser.email,
            role: 'admin',
          });
          setAdminFirestoreAuthorized(false);
          setStudentProfile(null);
          return;
        }

        setRole(null);
        setStudentProfile(null);
        setAdminRecord(null);
        setAdminFirestoreAuthorized(false);
      } catch (error) {
        const msg = error instanceof Error ? error.message : 'Unable to verify account role.';
        setAuthError(msg);
        setRole(null);
        setStudentProfile(null);
        setAdminRecord(null);
        setAdminFirestoreAuthorized(false);
      } finally {
        inFlightProfileLoad.current.delete(firebaseUser.uid);
      }
    })();

    inFlightProfileLoad.current.set(firebaseUser.uid, task);
    return task;
  }, []);

  useEffect(() => {
    void getRedirectResult(auth).catch((error) => {
      const msg = error instanceof Error ? error.message : 'Google redirect sign-in failed.';
      setAuthError(msg);
    });

    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      await loadUserRoleAndProfile(firebaseUser);
      setAuthReady(true);
    });
    return () => unsub();
  }, [loadUserRoleAndProfile]);

  const refreshProfile = useCallback(async () => {
    await loadUserRoleAndProfile(auth.currentUser);
  }, [loadUserRoleAndProfile]);

  const loginStudentWithId = useCallback(async (studentId: string, password: string) => {
    const cleanId = studentId.trim().toUpperCase();
    const cleanPassword = password.trim();
    if (!cleanId || !cleanPassword) {
      throw new Error('Please enter both Student ID and Password.');
    }

    // Server-side sliding-window brute-force guard
    try {
      const preflight = await fetch('/api/auth/student-login-preflight', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentId: cleanId }),
      });
      if (preflight.status === 429) {
        const data = (await preflight.json()) as { message?: string };
        throw new Error(data.message || 'Too many failed login attempts. Please wait a few minutes.');
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes('Too many failed')) {
        throw err;
      }
    }

    const verified = await verifyStudentPortalCredentials(cleanId, cleanPassword);

    void fetch('/api/auth/student-login-result', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ studentId: cleanId, success: Boolean(verified) }),
    }).catch(() => {});

    if (!verified) {
      throw new Error('Invalid Student ID or password. Please verify your credentials with the academy.');
    }
    if (verified.profile.status === 'inactive') {
      throw new Error('This student account is currently inactive. Contact the academy office.');
    }

    if (auth.currentUser) {
      await signOut(auth);
      setUser(null);
    }

    activePortalKeyRef.current = verified.portalKey;
    setRole('student');
    setStudentProfile(verified.profile);
    setAdminRecord(null);
    setAdminFirestoreAuthorized(false);

    // Persist session via signed HttpOnly cookie so page reload keeps student logged in
    void fetch('/api/auth/student-session', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({ portalKey: verified.portalKey }),
    }).catch(() => {});
  }, []);

  const loginWithGoogle = useCallback(async () => {
    setAuthError(null);
    const result = await signInWithPopup(auth, googleProvider);
    await loadUserRoleAndProfile(result.user);
    return result.user;
  }, [loadUserRoleAndProfile]);

  const loginWithGoogleRedirect = useCallback(async () => {
    setAuthError(null);
    await signInWithRedirect(auth, googleProvider);
  }, []);

  const loginStudentWithGoogle = useCallback(async () => {
    const result = await signInWithPopup(auth, googleProvider);
    await loadUserRoleAndProfile(result.user);
    return result.user;
  }, [loadUserRoleAndProfile]);

  const claimStudentWithCode = useCallback(
    async (studentId: string, activationCode: string) => {
      if (!auth.currentUser) {
        throw new Error('Please sign in with Google first.');
      }
      await claimStudentInviteByCode(auth.currentUser, studentId, activationCode);
      await loadUserRoleAndProfile(auth.currentUser);
    },
    [loadUserRoleAndProfile]
  );

  const loginAdminWithCredentials = useCallback(
    async (username: string, password: string) => {
      const response = await fetch('/api/auth/admin-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = (await response.json()) as {
        ok: boolean;
        message?: string;
        code?: string;
        authEmail?: string;
        emailAuthEnabled?: boolean;
        errorCode?: string;
      };

      if (!response.ok || !data.ok) {
        const err = new Error(data.message || 'Administrator authentication failed.') as Error & {
          code?: string;
        };
        err.code = data.code;
        throw err;
      }

      if (data.emailAuthEnabled && data.authEmail) {
        await signInWithEmailAndPassword(auth, data.authEmail, password);
        await loadUserRoleAndProfile(auth.currentUser);
      }

      return {
        emailAuthEnabled: Boolean(data.emailAuthEnabled),
        errorCode: data.errorCode,
      };
    },
    [loadUserRoleAndProfile]
  );

  const claimInitialAdmin = useCallback(
    async (username: string, password: string) => {
      const response = await fetch('/api/auth/admin-claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = (await response.json()) as {
        ok: boolean;
        message?: string;
        authEmail?: string;
        emailAuthEnabled?: boolean;
        errorCode?: string;
      };

      if (!response.ok || !data.ok) {
        throw new Error(data.message || 'Unable to claim initial administrator credentials.');
      }

      if (data.emailAuthEnabled && data.authEmail) {
        await signInWithEmailAndPassword(auth, data.authEmail, password);
        await loadUserRoleAndProfile(auth.currentUser);
      }

      return {
        emailAuthEnabled: Boolean(data.emailAuthEnabled),
        errorCode: data.errorCode,
      };
    },
    [loadUserRoleAndProfile]
  );

  const logout = useCallback(async () => {
    activePortalKeyRef.current = null;
    void fetch('/api/auth/student-logout', {
      method: 'POST',
      credentials: 'include',
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
    }).catch(() => {});
    if (auth.currentUser) {
      await signOut(auth);
    }
    setUser(null);
    setRole(null);
    setStudentProfile(null);
    setAdminRecord(null);
    setAdminFirestoreAuthorized(false);
  }, []);

  return (
      <AuthContext.Provider
      value={{
        authReady,
        user,
        role,
        studentProfile,
        adminRecord,
        adminFirestoreAuthorized,
        authError,
        loginStudentWithId,
        loginStudentWithGoogle,
        claimStudentWithCode,
        loginWithGoogle,
        loginWithGoogleRedirect,
        loginAdminWithCredentials,
        claimInitialAdmin,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
