import { useEffect, useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { signInWithPopup } from "firebase/auth";
import { useAuthStore } from "../store/authStore";
import { joinCouple, login, loginWithFirebase, resendVerification } from "../api/client";
import { auth, googleProvider, isFirebaseConfigured } from "../lib/firebase";
import { trackEvent } from "../lib/analytics";
import { detectTabletLikeDevice } from "../lib/deviceLayout";
import PixelScene from "../components/PixelScene";
import FloatingHearts from "../components/FloatingHearts";
import {
  PixelButton,
  PixelInput,
  PixelLabel,
  PixelPanel,
  PixelDivider,
} from "../components/PixelUIComponents";

const PENDING_INVITE_KEY = "togetherus-pending-invite";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [infoMessage, setInfoMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [resendingVerification, setResendingVerification] = useState(false);
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState("");
  const [isTabletLikeDevice, setIsTabletLikeDevice] = useState(false);
  const setAuth = useAuthStore((s) => s.setAuth);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const handleResize = () => {
      setIsTabletLikeDevice(detectTabletLikeDevice());
    };

    handleResize();
    window.addEventListener("resize", handleResize);
    window.visualViewport?.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("resize", handleResize);
      window.visualViewport?.removeEventListener("resize", handleResize);
    };
  }, []);

  async function finishLogin() {
    let pendingInviteCode = null;
    try {
      pendingInviteCode = sessionStorage.getItem(PENDING_INVITE_KEY);
    } catch {}

    if (pendingInviteCode) {
      await joinCouple(pendingInviteCode);
      trackEvent({
        category: "invite",
        action: "invite_join_success",
        label: "after_login",
      });
      try {
        sessionStorage.removeItem(PENDING_INVITE_KEY);
      } catch {}
      navigate("/home", { state: { autoJoin: true } });
      return;
    }

    // First-time users go to character selection before entering the app
    const currentUser = useAuthStore.getState().user;
    if (currentUser && !currentUser.hasSelectedCharacter && !currentUser.selectedCharacterId) {
      navigate("/character-select");
      return;
    }

    const from = location.state?.from || "/home";
    navigate(from);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setInfoMessage("");
    setPendingVerificationEmail("");
    setLoading(true);
    try {
      const data = await login(email, password);
      const { token, ...user } = data;
      setAuth(user, token);
      trackEvent({
        category: "auth",
        action: "login_success",
        label: "password",
      });
      await finishLogin();
    } catch (e) {
      if (e?.status === 403 && e?.response?.requiresVerification) {
        setPendingVerificationEmail(email);
      }
      setError(e.message || "Login failed");
    } finally {
      setLoading(false);
    }
  }

  async function handleResendVerification() {
    if (!pendingVerificationEmail) return;

    setResendingVerification(true);
    setInfoMessage("");
    setError("");
    try {
      const data = await resendVerification(pendingVerificationEmail);
      setInfoMessage(data?.message || "Verification email sent. Please check your inbox.");
    } catch (e) {
      setError(e?.message || "Failed to resend verification email.");
    } finally {
      setResendingVerification(false);
    }
  }

  async function handleGoogleLogin() {
    if (!isFirebaseConfigured || !auth || !googleProvider) {
      setError("Firebase Google login is not configured");
      return;
    }

    setError("");
    setGoogleLoading(true);
    try {
      const credential = await signInWithPopup(auth, googleProvider);
      const idToken = await credential.user.getIdToken();
      const data = await loginWithFirebase(idToken);
      const { token, ...user } = data;
      setAuth(user, token);
      trackEvent({
        category: "auth",
        action: "login_success",
        label: "google",
      });
      await finishLogin();
    } catch (e) {
      setError(e.message || "Google login failed");
    } finally {
      setGoogleLoading(false);
    }
  }

  return (
    <div
      className={`min-h-screen flex items-center justify-center relative overflow-y-auto bg-sky ${
        isTabletLikeDevice
          ? "px-4 md:px-6 py-2 sm:py-8 md:py-0 md:pt-[56px]"
          : "px-4 md:px-6 lg:px-4 py-2 sm:py-8 md:py-0 md:pt-[56px] lg:pt-0 lg:py-8"
      }`}>
      <FloatingHearts count={12} />

      {/* Split card container */}
        <motion.div
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="w-full">
        <PixelPanel
          className={`w-[92vw] max-w-[330px] sm:w-[90%] sm:max-w-[400px] md:w-full md:max-w-[920px] max-h-[calc(100dvh-12px)] sm:max-h-none md:max-h-[calc(100dvh-104px)] mx-auto bg-cloud border-4 border-ink shadow-neo overflow-hidden relative z-10 grid md:grid-cols-[minmax(280px,0.88fr)_minmax(340px,1fr)] md:min-h-[500px] ${
            isTabletLikeDevice
              ? ""
              : "lg:max-w-4xl lg:max-h-none lg:grid-cols-[minmax(280px,1fr)_minmax(360px,1.15fr)] lg:min-h-0"
          }`}>
          <div
            className={`hidden md:flex flex-col items-center justify-center overflow-hidden relative md:min-h-[500px] md:border-r-4 border-ink ${
              isTabletLikeDevice ? "" : "lg:min-h-[420px]"
            }`}>
            <PixelScene
              className={`w-full h-full md:!bg-[length:100%_100%] ${
                isTabletLikeDevice ? "" : "lg:!bg-[length:cover]"
              }`}
              backgroundSize="cover"
              style={{ borderRadius: 0 }}
            />
            <div className="absolute bottom-6 left-0 right-0 text-center z-[2] bg-ink/50 py-2">
              <p className="font-pixel text-[10px] text-sunny leading-relaxed opacity-90">
                Your love story continues here ✨
              </p>
            </div>
          </div>

          {/* Right: Form */}
          <div
            className={`p-2.5 sm:p-5 md:p-3 flex flex-col justify-center ${
              isTabletLikeDevice ? "" : "lg:p-8"
            }`}>
            {/* Logo */}
            <div
              className={`text-center mb-2 sm:mb-3 md:mb-2 ${
                isTabletLikeDevice ? "" : "lg:mb-6"
              }`}>
              <h2
                className={`font-pixel text-[11px] sm:text-sm md:text-base text-ink my-0.5 sm:my-1 md:my-1 ${
                  isTabletLikeDevice ? "" : "lg:my-3"
                }`}>
                Welcome Back
              </h2>
              <p className="font-sans text-ink/70 text-[11px] sm:text-sm">
                Sign in to enter your shared space
              </p>
            </div>

            {error && (
              <div className="bg-alert/15 border-4 border-alert text-alert px-2.5 py-2 text-[11px] sm:px-4 sm:py-3 sm:text-sm mb-2 sm:mb-4 font-sans">
                {error}
              </div>
            )}

            {infoMessage && (
              <div className="bg-grass/20 border-4 border-ink text-ink px-2.5 py-2 text-[11px] sm:px-4 sm:py-3 sm:text-sm mb-2 sm:mb-4 font-sans">
                {infoMessage}
              </div>
            )}

            <form
              onSubmit={handleSubmit}
              className={`flex flex-col gap-1.5 sm:gap-2 md:gap-1.5 ${
                isTabletLikeDevice ? "" : "lg:gap-3"
              }`}>
              <div>
                <PixelLabel>Email</PixelLabel>
                <PixelInput
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  id="login-email"
                  autoComplete="email"
                />
              </div>
              <div>
                <PixelLabel>Password</PixelLabel>
                <PixelInput
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  id="login-password"
                  autoComplete="current-password"
                />
              </div>
              <PixelButton
                type="submit"
                variant="primary"
                disabled={loading}
                id="login-submit"
                className="mt-1 sm:mt-2 w-full text-[8px] sm:text-[10px] md:text-xs leading-tight whitespace-normal text-center px-2 sm:px-4 min-h-[42px] sm:min-h-[48px]">
                {loading ? "WAIT..." : "ENTER OUR WORLD"}
              </PixelButton>
            </form>
            <div
              className={`mt-1.5 sm:mt-2 md:mt-1.5 text-right ${
                isTabletLikeDevice ? "" : "lg:mt-3"
              }`}>
              <Link
                to="/forgot-password"
                className="font-sans text-[9px] sm:text-[10px] md:text-xs text-action font-bold hover:underline">
                Forgot password?
              </Link>
            </div>

            {pendingVerificationEmail ? (
              <div className="mt-2 text-left">
                <button
                  type="button"
                  onClick={handleResendVerification}
                  disabled={resendingVerification}
                  className="font-sans text-[9px] sm:text-[10px] md:text-xs text-action font-bold hover:underline bg-transparent border-none p-0 cursor-pointer disabled:opacity-60"
                >
                  {resendingVerification ? "Sending verification..." : "Resend verification email"}
                </button>
              </div>
            ) : null}

            {/* Divider */}
            <PixelDivider
              label="OR"
              className={`my-2 sm:my-4 md:my-2 ${
                isTabletLikeDevice ? "" : "lg:my-4"
              }`}
            />

            <PixelButton
              type="button"
              variant="action"
              onClick={handleGoogleLogin}
              disabled={googleLoading}
              className="w-full text-[8px] sm:text-[10px] md:text-xs leading-tight whitespace-normal text-center px-2 sm:px-4 min-h-[42px] sm:min-h-[48px]">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24">
                <path
                  fill="#fff"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
              {googleLoading ? "CONNECTING..." : "CONTINUE WITH GOOGLE"}
            </PixelButton>

            <p
              className={`font-sans text-center mt-2 sm:mt-3 md:mt-2 text-ink/70 text-[11px] sm:text-xs md:text-sm ${
                isTabletLikeDevice ? "" : "lg:mt-4"
              }`}>
              No account?{" "}
              <Link
                to="/register"
                className="text-action font-bold hover:underline">
                Sign up free
              </Link>
            </p>
          </div>
        </PixelPanel>
        <div className="md:hidden flex justify-center mt-4 pb-4">
          <div className="bg-alert border-4 border-ink shadow-neo px-3 py-2">
            <p className="m-0 font-pixel text-center text-[8px] leading-relaxed text-ink uppercase">
              Use Desktop for better experience
            </p>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
