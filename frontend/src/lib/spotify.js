/**
 * spotify.js — Spotify PKCE OAuth + Web API + Web Playback SDK helpers
 *
 * PKCE flow runs entirely in the browser (no backend needed).
 * Requires VITE_SPOTIFY_CLIENT_ID in .env
 * Redirect URI must be registered in the Spotify Developer Dashboard.
 */

const CLIENT_ID = import.meta.env.VITE_SPOTIFY_CLIENT_ID;
// Spotify blocks http://localhost:<port> — use 127.0.0.1 instead (explicitly allowed).
// VITE_SPOTIFY_REDIRECT_URI lets you override for production.
const REDIRECT_URI =
  import.meta.env.VITE_SPOTIFY_REDIRECT_URI ||
  window.location.origin.replace('localhost', '127.0.0.1');

const SCOPES = [
  'streaming',
  'user-read-email',
  'user-read-private',
  'user-read-playback-state',
  'user-modify-playback-state',
].join(' ');

const TOKENS_KEY = 'spotify_tokens';   // localStorage
const VERIFIER_KEY = 'spotify_verifier'; // sessionStorage

// ─── PKCE helpers ────────────────────────────────────────────────────────────
function randomString(len) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
  return Array.from(crypto.getRandomValues(new Uint8Array(len)), (v) => chars[v % chars.length]).join('');
}

async function sha256(plain) {
  return crypto.subtle.digest('SHA-256', new TextEncoder().encode(plain));
}

function base64url(buf) {
  return btoa(String.fromCharCode(...new Uint8Array(buf)))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}

// ─── Token storage ───────────────────────────────────────────────────────────
export function getStoredTokens() {
  try { return JSON.parse(localStorage.getItem(TOKENS_KEY)); } catch { return null; }
}

function storeTokens({ access_token, refresh_token, expires_in }) {
  localStorage.setItem(TOKENS_KEY, JSON.stringify({
    access_token,
    refresh_token,
    expires_at: Date.now() + expires_in * 1000,
  }));
}

export function clearTokens() {
  localStorage.removeItem(TOKENS_KEY);
}

export function isConnected() {
  return Boolean(getStoredTokens()?.access_token);
}

// Returns true when the page was loaded after a Spotify redirect
export function hasPendingCallback() {
  const params = new URLSearchParams(window.location.search);
  return params.has('code') && Boolean(sessionStorage.getItem(VERIFIER_KEY));
}

// ─── OAuth: initiate login ───────────────────────────────────────────────────
export async function initiateLogin() {
  if (!CLIENT_ID) throw new Error('VITE_SPOTIFY_CLIENT_ID is not set in .env');
  const verifier = randomString(64);
  const challenge = base64url(await sha256(verifier));
  sessionStorage.setItem(VERIFIER_KEY, verifier);

  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    response_type: 'code',
    redirect_uri: REDIRECT_URI,
    scope: SCOPES,
    code_challenge_method: 'S256',
    code_challenge: challenge,
  });
  window.location.href = `https://accounts.spotify.com/authorize?${params}`;
}

// ─── OAuth: exchange code for tokens ────────────────────────────────────────
export async function handleCallback() {
  const code = new URLSearchParams(window.location.search).get('code');
  const verifier = sessionStorage.getItem(VERIFIER_KEY);
  if (!code || !verifier) return false;

  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: CLIENT_ID,
      grant_type: 'authorization_code',
      code,
      redirect_uri: REDIRECT_URI,
      code_verifier: verifier,
    }),
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error_description || data.error);

  storeTokens(data);
  sessionStorage.removeItem(VERIFIER_KEY);
  window.history.replaceState({}, '', window.location.pathname); // clean ?code= from URL
  return true;
}

// ─── Token refresh ───────────────────────────────────────────────────────────
async function refreshAccessToken() {
  const t = getStoredTokens();
  if (!t?.refresh_token) throw new Error('No refresh token stored');

  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: CLIENT_ID,
      grant_type: 'refresh_token',
      refresh_token: t.refresh_token,
    }),
  });
  const data = await res.json();
  if (data.error) { clearTokens(); throw new Error(data.error_description || data.error); }
  storeTokens({ ...data, refresh_token: data.refresh_token || t.refresh_token });
  return data.access_token;
}

// Returns a valid access token, auto-refreshing if expired
export async function getValidToken() {
  const t = getStoredTokens();
  if (!t?.access_token) return null;
  if (Date.now() < t.expires_at - 60_000) return t.access_token;
  try { return await refreshAccessToken(); } catch { return null; }
}

// ─── Spotify Web API helper ──────────────────────────────────────────────────
export async function spotifyFetch(method, path, body = null) {
  const token = await getValidToken();
  if (!token) throw new Error('Not authenticated with Spotify');

  const res = await fetch(`https://api.spotify.com/v1${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

  if (res.status === 204) return null;
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error?.message || `Spotify API error ${res.status}`);
  }
  return res.json();
}

// ─── Playback control ────────────────────────────────────────────────────────
// Play a specific track URI from positionMs on a given device
export function playTrack(deviceId, trackUri, positionMs = 0) {
  return spotifyFetch('PUT', `/me/player/play?device_id=${deviceId}`, {
    uris: [trackUri],
    position_ms: Math.round(positionMs),
  });
}

// Resume playback (no track change)
export function resumePlayback(deviceId) {
  return spotifyFetch('PUT', `/me/player/play${deviceId ? `?device_id=${deviceId}` : ''}`);
}

export function pausePlayback() {
  return spotifyFetch('PUT', '/me/player/pause');
}

export function seekTo(positionMs) {
  return spotifyFetch('PUT', `/me/player/seek?position_ms=${Math.round(positionMs)}`);
}

// ─── Search ──────────────────────────────────────────────────────────────────
export async function searchTracks(query) {
  const data = await spotifyFetch('GET', `/search?q=${encodeURIComponent(query)}&type=track&limit=6`);
  return data?.tracks?.items || [];
}

// ─── Web Playback SDK loader ─────────────────────────────────────────────────
let _sdkState = 'idle'; // 'idle' | 'loading' | 'ready'
let _sdkCallbacks = [];

export function loadSpotifySDK(cb) {
  if (_sdkState === 'ready' && window.Spotify?.Player) { cb(); return; }
  _sdkCallbacks.push(cb);
  if (_sdkState === 'loading') return;
  _sdkState = 'loading';
  window.onSpotifyWebPlaybackSDKReady = () => {
    _sdkState = 'ready';
    _sdkCallbacks.forEach((fn) => fn());
    _sdkCallbacks = [];
  };
  const s = document.createElement('script');
  s.src = 'https://sdk.scdn.co/spotify-player.js';
  document.head.appendChild(s);
}
