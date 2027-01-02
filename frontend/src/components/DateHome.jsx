import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Compass, DoorOpen, Heart, MapPin, Shuffle, Music, Clapperboard, Gamepad2, Coffee, Check, Copy } from "lucide-react";
import { api } from "../api/client";
import DiscoveryPhotos from "./DiscoveryPhotos";
import "./DateHome.css";

const ideas = [
  [Music, "Swap a soundtrack", "Pick a song that takes you back to a specific day. Play both and trade stories."],
  [Clapperboard, "Two trailers, one movie", "Each pick a trailer. Watch both together and vote on tonight’s movie."],
  [Gamepad2, "Best of three", "Play three quick rounds of a game. Whoever wins gets to ask a curious question."],
  [Coffee, "A café for two", "Bring your favorite drink to a video call. Plan a perfect Sunday together on a tiny budget."],
];

export function DateIdea() {
  const [index, setIndex] = useState(0);
  const [status, setStatus] = useState("");
  const [Icon, title, text] = ideas[index];
  async function copy() {
    try {
      await navigator.clipboard.writeText(title + " — " + text);
      setStatus("Copied");
    } catch {
      setStatus("Select the text to copy");
    }
  }
  return (
    <aside className="date-idea">
      <span className="idea-icon"><Icon size={25} /></span>
      <div aria-live="polite">
        <small>First date idea</small>
        <h2>{title}</h2>
        <p>{text}</p>
      </div>
      <div className="idea-tools">
        <button onClick={() => { setIndex((index + 1) % ideas.length); setStatus(""); }}><Shuffle size={17} />Another idea</button>
        <button onClick={copy} aria-label="Copy date idea" title="Copy date idea">{status === "Copied" ? <Check size={17} /> : <Copy size={17} />}{status}</button>
      </div>
    </aside>
  );
}

export function Wordmark({ to = "/" }) {
  return <Link className="date-brand" to={to}><span><Heart /><Heart /></span>TogetherUs</Link>;
}

function MyCard() {
  const [profile, setProfile] = useState(null);
  useEffect(() => {
    let active = true;
    api.get("/discovery/preview")
      .then(data => { if (active) setProfile(data.profile); })
      .catch(() => { if (active) setProfile(false); });
    return () => { active = false; };
  }, []);

  return (
    <Link className="date-portrait my-portrait" to="/discover?preview=1">
      {profile && <DiscoveryPhotos profile={profile} thumbnail />}
      <span>Your profile</span>
      <div className="portrait-caption">
        {profile && <strong>{profile.display_name}, {profile.age}</strong>}
        <p>Preview my card <ArrowRight size={16} /></p>
      </div>
    </Link>
  );
}

export default function DateHome({ member = false }) {
  return (
    <div className="date-home">
      <section className="date-hero" id="hero">
        <div className="date-copy">
          <small><Heart size={15} fill="currentColor" /> Dating on TogetherUs</small>
          <h1>Meet someone.<br /><em>Make a date.</em></h1>
          <p>Find someone who gets you. Then turn a match into a movie night, a playlist swap or a game for two.</p>
          <div className="date-links">
            <Link id="hero-get-started" to="/discover"><Compass size={20} />Discover people</Link>
            <Link to="/room" state={{ showRoomSelection: true }}><DoorOpen size={20} />Private room</Link>
          </div>
          <p className="date-note">Already have a room code? <Link to="/room" state={{ showRoomSelection: true }}>Join without a profile <ArrowRight size={15}/></Link></p>
        </div>
        <div className="date-art">
          {member ? <MyCard /> : (
            <>
              <div className="date-portrait">
                <img src="/date-example.png" alt="Illustrative dating profile" fetchPriority="high" />
                <span>Example profile</span>
                <div className="portrait-caption"><strong>Mira, 26</strong><p><MapPin size={16} /> Mumbai</p></div>
              </div>
              <div className="date-prompt"><small>My ideal first date</small><p>Trading songs until we forget what time it is.</p></div>
              <span className="date-heart"><Heart fill="currentColor" /></span>
            </>
          )}
          <svg className="date-rays" viewBox="0 0 64 64" aria-hidden="true"><path d="M10 34 17 5M26 42 51 15M34 55 61 49" /></svg>
        </div>
      </section>
      <DateIdea />
    </div>
  );
}
