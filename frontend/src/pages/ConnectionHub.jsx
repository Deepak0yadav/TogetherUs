import { Link, NavLink } from "react-router-dom";
import { ArrowRight, Compass, Heart, Home, MessageCircle, User } from "lucide-react";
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

function PathCard({ to, image, title, action, children, color }) {
  return (
    <Link to={to} state={to === "/room" ? { showRoomSelection: true } : undefined}
      className="group flex flex-col bg-[#fff9e6] text-ink no-underline border-4 border-ink shadow-neo transition-transform hover:-translate-y-1 focus-visible:outline-4 focus-visible:outline-white">
      <img src={image} alt="" className="w-full h-[clamp(60px,11dvh,148px)] sm:h-[clamp(145px,26dvh,245px)] object-cover object-[center_58%] border-b-4 border-ink" />
      <div className="flex flex-1 flex-col p-3 sm:p-6 gap-2 sm:gap-3">
        <h2 className="font-pixel text-[14px] sm:text-lg font-bold leading-relaxed">{title}</h2>
        <p className="text-[13px] sm:text-base leading-snug flex-1">{children}</p>
        <span className={`flex items-center justify-between border-[3px] border-ink px-3 py-2 font-pixel text-[11px] font-bold leading-relaxed uppercase ${color}`}>
          {action} <ArrowRight size={20} strokeWidth={3} aria-hidden="true" />
        </span>
      </div>
    </Link>
  );
}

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
    <div className="min-h-[100dvh] flex flex-col items-center justify-center px-4 pt-14 pb-20 sm:pt-20 sm:pb-28 text-ink bg-[radial-gradient(#ffffff42_1px,transparent_1px)] [background-size:16px_16px]">
      {tab === "home" ? (
        <div className="w-full max-w-4xl">
          <h1 className="font-pixel text-center text-[15px] sm:text-2xl font-bold leading-relaxed mb-3 sm:mb-9">
            How do you want to connect?
          </h1>
          <div className="grid sm:grid-cols-2 gap-4 sm:gap-8">
            <PathCard to="/discover" image="/window-scene.png" title="Discover People"
              action={user.hasProfile ? "Open Discover" : "Set up profile"} color="bg-[#ffb7d4]">
              {user.hasProfile ? "Find people with shared interests. Like each other to match." : "Set up an optional profile to start meeting people."}
            </PathCard>
            <PathCard to="/room" image="/final_island.png" title="Private Room"
              action="Create or join" color="bg-sunny">
              Invite someone by code or link. No profile needed.
            </PathCard>
          </div>
        </div>
      ) : tab === "discover" && user.hasProfile ? (
        <DiscoverySettings key={user.id} />
      ) : tab === "likes" && user.hasProfile ? (
        <LikesInbox key={user.id} />
      ) : tab === "chats" && user.hasProfile ? (
        <MatchChats key={user.id} {...chatState} />
      ) : <HubPanel tab={tab} user={user} />}
      <nav aria-label="Main" className="fixed bottom-0 inset-x-0 z-40 mx-auto grid grid-cols-5 max-w-xl bg-white border-ink border-t-4 sm:border-4 sm:bottom-5 sm:shadow-neo pb-[env(safe-area-inset-bottom)]">
        {tabs.map(({ path, icon: Icon, title }) => (
          <NavLink key={path} to={'/' + path}
            className={({ isActive }) => `flex flex-col items-center gap-2 py-3 text-ink no-underline font-pixel text-[10px] sm:text-xs ${isActive ? "bg-sunny" : "hover:bg-yellow-100"}`}>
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
