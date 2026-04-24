import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuthStore } from "../store/authStore";
import { detectTabletLikeDevice } from "../lib/deviceLayout";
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
  const isHome = location.pathname === "/";
  const isRoomSelectionPage = location.pathname === "/home";
  const [isTabletLikeDevice, setIsTabletLikeDevice] = useState(false);
  const [isPhoneViewport, setIsPhoneViewport] = useState(false);
  const [phoneViewportHeight, setPhoneViewportHeight] = useState(0);
  const [viewportWidth, setViewportWidth] = useState(0);
  const [exitModalOpen, setExitModalOpen] = useState(false);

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
    ...(isHome ? { background: "transparent" } : {}),
  };

  return (
    <header
      className={`pixel-navbar fixed top-0 left-0 right-0 ${responsiveProfile.headerClass} flex items-center justify-between z-[60] box-border ${isHome ? "" : "bg-cloud border-b-4 border-ink"
        }`}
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
          className={`font-pixel leading-none ${responsiveProfile.brandTextClass} ${isHome ? "text-cloud" : "text-ink"}`}
          style={{
            ...(responsiveProfile.brandTextStyle || {}),
            ...(isHome ? { textShadow: "0 2px 8px rgba(0,0,0,0.7)" } : {}),
          }}>
          TogetherUs
        </span>
      </Link>

      <nav
        className={`flex items-center justify-end ${responsiveProfile.navClass}`}>
        <div className={responsiveProfile.actionsClass}>
          {location.pathname !== "/aboutUs" && (
            <Link
              to="/aboutUs"
              className={responsiveProfile.linkClass}
              style={responsiveProfile.linkStyle}>
              {responsiveProfile.aboutLabel}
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
                className={responsiveProfile.linkClass}
                style={responsiveProfile.linkStyle}>
                {responsiveProfile.spaceLabel}
              </Link>
            )}
            {!location.pathname.startsWith("/public-room") && !location.pathname.startsWith("/public-space") && (
              <>
                <Link
                  to="/public-space"
                  className={responsiveProfile.linkClass}
                  style={responsiveProfile.linkStyle}>
                  Events
                </Link>
                <Link
                  to="/public-room"
                  className={responsiveProfile.linkClass}
                  style={responsiveProfile.linkStyle}>
                  {isTabletLikeDevice ? "Public" : "Public Room"}
                </Link>
              </>
            )}
            <PixelButton
              onClick={() => setExitModalOpen(true)}
              variant="secondary"
              className={responsiveProfile.buttonClass}
              style={responsiveProfile.buttonStyle}>
              {responsiveProfile.logoutLabel}
            </PixelButton>

            {/* Exit-intent feedback interceptor */}
            <ExitFeedbackModal
              isOpen={exitModalOpen}
              onConfirmExit={() => {
                setExitModalOpen(false);
                useAuthStore.getState().logout();
              }}
              onClose={() => setExitModalOpen(false)}
            />
          </>
        ) : null}
          </div>
      </nav>
    </header>
  );
}
