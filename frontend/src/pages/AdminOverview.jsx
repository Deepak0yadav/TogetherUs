import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { useAuthStore } from '../store/authStore';

export default function AdminOverview() {
  const [message, setMessage] = useState('Checking access...');
  const [verifiedUsers, setVerifiedUsers] = useState(null);
  const navigate = useNavigate();
  const logout = useAuthStore((s) => s.logout);

  function handleLogout() {
    logout();
    try {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
    } catch {}
    navigate('/admin/login', { replace: true });
  }

  useEffect(() => {
    let cancelled = false;

    api
      .get('/admin/dashboard')
      .then((res) => {
        if (cancelled) return;
        setVerifiedUsers(res?.verifiedUsers);
        setMessage(res?.message || 'Admin access granted');
      })
      .catch((err) => {
        if (cancelled) return;
        if (err?.status === 401 || err?.status === 403) {
          navigate('/admin/login', { replace: true });
          return;
        }
        setMessage('Unable to load admin dashboard');
      });

    return () => {
      cancelled = true;
    };
  }, [navigate]);

  return (
    <div className="min-h-screen bg-sky px-4 py-6">
      <div className="w-full max-w-6xl mx-auto bg-cloud border-4 border-ink shadow-neo p-6">
        <div className="flex items-center justify-between gap-3 mb-2">
          <h1 className="font-pixel text-sm text-ink m-0">Admin Dashboard</h1>
          <button
            type="button"
            onClick={handleLogout}
            className="h-9 px-3 bg-alert text-cloud border-4 border-ink font-pixel text-[10px]"
          >
            Logout
          </button>
        </div>
        <p className="text-sm text-ink/80 m-0 mb-4">{message}</p>

        {verifiedUsers != null && (
          <div className="border-4 border-ink p-3 bg-mint/20">
            <p className="font-pixel text-[10px] uppercase m-0 text-ink/80">Verified accounts</p>
            <p className="m-0 mt-1 text-lg font-bold">{verifiedUsers}</p>
          </div>
        )}
      </div>
    </div>
  );
}
