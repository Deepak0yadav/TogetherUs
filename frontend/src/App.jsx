import { Suspense, lazy, useEffect, useRef } from 'react';
import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuthStore } from './store/authStore';
import Layout from './components/Layout';
import Home from './pages/Home';
import LandingPage from './pages/LandingPage';
import Login from './pages/Login';
import ForgotPassword from './pages/ForgotPassword';
import Register from './pages/Register';
import ResetPassword from './pages/ResetPassword';
import SignupSuccess from './pages/SignupSuccess';
import VerifyEmail from './pages/VerifyEmail';
import Apartment from './pages/Apartment';
import InviteRedirect from './pages/InviteRedirect';
import AboutUs from './pages/AboutUs';
import PublicRoom from './pages/PublicRoom';
import EventsHub from './pages/EventsHub';
import FindAMatch from './pages/FindAMatch';
import LobbyPage from './pages/LobbyPage';
import TrialRoom from './pages/TrialRoom';
import JoinEvent from './pages/JoinEvent';
import PrivacyPolicy from './pages/PrivacyPolicy';
import TermsOfService from './pages/TermsOfService';
import AdminLogin from './pages/AdminLogin';
import AdminDashboard from './pages/AdminDashboard';
import AdminRoute from './components/AdminRoute';
import { OverlayProvider } from './context/OverlayContext';
import { initializeAnalytics, trackPageView } from './lib/analytics';

function InProgress() {
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-sky flex items-center justify-center px-4">
      <div className="bg-cloud border-4 border-ink shadow-neo p-8 sm:p-10 max-w-sm w-full text-center">
        <div className="text-5xl mb-5">🚧</div>
        <h1 className="font-pixel text-[11px] sm:text-[13px] text-ink uppercase tracking-widest mb-3 leading-relaxed">
          In Progress
        </h1>
        <p className="font-pixel text-[8px] text-ink/60 leading-relaxed mb-6">
          This feature is currently being built.{'\n'}Check back soon!
        </p>
        <div className="h-[3px] bg-sunny w-full mb-6" />
        <button
          onClick={() => navigate(-1)}
          className="font-pixel text-[8px] uppercase bg-sunny text-ink border-4 border-ink px-4 py-2 shadow-neo cursor-pointer hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-none"
        >
          Go Back
        </button>
      </div>
    </div>
  );
}

function RouteLoader() {
  return (
    <div className="w-screen h-[100dvh] bg-sky flex flex-col items-center justify-center gap-5">
      <div
        className="w-8 h-8 border-4 border-ink/20 border-t-ink"
        style={{ animation: 'spin 0.9s linear infinite' }}
      />
      <span
        style={{
          fontFamily: 'Arial, sans-serif',
          fontSize: '10px',
          lineHeight: '10px',
          letterSpacing: '0.08em',
          display: 'inline-block',
          whiteSpace: 'pre',
          WebkitTextSizeAdjust: '100%',
          textSizeAdjust: '100%',
          fontVariantLigatures: 'none',
          color: 'rgba(0, 0, 0, 0.65)',
        }}
      >
        Loading page...
      </span>
      <style>{'@keyframes spin { to { transform: rotate(360deg); } }'}</style>
    </div>
  );
}

function ProtectedRoute({ children }) {
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  if (!user) {
    const from = `${location.pathname}${location.search}${location.hash}`;
    return <Navigate to="/login" replace state={{ from }} />;
  }
  return children;
}

function ApartmentRoute() {
  return (
    <ProtectedRoute>
      <OverlayProvider>
        <Apartment />
      </OverlayProvider>
    </ProtectedRoute>
  );
}

export default function App() {
  const location = useLocation();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const backgroundLocation = location.state?.backgroundLocation;
  const lastTrackedPathRef = useRef('');

  useEffect(() => {
    initializeAnalytics();
  }, []);

  useEffect(() => {
    const currentPath = `${location.pathname}${location.search}${location.hash}`;
    if (lastTrackedPathRef.current === currentPath) return;
    trackPageView(currentPath);
    lastTrackedPathRef.current = currentPath;
  }, [location.pathname, location.search, location.hash]);

  return (
    <>
      <Routes location={backgroundLocation || location}>
        <Route path="/" element={<Layout />}>
          <Route index element={<LandingPage />} />
          <Route path="app" element={<Home />} />
          <Route path="aboutUs" element={<AboutUs />} />
          <Route path="privacy-policy" element={<PrivacyPolicy />} />
          <Route path="terms-of-service" element={<TermsOfService />} />
          <Route path="login" element={<Login />} />
          <Route path="forgot-password" element={<ForgotPassword />} />
          <Route path="register" element={<Register />} />
          <Route path="signup-success" element={<SignupSuccess />} />
          <Route path="verify-email" element={<VerifyEmail />} />
          <Route path="reset-password" element={<ResetPassword />} />
          <Route path="invite/:inviteCode" element={<InviteRedirect />} />
          <Route path="home" element={<ApartmentRoute />} />
          <Route path="public-space" element={<InProgress />} />
          <Route path="public-space/list" element={<InProgress />} />
          <Route path="find-match" element={<Navigate to="/public-space" replace />} />
          <Route path="lobby" element={<ProtectedRoute><LobbyPage /></ProtectedRoute>} />
          <Route path="trial-room/:roomId" element={<ProtectedRoute><TrialRoom /></ProtectedRoute>} />
          <Route path="public-space/:eventId/join" element={<JoinEvent />} />
          <Route path="public-room" element={<Navigate to="/public-space" replace />} />
          <Route path="admin/login" element={<AdminLogin />} />
          <Route
            path="admin/dashboard"
            element={
              <AdminRoute>
                <AdminDashboard />
              </AdminRoute>
            }
          />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

        {backgroundLocation && user ? (
          <Routes>
            <Route
              path="/aboutUs"
              element={<AboutUs isModal onClose={() => navigate(-1)} />}
            />
          </Routes>
        ) : null}
      </>
  );
}
