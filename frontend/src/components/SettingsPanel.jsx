import { useState } from 'react';
import { useAuthStore } from '../store/authStore';
import { PixelButton, PixelPanel } from './PixelUIComponents';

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

  return (
    <div className="fixed top-12 left-0 right-0 bottom-0 z-[1050] bg-ink/60 flex items-center justify-center">
      <PixelPanel className="w-[420px] max-h-[calc(100vh-48px-40px)] p-7 overflow-y-auto">
        {/* Header */}
        <div className="flex justify-between items-center mb-6">
          <span className="font-pixel text-sm text-ink">Settings</span>
          <button
            onClick={onClose}
            className="bg-cloud border-2 border-ink text-ink cursor-pointer text-sm w-8 h-8 flex items-center justify-center hover:bg-alert hover:text-cloud transition-none shadow-neo-sm active:shadow-none active:translate-y-0.5"
          >
            ✕
          </button>
        </div>

        {/* Account */}
        <div className="mb-5">
          <label className="font-pixel text-[8px] text-ink/60 uppercase tracking-widest block mb-2">Account</label>
          <div className="bg-sky/10 border-4 border-ink p-4">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 bg-action border-2 border-ink flex items-center justify-center text-base font-bold text-cloud flex-shrink-0 font-pixel">
                {(user?.name || user?.email || 'U')[0].toUpperCase()}
              </div>
              <div>
                <div className="text-ink text-sm font-bold font-sans">{user?.name || user?.email?.split('@')[0]}</div>
                <div className="text-ink/50 text-xs font-sans">{user?.email}</div>
              </div>
            </div>
            <PixelButton
              onClick={handleLogout}
              variant="danger"
              className="w-full text-[10px]"
            >
              Sign Out
            </PixelButton>
          </div>
        </div>

        {/* Character */}
        <div className="mb-5">
          <label className="font-pixel text-[8px] text-ink/60 uppercase tracking-widest block mb-2">Character</label>
          <div className="bg-sky/10 border-4 border-ink p-4">
            <div className="flex gap-3 mb-3">
              {[['male', 'Guy'], ['female', 'Girl']].map(([g, label]) => (
                <button
                  key={g}
                  onClick={() => setGender(g)}
                  className={`flex-1 border-4 py-2 font-pixel text-[10px] uppercase cursor-pointer transition-none ${
                    gender === g
                      ? 'bg-sunny border-ink text-ink shadow-neo-sm'
                      : 'bg-cloud border-ink/30 text-ink/50 hover:bg-sky/20'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <PixelButton
              onClick={handleSave}
              variant={saved ? 'action' : 'primary'}
              className="w-full text-[10px]"
            >
              {saved ? 'Saved! Reload to apply' : 'Save Character'}
            </PixelButton>
          </div>
        </div>

        {/* How to Use */}
        <div className="mb-5">
          <label className="font-pixel text-[8px] text-ink/60 uppercase tracking-widest block mb-2">How to Use</label>
          <div className="bg-sky/10 border-4 border-ink p-4">
            {[
              ['Movie Zone', 'Walk to the sofa area to watch NetMirror / JioHotstar / YouTube together.'],
              ['Music Zone', 'Step into the music corner to play and sync songs with your partner.'],
              ['Study Zone', 'Enter the study desk for Pomodoro timer, whiteboard, or PDF viewer.'],
              ['Game Zone', 'Head to the arcade area to play mini-games together.'],
              ['Video Call', 'Use the bottom video button or sit in the garden for a face-to-face call.'],
            ].map(([title, desc]) => (
              <div key={title} className="mb-3">
                <div className="font-pixel text-[8px] text-action mb-1">{title}</div>
                <div className="font-sans text-ink/60 text-xs leading-relaxed">{desc}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Keyboard Shortcuts */}
        <div className="mb-5">
          <label className="font-pixel text-[8px] text-ink/60 uppercase tracking-widest block mb-2">Shortcuts</label>
          <div className="bg-sky/10 border-4 border-ink p-4">
            {[
              ['Move', 'Arrow keys / WASD'],
              ['Chat', 'Enter'],
              ['Fullscreen', 'F11'],
            ].map(([action, key], i, arr) => (
              <div
                key={action}
                className={`flex justify-between items-center py-2 ${
                  i !== arr.length - 1 ? 'border-b-2 border-ink/10' : ''
                }`}
              >
                <span className="font-sans text-ink/60 text-sm">{action}</span>
                <span className="bg-ink text-cloud font-pixel text-[8px] px-2 py-1">
                  {key}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Troubleshooting */}
        <div className="mb-5">
          <label className="font-pixel text-[8px] text-ink/60 uppercase tracking-widest block mb-2">Troubleshooting</label>
          <div className="bg-sunny/20 border-4 border-ink p-4">
            {[
              ['Screen share not working?', 'Allow pop-ups and screen capture permissions in your browser.'],
              ['Partner can\'t see your stream?', 'Stop sharing and re-share. Make sure both users are in the same room.'],
              ['Audio or video issues?', 'Check browser permissions for mic and camera access.'],
              ['Any visual glitches?', 'Refresh the page (F5) to reset the app state.'],
            ].map(([q, a]) => (
              <div key={q} className="mb-3">
                <div className="font-pixel text-[8px] text-sunny mb-1" style={{ color: '#B45309' }}>{q}</div>
                <div className="font-sans text-ink/60 text-xs leading-relaxed">{a}</div>
              </div>
            ))}
          </div>
        </div>

        {/* About */}
        <div>
          <label className="font-pixel text-[8px] text-ink/60 uppercase tracking-widest block mb-2">About</label>
          <div className="bg-sky/10 border-4 border-ink p-4">
            {[
              ['App', 'TogetherUs'],
              ['Version', '1.0.0'],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between items-center py-2 border-b-2 border-ink/10">
                <span className="font-sans text-ink/60 text-sm">{label}</span>
                <span className="font-sans text-ink text-sm font-bold">{value}</span>
              </div>
            ))}
            <div className="flex justify-between items-center py-2">
              <span className="font-sans text-ink/60 text-sm">Features</span>
              <span className="font-pixel text-[8px] text-action">Video, Music, Study, Games</span>
            </div>
          </div>
        </div>
      </PixelPanel>
    </div>
  );
}
