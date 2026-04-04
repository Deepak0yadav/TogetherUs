import 'dotenv/config';

const API = 'http://localhost:4001/api';
const now = Date.now();
const email = `smoke${now}@example.com`;
const password = 'Passw0rd!';

async function call(path, options = {}, token = null) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API}${path}`, { ...options, headers });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
}

const register = await call('/auth/register', {
  method: 'POST',
  body: JSON.stringify({ email, password, name: 'Smoke User' }),
});

console.log('register:', register.status, register.body.error || register.body.id || 'ok');
if (!register.body?.token) process.exit(1);

const token = register.body.token;

const myBefore = await call('/couples/my', {}, token);
console.log('couples/my before create:', myBefore.status, JSON.stringify(myBefore.body));

const create = await call('/couples/create', { method: 'POST', body: JSON.stringify({}) }, token);
console.log('couples/create:', create.status, JSON.stringify(create.body));

const myAfter = await call('/couples/my', {}, token);
console.log('couples/my after create:', myAfter.status, JSON.stringify(myAfter.body));

const feedback = await call('/feedback', { method: 'POST', body: JSON.stringify({ text: 'smoke test' }) }, token);
console.log('feedback:', feedback.status, JSON.stringify(feedback.body));
