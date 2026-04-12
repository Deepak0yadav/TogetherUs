import { useEffect, useRef } from 'react';
import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuthStore } from './store/authStore';
import Layout from './components/Layout';
import Home from './pages/Home';
import Login from './pages/Login';
import ForgotPassword from './pages/ForgotPassword';
import Register from './pages/Register';
import ResetPassword from './pages/ResetPassword';
import SignupSuccess from './pages/SignupSuccess';
import VerifyEmail from './pages/VerifyEmail';
import Apartment from './pages/Apartment';
import InviteRedirect from './pages/InviteRedirect';
import AboutUs from './pages/AboutUs';
import { OverlayProvider } from './context/OverlayContext';
import { initializeAnalytics, trackPageView } from './lib/analytics';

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
      <Routes location={backgroundLocation || location}>
        <Route path="/" element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="aboutUs" element={<AboutUs />} />
          <Route path="login" element={<Login />} />
          <Route path="forgot-password" element={<ForgotPassword />} />
          <Route path="register" element={<Register />} />
          <Route path="signup-success" element={<SignupSuccess />} />
          <Route path="verify-email" element={<VerifyEmail />} />
          <Route path="reset-password" element={<ResetPassword />} />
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
    </>
  );
}
