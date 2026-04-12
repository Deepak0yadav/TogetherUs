import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { forgotPassword } from '../api/client';
import FloatingHearts from '../components/FloatingHearts';
import {
  PixelButton,
  PixelInput,
  PixelLabel,
  PixelPanel,
} from '../components/PixelUIComponents';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setMessage('');

    if (!email) {
      setError('Enter your account email.');
      return;
    }

    setLoading(true);
    try {
      const data = await forgotPassword(email);
      setMessage(data?.message || 'If that account exists, check your email for a reset link.');
      setTimeout(() => navigate('/login'), 1200);
    } catch (err) {
      setError(err?.message || 'Failed to send password reset email.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-8 relative overflow-y-auto bg-sky">
      <FloatingHearts count={12} />
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="w-[90%] sm:w-full max-w-[360px] sm:max-w-md md:max-w-lg mx-auto"
      >
        <PixelPanel className="bg-cloud border-4 border-ink p-4 sm:p-6 md:p-8">
          <h2 className="font-pixel text-sm md:text-base text-ink mb-2 text-center">Forgot Password</h2>
          <p className="font-sans text-sm text-ink/70 text-center mb-5">
            Enter your email and we will send you a secure password reset link.
          </p>

          {error && (
            <div className="bg-alert/15 border-4 border-alert text-alert px-4 py-3 text-sm mb-4 font-sans">
              {error}
            </div>
          )}

          {message && (
            <div className="bg-grass/20 border-4 border-ink text-ink px-4 py-3 text-sm mb-4 font-sans">
              {message}
            </div>
          )}

          <form onSubmit={handleSubmit} className="grid gap-3">
            <div>
              <PixelLabel>Email</PixelLabel>
              <PixelInput
                id="forgot-email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />
            </div>
            <PixelButton type="submit" variant="primary" disabled={loading} className="w-full mt-2">
              {loading ? 'SENDING...' : 'SEND RESET LINK'}
            </PixelButton>
          </form>

          <p className="font-sans text-center mt-4 text-ink/70 text-sm">
            Back to{' '}
            <Link to="/login" className="text-action font-bold hover:underline">
              login
            </Link>
          </p>
        </PixelPanel>
      </motion.div>
    </div>
  );
}
