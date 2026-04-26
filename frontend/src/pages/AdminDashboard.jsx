import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { useAuthStore } from '../store/authStore';

function formatDateTime(value) {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString();
}

export default function AdminDashboard() {
  const [message, setMessage] = useState('Checking access...');
  const [analytics, setAnalytics] = useState({
    summary: null,
    events: [],
    users: [],
  });
  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const [analyticsError, setAnalyticsError] = useState('');
  const [form, setForm] = useState({
    title: '',
    description: '',
    start_time: '',
    duration_minutes: 60,
    max_male_slots: 50,
    max_female_slots: 50,
    total_rounds: 4,
    match_duration_sec: 300,
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [createdEvent, setCreatedEvent] = useState(null);
  const [copied, setCopied] = useState(false);
  const [deletingEventId, setDeletingEventId] = useState(null);
  const navigate = useNavigate();
  const logout = useAuthStore((s) => s.logout);

  async function loadAnalytics() {
    setAnalyticsLoading(true);
    setAnalyticsError('');
    try {
      const res = await api.get('/admin/analytics');
      setAnalytics({
        summary: res?.summary || null,
        events: Array.isArray(res?.events) ? res.events : [],
        users: Array.isArray(res?.users) ? res.users : [],
      });
    } catch (err) {
      if (err?.status === 401 || err?.status === 403) {
        navigate('/admin/login', { replace: true });
        return;
      }
      setAnalyticsError(err?.response?.error || err?.message || 'Failed to load analytics');
    } finally {
      setAnalyticsLoading(false);
    }
  }

  function handleLogout() {
    logout();
    try {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
    } catch {}
    navigate('/admin/login', { replace: true });
  }

  function updateField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleCreateEvent(e) {
    e.preventDefault();
    setSubmitError('');
    setCreatedEvent(null);
    setCopied(false);
    setSubmitting(true);

    try {
      const payload = {
        ...form,
        start_time: new Date(form.start_time).toISOString(),
        duration_minutes: Number(form.duration_minutes),
        max_male_slots: Number(form.max_male_slots),
        max_female_slots: Number(form.max_female_slots),
        total_rounds: Number(form.total_rounds),
        match_duration_sec: Number(form.match_duration_sec),
      };

      const res = await api.post('/admin/events', payload);
      setCreatedEvent(res?.data || null);
      setMessage('Event created successfully');
      await loadAnalytics();
    } catch (err) {
      setSubmitError(err?.response?.error || err?.message || 'Failed to create event');
    } finally {
      setSubmitting(false);
    }
  }

  async function copyJoinLink() {
    if (!createdEvent?.id) return;
    const joinLink = `${window.location.origin}/public-space/${createdEvent.id}/join`;
    try {
      await navigator.clipboard.writeText(joinLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  async function handleDeleteEvent(event) {
    if (!event?.id) return;
    const confirmed = window.confirm(`Delete "${event.title || 'this event'}"? This cannot be undone.`);
    if (!confirmed) return;

    setAnalyticsError('');
    setDeletingEventId(event.id);
    try {
      await api.delete(`/admin/events/${event.id}`);
      if (createdEvent?.id === event.id) {
        setCreatedEvent(null);
        setCopied(false);
      }
      setMessage('Event deleted successfully');
      await loadAnalytics();
    } catch (err) {
      setAnalyticsError(err?.response?.error || err?.message || 'Failed to delete event');
    } finally {
      setDeletingEventId(null);
    }
  }

  useEffect(() => {
    let cancelled = false;

    api
      .get('/admin/dashboard')
      .then((res) => {
        if (cancelled) return;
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

    loadAnalytics().catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [navigate]); // eslint-disable-line react-hooks/exhaustive-deps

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

        {analyticsLoading ? (
          <div className="border-4 border-ink bg-cloud/70 px-3 py-2 text-xs mb-4">
            Loading analytics...
          </div>
        ) : null}
        {analyticsError ? (
          <div className="bg-alert/15 border-4 border-alert text-alert px-3 py-2 text-xs mb-4">
            {analyticsError}
          </div>
        ) : null}

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
          <div className="border-4 border-ink p-3 bg-sunny/20">
            <p className="font-pixel text-[10px] uppercase m-0 text-ink/80">Total Events</p>
            <p className="m-0 mt-1 text-lg font-bold">{analytics.summary?.total_events ?? 0}</p>
          </div>
          <div className="border-4 border-ink p-3 bg-action/10">
            <p className="font-pixel text-[10px] uppercase m-0 text-ink/80">Live Events</p>
            <p className="m-0 mt-1 text-lg font-bold">{analytics.summary?.live_events ?? 0}</p>
          </div>
          <div className="border-4 border-ink p-3 bg-mint/20">
            <p className="font-pixel text-[10px] uppercase m-0 text-ink/80">Registered Users</p>
            <p className="m-0 mt-1 text-lg font-bold">{analytics.summary?.registered_users ?? 0}</p>
          </div>
          <div className="border-4 border-ink p-3 bg-cloud">
            <p className="font-pixel text-[10px] uppercase m-0 text-ink/80">Total Registrations</p>
            <p className="m-0 mt-1 text-lg font-bold">{analytics.summary?.total_registrations ?? 0}</p>
          </div>
        </div>

        <div className="grid lg:grid-cols-2 gap-4 mb-4">
          <div className="border-4 border-ink">
            <div className="px-3 py-2 bg-sunny/30 border-b-4 border-ink font-pixel text-[10px] uppercase">
              Events Created ({analytics.events.length})
            </div>
            <div className="max-h-[320px] overflow-auto">
              <table className="w-full text-xs border-collapse">
                <thead className="bg-cloud sticky top-0">
                  <tr className="border-b-4 border-ink">
                    <th className="text-left p-2">Title</th>
                    <th className="text-left p-2">Status</th>
                    <th className="text-left p-2">Start</th>
                    <th className="text-left p-2">Regs</th>
                    <th className="text-left p-2">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {analytics.events.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-2 text-ink/70">
                        No events created yet.
                      </td>
                    </tr>
                  ) : (
                    analytics.events.map((event) => (
                      <tr key={event.id} className="border-b border-ink/20">
                        <td className="p-2">{event.title || '-'}</td>
                        <td className="p-2 uppercase">{event.status || '-'}</td>
                        <td className="p-2">{formatDateTime(event.start_time)}</td>
                        <td className="p-2">{event.registrations ?? 0}</td>
                        <td className="p-2">
                          <button
                            type="button"
                            onClick={() => handleDeleteEvent(event)}
                            disabled={deletingEventId === event.id}
                            className="h-8 px-3 bg-alert text-cloud border-4 border-ink font-pixel text-[10px]"
                          >
                            {deletingEventId === event.id ? 'Deleting...' : 'Delete'}
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="border-4 border-ink">
            <div className="px-3 py-2 bg-mint/30 border-b-4 border-ink font-pixel text-[10px] uppercase">
              Event Registrations ({analytics.users.length})
            </div>
            <div className="max-h-[320px] overflow-auto">
              <table className="w-full text-xs border-collapse">
                <thead className="bg-cloud sticky top-0">
                  <tr className="border-b-4 border-ink">
                    <th className="text-left p-2">Event</th>
                    <th className="text-left p-2">Name</th>
                    <th className="text-left p-2">Email</th>
                    <th className="text-left p-2">Status</th>
                    <th className="text-left p-2">Registered</th>
                  </tr>
                </thead>
                <tbody>
                  {analytics.users.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-2 text-ink/70">
                        No event registrations yet.
                      </td>
                    </tr>
                  ) : (
                    analytics.users.map((user) => (
                      <tr key={user.id} className="border-b border-ink/20">
                        <td className="p-2">{user.event_title || '-'}</td>
                        <td className="p-2">{user.name || '-'}</td>
                        <td className="p-2">{user.email || '-'}</td>
                        <td className="p-2 uppercase">{user.status || '-'}</td>
                        <td className="p-2">{formatDateTime(user.registered_at)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <form onSubmit={handleCreateEvent} className="grid gap-3 border-4 border-ink p-4 bg-cloud/50">
          <h2 className="font-pixel text-[10px] uppercase m-0">Create New Event</h2>
          <div className="grid gap-1">
            <label className="font-pixel text-[10px] text-ink uppercase">Event Title</label>
            <input
              type="text"
              placeholder="Event title"
              value={form.title}
              onChange={(e) => updateField('title', e.target.value)}
              required
              className="h-10 border-4 border-ink px-3 text-sm"
            />
          </div>
          <div className="grid gap-1">
            <label className="font-pixel text-[10px] text-ink uppercase">Description</label>
            <textarea
              placeholder="Description"
              value={form.description}
              onChange={(e) => updateField('description', e.target.value)}
              className="min-h-[80px] border-4 border-ink px-3 py-2 text-sm"
            />
          </div>
          <div className="grid gap-1">
            <label className="font-pixel text-[10px] text-ink uppercase">Start Time (UTC)</label>
            <input
              type="datetime-local"
              value={form.start_time}
              onChange={(e) => updateField('start_time', e.target.value)}
              required
              className="h-10 border-4 border-ink px-3 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1">
              <label className="font-pixel text-[10px] text-ink uppercase">Duration (Minutes)</label>
              <input
                type="number"
                min="1"
                value={form.duration_minutes}
                onChange={(e) => updateField('duration_minutes', e.target.value)}
                required
                className="h-10 border-4 border-ink px-3 text-sm"
                placeholder="Duration (min)"
              />
            </div>
            <div className="grid gap-1">
              <label className="font-pixel text-[10px] text-ink uppercase">Total Rounds</label>
              <input
                type="number"
                min="1"
                value={form.total_rounds}
                onChange={(e) => updateField('total_rounds', e.target.value)}
                required
                className="h-10 border-4 border-ink px-3 text-sm"
                placeholder="Total rounds"
              />
            </div>
            <div className="grid gap-1">
              <label className="font-pixel text-[10px] text-ink uppercase">Male Slots</label>
              <input
                type="number"
                min="1"
                value={form.max_male_slots}
                onChange={(e) => updateField('max_male_slots', e.target.value)}
                required
                className="h-10 border-4 border-ink px-3 text-sm"
                placeholder="Male slots"
              />
            </div>
            <div className="grid gap-1">
              <label className="font-pixel text-[10px] text-ink uppercase">Female Slots</label>
              <input
                type="number"
                min="1"
                value={form.max_female_slots}
                onChange={(e) => updateField('max_female_slots', e.target.value)}
                required
                className="h-10 border-4 border-ink px-3 text-sm"
                placeholder="Female slots"
              />
            </div>
          </div>
          <div className="grid gap-1">
            <label className="font-pixel text-[10px] text-ink uppercase">Match Duration (Seconds)</label>
            <input
              type="number"
              min="1"
              value={form.match_duration_sec}
              onChange={(e) => updateField('match_duration_sec', e.target.value)}
              required
              className="h-10 border-4 border-ink px-3 text-sm"
              placeholder="Match duration (sec)"
            />
          </div>
          {submitError ? (
            <div className="bg-alert/15 border-4 border-alert text-alert px-3 py-2 text-xs">
              {submitError}
            </div>
          ) : null}
          <button
            type="submit"
            disabled={submitting}
            className="h-10 bg-action text-cloud border-4 border-ink font-pixel text-xs"
          >
            {submitting ? 'Creating...' : 'Create Event'}
          </button>
        </form>

        {createdEvent ? (
          <div className="mt-4 border-4 border-ink p-3 text-xs bg-sunny/20 grid gap-2">
            <div>
              Created: <strong>{createdEvent.title}</strong> ({createdEvent.id})
            </div>
            <div className="break-all">
              Join link: <span className="font-mono">{window.location.origin}/public-space/{createdEvent.id}/join</span>
            </div>
            <div>
              <button
                type="button"
                onClick={copyJoinLink}
                className="h-8 px-3 bg-action text-cloud border-4 border-ink font-pixel text-[10px]"
              >
                {copied ? 'Copied!' : 'Copy Join Link'}
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
