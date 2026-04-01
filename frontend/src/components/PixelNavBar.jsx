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
  const displayName =
    characterName || user?.name || user?.email?.split("@")[0] || "";
  const navBoxClass =
    "font-pixel text-[7px] sm:text-[8px] md:text-[10px] no-underline px-1.5 sm:px-2 md:px-3 py-1 sm:py-1.5 md:py-2 uppercase border-2 md:border-4 border-ink bg-cloud text-ink shadow-neo-sm md:shadow-neo " +
    "hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all duration-100 cursor-pointer inline-flex items-center justify-center";

  return (
    <header
      className={`fixed top-0 left-0 right-0 h-10 sm:h-12 px-2 sm:px-4 md:px-6 py-1.5 sm:py-2 flex items-center justify-between z-50 box-border ${
        isHome ? "" : "bg-cloud border-b-4 border-ink"
      }`}
      style={isHome ? { background: "transparent" } : undefined}>
      <Link
        to="/"
        className="no-underline flex items-center gap-1.5 sm:gap-2 min-w-0">
        <img
          src="/logo.png"
          alt="TogetherUs Logo"
          className="w-4 h-4 sm:w-5 sm:h-5 md:w-6 md:h-6 pixelated"
        />
        <span
          className={`font-pixel text-[7px] sm:text-[10px] md:text-sm leading-none truncate ${isHome ? "text-cloud" : "text-ink"}`}
          style={
            isHome ? { textShadow: "0 2px 8px rgba(0,0,0,0.7)" } : undefined
          }>
          TogetherUs
        </span>
      </Link>

      <nav className="flex items-center gap-1 sm:gap-2 md:gap-3 min-w-0">
        {location.pathname !== "/aboutUs" && (
          <Link
            to="/aboutUs"
            className={`${navBoxClass} max-[390px]:hidden`}>
            About Us
          </Link>
        )}
        {user ? (
          <>
            {displayName && (
              <span
                className="hidden sm:inline-flex font-pixel text-[8px] md:text-[10px] px-2 md:px-3 py-1.5 md:py-2 border-2 md:border-4 border-ink uppercase bg-cloud text-ink shadow-neo-sm max-w-[120px] sm:max-w-[150px] truncate"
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
              className="text-[7px] sm:text-[9px] md:text-[10px] px-1.5 sm:px-2.5 md:px-3 py-1 sm:py-1.5 md:py-2 shadow-neo-sm">
              <span className="hidden sm:inline">Logout</span>
              <span className="sm:hidden">Out</span>
            </PixelButton>
          </>
        ) : null}
      </nav>
    </header>
  );
}
