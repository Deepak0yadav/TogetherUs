import { useState } from 'react';
import { useAuthStore } from '../store/authStore';
import { leaveCouple } from '../api/client';

export default function SettingsPanel({ open, onClose, character, onCharacterChange }) {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const [gender, setGender] = useState(character?.gender || 'male');
  const [saved, setSaved] = useState(false);

  function handleSave() {
    const c = { gender, palette: character?.palette || 'amber' };
    localStorage.setItem('togetheros-character', JSON.stringify(c));
    onCharacterChange?.(c);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  async function handleLogout() {
    onClose?.();
    try {
      await leaveCouple();
    } catch (error) {
      console.warn('[auth] leave room on sign out failed', error?.message || error);
    } finally {
      logout();
    }
  }

  if (!open) return null;

  const sectionLabel = {
    color: '#6b7280', fontSize: 11, fontWeight: 600,
    letterSpacing: 1, display: 'block', marginBottom: 8, textTransform: 'uppercase',
  };

  const infoRow = {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    padding: '10px 0', borderBottom: '1px solid rgba(255,255,255,0.06)',
  };

  const infoLabel = { color: '#9ca3af', fontSize: 13 };
  const infoValue = { color: '#e8e8f0', fontSize: 13, fontWeight: 500 };

  return (
    <div style={{
      position: 'fixed', top: 48, left: 0, right: 0, bottom: 0, zIndex: 1050,
      background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
    }}>
      <div style={{
        background: 'rgba(10,10,22,0.96)', border: '1px solid rgba(255,255,255,0.1)',
        borderRadius: 20, width: 420, maxHeight: 'calc(100vh - 48px - 40px)',
        padding: '28px 32px', overflowY: 'auto',
        boxShadow: '0 16px 64px rgba(0,0,0,0.7)',
      }}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
          <span style={{ color: '#e8e8f0', fontWeight: 700, fontSize: 18 }}>Settings</span>
          <button onClick={onClose} style={{
            background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)',
            color: '#9ca3af', cursor: 'pointer', fontSize: 16, width: 30, height: 30,
            borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>x</button>
        </div>

        {/* Account */}
        <div style={{ marginBottom: 20 }}>
          <label style={sectionLabel}>Account</label>
          <div style={{
            background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)',
            borderRadius: 12, padding: '16px',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
              <div style={{
                width: 40, height: 40, borderRadius: '50%',
                background: 'linear-gradient(135deg, #7c3aed, #14b8a6)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 16, fontWeight: 700, color: '#fff', flexShrink: 0,
              }}>
                {(user?.name || user?.email || 'U')[0].toUpperCase()}
              </div>
              <div>
                <div style={{ color: '#e8e8f0', fontSize: 14, fontWeight: 600 }}>{user?.name || user?.email?.split('@')[0]}</div>
                <div style={{ color: '#6b7280', fontSize: 12 }}>{user?.email}</div>
              </div>
            </div>
            <button onClick={handleLogout} style={{
              width: '100%', background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.25)',
              borderRadius: 10, padding: '9px 0', color: '#f87171', cursor: 'pointer',
              fontSize: 13, fontWeight: 600, transition: 'all 0.2s',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(239,68,68,0.25)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(239,68,68,0.12)'; }}
            >Sign Out</button>
          </div>
        </div>

        {/* Character */}
        <div style={{ marginBottom: 20 }}>
          <label style={sectionLabel}>Character</label>
          <div style={{
            background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)',
            borderRadius: 12, padding: '14px 16px',
          }}>
            <div style={{ display: 'flex', gap: 10, marginBottom: 12 }}>
              {[['male', 'Guy'], ['female', 'Girl']].map(([g, label]) => (
                <button key={g} onClick={() => setGender(g)} style={{
                  flex: 1, background: gender === g ? 'rgba(124,58,237,0.3)' : 'rgba(255,255,255,0.06)',
                  border: `2px solid ${gender === g ? '#7c3aed' : 'rgba(255,255,255,0.1)'}`,
                  borderRadius: 10, padding: '8px 0', color: gender === g ? '#e8e8f0' : '#9ca3af',
                  fontWeight: 600, fontSize: 13, cursor: 'pointer', transition: 'all 0.2s',
                }}>{label}</button>
              ))}
            </div>
            <button onClick={handleSave} style={{
              width: '100%', background: saved ? '#22c55e' : '#7c3aed',
              border: 'none', borderRadius: 10, padding: '10px 0', color: '#fff',
              fontWeight: 600, fontSize: 13, cursor: 'pointer', transition: 'all 0.2s',
            }}>
              {saved ? 'Saved! Reload to apply' : 'Save Character'}
            </button>
          </div>
        </div>

        {/* How to Use */}
        <div style={{ marginBottom: 20 }}>
          <label style={sectionLabel}>How to Use</label>
          <div style={{
            background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)',
            borderRadius: 12, padding: '14px 16px',
          }}>
            {[
              ['Movie Zone', 'Walk to the sofa area to watch NetMirror / JioHotstar / YouTube together.'],
              ['Music Zone', 'Step into the music corner to play and sync songs with your partner.'],
              ['Study Zone', 'Enter the study desk for Pomodoro timer, whiteboard, or PDF viewer.'],
              ['Game Zone', 'Head to the arcade area to play mini-games together.'],
              ['Video Call', 'Use the bottom video button or sit in the garden for a face-to-face call.'],
            ].map(([title, desc]) => (
              <div key={title} style={{ marginBottom: 10 }}>
                <div style={{ color: '#a78bfa', fontSize: 12, fontWeight: 600, marginBottom: 2 }}>{title}</div>
                <div style={{ color: '#9ca3af', fontSize: 12, lineHeight: 1.4 }}>{desc}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Keyboard Shortcuts */}
        <div style={{ marginBottom: 20 }}>
          <label style={sectionLabel}>Shortcuts</label>
          <div style={{
            background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)',
            borderRadius: 12, padding: '12px 16px',
          }}>
            {[
              ['Move', 'Arrow keys / WASD'],
              ['Chat', 'Enter'],
              ['Fullscreen', 'F11'],
            ].map(([action, key], i, arr) => (
              <div key={action} style={{ ...infoRow, borderBottom: i === arr.length - 1 ? 'none' : infoRow.borderBottom }}>
                <span style={infoLabel}>{action}</span>
                <span style={{
                  background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.12)',
                  borderRadius: 6, padding: '2px 8px', color: '#c4c4d4', fontSize: 11, fontWeight: 500,
                  fontFamily: 'monospace',
                }}>{key}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Troubleshooting */}
        <div style={{ marginBottom: 20 }}>
          <label style={sectionLabel}>Troubleshooting</label>
          <div style={{
            background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)',
            borderRadius: 12, padding: '14px 16px',
          }}>
            {[
              ['Screen share not working?', 'Allow pop-ups and screen capture permissions in your browser.'],
              ['Partner can\'t see your stream?', 'Stop sharing and re-share. Make sure both users are in the same room.'],
              ['Audio or video issues?', 'Check browser permissions for mic and camera access.'],
              ['Any visual glitches?', 'Refresh the page (F5) to reset the app state.'],
            ].map(([q, a]) => (
              <div key={q} style={{ marginBottom: 10 }}>
                <div style={{ color: '#f59e0b', fontSize: 12, fontWeight: 600, marginBottom: 2 }}>{q}</div>
                <div style={{ color: '#9ca3af', fontSize: 12, lineHeight: 1.4 }}>{a}</div>
              </div>
            ))}
          </div>
        </div>

        {/* About */}
        <div>
          <label style={sectionLabel}>About</label>
          <div style={{
            background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)',
            borderRadius: 12, padding: '12px 16px',
          }}>
            <div style={infoRow}>
              <span style={infoLabel}>App</span>
              <span style={infoValue}>TogetherUs</span>
            </div>
            <div style={infoRow}>
              <span style={infoLabel}>Version</span>
              <span style={infoValue}>1.0.0</span>
            </div>
            <div style={{ ...infoRow, borderBottom: 'none' }}>
              <span style={infoLabel}>Features</span>
              <span style={{ color: '#a78bfa', fontSize: 12, fontWeight: 500 }}>Video, Music, Study, Games</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

