import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { useAuthStore } from '../store/authStore';
import { register, loginWithFirebase } from '../api/client';
import { auth, googleProvider, isFirebaseConfigured } from '../lib/firebase';
import { trackEvent } from '../lib/analytics';
import {
  PixelButton,
  PixelInput,
  PixelLabel,
  PixelDivider,
} from '../components/PixelUIComponents';


export default function Register() {
  const [name, setName] = useState('');
  const [gender, setGender] = useState('male');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const setAuth = useAuthStore((s) => s.setAuth);
  const location = useLocation();
  const navigate = useNavigate();


  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await register(email, password, name.trim(), gender);
      trackEvent({
        category: 'auth',
        action: 'register_success',
        label: 'password',
      });
      navigate(`/signup-success?email=${encodeURIComponent(data?.user?.email || email)}`, {
        state: { email: data?.user?.email || email },
      });
    } catch (e) {
      if (e?.status === 409 && e?.response?.requiresVerification) {
        navigate(`/signup-success?email=${encodeURIComponent(e?.response?.email || email)}`, {
          state: {
            email: e?.response?.email || email,
            initialMessage: e?.message || 'Check your email to verify your account.',
          },
        });
        return;
      }
      setError(e.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleLogin() {
    if (!isFirebaseConfigured || !auth || !googleProvider) {
      setError('Firebase Google login is not configured');
      return;
    }

    setError('');
    setGoogleLoading(true);
    try {
      const credential = await signInWithPopup(auth, googleProvider);
      const idToken = await credential.user.getIdToken();
      const data = await loginWithFirebase(idToken);
      const { token, ...user } = data;
      setAuth(user, token);
      trackEvent({
        category: 'auth',
        action: 'register_success',
        label: 'google',
      });
    } catch (e) {
      setError(e.message || 'Google login failed');
    } finally {
      setGoogleLoading(false);
    }
  }

  return (
    <div className="access-center">
      <section className="auth-split">
        <div className="auth-art" />
        <div className="auth-body">
          <h1>Create your account.</h1>
          <p className="auth-intro">You can set up your dating profile later.</p>
          {error && (
            <div className="bg-alert/15 border-4 border-alert text-alert px-4 py-3 text-sm mb-4 font-sans">
              {error}
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="flex flex-col gap-2 md:gap-1.5">
            <div>
              <PixelLabel htmlFor="register-display-name">Display Name</PixelLabel>
              <PixelInput
                type="text"
                placeholder="Your name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                id="register-display-name"
                maxLength={48}
                autoComplete="name"
              />
            </div>
            <div>
              <PixelLabel htmlFor="register-email">Email</PixelLabel>
              <PixelInput
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                id="register-email"
                autoComplete="email"
              />
            </div>
            <div>
              <PixelLabel>Avatar</PixelLabel>
              <div className="flex gap-3">
                {[
                  ['male', 'Guy'],
                  ['female', 'Girl'],
                ].map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={gender === value}
                    onClick={() => setGender(value)}
                    className={`flex-1 border-4 py-2 font-pixel text-[10px] uppercase cursor-pointer transition-none ${
                      gender === value
                        ? 'bg-sunny border-ink text-ink shadow-neo-sm'
                        : 'bg-cloud border-ink/30 text-ink/50 hover:bg-sky/20'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <PixelLabel htmlFor="register-password">Password</PixelLabel>
              <PixelInput
                type="password"
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                id="register-password"
                autoComplete="new-password"
              />
            </div>
            <PixelButton
              type="submit"
              variant="primary"
              disabled={loading}
              id="register-submit"
              className="mt-2 w-full text-[8px] sm:text-[10px] md:text-xs leading-tight whitespace-normal text-center px-2 sm:px-4 min-h-[42px] sm:min-h-[48px]"
            >
              {loading ? "Creating account..." : "Create account"}
            </PixelButton>
          </form>

          {/* Divider */}
          <PixelDivider
            label="OR"
            className="my-2 md:my-1"
          />

          <PixelButton
            type="button"
            variant="action"
            onClick={handleGoogleLogin}
            disabled={googleLoading}
            className="w-full text-[8px] sm:text-[10px] md:text-xs leading-tight whitespace-normal text-center px-2 sm:px-4 min-h-[42px] sm:min-h-[48px]"
          >
            <svg width="16" height="16" viewBox="0 0 24 24">
              <path fill="#4285f4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
            </svg>
            {googleLoading ? 'Connecting...' : 'Continue with Google'}
          </PixelButton>

          <p
            className="font-sans text-center mt-3 md:mt-2 text-ink/70 text-xs md:text-sm">
            Already have an account?{' '}
            <Link to="/login" state={location.state} className="text-action font-bold hover:underline">
              Log in
            </Link>
          </p>
        </div>
      </section>
    </div>
  );
}
