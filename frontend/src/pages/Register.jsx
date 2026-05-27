import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { signInWithPopup } from 'firebase/auth';
import { useAuthStore } from '../store/authStore';
import { joinCouple, register, loginWithFirebase } from '../api/client';
import { auth, googleProvider, isFirebaseConfigured } from '../lib/firebase';
import { trackEvent } from '../lib/analytics';
import { detectTabletLikeDevice } from '../lib/deviceLayout';
import PixelScene from '../components/PixelScene';
import FloatingHearts from '../components/FloatingHearts';
import {
  PixelButton,
  PixelInput,
  PixelLabel,
  PixelPanel,
  PixelDivider,
} from '../components/PixelUIComponents';

const PENDING_INVITE_KEY = 'togetherus-pending-invite';

export default function Register() {
  const [name, setName] = useState('');
  const [gender, setGender] = useState('male');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [isTabletLikeDevice, setIsTabletLikeDevice] = useState(false);
  const setAuth = useAuthStore((s) => s.setAuth);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const handleResize = () => {
      setIsTabletLikeDevice(detectTabletLikeDevice());
    };

    handleResize();
    window.addEventListener('resize', handleResize);
    window.visualViewport?.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      window.visualViewport?.removeEventListener('resize', handleResize);
    };
  }, []);

  async function finishRegistration() {
    const pendingInviteCode = sessionStorage.getItem(PENDING_INVITE_KEY);
    if (pendingInviteCode) {
      await joinCouple(pendingInviteCode);
      trackEvent({
        category: 'invite',
        action: 'invite_join_success',
        label: 'after_register',
      });
      sessionStorage.removeItem(PENDING_INVITE_KEY);
      navigate('/home', { state: { autoJoin: true } });
      return;
    }

    // First-time users go to character selection before entering the app
    const currentUser = useAuthStore.getState().user;
    if (currentUser && !currentUser.hasSelectedCharacter && !currentUser.selectedCharacterId) {
      navigate('/character-select');
      return;
    }

    const from = location.state?.from || '/home';
    navigate(from);
  }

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
      await finishRegistration();
    } catch (e) {
      setError(e.message || 'Google login failed');
    } finally {
      setGoogleLoading(false);
    }
  }

  return (
    <div
      className={`min-h-screen flex items-center justify-center relative overflow-y-auto bg-sky ${
        isTabletLikeDevice
          ? 'px-4 md:px-6 py-2 sm:py-8 md:py-0 md:pt-[56px]'
          : 'px-4 md:px-6 lg:px-4 py-2 sm:py-8 md:py-0 md:pt-[56px] lg:pt-0 lg:py-8'
      }`}>
      <FloatingHearts count={12} />

      <motion.div
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="w-full"
      >
        <PixelPanel
          className={`w-[92vw] max-w-[330px] sm:w-[90%] sm:max-w-[400px] md:w-full md:max-w-[920px] md:max-h-[calc(100dvh-104px)] mx-auto bg-cloud border-4 border-ink shadow-neo overflow-hidden relative z-10 grid md:grid-cols-[minmax(280px,0.88fr)_minmax(340px,1fr)] md:min-h-[500px] ${
            isTabletLikeDevice
              ? ''
              : 'lg:max-w-4xl lg:max-h-none lg:grid-cols-[minmax(280px,1fr)_minmax(360px,1.15fr)] lg:min-h-0'
          }`}
        >
          <div
            className={`hidden md:flex flex-col items-center justify-center overflow-hidden relative md:min-h-[500px] md:border-r-4 border-ink ${
              isTabletLikeDevice ? '' : 'lg:min-h-[420px]'
            }`}>
            <PixelScene
              className={`w-full h-full md:!bg-[length:100%_100%] ${
                isTabletLikeDevice ? '' : 'lg:!bg-[length:cover]'
              }`}
              backgroundSize="cover"
              style={{ borderRadius: 0 }}
            />
            <div className="absolute bottom-6 left-0 right-0 text-center z-[2] bg-ink/50 py-2">
              <p className="font-pixel text-[10px] text-sunny leading-relaxed opacity-90">
                Build your virtual love world
              </p>
            </div>
          </div>

          {/* Right: Form */}
          <div className="p-3 sm:p-5 md:p-8 flex flex-col justify-center relative">
            <div className="text-center mb-3 md:mb-5">
              <h2 className="font-pixel text-sm md:text-base text-ink my-1 md:my-3">
                Create Your Room
              </h2>
              <p className="font-sans text-ink/70 text-sm">
                Build a shared pixel world with your partner
              </p>
            </div>

            {error && (
              <div className="bg-alert/15 border-4 border-alert text-alert px-4 py-3 text-sm mb-4 font-sans">
                {error}
              </div>
            )}

            <form
              onSubmit={handleSubmit}
              className={`flex flex-col gap-2 md:gap-1.5 ${
                isTabletLikeDevice ? '' : 'lg:gap-3'
              }`}>
              <div>
                <PixelLabel>Display Name</PixelLabel>
                <PixelInput
                  type="text"
                  placeholder="Adventurer"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  id="register-display-name"
                  maxLength={48}
                  autoComplete="name"
                />
              </div>
              <div>
                <PixelLabel>Email</PixelLabel>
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
                <PixelLabel>Password</PixelLabel>
                <PixelInput
                  type="password"
                  placeholder="••••••••"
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
                {loading ? 'WAIT...' : 'CREATE YOUR ROOM 💕'}
              </PixelButton>
            </form>

            {/* Divider */}
            <PixelDivider
              label="OR"
              className={`my-2 md:my-1 ${isTabletLikeDevice ? '' : 'lg:my-4'}`}
            />

            <PixelButton
              type="button"
              variant="action"
              onClick={handleGoogleLogin}
              disabled={googleLoading}
              className="w-full text-[8px] sm:text-[10px] md:text-xs leading-tight whitespace-normal text-center px-2 sm:px-4 min-h-[42px] sm:min-h-[48px]"
            >
              <svg width="16" height="16" viewBox="0 0 24 24">
                <path fill="#fff" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
              {googleLoading ? 'CONNECTING...' : 'CONTINUE WITH GOOGLE'}
            </PixelButton>

            <p
              className={`font-sans text-center mt-3 md:mt-2 text-ink/70 text-xs md:text-sm ${
                isTabletLikeDevice ? '' : 'lg:mt-4'
              }`}>
              Already have an account?{' '}
              <Link to="/login" className="text-action font-bold hover:underline">
                Log in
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
