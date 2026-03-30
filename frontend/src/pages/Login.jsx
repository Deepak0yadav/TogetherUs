import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { signInWithPopup } from "firebase/auth";
import { useAuthStore } from "../store/authStore";
import { joinCouple, login, loginWithFirebase } from "../api/client";
import { auth, googleProvider, isFirebaseConfigured } from "../lib/firebase";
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
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const setAuth = useAuthStore((s) => s.setAuth);
  const navigate = useNavigate();
  const location = useLocation();

  async function finishLogin() {
    let pendingInviteCode = null;
    try {
      pendingInviteCode = sessionStorage.getItem(PENDING_INVITE_KEY);
    } catch {}

    if (pendingInviteCode) {
      await joinCouple(pendingInviteCode);
      try {
        sessionStorage.removeItem(PENDING_INVITE_KEY);
      } catch {}
      navigate("/home");
      return;
    }
    const from = location.state?.from || "/home";
    navigate(from);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    console.log("[login] email/password submit:", email);
    try {
      const data = await login(email, password);
      console.log(
        "[login] success, user:",
        data.email,
        "token:",
        data.token ? "present" : "MISSING",
      );
      const { token, ...user } = data;
      setAuth(user, token);
      await finishLogin();
    } catch (e) {
      console.error("[login] failed:", e.message);
      setError(e.message || "Login failed");
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleLogin() {
    console.log("[login] Google login clicked");
    console.log(
      "[login] isFirebaseConfigured:",
      isFirebaseConfigured,
      "auth:",
      Boolean(auth),
      "provider:",
      Boolean(googleProvider),
    );
    if (!isFirebaseConfigured || !auth || !googleProvider) {
      setError("Firebase Google login is not configured");
      return;
    }

    setError("");
    setGoogleLoading(true);
    try {
      console.log("[login] opening Google popup...");
      const credential = await signInWithPopup(auth, googleProvider);
      console.log("[login] Google popup success, user:", credential.user.email);
      const idToken = await credential.user.getIdToken();
      console.log(
        "[login] got idToken, length:",
        idToken.length,
        "— sending to backend...",
      );
      const data = await loginWithFirebase(idToken);
      console.log(
        "[login] firebase/google backend success, token:",
        data.token ? "present" : "MISSING",
      );
      const { token, ...user } = data;
      setAuth(user, token);
      await finishLogin();
    } catch (e) {
      console.error("[login] Google login failed:", e.code, e.message);
      setError(e.message || "Google login failed");
    } finally {
      setGoogleLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-8 relative overflow-y-auto bg-sky">
      <FloatingHearts count={12} />

      {/* Split card container */}
      <motion.div
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="w-full"
      >
        <PixelPanel
          className="w-full max-w-4xl mx-auto bg-cloud border-4 border-ink shadow-neo overflow-hidden relative z-10 grid md:grid-cols-[minmax(280px,1fr)_minmax(360px,1.15fr)]"
        >
          {/* Left: Pixel Scene */}
          <div
            className="hidden-mobile md:flex flex-col items-center justify-center overflow-hidden relative min-h-[420px] border-b-4 md:border-b-0 md:border-r-4 border-ink"
          >
            <PixelScene style={{ borderRadius: 0 }} />
            <div className="absolute bottom-6 left-0 right-0 text-center z-[2] bg-ink/50 py-2">
              <p className="font-pixel text-[10px] text-sunny leading-relaxed opacity-90">
                Your love story continues here ✨
              </p>
            </div>
          </div>

          {/* Right: Form */}
          <div className="p-6 md:p-8 flex flex-col justify-center">
            {/* Logo */}
            <div className="text-center mb-6">
              <h2 className="font-pixel text-base text-ink my-3">
                Welcome Back
              </h2>
              <p className="font-sans text-ink/70 text-sm">
                Sign in to enter your shared space
              </p>
            </div>

            {error && (
              <div className="bg-alert/15 border-4 border-alert text-alert px-4 py-3 text-sm mb-4 font-sans">
                {error}
              </div>
            )}

            <form
              onSubmit={handleSubmit}
              className="flex flex-col gap-3"
            >
              <div>
                <PixelLabel>Email</PixelLabel>
                <PixelInput
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  id="login-email"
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
                />
              </div>
              <PixelButton
                type="submit"
                variant="primary"
                disabled={loading}
                id="login-submit"
                className="mt-2 w-full"
              >
                {loading ? "WAIT..." : "ENTER OUR WORLD"}
              </PixelButton>
            </form>

            <div className="mt-3 text-right">
              <Link
                to="/forgot-password"
                className="font-sans text-xs text-action font-bold hover:underline"
              >
                Forgot password?
              </Link>
            </div>

            {/* Divider */}
            <PixelDivider label="OR" />

            <PixelButton
              type="button"
              variant="action"
              onClick={handleGoogleLogin}
              disabled={googleLoading}
              className="w-full"
            >
              <svg width="16" height="16" viewBox="0 0 24 24">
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

            <p className="font-sans text-center mt-4 text-ink/70 text-sm">
              No account?{" "}
              <Link
                to="/register"
                className="text-action font-bold hover:underline"
              >
                Sign up free
              </Link>
            </p>
          </div>
        </PixelPanel>
      </motion.div>
    </div>
  );
}
