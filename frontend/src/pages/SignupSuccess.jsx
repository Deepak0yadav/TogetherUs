import { useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { resendVerification } from '../api/client';
import FloatingHearts from '../components/FloatingHearts';
import { PixelButton, PixelPanel } from '../components/PixelUIComponents';

export default function SignupSuccess() {
  const location = useLocation();
  const email = useMemo(() => {
    const stateEmail = typeof location.state?.email === 'string' ? location.state.email : '';
    if (stateEmail) return stateEmail;
    return new URLSearchParams(location.search).get('email') || '';
  }, [location.search, location.state]);

  const [message, setMessage] = useState(
    typeof location.state?.initialMessage === 'string' ? location.state.initialMessage : ''
  );
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  async function handleResend() {
    if (!email) {
      setError('Email address is missing. Please sign up again.');
      return;
    }

    setSending(true);
    setError('');
    setMessage('');
    try {
      const data = await resendVerification(email);
      setMessage(data?.message || 'Verification email sent.');
    } catch (err) {
      setError(err?.message || 'Failed to resend verification email.');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-8 relative overflow-y-auto bg-sky">
      <FloatingHearts count={12} />
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="w-[92vw] max-w-[560px] mx-auto"
      >
        <PixelPanel className="bg-cloud border-4 border-ink p-5 sm:p-7 md:p-8 text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-sunny border-4 border-ink shadow-neo mb-4 font-pixel text-xl text-ink">
            @
          </div>
          <h2 className="font-pixel text-sm md:text-base text-ink mb-3">Check Your Email</h2>
          <p className="font-sans text-sm text-ink/80 leading-relaxed mb-3">
            We sent a verification link to <strong>{email || 'your inbox'}</strong>. Open it to activate your TogetherUs account.
          </p>
          <p className="font-sans text-sm text-ink/70 leading-relaxed mb-5">
            The link expires in 15 minutes. Once verified, you can log in and keep building your shared space.
          </p>

          {error && (
            <div className="bg-alert/15 border-4 border-alert text-alert px-4 py-3 text-sm mb-4 font-sans text-left">
              {error}
            </div>
          )}

          {message && (
            <div className="bg-grass/20 border-4 border-ink text-ink px-4 py-3 text-sm mb-4 font-sans text-left">
              {message}
            </div>
          )}

          <div className="flex flex-col gap-3 items-center">
            <PixelButton type="button" variant="action" onClick={handleResend} disabled={sending} className="w-full sm:w-auto">
              {sending ? 'SENDING...' : 'RESEND VERIFICATION EMAIL'}
            </PixelButton>
            <Link to="/login" className="font-sans text-sm text-action font-bold hover:underline">
              Back to login
            </Link>
          </div>
        </PixelPanel>
      </motion.div>
    </div>
  );
}
