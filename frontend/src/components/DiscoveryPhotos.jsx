import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getProfileInitial } from "../lib/profileAvatar";

function pixelAvatar(profile) {
  const selected = Number(/^(?:avatar-)?(\d{1,2})(?:\.png)?$/.exec(profile.avatar_selection)?.[1]);
  const seed = parseInt(profile.user_id.slice(0, 6), 16) || 0;
  const fallback = profile.gender === "female" ? 17 + seed % 16
    : profile.gender === "male" ? 1 + seed % 16 : 33 + seed % 8;
  const number = selected >= 1 && selected <= 40 ? selected : fallback;
  return "/avatars/pixel/avatar-" + String(number).padStart(2, "0") + ".png";
}

function imageUrl(value) {
  return typeof value === "string" && /^(?:https:\/\/|\/(?!\/)|data:image\/(?:jpeg|png|webp);base64,)/i.test(value);
}

// Mount a fresh gallery for each person so failed photos and gestures stay local.
export default function DiscoveryPhotos({ profile, onSwipe, busy, thumbnail = false }) {
  const [failed, setFailed] = useState([]);
  const [index, setIndex] = useState(0);
  const [offset, setOffset] = useState(0);
  const drag = useRef(null);
  const available = url => imageUrl(url) && !failed.includes(url);
  const photos = [...new Set([profile.avatar_url, ...(profile.additional_photo_urls || [])].filter(available))];
  const avatar = !photos.length;
  const src = photos[index] || [profile.custom_avatar_url, pixelAvatar(profile)].find(available);

  function start(event) {
    if (!onSwipe || busy || !event.isPrimary || event.button !== 0 || event.target.closest("button")) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
  }

  function finish(event) {
    const origin = drag.current;
    if (origin?.id !== event.pointerId) return;
    drag.current = null;
    setOffset(0);
    const dx = event.clientX - origin.x;
    if (event.type === "pointerup" && Math.abs(dx) >= 72 && Math.abs(dx) > Math.abs(event.clientY - origin.y)) {
      onSwipe(dx > 0 ? "like" : "skip");
    }
  }

  return (
    <div className={"discovery-media " + (avatar ? "is-avatar" : "")}
      onPointerDown={start}
      onPointerMove={event => {
        if (drag.current?.id === event.pointerId) setOffset(event.clientX - drag.current.x);
      }}
      onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}>
      {src ? (
        <img key={src} src={src} draggable={false} referrerPolicy="no-referrer"
          alt={profile.display_name + (avatar ? " avatar" : " photo " + (index + 1))}
          style={offset ? { transform: "translateX(" + offset * 0.35 + "px) rotate(" + offset / 28 + "deg)" } : undefined}
          onError={() => { setFailed(list => [...list, src]); setIndex(0); }} />
      ) : <span className="font-pixel text-5xl">{getProfileInitial(profile)}</span>}
      {!thumbnail && photos.length > 1 && (
        <>
          <div className="absolute inset-x-3 top-3 flex gap-1" aria-hidden="true">
            {photos.map((_, i) => <span key={i} className={"h-2 flex-1 border-2 border-black " + (i === index ? "bg-sunny" : "bg-white")} />)}
          </div>
          <button aria-label="Previous photo" className="deck-button bg-white absolute left-3" onClick={() => setIndex((index + photos.length - 1) % photos.length)}>
            <ChevronLeft />
          </button>
          <button aria-label="Next photo" className="deck-button bg-white absolute right-3" onClick={() => setIndex((index + 1) % photos.length)}>
            <ChevronRight />
          </button>
        </>
      )}
      {!thumbnail && profile.activity && (
        <span className="absolute left-3 bottom-3 text-xs font-bold bg-white border-2 border-black px-2 py-1 flex gap-2 items-center">
          <span className="w-2.5 h-2.5 bg-grass border border-black" />
          {profile.activity === "active_today" ? "Active today" : "Recently active"}
        </span>
      )}
      {Math.abs(offset) >= 72 && (
        <span className={"absolute font-pixel p-3 border-4 border-black " + (offset > 0 ? "bg-pink-300 -rotate-6" : "bg-white rotate-6")}>
          {offset > 0 ? "LIKE" : "SKIP"}
        </span>
      )}
    </div>
  );
}
