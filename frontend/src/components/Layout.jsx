import { Outlet, Link, useLocation } from "react-router-dom";
import { useEffect } from "react";
import { useAuthStore } from "../store/authStore";
import { Wordmark } from "./DateHome";
import "./RouteTheme.css";

export function SiteBar() {
  const user = useAuthStore(s => s.user);
  const { pathname, state } = useLocation();
  const signUp = pathname.startsWith("/login");
  return (
    <header className="date-top">
      <Wordmark to={user ? "/home" : "/"} />
      {user ? <Link to="/home">Home</Link> :
        <Link state={state} to={signUp ? "/register" : "/login"}>{signUp ? "Create account" : "Log in"}</Link>}
    </header>
  );
}

export default function Layout() {
  const { pathname } = useLocation();
  const path = pathname.toLowerCase().replace(/\/+$/, "");
  const room = path === "/room";
  const standalone = ["", "/aboutus", "/privacy-policy", "/terms-of-service", "/home", "/discover", "/likes", "/chats", "/account"].includes(path);
  const profile = path === "/profile" || path === "/create-profile";
  useEffect(() => {
    if (!room) document.querySelector(".page-scroll")?.scrollTo({ top: 0 });
  }, [pathname, room]);

  if (room) return <div className="viewport-game date-room"><Outlet /></div>;
  return (
    <div className={"page-scroll relative " + (standalone ? "date-shell" : profile ? "date-shell date-profile" : "date-shell date-access")}>
      {!standalone && path !== "/create-profile" && <SiteBar />}
      <main key={pathname}><Outlet /></main>
    </div>
  );
}
