import { useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { resetPassword } from '../api/client';
import FloatingHearts from '../components/FloatingHearts';
import { PixelButton, PixelInput, PixelLabel, PixelPanel } from '../components/PixelUIComponents';

export default function ResetPassword() {
  const location = useLocation();
  const navigate = useNavigate();
  const token = useMemo(() => new URLSearchParams(location.search).get('token') || '', [location.search]);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState(token ? '' : 'Reset token is missing.');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setMessage('');

    if (!token) {
      setError('Reset token is missing.');
      return;
    }

    if (!newPassword || !confirmPassword) {
      setError('Fill in all fields.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const data = await resetPassword(token, newPassword);
      setMessage(data?.message || 'Password reset successful. Please log in.');
      setTimeout(() => navigate('/login'), 1200);
    } catch (err) {
      setError(err?.message || 'Failed to reset password.');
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
          <h2 className="font-pixel text-sm md:text-base text-ink mb-2 text-center">Create a New Password</h2>
          <p className="font-sans text-sm text-ink/70 text-center mb-5">
            Choose a new password for your TogetherUs account.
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
              <PixelLabel>New Password</PixelLabel>
              <PixelInput
                id="reset-new-password"
                type="password"
                placeholder="Enter new password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                autoComplete="new-password"
              />
            </div>
            <div>
              <PixelLabel>Confirm New Password</PixelLabel>
              <PixelInput
                id="reset-confirm-password"
                type="password"
                placeholder="Confirm new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                autoComplete="new-password"
              />
            </div>
            <PixelButton type="submit" variant="primary" disabled={loading || !token} className="w-full mt-2">
              {loading ? 'UPDATING...' : 'SAVE NEW PASSWORD'}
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
