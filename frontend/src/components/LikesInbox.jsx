import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Heart, MapPin, RefreshCw, Send, Sparkles, X } from "lucide-react";
import { api } from "../api/client";
import DiscoveryPhotos from "./DiscoveryPhotos";
import { FullProfile, MatchCelebration, Modal, Safety } from "./DiscoveryDialogs";

const views = [
  { id: "received", title: "Received", icon: Heart, empty: "When someone likes your profile, you can like them back here." },
  { id: "sent", title: "Sent", icon: Send, empty: "Profiles you like appear here until you match." },
  { id: "matches", title: "Matches", icon: Sparkles, empty: "When you both like each other, your match appears here." },
];

function InboxCard({ profile, view, open, act, busy }) {
  const name = profile.display_name + ", " + profile.age;
  const date = new Date(profile.connectedAt).toLocaleDateString(undefined, { day: "numeric", month: "short" });
  return (
    <article className="min-w-0 bg-[#fff9e6] border-[3px] border-black shadow-neo flex flex-col">
      <button disabled={busy} onClick={open} aria-label={"View profile of " + name}
        className="text-left w-full group focus-visible:outline-4">
        <DiscoveryPhotos key={profile.user_id} profile={profile} thumbnail />
        <div className="px-2 sm:px-3 pt-2 pb-3">
          <h2 className="font-bold text-base sm:text-lg truncate group-hover:underline">{name}</h2>
          {profile.city_region && (
            <p className="text-xs sm:text-sm flex items-center gap-1 mt-0.5">
              <MapPin size={14} className="shrink-0" /><span className="truncate">{profile.city_region}</span>
            </p>
          )}
          {view !== "received" && (
            <p className="flex gap-1 items-center text-xs font-bold mt-2">
              <Heart size={14} fill={view === "matches" ? "#ff528c" : "white"} />
              {view === "matches" ? "Matched" : "Liked"} {date}
            </p>
          )}
        </div>
      </button>
      <div className="px-2 sm:px-3 pb-3 mt-auto">
        {view === "received" ? (
          <div className="flex items-stretch gap-1.5">
            <button className="deck-button bg-white" disabled={busy} aria-label={"Skip " + profile.display_name}
              onClick={() => act(profile, "skip")}><X size={18} /></button>
            <button className="deck-button flex-1 bg-[#ff9ec6]" disabled={busy}
              aria-label={"Like " + profile.display_name + " back"} onClick={() => act(profile, "like")}>
              <Heart size={17} fill="#ff528c" className="hidden sm:block" />Like back
            </button>
          </div>
        ) : view === "matches" ? (
          <Link className="deck-button w-full bg-sunny text-ink no-underline" to={"/chats?with=" + profile.user_id}>
            <Send size={16} />Message
          </Link>
        ) : (
          <button className="deck-button w-full bg-white" disabled={busy} onClick={open}>View profile</button>
        )}
      </div>
    </article>
  );
}

function InboxList({ view, setCounts }) {
  const [people, setPeople] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [nextCursor, setNextCursor] = useState(null);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [hidden, setHidden] = useState(false);
  const [notice, setNotice] = useState("");
  const [person, setPerson] = useState(null);
  const [modal, setModal] = useState("");
  const [match, setMatch] = useState(null);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ view: view.id });
    if (cursor) params.set("cursor", cursor);
    setLoading(true);
    setError("");
    api.get("/discovery/likes?" + params)
      .then(data => {
        if (!active) return;
        setPeople(list => cursor ? [...list, ...data.profiles] : data.profiles);
        setNextCursor(data.nextCursor);
        setCounts(data.counts);
      })
      .catch(err => {
        if (!active) return;
        if (err.status === 403) {
          setHidden(true);
          setPeople([]);
          setCounts(null);
        } else {
          setError("Could not load your likes. Please try again.");
        }
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [view, cursor, revision, setCounts]);

  function reload() {
    setCursor(null);
    setRevision(n => n + 1);
  }

  function open(profile) {
    setError("");
    setPerson(profile);
    setModal("profile");
  }

  async function act(profile, action, reason) {
    if (busy || loading) return;
    setBusy(true);
    setError("");
    setNotice("");
    let matched = false;
    let stale = false;
    try {
      const result = await api.post("/discovery/" + profile.user_id + "/actions", { action, reason });
      matched = result.matched === true;
      if (matched) setMatch(profile);
      else setNotice({
        skip: "Skipped for seven days.", block: "Profile blocked.", report: "Report sent and profile blocked.",
        unmatch: "Match ended.", like: "Like sent.",
      }[action]);
    } catch (err) {
      if (err.status !== 409) {
        setError(err.message || "Could not save this action. Please try again.");
        return;
      }
      stale = true;
      setNotice("This profile is no longer available.");
    } finally {
      setBusy(false);
    }
    setPerson(null);
    setPeople(list => list.filter(p => p.user_id !== profile.user_id));
    // Keep previously loaded pages and the scroll position when reviewing a long list.
    if (stale || people.length === 1) {
      reload();
    } else {
      setCounts(current => ({
        ...current,
        [view.id]: Math.max(0, current[view.id] - 1),
        ...(matched ? { matches: current.matches + 1 } : {}),
      }));
    }
  }

  const title = person && { profile: person.display_name + ", " + person.age,
    safety: "Block or report", unmatch: "End this match?" }[modal];
  const alert = error && <p role="alert" className="p-3 text-red-900 bg-red-100 border-2 border-black">{error}</p>;
  const Icon = view.icon;
  return (
    <>
      <div className="flex gap-3 items-center justify-between mb-4">
        <p role="status" className="text-sm font-bold">
          {loading ? "Loading..." : notice || (view.id === "received" ? "People who liked you" :
            view.id === "sent" ? "People you liked" : "You both liked each other")}
        </p>
        {!hidden && (
          <button className="deck-button bg-white px-2" aria-label="Refresh likes" disabled={busy || loading}
            onClick={() => { setNotice(""); reload(); }}>
            <RefreshCw size={16} />{error && "Retry"}
          </button>
        )}
      </div>
      {!person && alert}
      {hidden || (!people.length && !error && !loading) ? (
        <div className="bg-[#fff9e6] border-4 border-black shadow-neo p-7 sm:p-12 grid justify-items-center gap-5 text-center">
          <Icon size={42} fill="#ff9ec6" />
          <p className="max-w-sm">{hidden ? "Enable Discover to see likes and matches." : view.empty}</p>
          <Link to="/discover" className="deck-button px-4 bg-sunny text-ink no-underline">Open Discover</Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
          {people.map(profile => (
            <InboxCard key={profile.user_id} profile={profile} view={view.id} open={() => open(profile)}
              act={act} busy={busy || loading} />
          ))}
        </div>
      )}
      {nextCursor && !hidden && (
        <button className="deck-button bg-white px-4 mt-5 mx-auto flex" disabled={busy || loading}
          onClick={() => { setCursor(nextCursor); setRevision(n => n + 1); }}>Show more</button>
      )}
      {person && (
        <Modal key={modal} title={title} close={() => setPerson(null)}>
          {modal === "profile" && (
            <>
              <FullProfile profile={person} safety={() => setModal("safety")} />
              {view.id === "received" && (
                <div className="sticky bottom-0 grid grid-cols-2 gap-3 bg-[#fff9e6] p-4 border-t-2 border-black">
                  <button disabled={busy} className="deck-button bg-white" onClick={() => act(person, "skip")}>Skip</button>
                  <button disabled={busy} className="deck-button bg-[#ff9ec6]" onClick={() => act(person, "like")}>Like back</button>
                </div>
              )}
              {view.id === "matches" && (
                <div className="grid gap-4 px-5 pb-5">
                  <Link className="deck-button bg-sunny text-ink no-underline" to={"/chats?with=" + person.user_id}>Message</Link>
                  <button className="underline text-red-800" onClick={() => setModal("unmatch")}>Unmatch</button>
                </div>
              )}
            </>
          )}
          {modal === "safety" && <Safety profile={person} act={(action, reason) => act(person, action, reason)} busy={busy} />}
          {modal === "unmatch" && (
            <div className="p-5 grid gap-4">
              <p className="break-words">You and {person.display_name} will disappear from each other's matches. This cannot be undone.</p>
              <button disabled={busy} className="deck-button bg-[#ffb7b7]" onClick={() => act(person, "unmatch")}>End match</button>
              <button disabled={busy} className="underline" onClick={() => setModal("profile")}>Cancel</button>
            </div>
          )}
          {alert}
        </Modal>
      )}
      {match && <MatchCelebration profile={match} close={() => setMatch(null)} />}
    </>
  );
}

export default function LikesInbox() {
  const [params, setParams] = useSearchParams();
  const view = views.find(item => item.id === params.get("view")) || views[0];
  const [counts, setCounts] = useState(null);
  return (
    <section className="likes-inbox w-full max-w-4xl my-2">
      <h1 className="font-pixel text-base sm:text-xl flex items-center gap-3 mb-4">
        <Heart fill="#ff9ec6" /> Likes &amp; matches
      </h1>
      <div className="grid grid-cols-3 mb-4 border-[3px] border-black shadow-neo bg-white">
        {views.map(({ id, title, icon: Icon }) => (
          <button key={id} aria-pressed={view.id === id} onClick={() => setParams({ view: id })}
            className={"flex items-center justify-center gap-1 sm:gap-2 py-3 text-sm sm:text-base font-bold border-black border-r-[3px] last:border-r-0 " +
              (view.id === id ? "bg-sunny" : "hover:bg-yellow-100")}>
            <Icon size={18} className="hidden sm:block" />{title}
            {counts && <span className="bg-black text-white text-xs rounded-full px-1.5 py-0.5">{counts[id]}</span>}
          </button>
        ))}
      </div>
      <InboxList key={view.id} view={view} setCounts={setCounts} />
    </section>
  );
}
