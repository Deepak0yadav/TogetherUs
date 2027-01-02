import { Suspense, lazy, useEffect, useRef } from "react";
import {
  Routes,
  Route,
  Navigate,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { useAuthStore } from "./store/authStore";
import Layout from "./components/Layout";
import AppErrorBoundary from "./components/AppErrorBoundary";
import RequireProfile from "./components/RequireProfile";
import PixelLoadingScreen from "./components/PixelLoadingScreen";
import { OverlayProvider } from "./context/OverlayContext";
import { initializeAnalytics, trackPageView } from "./lib/analytics";
import { authMe } from "./api/client";

// ── Critical path — loaded eagerly (always needed on first paint) ──
import LandingPage from "./pages/LandingPage";
import Login from "./pages/Login";
import Register from "./pages/Register";
// Eager so opening "Edit Profile" never shows a chunk-loading screen.
import PublicProfile from "./pages/PublicProfile";

// ── All other pages lazy-loaded — split into separate chunks ──
const Home           = lazy(() => import("./pages/Home"));
const Apartment      = lazy(() => import("./pages/Apartment"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const ResetPassword  = lazy(() => import("./pages/ResetPassword"));
const SignupSuccess   = lazy(() => import("./pages/SignupSuccess"));
const VerifyEmail    = lazy(() => import("./pages/VerifyEmail"));
const InviteRedirect = lazy(() => import("./pages/InviteRedirect"));
const AboutUs        = lazy(() => import("./pages/AboutUs"));
const CreateProfilePage   = lazy(() => import("./pages/CreateProfilePage"));
const ConnectionHub = lazy(() => import("./pages/ConnectionHub"));
// Rarely visited — smallest chunks, lowest priority
const PrivacyPolicy  = lazy(() => import("./pages/PrivacyPolicy"));
const TermsOfService = lazy(() => import("./pages/TermsOfService"));
const AdminLogin     = lazy(() => import("./pages/AdminLogin"));
const AdminOverview  = lazy(() => import("./pages/AdminOverview"));
const AdminRoute     = lazy(() => import("./components/AdminRoute"));

function RouteLoader() {
  return (
    <div className="w-screen h-[100dvh] bg-sky flex flex-col items-center justify-center gap-5">
      <div
        className="w-8 h-8 border-4 border-ink/20 border-t-ink"
        style={{ animation: "spin 0.9s linear infinite" }}
      />
      <span
        style={{
          fontFamily: "Arial, sans-serif",
          fontSize: "10px",
          lineHeight: "10px",
          letterSpacing: "0.08em",
          display: "inline-block",
          whiteSpace: "pre",
          WebkitTextSizeAdjust: "100%",
          textSizeAdjust: "100%",
          fontVariantLigatures: "none",
          color: "rgba(0, 0, 0, 0.65)",
        }}>
        Loading page...
      </span>
      <style>{"@keyframes spin { to { transform: rotate(360deg); } }"}</style>
    </div>
  );
}

function ProtectedRoute({ children }) {
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const authConfirmed = useAuthStore((s) => s.confirmed);

  if (!authConfirmed) {
    return <PixelLoadingScreen message="Checking your session" />;
  }

  if (authConfirmed && !user) {
    const from = `${location.pathname}${location.search}${location.hash}`;
    return (
      <Navigate
        to="/login"
        replace
        state={{ from }}
      />
    );
  }
  return children;
}

function GuestRoute({ children }) {
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const authConfirmed = useAuthStore((s) => s.confirmed);

  if (!authConfirmed) {
    return <PixelLoadingScreen message="Checking your session" />;
  }

  if (user) {
    // Resolve the destination once so an auth update cannot override a pending invite.
    let pendingCode;
    try { pendingCode = sessionStorage.getItem("togetherus-pending-invite"); } catch {}
    const from = location.state?.from;
    const destination = pendingCode
      ? "/invite/" + encodeURIComponent(pendingCode)
      : typeof from === "string" && /^\/(?!\/)/.test(from) ? from : "/home";
    return <Navigate to={destination} replace />;
  }
  return children;
}
function CreateProfileRoute() {
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const authConfirmed = useAuthStore((s) => s.confirmed);

  if (!authConfirmed) {
    return <PixelLoadingScreen message="Setting up your profile" />;
  }

  if (authConfirmed && !user) {
    const from = `${location.pathname}${location.search}${location.hash}`;
    return (
      <Navigate
        to="/login"
        replace
        state={{ from }}
      />
    );
  }

  return <CreateProfilePage />;
}

export default function App() {
  const location = useLocation();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const backgroundLocation = location.state?.backgroundLocation;
  const lastTrackedPathRef = useRef("");

  useEffect(() => {
    let cancelled = false;

    async function hydrateAuth() {
      const { token, finishLoading, setAuth } = useAuthStore.getState();
      if (!token) {
        finishLoading();
        return;
      }

      try {
        const data = await authMe();
        if (cancelled) return;
        const { token: nextToken, ...nextUser } = data;
        const currentState = useAuthStore.getState();
        const currentUser = currentState.user;
        const currentToken = currentState.token;
        const resolvedToken = nextToken || token;

        if (nextUser && Object.keys(nextUser).length > 0) {
          setAuth({ ...(currentUser || {}), ...nextUser }, resolvedToken);
        } else if (resolvedToken !== currentToken) {
          setAuth(currentUser || nextUser, resolvedToken);
        } else {
          finishLoading();
        }
      } catch {
        if (!cancelled) {
          useAuthStore.getState().finishLoading();
        }
      }
    }

    hydrateAuth();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    initializeAnalytics();
  }, []);

  useEffect(() => {
    const avatarUrl = user?.avatar_url;
    if (!avatarUrl) return undefined;

    const existing = Array.from(
      document.querySelectorAll('link[rel="preload"][as="image"]'),
    ).find((link) => link.getAttribute("href") === avatarUrl);
    if (existing) return undefined;

    const link = document.createElement("link");
    link.rel = "preload";
    link.as = "image";
    link.href = avatarUrl;
    document.head.appendChild(link);

    return () => {
      link.remove();
    };
  }, [user?.avatar_url]);

  useEffect(() => {
    const currentPath = `${location.pathname}${location.search}${location.hash}`;
    if (lastTrackedPathRef.current === currentPath) return;
    trackPageView(currentPath);
    lastTrackedPathRef.current = currentPath;
  }, [location.pathname, location.search, location.hash]);

  return (
    <AppErrorBoundary>
      <Suspense fallback={<RouteLoader />}>
      <Routes location={backgroundLocation || location}>
        <Route
          path="/"
          element={<Layout />}>
          <Route
            index
            element={<LandingPage />}
          />
          <Route
            path="app"
            element={<Home />}
          />
          <Route
            path="aboutUs"
            element={<AboutUs />}
          />
          <Route
            path="privacy-policy"
            element={<PrivacyPolicy />}
          />
          <Route
            path="terms-of-service"
            element={<TermsOfService />}
          />
          <Route
            path="login"
            element={
              <GuestRoute>
                <Login />
              </GuestRoute>
            }
          />
          <Route
            path="forgot-password"
            element={<ForgotPassword />}
          />
          <Route
            path="register"
            element={
              <GuestRoute>
                <Register />
              </GuestRoute>
            }
          />
          <Route
            path="signup-success"
            element={<SignupSuccess />}
          />
          <Route
            path="verify-email"
            element={<VerifyEmail />}
          />
          <Route
            path="reset-password"
            element={<ResetPassword />}
          />
          <Route
            path="invite/:inviteCode"
            element={<InviteRedirect />}
          />
          {["home", "discover", "likes", "chats", "account"].map((tab) => (
            <Route key={tab} path={tab} element={
              <ProtectedRoute><ConnectionHub tab={tab} /></ProtectedRoute>
            } />
          ))}
          <Route path="room" element={
            <ProtectedRoute>
              <OverlayProvider><Apartment /></OverlayProvider>
            </ProtectedRoute>
          } />
          <Route path="public-space/profile" element={<Navigate to="/profile" replace />} />
          <Route
            path="profile"
            element={
              <ProtectedRoute>
                <RequireProfile>
                  <PublicProfile />
                </RequireProfile>
              </ProtectedRoute>
            }
          />
          <Route
            path="create-profile"
            element={<CreateProfileRoute />}
          />
          <Route
            path="character-select"
            element={<Navigate to="/room" replace />}
          />
          {/* Old public links must never join a room or consume a private invite. */}
          {["lobby/*", "trial-room/*", "events/*", "public-space/*", "public-room/*", "find-match"].map((path) => (
            <Route
              key={path}
              path={path}
              element={<Navigate to={user ? "/home" : "/"} replace />}
            />
          ))}
          <Route
            path="admin/login"
            element={<AdminLogin />}
          />
          <Route
            path="admin/dashboard"
            element={
              <AdminRoute>
                <AdminOverview />
              </AdminRoute>
            }
          />
        </Route>
        <Route
          path="*"
          element={
            <Navigate
              to="/"
              replace
            />
          }
        />
      </Routes>

      {backgroundLocation && user ? (
        <Routes>
          <Route
            path="/aboutUs"
            element={
              <AboutUs
                isModal
                onClose={() => navigate(-1)}
              />
            }
          />
        </Routes>
      ) : null}
      </Suspense>
    </AppErrorBoundary>
  );
}
