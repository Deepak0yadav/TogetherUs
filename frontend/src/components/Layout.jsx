import { Outlet, useLocation } from "react-router-dom";
import { useAuthStore } from "../store/authStore";
import { Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import PixelNavBar from "./PixelNavBar";

const GAME_ROUTES = ["/home"];

export default function Layout() {
  const user = useAuthStore((s) => s.user);
  const location = useLocation();
  const isGameRoute = GAME_ROUTES.some((r) => location.pathname.startsWith(r));
  const isHome = location.pathname === "/";

  async function handleLogout() {
    try {
      await leaveCouple();
    } catch (error) {
      console.warn("[auth] leave room on logout failed", error?.message || error);
    } finally {
      useAuthStore.getState().logout();
    }
  }

  if (isGameRoute) {
    return (
      <div style={{ width: "100vw", height: "100vh", overflow: "hidden", position: "relative" }}>
        <Outlet />
      </div>
    );
  }

  return (
    <div className={`page-scroll relative ${isHome ? "bg-ink" : "bg-sky"}`}>
      <PixelNavBar />

      <main>
        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            initial={isHome ? false : { opacity: 0, y: 20 }}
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
