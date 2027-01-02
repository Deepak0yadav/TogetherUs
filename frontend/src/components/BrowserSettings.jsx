import { useEffect, useState } from "react";
import { Bell, Download } from "lucide-react";
import { disablePush, enablePush, installPrompt, pushStatus, requestInstall } from "../lib/browserPush";
import { api } from "../api/client";

function installed() {
  return window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
}

function InstallApp() {
  const [available, setAvailable] = useState(() => Boolean(installPrompt()));
  const [done, setDone] = useState(installed);
  useEffect(() => {
    const ready = () => setAvailable(true);
    const complete = () => setDone(true);
    window.addEventListener("togetherus-install", ready);
    window.addEventListener("appinstalled", complete);
    return () => {
      window.removeEventListener("togetherus-install", ready);
      window.removeEventListener("appinstalled", complete);
    };
  }, []);

  if (done) return null;
  return (
    <div className="pt-4 mt-4 border-t-2 border-black">
      <h2 className="font-bold flex gap-2 items-center"><Download size={18} />Install TogetherUs</h2>
      {available ? (
        <button className="deck-button w-full mt-3 bg-white" onClick={async () => {
          try {
            if (await requestInstall() === "accepted") setDone(true);
          } catch { /* The browser menu remains available. */ }
          finally { setAvailable(false); }
        }}>Install app</button>
      ) : (
        <p className="mt-2">Use Install app or Add to Home Screen in your browser menu. On iPhone or iPad, open the Share menu first.</p>
      )}
    </div>
  );
}

function Alerts({ userId }) {
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const needsInstall = ios && !installed();

  useEffect(() => {
    if (needsInstall) return;
    let active = true;
    Promise.all([pushStatus(userId), api.get("/discovery/settings")])
      .then(([device, settings]) => {
        if (active) setStatus({ ...device, visible: settings.isDiscoverable && !settings.reason });
      })
      .catch(() => { if (active) setError("Could not check notifications."); });
    return () => { active = false; };
  }, [userId, revision, needsInstall]);

  async function toggle() {
    setBusy(true);
    setError("");
    try {
      if (status.enabled) await disablePush();
      else await enablePush(status, userId);
      setStatus({ ...status, enabled: !status.enabled });
    } catch (err) {
      setError(err.message || "Could not update notifications.");
      setRevision(n => n + 1);
    } finally { setBusy(false); }
  }

  let help;
  if (needsInstall) help = "Add TogetherUs to your Home Screen, then open it from there to enable alerts.";
  else if (!status) help = error ? null : "Checking this browser...";
  else if (status.unsupported) help = "Notifications are unavailable in this browser.";
  else if (!status.visible) help = "Enable Discover to receive notifications.";
  else if (!status.publicKey) help = "Notifications are unavailable on this server.";
  else if (status.permission === "denied") help = "Allow notifications in your browser's site settings, then reload.";
  else help = "Get alerts for likes, matches, messages and room invites. Alerts hide names and message text.";

  return (
    <div className="pt-4 mt-5 border-t-2 border-black">
      <h2 className="font-bold flex gap-2 items-center"><Bell size={18} />Browser notifications</h2>
      {help && <p className="mt-2">{help}</p>}
      {(status?.enabled || (status?.visible && status.publicKey && status.permission !== "denied")) && (
        <button className={"deck-button w-full mt-3 " + (status.enabled ? "bg-white" : "bg-sunny")}
          disabled={busy} onClick={toggle}>
          {busy ? "Updating..." : status.enabled ? "Turn off on this device" : "Turn on notifications"}
        </button>
      )}
      {error && <p role="alert" className="text-red-800 mt-2 break-words">{error}{" "}
        {!status && <button className="underline" onClick={() => { setError(""); setRevision(n => n + 1); }}>Retry</button>}
      </p>}
    </div>
  );
}

export default function BrowserSettings({ user }) {
  return (
    <div className="text-left text-sm">
      {user.hasProfile && <Alerts userId={user.id} />}
      <InstallApp />
    </div>
  );
}
