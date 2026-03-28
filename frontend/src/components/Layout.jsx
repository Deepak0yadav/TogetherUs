import { Outlet, useLocation } from "react-router-dom";
import { useAuthStore } from "../store/authStore";
import { Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { leaveCouple } from "../api/client";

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
      className="page-scroll"
      style={{
        position: "relative",
        background: "linear-gradient(160deg, #1a0f1f, #2a0f2f, #1a0f1f)",
      }}>
      {/* ── Glass Nav Bar ── */}
      <header
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          padding: "16px 36px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          zIndex: 50,
          background: isHome ? "transparent" : "rgba(26, 15, 31, 0.7)",
          backdropFilter: isHome ? "none" : "blur(16px)",
          WebkitBackdropFilter: isHome ? "none" : "blur(16px)",
          borderBottom: isHome ? "none" : "1px solid rgba(255,77,109,0.1)",
        }}>
        <Link
          to="/"
          style={{
            textDecoration: "none",
            display: "flex",
            alignItems: "center",
            gap: 8,
          }}>
          <img
            src="/logo.png"
            alt="TogetherUs Logo"
            style={{ fontSize: 28, width: 28, height: 28 }}
          />
          <span
            style={{
              fontSize: 18,
              fontWeight: 700,
              background: "pink",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              letterSpacing: "0.5px",
            }}>
            TogetherUs
          </span>
        </Link>

        <nav style={{ display: "flex", alignItems: "center", gap: 16 }}>
          {user ? (
            <>
              <Link
                to="/home"
                style={{
                  color: "#FFC2D1",
                  fontSize: 14,
                  textDecoration: "none",
                  fontWeight: 500,
                  transition: "color 0.2s",
                }}>
                Your Space
              </Link>
              <button
                onClick={handleLogout}
                className="btn-love-outline"
                style={{ padding: "8px 18px", fontSize: 13, width: "auto" }}>
                Logout
              </button>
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
