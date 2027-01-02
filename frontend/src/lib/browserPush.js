import { api } from "../api/client";
import { useAuthStore } from "../store/authStore";
import { API_ORIGIN } from "./runtimeConfig";

const key = "togetherus-push-device";
const path = "/discovery/push";
let registration;
let prompt;

export function installPrompt() {
  return prompt;
}

function device() {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}

export function initializePwa() {
  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    prompt = event;
    window.dispatchEvent(new Event("togetherus-install"));
  });
  window.addEventListener("appinstalled", () => { prompt = null; });
  if (!window.isSecureContext || !("serviceWorker" in navigator)) return;
  registration = navigator.serviceWorker.register("/sw.js")
    .then(() => navigator.serviceWorker.ready)
    .catch(() => null);

  function checkOwner(state, previous) {
    const saved = device();
    if (!saved || saved.owner === state.user?.id) return;
    // Logout clears the store first, so use the preceding session for cleanup.
    if (previous?.token && previous.user?.id === saved.owner) {
      fetch(API_ORIGIN + "/api" + path + "/unsubscribe", {
        method: "POST", keepalive: true,
        headers: { Authorization: "Bearer " + previous.token, "Content-Type": "application/json" },
        body: JSON.stringify({ id: saved.id }),
      }).catch(() => {});
    }
    clearBrowser().catch(() => {});
  }
  checkOwner(useAuthStore.getState());
  useAuthStore.subscribe(checkOwner);
}

async function clearBrowser() {
  localStorage.removeItem(key);
  await caches.delete("togetherus-push");
  const worker = await registration;
  if (!worker) return;
  const alerts = await worker.getNotifications?.();
  alerts?.forEach(notification => notification.close());
  const sub = await worker.pushManager?.getSubscription();
  if (sub) await sub.unsubscribe();
}

export async function pushStatus(userId) {
  const worker = await registration;
  if (!worker?.pushManager || !("Notification" in window) || !("caches" in window)) {
    return { unsupported: true };
  }
  const [config, subscription] = await Promise.all([
    api.get(path + "/config"),
    worker.pushManager.getSubscription(),
  ]);
  const saved = device();
  const cache = await caches.open("togetherus-push");
  const binding = await cache.match("/push-device");
  const enabled = Boolean(subscription && Notification.permission === "granted"
    && saved?.owner === userId && saved.publicKey === config.publicKey && config.devices.includes(saved.id)
    && binding && await binding.text() === saved.id);
  return { worker, publicKey: config.publicKey, enabled, permission: Notification.permission };
}

export async function enablePush(status, userId) {
  // Request permission directly inside the button gesture, including on iOS.
  if (await Notification.requestPermission() !== "granted") {
    throw new Error("Notification permission was not granted.");
  }
  const { worker, publicKey } = status;
  const old = await worker.pushManager.getSubscription();
  if (old) await old.unsubscribe();
  const prior = device();
  if (prior?.owner === userId) await api.post(path + "/unsubscribe", { id: prior.id });
  const encoded = publicKey.replace(/-/g, "+").replace(/_/g, "/");
  const subscription = await worker.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: Uint8Array.from(atob(encoded), ch => ch.charCodeAt(0)),
  });
  try {
    if (useAuthStore.getState().user?.id !== userId) throw new Error("Account changed.");
    const { id } = await api.post(path + "/subscribe", subscription.toJSON());
    if (useAuthStore.getState().user?.id !== userId) throw new Error("Account changed.");
    const cache = await caches.open("togetherus-push");
    await cache.put("/push-device", new Response(id));
    localStorage.setItem(key, JSON.stringify({ id, owner: userId, publicKey }));
  } catch (err) {
    await subscription.unsubscribe().catch(() => {});
    throw err;
  }
}

export async function disablePush() {
  const saved = device();
  if (saved) await api.post(path + "/unsubscribe", { id: saved.id });
  await clearBrowser();
}

export async function requestInstall() {
  const event = prompt;
  if (!event) return;
  prompt = null;
  await event.prompt();
  return (await event.userChoice).outcome;
}
