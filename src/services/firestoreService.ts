import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, getSecondaryAuth, storage } from '../firebase/config';
import { handleFirestoreError, OperationType } from '../firebase/errorHandler';
import type {
  AdmissionRecord,
  AnnouncementRecord,
  BatchId,
  DeviceCategory,
  HomeworkRecord,
  RoutineRecord,
  SiteVisitRecord,
  StudentInviteRecord,
  StudentProfile,
  SubjectName,
} from '../types';
import {
  computeInviteDocumentId,
  computeStudentPortalKey,
  generateActivationCode,
  generateApplicationId,
  generateStudentId,
  getProgramFromBatch,
  isValidBatchId,
  normalizeCustomStudentId,
  PREDEFINED_BATCHES,
  studentIdToAuthEmail,
} from '../utils/batches';
import { getRoutineDayOrder, resolveRoutineWeekday } from '../utils/bangladeshTime';

// ---------------------------------------------------------------------------
// Predefined Batches Seeding & Sync
// ---------------------------------------------------------------------------
let batchSeedPromise: Promise<void> | null = null;

export function ensurePredefinedBatchesSeeded(): Promise<void> {
  if (batchSeedPromise) return batchSeedPromise;
  batchSeedPromise = (async () => {
    try {
      const existingSnap = await getDocs(collection(db, 'batches'));
      if (existingSnap.size >= PREDEFINED_BATCHES.length) return;

      const existingIds = new Set(existingSnap.docs.map((d) => d.id));
      const batch = writeBatch(db);
      let pendingCount = 0;

      for (const item of PREDEFINED_BATCHES) {
        if (!existingIds.has(item.id)) {
          batch.set(doc(db, 'batches', item.id), {
            id: item.id,
            program: item.program,
            year: item.year,
            label: item.label,
            description: item.description,
            updatedAt: serverTimestamp(),
          });
          pendingCount++;
        }
      }

      if (pendingCount > 0) {
        await batch.commit();
      }
    } catch (error) {
      batchSeedPromise = null;
      handleFirestoreError(error, OperationType.WRITE, 'batches');
    }
  })();
  return batchSeedPromise;
}

const adminProvisionPromises = new Map<string, Promise<void>>();

export function ensureAdminDocument(
  uid: string,
  username: string,
  displayName: string,
  email: string
): Promise<void> {
  const existing = adminProvisionPromises.get(uid);
  if (existing) return existing;

  const safeUsername = (username.trim() || 'Admin').slice(0, 64).padEnd(2, '0');
  const safeDisplayName = (displayName.trim() || 'Academy Administrator').slice(0, 100).padEnd(2, ' ');
  const safeEmail = (email.trim() || 'admin@maayerdoya.academy').slice(0, 160);

  const task = (async () => {
    const adminRef = doc(db, 'admins', uid);
    try {
      const snap = await getDoc(adminRef);
      if (!snap.exists()) {
        await setDoc(adminRef, {
          uid,
          username: safeUsername,
          displayName: safeDisplayName,
          email: safeEmail,
          role: 'admin',
          createdAt: serverTimestamp(),
        });
      }
      const userRef = doc(db, 'users', uid);
      const userSnap = await getDoc(userRef);
      if (!userSnap.exists()) {
        await setDoc(userRef, {
          uid,
          role: 'admin',
          displayName: safeDisplayName,
          email: safeEmail,
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `admins/${uid}`);
    } finally {
      adminProvisionPromises.delete(uid);
    }
  })();

  adminProvisionPromises.set(uid, task);
  return task;
}

export async function createAdminInviteByEmail(params: {
  email: string;
  username: string;
  displayName: string;
  adminUid: string;
}): Promise<string> {
  const cleanEmail = params.email.trim().toLowerCase().slice(0, 160);
  const cleanUsername = (params.username.trim() || 'CoAdmin').slice(0, 64).padEnd(2, '0');
  const cleanDisplayName = (params.displayName.trim() || 'Academy Teacher').slice(0, 100).padEnd(2, ' ');

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Please enter a valid Google email address.');
  }

  const inviteId = await computeInviteDocumentId('ADMIN-INVITE', cleanEmail);
  try {
    await setDoc(doc(db, 'adminInvites', inviteId), {
      inviteId,
      email: cleanEmail,
      username: cleanUsername,
      displayName: cleanDisplayName,
      status: 'pending',
      createdBy: params.adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return inviteId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `adminInvites/${inviteId}`);
  }
}

export async function createUsernamePasswordAdmin(params: {
  username: string;
  password: string;
  displayName: string;
}): Promise<{ uid: string; username: string; authEmail: string }> {
  const rawUsername = params.username.trim();
  if (rawUsername.length < 2 || rawUsername.length > 64 || !/^[a-zA-Z0-9._@-]+$/.test(rawUsername)) {
    throw new Error('Username must be 2–64 characters (letters, numbers, dot, underscore, or hyphen).');
  }
  const password = params.password;
  if (password.length < 6 || password.length > 128) {
    throw new Error('Password must be between 6 and 128 characters.');
  }
  const safeDisplayName = (params.displayName.trim() || rawUsername).slice(0, 100);
  if (safeDisplayName.length < 2) {
    throw new Error('Display name must be at least 2 characters.');
  }

  const lower = rawUsername.toLowerCase();
  const slug = lower.includes('@') ? lower : lower.replace(/[^a-z0-9._-]/g, '') || 'admin';
  const authEmail = lower.includes('@') ? lower : `${slug}@admin.maayerdoya.academy`;

  const secondaryAuth = getSecondaryAuth();
  let createdUid = '';

  try {
    try {
      const cred = await createUserWithEmailAndPassword(secondaryAuth, authEmail, password);
      createdUid = cred.user.uid;
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/email-already-in-use') {
        try {
          const existingCred = await signInWithEmailAndPassword(secondaryAuth, authEmail, password);
          createdUid = existingCred.user.uid;
        } catch {
          throw new Error(
            `Username "${rawUsername}" already exists with a different password. Choose another username or enter the existing password.`
          );
        }
      } else if (code === 'auth/operation-not-allowed') {
        const disabledErr = new Error(
          'Email/Password sign-in is disabled in Firebase Console. Enable Email/Password under Authentication -> Sign-in method first.'
        ) as Error & { code?: string };
        disabledErr.code = 'EMAIL_AUTH_DISABLED';
        throw disabledErr;
      } else {
        throw err;
      }
    }

    await ensureAdminDocument(createdUid, rawUsername, safeDisplayName, authEmail);
    return { uid: createdUid, username: rawUsername, authEmail };
  } finally {
    await signOut(secondaryAuth).catch(() => {});
  }
}

export async function claimMatchingAdminInviteForGoogleUser(firebaseUser: User): Promise<boolean> {
  const userEmail = (firebaseUser.email ?? '').trim().toLowerCase();
  if (!userEmail || !firebaseUser.emailVerified) return false;

  const q = query(
    collection(db, 'adminInvites'),
    where('email', '==', userEmail),
    where('status', '==', 'pending')
  );
  const snap = await getDocs(q);
  if (snap.empty) return false;

  const docSnap = snap.docs[0];
  const data = docSnap.data();
  const inviteId = docSnap.id;
  const username = String(data.username ?? 'CoAdmin').slice(0, 64).padEnd(2, '0');
  const displayName = String(data.displayName ?? firebaseUser.displayName ?? 'Academy Teacher')
    .slice(0, 100)
    .padEnd(2, ' ');

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'admins', firebaseUser.uid), {
      uid: firebaseUser.uid,
      username,
      displayName,
      email: userEmail,
      role: 'admin',
      inviteId,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', firebaseUser.uid), {
      uid: firebaseUser.uid,
      role: 'admin',
      displayName,
      email: userEmail,
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'adminInvites', inviteId), {
      status: 'claimed',
      claimedUid: firebaseUser.uid,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `admins/${firebaseUser.uid}`);
  }
}

// ---------------------------------------------------------------------------
// Public Online Admissions
// ---------------------------------------------------------------------------
export async function submitPublicAdmission(input: {
  studentName: string;
  phone: string;
  address: string;
}): Promise<{ applicationId: string; docId: string }> {
  const studentName = input.studentName.trim().slice(0, 100);
  const phone = input.phone.trim().slice(0, 24);
  const address = input.address.trim().slice(0, 300);

  if (studentName.length < 2) {
    throw new Error('Please enter a valid student name (minimum 2 characters).');
  }
  if (phone.length < 6) {
    throw new Error('Please enter a valid phone number.');
  }
  if (address.length < 3) {
    throw new Error('Please enter a complete address.');
  }

  const applicationId = generateApplicationId();
  const docId = `adm_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  try {
    await setDoc(doc(db, 'admissions', docId), {
      applicationId,
      studentName,
      phone,
      address,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { applicationId, docId };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `admissions/${docId}`);
  }
}

export function subscribeAdmissions(
  onData: (items: AdmissionRecord[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'admissions'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const records: AdmissionRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          applicationId: String(data.applicationId ?? ''),
          studentName: String(data.studentName ?? ''),
          phone: String(data.phone ?? ''),
          address: String(data.address ?? ''),
          status: (data.status as AdmissionRecord['status']) ?? 'pending',
          assignedBatchId: data.assignedBatchId as BatchId | undefined,
          assignedStudentId: data.assignedStudentId as string | undefined,
          createdUid: data.createdUid as string | undefined,
          reviewedBy: data.reviewedBy as string | undefined,
          createdAt: data.createdAt,
          updatedAt: data.updatedAt,
        };
      });
      onData(records);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'admissions');
      } catch (e) {
        onError(e as Error);
      }
    }
  );
}

export async function rejectAdmission(admissionDocId: string, adminUid: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'admissions', admissionDocId), {
      status: 'rejected',
      reviewedBy: adminUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `admissions/${admissionDocId}`);
  }
}

export async function deleteAdmission(admissionDocId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'admissions', admissionDocId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `admissions/${admissionDocId}`);
  }
}

// ---------------------------------------------------------------------------
// Student Provisioning (Student ID + Password) & Student Management
// ---------------------------------------------------------------------------
function validatePortalPassword(password: string): string {
  const clean = password.trim();
  if (clean.length < 6 || clean.length > 128) {
    throw new Error('Student portal password must be between 6 and 128 characters.');
  }
  return clean;
}

export async function approveAdmissionAndCreateStudent(params: {
  admission: AdmissionRecord;
  batchId: BatchId;
  password: string;
  adminUid: string;
}): Promise<{ studentId: string; password: string; portalKey: string }> {
  const { admission, batchId, password, adminUid } = params;
  if (!isValidBatchId(batchId)) {
    throw new Error('Invalid batch selected.');
  }
  const cleanName = admission.studentName.trim().slice(0, 100);
  const cleanPhone = admission.phone.trim().slice(0, 24);
  const cleanAddress = admission.address.trim().slice(0, 300);
  if (cleanName.length < 2 || cleanPhone.length < 6 || cleanAddress.length < 3) {
    throw new Error('Applicant name, phone, or address is shorter than required.');
  }
  const cleanPassword = validatePortalPassword(password);

  const studentId = generateStudentId(batchId);
  const portalKey = await computeStudentPortalKey(studentId, cleanPassword);
  const program = getProgramFromBatch(batchId);
  const authEmail = studentIdToAuthEmail(studentId);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'students', studentId), {
      uid: studentId,
      studentId,
      name: cleanName,
      phone: cleanPhone,
      address: cleanAddress,
      batchId,
      program,
      authEmail,
      status: 'active',
      portalKey,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'studentPortals', portalKey), {
      portalKey,
      studentId,
      name: cleanName,
      batchId,
      program,
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'admissions', admission.id), {
      status: 'approved',
      assignedBatchId: batchId,
      assignedStudentId: studentId,
      createdUid: studentId,
      reviewedBy: adminUid,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return { studentId, password: cleanPassword, portalKey };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `students/${studentId}`);
  }
}

export async function createStudentManually(params: {
  name: string;
  phone: string;
  address: string;
  batchId: BatchId;
  password: string;
  customStudentId?: string;
}): Promise<{ studentId: string; password: string; portalKey: string }> {
  const { name, phone, address, batchId, password, customStudentId } = params;
  if (!isValidBatchId(batchId)) throw new Error('Invalid predefined batch ID.');

  const cleanName = name.trim().slice(0, 100);
  const cleanPhone = phone.trim().slice(0, 24);
  const cleanAddress = address.trim().slice(0, 300);

  if (cleanName.length < 2) {
    throw new Error('Student name must be at least 2 characters.');
  }
  if (cleanPhone.length < 6) {
    throw new Error('Phone number must be at least 6 characters.');
  }
  if (cleanAddress.length < 3) {
    throw new Error('Address must be at least 3 characters.');
  }
  const cleanPassword = validatePortalPassword(password);

  const hasCustomId = Boolean(customStudentId?.trim());
  let studentId = hasCustomId
    ? normalizeCustomStudentId(customStudentId!)
    : generateStudentId(batchId);

  const existingSnap = await getDoc(doc(db, 'students', studentId));
  if (existingSnap.exists()) {
    if (hasCustomId) {
      throw new Error(`Student ID "${studentId}" already exists. Please choose a different ID.`);
    }
    studentId = generateStudentId(batchId);
  }

  const portalKey = await computeStudentPortalKey(studentId, cleanPassword);
  const program = getProgramFromBatch(batchId);
  const authEmail = studentIdToAuthEmail(studentId);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'students', studentId), {
      uid: studentId,
      studentId,
      name: cleanName,
      phone: cleanPhone,
      address: cleanAddress,
      batchId,
      program,
      authEmail,
      status: 'active',
      portalKey,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'studentPortals', portalKey), {
      portalKey,
      studentId,
      name: cleanName,
      batchId,
      program,
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return { studentId, password: cleanPassword, portalKey };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `students/${studentId}`);
  }
}

export async function fetchStudentPortalByKey(
  portalKey: string
): Promise<StudentProfile | null> {
  if (!/^[a-f0-9]{64}$/.test(portalKey)) return null;
  const snap = await getDoc(doc(db, 'studentPortals', portalKey));
  if (!snap.exists()) return null;
  const data = snap.data();
  const studentId = String(data.studentId ?? '');
  return {
    uid: studentId,
    studentId,
    name: String(data.name ?? ''),
    phone: '',
    address: '',
    batchId: data.batchId as BatchId,
    program: data.program as StudentProfile['program'],
    authEmail: '',
    status: (data.status as StudentProfile['status']) ?? 'active',
    portalKey,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
}

export async function verifyStudentPortalCredentials(
  studentIdInput: string,
  passwordInput: string
): Promise<{ portalKey: string; profile: StudentProfile } | null> {
  const cleanId = studentIdInput.trim().toUpperCase();
  const cleanPassword = passwordInput.trim();
  if (!cleanId || !cleanPassword) return null;

  const portalKey = await computeStudentPortalKey(cleanId, cleanPassword);
  const profile = await fetchStudentPortalByKey(portalKey);
  if (!profile) return null;
  return { portalKey, profile };
}

function normalizeOptionalStudentEmail(email?: string): string {
  const clean = (email ?? '').trim().toLowerCase().slice(0, 160);
  if (!clean) return '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
    throw new Error('Please enter a valid Google email address or leave it blank.');
  }
  return clean;
}

export async function createStudentInviteManually(params: {
  name: string;
  phone: string;
  address: string;
  batchId: BatchId;
  studentEmail?: string;
  adminUid: string;
}): Promise<{ studentId: string; activationCode: string; inviteId: string; linkedEmail: string }> {
  const { name, phone, address, batchId, studentEmail, adminUid } = params;
  if (!isValidBatchId(batchId)) throw new Error('Invalid predefined batch ID.');

  const cleanName = name.trim().slice(0, 100);
  const cleanPhone = phone.trim().slice(0, 24);
  const cleanAddress = address.trim().slice(0, 300);

  if (cleanName.length < 2) {
    throw new Error('Student name must be at least 2 characters.');
  }
  if (cleanPhone.length < 6) {
    throw new Error('Phone number must be at least 6 characters.');
  }
  if (cleanAddress.length < 3) {
    throw new Error('Address must be at least 3 characters.');
  }

  const linkedEmail = normalizeOptionalStudentEmail(studentEmail);
  const studentId = generateStudentId(batchId);
  const activationCode = generateActivationCode();
  const inviteId = await computeInviteDocumentId(studentId, activationCode);
  const program = getProgramFromBatch(batchId);

  try {
    await setDoc(doc(db, 'studentInvites', inviteId), {
      inviteId,
      studentId,
      activationCode,
      name: cleanName,
      phone: cleanPhone,
      address: cleanAddress,
      batchId,
      program,
      linkedEmail,
      status: 'pending',
      createdBy: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { studentId, activationCode, inviteId, linkedEmail };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `studentInvites/${inviteId}`);
  }
}

export function subscribeStudentInvites(
  onData: (items: StudentInviteRecord[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'studentInvites'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: StudentInviteRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          inviteId: d.id,
          studentId: String(data.studentId ?? ''),
          activationCode: String(data.activationCode ?? ''),
          name: String(data.name ?? ''),
          phone: String(data.phone ?? ''),
          address: String(data.address ?? ''),
          batchId: data.batchId as BatchId,
          program: data.program as StudentInviteRecord['program'],
          linkedEmail: String(data.linkedEmail ?? ''),
          status: (data.status as StudentInviteRecord['status']) ?? 'pending',
          claimedUid: data.claimedUid as string | undefined,
          claimedEmail: data.claimedEmail as string | undefined,
          createdBy: String(data.createdBy ?? ''),
          createdAt: data.createdAt,
          updatedAt: data.updatedAt,
        };
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'studentInvites');
      } catch (e) {
        onError(e as Error);
      }
    }
  );
}

export async function updateStudentInviteByAdmin(
  inviteId: string,
  updates: {
    name: string;
    phone: string;
    address: string;
    batchId: BatchId;
    linkedEmail?: string;
  }
): Promise<void> {
  if (!isValidBatchId(updates.batchId)) throw new Error('Invalid batch selected.');
  const cleanName = updates.name.trim().slice(0, 100);
  const cleanPhone = updates.phone.trim().slice(0, 24);
  const cleanAddress = updates.address.trim().slice(0, 300);
  const linkedEmail = normalizeOptionalStudentEmail(updates.linkedEmail);
  if (cleanName.length < 2 || cleanPhone.length < 6 || cleanAddress.length < 3) {
    throw new Error('Student name, phone, or address is shorter than required.');
  }
  const program = getProgramFromBatch(updates.batchId);
  try {
    await updateDoc(doc(db, 'studentInvites', inviteId), {
      name: cleanName,
      phone: cleanPhone,
      address: cleanAddress,
      batchId: updates.batchId,
      program,
      linkedEmail,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `studentInvites/${inviteId}`);
  }
}

export async function deleteStudentInviteByAdmin(inviteId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'studentInvites', inviteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `studentInvites/${inviteId}`);
  }
}

async function commitAtomicInviteClaim(
  firebaseUser: User,
  inviteId: string,
  inviteData: StudentInviteRecord
): Promise<void> {
  const userEmail = (firebaseUser.email ?? '').trim().toLowerCase();
  if (!userEmail || !firebaseUser.emailVerified) {
    throw new Error('A verified Google email address is required to activate a student account.');
  }
  if (inviteData.status !== 'pending') {
    throw new Error('This student activation record has already been claimed.');
  }
  if (inviteData.linkedEmail && inviteData.linkedEmail !== userEmail) {
    throw new Error(
      `This Student ID is linked to ${inviteData.linkedEmail}. Sign in with that Google account.`
    );
  }

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'students', firebaseUser.uid), {
      uid: firebaseUser.uid,
      studentId: inviteData.studentId,
      name: inviteData.name,
      phone: inviteData.phone,
      address: inviteData.address,
      batchId: inviteData.batchId,
      program: inviteData.program,
      authEmail: userEmail,
      status: 'active',
      inviteId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', firebaseUser.uid), {
      uid: firebaseUser.uid,
      role: 'student',
      displayName: inviteData.name,
      email: userEmail,
      studentId: inviteData.studentId,
      batchId: inviteData.batchId,
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'studentInvites', inviteId), {
      status: 'claimed',
      claimedUid: firebaseUser.uid,
      claimedEmail: userEmail,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `students/${firebaseUser.uid}`);
  }
}

export async function claimMatchingEmailInviteForGoogleUser(firebaseUser: User): Promise<boolean> {
  const userEmail = (firebaseUser.email ?? '').trim().toLowerCase();
  if (!userEmail || !firebaseUser.emailVerified) return false;

  const q = query(
    collection(db, 'studentInvites'),
    where('linkedEmail', '==', userEmail),
    where('status', '==', 'pending')
  );
  const snap = await getDocs(q);
  if (snap.empty) return false;

  const docSnap = snap.docs[0];
  const data = docSnap.data();
  const invite: StudentInviteRecord = {
    inviteId: docSnap.id,
    studentId: String(data.studentId ?? ''),
    activationCode: String(data.activationCode ?? ''),
    name: String(data.name ?? ''),
    phone: String(data.phone ?? ''),
    address: String(data.address ?? ''),
    batchId: data.batchId as BatchId,
    program: data.program as StudentInviteRecord['program'],
    linkedEmail: String(data.linkedEmail ?? ''),
    status: (data.status as StudentInviteRecord['status']) ?? 'pending',
    createdBy: String(data.createdBy ?? ''),
  };

  await commitAtomicInviteClaim(firebaseUser, docSnap.id, invite);
  return true;
}

export async function claimStudentInviteByCode(
  firebaseUser: User,
  studentIdInput: string,
  activationCodeInput: string
): Promise<StudentInviteRecord> {
  const cleanStudentId = studentIdInput.trim().toUpperCase();
  const cleanCode = activationCodeInput.trim().toUpperCase();
  if (cleanStudentId.length < 4 || cleanCode.length < 4) {
    throw new Error('Please enter both your Student ID and Activation Code.');
  }

  const inviteId = await computeInviteDocumentId(cleanStudentId, cleanCode);
  let docSnap;
  try {
    docSnap = await getDoc(doc(db, 'studentInvites', inviteId));
  } catch {
    throw new Error(
      'Unable to verify that Student ID and Activation Code. Check your details or Google account.'
    );
  }

  if (!docSnap.exists()) {
    throw new Error('Invalid Student ID or Activation Code. Please double-check with the academy.');
  }

  const data = docSnap.data();
  const invite: StudentInviteRecord = {
    inviteId: docSnap.id,
    studentId: String(data.studentId ?? ''),
    activationCode: String(data.activationCode ?? ''),
    name: String(data.name ?? ''),
    phone: String(data.phone ?? ''),
    address: String(data.address ?? ''),
    batchId: data.batchId as BatchId,
    program: data.program as StudentInviteRecord['program'],
    linkedEmail: String(data.linkedEmail ?? ''),
    status: (data.status as StudentInviteRecord['status']) ?? 'pending',
    createdBy: String(data.createdBy ?? ''),
  };

  await commitAtomicInviteClaim(firebaseUser, docSnap.id, invite);
  return invite;
}

export async function updateStudentProfileByAdmin(
  uid: string,
  updates: {
    name: string;
    phone: string;
    address: string;
    batchId: BatchId;
    status: 'active' | 'inactive';
    newPassword?: string;
  }
): Promise<{ resetPassword?: string }> {
  if (!isValidBatchId(updates.batchId)) throw new Error('Invalid batch selected.');
  const cleanName = updates.name.trim().slice(0, 100);
  const cleanPhone = updates.phone.trim().slice(0, 24);
  const cleanAddress = updates.address.trim().slice(0, 300);
  const program = getProgramFromBatch(updates.batchId);

  const trimmedNewPassword = updates.newPassword?.trim() ?? '';
  if (trimmedNewPassword.length > 0 && (trimmedNewPassword.length < 6 || trimmedNewPassword.length > 128)) {
    throw new Error('New password must be between 6 and 128 characters.');
  }

  try {
    const studentSnap = await getDoc(doc(db, 'students', uid));
    if (!studentSnap.exists()) {
      throw new Error('Student record not found.');
    }
    const existingData = studentSnap.data();
    const studentId = String(existingData.studentId ?? uid);
    const oldPortalKey =
      typeof existingData.portalKey === 'string' && /^[a-f0-9]{64}$/.test(existingData.portalKey)
        ? existingData.portalKey
        : null;
    const userSnap = await getDoc(doc(db, 'users', uid));

    const batch = writeBatch(db);
    let newPortalKey: string | null = null;

    if (trimmedNewPassword.length >= 6) {
      newPortalKey = await computeStudentPortalKey(studentId, trimmedNewPassword);
      if (oldPortalKey && oldPortalKey !== newPortalKey) {
        batch.delete(doc(db, 'studentPortals', oldPortalKey));
      }
      batch.set(doc(db, 'studentPortals', newPortalKey), {
        portalKey: newPortalKey,
        studentId,
        name: cleanName,
        batchId: updates.batchId,
        program,
        status: updates.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (oldPortalKey) {
      const portalSnap = await getDoc(doc(db, 'studentPortals', oldPortalKey));
      if (portalSnap.exists()) {
        batch.update(doc(db, 'studentPortals', oldPortalKey), {
          name: cleanName,
          batchId: updates.batchId,
          program,
          status: updates.status,
          updatedAt: serverTimestamp(),
        });
      }
    }

    const studentUpdatePayload: Record<string, unknown> = {
      name: cleanName,
      phone: cleanPhone,
      address: cleanAddress,
      batchId: updates.batchId,
      program,
      status: updates.status,
      updatedAt: serverTimestamp(),
    };
    if (newPortalKey) {
      studentUpdatePayload.portalKey = newPortalKey;
    }
    batch.update(doc(db, 'students', uid), studentUpdatePayload);

    if (userSnap.exists()) {
      batch.update(doc(db, 'users', uid), {
        displayName: cleanName,
        batchId: updates.batchId,
        status: updates.status,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return trimmedNewPassword ? { resetPassword: trimmedNewPassword } : {};
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `students/${uid}`);
  }
}

export async function deleteStudentByAdmin(uid: string): Promise<void> {
  try {
    const studentSnap = await getDoc(doc(db, 'students', uid));
    const userSnap = await getDoc(doc(db, 'users', uid));
    const portalKey =
      studentSnap.exists() && typeof studentSnap.data().portalKey === 'string'
        ? (studentSnap.data().portalKey as string)
        : null;

    const batch = writeBatch(db);
    batch.delete(doc(db, 'students', uid));
    if (portalKey && /^[a-f0-9]{64}$/.test(portalKey)) {
      batch.delete(doc(db, 'studentPortals', portalKey));
    }
    if (userSnap.exists()) {
      batch.delete(doc(db, 'users', uid));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `students/${uid}`);
  }
}

export function subscribeAllStudents(
  onData: (items: StudentProfile[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'students'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: StudentProfile[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          uid: d.id,
          studentId: String(data.studentId ?? ''),
          name: String(data.name ?? ''),
          phone: String(data.phone ?? ''),
          address: String(data.address ?? ''),
          batchId: data.batchId as BatchId,
          program: data.program as StudentProfile['program'],
          authEmail: String(data.authEmail ?? ''),
          status: (data.status as StudentProfile['status']) ?? 'active',
          portalKey: data.portalKey as string | undefined,
          createdAt: data.createdAt,
          updatedAt: data.updatedAt,
        };
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'students');
      } catch (e) {
        onError(e as Error);
      }
    }
  );
}

// ---------------------------------------------------------------------------
// Class Routines
// ---------------------------------------------------------------------------
export function subscribeAdminRoutines(
  onData: (items: RoutineRecord[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'routines'), orderBy('classDate', 'asc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: RoutineRecord[] = snapshot.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            batchId: data.batchId as BatchId,
            subject: data.subject as SubjectName,
            classDate: String(data.classDate ?? ''),
            startTime: String(data.startTime ?? ''),
            endTime: String(data.endTime ?? ''),
            teacherName: String(data.teacherName ?? ''),
            instructions: String(data.instructions ?? ''),
            published: Boolean(data.published),
            createdBy: String(data.createdBy ?? ''),
            createdAt: data.createdAt,
            updatedAt: data.updatedAt,
          };
        })
        .sort(
          (a, b) =>
            getRoutineDayOrder(a.classDate) - getRoutineDayOrder(b.classDate) ||
            a.startTime.localeCompare(b.startTime)
        );
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'routines');
      } catch (e) {
        onError(e as Error);
      }
    }
  );
}

export function subscribeStudentRoutines(
  batchId: BatchId,
  onData: (items: RoutineRecord[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'routines'),
    where('batchId', '==', batchId),
    where('published', '==', true)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: RoutineRecord[] = snapshot.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            batchId: data.batchId as BatchId,
            subject: data.subject as SubjectName,
            classDate: String(data.classDate ?? ''),
            startTime: String(data.startTime ?? ''),
            endTime: String(data.endTime ?? ''),
            teacherName: String(data.teacherName ?? ''),
            instructions: String(data.instructions ?? ''),
            published: Boolean(data.published),
            createdBy: String(data.createdBy ?? ''),
            createdAt: data.createdAt,
            updatedAt: data.updatedAt,
          };
        })
        .sort(
          (a, b) =>
            getRoutineDayOrder(a.classDate) - getRoutineDayOrder(b.classDate) ||
            a.startTime.localeCompare(b.startTime)
        );
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'routines');
      } catch (e) {
        onError(e as Error);
      }
    }
  );
}

export async function createRoutine(input: {
  batchId: BatchId;
  subject: SubjectName;
  classDate: string;
  startTime: string;
  endTime: string;
  teacherName: string;
  instructions: string;
  published: boolean;
  createdBy: string;
}): Promise<string> {
  if (!isValidBatchId(input.batchId)) throw new Error('Invalid batch selected.');
  const normalizedDay = resolveRoutineWeekday(input.classDate);
  try {
    const refDoc = await addDoc(collection(db, 'routines'), {
      batchId: input.batchId,
      subject: input.subject,
      classDate: normalizedDay,
      startTime: input.startTime.trim().slice(0, 16),
      endTime: input.endTime.trim().slice(0, 16),
      teacherName: input.teacherName.trim().slice(0, 100),
      instructions: input.instructions.trim().slice(0, 1000),
      published: input.published,
      createdBy: input.createdBy,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return refDoc.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'routines');
  }
}

export async function updateRoutine(
  routineId: string,
  input: {
    batchId: BatchId;
    subject: SubjectName;
    classDate: string;
    startTime: string;
    endTime: string;
    teacherName: string;
    instructions: string;
    published: boolean;
  }
): Promise<void> {
  if (!isValidBatchId(input.batchId)) throw new Error('Invalid batch selected.');
  const normalizedDay = resolveRoutineWeekday(input.classDate);
  try {
    await updateDoc(doc(db, 'routines', routineId), {
      batchId: input.batchId,
      subject: input.subject,
      classDate: normalizedDay,
      startTime: input.startTime.trim().slice(0, 16),
      endTime: input.endTime.trim().slice(0, 16),
      teacherName: input.teacherName.trim().slice(0, 100),
      instructions: input.instructions.trim().slice(0, 1000),
      published: input.published,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `routines/${routineId}`);
  }
}

export async function deleteRoutine(routineId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'routines', routineId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `routines/${routineId}`);
  }
}

// ---------------------------------------------------------------------------
// PDF Homework Management (Cloud Firestore Binary Chunks + Streaming Endpoint)
// ---------------------------------------------------------------------------
const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10 MB
const PDF_CHUNK_RAW_BYTES = 500 * 1024; // ~683 KB base64 per chunk (< 750 KB rule limit)
const FIRESTORE_PDF_PREFIX = 'firestore://homeworkFiles/';

function uint8ToBase64(bytes: Uint8Array): string {
  const sliceSize = 8192;
  let binary = '';
  for (let i = 0; i < bytes.length; i += sliceSize) {
    const slice = bytes.subarray(i, Math.min(i + sliceSize, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function base64ToUint8(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function extractFirestorePdfFileId(pdfStoragePath: string): string | null {
  if (!pdfStoragePath.startsWith(FIRESTORE_PDF_PREFIX)) return null;
  const id = pdfStoragePath.slice(FIRESTORE_PDF_PREFIX.length).trim();
  return /^[a-zA-Z0-9_-]{4,128}$/.test(id) ? id : null;
}

export function validatePdfFile(file: File): void {
  if (file.size <= 0 || file.size > MAX_PDF_BYTES) {
    throw new Error('PDF file size must be between 1 byte and 10 MB.');
  }
  const lowerType = (file.type || '').toLowerCase();
  const isPdfType =
    lowerType === 'application/pdf' ||
    lowerType === 'application/x-pdf' ||
    file.name.toLowerCase().endsWith('.pdf');
  if (!isPdfType) {
    throw new Error('Only PDF files (.pdf) are permitted for homework uploads.');
  }
}

export async function validatePdfFileAsync(file: File): Promise<void> {
  if (file.size <= 0 || file.size > MAX_PDF_BYTES) {
    throw new Error('PDF file size must be between 1 byte and 10 MB.');
  }
  const lowerType = (file.type || '').toLowerCase();
  if (
    lowerType === 'application/pdf' ||
    lowerType === 'application/x-pdf' ||
    file.name.toLowerCase().endsWith('.pdf')
  ) {
    return;
  }
  // Mobile file pickers occasionally omit MIME/extension; inspect PDF magic header
  const headerText = await file.slice(0, 5).text();
  if (headerText === '%PDF-') {
    return;
  }
  throw new Error('Only valid PDF files (.pdf) are permitted for homework uploads.');
}

async function deleteFirestorePdfFile(fileId: string): Promise<void> {
  try {
    const metaSnap = await getDoc(doc(db, 'homeworkFiles', fileId));
    const chunkCount = metaSnap.exists() ? Number(metaSnap.data().chunkCount ?? 0) : 0;
    const batch = writeBatch(db);
    for (let i = 0; i < Math.min(chunkCount, 32); i++) {
      batch.delete(doc(db, 'homeworkFiles', fileId, 'chunks', `chunk_${i}`));
    }
    batch.delete(doc(db, 'homeworkFiles', fileId));
    await batch.commit();
  } catch {
    // Ignore cleanup failures if already removed
  }
}

export async function getFirestoreHomeworkPdfBlobUrl(pdfStoragePath: string): Promise<string> {
  const fileId = extractFirestorePdfFileId(pdfStoragePath);
  if (!fileId) {
    throw new Error('Invalid Firestore PDF path.');
  }
  const metaSnap = await getDoc(doc(db, 'homeworkFiles', fileId));
  if (!metaSnap.exists()) {
    throw new Error('PDF file data not found in database.');
  }
  const chunkCount = Number(metaSnap.data().chunkCount ?? 0);
  if (!Number.isInteger(chunkCount) || chunkCount < 1 || chunkCount > 32) {
    throw new Error('Invalid PDF chunk metadata.');
  }

  const chunkParts: BlobPart[] = [];
  for (let i = 0; i < chunkCount; i++) {
    const chunkSnap = await getDoc(doc(db, 'homeworkFiles', fileId, 'chunks', `chunk_${i}`));
    if (!chunkSnap.exists()) {
      throw new Error(`Missing PDF chunk ${i + 1}.`);
    }
    const base64 = String(chunkSnap.data().data ?? '');
    chunkParts.push(new Uint8Array(base64ToUint8(base64)));
  }

  const blob = new Blob(chunkParts, { type: 'application/pdf' });
  return URL.createObjectURL(blob);
}

export async function uploadHomeworkPdf(
  batchId: BatchId,
  file: File,
  options?: {
    published?: boolean;
    createdBy?: string;
    onProgress?: (percent: number) => void;
  }
): Promise<{ pdfUrl: string; pdfStoragePath: string; pdfFileName: string; pdfFileSize: number }> {
  if (!isValidBatchId(batchId)) throw new Error('Invalid batch selected.');
  await validatePdfFileAsync(file);

  const createdBy = (options?.createdBy || 'admin').slice(0, 128);
  const published = options?.published ?? true;
  const rawName = (file.name || 'homework.pdf').trim();
  const safeDisplayName = (rawName.toLowerCase().endsWith('.pdf') ? rawName : `${rawName}.pdf`).slice(0, 255);

  const bytes = new Uint8Array(await file.arrayBuffer());
  const chunkCount = Math.max(1, Math.ceil(bytes.byteLength / PDF_CHUNK_RAW_BYTES));
  if (chunkCount > 32) {
    throw new Error('PDF file exceeds maximum chunk limit (10 MB).');
  }

  const fileId = `hwf_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const CHUNKS_PER_BATCH = 4;

  try {
    options?.onProgress?.(5);

    for (let start = 0; start < chunkCount; start += CHUNKS_PER_BATCH) {
      const end = Math.min(start + CHUNKS_PER_BATCH, chunkCount);
      const batch = writeBatch(db);

      if (start === 0) {
        batch.set(doc(db, 'homeworkFiles', fileId), {
          fileId,
          batchId,
          fileName: safeDisplayName,
          mimeType: 'application/pdf',
          fileSize: bytes.byteLength,
          chunkCount,
          published,
          createdBy,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      for (let idx = start; idx < end; idx++) {
        const chunkBytes = bytes.subarray(
          idx * PDF_CHUNK_RAW_BYTES,
          Math.min((idx + 1) * PDF_CHUNK_RAW_BYTES, bytes.byteLength)
        );
        const encoded = uint8ToBase64(chunkBytes);
        batch.set(doc(db, 'homeworkFiles', fileId, 'chunks', `chunk_${idx}`), {
          fileId,
          index: idx,
          data: encoded,
        });
      }

      await batch.commit();
      options?.onProgress?.(Math.min(95, Math.round((end / chunkCount) * 90) + 5));
    }

    return {
      pdfUrl: `/api/homework/file/${fileId}`,
      pdfStoragePath: `${FIRESTORE_PDF_PREFIX}${fileId}`,
      pdfFileName: safeDisplayName,
      pdfFileSize: bytes.byteLength,
    };
  } catch (error) {
    await deleteFirestorePdfFile(fileId);
    handleFirestoreError(error, OperationType.WRITE, `homeworkFiles/${fileId}`);
  }
}

export function subscribeAdminHomework(
  onData: (items: HomeworkRecord[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'homework'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: HomeworkRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title ?? ''),
          batchId: data.batchId as BatchId,
          subject: data.subject as SubjectName,
          instructions: String(data.instructions ?? ''),
          publishDate: String(data.publishDate ?? ''),
          deadline: String(data.deadline ?? ''),
          pdfUrl: String(data.pdfUrl ?? ''),
          pdfStoragePath: String(data.pdfStoragePath ?? ''),
          pdfFileName: String(data.pdfFileName ?? ''),
          pdfFileSize: Number(data.pdfFileSize ?? 0),
          published: Boolean(data.published),
          createdBy: String(data.createdBy ?? ''),
          createdAt: data.createdAt,
          updatedAt: data.updatedAt,
        };
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'homework');
      } catch (e) {
        onError(e as Error);
      }
    }
  );
}

export function subscribeStudentHomework(
  batchId: BatchId,
  onData: (items: HomeworkRecord[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'homework'),
    where('batchId', '==', batchId),
    where('published', '==', true)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: HomeworkRecord[] = snapshot.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: String(data.title ?? ''),
            batchId: data.batchId as BatchId,
            subject: data.subject as SubjectName,
            instructions: String(data.instructions ?? ''),
            publishDate: String(data.publishDate ?? ''),
            deadline: String(data.deadline ?? ''),
            pdfUrl: String(data.pdfUrl ?? ''),
            pdfStoragePath: String(data.pdfStoragePath ?? ''),
            pdfFileName: String(data.pdfFileName ?? ''),
            pdfFileSize: Number(data.pdfFileSize ?? 0),
            published: Boolean(data.published),
            createdBy: String(data.createdBy ?? ''),
            createdAt: data.createdAt,
            updatedAt: data.updatedAt,
          };
        })
        .sort((a, b) => b.publishDate.localeCompare(a.publishDate));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'homework');
      } catch (e) {
        onError(e as Error);
      }
    }
  );
}

export async function createHomework(input: {
  title: string;
  batchId: BatchId;
  subject: SubjectName;
  instructions: string;
  publishDate: string;
  deadline: string;
  file: File;
  published: boolean;
  createdBy: string;
  onProgress?: (percent: number) => void;
}): Promise<string> {
  if (!isValidBatchId(input.batchId)) throw new Error('Invalid batch selected.');
  const uploaded = await uploadHomeworkPdf(input.batchId, input.file, {
    published: input.published,
    createdBy: input.createdBy,
    onProgress: input.onProgress,
  });

  try {
    const docRef = await addDoc(collection(db, 'homework'), {
      title: input.title.trim().slice(0, 160),
      batchId: input.batchId,
      subject: input.subject,
      instructions: input.instructions.trim().slice(0, 2000),
      publishDate: input.publishDate.trim().slice(0, 32),
      deadline: input.deadline.trim().slice(0, 32),
      pdfUrl: uploaded.pdfUrl,
      pdfStoragePath: uploaded.pdfStoragePath,
      pdfFileName: uploaded.pdfFileName,
      pdfFileSize: uploaded.pdfFileSize,
      published: input.published,
      createdBy: input.createdBy,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    input.onProgress?.(100);
    return docRef.id;
  } catch (error) {
    const uploadedFileId = extractFirestorePdfFileId(uploaded.pdfStoragePath);
    if (uploadedFileId) {
      await deleteFirestorePdfFile(uploadedFileId);
    }
    handleFirestoreError(error, OperationType.CREATE, 'homework');
  }
}

export async function updateHomework(
  homeworkId: string,
  input: {
    title: string;
    batchId: BatchId;
    subject: SubjectName;
    instructions: string;
    publishDate: string;
    deadline: string;
    published: boolean;
    createdBy?: string;
    existingPdf: {
      pdfUrl: string;
      pdfStoragePath: string;
      pdfFileName: string;
      pdfFileSize: number;
    };
    newFile?: File | null;
    onProgress?: (percent: number) => void;
  }
): Promise<void> {
  if (!isValidBatchId(input.batchId)) throw new Error('Invalid batch selected.');
  let pdfMeta = input.existingPdf;

  if (input.newFile) {
    pdfMeta = await uploadHomeworkPdf(input.batchId, input.newFile, {
      published: input.published,
      createdBy: input.createdBy || 'admin',
      onProgress: input.onProgress,
    });
    const oldFileId = extractFirestorePdfFileId(input.existingPdf.pdfStoragePath);
    if (oldFileId) {
      await deleteFirestorePdfFile(oldFileId);
    } else if (input.existingPdf.pdfStoragePath) {
      try {
        await deleteObject(ref(storage, input.existingPdf.pdfStoragePath));
      } catch {
        // Ignore missing prior storage object
      }
    }
  } else {
    const existingFileId = extractFirestorePdfFileId(input.existingPdf.pdfStoragePath);
    if (existingFileId) {
      try {
        await updateDoc(doc(db, 'homeworkFiles', existingFileId), {
          batchId: input.batchId,
          published: input.published,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Non-fatal if metadata doc is legacy
      }
    }
  }

  try {
    await updateDoc(doc(db, 'homework', homeworkId), {
      title: input.title.trim().slice(0, 160),
      batchId: input.batchId,
      subject: input.subject,
      instructions: input.instructions.trim().slice(0, 2000),
      publishDate: input.publishDate.trim().slice(0, 32),
      deadline: input.deadline.trim().slice(0, 32),
      pdfUrl: pdfMeta.pdfUrl,
      pdfStoragePath: pdfMeta.pdfStoragePath,
      pdfFileName: pdfMeta.pdfFileName,
      pdfFileSize: pdfMeta.pdfFileSize,
      published: input.published,
      updatedAt: serverTimestamp(),
    });
    input.onProgress?.(100);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `homework/${homeworkId}`);
  }
}

export async function deleteHomework(hw: HomeworkRecord): Promise<void> {
  try {
    await deleteDoc(doc(db, 'homework', hw.id));
    const fileId = extractFirestorePdfFileId(hw.pdfStoragePath);
    if (fileId) {
      await deleteFirestorePdfFile(fileId);
    } else if (hw.pdfStoragePath) {
      try {
        await deleteObject(ref(storage, hw.pdfStoragePath));
      } catch {
        // Ignore if file already deleted
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `homework/${hw.id}`);
  }
}

// ---------------------------------------------------------------------------
// Notices & Announcements
// ---------------------------------------------------------------------------
export function subscribeAdminAnnouncements(
  onData: (items: AnnouncementRecord[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'announcements'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: AnnouncementRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title ?? ''),
          content: String(data.content ?? ''),
          targetType: (data.targetType as 'all' | 'batch') ?? 'all',
          targetBatchId: data.targetBatchId as BatchId | undefined,
          priority: (data.priority as 'normal' | 'important') ?? 'normal',
          published: Boolean(data.published),
          createdBy: String(data.createdBy ?? ''),
          createdAt: data.createdAt,
          updatedAt: data.updatedAt,
        };
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'announcements');
      } catch (e) {
        onError(e as Error);
      }
    }
  );
}

export function subscribeStudentAnnouncements(
  batchId: BatchId,
  onData: (items: AnnouncementRecord[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const qAll = query(
    collection(db, 'announcements'),
    where('published', '==', true),
    where('targetType', '==', 'all')
  );
  const qBatch = query(
    collection(db, 'announcements'),
    where('published', '==', true),
    where('targetBatchId', '==', batchId)
  );

  let allList: AnnouncementRecord[] = [];
  let batchList: AnnouncementRecord[] = [];

  const emitMerged = () => {
    const map = new Map<string, AnnouncementRecord>();
    for (const item of [...allList, ...batchList]) {
      map.set(item.id, item);
    }
    const merged = Array.from(map.values()).sort((a, b) => {
      const ta = a.createdAt?.toMillis?.() ?? 0;
      const tb = b.createdAt?.toMillis?.() ?? 0;
      return tb - ta;
    });
    onData(merged);
  };

  const mapDoc = (d: { id: string; data: () => Record<string, unknown> }): AnnouncementRecord => {
    const data = d.data();
    return {
      id: d.id,
      title: String(data.title ?? ''),
      content: String(data.content ?? ''),
      targetType: (data.targetType as 'all' | 'batch') ?? 'all',
      targetBatchId: data.targetBatchId as BatchId | undefined,
      priority: (data.priority as 'normal' | 'important') ?? 'normal',
      published: Boolean(data.published),
      createdBy: String(data.createdBy ?? ''),
      createdAt: data.createdAt as AnnouncementRecord['createdAt'],
      updatedAt: data.updatedAt as AnnouncementRecord['updatedAt'],
    };
  };

  const unsub1 = onSnapshot(
    qAll,
    (snap) => {
      allList = snap.docs.map(mapDoc);
      emitMerged();
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'announcements');
      } catch (e) {
        onError(e as Error);
      }
    }
  );

  const unsub2 = onSnapshot(
    qBatch,
    (snap) => {
      batchList = snap.docs.map(mapDoc);
      emitMerged();
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'announcements');
      } catch (e) {
        onError(e as Error);
      }
    }
  );

  return () => {
    unsub1();
    unsub2();
  };
}

export function subscribePublicAnnouncements(
  onData: (items: AnnouncementRecord[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const qAll = query(
    collection(db, 'announcements'),
    where('published', '==', true),
    where('targetType', '==', 'all')
  );

  return onSnapshot(
    qAll,
    (snap) => {
      const list: AnnouncementRecord[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: String(data.title ?? ''),
            content: String(data.content ?? ''),
            targetType: (data.targetType as 'all' | 'batch') ?? 'all',
            targetBatchId: data.targetBatchId as BatchId | undefined,
            priority: (data.priority as 'normal' | 'important') ?? 'normal',
            published: Boolean(data.published),
            createdBy: String(data.createdBy ?? ''),
            createdAt: data.createdAt,
            updatedAt: data.updatedAt,
          };
        })
        .sort((a, b) => {
          const ta = a.createdAt?.toMillis?.() ?? 0;
          const tb = b.createdAt?.toMillis?.() ?? 0;
          return tb - ta;
        });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'announcements');
      } catch (e) {
        onError(e as Error);
      }
    }
  );
}

export async function createAnnouncement(input: {
  title: string;
  content: string;
  targetType: 'all' | 'batch';
  targetBatchId?: BatchId;
  priority: 'normal' | 'important';
  published: boolean;
  createdBy: string;
}): Promise<string> {
  const cleanTitle = input.title.trim().slice(0, 160);
  const cleanContent = input.content.trim().slice(0, 3000);
  if (cleanTitle.length < 2) {
    throw new Error('Notice title must be at least 2 characters.');
  }
  if (cleanContent.length < 2) {
    throw new Error('Notice message content must be at least 2 characters.');
  }
  if (input.targetType === 'batch' && (!input.targetBatchId || !isValidBatchId(input.targetBatchId))) {
    throw new Error('Please select a valid target batch.');
  }
  const payload: Record<string, unknown> = {
    title: cleanTitle,
    content: cleanContent,
    targetType: input.targetType,
    priority: input.priority,
    published: input.published,
    createdBy: input.createdBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.targetType === 'batch' && input.targetBatchId) {
    payload.targetBatchId = input.targetBatchId;
  }

  try {
    const refDoc = await addDoc(collection(db, 'announcements'), payload);
    return refDoc.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'announcements');
  }
}

export async function updateAnnouncement(
  announcementId: string,
  input: {
    title: string;
    content: string;
    targetType: 'all' | 'batch';
    targetBatchId?: BatchId;
    priority: 'normal' | 'important';
    published: boolean;
  }
): Promise<void> {
  const cleanTitle = input.title.trim().slice(0, 160);
  const cleanContent = input.content.trim().slice(0, 3000);
  if (cleanTitle.length < 2) {
    throw new Error('Notice title must be at least 2 characters.');
  }
  if (cleanContent.length < 2) {
    throw new Error('Notice message content must be at least 2 characters.');
  }
  if (input.targetType === 'batch' && (!input.targetBatchId || !isValidBatchId(input.targetBatchId))) {
    throw new Error('Please select a valid target batch.');
  }
  const payload: Record<string, unknown> = {
    title: cleanTitle,
    content: cleanContent,
    targetType: input.targetType,
    priority: input.priority,
    published: input.published,
    updatedAt: serverTimestamp(),
  };
  if (input.targetType === 'batch' && input.targetBatchId) {
    payload.targetBatchId = input.targetBatchId;
  } else {
    payload.targetBatchId = deleteField();
  }

  try {
    await updateDoc(doc(db, 'announcements', announcementId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `announcements/${announcementId}`);
  }
}

export async function deleteAnnouncement(announcementId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'announcements', announcementId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `announcements/${announcementId}`);
  }
}

// ---------------------------------------------------------------------------
// Website Visits & Device Analytics
// ---------------------------------------------------------------------------
export async function recordSiteVisit(input: {
  visitId: string;
  visitorKey: string;
  deviceName: string;
  deviceType: DeviceCategory;
  os: string;
  browser: string;
  path: string;
}): Promise<void> {
  const visitId = input.visitId.trim().slice(0, 64);
  const visitorKey = input.visitorKey.trim().slice(0, 64);
  const deviceName = (input.deviceName.trim() || 'Unknown Device').slice(0, 120).padEnd(2, ' ');
  const os = (input.os.trim() || 'Unknown').slice(0, 40).padEnd(2, ' ');
  const browser = (input.browser.trim() || 'Browser').slice(0, 40).padEnd(2, ' ');
  const path = (input.path.trim() || '/').slice(0, 120);

  if (!/^[a-zA-Z0-9_-]{8,64}$/.test(visitId) || !/^[a-zA-Z0-9_-]{8,64}$/.test(visitorKey)) {
    return;
  }

  try {
    await setDoc(doc(db, 'siteVisits', visitId), {
      visitId,
      visitorKey,
      deviceName,
      deviceType: input.deviceType,
      os,
      browser,
      path,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking public visit telemetry
  }
}

export function subscribeAdminSiteVisits(
  onData: (items: SiteVisitRecord[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'siteVisits'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      const list: SiteVisitRecord[] = snap.docs.map((d) => {
        const data = d.data();
        const rawType = String(data.deviceType ?? 'Desktop');
        const deviceType: DeviceCategory =
          rawType === 'Mobile' || rawType === 'Tablet' || rawType === 'Desktop'
            ? rawType
            : 'Desktop';
        return {
          id: d.id,
          visitId: String(data.visitId ?? d.id),
          visitorKey: String(data.visitorKey ?? ''),
          deviceName: String(data.deviceName ?? 'Unknown Device'),
          deviceType,
          os: String(data.os ?? 'Unknown'),
          browser: String(data.browser ?? 'Browser'),
          path: String(data.path ?? '/'),
          createdAt: data.createdAt,
        };
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'siteVisits');
      } catch (e) {
        onError(e as Error);
      }
    }
  );
}

export async function deleteSiteVisit(visitId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'siteVisits', visitId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `siteVisits/${visitId}`);
  }
}

export async function clearAllSiteVisits(visitIds: string[]): Promise<void> {
  if (visitIds.length === 0) return;
  try {
    for (let i = 0; i < visitIds.length; i += 400) {
      const slice = visitIds.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const id of slice) {
        batch.delete(doc(db, 'siteVisits', id));
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'siteVisits');
  }
}
