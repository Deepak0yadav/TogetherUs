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
import { CHARACTERS, getCharactersByGender, getDistinctGenders } from "../game/characters.config";
import boySpriteSheet from "../../assets/characters/character_boy.png";
import boy2SpriteSheet from "../../assets/characters/character_boy2.png";
import girlSpriteSheet from "../../assets/characters/character_girl.png";
import girl2SpriteSheet from "../../assets/characters/character_girl2.png";
import boy3SpriteSheet from "../../assets/characters/character_boy3.png";
import boy4SpriteSheet from "../../assets/characters/character_boy4.png";
import girl3SpriteSheet from "../../assets/characters/character_girl3.png";
import girl4SpriteSheet from "../../assets/characters/character_girl4.png";

const SPRITE_SRCS_SETTINGS = {
  "character-sheet-boy":   boySpriteSheet,
  "character-sheet-boy2":  boy2SpriteSheet,
  "character-sheet-boy3":  boy3SpriteSheet,
  "character-sheet-boy4":  boy4SpriteSheet,
  "character-sheet-girl":  girlSpriteSheet,
  "character-sheet-girl2": girl2SpriteSheet,
  "character-sheet-girl3": girl3SpriteSheet,
  "character-sheet-girl4": girl4SpriteSheet,
};
const FRAME_SIZE_S = 64;
const STANDING_ROW_S = 2;
const SHEET_COLS_S = 13;
const SETTINGS_SCALE = 1.5;

function MiniCharPreview({ sheetKey }) {
  const src = SPRITE_SRCS_SETTINGS[sheetKey];
  const w = FRAME_SIZE_S * SETTINGS_SCALE;
  const h = FRAME_SIZE_S * SETTINGS_SCALE;
  const totalW = SHEET_COLS_S * FRAME_SIZE_S * SETTINGS_SCALE;
  const offsetY = -(STANDING_ROW_S * FRAME_SIZE_S * SETTINGS_SCALE);
  return (
    <div
      style={{
        width: w,
        height: h,
        backgroundImage: `url(${src})`,
        backgroundSize: `${totalW}px auto`,
        backgroundPosition: `0px ${offsetY}px`,
        backgroundRepeat: "no-repeat",
        imageRendering: "pixelated",
        flexShrink: 0,
      }}
    />
  );
}

const GENDER_SECTION_LABELS = { male: "Boys", female: "Girls" };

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
  const [selectedCharId, setSelectedCharId] = useState(
    character?.selectedCharacterId || user?.selectedCharacterId || null,
  );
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
    setSelectedCharId(
      character?.selectedCharacterId || user?.selectedCharacterId || null,
    );
  }, [character?.selectedCharacterId, user?.selectedCharacterId]);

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

    // Derive gender from the selected character so the two stay in sync
    const resolvedGender =
      (selectedCharId
        ? CHARACTERS.find((ch) => ch.id === selectedCharId)?.gender
        : null) ||
      gender;

    const c = {
      gender: resolvedGender,
      palette: character?.palette || "amber",
      name: trimmedName,
      selectedCharacterId: selectedCharId || null,
    };

    setProfileError("");

    try {
      const profile = await updateProfile({
        name: trimmedName,
        gender: resolvedGender,
        selectedCharacterId: selectedCharId || null,
      });
      const { token: nextToken, ...nextUser } = profile || {};
      if (nextUser?.id) {
        setAuth(nextUser, nextToken || token);
      } else {
        updateUser({ name: trimmedName, gender: resolvedGender, selectedCharacterId: selectedCharId || null });
      }
      // Tell the backend to refresh socket.user and re-broadcast room:presence
      // so other users in the room see the new display name/character immediately.
      socket?.emit("profile:sync");
    } catch (error) {
      setProfileError(error?.message || "Failed to update profile.");
      return;
    }

    localStorage.setItem("togetheros-character", JSON.stringify({ ...c, userId: user.id }));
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
    <div className="room-settings fixed top-12 left-0 right-0 bottom-0 z-[1050] bg-ink/60 flex items-center justify-center">
      <PixelPanel className="mobile-modal-panel md:w-[420px] md:max-h-[calc(100vh-48px-40px)] p-7 md:overflow-y-auto">
        {/* Header */}
        <div className="flex justify-between items-center mb-6">
          <span className="font-pixel text-sm text-ink">Settings</span>
          <button
            aria-label="Close settings" onClick={onClose}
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

            {/* Character selection grid */}
            <div className="mb-4">
              <div className="font-pixel text-[8px] text-ink/60 uppercase tracking-widest mb-2">
                Character
              </div>
              {getDistinctGenders().map((g) => (
                <div key={g} className="mb-3">
                  <div className="font-pixel text-[7px] text-ink/40 uppercase tracking-widest mb-2">
                    {GENDER_SECTION_LABELS[g] || g}
                  </div>
                  <div className="flex gap-2 flex-wrap">
                    {getCharactersByGender(g).map((char) => {
                      const isChosen = selectedCharId === char.id;
                      return (
                        <button
                          key={char.id}
                          onClick={() => setSelectedCharId(char.id)}
                          className={`relative flex flex-col items-center p-2 border-4 cursor-pointer transition-none
                            ${isChosen
                              ? "border-sunny bg-sunny/20 shadow-neo-sm"
                              : "border-ink/20 bg-cloud hover:border-ink/60"
                            }`}
                        >
                          {isChosen && (
                            <span className="absolute top-0.5 right-0.5 font-pixel text-[7px] text-sunny">
                              ✓
                            </span>
                          )}
                          <MiniCharPreview sheetKey={char.sheetKey} />
                          <span className="mt-1 font-pixel text-[7px] uppercase text-ink/60">
                            {char.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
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
              ["Version", "2.0.0"],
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
