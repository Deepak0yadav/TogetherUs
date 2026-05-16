import { Outlet, useLocation } from "react-router-dom";
import { useAuthStore } from "../store/authStore";
import { Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { useEffect } from "react";
import PixelNavBar from "./PixelNavBar";

const GAME_ROUTES = ["/home", "/lobby", "/trial-room"];
const LANDING_THEME_ROUTES = ["/", "/aboutUs", "/privacy-policy", "/terms-of-service"];

export default function Layout() {
  const user = useAuthStore((s) => s.user);
  const location = useLocation();
  const isGameRoute = GAME_ROUTES.some((r) => location.pathname.startsWith(r));
  const isLandingPage = location.pathname === "/";
  const isAppRoute = location.pathname === "/app";
  const usesLandingThemeNav = LANDING_THEME_ROUTES.includes(location.pathname);

  useEffect(() => {
    if (isGameRoute) return;

    const scrollContainer = document.querySelector(".page-scroll");
    if (scrollContainer) {
      scrollContainer.scrollTo({ top: 0, left: 0, behavior: "auto" });
      return;
    }

    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [location.pathname, isGameRoute]);

  async function handleLogout() {
    try {
      await leaveCouple();
    } catch (error) {} finally {
      useAuthStore.getState().logout();
    }
  }

  if (isGameRoute) {
    return (
      <div className="viewport-game">
        <Outlet />
      </div>
    );
  }

  return (
    <div className={`page-scroll relative ${isAppRoute ? "bg-[#4ca8ff]" : "bg-sky"}`}>
      {!usesLandingThemeNav && <PixelNavBar />}

      <main>
        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            initial={isLandingPage || isAppRoute ? false : { opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.3 }}>
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}
