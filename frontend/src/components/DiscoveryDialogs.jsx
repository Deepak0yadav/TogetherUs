import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Heart, Sparkles, X } from "lucide-react";
import DiscoveryPhotos from "./DiscoveryPhotos";
import "./DiscoveryDeck.css";

export function Modal({ title, close, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} aria-label={title} onCancel={close}
      className="discovery-modal m-auto border-4 border-black shadow-neo bg-[#fff9e6] text-ink">
      <div className="flex items-center justify-between gap-3 p-4 border-b-[3px] border-black bg-sunny">
        <h2 className="font-pixel text-sm leading-relaxed break-words min-w-0">{title}</h2>
        <button className="deck-button bg-white" aria-label="Close" onClick={close}><X /></button>
      </div>
      {children}
    </dialog>
  );
}

export function Interests({ profile, full }) {
  const shared = profile.shared_interests || [];
  const tags = [...shared, ...(profile.interests || []).filter(tag => !shared.includes(tag))];
  if (!tags.length) return null;
  return (
    <div>
      <p className="flex items-center gap-1.5 text-sm font-bold mb-2">
        <Sparkles size={16} />
        {shared.length ? shared.length + (shared.length === 1 ? " shared interest" : " shared interests") : "Interests"}
      </p>
      <div className="flex flex-wrap gap-1.5">
        {(full ? tags : tags.slice(0, 3)).map(tag => (
          <span key={tag} className={"border-2 border-black px-2 py-1 text-xs font-bold max-w-full break-words " +
            (shared.includes(tag) ? "bg-[#ffe680]" : "bg-white")}>{tag}</span>
        ))}
      </div>
    </div>
  );
}

export function FullProfile({ profile, safety }) {
  const details = [
    ["City", profile.city_region], ["Looking for", profile.relationship_intent],
    ["Personality", profile.personality], ["Languages", profile.languages?.join(", ")],
    ["Conversation style", profile.conversation_styles?.join(", ")],
  ];
  return (
    <>
      <DiscoveryPhotos profile={profile} />
      <div className="grid gap-4 p-5 break-words">
        {profile.bio && <p className="whitespace-pre-wrap">{profile.bio}</p>}
        <Interests profile={profile} full />
        <dl className="grid gap-2">
          {details.map(([label, value]) => value && (
            <div key={label}><dt className="font-bold text-sm">{label}</dt><dd>{value}</dd></div>
          ))}
        </dl>
        {safety && <button className="underline" onClick={safety}>Block or report</button>}
      </div>
    </>
  );
}

export function Safety({ profile, act, busy }) {
  const [reason, setReason] = useState("");
  return (
    <div className="p-5 grid gap-4">
      <p className="break-words">Blocking hides you and {profile.display_name} from each other in Discover and ends any match between you.</p>
      <button disabled={busy} className="deck-button bg-white" onClick={() => act("block")}>Block profile</button>
      <label>What happened?
        <textarea value={reason} maxLength={500} onChange={event => setReason(event.target.value)}
          placeholder="Describe the issue to our team" rows={3} />
      </label>
      <button className="deck-button bg-[#ffb7b7]" disabled={busy || !reason.trim()}
        onClick={() => act("report", reason)}>Report and block</button>
    </div>
  );
}

export function MatchCelebration({ profile, close }) {
  return (
    <Modal title="It's a match!" close={close}>
      <div className="p-6 text-center grid justify-items-center gap-5">
        <div className="match-portrait relative">
          <DiscoveryPhotos profile={profile} thumbnail />
          <Heart aria-hidden="true" size={52} className="absolute -right-4 -bottom-3 rotate-12" fill="#ff528c" />
          <Sparkles aria-hidden="true" size={40} className="absolute -left-5 -top-3" fill="#ffd12b" />
        </div>
        <p className="font-bold text-lg max-w-full break-words">You and {profile.display_name} liked each other!</p>
        {profile.shared_interests?.length > 0 && (
          <p className="max-w-full break-words">You both enjoy {profile.shared_interests.slice(0, 2).join(" and ")}.</p>
        )}
        <Link className="deck-button bg-[#ff9ec6] px-5 text-ink no-underline" to={"/chats?with=" + profile.user_id} onClick={close}>
          Send a message
        </Link>
        <Link className="font-bold underline text-ink" to="/likes?view=matches" onClick={close}>
          View matches
        </Link>
        <button className="font-bold underline" onClick={close}>Keep browsing</button>
      </div>
    </Modal>
  );
}
