import { Link, useLocation } from "react-router-dom";
import { useAuthStore } from "../store/authStore";
import { PixelButton } from "./PixelUIComponents";

export default function PixelNavBar() {
  const user = useAuthStore((s) => s.user);
  const location = useLocation();
  const isHome = location.pathname === "/";
  let characterName = "";
  try {
    const stored = JSON.parse(
      localStorage.getItem("togetheros-character") || "null",
    );
    characterName = typeof stored?.name === "string" ? stored.name.trim() : "";
  } catch {
    characterName = "";
  }
  const rawName =
    characterName || user?.name || user?.email?.split("@")[0] || "";
  const displayName = rawName.split(" ")[0];
  const navBoxClass =
    "font-pixel text-[12px] sm:text-[10px] md:text-[11px] no-underline px-3.5 sm:px-3 md:px-4 py-2.5 sm:py-2 md:py-2.5 uppercase border-2 md:border-4 border-ink bg-cloud text-ink shadow-neo-sm md:shadow-neo " +
    "hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all duration-100 cursor-pointer inline-flex items-center justify-center";

  return (
    <header
      className={`fixed top-0 left-0 right-0 h-10 sm:h-12 md:h-14 px-3 sm:px-5 md:px-8 py-2 sm:py-2.5 flex items-center justify-between z-[60] box-border ${isHome ? "" : "bg-cloud border-b-4 border-ink"
        }`}
      style={isHome ? { background: "transparent" } : undefined}>
      <Link
        to="/"
        className="no-underline flex items-center gap-2 sm:gap-3 min-w-0">
        <img
          src="/logo.png"
          alt="TogetherUs Logo"
          className="w-5 h-5 sm:w-6 sm:h-6 md:w-7 md:h-7 pixelated flex-shrink-0"
        />
        <span
          className={`font-pixel text-[10px] sm:text-xs md:text-sm leading-none truncate ${isHome ? "text-cloud" : "text-ink"}`}
          style={
            isHome ? { textShadow: "0 2px 8px rgba(0,0,0,0.7)" } : undefined
          }>
          TogetherUs
        </span>
      </Link>

      <nav className="flex items-center gap-2 sm:gap-3 md:gap-4 min-w-0">
        {location.pathname !== "/aboutUs" && (
          <Link
            to="/aboutUs"
            className={`${navBoxClass} max-[340px]:hidden`}>
            About Us
          </Link>
        )}
        {user ? (
          <>
            {displayName && (
              <span
                className="hidden sm:inline-flex font-pixel text-[9px] md:text-[11px] px-3 md:px-4 py-2 md:py-2.5 border-2 md:border-4 border-ink uppercase bg-cloud text-ink shadow-neo-sm max-w-[120px] sm:max-w-[150px] truncate"
                title={displayName}>
                {displayName}
              </span>
            )}
            {location.pathname !== "/home" && (
              <Link
                to="/home"
                className={navBoxClass}>
                Your Space
              </Link>
            )}
            <PixelButton
              onClick={() => useAuthStore.getState().logout()}
              variant="secondary"
              className="text-[12px] sm:text-[10px] md:text-[11px] px-3.5 sm:px-3 md:px-4 py-2.5 sm:py-2 md:py-2.5 shadow-neo-sm">
              Logout
            </PixelButton>
          </>
        ) : null}
      </nav>
    </header>
  );
}
