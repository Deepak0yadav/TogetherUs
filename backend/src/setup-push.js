import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { parse } from 'dotenv';
import { generateVAPIDKeys } from 'web-push';

// Keep the same key pair across restarts. Rotation invalidates existing subscriptions.
const path = new URL('../.env', import.meta.url);
const env = existsSync(path) ? parse(readFileSync(path)) : {};
if (env.VAPID_PUBLIC_KEY || env.VAPID_PRIVATE_KEY || process.env.VAPID_PUBLIC_KEY || process.env.VAPID_PRIVATE_KEY) {
  console.log('VAPID keys already configured. No changes made.');
} else {
  const { publicKey, privateKey } = generateVAPIDKeys();
  appendFileSync(path, '\nVAPID_PUBLIC_KEY=' + publicKey + '\nVAPID_PRIVATE_KEY=' + privateKey + '\n', { mode: 0o600 });
  console.log('Generated Web Push keys in backend/.env. Restart the API to use them.');
}
