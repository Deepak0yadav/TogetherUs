import { Outlet, useLocation } from "react-router-dom";
import { useAuthStore } from "../store/authStore";
import { Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { PixelButton } from "./PixelUIComponents";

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
      <div style={{ width: "100vw", height: "100vh", overflow: "hidden" }}>
        <Outlet />
      </div>
    );
  }

  return (
    <div
      className="page-scroll relative bg-sky">
      {/* ── Pixel Nav Bar ── */}
      <header
        className={`fixed top-0 left-0 right-0 px-6 py-3 flex items-center justify-between z-50 box-border ${isHome
            ? ""
            : "bg-cloud border-b-4 border-ink"
          }`}
        style={isHome ? {
          background: 'transparent',
        } : undefined}
      >
        <Link
          to="/"
          className="no-underline flex items-center gap-2"
        >
          <img
            src="/logo.png"
            alt="TogetherUs Logo"
            className="w-7 h-7 pixelated"
          />
          <span className={`font-pixel text-sm ${isHome ? 'text-cloud' : 'text-ink'}`}
            style={isHome ? { textShadow: '0 2px 8px rgba(0,0,0,0.7)' } : undefined}>
            TogetherUs
          </span>
        </Link>

        <nav className="flex items-center gap-3">
          <Link
            to="/aboutUs"
            className={`font-pixel text-[10px] no-underline px-3 py-2 uppercase ${
              isHome ? "text-cloud" : "text-ink"
            }`}
            style={isHome ? { textShadow: "0 2px 8px rgba(0,0,0,0.7)" } : undefined}
          >
            About Us
          </Link>
          {user ? (
            <>
              <Link
                to="/home"
                className="font-pixel text-[10px] text-ink no-underline px-3 py-2 hover:bg-ink hover:text-cloud transition-none uppercase"
              >
                Your Space
              </Link>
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

      <main>
        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 20 }}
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
