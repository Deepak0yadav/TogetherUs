import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { signInWithPopup } from "firebase/auth";
import { useAuthStore } from "../store/authStore";
import { joinCouple, login, loginWithFirebase } from "../api/client";
import { auth, googleProvider, isFirebaseConfigured } from "../lib/firebase";
import PixelScene from "../components/PixelScene";
import FloatingHearts from "../components/FloatingHearts";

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
    const pendingInviteCode = sessionStorage.getItem(PENDING_INVITE_KEY);
    if (pendingInviteCode) {
      await joinCouple(pendingInviteCode);
      sessionStorage.removeItem(PENDING_INVITE_KEY);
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
      setAuth(user, token, {
        pendingMovementTutorial: Boolean(data.isNewUser),
      });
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
      setAuth(user, token, {
        pendingMovementTutorial: Boolean(data.isNewUser),
      });
      await finishLogin();
    } catch (e) {
      console.error("[login] Google login failed:", e.code, e.message);
      setError(e.message || "Google login failed");
    } finally {
      setGoogleLoading(false);
    }
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "20px 16px",
        position: "relative",
        overflowY: "auto",
        backgroundColor: "#0F0C20",
      }}
    >
      <FloatingHearts count={12} />

      {/* Inject Pixel Button and Border CSS */}
      <style>{`
        .pixel-shadow-border {
          box-shadow: 4px 0 0 0 white, -4px 0 0 0 white, 0 -4px 0 0 white, 0 4px 0 0 white, 8px 4px 0 0 white, -8px 4px 0 0 white, 4px 8px 0 0 white, -4px 8px 0 0 white, 0 0 0 4px rgba(0,0,0,0.8) inset;
        }
        .pixel-btn {
          font-family: 'Press Start 2P', monospace;
          text-transform: uppercase;
          transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.2s;
          cursor: pointer;
          border: none;
        }
        .pixel-btn:active {
          transform: translateY(4px) scale(0.95);
        }
        .pixel-btn-primary {
          background-color: #FFB3C6; 
          color: #24113A;
          box-shadow: 4px 0 0 0 #FFB3C6, -4px 0 0 0 #FFB3C6, 0 -4px 0 0 #FFB3C6, 0 4px 0 0 #FFB3C6, 0 8px 0 0 rgba(0,0,0,0.7);
        }
        .pixel-btn-primary:hover {
           background-color: #fff;
           transform: scale(1.05) translateY(-2px);
           box-shadow: 4px 0 0 0 #fff, -4px 0 0 0 #fff, 0 -4px 0 0 #fff, 0 4px 0 0 #fff, 0 10px 0 0 rgba(0,0,0,0.5), 0 0 20px 8px rgba(255, 179, 198, 0.6);
        }
        .pixel-btn-secondary {
          background-color: #3B1C5A; 
          color: white;
          box-shadow: 4px 0 0 0 #3B1C5A, -4px 0 0 0 #3B1C5A, 0 -4px 0 0 #3B1C5A, 0 4px 0 0 #3B1C5A, 0 8px 0 0 rgba(0,0,0,0.7);
        }
        .pixel-btn-secondary:hover {
          background-color: #552782;
          transform: scale(1.05) translateY(-2px);
          box-shadow: 4px 0 0 0 #552782, -4px 0 0 0 #552782, 0 -4px 0 0 #552782, 0 4px 0 0 #552782, 0 10px 0 0 rgba(0,0,0,0.5), 0 0 20px 8px rgba(255, 179, 198, 0.3);
        }
        .love-input-pixel {
          font-family: 'VT323', monospace;
          font-size: 1rem;
          padding: 8px 12px;
          background: rgba(0,0,0,0.6);
          border: 2px solid #FFB3C6;
          color: white;
          outline: none;
          transition: border-color 0.2s;
        }
        .love-input-pixel:focus {
          border-color: #FFF;
          box-shadow: 0 0 10px rgba(255, 179, 198, 0.5);
        }
      `}</style>

      {/* Split card container */}
      <motion.div
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="pixel-shadow-border"
        style={{
          display: "flex",
          width: "100%",
          maxWidth: 600,
          minHeight: "auto",
          overflow: "hidden",
          position: "relative",
          zIndex: 1,
          backgroundColor: "rgba(0,0,0,0.7)",
        }}
      >
        {/* Left: Pixel Scene */}
        <div
          style={{
            flex: "1 1 45%",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            overflow: "hidden",
            position: "relative",
            minHeight: 400,
            borderRight: "4px solid #fff",
          }}
          className="hidden-mobile"
        >
          <PixelScene style={{ borderRadius: 0 }} />
          <div
            style={{
              position: "absolute",
              bottom: 24,
              left: 0,
              right: 0,
              textAlign: "center",
              zIndex: 2,
              background: "rgba(0,0,0,0.5)",
              padding: "8px 0",
            }}
          >
            <p
              style={{
                fontFamily: '"Press Start 2P", monospace',
                color: "#FFC2D1",
                fontSize: 10,
                lineHeight: "1.4",
                opacity: 0.9,
                dropShadow: "2px 2px 0 #000",
              }}
            >
              Your love story continues here ✨
            </p>
          </div>
        </div>

        {/* Right: Form */}
        <div
          style={{
            flex: "1 1 55%",
            padding: "24px 20px",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
          }}
        >
          {/* Logo */}
          <div style={{ textAlign: "center", marginBottom: 24 }}>
            <h2
              style={{
                fontFamily: '"Press Start 2P", monospace',
                fontSize: 16,
                color: "white",
                margin: "12px 0 8px",
                textShadow: "2px 2px 0 #FF4D6D",
              }}
            >
              Welcome Back
            </h2>
            <p
              style={{
                fontFamily: '"VT323", monospace',
                color: "#FFD1DC",
                fontSize: 16,
              }}
            >
              Sign in to enter your shared space
            </p>
          </div>

          {error && (
            <div
              style={{
                background: "rgba(220,38,38,0.15)",
                border: "1px solid rgba(220,38,38,0.3)",
                borderRadius: 12,
                color: "#fca5a5",
                padding: "10px 14px",
                fontSize: 13,
                marginBottom: 16,
              }}
            >
              {error}
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            style={{ display: "flex", flexDirection: "column", gap: 12 }}
          >
            <div>
              <label
                style={{
                  fontFamily: '"VT323", monospace',
                  color: "#FFC2D1",
                  fontSize: 13,
                  display: "block",
                  marginBottom: 4,
                }}
              >
                Email
              </label>
              <input
                className="love-input-pixel"
                style={{ width: "100%", boxSizing: "border-box" }}
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                id="login-email"
              />
            </div>
            <div>
              <label
                style={{
                  fontFamily: '"VT323", monospace',
                  color: "#FFC2D1",
                  fontSize: 13,
                  display: "block",
                  marginBottom: 4,
                }}
              >
                Password
              </label>
              <input
                className="love-input-pixel"
                style={{ width: "100%", boxSizing: "border-box" }}
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                id="login-password"
              />
            </div>
            <button
              type="submit"
              className="pixel-btn pixel-btn-primary"
              disabled={loading}
              id="login-submit"
              style={{ marginTop: 8, padding: "10px", fontSize: "10px" }}
            >
              {loading ? "WAIT..." : "ENTER OUR WORLD"}
            </button>
          </form>

          {/* Divider */}
          <div
            style={{
              position: "relative",
              margin: "16px 0",
              textAlign: "center",
            }}
          >
            <div style={{ height: 2, background: "#FF4D6D" }} />
            <span
              style={{
                position: "absolute",
                top: "50%",
                left: "50%",
                transform: "translate(-50%, -50%)",
                background: "#0a0a0a",
                padding: "0 8px",
                fontFamily: '"VT323", monospace',
                color: "#FFD1DC",
                fontSize: 14,
              }}
            >
              OR
            </span>
          </div>

          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={googleLoading}
            className="pixel-btn pixel-btn-secondary"
            style={{
              textDecoration: "none",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              width: "100%",
              padding: "12px",
              fontSize: "10px",
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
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
          </button>

          <p
            style={{
              fontFamily: '"VT323", monospace',
              textAlign: "center",
              marginTop: 16,
              color: "#FFD1DC",
              fontSize: 16,
            }}
          >
            No account?{" "}
            <Link
              to="/register"
              style={{
                color: "#FF4D6D",
                textDecoration: "none",
                fontWeight: 600,
              }}
            >
              Sign up free 
            </Link>
          </p>
        </div>
      </motion.div>

      {/* Mobile-only: hide left panel */}
      <style>{`
        @media (max-width: 700px) {
          .hidden-mobile { display: none !important; }
        }
      `}</style>
    </div>
  );
}
