import { Suspense, lazy, useEffect, useRef } from 'react';
import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuthStore } from './store/authStore';
import Layout from './components/Layout';
import { OverlayProvider } from './context/OverlayContext';
import { initializeAnalytics, trackPageView } from './lib/analytics';

const Home = lazy(() => import('./pages/Home'));
const Login = lazy(() => import('./pages/Login'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'));
const Register = lazy(() => import('./pages/Register'));
const Apartment = lazy(() => import('./pages/Apartment'));
const InviteRedirect = lazy(() => import('./pages/InviteRedirect'));
const AboutUs = lazy(() => import('./pages/AboutUs'));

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
  const user = useAuthStore((s) => s.user);
  if (!user) return <Navigate to="/login" replace />;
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
      <Suspense fallback={<RouteLoader />}>
        <Routes location={backgroundLocation || location}>
          <Route path="/" element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="aboutUs" element={<AboutUs />} />
            <Route path="login" element={<Login />} />
            <Route path="forgot-password" element={<ForgotPassword />} />
            <Route path="register" element={<Register />} />
            <Route path="invite/:inviteCode" element={<InviteRedirect />} />
            <Route path="home" element={<ApartmentRoute />} />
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
      </Suspense>
    </>
  );
}
