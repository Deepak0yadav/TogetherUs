import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuthStore } from "../store/authStore";
import { detectTabletLikeDevice } from "../lib/deviceLayout";
import { PixelButton } from "./PixelUIComponents";

export default function PixelNavBar() {
  const user = useAuthStore((s) => s.user);
  const location = useLocation();
  const isHome = location.pathname === "/";
  const isAboutPage = location.pathname === "/aboutUs";
  const isRoomSelectionPage = location.pathname === "/home";
  const isAuthPage =
    location.pathname === "/login" || location.pathname === "/register";
  const [isTabletLikeDevice, setIsTabletLikeDevice] = useState(false);
  const [isPhoneViewport, setIsPhoneViewport] = useState(false);
  const [phoneViewportHeight, setPhoneViewportHeight] = useState(0);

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
      const viewportHeight = Math.min(
        window.innerHeight || Number.MAX_SAFE_INTEGER,
        window.visualViewport?.height || Number.MAX_SAFE_INTEGER,
      );
      const isPhoneUa = /Android.*Mobile|iPhone|iPod|Mobile/i.test(ua) && !/iPad/i.test(ua);
      setIsPhoneViewport(Boolean(!isTablet && coarsePointer && isPhoneUa && viewportWidth < 768));
      setPhoneViewportHeight(viewportHeight);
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
  const headerStyle = {
    ...(isTabletLikeDevice ? { paddingLeft: 16, paddingRight: 16 } : {}),
    ...(isHome ? { background: "transparent" } : {}),
  };
  const showLandingPhoneLayout = isHome && isPhoneViewport;
  const showAboutPhoneLayout = isAboutPage && isPhoneViewport;
  const showRoomSelectionPhoneLayout = isRoomSelectionPage && isPhoneViewport;
  const showAuthPhoneLayout = isAuthPage && isPhoneViewport;
  const showCompactPhoneLayout =
    showLandingPhoneLayout ||
    showAboutPhoneLayout ||
    showRoomSelectionPhoneLayout ||
    showAuthPhoneLayout;
  const authViewportWidth = typeof window !== "undefined" ? window.innerWidth : 0;
  const isNarrowAboutPhone = showAboutPhoneLayout && authViewportWidth <= 390;
  const isNarrowRoomSelectionPhone =
    showRoomSelectionPhoneLayout && authViewportWidth <= 390;
  const isNarrowAuthPhone = showAuthPhoneLayout && authViewportWidth <= 380;
  const isVeryNarrowAuthPhone = showAuthPhoneLayout && authViewportWidth <= 370;
  const isShortLandingPhone = showLandingPhoneLayout && phoneViewportHeight > 0 && phoneViewportHeight <= 760;
  const isTallLandingPhone = showLandingPhoneLayout && phoneViewportHeight >= 830;
  const landingPhoneButtonSizeClass = isShortLandingPhone
    ? "text-[9px] px-1.5 py-1 min-h-[28px] min-w-[56px]"
    : isTallLandingPhone
      ? "text-[7px] px-1 py-1 min-h-[26px] min-w-[50px]"
      : "text-[8px] px-1 py-1 min-h-[27px] min-w-[52px]";
  const landingPhoneNavBoxClass = `${navBoxClass} ${landingPhoneButtonSizeClass} text-center leading-none whitespace-nowrap`;
  const landingPhonePixelButtonClass = `${landingPhoneButtonSizeClass} text-center leading-none whitespace-nowrap shadow-neo-sm`;
  const landingPhoneBrandStyle = isShortLandingPhone
    ? {
        fontSize: "11px",
        maxWidth: "100%",
        textShadow: "0 2px 8px rgba(0,0,0,0.7)",
      }
    : isTallLandingPhone
      ? {
          fontSize: "10px",
          maxWidth: "100%",
          textShadow: "0 2px 8px rgba(0,0,0,0.7)",
        }
      : {
          fontSize: "clamp(10px, 3vw, 11px)",
          maxWidth: "100%",
          textShadow: "0 2px 8px rgba(0,0,0,0.7)",
        };
  const authPhoneButtonSizeClass =
    isVeryNarrowAuthPhone
      ? "text-[11px] px-3 py-2 min-h-[36px] min-w-[92px]"
      : isNarrowAuthPhone
      ? "text-[10px] px-2.5 py-2 min-h-[35px] min-w-[86px]"
      : "text-[clamp(10px,3vw,11px)] px-[clamp(0.55rem,2.5vw,0.85rem)] py-[clamp(0.5rem,2vw,0.7rem)] min-h-[34px] min-w-[82px]";
  const authPhoneNavBoxClass = `${navBoxClass} ${authPhoneButtonSizeClass} text-center leading-none whitespace-nowrap`;
  const authPhonePixelButtonClass = `${authPhoneButtonSizeClass} text-center leading-none whitespace-nowrap shadow-neo-sm`;
  const authPhoneBrandStyle = {
    fontSize: isVeryNarrowAuthPhone
      ? "13px"
      : isNarrowAuthPhone
        ? "12px"
        : "clamp(12px, 4vw, 13px)",
    maxWidth: "100%",
  };
  const aboutPhoneButtonSizeClass = isNarrowAboutPhone
    ? "text-[9px] px-2 py-2 min-h-[34px] min-w-[94px]"
    : "text-[clamp(8px,2.5vw,9px)] px-[clamp(0.45rem,2vw,0.68rem)] py-[clamp(0.45rem,1.9vw,0.62rem)] min-h-[33px] min-w-[90px]";
  const aboutPhoneNavBoxClass = `${navBoxClass} ${aboutPhoneButtonSizeClass} text-center leading-none whitespace-nowrap`;
  const aboutPhonePixelButtonClass = `${aboutPhoneButtonSizeClass} text-center leading-none whitespace-nowrap shadow-neo-sm`;
  const aboutPhoneBrandStyle = {
    fontSize: isNarrowAboutPhone ? "12px" : "clamp(11px, 3.6vw, 12px)",
    maxWidth: "100%",
  };
  const roomSelectionPhoneButtonSizeClass = isNarrowRoomSelectionPhone
    ? "text-[9px] px-2 py-2 min-h-[33px] min-w-[72px]"
    : "text-[clamp(8px,2.4vw,9px)] px-[clamp(0.42rem,1.9vw,0.65rem)] py-[clamp(0.42rem,1.8vw,0.6rem)] min-h-[32px] min-w-[68px]";
  const roomSelectionPhoneNavBoxClass = `${navBoxClass} ${roomSelectionPhoneButtonSizeClass} text-center leading-none whitespace-nowrap`;
  const roomSelectionPhonePixelButtonClass = `${roomSelectionPhoneButtonSizeClass} text-center leading-none whitespace-nowrap shadow-neo-sm`;
  const roomSelectionPhoneBrandStyle = {
    fontSize: isNarrowRoomSelectionPhone ? "11px" : "clamp(10px, 3.2vw, 11px)",
    maxWidth: "100%",
  };
  const compactBrandClass = showAuthPhoneLayout
    ? "gap-1.5 flex-[1_1_58%] mr-1"
    : showAboutPhoneLayout
      ? "gap-1.5 flex-[1_1_52%] mr-1"
    : showRoomSelectionPhoneLayout
      ? "gap-1.5 flex-[1_1_54%] mr-1"
    : showLandingPhoneLayout
      ? "gap-1.5 flex-[1_1_48%] mr-1.5"
      : "gap-2 sm:gap-3";
  const compactNavClass = showAuthPhoneLayout
    ? "flex-[0_1_42%] gap-0.5"
    : showAboutPhoneLayout
      ? "flex-[0_1_48%] gap-0.75"
    : showRoomSelectionPhoneLayout
      ? "flex-[0_1_46%] gap-0.5"
    : showLandingPhoneLayout
      ? "flex-[0_1_52%] gap-1"
      : isTabletLikeDevice
        ? "gap-2"
        : "gap-2 sm:gap-3 md:gap-4";
  const linkButtonClass = isHome && isTabletLikeDevice
    ? landingTabletNavBoxClass
    : showLandingPhoneLayout
      ? landingPhoneNavBoxClass
      : showAboutPhoneLayout
        ? aboutPhoneNavBoxClass
      : showRoomSelectionPhoneLayout
        ? roomSelectionPhoneNavBoxClass
      : showAuthPhoneLayout
        ? authPhoneNavBoxClass
      : isTabletLikeDevice
        ? compactNavBoxClass
        : navBoxClass;

  return (
    <header
      className={`pixel-navbar fixed top-0 left-0 right-0 ${showCompactPhoneLayout ? "h-10 px-2 py-1" : "h-10 sm:h-12 md:h-14 px-3 sm:px-5 md:px-8 py-2 sm:py-2.5"} flex items-center justify-between z-[60] box-border ${isHome ? "" : "bg-cloud border-b-4 border-ink"
        }`}
      style={Object.keys(headerStyle).length > 0 ? headerStyle : undefined}>
      <Link
        to="/"
        className={`no-underline flex items-center min-w-0 ${showCompactPhoneLayout ? compactBrandClass : "gap-2 sm:gap-3"}`}>
        <img
          src="/logo.png"
          alt="TogetherUs Logo"
          className={`pixelated flex-shrink-0 ${showLandingPhoneLayout ? "w-[clamp(1.5rem,6vw,1.9rem)] h-[clamp(1.5rem,6vw,1.9rem)]" : showAboutPhoneLayout ? "w-[clamp(1.55rem,6.2vw,1.9rem)] h-[clamp(1.55rem,6.2vw,1.9rem)]" : showRoomSelectionPhoneLayout ? "w-[clamp(1.45rem,5.8vw,1.75rem)] h-[clamp(1.45rem,5.8vw,1.75rem)]" : showAuthPhoneLayout ? isVeryNarrowAuthPhone ? "w-8 h-8" : "w-[clamp(1.65rem,6.8vw,2rem)] h-[clamp(1.65rem,6.8vw,2rem)]" : "w-5 h-5 sm:w-6 sm:h-6 md:w-7 md:h-7"}`}
        />
        <span
          className={`font-pixel leading-none ${showAuthPhoneLayout || showAboutPhoneLayout ? "min-w-0 whitespace-nowrap" : showCompactPhoneLayout ? "min-w-0 truncate" : "text-[10px] sm:text-xs md:text-sm"} ${isHome ? "text-cloud" : "text-ink"}`}
          style={showLandingPhoneLayout
            ? landingPhoneBrandStyle
            : showAboutPhoneLayout
              ? aboutPhoneBrandStyle
            : showRoomSelectionPhoneLayout
              ? roomSelectionPhoneBrandStyle
            : showAuthPhoneLayout
              ? authPhoneBrandStyle
            : isHome
              ? { textShadow: "0 2px 8px rgba(0,0,0,0.7)" }
              : undefined}>
          TogetherUs
        </span>
      </Link>

      <nav
        className={`flex items-center min-w-0 justify-end ${showCompactPhoneLayout ? compactNavClass : "flex-[0_1_52%]"} ${showCompactPhoneLayout ? "" : isTabletLikeDevice ? "gap-2" : "gap-2 sm:gap-3 md:gap-4"}`}>
        {location.pathname !== "/aboutUs" && (
          <Link
            to="/aboutUs"
            className={linkButtonClass}>
            {showCompactPhoneLayout ? "About" : isTabletLikeDevice ? "About" : "About Us"}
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
                {showAboutPhoneLayout ? "Your Space" : showCompactPhoneLayout ? "Space" : isTabletLikeDevice ? "Space" : "Your Space"}
              </Link>
            )}
            <PixelButton
              onClick={() => useAuthStore.getState().logout()}
              variant="secondary"
              className={isHome && isTabletLikeDevice
                ? "text-[10px] md:text-[11px] px-2.5 md:px-3 py-2 md:py-2 shadow-neo-sm min-w-[110px]"
                : showAboutPhoneLayout
                ? aboutPhonePixelButtonClass
                : showRoomSelectionPhoneLayout
                ? roomSelectionPhonePixelButtonClass
                : showAuthPhoneLayout
                ? authPhonePixelButtonClass
                : showLandingPhoneLayout
                ? landingPhonePixelButtonClass
                : isTabletLikeDevice
                ? "text-[10px] md:text-[11px] px-2.5 md:px-3 py-2 md:py-2 shadow-neo-sm"
                : "text-[12px] sm:text-[10px] md:text-[11px] px-3.5 sm:px-3 md:px-4 py-2.5 sm:py-2 md:py-2.5 shadow-neo-sm"}>
              {showCompactPhoneLayout ? "Exit" : isTabletLikeDevice ? "Log Out" : "Logout"}
            </PixelButton>
          </>
        ) : null}
      </nav>
    </header>
  );
}
