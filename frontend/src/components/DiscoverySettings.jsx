import { useCallback, useEffect, useState } from "react";
import DiscoveryDeck, { CardPreview } from "./DiscoveryDeck";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api/client";

const reasonText = {
  unverified: "Verify your account before enabling Discover.",
  incomplete: "Complete your profile and accept the community rules first.",
  underage: "Discover is available to adults aged 18 or older.",
  preferences: "Update your gender preferences and relationship intent in your profile.",
};

export default function DiscoverySettings() {
  const [params, setParams] = useSearchParams();
  const [settings, setSettings] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const recheck = useCallback(() => {
    setSettings(null);
    setAttempt(n => n + 1);
  }, []);

  useEffect(() => {
    let active = true;
    api.get("/discovery/settings")
      .then(data => { if (active) setSettings(data); })
      .catch(() => { if (active) setError("Could not load your visibility settings."); });
    return () => { active = false; };
  }, [attempt]);

  async function save(changes) {
    setSaving(true);
    setNotice("");
    setError("");
    try {
      const updated = await api.patch("/discovery/settings", changes);
      setSettings(updated);
      if (updated.isDiscoverable) setParams({}, { replace: true });
      setNotice(updated.isDiscoverable ? "Discovery settings saved." : "Your profile is hidden.");
    } catch (err) {
      setError(err.message || "Could not save settings. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const ageMin = data.get("min") ? Number(data.get("min")) : null;
    const ageMax = data.get("max") ? Number(data.get("max")) : null;
    if (ageMin && ageMax && ageMin > ageMax) {
      setError("Minimum age must be at or below maximum age.");
      return;
    }
    save(isDiscoverable ? { ageMin, ageMax } : { isDiscoverable: true, ageMin, ageMax });
  }

  if (!settings) {
    return error ? (
      <div role="alert">
        <p>{error}</p>
        <button className="underline mt-2" onClick={() => { setError(""); setAttempt(attempt + 1); }}>Retry</button>
      </div>
    ) : <p role="status">Checking visibility...</p>;
  }

  const { isDiscoverable, reason, ageMin, ageMax } = settings;
  const visible = isDiscoverable && !reason;
  if (params.has("preview")) {
    return <CardPreview close={() => setParams(params.has("settings") ? { settings: "1" } : {}, { replace: true })} />;
  }
  if (visible && !params.has("settings")) {
    return <DiscoveryDeck onSettings={() => setParams({ settings: "1" })}
      onUnavailable={recheck} />;
  }
  return (
    <section className="w-full max-w-md bg-[#fff9e6] border-4 border-ink shadow-neo p-6 text-center text-sm">
      <h1 className="font-pixel text-base mb-4">Discovery settings</h1>
      <div className="flex flex-wrap items-center justify-between gap-2 py-3 border-y-2 border-ink">
        <strong>{isDiscoverable && !reason ? "Visible in Discover" : "Hidden from Discover"}</strong>
        {isDiscoverable && (
          <button disabled={saving} className="underline font-bold" onClick={() => save({ isDiscoverable: false })}>
            Pause discovery
          </button>
        )}
      </div>
      {reason ? <p className="my-4">{reasonText[reason]}</p> : (
        <form onSubmit={submit} className="text-left my-4" onChange={() => { setNotice(""); setError(""); }}>
          <p>Compatible members can see your profile while you are offline, including your photos, age, city and recent activity. Pause anytime.</p>
          <p className="mt-2">You can send five likes a day. You match when you both like each other.</p>
          {settings.interestedIn?.length > 0 && (
            <div className="mt-4 border-2 border-ink p-3 bg-white">
              <p>Interested in <strong>{settings.interestedIn.join(", ")}</strong></p>
              <p>Looking for <strong>{settings.relationshipIntent}</strong></p>
              <Link className="underline inline-block mt-2" to="/profile">Change these in Edit Profile</Link>
            </div>
          )}
          <fieldset className="my-4" disabled={saving}>
            <legend className="font-bold">Who would you like to meet?</legend>
            <div className="grid grid-cols-2 gap-3 mt-2">
              <label>Minimum age
                <input name="min" type="number" min="18" max="120" placeholder="18" defaultValue={ageMin ?? ""}
                  className="w-full mt-1 border-2 border-ink bg-white px-2 py-2 text-base" />
              </label>
              <label>Maximum age
                <input name="max" type="number" min="18" max="120" placeholder="No limit" defaultValue={ageMax ?? ""}
                  className="w-full mt-1 border-2 border-ink bg-white px-2 py-2 text-base" />
              </label>
            </div>
          </fieldset>
          <button disabled={saving} className="w-full border-4 border-ink bg-sunny shadow-neo-sm py-3 px-2 font-pixel text-xs disabled:opacity-60">
            {saving ? "Saving..." : isDiscoverable ? "Save preferences" : "Enable discovery"}
          </button>
        </form>
      )}
      {error && <p role="alert" className="my-3 text-red-800">{error}</p>}
      {notice && <p role="status" className="my-3">{notice}</p>}
      {(reason || !settings.interestedIn?.length) && (
        <Link className="font-bold underline" to="/profile">View or edit profile</Link>
      )}
      <Link className="block mt-4 underline font-bold" to="?settings=1&preview=1">Preview my card</Link>
      <Link className="block mt-4 underline" to={visible ? "/discover" : "/home"}>
        {visible ? "Back to Discover" : "Back to home"}
      </Link>
    </section>
  );
}
