import { useAuthStore } from '../store/authStore';
import { API_ORIGIN } from '../lib/runtimeConfig';

const BASE = API_ORIGIN ? `${API_ORIGIN}/api` : '/api';

function getStoredAuthToken() {
  return useAuthStore.getState().token || null;
}

const REQUEST_TIMEOUT_MS = 10_000; // 10 s — prevents indefinite hangs

async function request(path, options = {}) {
  const hasBody = options.body !== undefined && options.body !== null;
  const method = String(options.method || 'GET').toUpperCase();

  // Pull token from Zustand persist storage (must match authStore persist name)
  const token = getStoredAuthToken();

  const headers = {
    ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
    ...options.headers,
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let res;
  try {
    res = await fetch(`${BASE}${path}`, {
      ...options,
      credentials: 'include',
      headers,
      signal: controller.signal,
    });
  } catch (err) {
    if (err.name === 'AbortError') throw new Error('Request timed out — please try again');
    throw err;
  } finally {
    clearTimeout(timer);
  }

  const responseText = await res.text();
  let data = {};
  if (responseText) {
    try {
      data = JSON.parse(responseText);
    } catch {
      data = { raw: responseText };
    }
  }

  if (res.status === 401) useAuthStore.getState().logout();

  if (!res.ok) {
    console.error('[API request failed]', {
      method,
      path,
      url: `${BASE}${path}`,
      status: res.status,
      statusText: res.statusText,
      contentType: res.headers.get('content-type'),
      responseText,
      response: data,
    });
    const error = new Error(data.error || data.message || res.statusText || `Request failed with status ${res.status}`);
    error.status = res.status;
    error.response = data;
    throw error;
  }

  return data;
}

export const api = {
  get: (path) => request(path),
  post: (path, body) => request(path, { method: 'POST', body: JSON.stringify(body) }),
  patch: (path, body) => request(path, { method: 'PATCH', body: JSON.stringify(body) }),
  delete: (path) => request(path, { method: 'DELETE' }),
};

export async function authMe() {
  return api.get('/auth/me');
}

export async function login(email, password) {
  return api.post('/auth/login', { email, password });
}

export async function register(email, password, name, gender = null) {
  return api.post('/auth/register', { email, password, name, gender });
}

export async function loginWithFirebase(idToken) {
  return api.post('/auth/firebase/google', { idToken });
}

export async function changePassword(currentPassword, newPassword) {
  return api.post('/auth/change-password', { currentPassword, newPassword });
}

export async function updateProfile(payload) {
  return api.patch('/auth/profile', payload);
}

export async function verifyEmail(token) {
  return api.get(`/auth/verify-email?token=${encodeURIComponent(token)}`);
}

export async function forgotPassword(email) {
  return api.post('/auth/forgot-password', { email });
}

export async function resetPassword(token, newPassword) {
  return api.post('/auth/reset-password', { token, newPassword });
}

export async function resendVerification(email) {
  return api.post('/auth/resend-verification', { email });
}

export async function logoutAllDevices() {
  return api.post('/auth/logout-all-devices', {});
}

export async function getMyCouple() {
  return api.get('/couples/my');
}

export async function createCouple() {
  return api.post('/couples/create', {});
}

export async function joinCouple(inviteCode) {
  return api.post('/couples/join', { invite_code: inviteCode });
}

export async function leaveCouple() {
  return request('/couples/leave', { method: 'DELETE' });
}

export async function getMyRoom() {
  return api.get('/rooms/my');
}

export async function getRoom(roomId) {
  return api.get(`/rooms/${roomId}`);
}

/** E2EE: Fetch peer public keys via REST (dedicated key API, survives socket flakiness). */
export async function getChatE2EEKeys(roomId) {
  return api.get('/chat/e2ee-keys' + (roomId ? '?roomId=' + encodeURIComponent(roomId) : ''));
}

/** Send chat message via REST (primary; socket is fallback). */
export async function sendChatMessage(payload) {
  return api.post('/chat/message', payload);
}

/** Load chat history via REST (persisted messages from DB). Accepts optional roomId. */
export async function getChatHistory(roomId) {
  if (roomId) {
    return api.get(`/chat/history?roomId=${encodeURIComponent(roomId)}`);
  }
  return api.get('/chat/history');
}

export async function markChatMessagesRead(payload = {}) {
  return api.post('/chat/read', payload);
}

/** Debug: room + message count (verify persistence). */
export async function getChatDebug() {
  return api.get('/chat/debug');
}

export async function updateRoomLayout(roomId, layout) {
  return api.patch(`/rooms/${roomId}/layout`, layout);
}

export async function createSession(roomId, data) {
  return api.post(`/rooms/${roomId}/sessions`, data);
}

export async function getSessions(roomId, limit = 20, offset = 0) {
  return api.get(`/rooms/${roomId}/sessions?limit=${limit}&offset=${offset}`);
}

export async function uploadPdf(file) {
  const formData = new FormData();
  formData.append('file', file);

  const token = getStoredAuthToken();
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  const primaryEndpoint = `${BASE}/upload-pdf`;
  const fallbackEndpoint = '/api/upload-pdf';
  const endpoints = [...new Set([primaryEndpoint, fallbackEndpoint])];

  let lastNetworkError = null;

  for (const endpoint of endpoints) {
    let res;
    try {
      res = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers,
        body: formData,
      });
    } catch (error) {
      lastNetworkError = error;
      continue;
    }

    const data = await res.json().catch(() => ({}));
    if (res.status === 401) useAuthStore.getState().logout();
    if (!res.ok) throw new Error(data.error || res.statusText || 'Upload failed');
    return data;
  }

  const message =
    lastNetworkError?.message && /failed to fetch|networkerror|network request failed/i.test(lastNetworkError.message)
      ? 'Unable to reach the server while uploading PDF. Please check connection and try again.'
      : (lastNetworkError?.message || 'Upload failed');
  throw new Error(message);
}

export async function searchGiphyMedia({ q, type = 'gif', limit = 30, offset = 0 } = {}) {
  const query = new URLSearchParams({
    q: q || '',
    type,
    limit: String(limit),
    offset: String(offset),
  });
  return api.get(`/chat/giphy/search?${query.toString()}`);
}

export async function uploadChatMedia(file, roomId) {
  const formData = new FormData();
  if (roomId) formData.append('roomId', roomId);
  formData.append('file', file);

  const token = getStoredAuthToken();
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  const endpoint = `${BASE}/chat/upload-media`;

  const res = await fetch(endpoint, {
    method: 'POST',
    credentials: 'include',
    headers,
    body: formData,
  });

  const data = await res.json().catch(() => ({}));
  if (res.status === 401) useAuthStore.getState().logout();
  if (!res.ok) throw new Error(data.error || res.statusText || 'Chat upload failed');
  return data;
}

export async function sendFeedback(text) {
  try {
    return api.post('/feedback', { text });
  } catch (error) {
    const message = String(error?.message || '').toLowerCase();
    if (
      message.includes('failed to fetch') ||
      message.includes('networkerror') ||
      message.includes('connection refused')
    ) {
      const offlineError = new Error('Feedback service is unavailable right now. Please try again later.');
      offlineError.isNetworkError = true;
      throw offlineError;
    }
    throw error;
  }
}

export async function searchYouTubeMusic(query, options = {}) {
  const q = String(query || '').trim();
  if (!q) return [];
  const token = getStoredAuthToken();
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  const res = await fetch(`${BASE}/music/search?q=${encodeURIComponent(q)}`, {
    method: 'GET',
    credentials: 'include',
    headers,
    signal: options.signal,
  });
  const data = await res.json().catch(() => ([]));
  if (res.status === 401) useAuthStore.getState().logout();
  if (!res.ok) throw new Error(data?.error || res.statusText || 'Music search failed');
  return Array.isArray(data) ? data : [];
}

export async function searchProfileAnthemTracks(query, options = {}) {
  const q = String(query || '').trim();
  if (!q) return [];
  const requestedLimit = Number(options.limit);
  const limit = Number.isFinite(requestedLimit) ? Math.max(1, Math.min(25, requestedLimit)) : 5;
  const res = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&entity=song&limit=${limit}`, {
    method: 'GET',
    signal: options.signal,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error('Could not search iTunes right now.');
  const rawResults = Array.isArray(data?.results) ? data.results : [];
  return rawResults
    .filter((track) => typeof track?.previewUrl === 'string' && track.previewUrl.trim())
    .map((track) => {
      const rawArtwork = String(track.artworkUrl100 || track.artworkUrl60 || '').trim();
      return {
        id: track.trackId || track.collectionId || `${track.trackName || 'track'}-${track.artistName || 'artist'}`,
        title: String(track.trackName || '').trim(),
        artist: String(track.artistName || '').trim(),
        album: String(track.collectionName || '').trim(),
        previewUrl: String(track.previewUrl || '').trim(),
        thumbnail: rawArtwork ? rawArtwork.replace('100x100bb', '400x400bb') : '',
      };
    })
    .filter((track) => track.title && track.previewUrl);
}

// ---------- Public Room ----------

export async function checkPublicRoomEligibility() {
  return api.get('/public-room/eligibility');
}

export async function getMyPublicProfile() {
  return api.get('/public-room/profile');
}

export async function upsertMyPublicProfile(data) {
  return api.patch('/public-room/profile', data);
}

export async function upsertMyPublicProfileFormData(formData) {
  const token = getStoredAuthToken();
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  const res = await fetch(`${BASE}/public-room/profile/form-data`, {
    method: 'PATCH',
    credentials: 'include',
    headers,
    body: formData,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) useAuthStore.getState().logout();
  if (!res.ok) throw new Error(data.error || res.statusText || 'Failed to save public profile');
  return data;
}

export async function verifySelfieForProfile(selfieDescriptor, referenceDescriptors) {
  return api.post('/public-room/verify-selfie', { selfieDescriptor, referenceDescriptors });
}

export async function toggleFollowUser(userId) {
  const key = 'togetherus-follow-state';
  const raw = typeof window !== 'undefined' ? localStorage.getItem(key) : null;
  const state = raw ? JSON.parse(raw) : {};
  const entry = state[userId] || { followersCount: 0, isFollowing: false };
  const nextIsFollowing = !entry.isFollowing;
  const nextCount = Math.max(0, (entry.followersCount || 0) + (nextIsFollowing ? 1 : -1));
  const nextEntry = { followersCount: nextCount, isFollowing: nextIsFollowing };
  state[userId] = nextEntry;
  if (typeof window !== 'undefined') {
    localStorage.setItem(key, JSON.stringify(state));
  }
  return Promise.resolve(nextEntry);
}

export async function toggleLikeUser(userId, { forceLike = false } = {}) {
  return api.post(`/profile/${encodeURIComponent(userId)}/like`, { forceLike });
}

export async function listPublicEvents(params = {}) {
  const qs = new URLSearchParams(
    Object.fromEntries(Object.entries(params).filter(([, v]) => v != null))
  );
  const query = qs.toString();
  return api.get(`/public-room/events${query ? '?' + query : ''}`);
}

export async function getPublicEventSnapshot(eventId) {
  return api.get(`/public-room/events/${eventId}/snapshot`);
}

export async function joinPublicEventWaitlist(eventId) {
  return api.post(`/public-room/events/${eventId}/waitlist`, {});
}

export async function joinPublicEventLive(eventId) {
  return api.post(`/public-room/events/${eventId}/join`, {});
}

export async function leavePublicEvent(eventId) {
  return api.post(`/public-room/events/${eventId}/leave`, {});
}

export async function getMyPublicEventParticipation(eventId) {
  return api.get(`/public-room/events/${eventId}/me`);
}

export async function joinEvent(eventId) {
  return api.post(`/events/${eventId}/join`, {});
}

// ---------- Lobby Discovery ----------

export async function getTrialRoomState(roomId) {
  return api.get(`/lobby/trial-room/${encodeURIComponent(roomId)}`);
}

export async function getLobbyEligibility() {
  return api.get('/lobby/eligibility');
}

export async function createLobbyInvite() {
  return api.post('/lobby/invite/create', {});
}

export async function getLobbyInvite(inviteCode) {
  return api.get(`/lobby/invite/${encodeURIComponent(inviteCode)}`);
}

export async function acceptLobbyInvite(inviteCode) {
  return api.post(`/lobby/invite/${encodeURIComponent(inviteCode)}/accept`, {});
}

export async function startTrialRoom(roomId) {
  return api.post(`/lobby/trial-room/${encodeURIComponent(roomId)}/start`, {});
}

export async function getMyBlockList() {
  return api.get('/lobby/blocks');
}

export async function blockUser(userId) {
  return api.post(`/lobby/block/${encodeURIComponent(userId)}`, {});
}

export async function unblockUser(userId) {
  return api.delete(`/lobby/block/${encodeURIComponent(userId)}`);
}

export async function getLobbyDirectory() {
  return api.get('/lobby/directory');
}

export async function getActiveLobbies() {
  return api.get('/lobby/lobbies');
}

export async function getDefaultLobby() {
  return api.get('/lobby/lobbies/default');
}

export async function createPublicLobby({ name, vibeTag, vibeTags, capacity } = {}) {
  return api.post('/lobby/lobbies/create', {
    name,
    vibeTag,
    vibeTags: Array.isArray(vibeTags) ? vibeTags.slice(0, 3) : undefined,
    capacity: 20,
    genderBalanceEnabled: true,
  });
}

export async function heartbeatLobby(lobbyId) {
  return api.patch(`/lobby/lobbies/${encodeURIComponent(lobbyId)}/heartbeat`, {});
}

export async function leaveLobby(lobbyId) {
  return api.delete(`/lobby/lobbies/${encodeURIComponent(lobbyId)}/leave`);
}

export async function reactivateLobbySlot(lobbyId) {
  return api.patch(`/lobby/lobbies/${encodeURIComponent(lobbyId)}/reactivate`, {});
}

export async function getPrivateRoomOriginLobby(roomId) {
  return api.get(`/rooms/${encodeURIComponent(roomId)}/origin-lobby`);
}
