import { useEffect, useState } from "react";
import {
  ArrowUpRight, Bookmark, ChevronRight, Compass, Heart, MapPin, MoreHorizontal,
  MessageCircle, Settings, SlidersHorizontal, X,
} from "lucide-react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import DiscoveryPhotos from "./DiscoveryPhotos";
import { FullProfile, Interests, MatchCelebration, Modal, Safety } from "./DiscoveryDialogs";

const intents = ["Serious relationship", "Casual dating", "New friends first", "Open to see where it goes"];
const feedback = {
  like: "Like sent", save: "Added to Saved", unsave: "Removed from Saved",
  block: "Profile blocked", report: "Report sent and profile blocked",
};

function Filters({ filters, apply }) {
  return (
    <form className="grid gap-5 p-5" onSubmit={event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      apply(Object.fromEntries([...data].filter(([, value]) => value)));
    }}>
      <p>Only people who fit both of your preferences can appear here.</p>
      <label>Show me
        <select name="gender" defaultValue={filters.gender || ""}>
          <option value="">All compatible people</option>
          <option value="female">Women</option>
          <option value="male">Men</option>
          <option value="other">Other</option>
        </select>
      </label>
      <label>Looking for
        <select name="intent" defaultValue={filters.intent || ""}>
          <option value="">Any compatible goal</option>
          {intents.map(intent => <option key={intent}>{intent}</option>)}
        </select>
      </label>
      <button className="deck-button bg-sunny">Apply filters</button>
      <button type="button" className="underline" onClick={() => apply({})}>Clear filters</button>
    </form>
  );
}

function Icebreaker({ profile }) {
  const [shown, setShown] = useState(false);
  const interest = profile.shared_interests?.[0] || profile.interests?.[0];
  return (
    <div className="date-opener">
      <button aria-expanded={shown} onClick={() => setShown(!shown)}><MessageCircle size={16} />{shown ? "Hide icebreaker" : "Suggest an icebreaker"}</button>
      {shown && <p>{interest ? "You mentioned " + interest + ". What got you into it?" : "What would you plan if we had a whole Sunday free?"}</p>}
    </div>
  );
}

function ProfileCard({ profile, open, act, saved, busy }) {
  return (
    <article className="discovery-card border-4 border-ink shadow-neo bg-[#fff9e6]">
      <DiscoveryPhotos profile={profile} onSwipe={act} busy={busy} />
      <div className="discovery-info flex flex-col gap-3 md:gap-5 min-w-0 p-4 md:p-6">
        <div className="flex justify-between gap-2 items-start">
          <div className="min-w-0">
            <h2 className="font-bold text-2xl md:text-3xl truncate">{profile.display_name}, {profile.age}</h2>
            {profile.city_region && (
              <p className="flex gap-1 items-center text-sm mt-1">
                <MapPin className="shrink-0" size={16} /><span className="truncate">{profile.city_region}</span>
              </p>
            )}
          </div>
          {act && <button className="deck-button bg-white" disabled={busy} aria-label="Block or report" onClick={() => open("safety")}>
            <MoreHorizontal />
          </button>}
        </div>
        <div>
          <p className="text-sm font-bold flex gap-2 items-center"><Heart size={16} fill="#ff91bf" />{profile.relationship_intent}</p>
          {profile.bio && <p className="discovery-bio mt-2 text-sm md:text-base line-clamp-2 md:line-clamp-3 break-words">{profile.bio}</p>}
        </div>
        <Interests profile={profile} />
        <button disabled={busy} onClick={() => open("profile")} className="flex items-center gap-1 self-start text-sm font-bold underline underline-offset-4">
          View full profile <ArrowUpRight size={17} />
        </button>
        <Icebreaker profile={profile} />
        <fieldset disabled={!act} className="discovery-actions grid grid-cols-3 gap-2 md:gap-3 mt-auto">
          <button disabled={busy} className="deck-button bg-white" onClick={() => act("skip")}><X />Skip</button>
          <button disabled={busy} className="deck-button bg-sunny" onClick={() => act(saved ? "unsave" : "save")}>
            <Bookmark fill={saved ? "black" : "none"} />{saved ? "Unsave" : "Save"}
          </button>
          <button disabled={busy} className="deck-button bg-[#ff9ec6]" onClick={() => act("like")}><Heart fill="currentColor" />Like</button>
        </fieldset>
      </div>
    </article>
  );
}

export function CardPreview({ close }) {
  const [profile, setProfile] = useState(null);
  const [failed, setFailed] = useState(false);
  const [full, setFull] = useState(false);

  useEffect(() => {
    let active = true;
    api.get("/discovery/preview")
      .then(data => { if (active) setProfile(data.profile); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, []);

  return (
    <section className="discovery-deck w-full max-w-md md:max-w-[820px]">
      <div className="flex justify-between items-center mb-3">
        <h1 className="font-pixel text-sm md:text-xl">Card preview</h1>
        <button className="deck-button bg-white" onClick={close}><X size={18} />Close</button>
      </div>
      {profile ? (
        <>
          <ProfileCard profile={profile} open={() => setFull(true)} />
          <p className="mt-3 text-center text-sm font-bold">Preview only. Shared interests depend on who views your card.</p>
          {full && (
            <Modal title={profile.display_name + ", " + profile.age} close={() => setFull(false)}>
              <FullProfile profile={profile} />
            </Modal>
          )}
        </>
      ) : failed ? <p role="alert">Could not load your preview. Please try again.</p>
        : <p role="status">Loading preview...</p>}
    </section>
  );
}

export default function DiscoveryDeck({ onSettings, onUnavailable }) {
  const [match, setMatch] = useState(null);
  const [saved, setSaved] = useState(false);
  const [filters, setFilters] = useState({});
  const [cards, setCards] = useState(null);
  const [revision, setRevision] = useState(0);
  const [modal, setModal] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const profile = cards?.[0];
  const filtered = Object.keys(filters).length > 0;
  const query = new URLSearchParams({ view: saved ? "saved" : "discover", limit: 5, ...filters }).toString();

  useEffect(() => {
    let active = true;
    setCards(null);
    setError("");
    api.get("/discovery?" + query)
      .then(data => { if (active) setCards(data.profiles); })
      .catch(err => {
        if (!active) return;
        if (err.status === 403) onUnavailable();
        else setError("Could not load profiles. Please try again.");
      });
    return () => { active = false; };
  }, [query, revision, onUnavailable]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 4000);
    return () => clearTimeout(timer);
  }, [notice]);

  function refresh() {
    setRevision(n => n + 1);
  }

  async function act(action, reason) {
    if (!profile || busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await api.post("/discovery/" + profile.user_id + "/actions", { action, reason });
      if (result.matched) setMatch(profile);
      else setNotice(feedback[action] || "");
    } catch (err) {
      if (err.status !== 409) {
        setError(err.message || "Could not save this action. Try again.");
        return;
      }
      setNotice("That profile is no longer available.");
    } finally {
      setBusy(false);
    }
    setModal("");
    setCards(cards.slice(1));
    // Each successful action removes the current card from this view on the server.
    if (cards.length === 1) refresh();
  }

  const titles = { filters: "Filters", profile: profile?.display_name + ", " + profile?.age, safety: "Block or report" };
  const errorMessage = error && <p role="alert" className="mb-2 p-3 bg-red-100 text-red-900 border-2 border-ink">{error}</p>;
  return (
    <section className="discovery-deck w-full max-w-md md:max-w-[820px]" aria-label="Discover people">
      <div className="flex justify-between items-center gap-2 mb-3 md:mb-4">
        <h1 className="font-pixel text-[14px] md:text-xl flex gap-2 items-center">
          <Compass className="hidden md:block" size={28} />{saved ? "Saved" : "Discover"}
        </h1>
        <div className="flex gap-2">
          <button className={"deck-button px-2 " + (saved ? "bg-sunny" : "bg-white")} disabled={busy}
            onClick={() => { setSaved(!saved); setNotice(""); }}>
            {saved ? <Compass size={18} /> : <Bookmark size={18} />}{saved ? "Discover" : "Saved"}
          </button>
          <button title="Filters" aria-label="Filters" disabled={busy} className={"deck-button " + (filtered ? "bg-sunny" : "bg-white")}
            onClick={() => setModal("filters")}><SlidersHorizontal size={20} /></button>
          <button title="Discovery settings" aria-label="Discovery settings" className="deck-button bg-white" disabled={busy}
            onClick={onSettings}><Settings size={20} /></button>
        </div>
      </div>
      {!modal && errorMessage}
      {profile ? (
        <ProfileCard key={profile.user_id} profile={profile} open={setModal} act={act} saved={saved} busy={busy} />
      ) : (
        <div className="bg-[#fff9e6] border-4 border-black shadow-neo text-center p-7 md:p-12 grid gap-4 justify-items-center">
          {!cards ? error ? <button className="deck-button bg-white px-4" onClick={refresh}>Retry</button>
            : <p role="status">Loading profiles...</p> : (
            <>
              {saved ? <Bookmark size={36} /> : <Compass size={36} />}
              <h2 className="font-pixel text-sm leading-relaxed">
                {filtered ? "No results for these filters" : saved ? "No saved profiles yet" : "No new profiles yet"}
              </h2>
              <p className="max-w-sm">
                {filtered ? "Try a wider search." : saved ? "Save someone in Discover to come back to their profile."
                  : "Discover checks both people's age ranges, gender preferences and relationship goals. Review your preferences or check back later."}
              </p>
              <button className="deck-button bg-sunny px-4" onClick={filtered ? () => setFilters({}) : saved ? () => setSaved(false) : refresh}>
                {filtered ? "Clear filters" : saved ? "Discover people" : "Refresh"} <ChevronRight size={18} />
              </button>
              {!saved && !filtered && (
                <button className="font-bold underline" onClick={onSettings}>Review preferences</button>
              )}
            </>
          )}
        </div>
      )}
      <div role="status" className="mt-3 text-center font-bold text-sm min-h-5">
        {notice || (profile && "Swipe left to skip or right to like")}
      </div>
      <Link className="block text-center underline font-bold text-sm" to="?preview=1">Preview my card</Link>
      {match && <MatchCelebration profile={match} close={() => setMatch(null)} />}
      {modal && (
        <Modal key={modal} title={titles[modal]} close={() => setModal("")}>
          {modal === "filters" && <Filters filters={filters} apply={values => { setFilters(values); setModal(""); }} />}
          {modal === "profile" && <FullProfile profile={profile} safety={() => setModal("safety")} />}
          {modal === "safety" && <Safety profile={profile} act={act} busy={busy} />}
          {modal === "safety" && errorMessage}
        </Modal>
      )}
    </section>
  );
}
