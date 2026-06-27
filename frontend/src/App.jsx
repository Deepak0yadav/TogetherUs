import { Suspense, lazy, useEffect, useRef } from "react";
import {
  Routes,
  Route,
  Navigate,
  useLocation,
  useNavigate,
  useParams,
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
const PublicRoom     = lazy(() => import("./pages/PublicRoom"));
const EventsHub      = lazy(() => import("./pages/EventsHub"));
const FindAMatch     = lazy(() => import("./pages/FindAMatch"));
const CreateProfilePage   = lazy(() => import("./pages/CreateProfilePage"));
const CharacterSelectPage = lazy(() => import("./pages/CharacterSelectPage"));
const LobbyDirectoryPage  = lazy(() => import("./pages/LobbyDirectoryPage"));
const LobbyPage           = lazy(() => import("./pages/LobbyPage"));
const LobbyInviteRedirect = lazy(() => import("./pages/LobbyInviteRedirect"));
const TrialRoom    = lazy(() => import("./pages/TrialRoom"));
const JoinEvent    = lazy(() => import("./pages/JoinEvent"));
// Rarely visited — smallest chunks, lowest priority
const PrivacyPolicy  = lazy(() => import("./pages/PrivacyPolicy"));
const TermsOfService = lazy(() => import("./pages/TermsOfService"));
const AdminLogin     = lazy(() => import("./pages/AdminLogin"));
const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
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

function RequireLobbySelection({ children }) {
  const { lobbyId } = useParams();

  useEffect(() => {
    if (lobbyId) {
      sessionStorage.setItem('selectedLobbyId', lobbyId);
    }
  }, [lobbyId]);

  return children;
}

function GuestRoute({ children }) {
  const user = useAuthStore((s) => s.user);
  const authConfirmed = useAuthStore((s) => s.confirmed);

  if (!authConfirmed) {
    return <PixelLoadingScreen message="Checking your session" />;
  }

  if (authConfirmed && user) {
    return (
      <Navigate
        to="/home"
        replace
      />
    );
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

function CharacterSelectRoute() {
  const user = useAuthStore((s) => s.user);
  const authConfirmed = useAuthStore((s) => s.confirmed);

  if (!authConfirmed)
    return <PixelLoadingScreen message="Checking your session" />;
  if (!user)
    return (
      <Navigate
        to="/login"
        replace
      />
    );

  // Already picked a character — send them home
  const hasChar =
    Boolean(user.hasSelectedCharacter) ||
    Boolean(user.selectedCharacterId) ||
    (() => {
      try {
        return Boolean(
          JSON.parse(localStorage.getItem("togetheros-character")),
        );
      } catch {
        return false;
      }
    })();

  if (hasChar)
    return (
      <Navigate
        to="/home"
        replace
      />
    );

  return <CharacterSelectPage />;
}

function ApartmentRoute() {
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const authConfirmed = useAuthStore((s) => s.confirmed);

  if (!authConfirmed)
    return <PixelLoadingScreen message="Checking your session" />;

  if (!user) {
    const from = `${location.pathname}${location.search}${location.hash}`;
    return (
      <Navigate
        to="/login"
        replace
        state={{ from }}
      />
    );
  }

  // Gate: send to character selection until they've picked one.
  // Three-layer check so existing users with only localStorage data aren't blocked.
  const hasChar =
    Boolean(user.hasSelectedCharacter) ||
    Boolean(user.selectedCharacterId) ||
    (() => {
      try {
        return Boolean(
          JSON.parse(localStorage.getItem("togetheros-character")),
        );
      } catch {
        return false;
      }
    })();

  if (!hasChar)
    return (
      <Navigate
        to="/character-select"
        replace
      />
    );

  return (
    <OverlayProvider>
      <Apartment />
    </OverlayProvider>
  );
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

  // If a private room session was saved (lobby invite room) and is still valid,
  // redirect the authenticated user back to it when they land on a non-room page.
  useEffect(() => {
    if (!user) return;
    const currentPath = location.pathname;
    // Never redirect away from the private room itself or from any lobby page
    if (currentPath.startsWith("/home") || currentPath.startsWith("/lobby")) return;
    try {
      const raw = sessionStorage.getItem("togetherus-private-room");
      if (!raw) return;
      const { roomId, expiresAt } = JSON.parse(raw);
      if (!roomId || Date.now() >= expiresAt) {
        sessionStorage.removeItem("togetherus-private-room");
        return;
      }
      navigate(
        `/home?autoJoin=1&inviteSession=1&privateRoomId=${encodeURIComponent(String(roomId))}`,
        { replace: true },
      );
    } catch {
      // best effort
    }
    // Only run on mount and when the user auth state changes; ignore location changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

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
          <Route
            path="home"
            element={<ApartmentRoute />}
          />
          <Route
            path="public-space"
            element={
              <ProtectedRoute>
                <EventsHub />
              </ProtectedRoute>
            }
          />
          <Route
            path="public-space/list"
            element={
              <Navigate
                to="/events"
                replace
              />
            }
          />
          <Route
            path="public-space/profile"
            element={
              <Navigate
                to="/profile"
                replace
              />
            }
          />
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
            element={<CharacterSelectRoute />}
          />
          <Route
            path="events"
            element={
              <ProtectedRoute>
                <RequireProfile>
                  <PublicRoom />
                </RequireProfile>
              </ProtectedRoute>
            }
          />
          <Route
            path="find-match"
            element={
              <Navigate
                to="/public-space"
                replace
              />
            }
          />
          <Route
            path="lobby/invite/:inviteCode"
            element={
              <ProtectedRoute>
                <LobbyInviteRedirect />
              </ProtectedRoute>
            }
          />
          <Route
            path="lobby/directory"
            element={
              <ProtectedRoute>
                <RequireProfile>
                  <LobbyDirectoryPage />
                </RequireProfile>
              </ProtectedRoute>
            }
          />
          <Route
            path="lobby"
            element={<Navigate to="/lobby/directory" replace />}
          />
          <Route
            path="lobby/:lobbyId"
            element={
              <ProtectedRoute>
                <RequireProfile>
                  <RequireLobbySelection>
                    <LobbyPage />
                  </RequireLobbySelection>
                </RequireProfile>
              </ProtectedRoute>
            }
          />
          <Route
            path="trial-room/:roomId"
            element={
              <ProtectedRoute>
                <TrialRoom />
              </ProtectedRoute>
            }
          />
          <Route
            path="public-space/:eventId/join"
            element={<JoinEvent />}
          />
          <Route
            path="public-room"
            element={
              <Navigate
                to="/public-space"
                replace
              />
            }
          />
          <Route
            path="admin/login"
            element={<AdminLogin />}
          />
          <Route
            path="admin/dashboard"
            element={
              <AdminRoute>
                <AdminDashboard />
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
