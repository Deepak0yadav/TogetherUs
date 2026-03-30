import { Link, useLocation } from "react-router-dom";
import { useAuthStore } from "../store/authStore";
import { PixelButton } from "./PixelUIComponents";

export default function PixelNavBar() {
  const user = useAuthStore((s) => s.user);
  const location = useLocation();
  const isHome = location.pathname === "/";
  let characterName = "";
  try {
    const stored = JSON.parse(localStorage.getItem("togetheros-character") || "null");
    characterName = typeof stored?.name === "string" ? stored.name.trim() : "";
  } catch {
    characterName = "";
  }
  const displayName = characterName || user?.name || user?.email?.split("@")[0] || "";

  return (
    <header
      className={`fixed top-0 left-0 right-0 px-6 py-3 flex items-center justify-between z-50 box-border ${
        isHome ? "" : "bg-cloud border-b-4 border-ink"
      }`}
      style={isHome ? { background: "transparent" } : undefined}
    >
      <Link to="/" className="no-underline flex items-center gap-2">
        <img
          src="/logo.png"
          alt="TogetherUs Logo"
          className="w-7 h-7 pixelated"
        />
        <span
          className={`font-pixel text-sm ${isHome ? "text-cloud" : "text-ink"}`}
          style={isHome ? { textShadow: "0 2px 8px rgba(0,0,0,0.7)" } : undefined}
        >
          TogetherUs
        </span>
      </Link>

      <nav className="flex items-center gap-3">
        {location.pathname !== "/aboutUs" && (
          <Link
            to="/aboutUs"
            className={`font-pixel text-[10px] no-underline px-3 py-2 transition-none uppercase ${
              isHome
                ? "text-cloud hover:bg-ink hover:text-cloud"
                : "text-ink hover:bg-ink hover:text-cloud"
            }`}
            style={isHome ? { textShadow: "0 2px 8px rgba(0,0,0,0.7)" } : undefined}
          >
            About Us
          </Link>
        )}
        {user ? (
          <>
            {displayName && (
              <span
                className={`font-pixel text-[9px] px-2 py-1 border-2 border-ink uppercase ${
                  isHome ? "text-cloud bg-ink/40" : "text-ink bg-sky/15"
                }`}
                style={isHome ? { textShadow: "0 2px 8px rgba(0,0,0,0.7)" } : undefined}
                title={displayName}
              >
                {displayName}
              </span>
            )}
            {location.pathname !== "/home" && (
              <Link
                to="/home"
                className="font-pixel text-[10px] text-ink no-underline px-3 py-2 hover:bg-ink hover:text-cloud transition-none uppercase"
              >
                Your Space
              </Link>
            )}
            <PixelButton
              onClick={() => useAuthStore.getState().logout()}
              variant="ghost"
              className="text-[10px] px-3 py-2"
            >
              Logout
            </PixelButton>
          </>
        ) : null}
      </nav>
    </header>
  );
}
