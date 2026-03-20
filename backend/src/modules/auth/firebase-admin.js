import { initializeApp, cert, getApps, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

function getFirebaseConfig() {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');

  return {
    projectId,
    clientEmail,
    privateKey,
    hasServiceAccount: Boolean(projectId && clientEmail && privateKey),
    hasProjectIdOnly: Boolean(projectId),
    hasApplicationDefault: Boolean(process.env.GOOGLE_APPLICATION_CREDENTIALS),
  };
}

export function isFirebaseAdminConfigured() {
  const config = getFirebaseConfig();
  const result = config.hasServiceAccount || config.hasProjectIdOnly || config.hasApplicationDefault;
  console.log('[firebase-admin] isConfigured:', result, {
    hasServiceAccount: config.hasServiceAccount,
    hasProjectIdOnly: config.hasProjectIdOnly,
    hasApplicationDefault: config.hasApplicationDefault,
    projectId: config.projectId || '(missing)',
    clientEmail: config.clientEmail ? config.clientEmail.substring(0, 20) + '…' : '(missing)',
    privateKey: config.privateKey ? 'SET (' + config.privateKey.length + ' chars)' : '(missing)',
  });
  return result;
}

function getFirebaseApp() {
  const existing = getApps()[0];
  if (existing) return existing;

  const config = getFirebaseConfig();
  if (!isFirebaseAdminConfigured()) {
    throw new Error('Firebase Admin not configured');
  }

  if (config.hasServiceAccount) {
    return initializeApp({
      credential: cert({
        projectId: config.projectId,
        clientEmail: config.clientEmail,
        privateKey: config.privateKey,
      }),
    });
  }

  if (config.hasApplicationDefault) {
    return initializeApp({
      credential: applicationDefault(),
      projectId: config.projectId,
    });
  }

  return initializeApp({
    projectId: config.projectId,
  });
}

export async function verifyFirebaseIdToken(idToken) {
  console.log('[firebase-admin] verifyIdToken called, token length:', idToken?.length);
  try {
    const app = getFirebaseApp();
    const decoded = await getAuth(app).verifyIdToken(idToken);
    console.log('[firebase-admin] token verified OK — uid:', decoded.uid, 'email:', decoded.email);
    return decoded;
  } catch (e) {
    console.error('[firebase-admin] verifyIdToken FAILED:', e.code, e.message);
    throw e;
  }
}
