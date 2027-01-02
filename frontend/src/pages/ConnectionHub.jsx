import { Link, NavLink } from "react-router-dom";
import DateHome, { Wordmark } from "../components/DateHome";
import { DoorOpen, Compass, Heart, Home, MessageCircle, User } from "lucide-react";
import BrowserSettings from "../components/BrowserSettings";
import MatchChats from "../components/MatchChats";
import useMatchChats from "../hooks/useMatchChats";
import LikesInbox from "../components/LikesInbox";
import DiscoverySettings from "../components/DiscoverySettings";
import { useAuthStore } from "../store/authStore";

const tabs = [
  { path: "home", title: "Home", icon: Home },
  { path: "discover", title: "Discover", icon: Compass },
  { path: "likes", title: "Likes", icon: Heart },
  { path: "chats", title: "Chats", icon: MessageCircle },
  { path: "account", title: "Account", icon: User },
];

function HubPanel({ tab, user }) {
  const { icon: Icon, title } = tabs.find((item) => item.path === tab);
  const hasProfile = user.hasProfile;
  const copy = {
    account: user.email || user.name,
    discover: "Create an optional profile to meet people, even when they are offline. Private rooms work without a profile.",
    likes: "Set up an optional Discover profile to exchange likes and see who you match with.",
    chats: "Create an optional Discover profile to message your matches. You can also chat in a private room without a profile.",
  };
  return (
    <section className="w-full max-w-md bg-[#fff9e6] border-4 border-ink shadow-neo p-6 sm:p-9 text-center">
      <Icon className="mx-auto mb-5" size={40} aria-hidden="true" />
      <h1 className="font-pixel text-lg">{title}</h1>
      <p className="my-5 break-words">{copy[tab]}</p>
      <Link
        to={hasProfile ? "/profile" : "/create-profile"}
        state={{ from: tab === "account" ? "/profile" : "/discover" }}
        className="block border-4 border-ink bg-sunny text-ink no-underline shadow-neo-sm py-3 px-2 font-pixel text-[10px] leading-relaxed">
        {hasProfile ? "View my profile" : "Create discovery profile"}
      </Link>
      {tab === "chats" && (
        <Link className="block mt-5 underline" to="/room" state={{ showRoomSelection: true }}>Open private room</Link>
      )}
      {tab === "account" && hasProfile && (
        <Link className="block mt-5 underline" to="/discover?settings=1">Discovery visibility and age preferences</Link>
      )}
      {tab === "discover" && (
        <Link className="inline-block mt-5 underline" to="/home">Maybe later</Link>
      )}
      {tab === "account" && <BrowserSettings user={user} />}
      {tab === "account" && (
        <button className="mt-6 underline" onClick={() => useAuthStore.getState().logout()}>Log out</button>
      )}
    </section>
  );
}

export default function ConnectionHub({ tab }) {
  const user = useAuthStore((s) => s.user);
  const chatState = useMatchChats(user, tab === "chats");
  return (
    <div className="date-app">
      <header className="date-top">
        <Wordmark to="/home" />
        <Link to="/room" state={{ showRoomSelection: true }}><DoorOpen size={18} />Private room</Link>
      </header>
      <div className={tab === "home" ? "" : "date-content"}>
        {tab === "home" ? (
          <DateHome key={user.id} member={user.hasProfile} />
        ) : tab === "discover" && user.hasProfile ? (
          <DiscoverySettings key={user.id} />
        ) : tab === "likes" && user.hasProfile ? (
          <LikesInbox key={user.id} />
        ) : tab === "chats" && user.hasProfile ? (
          <MatchChats key={user.id} {...chatState} />
        ) : <HubPanel tab={tab} user={user} />}
      </div>
      <nav aria-label="Main" className="date-nav">
        {tabs.map(({ path, icon: Icon, title }) => (
          <NavLink key={path} to={'/' + path}
            className={({ isActive }) => isActive ? "selected" : ""}>
            <span className="relative">
              <Icon size={20} aria-hidden="true" />
              {path === "chats" && chatState.unread > 0 && (
                <span aria-label={chatState.unread + " unread messages"}
                  className="absolute -top-2 left-3 border-2 border-black rounded-full bg-[#ff9ec6] font-sans font-bold text-xs leading-4 px-1">
                  {chatState.unread > 99 ? "99+" : chatState.unread}
                </span>
              )}
            </span>
            {title}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
