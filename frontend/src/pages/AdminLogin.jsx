import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { login } from '../api/client';
import { loginWithFirebase } from '../api/client';
import { useAuthStore } from '../store/authStore';
import { signInWithPopup } from 'firebase/auth';
import { auth, googleProvider, isFirebaseConfigured } from '../lib/firebase';

export default function AdminLogin() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const setAuth = useAuthStore((s) => s.setAuth);
  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await login(email, password);
      const { token, ...user } = res;

      // Keep existing app auth flow.
      setAuth(user, token);

      // Keep explicit localStorage keys for admin route guard compatibility.
      localStorage.setItem('token', token || '');
      localStorage.setItem('user', JSON.stringify(user || null));

      navigate('/admin/dashboard');
    } catch (err) {
      setError(err?.message || 'Login failed');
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
      const res = await loginWithFirebase(idToken);
      const { token, ...user } = res;

      setAuth(user, token);
      localStorage.setItem('token', token || '');
      localStorage.setItem('user', JSON.stringify(user || null));

      navigate('/admin/dashboard');
    } catch (err) {
      setError(err?.message || 'Google login failed');
    } finally {
      setGoogleLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-sky px-4">
      <div className="w-full max-w-md bg-cloud border-4 border-ink shadow-neo p-6">
        <h1 className="font-pixel text-sm text-ink m-0 mb-4">Admin Login</h1>
        {error ? (
          <div className="bg-alert/15 border-4 border-alert text-alert px-3 py-2 text-xs mb-3">
            {error}
          </div>
        ) : null}
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <input
            type="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="h-10 border-4 border-ink px-3 text-sm"
          />
          <input
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className="h-10 border-4 border-ink px-3 text-sm"
          />
          <button
            type="submit"
            disabled={loading}
            className="h-10 bg-action text-cloud border-4 border-ink font-pixel text-xs"
          >
            {loading ? 'Logging in...' : 'Login'}
          </button>
        </form>
        <div className="mt-3">
          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={googleLoading}
            className="h-10 w-full bg-action text-cloud border-4 border-ink font-pixel text-xs"
          >
            {googleLoading ? 'Connecting...' : 'Continue With Google'}
          </button>
        </div>
      </div>
    </div>
  );
}
