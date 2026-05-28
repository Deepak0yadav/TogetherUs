import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuthStore } from "../store/authStore";
import { getMyPublicProfile } from "../api/client";
import { detectTabletLikeDevice } from "../lib/deviceLayout";
import { getProfileAvatarSrc, getProfileInitial } from "../lib/profileAvatar";
import { PixelButton } from "./PixelUIComponents";
import ExitFeedbackModal from "./ExitFeedbackModal";

function getNavResponsiveProfile({
  width,
  height,
  isTabletLikeDevice,
  isPhoneViewport,
  isHome,
  isRoomSelectionPage,
  forceTabletLandingMode,
}) {
  if (forceTabletLandingMode) {
    return {
      headerClass: "h-10 sm:h-12 md:h-14 px-3 sm:px-5 md:px-8 py-2 sm:py-2.5",
      headerStyle: { paddingLeft: 16, paddingRight: 16 },
      brandClass: "gap-2 sm:gap-3 min-w-0",
      brandTextClass: "text-[10px] sm:text-xs md:text-sm",
      brandTextStyle: undefined,
      logoClass: "w-5 h-5 sm:w-6 sm:h-6 md:w-7 md:h-7",
      navClass: "flex-[0_1_52%] gap-2 sm:gap-3 md:gap-4 min-w-0",
      actionsClass: "flex items-center justify-end gap-2 sm:gap-3 md:gap-4 min-w-0 flex-1",
      linkClass:
        "font-pixel no-underline px-3.5 sm:px-3 md:px-4 py-2.5 sm:py-2 md:py-2.5 uppercase border-2 md:border-4 border-ink bg-cloud text-ink shadow-neo-sm md:shadow-neo hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all duration-100 cursor-pointer inline-flex items-center justify-center min-w-0 overflow-hidden text-ellipsis whitespace-nowrap",
      linkStyle: { fontSize: "9px" },
      buttonClass:
        "min-w-0 px-3.5 sm:px-3 md:px-4 py-2.5 sm:py-2 md:py-2.5 shadow-neo-sm overflow-hidden text-ellipsis whitespace-nowrap",
      buttonStyle: { fontSize: "9px" },
      logoutLabel: "Logout",
      aboutLabel: "About Us",
      spaceLabel: "Your Space",
    };
  }

  if (isTabletLikeDevice) {
    if (width >= 1180) {
      if (isRoomSelectionPage) {
        return {
          headerClass: "h-13 px-3 py-2",
          headerStyle: { paddingLeft: 14, paddingRight: 14 },
          brandClass: "gap-2 flex-[1_1_56%] min-w-0 pr-2",
          brandTextClass: "min-w-0 truncate whitespace-nowrap",
          brandTextStyle: { fontSize: "7px" },
          logoClass: "w-6 h-6 md:w-7 md:h-7",
          navClass: "flex-[0_1_44%] gap-1 min-w-0",
          actionsClass: "flex items-center justify-end gap-1 min-w-0 flex-1",
          linkClass:
            "font-pixel no-underline px-1.5 md:px-2 py-1 md:py-1.5 uppercase border-2 md:border-4 border-ink bg-cloud text-ink shadow-neo-sm hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all duration-100 cursor-pointer inline-flex items-center justify-center flex-1 basis-0 min-w-0 max-w-[76px] overflow-hidden text-ellipsis whitespace-nowrap leading-none",
          linkStyle: { fontSize: "6px" },
          buttonClass:
            "!flex-1 !basis-0 min-w-0 max-w-[76px] px-1.5 md:px-2 py-1 md:py-1.5 shadow-neo-sm overflow-hidden text-ellipsis whitespace-nowrap leading-none",
          buttonStyle: { fontSize: "6px" },
          logoutLabel: "Exit",
          aboutLabel: "About",
          spaceLabel: "Space",
        };
      }

      if (isHome) {
        return {
          headerClass: "h-13 px-3 py-2",
          headerStyle: { paddingLeft: 14, paddingRight: 14 },
          brandClass: "gap-2 flex-[1_1_58%] min-w-0 pr-2",
          brandTextClass: "min-w-0 truncate whitespace-nowrap",
          brandTextStyle: { fontSize: "7px" },
          logoClass: "w-6 h-6 md:w-7 md:h-7",
          navClass: "flex-[0_1_42%] gap-1 min-w-0",
          actionsClass: "flex items-center justify-end gap-1 min-w-0 flex-1",
          linkClass:
            "font-pixel no-underline px-1.5 md:px-2 py-1 md:py-1.5 uppercase border-2 md:border-4 border-ink bg-cloud text-ink shadow-neo-sm hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all duration-100 cursor-pointer inline-flex items-center justify-center flex-1 basis-0 min-w-0 max-w-[74px] overflow-hidden text-ellipsis whitespace-nowrap leading-none",
          linkStyle: { fontSize: "6px" },
          buttonClass:
            "!flex-1 !basis-0 min-w-0 max-w-[74px] px-1.5 md:px-2 py-1 md:py-1.5 shadow-neo-sm overflow-hidden text-ellipsis whitespace-nowrap leading-none",
          buttonStyle: { fontSize: "6px" },
          logoutLabel: "Exit",
          aboutLabel: "About",
          spaceLabel: "Space",
        };
      }

      return {
        headerClass: "h-14 px-5 py-2.5",
        headerStyle: { paddingLeft: 20, paddingRight: 20 },
        brandClass: "gap-2.5 flex-[1_1_44%] min-w-0 pr-3",
        brandTextClass: "min-w-0 truncate whitespace-nowrap text-[10px] md:text-[11px]",
        brandTextStyle: undefined,
        logoClass: "w-7 h-7 md:w-8 md:h-8",
        navClass: "flex-[0_1_56%] gap-2 md:gap-2.5 min-w-0",
        actionsClass: "flex items-center justify-end gap-2 md:gap-2.5 min-w-0 flex-1",
        linkClass:
          "font-pixel text-[9px] md:text-[10px] no-underline px-2.5 md:px-3 py-1.5 md:py-2 uppercase border-4 border-ink bg-cloud text-ink shadow-neo-sm hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all duration-100 cursor-pointer inline-flex items-center justify-center flex-none shrink min-w-0 max-w-[112px] overflow-hidden text-ellipsis whitespace-nowrap leading-none",
        buttonClass:
          "min-w-0 max-w-[112px] text-[9px] md:text-[10px] px-2.5 md:px-3 py-1.5 md:py-2 shadow-neo-sm overflow-hidden text-ellipsis whitespace-nowrap leading-none",
        logoutLabel: "Logout",
        aboutLabel: "About",
        spaceLabel: "Space",
      };
    }

    if (isRoomSelectionPage) {
      return {
        headerClass: "h-11 px-2 py-1.5",
        headerStyle: { paddingLeft: 10, paddingRight: 10 },
        brandClass: "gap-1.5 flex-[1_1_60%] min-w-0 pr-1.5",
        brandTextClass: "min-w-0 truncate whitespace-nowrap",
        brandTextStyle: { fontSize: "5px" },
        logoClass: "w-5 h-5 md:w-6 md:h-6",
        navClass: "flex-[0_1_40%] gap-0.5 min-w-0",
        actionsClass: "flex items-center justify-end gap-1 min-w-0 flex-1",
        linkClass:
          "font-pixel no-underline px-1 py-1 uppercase border-2 md:border-4 border-ink bg-cloud text-ink shadow-neo-sm hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all duration-100 cursor-pointer inline-flex items-center justify-center flex-1 basis-0 min-w-0 max-w-[64px] overflow-hidden text-ellipsis whitespace-nowrap leading-none",
        linkStyle: { fontSize: "5px" },
        buttonClass:
          "!flex-1 !basis-0 min-w-0 max-w-[64px] px-1 py-1 shadow-neo-sm overflow-hidden text-ellipsis whitespace-nowrap leading-none",
        buttonStyle: { fontSize: "5px" },
        logoutLabel: "Exit",
        aboutLabel: "About",
        spaceLabel: "Space",
      };
    }

    if (isHome) {
      return {
        headerClass: "h-11 px-2 py-1.5",
        headerStyle: { paddingLeft: 10, paddingRight: 10 },
        brandClass: "gap-1.5 flex-[1_1_60%] min-w-0 pr-1.5",
        brandTextClass: "min-w-0 truncate whitespace-nowrap",
        brandTextStyle: { fontSize: "5px" },
        logoClass: "w-5 h-5 md:w-6 md:h-6",
        navClass: "flex-[0_1_40%] gap-0.5 min-w-0",
        actionsClass: "flex items-center justify-end gap-1 min-w-0 flex-1",
        linkClass:
          "font-pixel no-underline px-1 py-1 uppercase border-2 md:border-4 border-ink bg-cloud text-ink shadow-neo-sm hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all duration-100 cursor-pointer inline-flex items-center justify-center flex-1 basis-0 min-w-0 max-w-[62px] overflow-hidden text-ellipsis whitespace-nowrap leading-none",
        linkStyle: { fontSize: "5px" },
        buttonClass:
          "!flex-1 !basis-0 min-w-0 max-w-[62px] px-1 py-1 shadow-neo-sm overflow-hidden text-ellipsis whitespace-nowrap leading-none",
        buttonStyle: { fontSize: "5px" },
        logoutLabel: "Exit",
        aboutLabel: "About",
        spaceLabel: "Space",
      };
    }

    return {
      headerClass: "h-12 px-3 py-2",
      headerStyle: { paddingLeft: 14, paddingRight: 14 },
      brandClass: "gap-2 flex-[1_1_48%] min-w-0 pr-2",
      brandTextClass: "min-w-0 truncate whitespace-nowrap text-[8px] md:text-[9px]",
      brandTextStyle: undefined,
      logoClass: "w-6 h-6 md:w-7 md:h-7",
      navClass: "flex-[0_1_52%] gap-1 md:gap-1.5 min-w-0",
      actionsClass: "flex items-center justify-end gap-1 md:gap-1.5 min-w-0 flex-1",
      linkClass:
        "font-pixel text-[8px] md:text-[9px] no-underline px-1.5 md:px-2 py-1.5 md:py-2 uppercase border-4 border-ink bg-cloud text-ink shadow-neo-sm hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all duration-100 cursor-pointer inline-flex items-center justify-center flex-none shrink min-w-0 max-w-[88px] overflow-hidden text-ellipsis whitespace-nowrap leading-none",
      buttonClass:
        "min-w-0 max-w-[88px] text-[8px] md:text-[9px] px-1.5 md:px-2 py-1.5 md:py-2 shadow-neo-sm overflow-hidden text-ellipsis whitespace-nowrap leading-none",
      logoutLabel: "Logout",
      aboutLabel: "About",
      spaceLabel: "Space",
    };
  }

  if (isPhoneViewport) {
    if (width <= 360) {
      return {
        headerClass: "h-11 px-2 py-1",
        headerStyle: undefined,
        brandClass: "gap-1 flex-[1_1_42%] min-w-0 pr-1",
        brandTextClass: "min-w-0 truncate whitespace-nowrap",
        brandTextStyle: { fontSize: "9px", maxWidth: "100%" },
        logoClass: "w-5 h-5",
        navClass: "flex-[0_1_58%] gap-0.5 min-w-0",
        actionsClass: "flex items-center justify-end gap-1 min-w-0 flex-1",
        linkClass:
          "font-pixel no-underline px-1 py-1 uppercase border-2 border-ink bg-cloud text-ink shadow-neo-sm hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all duration-100 cursor-pointer inline-flex items-center justify-center min-w-0 min-h-[30px] max-w-[62px] overflow-hidden text-ellipsis whitespace-nowrap leading-none",
        linkStyle: { fontSize: "7px" },
        buttonClass:
          "!flex-1 !basis-0 min-w-0 max-w-[62px] px-1 py-1 min-h-[30px] shadow-neo-sm overflow-hidden text-ellipsis whitespace-nowrap leading-none",
        buttonStyle: { fontSize: "7px" },
        logoutLabel: "Exit",
        aboutLabel: "About",
        spaceLabel: "Space",
      };
    }

    if (width <= 430) {
      return {
        headerClass: "h-11 px-2.5 py-1",
        headerStyle: undefined,
        brandClass: "gap-1.25 flex-[1_1_44%] min-w-0 pr-1.5",
        brandTextClass: "min-w-0 truncate whitespace-nowrap",
        brandTextStyle: { fontSize: "10px", maxWidth: "100%" },
        logoClass: "w-6 h-6",
        navClass: "flex-[0_1_56%] gap-0.75 min-w-0",
        actionsClass: "flex items-center justify-end gap-1 min-w-0 flex-1",
        linkClass:
          "font-pixel no-underline px-1.5 py-1.25 uppercase border-2 border-ink bg-cloud text-ink shadow-neo-sm hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all duration-100 cursor-pointer inline-flex items-center justify-center min-w-0 min-h-[31px] max-w-[72px] overflow-hidden text-ellipsis whitespace-nowrap leading-none",
        linkStyle: { fontSize: "8px" },
        buttonClass:
          "!flex-1 !basis-0 min-w-0 max-w-[72px] px-1.5 py-1.25 min-h-[31px] shadow-neo-sm overflow-hidden text-ellipsis whitespace-nowrap leading-none",
        buttonStyle: { fontSize: "8px" },
        logoutLabel: "Exit",
        aboutLabel: "About",
        spaceLabel: "Space",
      };
    }

    const isShortPhone = height > 0 && height <= 760;
    return {
      headerClass: "h-11 px-3 py-1.5",
      headerStyle: undefined,
      brandClass: "gap-1.5 flex-[1_1_46%] min-w-0 pr-2",
      brandTextClass: "min-w-0 truncate whitespace-nowrap",
      brandTextStyle: {
        fontSize: isShortPhone ? "10px" : "11px",
        maxWidth: "100%",
      },
      logoClass: "w-6 h-6",
      navClass: "flex-[0_1_54%] gap-1 min-w-0",
      actionsClass: "flex items-center justify-end gap-1.5 min-w-0 flex-1",
      linkClass:
        "font-pixel no-underline px-2 py-1.25 uppercase border-2 border-ink bg-cloud text-ink shadow-neo-sm hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all duration-100 cursor-pointer inline-flex items-center justify-center min-w-0 min-h-[32px] max-w-[84px] overflow-hidden text-ellipsis whitespace-nowrap leading-none",
      linkStyle: { fontSize: "8px" },
      buttonClass:
        "!flex-1 !basis-0 min-w-0 max-w-[84px] px-2 py-1.25 min-h-[32px] shadow-neo-sm overflow-hidden text-ellipsis whitespace-nowrap leading-none",
      buttonStyle: { fontSize: "8px" },
      logoutLabel: "Exit",
      aboutLabel: "About",
      spaceLabel: "Your Space",
    };
  }

    return {
      headerClass: "h-10 sm:h-12 md:h-14 px-3 sm:px-5 md:px-8 py-2 sm:py-2.5",
      headerStyle: undefined,
      brandClass: "gap-2 sm:gap-3 min-w-0",
      brandTextClass: "text-[10px] sm:text-xs md:text-sm",
      brandTextStyle: undefined,
      logoClass: "w-5 h-5 sm:w-6 sm:h-6 md:w-7 md:h-7",
      navClass: "flex-[0_1_52%] gap-2 sm:gap-3 md:gap-4 min-w-0",
      actionsClass: "flex items-center justify-end gap-2 sm:gap-3 md:gap-4 min-w-0 flex-1",
      linkClass:
      "font-pixel text-[12px] sm:text-[10px] md:text-[11px] no-underline px-3.5 sm:px-3 md:px-4 py-2.5 sm:py-2 md:py-2.5 uppercase border-2 md:border-4 border-ink bg-cloud text-ink shadow-neo-sm md:shadow-neo hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all duration-100 cursor-pointer inline-flex items-center justify-center min-w-0 overflow-hidden text-ellipsis whitespace-nowrap",
      linkStyle: undefined,
      buttonClass:
      "min-w-0 text-[12px] sm:text-[10px] md:text-[11px] px-3.5 sm:px-3 md:px-4 py-2.5 sm:py-2 md:py-2.5 shadow-neo-sm overflow-hidden text-ellipsis whitespace-nowrap",
      buttonStyle: undefined,
      logoutLabel: "Logout",
      aboutLabel: "About Us",
      spaceLabel: "Your Space",
    };
  }

export default function PixelNavBar() {
  const user = useAuthStore((s) => s.user);
  const location = useLocation();
  const isSkyDescentRoute = location.pathname === "/app";
  const isHome = location.pathname === "/";
  const isRoomSelectionPage = location.pathname === "/home";
  const [isTabletLikeDevice, setIsTabletLikeDevice] = useState(false);
  const [isPhoneViewport, setIsPhoneViewport] = useState(false);
  const [phoneViewportHeight, setPhoneViewportHeight] = useState(0);
  const [viewportWidth, setViewportWidth] = useState(0);
  const [isCompactNav, setIsCompactNav] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [exitModalOpen, setExitModalOpen] = useState(false);
  const [hasPublicProfile, setHasPublicProfile] = useState(
    Boolean(user?.hasProfile),
  );
  const [profileAvatarSrc, setProfileAvatarSrc] = useState("");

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
      setViewportWidth(viewportWidth);
      const compactMode = viewportWidth < 1100 || isTablet;
      setIsCompactNav(compactMode);
      if (!compactMode) {
        setIsMenuOpen(false);
      }
    };

    handleResize();
    window.addEventListener("resize", handleResize);
    window.visualViewport?.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("resize", handleResize);
      window.visualViewport?.removeEventListener("resize", handleResize);
    };
  }, []);

  useEffect(() => {
    setIsMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    let cancelled = false;

    async function loadProfileAvatar() {
      if (!user?.id) {
        setHasPublicProfile(false);
        setProfileAvatarSrc("");
        return;
      }

      if (user?.hasProfile === false) {
        setHasPublicProfile(false);
        setProfileAvatarSrc("");
        return;
      }

      try {
        const response = await getMyPublicProfile();
        if (cancelled) return;

        const profile = response?.profile ?? null;
        const isComplete = Boolean(profile?.is_complete);
        setHasPublicProfile(isComplete);

        if (!isComplete) {
          setProfileAvatarSrc("");
          return;
        }

        setProfileAvatarSrc(getProfileAvatarSrc(profile));
      } catch {
        if (cancelled) return;
        const fallbackHasProfile = Boolean(user?.hasProfile);
        setHasPublicProfile(fallbackHasProfile);
        setProfileAvatarSrc(fallbackHasProfile ? getProfileAvatarSrc(user) : "");
      }
    }

    loadProfileAvatar();
    return () => {
      cancelled = true;
    };
  }, [user?.hasProfile, user?.id]);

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
  const showProfileAvatar = Boolean(hasPublicProfile && profileAvatarSrc);
  const profileInitial = getProfileInitial({ ...user, display_name: displayName }, "M");
  const forceTabletLandingMode =
    Boolean(user) && isHome && viewportWidth >= 768 && viewportWidth <= 1366;
  const responsiveProfile = getNavResponsiveProfile({
    width: viewportWidth,
    height: phoneViewportHeight,
    isTabletLikeDevice,
    isPhoneViewport,
    isHome,
    isRoomSelectionPage,
    forceTabletLandingMode,
  });
  const headerStyle = {
    ...(responsiveProfile.headerStyle || {}),
    background: isSkyDescentRoute ? "transparent" : "#ffffff",
    borderBottom: isSkyDescentRoute ? "none" : "2px solid #000000",
    boxShadow: isSkyDescentRoute ? "none" : "0 2px 0 rgba(0, 0, 0, 0.12)",
  };
  const glassToggleClass =
    "font-pixel text-[9px] uppercase text-cloud border-2 border-white/45 px-3 py-2 inline-flex items-center gap-2 rounded-md bg-white/12 backdrop-blur-md shadow-[0_10px_28px_rgba(15,23,42,0.28)] hover:bg-white/20 transition-colors duration-150";
  const glassDropdownClass =
    "absolute right-0 top-[calc(100%+8px)] z-[80] w-[min(92vw,260px)] border-2 border-white/40 bg-slate-900/30 backdrop-blur-lg rounded-lg shadow-[0_18px_40px_rgba(15,23,42,0.38)] p-2.5 flex flex-col gap-2";
  const glassLinkClass =
    "font-pixel no-underline text-[8px] uppercase border-2 border-white/45 bg-white/12 text-cloud px-2.5 py-2 rounded-md inline-flex items-center justify-center hover:bg-white/20 transition-colors duration-150";
  const desktopGlassActionClass =
    "font-pixel text-[8px] sm:text-[9px] md:text-[10px] no-underline uppercase border-2 border-white/45 bg-white/12 text-cloud px-2.5 sm:px-3 md:px-4 py-1.5 sm:py-2 rounded-md inline-flex items-center justify-center backdrop-blur-md shadow-[0_8px_24px_rgba(15,23,42,0.28)] hover:bg-white/20 transition-colors duration-150 min-w-0 overflow-hidden text-ellipsis whitespace-nowrap";
  const appMenuTriggerClass =
    "h-11 px-1.5 pr-2 border-2 border-white/55 bg-white/16 text-cloud rounded-md backdrop-blur-md shadow-[0_10px_28px_rgba(15,23,42,0.28)] inline-flex items-center gap-1.5 transition-all hover:-translate-y-[1px] hover:bg-white/24 active:translate-y-[1px] active:translate-x-[1px]";
  const appGlassActionClass =
    "hidden sm:inline-flex h-11 items-center justify-center font-pixel text-[8px] sm:text-[9px] uppercase no-underline border-2 border-white/55 bg-white/16 text-cloud rounded-md px-4 sm:px-5 backdrop-blur-md shadow-[0_10px_28px_rgba(15,23,42,0.28)] transition-all hover:-translate-y-[1px] hover:bg-white/24 active:translate-y-[1px] active:translate-x-[1px]";
  const appMenuDropdownClass =
    "absolute right-0 top-[calc(100%+8px)] z-[80] w-44 bg-white/16 border-2 border-white/55 rounded-md backdrop-blur-lg shadow-[0_18px_40px_rgba(15,23,42,0.38)] p-2 flex flex-col gap-2";
  const appMenuItemClass =
    "w-full h-8 px-2 border-2 border-white/55 bg-white/18 text-cloud rounded-md backdrop-blur-md shadow-[0_8px_24px_rgba(15,23,42,0.22)] font-pixel text-[8px] uppercase inline-flex items-center justify-between gap-2 no-underline transition-all hover:-translate-y-[1px] hover:bg-white/28 active:translate-y-[1px]";
  const appMenuDangerItemClass =
    "w-full h-8 px-2 border-2 border-white/55 bg-[#ef4444]/78 text-cloud rounded-md backdrop-blur-md shadow-[0_8px_24px_rgba(15,23,42,0.28)] font-pixel text-[8px] uppercase inline-flex items-center justify-between gap-2 transition-all hover:-translate-y-[1px] hover:bg-[#ef4444]/90 active:translate-y-[1px]";

  if (user && isSkyDescentRoute) {
    return (
      <header
        className={`pixel-navbar fixed top-0 left-0 right-0 ${responsiveProfile.headerClass} flex items-center justify-between z-[60] box-border`}
        style={Object.keys(headerStyle).length > 0 ? headerStyle : undefined}>
        <Link
          to="/"
          className={`no-underline flex items-center ${responsiveProfile.brandClass}`}>
          <img
            src="/logo.png"
            alt="TogetherUs Logo"
            className={`pixelated flex-shrink-0 ${responsiveProfile.logoClass}`}
          />
          <span
            className={`font-pixel leading-none ${responsiveProfile.brandTextClass} text-ink`}
            style={{
              ...(responsiveProfile.brandTextStyle || {}),
            }}>
            TogetherUs
          </span>
        </Link>

        <div className="flex items-center justify-end gap-2 sm:gap-3 relative">
          {!location.pathname.startsWith("/public-space") ? (
            <Link
              to="/public-space"
              className={appGlassActionClass}
            >
              Events
            </Link>
          ) : null}

          <div className="relative">
            <button
              type="button"
              onClick={() => setIsMenuOpen((prev) => !prev)}
              aria-label="Toggle profile menu"
              aria-expanded={isMenuOpen}
              className={appMenuTriggerClass}
              title={displayName || "Profile menu"}
            >
              {showProfileAvatar ? (
                <img
                  src={profileAvatarSrc}
                  alt="Your profile avatar"
                  className="profile-avatar-circle h-7 w-7 object-contain border-2 border-white/70 bg-cloud"
                  onError={(event) => {
                    event.currentTarget.style.display = "none";
                    setProfileAvatarSrc("");
                  }}
                />
              ) : (
                <span className="profile-avatar-circle h-7 w-7 border-2 border-white/70 bg-[#111] font-pixel text-[8px] uppercase text-white inline-flex items-center justify-center">
                  {profileInitial}
                </span>
              )}
              <span className="inline-flex flex-col gap-[3px]" aria-hidden="true">
                <span className="w-3.5 h-[2px] bg-cloud" />
                <span className="w-3.5 h-[2px] bg-cloud" />
                <span className="w-3.5 h-[2px] bg-cloud" />
              </span>
            </button>

            {isMenuOpen ? (
              <div className={appMenuDropdownClass}>
                <Link
                  to="/profile"
                  onClick={() => setIsMenuOpen(false)}
                  className={appMenuItemClass}
                >
                  My Profile
                </Link>
                {!location.pathname.startsWith("/public-space") ? (
                  <Link
                    to="/public-space"
                    onClick={() => setIsMenuOpen(false)}
                    className={`${appMenuItemClass} sm:hidden`}
                  >
                    Events
                  </Link>
                ) : null}
                <button
                  type="button"
                  onClick={() => {
                    setIsMenuOpen(false);
                    setExitModalOpen(true);
                  }}
                  className={appMenuDangerItemClass}
                >
                  Logout
                </button>
              </div>
            ) : null}
          </div>
        </div>

        <ExitFeedbackModal
          isOpen={exitModalOpen}
          onConfirmExit={() => {
            setExitModalOpen(false);
            useAuthStore.getState().logout();
          }}
          onClose={() => setExitModalOpen(false)}
        />
      </header>
    );
  }

  return (
    <header
      className={`pixel-navbar fixed top-0 left-0 right-0 ${responsiveProfile.headerClass} flex items-center justify-between z-[60] box-border`}
      style={Object.keys(headerStyle).length > 0 ? headerStyle : undefined}>
      <Link
        to="/"
        className={`no-underline flex items-center ${responsiveProfile.brandClass}`}>
        <img
          src="/logo.png"
          alt="TogetherUs Logo"
          className={`pixelated flex-shrink-0 ${responsiveProfile.logoClass}`}
        />
        <span
          className={`font-pixel leading-none ${responsiveProfile.brandTextClass} text-ink`}
          style={{
            ...(responsiveProfile.brandTextStyle || {}),
          }}>
          TogetherUs
        </span>
      </Link>

      {user ? (
        isCompactNav ? (
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsMenuOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              aria-expanded={isMenuOpen}
              className={isSkyDescentRoute ? glassToggleClass : "font-pixel text-[9px] uppercase bg-cloud text-ink border-4 border-ink px-3 py-2 shadow-neo-sm inline-flex items-center gap-2"}
            >
              Menu
              <span className="inline-flex flex-col gap-[3px]">
                <span className={`w-3 h-[2px] ${isSkyDescentRoute ? "bg-cloud" : "bg-ink"}`} />
                <span className={`w-3 h-[2px] ${isSkyDescentRoute ? "bg-cloud" : "bg-ink"}`} />
                <span className={`w-3 h-[2px] ${isSkyDescentRoute ? "bg-cloud" : "bg-ink"}`} />
              </span>
            </button>

            {isMenuOpen ? (
              <div className={isSkyDescentRoute ? glassDropdownClass : "absolute right-0 top-[calc(100%+8px)] z-[80] w-[min(92vw,260px)] bg-cloud border-4 border-ink shadow-neo p-2.5 flex flex-col gap-2"}>
                {displayName || showProfileAvatar ? (
                  <Link
                    to="/profile"
                    onClick={() => setIsMenuOpen(false)}
                    className={isSkyDescentRoute
                      ? showProfileAvatar
                        ? "profile-avatar-circle inline-flex h-10 w-10 items-center justify-center p-0 border-2 border-white/35 bg-white/10 text-cloud no-underline hover:bg-white/20 transition-colors"
                        : "font-pixel text-[8px] uppercase px-2 py-1.5 border-2 border-white/35 bg-white/10 text-cloud rounded-md truncate no-underline hover:bg-white/20 transition-colors"
                      : showProfileAvatar
                          ? "profile-avatar-circle inline-flex h-10 w-10 items-center justify-center p-0 border-2 border-ink bg-sky/25 text-ink no-underline hover:bg-[#FFD12B] transition-colors"
                        : "font-pixel text-[8px] uppercase px-2 py-1.5 border-2 border-ink bg-sky/25 text-ink truncate no-underline hover:bg-[#FFD12B] transition-colors"}
                    title={displayName || "Profile"}
                  >
                    {showProfileAvatar ? (
                        <div className="profile-avatar-circle h-full w-full">
                        <img
                          src={profileAvatarSrc}
                          alt="Your profile avatar"
                          className="h-full w-full object-contain"
                          onError={(event) => {
                            event.currentTarget.style.display = "none";
                            setProfileAvatarSrc("");
                          }}
                        />
                      </div>
                    ) : (
                        <div className="profile-avatar-circle h-full w-full">
                        <span className="flex h-full w-full items-center justify-center bg-[#111] font-pixel text-[8px] uppercase text-white">
                          {profileInitial}
                        </span>
                      </div>
                    )}
                  </Link>
                ) : null}

                {!location.pathname.startsWith("/public-space") ? (
                  <Link
                    to="/public-space"
                    onClick={() => setIsMenuOpen(false)}
                    className={isSkyDescentRoute ? glassLinkClass : "font-pixel no-underline text-[8px] uppercase border-2 border-ink bg-cloud text-ink px-2.5 py-2 inline-flex items-center justify-center"}
                  >
                    Events
                  </Link>
                ) : null}

                <PixelButton
                  onClick={() => {
                    setIsMenuOpen(false);
                    setExitModalOpen(true);
                  }}
                  variant={isSkyDescentRoute ? "ghost" : "secondary"}
                  className={isSkyDescentRoute ? "w-full text-[8px] py-2 !text-cloud !border-white/45 !bg-white/12 !rounded-md hover:!bg-white/20" : "w-full text-[8px] py-2"}
                >
                  {responsiveProfile.logoutLabel}
                </PixelButton>
              </div>
            ) : null}
          </div>
        ) : (
          <nav
            className={`flex items-center justify-end ${responsiveProfile.navClass}`}>
            <div className={responsiveProfile.actionsClass}>
              {(displayName || showProfileAvatar) && !isTabletLikeDevice && (
                <Link
                  to="/profile"
                  className={isSkyDescentRoute
                    ? showProfileAvatar
                      ? "profile-avatar-circle hidden h-10 w-10 sm:inline-flex items-center justify-center p-0 border-2 border-white/35 bg-white/10 text-cloud backdrop-blur-md no-underline hover:bg-white/20 transition-colors"
                      : "hidden sm:inline-flex font-pixel text-[8px] md:text-[10px] uppercase px-3 md:px-4 py-1.5 md:py-2 border-2 border-white/35 bg-white/10 text-cloud rounded-md backdrop-blur-md max-w-[120px] sm:max-w-[150px] truncate no-underline hover:bg-white/20 transition-colors"
                    : showProfileAvatar
                      ? "profile-avatar-circle hidden sm:inline-flex h-10 w-10 md:h-11 md:w-11 items-center justify-center p-0 border-2 md:border-4 border-ink bg-cloud text-ink shadow-neo-sm no-underline hover:bg-[#FFD12B] transition-colors"
                      : "hidden sm:inline-flex font-pixel text-[9px] md:text-[11px] px-3 md:px-4 py-2 md:py-2.5 border-2 md:border-4 border-ink uppercase bg-cloud text-ink shadow-neo-sm max-w-[120px] sm:max-w-[150px] truncate no-underline hover:bg-[#FFD12B] transition-colors"}
                  title={displayName || "Profile"}>
                  {showProfileAvatar ? (
                    <div className="profile-avatar-circle h-full w-full">
                      <img
                        src={profileAvatarSrc}
                        alt="Your profile avatar"
                        className="h-full w-full object-contain"
                        onError={(event) => {
                          event.currentTarget.style.display = "none";
                          setProfileAvatarSrc("");
                        }}
                      />
                    </div>
                  ) : (
                    <div className="profile-avatar-circle h-full w-full">
                      <span className="flex h-full w-full items-center justify-center bg-[#111] font-pixel text-[8px] uppercase text-white">
                        {profileInitial}
                      </span>
                    </div>
                  )}
                </Link>
              )}
              {!location.pathname.startsWith("/public-space") && (
                <Link
                  to="/public-space"
                  className={isSkyDescentRoute ? desktopGlassActionClass : responsiveProfile.linkClass}
                  style={isSkyDescentRoute ? undefined : responsiveProfile.linkStyle}>
                  Events
                </Link>
              )}
              <PixelButton
                onClick={() => setExitModalOpen(true)}
                variant={isSkyDescentRoute ? "ghost" : "secondary"}
                className={isSkyDescentRoute ? `${desktopGlassActionClass} !px-3 sm:!px-3.5 md:!px-4` : responsiveProfile.buttonClass}
                style={isSkyDescentRoute ? undefined : responsiveProfile.buttonStyle}>
                {responsiveProfile.logoutLabel}
              </PixelButton>
            </div>
          </nav>
        )
      ) : null}

      {/* Exit-intent feedback interceptor */}
      <ExitFeedbackModal
        isOpen={exitModalOpen}
        onConfirmExit={() => {
          setExitModalOpen(false);
          useAuthStore.getState().logout();
        }}
        onClose={() => setExitModalOpen(false)}
      />
    </header>
  );
}
