import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuthStore } from "../store/authStore";
import { detectTabletLikeDevice } from "../lib/deviceLayout";
import { PixelButton } from "./PixelUIComponents";

export default function PixelNavBar() {
  const user = useAuthStore((s) => s.user);
  const location = useLocation();
  const isHome = location.pathname === "/";
  const [isTabletLikeDevice, setIsTabletLikeDevice] = useState(false);
  const [isPhoneViewport, setIsPhoneViewport] = useState(false);

  useEffect(() => {
    const handleResize = () => {
      const isTablet = detectTabletLikeDevice();
      setIsTabletLikeDevice(isTablet);
      const ua = navigator.userAgent || "";
      const coarsePointer = window.matchMedia?.("(pointer: coarse)")?.matches;
      const viewportWidth = Math.min(
        window.innerWidth || Number.MAX_SAFE_INTEGER,
        window.visualViewport?.width || Number.MAX_SAFE_INTEGER,
      );
      const isPhoneUa = /Android.*Mobile|iPhone|iPod|Mobile/i.test(ua) && !/iPad/i.test(ua);
      setIsPhoneViewport(Boolean(!isTablet && coarsePointer && isPhoneUa && viewportWidth < 768));
    };

    handleResize();
    window.addEventListener("resize", handleResize);
    window.visualViewport?.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("resize", handleResize);
      window.visualViewport?.removeEventListener("resize", handleResize);
    };
  }, []);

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
  const compactNavBoxClass = `${navBoxClass} px-2.5 md:px-3 py-2 md:py-2 min-w-0`;
  const landingTabletNavBoxClass = `${compactNavBoxClass} min-w-[110px]`;
  const landingPhoneNavBoxClass = `${navBoxClass} text-[8px] px-1 py-1 min-h-[27px] min-w-[52px] text-center leading-none whitespace-nowrap`;
  const landingPhonePixelButtonClass = "text-[8px] px-1 py-1 min-h-[27px] min-w-[52px] text-center leading-none whitespace-nowrap shadow-neo-sm";
  const headerStyle = {
    ...(isTabletLikeDevice ? { paddingLeft: 16, paddingRight: 16 } : {}),
    ...(isHome ? { background: "transparent" } : {}),
  };
  const showLandingPhoneLayout = isHome && isPhoneViewport;
  const linkButtonClass = isHome && isTabletLikeDevice
    ? landingTabletNavBoxClass
    : showLandingPhoneLayout
      ? landingPhoneNavBoxClass
      : isTabletLikeDevice
        ? compactNavBoxClass
        : navBoxClass;

  return (
    <header
      className={`pixel-navbar fixed top-0 left-0 right-0 ${showLandingPhoneLayout ? "h-10 px-1.5 py-1" : "h-10 sm:h-12 md:h-14 px-3 sm:px-5 md:px-8 py-2 sm:py-2.5"} flex items-center justify-between z-[60] box-border ${isHome ? "" : "bg-cloud border-b-4 border-ink"
        }`}
      style={Object.keys(headerStyle).length > 0 ? headerStyle : undefined}>
      <Link
        to="/"
        className={`no-underline flex items-center min-w-0 ${showLandingPhoneLayout ? "gap-1 flex-[1_1_46%] mr-1" : "gap-2 sm:gap-3"}`}>
        <img
          src="/logo.png"
          alt="TogetherUs Logo"
          className={`pixelated flex-shrink-0 ${showLandingPhoneLayout ? "w-[clamp(1.45rem,6vw,1.85rem)] h-[clamp(1.45rem,6vw,1.85rem)]" : "w-5 h-5 sm:w-6 sm:h-6 md:w-7 md:h-7"}`}
        />
        <span
          className={`font-pixel leading-none truncate ${showLandingPhoneLayout ? "min-w-0" : "text-[10px] sm:text-xs md:text-sm"} ${isHome ? "text-cloud" : "text-ink"}`}
          style={showLandingPhoneLayout
            ? {
                fontSize: "clamp(10px, 3.3vw, 12px)",
                maxWidth: "100%",
                textShadow: "0 2px 8px rgba(0,0,0,0.7)",
              }
            : isHome
              ? { textShadow: "0 2px 8px rgba(0,0,0,0.7)" }
              : undefined}>
          TogetherUs
        </span>
      </Link>

      <nav
        className={`flex items-center min-w-0 flex-[0_1_54%] justify-end ${showLandingPhoneLayout ? "gap-0.5" : isTabletLikeDevice ? "gap-2" : "gap-2 sm:gap-3 md:gap-4"}`}>
        {location.pathname !== "/aboutUs" && (
          <Link
            to="/aboutUs"
            className={`${linkButtonClass} max-[340px]:hidden`}>
            {showLandingPhoneLayout ? "About" : isTabletLikeDevice ? "About" : "About Us"}
          </Link>
        )}
        {user ? (
          <>
            {displayName && !isTabletLikeDevice && (
              <span
                className="hidden sm:inline-flex font-pixel text-[9px] md:text-[11px] px-3 md:px-4 py-2 md:py-2.5 border-2 md:border-4 border-ink uppercase bg-cloud text-ink shadow-neo-sm max-w-[120px] sm:max-w-[150px] truncate"
                title={displayName}>
                {displayName}
              </span>
            )}
            {location.pathname !== "/home" && (
              <Link
                to="/home"
                className={linkButtonClass}>
                {showLandingPhoneLayout ? "Space" : isTabletLikeDevice ? "Space" : "Your Space"}
              </Link>
            )}
            <PixelButton
              onClick={() => useAuthStore.getState().logout()}
              variant="secondary"
              className={isHome && isTabletLikeDevice
                ? "text-[10px] md:text-[11px] px-2.5 md:px-3 py-2 md:py-2 shadow-neo-sm min-w-[110px]"
                : showLandingPhoneLayout
                ? landingPhonePixelButtonClass
                : isTabletLikeDevice
                ? "text-[10px] md:text-[11px] px-2.5 md:px-3 py-2 md:py-2 shadow-neo-sm"
                : "text-[12px] sm:text-[10px] md:text-[11px] px-3.5 sm:px-3 md:px-4 py-2.5 sm:py-2 md:py-2.5 shadow-neo-sm"}>
              {showLandingPhoneLayout ? "Exit" : isTabletLikeDevice ? "Log Out" : "Logout"}
            </PixelButton>
          </>
        ) : null}
      </nav>
    </header>
  );
}
