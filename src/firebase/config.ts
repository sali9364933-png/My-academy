import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  getAuth,
  GoogleAuthProvider,
  inMemoryPersistence,
  initializeAuth,
  setPersistence,
  type Auth,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore, type Firestore } from 'firebase/firestore';
import { getStorage, type FirebaseStorage } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';

const app: FirebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

export const db: Firestore = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth: Auth = getAuth(app);

// Explicitly persist Firebase Auth sessions across full page refreshes and tab reopens
void setPersistence(auth, browserLocalPersistence).catch(() =>
  setPersistence(auth, browserSessionPersistence).catch(() => {})
);

export const storage: FirebaseStorage = getStorage(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

let secondaryAuthInstance: Auth | null = null;

/**
 * Secondary Firebase app instance used strictly by authenticated Admins
 * to provision new Student Firebase Auth accounts in memory without displacing
 * the active Administrator session or persisting secondary tokens.
 */
export function getSecondaryAuth(): Auth {
  if (secondaryAuthInstance) return secondaryAuthInstance;
  const secondaryName = 'MaayerDoyaProvisioner';
  const existingSecondary = getApps().find((a) => a.name === secondaryName);
  const secondaryApp = existingSecondary ?? initializeApp(firebaseConfig, secondaryName);
  secondaryAuthInstance = existingSecondary
    ? getAuth(secondaryApp)
    : initializeAuth(secondaryApp, { persistence: inMemoryPersistence });
  return secondaryAuthInstance;
}

let connectionTested = false;

export async function testFirestoreConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration: Firestore client is offline.');
    }
  }
}

void testFirestoreConnection();

export { firebaseConfig };
