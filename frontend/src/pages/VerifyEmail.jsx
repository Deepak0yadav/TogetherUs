import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { verifyEmail } from '../api/client';
import FloatingHearts from '../components/FloatingHearts';
import { PixelButton, PixelPanel } from '../components/PixelUIComponents';

export default function VerifyEmail() {
  const location = useLocation();
  const token = useMemo(() => new URLSearchParams(location.search).get('token') || '', [location.search]);
  const [status, setStatus] = useState(token ? 'loading' : 'error');
  const [message, setMessage] = useState(token ? 'Verifying your email...' : 'Verification token is missing.');

  useEffect(() => {
    if (!token) return undefined;

    let active = true;
    verifyEmail(token)
      .then((data) => {
        if (!active) return;
        setStatus('success');
        setMessage(data?.message || 'Email verified successfully. You can log in now.');
      })
      .catch((error) => {
        if (!active) return;
        setStatus('error');
        setMessage(error?.message || 'Unable to verify your email.');
      });

    return () => {
      active = false;
    };
  }, [token]);

  const isLoading = status === 'loading';
  const isSuccess = status === 'success';

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-8 relative overflow-y-auto bg-sky">
      <FloatingHearts count={12} />
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="w-[92vw] max-w-[520px] mx-auto"
      >
        <PixelPanel className="bg-cloud border-4 border-ink p-5 sm:p-7 md:p-8 text-center">
          <div className={`inline-flex items-center justify-center w-16 h-16 border-4 border-ink shadow-neo mb-4 font-pixel text-xl ${isSuccess ? 'bg-grass text-ink' : 'bg-sunny text-ink'}`}>
            {isSuccess ? 'OK' : '...'}
          </div>
          <h2 className="font-pixel text-sm md:text-base text-ink mb-3">
            {isLoading ? 'Verifying Email' : isSuccess ? 'Email Verified' : 'Verification Failed'}
          </h2>
          <p className="font-sans text-sm text-ink/80 leading-relaxed mb-5">{message}</p>

          <div className="flex flex-col gap-3 items-center">
            <Link to="/login">
              <PixelButton type="button" variant={isSuccess ? 'primary' : 'action'}>
                GO TO LOGIN
              </PixelButton>
            </Link>
            {!isSuccess ? (
              <Link to="/signup-success" className="font-sans text-sm text-action font-bold hover:underline">
                Need another verification email?
              </Link>
            ) : null}
          </div>
        </PixelPanel>
      </motion.div>
    </div>
  );
}
