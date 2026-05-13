import { useEffect, useState } from "react";
import ExitFeedbackModal from "./ExitFeedbackModal";
import {
  changePassword,
  leaveCouple,
  logoutAllDevices,
  updateProfile,
} from "../api/client";
import { useAuthStore } from "../store/authStore";
import { PixelButton, PixelPanel } from "./PixelUIComponents";

export default function SettingsPanel({
  open,
  onClose,
  character,
  onCharacterChange,
  socket,
}) {
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const setAuth = useAuthStore((s) => s.setAuth);
  const updateUser = useAuthStore((s) => s.updateUser);
  const logout = useAuthStore((s) => s.logout);
  const [username, setUsername] = useState(
    character?.name || user?.name || user?.email?.split("@")[0] || "",
  );
  const [gender, setGender] = useState(character?.gender || "male");
  const [saved, setSaved] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [securityMessage, setSecurityMessage] = useState("");
  const [securityError, setSecurityError] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);
  const [loggingOutAll, setLoggingOutAll] = useState(false);
  const [exitModalOpen, setExitModalOpen] = useState(false);
  const canChangePassword = user?.hasPassword !== false;

  const accountDisplayName = (
    character?.name ||
    user?.name ||
    user?.email?.split("@")[0] ||
    "Adventurer"
  ).trim().split(" ")[0];

  useEffect(() => {
    setUsername(
      character?.name || user?.name || user?.email?.split("@")[0] || "",
    );
  }, [character?.name, user?.name, user?.email]);

  useEffect(() => {
    setGender(character?.gender || "male");
  }, [character?.gender]);

  useEffect(() => {
    if (!open) {
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setSecurityMessage("");
      setSecurityError("");
      setProfileError("");
      setChangingPassword(false);
      setLoggingOutAll(false);
    }
  }, [open]);

  async function handleSave() {
    const trimmedName =
      username.trim() ||
      character?.name ||
      user?.name ||
      user?.email?.split("@")[0] ||
      "Adventurer";
    const c = {
      gender,
      palette: character?.palette || "amber",
      name: trimmedName,
    };

    setProfileError("");

    try {
      const profile = await updateProfile({ name: trimmedName, gender });
      const { token: nextToken, ...nextUser } = profile || {};
      if (nextUser?.id) {
        setAuth(nextUser, nextToken || token);
      } else {
        updateUser({ name: trimmedName, gender });
      }
      // Tell the backend to refresh socket.user and re-broadcast room:presence
      // so other users in the room see the new display name immediately.
      socket?.emit("profile:sync");
    } catch (error) {
      setProfileError(error?.message || "Failed to update profile.");
      return;
    }

    localStorage.setItem("togetheros-character", JSON.stringify(c));
    onCharacterChange?.(c);
    setUsername(trimmedName);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  async function handleLogout() {
    onClose?.();
    try {
      await leaveCouple();
    } catch (error) {} finally {
      logout();
    }
  }

  async function handleChangePassword() {
    setSecurityError("");
    setSecurityMessage("");

    if (!currentPassword || !newPassword || !confirmPassword) {
      setSecurityError("Fill in all password fields.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setSecurityError("New passwords do not match.");
      return;
    }

    setChangingPassword(true);
    try {
      const data = await changePassword(currentPassword, newPassword);
      setAuth(data.user, data.token || token);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setSecurityMessage("Password updated.");
    } catch (error) {
      setSecurityError(error?.message || "Failed to change password.");
    } finally {
      setChangingPassword(false);
    }
  }

  async function handleLogoutAllDevices() {
    setSecurityError("");
    setSecurityMessage("");
    setLoggingOutAll(true);
    try {
      await logoutAllDevices();
      onClose?.();
      logout();
    } catch (error) {
      setSecurityError(error?.message || "Failed to log out all devices.");
      setLoggingOutAll(false);
    }
  }

  if (!open) return null;

  return (
    <div className="fixed top-12 left-0 right-0 bottom-0 z-[1050] bg-ink/60 flex items-center justify-center">
      <PixelPanel className="mobile-modal-panel md:w-[420px] md:max-h-[calc(100vh-48px-40px)] p-7 md:overflow-y-auto">
        {/* Header */}
        <div className="flex justify-between items-center mb-6">
          <span className="font-pixel text-sm text-ink">Settings</span>
          <button
            onClick={onClose}
            className="bg-cloud border-2 border-ink text-ink cursor-pointer text-sm w-8 h-8 flex items-center justify-center hover:bg-alert hover:text-cloud transition-none shadow-neo-sm active:shadow-none active:translate-y-0.5">
            ✕
          </button>
        </div>

        {/* Account */}
        <div className="mb-5">
          <label className="font-pixel text-[8px] text-ink/60 uppercase tracking-widest block mb-2">
            Account
          </label>
          <div className="bg-sky/10 border-4 border-ink p-4">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 bg-action border-2 border-ink flex items-center justify-center text-base font-bold text-cloud flex-shrink-0 font-pixel">
                {(accountDisplayName || "U")[0].toUpperCase()}
              </div>
              <div>
                <div className="text-ink text-sm font-bold font-sans">
                  {accountDisplayName}
                </div>
                <div className="text-ink/50 text-xs font-sans">
                  {user?.email}
                </div>
              </div>
            </div>
            <PixelButton
              onClick={() => setExitModalOpen(true)}
              variant="danger"
              className="w-full text-[10px]">
              Sign Out
            </PixelButton>
          </div>
        </div>

        {/* Profile Settings */}
        <div className="mb-5">
          <label className="font-pixel text-[8px] text-ink/60 uppercase tracking-widest block mb-2">
            Profile Settings
          </label>
          <div className="bg-sky/10 border-4 border-ink p-4">
            <div className="mb-4">
              <label className="font-pixel text-[8px] text-action block mb-2">
                Username
              </label>
              <input
                type="text"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                placeholder="Adventurer"
                maxLength={24}
                className="w-full border-4 border-ink bg-cloud px-3 py-3 text-sm font-sans text-ink focus:outline-none"
              />
            </div>

            <div className="mb-4 border-4 border-ink bg-cloud p-4">
              <div className="font-pixel text-[8px] text-ink/60 uppercase tracking-widest mb-3">
                Avatar Preview
              </div>
              <div className="flex items-center gap-4">
                <div className="w-20 h-20 border-4 border-ink bg-cloud flex items-center justify-center shrink-0">
                  <img
                    src={
                      gender === "male"
                        ? "/boy_character.png"
                        : "/girl_character.png"
                    }
                    alt="Avatar preview"
                    className="max-w-[56px] max-h-[56px] object-contain pixelated"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-pixel text-[10px] text-ink uppercase mb-2 truncate">
                    {username.trim().split(" ")[0] || "ADVENTURER"}
                  </div>
                  <div className="font-sans text-xs text-ink/60 mb-2">
                    {gender === "male" ? "Guy avatar" : "Girl avatar"} synced
                    with your room character
                  </div>
                </div>
              </div>
            </div>

            <div className="flex gap-3 mb-4">
              {[
                ["male", "Guy"],
                ["female", "Girl"],
              ].map(([g, label]) => (
                <button
                  key={g}
                  onClick={() => setGender(g)}
                  className={`flex-1 border-4 py-2 font-pixel text-[10px] uppercase cursor-pointer transition-none ${
                    gender === g
                      ? "bg-sunny border-ink text-ink shadow-neo-sm"
                      : "bg-cloud border-ink/30 text-ink/50 hover:bg-sky/20"
                  }`}>
                  {label}
                </button>
              ))}
            </div>

            <PixelButton
              onClick={handleSave}
              variant={saved ? "action" : "primary"}
              className="w-full text-[10px]">
              {saved ? "Profile Updated!" : "Update Profile"}
            </PixelButton>
            {profileError ? (
              <div className="mt-3 border-2 border-alert bg-alert/10 px-3 py-2 font-sans text-xs text-alert">
                {profileError}
              </div>
            ) : null}
          </div>
        </div>

        {/* Security */}
        <div className="mb-5">
          <label className="font-pixel text-[8px] text-ink/60 uppercase tracking-widest block mb-2">
            Security
          </label>
          <div className="bg-sky/10 border-4 border-ink p-4">
            {canChangePassword && (
              <>
                <div className="font-pixel text-[8px] text-action block mb-2">
                  Change Password
                </div>
                <div className="grid gap-3 mb-4">
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(event) => setCurrentPassword(event.target.value)}
                    placeholder="Current password"
                    autoComplete="current-password"
                    className="w-full border-4 border-ink bg-cloud px-3 py-3 text-sm font-sans text-ink focus:outline-none"
                  />
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    placeholder="New password"
                    autoComplete="new-password"
                    className="w-full border-4 border-ink bg-cloud px-3 py-3 text-sm font-sans text-ink focus:outline-none"
                  />
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    placeholder="Confirm new password"
                    autoComplete="new-password"
                    className="w-full border-4 border-ink bg-cloud px-3 py-3 text-sm font-sans text-ink focus:outline-none"
                  />
                </div>
              </>
            )}

            {(securityMessage || securityError) && (
              <div
                className={`mb-4 border-4 border-ink px-3 py-3 font-pixel text-[8px] uppercase ${
                  securityError
                    ? "bg-alert/15 text-alert"
                    : "bg-grass/20 text-ink"
                }`}>
                {securityError || securityMessage}
              </div>
            )}

            <div className="grid gap-3">
              {canChangePassword && (
                <PixelButton
                  onClick={handleChangePassword}
                  variant="primary"
                  className="w-full text-[10px]"
                  disabled={changingPassword}>
                  {changingPassword ? "Updating..." : "Change Password"}
                </PixelButton>
              )}
              <PixelButton
                onClick={handleLogoutAllDevices}
                variant="danger"
                className="w-full text-[10px]"
                disabled={loggingOutAll}>
                {loggingOutAll ? "Logging Out..." : "Log Out All Devices"}
              </PixelButton>
            </div>
          </div>
        </div>

        {/* Keyboard Shortcuts */}
        <div className="mb-5">
          <label className="font-pixel text-[8px] text-ink/60 uppercase tracking-widest block mb-2">
            Shortcuts
          </label>
          <div className="bg-sky/10 border-4 border-ink p-4">
            {[
              ["Move", "Arrow keys"],
              ["Chat", "Enter"],
              ["Fullscreen", "F11"],
            ].map(([action, key], i, arr) => (
              <div
                key={action}
                className={`flex justify-between items-center py-2 ${
                  i !== arr.length - 1 ? "border-b-2 border-ink/10" : ""
                }`}>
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
          <label className="font-pixel text-[8px] text-ink/60 uppercase tracking-widest block mb-2">
            Troubleshooting
          </label>
          <div className="bg-sunny/20 border-4 border-ink p-4">
            {[
              [
                "Screen share not working?",
                "Allow pop-ups and screen capture permissions in your browser.",
              ],
              [
                "Partner can't see your stream?",
                "Stop sharing and re-share. Make sure both users are in the same room.",
              ],
              [
                "Audio or video issues?",
                "Check browser permissions for mic and camera access.",
              ],
              [
                "Any visual glitches?",
                "Refresh the page (F5) to reset the app state.",
              ],
            ].map(([q, a]) => (
              <div
                key={q}
                className="mb-3">
                <div
                  className="font-pixel text-[8px] text-sunny mb-1"
                  style={{ color: "#B45309" }}>
                  {q}
                </div>
                <div className="font-sans text-ink/60 text-xs leading-relaxed">
                  {a}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* About */}
        <div>
          <label className="font-pixel text-[8px] text-ink/60 uppercase tracking-widest block mb-2">
            About
          </label>
          <div className="bg-sky/10 border-4 border-ink p-4">
            {[
              ["App", "TogetherUs"],
              ["Version", "1.0.2"],
            ].map(([label, value]) => (
              <div
                key={label}
                className="flex justify-between items-center py-2 border-b-2 border-ink/10">
                <span className="font-sans text-ink/60 text-sm">{label}</span>
                <span className="font-sans text-ink text-sm font-bold">
                  {value}
                </span>
              </div>
            ))}
            <div className="flex justify-between items-center py-2">
              <span className="font-sans text-ink/60 text-sm">Features</span>
              <span className="font-pixel text-[8px] text-action">
                Video, Music, Study, Games
              </span>
            </div>
          </div>
        </div>
      </PixelPanel>

      {/* Exit-intent feedback interceptor */}
      <ExitFeedbackModal
        isOpen={exitModalOpen}
        onConfirmExit={() => {
          setExitModalOpen(false);
          handleLogout();
        }}
        onClose={() => setExitModalOpen(false)}
      />
    </div>
  );
}
