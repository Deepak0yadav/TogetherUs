// The Starter instance uses PostgreSQL wire compatibility. Keep the endpoint,
// database, credentials and routing options supplied by the Connect dialog.
export function postgresUrl(value) {
  if (!value?.trim()) throw new Error('Set DATABASE_URL in backend/.env or the environment.');
  let url;
  try {
    url = new URL(value.trim());
  } catch {
    throw new Error('Invalid DATABASE_URL. Use a PostgreSQL connection URI.');
  }
  if (!['postgresql:', 'postgres:'].includes(url.protocol) || !url.hostname || url.hash) {
    throw new Error('DATABASE_URL must be a postgres:// or postgresql:// URI with URL-encoded credentials.');
  }
  const local = ['localhost', '127.0.0.1', '[::1]', 'postgres'].includes(url.hostname.toLowerCase());
  if (!local) {
    url.searchParams.set('sslmode', 'verify-full');
  }
  return url.href;
}
