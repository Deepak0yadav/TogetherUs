import React, {
  useEffect,
  useState,
  useRef,
  useCallback,
  lazy,
  Suspense,
} from "react";
import {
  getMyCouple,
  getMyRoom,
  createCouple,
  joinCouple,
} from "../api/client";
import { useAuthStore } from "../store/authStore";
import { io } from "socket.io-client";
import Game from "../game/Game";
import GameHUD from "../components/GameHUD";
import CharacterSelect from "../components/CharacterSelect";
import ChatPanel from "../components/ChatPanel";
import AIChatPanel from "../components/AIChatPanel";
import EmojiReactions from "../components/EmojiReactions";
import ScreenShare from "../components/ScreenShare";
import SettingsPanel from "../components/SettingsPanel";

const WatchMode = lazy(() => import("../components/WatchMode"));
const FocusMode = lazy(() => import("../components/FocusMode"));
const ProximityVideo = lazy(() => import("../components/ProximityVideo"));
const Whiteboard = lazy(() => import("../components/Whiteboard"));

const SOCKET_URL = import.meta.env.VITE_API_URL || "http://localhost:4001";
const AUTO_ZONE_FEATURES = {
  lounge: {
    id: "watch-movie",
    feature: "watch",
    name: "Watch Movie",
    source: "zone",
    zone: "lounge",
  },
  office: {
    id: "study",
    feature: "study",
    name: "Study",
    source: "zone",
    zone: "office",
  },
  garden: {
    id: "sitting-area",
    feature: "video",
    name: "Sitting Area",
    source: "zone",
    zone: "garden",
  },
};

class OverlayErrorBoundary extends React.Component {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(err) {
    console.error("[overlay crash]", err);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            position: "fixed",
            bottom: 100,
            right: 20,
            zIndex: 500,
            background: "#16162a",
            borderRadius: 16,
            padding: 20,
            border: "1px solid rgba(239,68,68,0.3)",
            color: "#f87171",
            fontSize: 13,
          }}>
          Overlay crashed.{" "}
          <button
            onClick={() => {
              this.setState({ hasError: false });
              this.props.onClose?.();
            }}
            style={{
              background: "none",
              border: "none",
              color: "#a78bfa",
              cursor: "pointer",
              textDecoration: "underline",
            }}>
            Close
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function Apartment() {
  const [couple, setCouple] = useState(null);
  const [room, setRoom] = useState(null);
  const [spaceCode, setSpaceCode] = useState("");
  const [joinCodeInput, setJoinCodeInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);
  const [character, setCharacter] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("togetheros-character"));
    } catch {
      return null;
    }
  });
  const [socket, setSocket] = useState(null);
  const [activeFeature, setActiveFeature] = useState(null);
  const [localZone, setLocalZone] = useState(null); // zone the local user is confirmed inside
  const mediaStreamRef = useRef(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [screenShareOpen, setScreenShareOpen] = useState(false);
  const [whiteboardOpen, setWhiteboardOpen] = useState(false);
  const [musicOpen, setMusicOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [studyTool, setStudyTool] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const token = useAuthStore((s) => s.token);
  const user = useAuthStore((s) => s.user);

  const focusGameCanvas = useCallback(() => {
    // Keep keyboard controls responsive after closing overlays.
    const canvas = document.querySelector("#phaser-container canvas");
    if (!canvas) return;
    if (!canvas.hasAttribute("tabindex")) canvas.setAttribute("tabindex", "-1");
    canvas.focus();
  }, []);

  const handleFeatureZoneChange = useCallback((featureZone) => {
    setActiveFeature(featureZone || null);
  }, []);

  useEffect(() => {
    if (!room?.id || !token) return;
    const sock = io(SOCKET_URL, {
      path: "/socket.io",
      auth: { token },
      transports: ["websocket", "polling"],
    });

    sock.on("zone:state", (data) => {
      const feature = AUTO_ZONE_FEATURES[data.zone];
      if (!feature) return;
      const myZone = user?.id ? data.membersInZone?.[user.id] : null;
      const localUserIsInZone = myZone === data.zone;

      // Always track whether the local user is confirmed inside this zone
      if (localUserIsInZone) setLocalZone(data.zone);

      if (data.active) {
        if (localUserIsInZone) {
          setActiveFeature((current) => {
            if (
              current?.feature === feature.feature &&
              current?.source === "zone"
            ) {
              return current;
            }
            return feature;
          });
        }
        return;
      }
      if (!localUserIsInZone) return;
      setActiveFeature((current) => {
        if (current?.source !== "zone" || current?.zone !== data.zone) {
          return current;
        }
        if (current.feature === "watch" || current.feature === "games") {
          return current;
        }
        return null;
      });
    });
    sock.on("zone:left", (data) => {
      if (!user?.id || data?.userId !== user.id) return;
      setLocalZone(null);
      setActiveFeature((current) => {
        if (current?.source !== "zone") return current;
        if (current.feature === "watch" || current.feature === "games")
          return current;
        return null;
      });
    });
    sock._zoneCallback = (zone) => {
      if (zone && ZONE_MODE_MAP[zone]) setActiveZone(zone);
      else setActiveZone(null);
    };

    sock.on("music:open", () => setMusicOpen(true));

    // ── Feature open/close sync ──────────────────────────────────────────────
    sock.on(
      "feature:open",
      ({ feature, studyTool: tool, zone: featureZone } = {}) => {
        // HUD features: always open on partner
        if (feature === "music") {
          setMusicOpen(true);
          return;
        }
        if (feature === "whiteboard") {
          setWhiteboardOpen(true);
          return;
        }
        if (feature === "ai") {
          setAiOpen(true);
          return;
        }

        // Zone features: only open/sync if the local user is confirmed inside the same zone
        // This prevents the wall-approach false trigger from spreading to the partner
        if (feature === "study" && tool) {
          setActiveFeature((current) => {
            if (current?.feature !== "study") return current;
            setStudyTool(tool);
            return current;
          });
          return;
        }
        if (featureZone) {
          // Open zone overlay only if local user is already in that zone
          setLocalZone((lz) => {
            if (lz !== featureZone) return lz; // not in zone — ignore
            const feat = AUTO_ZONE_FEATURES[featureZone];
            if (feat) {
              setActiveFeature((current) => {
                if (
                  current?.feature === feat.feature &&
                  current?.source === "zone"
                )
                  return current;
                return { ...feat, source: "remote" };
              });
            }
            return lz;
          });
        }
      },
    );

    sock.on("feature:close", ({ scope } = {}) => {
      if (scope === "hud") {
        // Only close HUD features — zone overlays are controlled by zone events
        setMusicOpen(false);
        setWhiteboardOpen(false);
        setAiOpen(false);
      } else {
        // Full close (e.g. partner intentionally closed a zone overlay)
        setActiveFeature(null);
        setStudyTool(null);
        setScreenShareOpen(false);
        setMusicOpen(false);
        setWhiteboardOpen(false);
        setAiOpen(false);
      }
    });

    setSocket(sock);

    return () => {
      sock.emit("room:leave");
      sock.off("music:open");
      sock.off("feature:open");
      sock.off("feature:close");
      sock.off("zone:state");
      sock.off("zone:left");
      sock.disconnect();
      setSocket(null);
      setActiveFeature(null);
    };
  }, [room?.id, token, user?.id]);

  const closeOverlay = useCallback(() => {
    setActiveFeature(null);
    setStudyTool(null);
    setScreenShareOpen(false);
    socket?.emit("feature:close", {}); // full close — partner should also close zone overlay
    requestAnimationFrame(focusGameCanvas);
  }, [focusGameCanvas, socket]);

  useEffect(() => {
    if (activeFeature?.feature !== "study") {
      setStudyTool(null);
    }
  }, [activeFeature?.feature]);

  // When this user's zone feature changes, tell partner so they can mirror it
  // (only emits if local user is confirmed inside a zone; partner checks their own localZone before opening)
  useEffect(() => {
    if (!socket || !activeFeature || activeFeature.source === "remote") return;
    if (activeFeature.feature === "music") {
      socket.emit("music:open"); // legacy
      // music zone doesn't have a zone id — handled via music:open only
      return;
    }
    const zone = activeFeature.zone || localZone;
    if (zone && activeFeature.source === "zone") {
      socket.emit("feature:open", {
        feature: activeFeature.feature,
        zone,
        studyTool: studyTool || null,
      });
    }
  }, [activeFeature, studyTool, localZone, socket]);

  const setMediaStream = useCallback((stream) => {
    mediaStreamRef.current = stream;
  }, []);

  const toggleMic = useCallback(async () => {
    if (mediaStreamRef.current) {
      const track = mediaStreamRef.current.getAudioTracks()[0];
      if (track) {
        track.enabled = !track.enabled;
        setMicOn(track.enabled);
        return;
      }
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      setMicOn(true);
    } catch {
      setMicOn((v) => !v);
    }
  }, []);

  const toggleCam = useCallback(async () => {
    if (mediaStreamRef.current) {
      const track = mediaStreamRef.current.getVideoTracks()[0];
      if (track) {
        track.enabled = !track.enabled;
        setCamOn(track.enabled);
        return;
      }
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      if (mediaStreamRef.current) {
        stream.getTracks().forEach((t) => mediaStreamRef.current.addTrack(t));
      } else {
        mediaStreamRef.current = stream;
      }
      setCamOn(true);
    } catch {
      setCamOn((v) => !v);
    }
  }, []);

  async function loadSpaceData() {
    setLoading(true);
    try {
      const data = await getMyCouple();
      setCouple(data.couple);
      setRoom(data.room);
      if (data.couple?.invite_code) {
        setSpaceCode(data.couple.invite_code);
      }
    } catch {
      setCouple(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadSpaceData();
  }, []);

  async function handleCreateCouple() {
    setCreating(true);
    setError(null);
    try {
      const data = await createCouple();
      setSpaceCode(data.invite_code);
      setCouple({ id: data.couple_id, invite_code: data.invite_code });
      setRoom({
        id: data.room_id,
        layout_json: { furniture: [], theme: "night" },
      });
    } catch (e) {
      console.error(e);
      const msg = e?.message || "Create failed";
      setError(
        msg === "Not authenticated"
          ? "Please log out and log in again, then try creating."
          : msg,
      );
    } finally {
      setCreating(false);
    }
  }

  async function handleJoinSpace() {
    if (!joinCodeInput.trim()) return;
    setJoining(true);
    setError(null);
    try {
      await joinCouple(joinCodeInput.trim());
      await loadSpaceData();
    } catch (e) {
      setError(
        e?.message || "Failed to join space. Check the code and try again.",
      );
    } finally {
      setJoining(false);
    }
  }

  function copyInvite() {
    navigator.clipboard.writeText(spaceCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  // ── Loading screen ─────────────────────────────────────────
  if (loading) {
    return (
      <div
        style={{
          width: "100vw",
          height: "100vh",
          background: "#0f0f1a",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 20,
        }}>
        <div
          style={{
            width: 48,
            height: 48,
            border: "3px solid rgba(124,58,237,0.3)",
            borderTopColor: "#7c3aed",
            borderRadius: "50%",
            animation: "spin 0.9s linear infinite",
          }}
        />
        <span
          className="pixel-font"
          style={{ fontSize: 8, color: "#6b7280", letterSpacing: "2px" }}>
          Loading space…
        </span>
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  // ── No couple yet: onboarding screen ───────────────────────
  if (!room) {
    return (
      <div
        style={{
          width: "100vw",
          height: "100vh",
          background:
            "radial-gradient(ellipse at 50% 30%, #1a0b3b 0%, #0f0f1a 60%)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
        }}>
        {/* Grid overlay */}
        <div
          style={{
            position: "fixed",
            inset: 0,
            backgroundImage:
              "linear-gradient(rgba(124,58,237,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(124,58,237,0.04) 1px, transparent 1px)",
            backgroundSize: "32px 32px",
            pointerEvents: "none",
          }}
        />
        <div
          className="glass-card purple-glow"
          style={{
            maxWidth: 440,
            width: "100%",
            padding: "48px 40px",
            textAlign: "center",
            position: "relative",
            zIndex: 1,
          }}>
          <div style={{ fontSize: 56, marginBottom: 16 }}>🏠</div>
          <h2
            className="pixel-font"
            style={{
              fontSize: 11,
              background: "linear-gradient(135deg, #a78bfa, #14b8a6)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              marginBottom: 16,
              lineHeight: 2,
            }}>
            Join or Create a Space
          </h2>
          <p
            style={{
              color: "#9ca3af",
              fontSize: 14,
              lineHeight: 1.7,
              marginBottom: 32,
            }}>
            Create a new shared world, or enter your partner's Space Code to
            join theirs.
          </p>
          {error && (
            <div
              style={{
                background: "rgba(239,68,68,0.12)",
                border: "1px solid rgba(239,68,68,0.3)",
                color: "#f87171",
                borderRadius: 8,
                padding: "10px 14px",
                fontSize: 13,
                marginBottom: 16,
              }}>
              {error}
            </div>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
            <button
              onClick={handleCreateCouple}
              disabled={creating || joining}
              id="create-couple-btn"
              style={{
                background: creating
                  ? "rgba(124,58,237,0.4)"
                  : "linear-gradient(135deg, #7c3aed, #6d28d9)",
                color: "#fff",
                border: "none",
                borderRadius: 12,
                padding: "14px 32px",
                fontSize: 15,
                fontWeight: 700,
                cursor: creating || joining ? "not-allowed" : "pointer",
                boxShadow: "0 6px 24px rgba(124,58,237,0.4)",
                transition: "all 0.2s",
                width: "100%",
              }}>
              {creating ? "✨ Creating…" : "✨ Create new space"}
            </button>

            <div style={{ position: "relative", textAlign: "center" }}>
              <div
                style={{
                  height: 1,
                  background: "rgba(255,255,255,0.1)",
                  position: "absolute",
                  top: "50%",
                  left: 0,
                  right: 0,
                  zIndex: 0,
                }}
              />
              <span
                style={{
                  position: "relative",
                  zIndex: 1,
                  background: "var(--gather-surface)",
                  padding: "0 12px",
                  color: "#6b7280",
                  fontSize: 12,
                }}>
                OR
              </span>
            </div>

            <div style={{ display: "flex", gap: 10 }}>
              <input
                type="text"
                placeholder="Enter Space Code..."
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value)}
                style={{
                  flex: 1,
                  background: "rgba(255,255,255,0.06)",
                  border: "1px solid rgba(255,255,255,0.12)",
                  borderRadius: 12,
                  padding: "0 16px",
                  color: "#e8e8f0",
                  fontSize: 14,
                  outline: "none",
                  fontFamily: "Inter, monospace",
                }}
              />
              <button
                onClick={handleJoinSpace}
                disabled={joining || creating || !joinCodeInput.trim()}
                style={{
                  background: "rgba(255,255,255,0.1)",
                  color: "#fff",
                  border: "1px solid rgba(255,255,255,0.15)",
                  borderRadius: 12,
                  padding: "12px 24px",
                  fontSize: 14,
                  fontWeight: 600,
                  cursor:
                    joining || creating || !joinCodeInput.trim()
                      ? "not-allowed"
                      : "pointer",
                  transition: "all 0.2s",
                }}>
                {joining ? "Joining…" : "Join"}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  async function handleSwitchSpaceFromHUD(code) {
    if (!code) return;
    try {
      await joinCouple(code);
      await loadSpaceData();
    } catch (e) {
      alert(e?.message || "Failed to switch space.");
    }
  }

  // ── Character selection ────────────────────────────────────────
  if (!character) {
    return (
      <CharacterSelect
        onSelect={(c) => {
          localStorage.setItem("togetheros-character", JSON.stringify(c));
          setCharacter(c);
        }}
      />
    );
  }

  // ── Main game view ──────────────────────────────────────────
  return (
    <div
      style={{
        width: "100vw",
        height: "100vh",
        background: "#0a0a12",
        position: "relative",
        overflow: "hidden",
      }}>
      {/* Gather-style HUD (top bar + bottom toolbar) */}
      <GameHUD
        spaceCode={spaceCode}
        roomName="Your Space"
        onCopyInvite={copyInvite}
        onChangeSpace={handleSwitchSpaceFromHUD}
        micOn={micOn}
        camOn={camOn}
        onToggleMic={toggleMic}
        onToggleCam={toggleCam}
        chatOpen={chatOpen}
        onToggleChat={() => setChatOpen((v) => !v)}
        onToggleEmoji={() => setEmojiOpen((v) => !v)}
        onToggleScreenShare={() => setScreenShareOpen((v) => !v)}
        whiteboardOpen={whiteboardOpen}
        onToggleWhiteboard={() => {
          const next = !whiteboardOpen;
          setWhiteboardOpen(next);
          if (next) socket?.emit("feature:open", { feature: "whiteboard" });
          else socket?.emit("feature:close", { scope: "hud" });
        }}
        aiOpen={aiOpen}
        onToggleAi={() => {
          const next = !aiOpen;
          setAiOpen(next);
          if (next) socket?.emit("feature:open", { feature: "ai" });
          else socket?.emit("feature:close", { scope: "hud" });
        }}
        musicOpen={musicOpen}
        onToggleMusic={() => {
          const next = !musicOpen;
          setMusicOpen(next);
          if (next) {
            socket?.emit("music:open");
            socket?.emit("feature:open", { feature: "music" });
          } else {
            socket?.emit("feature:close", { scope: "hud" });
          }
        }}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {/* Copy feedback toast */}
      {copied && (
        <div
          style={{
            position: "fixed",
            top: 64,
            right: 20,
            background: "rgba(34,197,94,0.15)",
            border: "1px solid rgba(34,197,94,0.4)",
            color: "#4ade80",
            borderRadius: 10,
            padding: "10px 18px",
            fontSize: 13,
            fontWeight: 500,
            zIndex: 200,
            animation: "float-up 0.3s ease",
          }}>
          ✓ Space Code copied!
        </div>
      )}

      {/* Full-screen Phaser canvas (padded for top/bottom HUD) */}
      <div
        style={{
          position: "absolute",
          top: 48,
          left: 0,
          right: 0,
          bottom: 88,
          minHeight: 200,
          zIndex: 1,
        }}>
        {socket && (
          <Game
            roomId={room.id}
            layoutJson={room.layout_json}
            socket={socket}
            character={character}
            onFeatureZoneChange={handleFeatureZoneChange}
          />
        )}
      </div>

      <OverlayErrorBoundary onClose={closeOverlay}>
        <Suspense fallback={null}>
          {activeFeature?.feature === "watch" && (
            <WatchMode
              socket={socket}
              roomId={room.id}
              onClose={closeOverlay}
            />
          )}
          {(musicOpen || activeFeature?.feature === "music") && (
            <MusicPlayer
              socket={socket}
              onClose={() => {
                setMusicOpen(false);
                closeOverlay();
                socket?.emit("feature:close", { scope: "hud" });
              }}
            />
          )}
          {activeFeature?.feature === "focus" && (
            <FocusMode
              socket={socket}
              roomId={room.id}
              onClose={closeOverlay}
            />
          )}
          {activeFeature?.feature === "study" && !studyTool && (
            <div
              style={{
                position: "fixed",
                inset: 0,
                zIndex: 510,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: "rgba(0,0,0,0.74)",
                backdropFilter: "blur(6px)",
              }}
              onClick={(e) => e.target === e.currentTarget && closeOverlay()}>
              <div
                style={{
                  width: "90%",
                  maxWidth: 440,
                  background: "#16162a",
                  border: "1px solid rgba(124,58,237,0.25)",
                  borderRadius: 16,
                  padding: 24,
                  boxShadow: "0 12px 60px rgba(0,0,0,0.7)",
                }}>
                <h3
                  style={{
                    color: "#e8e8f0",
                    margin: 0,
                    marginBottom: 8,
                    fontSize: 20,
                  }}>
                  Study Room
                </h3>
                <p
                  style={{
                    color: "#9ca3af",
                    margin: 0,
                    marginBottom: 18,
                    fontSize: 14,
                  }}>
                  Choose how you want to collaborate.
                </p>
                <div style={{ display: "grid", gap: 10 }}>
                  <button
                    onClick={() => {
                      setStudyTool("focus");
                      socket?.emit("feature:open", {
                        feature: "study",
                        studyTool: "focus",
                      });
                    }}
                    style={{
                      borderRadius: 10,
                      border: "1px solid rgba(20,184,166,0.45)",
                      background: "rgba(20,184,166,0.16)",
                      color: "#5eead4",
                      padding: "12px 14px",
                      textAlign: "left",
                      cursor: "pointer",
                      fontWeight: 700,
                    }}>
                    Pomodoro Timer
                  </button>
                  <button
                    onClick={() => {
                      setStudyTool("whiteboard");
                      socket?.emit("feature:open", {
                        feature: "study",
                        studyTool: "whiteboard",
                      });
                    }}
                    style={{
                      borderRadius: 10,
                      border: "1px solid rgba(124,58,237,0.45)",
                      background: "rgba(124,58,237,0.16)",
                      color: "#c4b5fd",
                      padding: "12px 14px",
                      textAlign: "left",
                      cursor: "pointer",
                      fontWeight: 700,
                    }}>
                    Whiteboard
                  </button>
                  <button
                    onClick={() => {
                      setStudyTool("paint");
                      socket?.emit("feature:open", {
                        feature: "study",
                        studyTool: "paint",
                      });
                    }}
                    style={{
                      borderRadius: 10,
                      border: "1px solid rgba(59,130,246,0.45)",
                      background: "rgba(59,130,246,0.14)",
                      color: "#93c5fd",
                      padding: "12px 14px",
                      textAlign: "left",
                      cursor: "pointer",
                      fontWeight: 700,
                    }}>
                    Paint (Realtime)
                  </button>
                  <button
                    onClick={() => {
                      setStudyTool("ai");
                      socket?.emit("feature:open", {
                        feature: "study",
                        studyTool: "ai",
                      });
                    }}
                    style={{
                      borderRadius: 10,
                      border: "1px solid rgba(16,185,129,0.45)",
                      background: "rgba(16,185,129,0.14)",
                      color: "#6ee7b7",
                      padding: "12px 14px",
                      textAlign: "left",
                      cursor: "pointer",
                      fontWeight: 700,
                    }}>
                    ChatGPT Assistant
                  </button>
                </div>
              </div>
            </div>
          )}
          {activeFeature?.feature === "study" && studyTool === "focus" && (
            <FocusMode
              socket={socket}
              roomId={room.id}
              onClose={closeOverlay}
            />
          )}
          {activeFeature?.feature === "study" && studyTool === "whiteboard" && (
            <Whiteboard
              socket={socket}
              roomId={room.id}
              boardKey="whiteboard"
              title="Shared Whiteboard"
              onClose={() => {
                socket?.emit("whiteboard:close");
                closeOverlay();
              }}
            />
          )}
          {activeFeature?.feature === "video" && (
            <ProximityVideo
              socket={socket}
              onClose={closeOverlay}
              onStreamReady={setMediaStream}
              micOn={micOn}
              camOn={camOn}
              onToggleMic={toggleMic}
              onToggleCam={toggleCam}
            />
          )}
        </Suspense>
      </OverlayErrorBoundary>

      {/* Chat panel */}
      <ChatPanel
        socket={socket}
        open={chatOpen}
        onClose={() => setChatOpen(false)}
      />

      {/* Emoji reactions (always mounted for receiving; picker is toggled) */}
      <EmojiReactions
        socket={socket}
        open={emojiOpen}
        onClose={() => setEmojiOpen(false)}
      />

      {/* Screen share */}
      <ScreenShare
        socket={socket}
        open={screenShareOpen || activeFeature?.feature === "games"}
        onClose={closeOverlay}
      />

      {/* Shared whiteboard */}
      {whiteboardOpen && (
        <Whiteboard
          socket={socket}
          roomId={room.id}
          boardKey="whiteboard"
          title="Shared Whiteboard"
          onClose={() => {
            setWhiteboardOpen(false);
            socket?.emit("feature:close", { scope: "hud" });
          }}
        />
      )}

      {/* ChatGPT realtime shared assistant */}
      <AIChatPanel
        socket={socket}
        roomId={room.id}
        open={
          aiOpen || (activeFeature?.feature === "study" && studyTool === "ai")
        }
        onClose={() => {
          setAiOpen(false);
          if (activeFeature?.feature === "study" && studyTool === "ai") {
            setStudyTool(null);
          }
          requestAnimationFrame(focusGameCanvas);
        }}
      />

      {/* Settings */}
      <SettingsPanel
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        character={character}
        onCharacterChange={setCharacter}
      />
    </div>
  );
}
