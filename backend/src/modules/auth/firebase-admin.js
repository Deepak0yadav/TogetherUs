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
  return config.hasServiceAccount || config.hasProjectIdOnly || config.hasApplicationDefault;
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
  const app = getFirebaseApp();
  return getAuth(app).verifyIdToken(idToken);
}
