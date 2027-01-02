// Modal for image preview
function ImagePreviewModal({ open, src, alt, onClose, downloadName }) {
  if (!open) return null;
  return (
    <div
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        width: "100vw",
        height: "100vh",
        background: "rgba(0,0,0,0.85)",
        zIndex: 9999,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
      onClick={onClose}>
      <div
        style={{ position: "relative", maxWidth: "90vw", maxHeight: "90vh" }}
        onClick={(e) => e.stopPropagation()}>
        <img
          src={src}
          alt={alt}
          style={{
            maxWidth: "90vw",
            maxHeight: "80vh",
            borderRadius: 16,
            boxShadow: "0 4px 32px #0008",
          }}
        />
        <a
          href={src}
          download={downloadName}
          onClick={(e) => downloadFilePreventNavigation(e, src, downloadName)}
          style={{
            position: "absolute",
            top: 12,
            left: 12,
            background: "#fff",
            color: "#222",
            borderRadius: 8,
            padding: 8,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: "0 2px 8px #0004",
            textDecoration: "none",
          }}
          title="Download">
          {/* Download icon (SVG) */}
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="24"
            height="24"
            fill="none"
            viewBox="0 0 24 24">
            <path
              d="M12 3v12m0 0l-4-4m4 4l4-4M4 21h16"
              stroke="#222"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </a>
        <button
          onClick={onClose}
          style={{
            position: "absolute",
            top: 12,
            right: 12,
            background: "#fff",
            color: "#222",
            border: "none",
            borderRadius: 8,
            padding: 8,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
            boxShadow: "0 2px 8px #0004",
          }}
          title="Close">
          {/* Cross icon (SVG) */}
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="24"
            height="24"
            fill="none"
            viewBox="0 0 24 24">
            <path
              d="M6 6l12 12M6 18L18 6"
              stroke="#222"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        </button>
      </div>
    </div>
  );
}
import { useEffect, useRef, useState } from "react";
import EmojiPicker from "emoji-picker-react";
import { Send } from "lucide-react";
import {
  searchGiphyMedia,
  uploadChatMedia,
  getChatE2EEKeys,
  sendChatMessage,
  getChatHistory,
  markChatMessagesRead,
} from "../api/client";
import { useAuthStore } from "../store/authStore";

const DRAWER_TOP = 48;
const DRAWER_BOTTOM = 88;
const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const ACCEPTED_FILE_TYPES = ["image/*", "video/*", "audio/*"].join(",");

const RECEIPT_STATUS_RANK = {
  sent: 0,
  delivered: 1,
  seen: 2,
};
const TYPING_IDLE_TIMEOUT_MS = 2200;
const TYPING_EMIT_INTERVAL_MS = 600;

function promoteReceiptStatus(currentStatus, nextStatus) {
  const currentRank = RECEIPT_STATUS_RANK[currentStatus] ?? -1;
  const nextRank = RECEIPT_STATUS_RANK[nextStatus] ?? -1;
  return nextRank > currentRank ? nextStatus : currentStatus;
}

function normalizeReceiptMessageIds(value) {
  const raw = Array.isArray(value) ? value : value ? [value] : [];
  const ids = [];
  const seen = new Set();
  for (const item of raw) {
    const id = typeof item === "string" ? item.trim() : "";
    if (!id || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  return ids;
}

function hasMessageBeenReadBy(message, userId, selfUserId = null) {
  const targetUserId = String(userId || "");
  const readBy = Array.isArray(message?.readBy) ? message.readBy : [];
  if (targetUserId) {
    return readBy.some((entry) => String(entry?.userId || "") === targetUserId);
  }
  return readBy.some(
    (entry) =>
      entry?.userId != null && String(entry.userId) !== String(selfUserId || ""),
  );
}

function buildReceiptMapFromMessages(messageList, selfUserId, peerUserId) {
  const next = {};
  for (const message of Array.isArray(messageList) ? messageList : []) {
    const messageId = typeof message?.id === "string" ? message.id : "";
    if (!messageId) continue;
    if (String(message?.userId || "") !== String(selfUserId || "")) continue;
    next[messageId] = hasMessageBeenReadBy(message, peerUserId, selfUserId)
      ? "seen"
      : "sent";
  }
  return next;
}

const STICKER_EMOJIS = [
  "😀",
  "😃",
  "😄",
  "😁",
  "😆",
  "😂",
  "🤣",
  "🙂",
  "😊",
  "😍",
  "🥰",
  "😘",
  "😎",
  "🤩",
  "🥳",
  "😇",
  "🤗",
  "🫶",
  "❤️",
  "💖",
  "💘",
  "💝",
  "💞",
  "💕",
  "💓",
  "💗",
  "💙",
  "💚",
  "💛",
  "🧡",
  "💜",
  "🤍",
  "🖤",
  "💯",
  "✨",
  "🔥",
  "🎉",
  "🎊",
  "🌟",
  "⭐",
  "🌈",
  "🍀",
  "☀️",
  "🌸",
  "🌹",
  "🦋",
  "🐻",
  "🐼",
  "🐨",
  "🐶",
  "🐱",
  "🐰",
  "🦄",
  "🐣",
  "🎁",
  "🍫",
  "🍩",
  "🍕",
  "🍔",
  "🍟",
  "☕",
  "🍿",
  "🎵",
  "🎶",
  "🎮",
  "🏆",
  "⚽",
  "🏀",
  "🚀",
  "✈️",
  "🌍",
  "📸",
  "📚",
  "🧠",
  "💡",
  "💻",
  "⌛",
  "👍",
  "👏",
  "🙌",
  "🤝",
  "🫂",
  "😴",
  "😭",
  "🤔",
  "😮",
  "😅",
  "🤯",
  "🙏",
  "💃",
  "🕺",
  "👑",
  "🎀",
  "💌",
  "🔔",
  "✅",
];

function emojiToTwemojiUrl(emoji) {
  const codePoints = Array.from(emoji)
    .map((char) => char.codePointAt(0).toString(16))
    .join("-");
  return `https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/svg/${codePoints}.svg`;
}

function getFallbackMediaByTab(tab) {
  return [];
}

function getDefaultQueryByTab(tab) {
  if (tab === "sticker") return "funny";
  if (tab === "love") return "love";
  return "funny reaction";
}

function formatFileSize(size = 0) {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function toChatFirstName(value, fallback = "User") {
  const raw = typeof value === "string" ? value.trim() : "";
  if (!raw) return fallback;

  const withoutEmailDomain = raw.includes("@") ? raw.split("@")[0] : raw;
  const first = withoutEmailDomain.split(/\s+/).filter(Boolean)[0];
  return first || fallback;
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Failed to read file."));
    reader.readAsDataURL(file);
  });
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToArrayBuffer(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function hasCryptoSupport() {
  return Boolean(window?.crypto?.subtle);
}

async function downloadFilePreventNavigation(e, url, fileName) {
  if (e) e.preventDefault();
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error("Network response was not ok");
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = fileName || "download";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 100);
  } catch (error) {
    window.open(url, "_blank");
  }
}

function getKeypairStorageKey(userId) {
  return `togetherus:e2ee:keypair:v1:${String(userId || "anon")}`;
}

function getPeerKeysStorageKey(userId, roomId) {
  return `togetherus:e2ee:peers:v1:${String(userId || "anon")}:${String(roomId || "default")}`;
}

function loadStoredPeerKeys(userId, roomId) {
  try {
    // Check if localStorage is available
    if (!window.localStorage) {
      return {};
    }
    const raw = localStorage.getItem(getPeerKeysStorageKey(userId, roomId));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch (err) {
    return {};
  }
}

function saveStoredPeerKey(userId, roomId, peerUserId, publicKey) {
  if (!userId || !peerUserId || !publicKey) return;
  try {
    // Check if localStorage is available before saving
    if (!window.localStorage) {
      return;
    }
    const all = loadStoredPeerKeys(userId, roomId);
    all[String(peerUserId)] = publicKey;
    localStorage.setItem(
      getPeerKeysStorageKey(userId, roomId),
      JSON.stringify(all),
    );
  } catch (err) {}
}

async function loadStoredKeypair(userId) {
  if (!userId || !hasCryptoSupport()) return null;
  try {
    // Check if localStorage is available
    if (!window.localStorage) {
      return null;
    }
    const raw = localStorage.getItem(getKeypairStorageKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.publicKey || !parsed?.privateKey) return null;

    const privateKey = await window.crypto.subtle.importKey(
      "pkcs8",
      base64ToArrayBuffer(parsed.privateKey),
      { name: "ECDH", namedCurve: "P-256" },
      true,
      ["deriveKey"],
    );
    return {
      publicKey: parsed.publicKey,
      privateKey,
    };
  } catch (err) {
    return null;
  }
}

async function saveStoredKeypair(userId, privateKey, publicKey) {
  if (!userId || !privateKey || !publicKey || !hasCryptoSupport()) return;
  try {
    // Check if localStorage is available before saving
    if (!window.localStorage) {
      return false;
    }

    // Test if localStorage write is actually possible (not Incognito/Safari Private)
    const testKey = `__e2ee_test_${Date.now()}__`;
    try {
      localStorage.setItem(testKey, "test");
      localStorage.removeItem(testKey);
    } catch (e) {
      return false;
    }

    const pkcs8 = await window.crypto.subtle.exportKey("pkcs8", privateKey);
    localStorage.setItem(
      getKeypairStorageKey(userId),
      JSON.stringify({
        publicKey,
        privateKey: arrayBufferToBase64(pkcs8),
      }),
    );
    return true;
  } catch (err) {
    return false;
  }
}

function renderAttachmentPreview(attachment, onImageClick) {
  if (!attachment) return null;

  if (attachment.kind === "image") {
    return (
      <div style={{ position: "relative", display: "inline-block" }}>
        <img
          src={attachment.dataUrl}
          alt={attachment.name}
          style={{
            maxWidth: "100%",
            maxHeight: 220,
            borderRadius: 12,
            display: "block",
            cursor: "pointer",
          }}
          onClick={() => onImageClick && onImageClick(attachment)}
        />
      </div>
    );
  }

  if (attachment.kind === "video") {
    return (
      <video
        src={attachment.dataUrl}
        controls
        style={{
          width: "100%",
          maxHeight: 240,
          borderRadius: 12,
          display: "block",
          background: "#0f1222",
        }}
      />
    );
  }

  if (attachment.kind === "audio") {
    return (
      <audio
        src={attachment.dataUrl}
        controls
        style={{ width: "100%" }}
      />
    );
  }

  // PDF and other files
  const isPDF =
    attachment.mimeType === "application/pdf" ||
    attachment.name?.toLowerCase().endsWith(".pdf");
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <a
        href={attachment.dataUrl}
        download={attachment.name}
        onClick={(e) => !isPDF && downloadFilePreventNavigation(e, attachment.dataUrl, attachment.name)}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          textDecoration: "none",
          color: "#e8e8f0",
          background: "rgba(255,255,255,0.04)",
          border: "1px solid rgba(255,255,255,0.08)",
          borderRadius: 12,
          padding: "12px 14px",
        }}
        target={isPDF ? "_blank" : undefined}>
        <span style={{ fontSize: 20 }}>{isPDF ? "📄" : "📎"}</span>
        <span style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
          <span
            style={{
              fontWeight: 600,
              fontSize: 13,
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}>
            {attachment.name}
          </span>
          <span style={{ color: "#9aa4c3", fontSize: 12 }}>
            {formatFileSize(attachment.size)}
          </span>
        </span>
        <span
          style={{
            marginLeft: 8,
            fontSize: 13,
            color: "#fff",
            background: "#2d7",
            borderRadius: 6,
            padding: "2px 8px",
            fontWeight: 600,
          }}>
          Download
        </span>
      </a>
      {isPDF && (
        <a
          href={attachment.dataUrl}
          target="_blank"
          rel="noopener noreferrer"
          style={{ color: "#2af", fontSize: 13, textDecoration: "underline" }}>
          View
        </a>
      )}
    </div>
  );
}

function renderMessageMedia(media, onImageClick) {
  if (!media?.url) return null;
  if (media.kind === "gif" || media.kind === "sticker") {
    return (
      <img
        src={media.url}
        alt={media.kind || "media"}
        loading="lazy"
        style={{
          maxWidth: "100%",
          maxHeight: media.kind === "sticker" ? 140 : 220,
          borderRadius: 12,
          display: "block",
          background: "rgba(255,255,255,0.04)",
        }}
      />
    );
  }
  // If image, allow preview
  if (media.kind === "image") {
    return (
      <img
        src={media.url}
        alt={media.kind || "media"}
        loading="lazy"
        style={{
          maxWidth: "100%",
          maxHeight: 220,
          borderRadius: 12,
          display: "block",
          background: "rgba(255,255,255,0.04)",
          cursor: "pointer",
        }}
        onClick={() => onImageClick && onImageClick(media)}
      />
    );
  }
  return null;
}

export default function ChatPanel({
  socket,
  roomId,
  peerUserId = null,
  socketConnected = false,
  roomJoined = false,
  open,
  onClose,
  zIndex = 100,
}) {
  const isMobileViewport =
    typeof window !== "undefined" ? window.innerWidth < 640 : false;
  const selfUserId = useAuthStore((s) => s.user?.id);
  const selfUserName = useAuthStore(
    (s) => (s.user?.name || s.user?.email?.split("@")[0] || "You").split(" ")[0],
  );
  const [messages, setMessages] = useState([]);
  // Load chat history from backend on mount (for persistence after refresh)
  useEffect(() => {
    let cancelled = false;
    async function fetchHistory() {
      try {
        // Always try to restore E2EE keys before decrypting
        if (selfUserId && hasCryptoSupport()) {
          const restored = await loadStoredKeypair(selfUserId);
          if (restored?.privateKey && restored?.publicKey) {
            e2eePrivateKeyRef.current = restored.privateKey;
            e2eePublicKeyRef.current = restored.publicKey;
          } else {}

          // Hydrate peer keys so we can decrypt our OWN historical messages
          const storedPeers = loadStoredPeerKeys(selfUserId, roomId);
          for (const [peerId, publicKey] of Object.entries(storedPeers)) {
            if (!peerId || !publicKey || peerId === String(selfUserId)) continue;
            try {
              if (!peerPublicKeysRef.current.has(peerId)) {
                const imported = await window.crypto.subtle.importKey(
                  "raw",
                  base64ToArrayBuffer(publicKey),
                  { name: "ECDH", namedCurve: "P-256" },
                  false,
                  []
                );
                peerPublicKeysRef.current.set(String(peerId), imported);
              }
            } catch (err) {}
          }
        }
        const data = await getChatHistory(roomId);
        // Support both array and object response for backward compatibility
        const messages = Array.isArray(data)
          ? data
          : Array.isArray(data?.messages)
            ? data.messages
            : [];
        // Decrypt all messages before setting state
        const decrypted = await Promise.all(
          messages.map(async (m, i) => {
            try {
              // Only try to decrypt if message has encrypted payload
              if (m?.encrypted) {
                const dec = await decryptChatPayload(m);
                const hasFailureMarker =
                  typeof dec?.text === "string" &&
                  dec.text.startsWith("[Encrypted message");
                if (!hasFailureMarker) return dec;
                // If decryption failed, show fallback
                return {
                  ...m,
                  text: "[Message could not be decrypted]",
                  attachment: null,
                  media: null,
                };
              }
              // System/plaintext messages
              return m;
            } catch (err) {
              return {
                ...m,
                text: "[Message could not be decrypted]",
                attachment: null,
                media: null,
              };
            }
          }),
        );
        if (!cancelled) {
          setMessages(decrypted);
          setReceiptByMessageId(
            buildReceiptMapFromMessages(decrypted, selfUserId, peerUserId),
          );
          acknowledgeIncomingMessages(decrypted, {
            markSeen:
              Boolean(open) &&
              typeof document !== "undefined" &&
              document.visibilityState === "visible",
          });
          // Show user-facing error if all messages failed to decrypt
          if (
            decrypted.length > 0 &&
            decrypted.every(
              (msg) =>
                msg.text &&
                msg.text.startsWith("[Message could not be decrypted]"),
            )
          ) {
            setComposerError(
              "Could not decrypt any chat messages. Please check your secure key or try reloading.",
            );
          }
        }
      } catch (err) {
        setComposerError(
          "Failed to load chat history: " + (err.message || "Unknown error"),
        );
      }
    }
    if (socketConnected && roomJoined && roomId) {
      fetchHistory();
    }
    return () => {
      cancelled = true;
    };
  }, [socketConnected, roomJoined, roomId, selfUserId, peerUserId, open]);
  const [imagePreview, setImagePreview] = useState({
    open: false,
    src: "",
    alt: "",
    downloadName: "",
  });
  const [sendingFile, setSendingFile] = useState(false);
  const [text, setText] = useState("");
  const [attachment, setAttachment] = useState(null);
  const [selectedMedia, setSelectedMedia] = useState(null);
  const [composerError, setComposerError] = useState("");
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [mediaTab, setMediaTab] = useState("love");
  const [mediaSearch, setMediaSearch] = useState("");
  const [mediaItems, setMediaItems] = useState(() =>
    getFallbackMediaByTab("love"),
  );
  const [mediaLoading, setMediaLoading] = useState(false);
  const [loadingMoreMedia, setLoadingMoreMedia] = useState(false);
  const [mediaError, setMediaError] = useState("");
  const [mediaOffsetByTab, setMediaOffsetByTab] = useState({
    love: 0,
    sticker: 0,
    gif: 0,
  });
  const [mediaHasMoreByTab, setMediaHasMoreByTab] = useState({
    love: true,
    sticker: true,
    gif: true,
  });
  const [e2eeStatus, setE2eeStatus] = useState("initializing");
  const [receiptByMessageId, setReceiptByMessageId] = useState({});
  const [typingPeersById, setTypingPeersById] = useState({});
  const [typingDotCount, setTypingDotCount] = useState(1);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);
  const fileInputRef = useRef(null);
  const emojiPickerRef = useRef(null);
  const mediaPickerRef = useRef(null);
  const currentUploadSessionIdRef = useRef(null);
  const e2eePrivateKeyRef = useRef(null);
  const e2eePublicKeyRef = useRef(null);
  const peerPublicKeysRef = useRef(new Map());
  const sharedKeysRef = useRef(new Map());
  const deliveredReceiptIdsRef = useRef(new Set());
  const seenReceiptIdsRef = useRef(new Set());
  const typingPeerTimeoutsRef = useRef(new Map());
  const localTypingRef = useRef({ isTyping: false, lastEmitTs: 0 });
  const prevRoomIdRef = useRef(roomId);
  const prevPeerUserIdRef = useRef(peerUserId);
  const prevPresenceUsersRef = useRef(null);

  // Clear stale encryption state when the user switches rooms so messages
  // are encrypted for the NEW partner, not the old one.
  useEffect(() => {
    if (prevRoomIdRef.current === roomId) return;
    prevRoomIdRef.current = roomId;
    peerPublicKeysRef.current.clear();
    sharedKeysRef.current.clear();
    deliveredReceiptIdsRef.current.clear();
    seenReceiptIdsRef.current.clear();
    clearAllTypingTimeouts();
    localTypingRef.current = { isTyping: false, lastEmitTs: 0 };
    setTypingPeersById({});
    setReceiptByMessageId({});
    setMessages([]);
    setE2eeStatus("initializing");
  }, [roomId]);

  useEffect(() => {
    const currentPeerId = String(peerUserId || "");
    const previousPeerId = String(prevPeerUserIdRef.current || "");
    if (currentPeerId === previousPeerId) return;

    prevPeerUserIdRef.current = peerUserId;
    peerPublicKeysRef.current.clear();
    sharedKeysRef.current.clear();
    clearAllTypingTimeouts();
    localTypingRef.current = { isTyping: false, lastEmitTs: 0 };
    setTypingPeersById({});
    setComposerError("");
    setE2eeStatus(currentPeerId ? "initializing" : "waiting");
  }, [peerUserId]);

  useEffect(() => {
    if (socketConnected && roomJoined) return;
    setMessages([]);
    setReceiptByMessageId({});
    deliveredReceiptIdsRef.current.clear();
    seenReceiptIdsRef.current.clear();
    clearAllTypingTimeouts();
    localTypingRef.current = { isTyping: false, lastEmitTs: 0 };
    setTypingPeersById({});
    setText("");
    setAttachment(null);
    setSelectedMedia(null);
    setComposerError("");
    setEmojiOpen(false);
    setMediaPickerOpen(false);
    prevPresenceUsersRef.current = null;
  }, [socketConnected, roomJoined, roomId]);

  function appendSystemMessage(text) {
    if (!text) return;
    setMessages((prev) => [
      ...prev.slice(-99),
      {
        id: `system-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        kind: "system",
        text,
        ts: Date.now(),
      },
    ]);
  }

  function updateReceiptStatus(messageIds, nextStatus) {
    const ids = normalizeReceiptMessageIds(messageIds);
    if (!ids.length) return;

    setReceiptByMessageId((prev) => {
      let changed = false;
      const next = { ...prev };

      for (const id of ids) {
        const current = next[id];
        const promoted = promoteReceiptStatus(current, nextStatus);
        if (promoted !== current) {
          next[id] = promoted;
          changed = true;
        }
      }

      return changed ? next : prev;
    });
  }

  async function emitReceipt(type, messageIds) {
    if (!socket?.connected || !roomJoined || !roomId) return;

    const ids = normalizeReceiptMessageIds(messageIds);
    if (!ids.length) return;

    const seenIdsRef =
      type === "seen" ? seenReceiptIdsRef : deliveredReceiptIdsRef;
    const freshIds = ids.filter((id) => !seenIdsRef.current.has(id));
    if (!freshIds.length) return;

    freshIds.forEach((id) => {
      seenIdsRef.current.add(id);
    });

    if (type === "seen") {
      try {
        await markChatMessagesRead({
          roomId,
          messageIds: freshIds,
        });
      } catch (error) {
        freshIds.forEach((id) => {
          seenIdsRef.current.delete(id);
        });
      }
      return;
    }

    socket.emit("chat:delivered", {
      roomId,
      messageIds: freshIds,
    });
  }

  function acknowledgeIncomingMessages(messageList, options = {}) {
    const markSeen = Boolean(options.markSeen);
    const incomingIds = normalizeReceiptMessageIds(
      (Array.isArray(messageList) ? messageList : [])
        .filter(
          (message) =>
            message?.id && String(message.userId) !== String(selfUserId),
        )
        .map((message) => message.id),
    );

    if (!incomingIds.length) return;
    emitReceipt("delivered", incomingIds);
    if (markSeen) emitReceipt("seen", incomingIds);
  }

  function clearTypingTimeoutFor(userId) {
    const key = String(userId || "");
    if (!key) return;
    const timeoutId = typingPeerTimeoutsRef.current.get(key);
    if (timeoutId) {
      clearTimeout(timeoutId);
      typingPeerTimeoutsRef.current.delete(key);
    }
  }

  function clearAllTypingTimeouts() {
    typingPeerTimeoutsRef.current.forEach((timeoutId) =>
      clearTimeout(timeoutId),
    );
    typingPeerTimeoutsRef.current.clear();
  }

  function scheduleTypingTimeoutFor(userId) {
    const key = String(userId || "");
    if (!key) return;

    clearTypingTimeoutFor(key);
    const timeoutId = setTimeout(() => {
      setTypingPeersById((prev) => {
        if (!prev[key]) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      });
      typingPeerTimeoutsRef.current.delete(key);
    }, TYPING_IDLE_TIMEOUT_MS);

    typingPeerTimeoutsRef.current.set(key, timeoutId);
  }

  function emitTypingState(isTyping) {
    if (!socket?.connected || !roomJoined || !roomId) return;

    const nextTyping = Boolean(isTyping);
    const now = Date.now();
    const localTyping = localTypingRef.current;

    if (nextTyping === localTyping.isTyping) {
      if (!nextTyping) return;
      if (now - localTyping.lastEmitTs < TYPING_EMIT_INTERVAL_MS) return;
    }

    localTypingRef.current = {
      isTyping: nextTyping,
      lastEmitTs: now,
    };

    socket.emit("chat:typing", {
      roomId,
      isTyping: nextTyping,
    });
  }

  async function processKeys(keys) {
    const list = Array.isArray(keys) ? keys : [];
    for (const item of list) {
      if (
        !item?.userId ||
        !item?.publicKey ||
        String(item.userId) === String(selfUserId)
      ) {
        continue;
      }
      try {
        const keyBuffer = base64ToArrayBuffer(item.publicKey);
        const imported = await window.crypto.subtle.importKey(
          "raw",
          keyBuffer,
          { name: "ECDH", namedCurve: "P-256" },
          false,
          [],
        );
        peerPublicKeysRef.current.set(String(item.userId), imported);
        saveStoredPeerKey(selfUserId, roomId, item.userId, item.publicKey);
      } catch {
        // Ignore invalid peer keys and continue processing others.
      }
    }
    setE2eeStatus(peerPublicKeysRef.current.size > 0 ? "ready" : "waiting");
  }

  async function ensureE2EEKeys() {
    if (!roomJoined) {
      return true;
    }
    if (!hasCryptoSupport()) {
      setE2eeStatus("unsupported");
      return false;
    }

    // ✅ CRITICAL FIX: Check if localStorage is available and working
    if (!window.localStorage) {
      setE2eeStatus("unsupported");
      return false;
    }

    if (!e2eePrivateKeyRef.current || !e2eePublicKeyRef.current) {
      const restored = await loadStoredKeypair(selfUserId);
      if (restored?.privateKey && restored?.publicKey) {
        e2eePrivateKeyRef.current = restored.privateKey;
        e2eePublicKeyRef.current = restored.publicKey;
      } else {
        const pair = await window.crypto.subtle.generateKey(
          { name: "ECDH", namedCurve: "P-256" },
          true,
          ["deriveKey"],
        );
        const exported = await window.crypto.subtle.exportKey(
          "raw",
          pair.publicKey,
        );
        e2eePrivateKeyRef.current = pair.privateKey;
        e2eePublicKeyRef.current = arrayBufferToBase64(exported);
        const saved = await saveStoredKeypair(
          selfUserId,
          pair.privateKey,
          e2eePublicKeyRef.current,
        );
        if (!saved) {}
      }
    }

    if (selfUserId && peerPublicKeysRef.current.size === 0) {
      const storedPeers = loadStoredPeerKeys(selfUserId, roomId);
      for (const [peerUserId, publicKey] of Object.entries(storedPeers)) {
        if (
          !peerUserId ||
          !publicKey ||
          String(peerUserId) === String(selfUserId)
        )
          continue;
        try {
          const imported = await window.crypto.subtle.importKey(
            "raw",
            base64ToArrayBuffer(publicKey),
            { name: "ECDH", namedCurve: "P-256" },
            false,
            [],
          );
          peerPublicKeysRef.current.set(String(peerUserId), imported);
        } catch {
          // ignore invalid cached key
        }
      }
    }

    if (socket && socket.connected) {
      socket.emit("chat:e2ee:key", {
        publicKey: e2eePublicKeyRef.current,
        roomId,
      });
      socket.emit("chat:e2ee:keys", { roomId }, async (res) => {
        const keys = Array.isArray(res?.keys) ? res.keys : [];
        for (const item of keys) {
          if (
            !item?.userId ||
            !item?.publicKey ||
            String(item.userId) === String(selfUserId)
          )
            continue;
          try {
            const keyBuffer = base64ToArrayBuffer(item.publicKey);
            const imported = await window.crypto.subtle.importKey(
              "raw",
              keyBuffer,
              { name: "ECDH", namedCurve: "P-256" },
              false,
              [],
            );
            peerPublicKeysRef.current.set(String(item.userId), imported);
            saveStoredPeerKey(selfUserId, roomId, item.userId, item.publicKey);
          } catch {
            // ignore invalid peer keys
          }
        }
        // Only upgrade to "ready" — never downgrade back to "waiting" because
        // the key may already have been obtained from a decrypted message.
        setE2eeStatus((prev) =>
          peerPublicKeysRef.current.size > 0
            ? "ready"
            : prev === "ready"
              ? "ready"
              : "waiting",
        );
      });
    } else {
      setE2eeStatus("waiting");
    }

    if (roomJoined) {
      // Primary: REST API (WhatsApp-style dedicated key fetch, survives socket flakiness)
      try {
        const { keys } = await getChatE2EEKeys(roomId);
        const keyList = Array.isArray(keys) ? keys : [];
        await processKeys(keyList);
        if (peerPublicKeysRef.current.size > 0) return true;
      } catch (err) {}

      // Fallback: socket ack (when REST fails or returns empty)
      if (socket?.connected) {
        return new Promise((resolve) => {
          const timeout = setTimeout(() => {
            setE2eeStatus("waiting");
            resolve();
          }, 8000);
          socket.emit("chat:e2ee:keys", { roomId }, async (res) => {
            clearTimeout(timeout);
            const keys = Array.isArray(res?.keys) ? res.keys : [];
            await processKeys(keys);
            resolve();
          });
        });
      }
      setE2eeStatus("waiting");
    } else {
      setE2eeStatus("waiting");
    }
    return true;
  }

  async function getSharedKeyWith(userId) {
    const peerId = String(userId || "");
    if (!peerId) return null;
    if (sharedKeysRef.current.has(peerId)) {
      return sharedKeysRef.current.get(peerId);
    }

    const privateKey = e2eePrivateKeyRef.current;
    const peerPublicKey = peerPublicKeysRef.current.get(peerId);
    if (!privateKey || !peerPublicKey) return null;

    const sharedKey = await window.crypto.subtle.deriveKey(
      { name: "ECDH", public: peerPublicKey },
      privateKey,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"],
    );
    sharedKeysRef.current.set(peerId, sharedKey);
    return sharedKey;
  }

  async function importPeerPublicKey(peerUserId, publicKey) {
    const peerId = String(peerUserId || "");
    const normalizedKey = typeof publicKey === "string" ? publicKey.trim() : "";
    if (!peerId || !normalizedKey || peerId === String(selfUserId)) {
      return null;
    }

    const imported = await window.crypto.subtle.importKey(
      "raw",
      base64ToArrayBuffer(normalizedKey),
      { name: "ECDH", namedCurve: "P-256" },
      false,
      [],
    );

    peerPublicKeysRef.current.set(peerId, imported);
    saveStoredPeerKey(selfUserId, roomId, peerId, normalizedKey);
    sharedKeysRef.current.delete(peerId);
    return imported;
  }

  async function encryptChatPayload(payload, peerUserId) {
    const sharedKey = await getSharedKeyWith(peerUserId);
    if (!sharedKey) return null;

    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const plaintext = new TextEncoder().encode(JSON.stringify(payload));
    const encrypted = await window.crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      sharedKey,
      plaintext,
    );

    return {
      version: 1,
      algorithm: "AES-GCM",
      iv: arrayBufferToBase64(iv.buffer),
      data: arrayBufferToBase64(encrypted),
      peerUserId: String(peerUserId),
      senderPublicKey: e2eePublicKeyRef.current,
    };
  }

  async function decryptChatPayload(message) {
    const encrypted = message?.encrypted;
    if (!encrypted?.iv || !encrypted?.data) return message;

    const senderId = String(message.userId || "");
    const peerId =
      senderId === String(selfUserId)
        ? String(encrypted.peerUserId || "")
        : senderId;

    // ✅ Validate peerId
    if (!peerId) {
      return {
        ...message,
        text: "[Encrypted message - invalid recipient]",
        attachment: null,
        media: null,
      };
    }

    let sharedKey = await getSharedKeyWith(peerId);

    if (
      !sharedKey &&
      senderId &&
      encrypted?.senderPublicKey &&
      senderId !== String(selfUserId)
    ) {
      try {
        await importPeerPublicKey(senderId, encrypted.senderPublicKey);
        sharedKey = await getSharedKeyWith(senderId);
        if (sharedKey) setE2eeStatus("ready");
      } catch (err) {}
    }

    if (!sharedKey) {
      return {
        ...message,
        text: "[Encrypted message - waiting for secure key sync]",
        attachment: null,
        media: null,
      };
    }

    try {
      const iv = new Uint8Array(base64ToArrayBuffer(encrypted.iv));
      const encryptedData = base64ToArrayBuffer(encrypted.data);
      const plainBuffer = await window.crypto.subtle.decrypt(
        { name: "AES-GCM", iv },
        sharedKey,
        encryptedData,
      );
      const decoded = JSON.parse(new TextDecoder().decode(plainBuffer));

      return {
        ...message,
        text: typeof decoded?.text === "string" ? decoded.text : "",
        attachment: decoded?.attachment || null,
        media: decoded?.media || null,
      };
    } catch (err) {
      if (
        senderId &&
        senderId !== String(selfUserId) &&
        encrypted?.senderPublicKey
      ) {
        try {
          await importPeerPublicKey(senderId, encrypted.senderPublicKey);
          const refreshedKey = await getSharedKeyWith(senderId);
          if (refreshedKey) {
            const iv = new Uint8Array(base64ToArrayBuffer(encrypted.iv));
            const encryptedData = base64ToArrayBuffer(encrypted.data);
            const retriedBuffer = await window.crypto.subtle.decrypt(
              { name: "AES-GCM", iv },
              refreshedKey,
              encryptedData,
            );
            const retriedDecoded = JSON.parse(
              new TextDecoder().decode(retriedBuffer),
            );
            setE2eeStatus("ready");
            return {
              ...message,
              text:
                typeof retriedDecoded?.text === "string"
                  ? retriedDecoded.text
                  : "",
              attachment: retriedDecoded?.attachment || null,
              media: retriedDecoded?.media || null,
            };
          }
        } catch (retryErr) {}
      }

      return {
        ...message,
        text: "[Encrypted message - decryption failed]",
        attachment: null,
        media: null,
      };
    }
  }

  /* ── Socket listeners: run even when chat is closed so we receive keys and messages ── */
  useEffect(() => {
    if (!socket || !socketConnected || !roomJoined || !roomId) return;

    let active = true;
    ensureE2EEKeys()
      .then(() => {})
      .catch(() => setE2eeStatus("unsupported"));

    const onConnect = () => {
      ensureE2EEKeys().catch(() => setE2eeStatus("unsupported"));
    };

    const onE2EEKey = async ({ userId, publicKey } = {}) => {
      if (!userId || !publicKey || String(userId) === String(selfUserId))
        return;
      try {
        await importPeerPublicKey(userId, publicKey);
        setE2eeStatus("ready");
      } catch (err) {}
    };

    const handler = (msg) => {
      decryptChatPayload(msg)
        .then((resolved) => {
          if (!active) return;
          const fromSelf = String(resolved.userId) === String(selfUserId);
          if (fromSelf) {
            updateReceiptStatus(
              [resolved.id],
              hasMessageBeenReadBy(resolved, peerUserId) ? "seen" : "sent",
            );
          } else {
            acknowledgeIncomingMessages([resolved], {
              markSeen: Boolean(open) && document.visibilityState === "visible",
            });
          }
          setMessages((prev) => {
            const exists = prev.some((m) => m.id === resolved.id);
            if (exists)
              return prev.map((m) => (m.id === resolved.id ? resolved : m));
            if (fromSelf) {
              const optimisticIdx = prev.findIndex((m) => m._optimistic);
              if (optimisticIdx >= 0) {
                return prev.map((m, i) => (i === optimisticIdx ? resolved : m));
              }
              return prev;
            }
            return [...prev.slice(-99), resolved];
          });
        })
        .catch(() => {
          if (!active) return;
          const fromSelf = String(msg.userId) === String(selfUserId);
          if (fromSelf) {
            updateReceiptStatus(
              [msg.id],
              hasMessageBeenReadBy(msg, peerUserId) ? "seen" : "sent",
            );
          } else {
            acknowledgeIncomingMessages([msg], {
              markSeen: Boolean(open) && document.visibilityState === "visible",
            });
          }
          setMessages((prev) => {
            const exists = prev.some((m) => m.id === msg.id);
            if (exists) return prev.map((m) => (m.id === msg.id ? msg : m));
            if (fromSelf) {
              const optimisticIdx = prev.findIndex((m) => m._optimistic);
              if (optimisticIdx >= 0) {
                return prev.map((m, i) => (i === optimisticIdx ? msg : m));
              }
              return prev;
            }
            return [...prev.slice(-99), msg];
          });
        });
    };

    const onChatReceipt = ({ type, userId, messageIds } = {}) => {
      if (String(userId || "") === String(selfUserId)) return;
      if (type !== "delivered" && type !== "seen") return;
      updateReceiptStatus(messageIds, type);
    };

    const onMessagesRead = ({ userId, messageIds } = {}) => {
      if (String(userId || "") === String(selfUserId)) return;
      updateReceiptStatus(messageIds, "seen");
    };

    const onChatTyping = ({ userId, userName, isTyping } = {}) => {
      const peerId = String(userId || "");
      if (!peerId || peerId === String(selfUserId)) return;

      if (!isTyping) {
        clearTypingTimeoutFor(peerId);
        setTypingPeersById((prev) => {
          if (!prev[peerId]) return prev;
          const next = { ...prev };
          delete next[peerId];
          return next;
        });
        return;
      }

      setTypingPeersById((prev) => ({
        ...prev,
        [peerId]: {
          userId: peerId,
          userName: toChatFirstName(userName, "Partner"),
          updatedAt: Date.now(),
        },
      }));
      scheduleTypingTimeoutFor(peerId);
    };

    const onChatError = ({ message } = {}) => {
      setComposerError(message || "Failed to send message.");
    };
    socket.on("chat:e2ee:key", onE2EEKey);
    socket.on("connect", onConnect);
    socket.on("chat:message", handler);
    socket.on("chat:receipt", onChatReceipt);
    socket.on("chat:messages-read", onMessagesRead);
    socket.on("messages_read", onMessagesRead);
    socket.on("chat:typing", onChatTyping);
    socket.on("chat:error", onChatError);
    return () => {
      active = false;
      if (socket?.connected && roomId) {
        socket.emit("chat:typing", { roomId, isTyping: false });
      }
      localTypingRef.current = { isTyping: false, lastEmitTs: 0 };
      clearAllTypingTimeouts();
      socket.off("connect", onConnect);
      socket.off("chat:e2ee:key", onE2EEKey);
      socket.off("chat:message", handler);
      socket.off("chat:receipt", onChatReceipt);
      socket.off("chat:messages-read", onMessagesRead);
      socket.off("messages_read", onMessagesRead);
      socket.off("chat:typing", onChatTyping);
      socket.off("chat:error", onChatError);
    };
  }, [
    socket,
    socketConnected,
    roomJoined,
    roomId,
    open,
    selfUserId,
    peerUserId,
  ]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (open) {
      inputRef.current?.focus();
    } else {
      // Blur so arrow keys are not swallowed by a hidden textarea
      inputRef.current?.blur();
    }
  }, [open]);

  useEffect(() => {
    const hasTypingPeers = Object.keys(typingPeersById).length > 0;
    if (!hasTypingPeers) {
      setTypingDotCount(1);
      return undefined;
    }

    const intervalId = setInterval(() => {
      setTypingDotCount((prev) => (prev >= 3 ? 1 : prev + 1));
    }, 420);

    return () => clearInterval(intervalId);
  }, [typingPeersById]);

  useEffect(
    () => () => {
      clearAllTypingTimeouts();
    },
    [],
  );

  useEffect(() => {
    if (!open || !socketConnected || !roomJoined || !roomId) return undefined;
    if (typeof document === "undefined") return undefined;

    const markVisibleMessagesSeen = () => {
      if (document.visibilityState !== "visible") return;
      acknowledgeIncomingMessages(messages, { markSeen: true });
    };

    markVisibleMessagesSeen();
    document.addEventListener("visibilitychange", markVisibleMessagesSeen);
    return () => {
      document.removeEventListener("visibilitychange", markVisibleMessagesSeen);
    };
  }, [open, socketConnected, roomJoined, roomId, messages, selfUserId]);

  useEffect(() => {
    if (!socket || !socketConnected || !roomJoined || !roomId) return;

    const handlePresence = (data = {}) => {
      const users = Array.isArray(data?.users) ? data.users : [];
      const currentUsers = new Map(
        users
          .filter((user) => user?.userId != null)
          .map((user) => [String(user.userId), user]),
      );
      const previousUsers = prevPresenceUsersRef.current;

      if (!previousUsers) {
        prevPresenceUsersRef.current = currentUsers;
        return;
      }

      // Retroactively update message sender names when a user renames themselves.
      const nameChanges = new Map();
      currentUsers.forEach((user, userId) => {
        const prev = previousUsers.get(userId);
        if (prev && user.name && prev.name !== user.name) {
          nameChanges.set(userId, user.name);
        }
      });
      if (nameChanges.size > 0) {
        setMessages((prev) =>
          prev.map((m) => {
            const newName = nameChanges.get(String(m.userId));
            return newName ? { ...m, userName: newName } : m;
          }),
        );
      }

      currentUsers.forEach((user, userId) => {
        if (userId === String(selfUserId)) return;
        if (!previousUsers.has(userId)) {
          appendSystemMessage(`${toChatFirstName(user.name, "User")} has joined`);
        }
      });

      previousUsers.forEach((user, userId) => {
        if (userId === String(selfUserId)) return;
        if (!currentUsers.has(userId)) {
          appendSystemMessage(`${toChatFirstName(user.name, "User")} has left`);
        }
      });

      prevPresenceUsersRef.current = currentUsers;
    };

    socket.on("room:presence", handlePresence);
    return () => {
      socket.off("room:presence", handlePresence);
    };
  }, [socket, socketConnected, roomJoined, roomId, selfUserId]);

  // Retry key exchange when socket connects and room is joined (roomJoined set in room:join callback)
  // Small delay after roomJoined so server has socket.roomId ready before chat:e2ee:keys
  useEffect(() => {
    if (
      !socket ||
      !socketConnected ||
      !roomJoined ||
      peerPublicKeysRef.current.size > 0
    )
      return;
    const t = setTimeout(() => {
      ensureE2EEKeys().catch(() => {});
    }, 300);
    return () => clearTimeout(t);
  }, [socket, socketConnected, roomJoined, open]);

  useEffect(() => {
    if (!mediaPickerOpen) return undefined;
    let cancelled = false;

    const tabType = mediaTab === "sticker" ? "sticker" : "gif";
    const fallback = getFallbackMediaByTab(mediaTab);
    const query = mediaSearch.trim() || getDefaultQueryByTab(mediaTab);

    setMediaLoading(true);
    setMediaError("");

    const timer = setTimeout(async () => {
      try {
        const response = await searchGiphyMedia({
          q: query,
          type: tabType,
          limit: 50,
          offset: 0,
        });
        if (cancelled) return;

        const items =
          Array.isArray(response?.items) && response.items.length > 0
            ? response.items
            : fallback;
        setMediaItems(items);
        setMediaOffsetByTab((prev) => ({
          ...prev,
          [mediaTab]: Number.isFinite(response?.nextOffset)
            ? response.nextOffset
            : items.length,
        }));
        setMediaHasMoreByTab((prev) => ({
          ...prev,
          [mediaTab]: items.length >= 50,
        }));
      } catch (error) {
        if (cancelled) return;
        setMediaItems(fallback);
        setMediaOffsetByTab((prev) => ({
          ...prev,
          [mediaTab]: fallback.length,
        }));
        setMediaHasMoreByTab((prev) => ({ ...prev, [mediaTab]: false }));
        setMediaError(error?.message || "Giphy unavailable right now");
      } finally {
        if (!cancelled) setMediaLoading(false);
      }
    }, 280);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [mediaPickerOpen, mediaTab, mediaSearch]);

  async function loadMoreMedia() {
    if (mediaLoading || loadingMoreMedia || !mediaHasMoreByTab[mediaTab])
      return;

    const tabType = mediaTab === "sticker" ? "sticker" : "gif";
    const query = mediaSearch.trim() || getDefaultQueryByTab(mediaTab);
    const offset = mediaOffsetByTab[mediaTab] || 0;

    setLoadingMoreMedia(true);
    setMediaError("");

    try {
      const response = await searchGiphyMedia({
        q: query,
        type: tabType,
        limit: 50,
        offset,
      });
      const items = Array.isArray(response?.items) ? response.items : [];

      setMediaItems((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        const merged = [...prev];
        for (const item of items) {
          if (!seen.has(item.id)) merged.push(item);
        }
        return merged;
      });

      setMediaOffsetByTab((prev) => ({
        ...prev,
        [mediaTab]: Number.isFinite(response?.nextOffset)
          ? response.nextOffset
          : offset + items.length,
      }));
      setMediaHasMoreByTab((prev) => ({
        ...prev,
        [mediaTab]: items.length >= 50,
      }));
    } catch (error) {
      setMediaError(error?.message || "Could not load more from Giphy");
    } finally {
      setLoadingMoreMedia(false);
    }
  }

  useEffect(() => {
    if (!emojiOpen && !mediaPickerOpen) return undefined;

    const handlePointerDown = (event) => {
      if (!emojiPickerRef.current?.contains(event.target)) {
        setEmojiOpen(false);
      }
      if (!mediaPickerRef.current?.contains(event.target)) {
        setMediaPickerOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [emojiOpen, mediaPickerOpen]);

  async function handleFileChange(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (file.size > MAX_ATTACHMENT_BYTES) {
      setComposerError("File must be under 10 MB.");
      return;
    }

    // Block PDF uploads
    if (
      file.type === "application/pdf" ||
      file.name.toLowerCase().endsWith(".pdf")
    ) {
      setComposerError("PDF upload not allowed");
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      const mimeType = file.type || "application/octet-stream";
      const kind = mimeType.startsWith("image/")
        ? "image"
        : mimeType.startsWith("video/")
          ? "video"
          : mimeType.startsWith("audio/")
            ? "audio"
            : "file";

      setAttachment({
        name: file.name,
        mimeType,
        size: file.size,
        dataUrl,
        file,
        kind,
      });
      setComposerError("");
    } catch (error) {
      setComposerError(error.message || "Failed to attach file.");
    }
  }

  function insertEmoji(emoji) {
    const input = inputRef.current;
    const selectionStart = input?.selectionStart ?? text.length;
    const selectionEnd = input?.selectionEnd ?? text.length;
    const nextText = `${text.slice(0, selectionStart)}${emoji}${text.slice(selectionEnd)}`;

    setText(nextText);
    emitTypingState(nextText.length > 0);
    setComposerError("");
    setEmojiOpen(false);

    requestAnimationFrame(() => {
      input?.focus();
      const nextCaret = selectionStart + emoji.length;
      input?.setSelectionRange(nextCaret, nextCaret);
    });
  }

  function selectMedia(kind, option) {
    if (!option?.url) return;
    setSelectedMedia({ kind, url: option.url, label: option.label || kind });
    setMediaPickerOpen(false);
    setComposerError("");
  }

  async function send() {
    if (sendingFile) return;
    const trimmedText = text.trim();
    if ((!trimmedText && !attachment && !selectedMedia) || !socket) return;

    const uploadSessionId = Date.now();
    currentUploadSessionIdRef.current = uploadSessionId;

    const optimisticId = `optimistic-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const activePeerId = String(peerUserId || "");
    const peerIds = Array.from(peerPublicKeysRef.current.keys()).filter(
      (id) =>
        String(id) !== String(selfUserId) &&
        (!activePeerId || String(id) === activePeerId),
    );

    if (!hasCryptoSupport()) {
      setComposerError("Secure chat is unavailable in this browser.");
      return;
    }
    if (!peerIds.length) {
      setComposerError("Waiting for partner secure connection...");
      setE2eeStatus("waiting");
      return;
    }

    let payloadAttachment = attachment;
    if (attachment?.file) {
      setSendingFile(true);
      try {
        const uploaded = await uploadChatMedia(attachment.file, roomId);
        if (currentUploadSessionIdRef.current !== uploadSessionId) {
          clearTimeout();
          return;
        }
        payloadAttachment = {
          name: uploaded.name || attachment.name,
          mimeType: uploaded.mimeType || attachment.mimeType,
          size: uploaded.size || attachment.size,
          kind: uploaded.kind || attachment.kind,
          dataUrl: uploaded.url,
          storage: uploaded.storage || "cloudinary",
          cloudinaryPublicId: uploaded.publicId || null,
        };
      } catch (error) {
        setComposerError(error?.message || "Failed to upload attachment.");
        setSendingFile(false);
        return;
      }
    }

    const plainPayload = {
      text: trimmedText,
      attachment: payloadAttachment,
      media: selectedMedia,
    };

    const targetPeerId = activePeerId || peerIds[0];
    const encrypted = await encryptChatPayload(plainPayload, targetPeerId);
    if (!encrypted) {
      setComposerError("Could not encrypt message. Try again.");
      return;
    }

    const payload = {
      encrypted,
      roomId,
    };

    const optimisticMsg = {
      id: optimisticId,
      userId: selfUserId,
      userName: selfUserName,
      text: trimmedText,
      attachment: payloadAttachment,
      media: selectedMedia,
      ts: Date.now(),
      _optimistic: true,
    };

    setMessages((prev) => [...prev.slice(-99), optimisticMsg]);
    updateReceiptStatus([optimisticId], "sent");
    emitTypingState(false);
    setText("");
    setAttachment(null);
    setSelectedMedia(null);
    setComposerError("");
    setEmojiOpen(false);
    setMediaPickerOpen(false);

    const replaceOptimistic = (realMsg) => {
      setMessages((prev) =>
        prev.map((m) => (m.id === optimisticId ? realMsg : m)),
      );
      updateReceiptStatus([realMsg?.id || optimisticId], "sent");
    };

    try {
      const res = await sendChatMessage(payload);
      if (res?.message) {
        decryptChatPayload(res.message)
          .then(replaceOptimistic)
          .catch(() => replaceOptimistic(res.message));
      }
    } catch (err) {
      if (socket?.connected) {
        socket.emit("chat:message", payload);
      } else {
        setComposerError(err?.message || "Failed to send. Check connection.");
        setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
        setSendingFile(false);
        return;
      }
    }
    setSendingFile(false);
  }

  function handleComposerKeyDown(event) {
    event.stopPropagation();
    if (event.key === "Escape") {
      event.preventDefault();
      inputRef.current?.blur();
      onClose?.();
      return;
    }
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      send();
    }
  }

  const typingPeers = Object.values(typingPeersById);
  const typingIndicatorText =
    typingPeers.length === 0
      ? ""
      : typingPeers.length === 1
        ? `${toChatFirstName(typingPeers[0].userName, "Partner")} is typing${".".repeat(typingDotCount)}`
        : `Someone is typing${".".repeat(typingDotCount)}`;

  return (
    <>
      <ImagePreviewModal
        open={imagePreview.open}
        src={imagePreview.src}
        alt={imagePreview.alt}
        downloadName={imagePreview.downloadName}
        onClose={() =>
          setImagePreview({ open: false, src: "", alt: "", downloadName: "" })
        }
      />
      <div
        aria-hidden={!open}
        inert={open ? undefined : ""}
        className="room-chat bg-cloud border-l-4 border-ink shadow-neo flex flex-col"
        style={{
          position: "fixed",
          top: DRAWER_TOP,
          right: 0,
          bottom: DRAWER_BOTTOM,
          width: isMobileViewport
            ? "min(100vw, 380px)"
            : "min(380px, calc(100vw - 24px))",
          zIndex,
          transform: open ? "translateX(0)" : "translateX(100%)",
          opacity: open ? 1 : 0,
          pointerEvents: open ? "auto" : "none",
          transition:
            "transform 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease",
        }}>
        {/* Header */}
        <div
          className={`border-b-4 border-ink flex items-center justify-between bg-sunny ${
            isMobileViewport ? "px-2 py-2" : "px-5 py-4"
          }`}>
          <div className="flex flex-col min-w-0">
            <span className={`font-pixel text-ink ${isMobileViewport ? "text-[10px]" : "text-sm"}`}>
              Chat
            </span>
            {isMobileViewport ? (
              <span className="font-pixel text-[6px] text-ink/80 leading-tight mt-0.5">
                {e2eeStatus === "ready"
                  ? "Encrypted"
                  : e2eeStatus === "unsupported"
                    ? "Encryption unavailable"
                    : "Encrypting..."}
              </span>
            ) : null}
          </div>
          {!isMobileViewport && (
            <span className="font-pixel leading-tight text-ink text-right border-2 border-ink bg-cloud text-[7px] max-w-[170px] px-2 py-1">
              {e2eeStatus === "ready"
                ? "End to end encrypted"
                : e2eeStatus === "unsupported"
                  ? "Encryption unavailable"
                  : "Encrypting..."}
            </span>
          )}
          <button
            aria-label="Close chat" onClick={onClose}
            className={`bg-cloud border-2 border-ink text-ink cursor-pointer flex items-center justify-center hover:bg-alert hover:text-cloud transition-none shadow-neo-sm active:shadow-none active:translate-y-0.5 ${
              isMobileViewport ? "text-xs w-7 h-7" : "text-sm w-8 h-8"
            }`}>
            ✕
          </button>
        </div>

        {/* Messages area */}
        <div
          className={`flex-1 overflow-y-auto flex flex-col bg-sky/20 ${
            isMobileViewport ? "p-2 gap-2" : "p-4 gap-3"
          }`}>
          {messages.length === 0 && (
            <div
              className={`m-auto text-center font-pixel text-ink/50 leading-relaxed ${
                isMobileViewport ? "text-[8px] px-2" : "text-[10px] px-4"
              }`}>
              No messages yet. Say hi!
            </div>
          )}

          {messages.map((m) => {
            const messageTime = new Date(m.ts).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            });

            if (m.kind === "system") {
              return (
                <div key={m.id} className="flex justify-center my-2 w-full text-center">
                  <span className="font-pixel text-[8px] text-ink/50 whitespace-pre-wrap leading-relaxed">{m.text}</span>
                </div>
              );
            }

            const isSelf = String(m.userId) === String(selfUserId);
            const receiptStatus = receiptByMessageId[m.id] || "sent";
            const receiptText =
              receiptStatus === "seen"
                ? "✔✔"
                : receiptStatus === "delivered"
                  ? "✔✔"
                  : "✔";
            const receiptColor =
              receiptStatus === "seen" ? "#1d9bf0" : "rgba(0,0,0,0.45)";
            
            return (
              <div
                key={m.id}
                className={`border-4 border-ink shadow-neo-sm ${
                  isMobileViewport ? "px-2 py-2 max-w-[94%]" : "px-4 py-3 max-w-[85%]"
                } ${
                  isSelf ? "bg-sunny self-end" : "bg-cloud self-start"
                }`}>
                <div className="flex gap-2 items-baseline mb-1">
                  <span className="font-pixel text-[9px] text-ink">
                    {toChatFirstName(m.userName, isSelf ? selfUserName : "Partner")}
                  </span>
                </div>
                {m.text ? (
                  <div
                    className="flex items-end gap-1"
                    style={{ marginBottom: m.attachment || m.media ? 10 : 0 }}>
                    <div
                      className={`font-sans text-ink leading-relaxed break-words whitespace-pre-wrap min-w-0 flex-1 ${
                        isMobileViewport ? "text-xs" : "text-sm"
                      }`}>
                      {m.text}
                    </div>
                    <div className="flex items-end gap-1 shrink-0 pl-1">
                      <span className="font-pixel text-[6px] text-ink/50">
                        {messageTime}
                      </span>
                      {isSelf ? (
                        <span
                          className="font-sans text-[12px] leading-none font-black"
                          style={{
                            color: receiptColor,
                            fontWeight: 900,
                            WebkitTextStroke: "0.3px currentColor",
                          }}
                          title={
                            receiptStatus === "seen"
                              ? "Seen"
                              : receiptStatus === "delivered"
                                ? "Delivered"
                                : "Sent"
                          }>
                          {receiptText}
                        </span>
                      ) : null}
                    </div>
                  </div>
                ) : null}
                {m.media ? (
                  <div style={{ marginBottom: m.attachment ? 10 : 6 }}>
                    {renderMessageMedia(m.media, (media) => {
                      if (media.kind === "image") {
                        setImagePreview({
                          open: true,
                          src: media.url,
                          alt: media.kind,
                          downloadName: media.name || "image.jpg",
                        });
                      }
                    })}
                  </div>
                ) : null}
                {m.attachment
                  ? renderAttachmentPreview(m.attachment, (att) => {
                      if (att.kind === "image") {
                        setImagePreview({
                          open: true,
                          src: att.dataUrl,
                          alt: att.name,
                          downloadName: att.name,
                        });
                      }
                    })
                  : null}
                {!m.text ? (
                  <div className="mt-2 flex items-end justify-end gap-1">
                    <span className="font-pixel text-[6px] text-ink/50">
                      {messageTime}
                    </span>
                    {isSelf ? (
                      <span
                        className="font-sans text-[12px] leading-none font-black"
                        style={{
                          color: receiptColor,
                          fontWeight: 900,
                          WebkitTextStroke: "0.3px currentColor",
                        }}
                        title={
                          receiptStatus === "seen"
                            ? "Seen"
                            : receiptStatus === "delivered"
                              ? "Delivered"
                              : "Sent"
                        }>
                        {receiptText}
                      </span>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>

        {/* Composer area */}
        <div className={`${isMobileViewport ? "p-2" : "p-4"} border-t-4 border-ink bg-cloud`}>
          {typingIndicatorText ? (
            <div className={`mb-2 px-1 font-sans text-ink font-bold ${isMobileViewport ? "text-[10px]" : "text-xs"}`}>
              {typingIndicatorText}
            </div>
          ) : null}
          {attachment ? (
            <div
              className={`mb-3 bg-sky/10 border-4 border-ink p-3 transition-all duration-200 ${sendingFile ? "max-h-[60px] overflow-hidden py-1" : ""}`}
              style={
                sendingFile
                  ? { minHeight: 0, paddingTop: 8, paddingBottom: 8 }
                  : {}
              }>
              <div className="flex items-center justify-between gap-3 mb-2">
                <div className="min-w-0">
                  <div className="text-ink text-sm font-bold font-sans overflow-hidden text-ellipsis">
                    {attachment.name}
                  </div>
                  <div className="text-ink/50 text-xs font-sans">
                    {formatFileSize(attachment.size)}
                  </div>
                </div>
                <button
                  onClick={() => {
                    setAttachment(null);
                    setSendingFile(false);
                    currentUploadSessionIdRef.current = null;
                  }}
                  className="bg-cloud border-2 border-ink text-ink cursor-pointer text-sm w-6 h-6 flex items-center justify-center hover:bg-alert hover:text-cloud transition-none">
                  ✕
                </button>
              </div>
              {!sendingFile &&
                renderAttachmentPreview(attachment, (att) => {
                  if (att.kind === "image") {
                    setImagePreview({
                      open: true,
                      src: att.dataUrl,
                      alt: att.name,
                      downloadName: att.name,
                    });
                  }
                })}
              {sendingFile && (
                <div className="text-ink/50 text-xs font-sans text-center py-2">
                  Sending...
                </div>
              )}
            </div>
          ) : null}

          {selectedMedia ? (
            <div className="mb-3 bg-sky/10 border-4 border-ink p-3">
              <div className="flex items-center justify-between gap-3 mb-2">
                <div className="text-ink text-sm font-bold font-sans">
                  {selectedMedia.kind === "gif" ? "GIF" : "Sticker"} selected
                </div>
                <button
                  onClick={() => setSelectedMedia(null)}
                  className="bg-cloud border-2 border-ink text-ink cursor-pointer text-sm w-6 h-6 flex items-center justify-center hover:bg-alert hover:text-cloud transition-none">
                  ✕
                </button>
              </div>
              {renderMessageMedia(selectedMedia, (media) => {
                if (media.kind === "image") {
                  setImagePreview({
                    open: true,
                    src: media.url,
                    alt: media.kind,
                    downloadName: media.name || "image.jpg",
                  });
                }
              })}
            </div>
          ) : null}

          {composerError ? (
            <div className="bg-alert/15 border-2 border-alert text-alert font-sans text-xs mb-2 px-3 py-2">
              {composerError}
            </div>
          ) : null}

          <div style={{ position: "relative" }}>
            <div className={`border-4 border-ink bg-cloud ${isMobileViewport ? "p-2" : "p-3"}`}>
              <textarea
                ref={inputRef}
                value={text}
                onChange={(e) => {
                  const nextValue = e.target.value;
                  setText(nextValue);
                  emitTypingState(nextValue.length > 0);
                  if (composerError) setComposerError("");
                }}
                onKeyDown={handleComposerKeyDown}
                onKeyUp={(e) => e.stopPropagation()}
                onKeyPress={(e) => e.stopPropagation()}
                placeholder="Type a message..."
                rows={isMobileViewport ? 1 : 2}
                className={`w-full bg-transparent border-none text-ink leading-relaxed outline-none resize-none font-sans placeholder:text-ink/30 ${
                  isMobileViewport ? "text-xs" : "text-sm"
                }`}
              />

              <div className={`flex items-center justify-between mt-1 ${isMobileViewport ? "gap-1" : "gap-3"}`}>
                <div className={`flex items-center ${isMobileViewport ? "gap-1" : "gap-2"}`}>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={ACCEPTED_FILE_TYPES}
                    onChange={handleFileChange}
                    style={{ display: "none" }}
                  />
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className={`${isMobileViewport ? "w-7 h-7 text-sm" : "w-9 h-9 text-lg"} border-2 border-ink bg-cloud text-ink cursor-pointer hover:bg-sunny transition-none shadow-neo-sm active:shadow-none active:translate-y-0.5`}
                    title="Attach file">
                    +
                  </button>
                  <div
                    ref={emojiPickerRef}
                    style={{ position: "relative" }}>
                    <button
                      onClick={() => {
                        setEmojiOpen((prev) => !prev);
                        setMediaPickerOpen(false);
                      }}
                      className={`${isMobileViewport ? "w-7 h-7 text-sm" : "w-9 h-9 text-lg"} border-2 border-ink bg-cloud text-ink cursor-pointer hover:bg-sunny transition-none shadow-neo-sm active:shadow-none active:translate-y-0.5`}
                      title="Add emoji">
                      🙂
                    </button>

                    {emojiOpen ? (
                      <div
                        className={`absolute overflow-y-auto bg-cloud border-4 border-ink shadow-neo z-50 ${isMobileViewport ? "bottom-9 w-[300px] max-h-[360px] p-2" : "bottom-11 w-[350px] max-h-[350px] p-3"}`}
                        style={{ left: "50%", transform: "translateX(-50%)" }}>
                        <EmojiPicker
                          onEmojiClick={(emojiData) =>
                            insertEmoji(emojiData.emoji)
                          }
                          width="100%"
                          height={isMobileViewport ? 300 : 320}
                          theme="light"
                          previewConfig={{ showPreview: false }}
                        />
                      </div>
                    ) : null}
                  </div>

                  <div
                    ref={mediaPickerRef}
                    style={{ position: "relative" }}>
                    <button
                      onClick={() => {
                        setMediaPickerOpen((prev) => !prev);
                        setEmojiOpen(false);
                      }}
                      className={`${
                        isMobileViewport
                          ? "h-6 px-1.5 text-[8px] font-pixel"
                          : "w-9 h-9 text-base"
                      } border-2 border-ink bg-cloud text-ink cursor-pointer hover:bg-sunny transition-none shadow-neo-sm active:shadow-none active:translate-y-0.5`}
                      title="Add sticker or GIF">
                      {isMobileViewport ? "GIF+" : "GIF"}
                    </button>

                    {mediaPickerOpen ? (
                    <div
                      className="bg-cloud border-4 border-ink shadow-neo overflow-hidden z-50"
                      style={{
                        position: isMobileViewport ? "absolute" : "fixed",
                        right: isMobileViewport ? 0 : 10,
                        bottom: isMobileViewport ? 34 : DRAWER_BOTTOM + 56,
                        width: isMobileViewport
                          ? "min(300px, calc(100vw - 20px))"
                          : 280,
                        maxWidth: "calc(100vw - 20px)",
                        maxHeight: isMobileViewport ? 360 : 300,
                      }}>
                        <div className="flex p-2 gap-2">
                          {[
                            ["love", "Love GIFs"],
                            ["sticker", "Stickers"],
                            ["gif", "GIFs"],
                          ].map(([tab, label]) => (
                            <button
                              key={tab}
                              onClick={() => setMediaTab(tab)}
                              className={`flex-1 border-2 border-ink py-1 px-2 font-pixel text-[8px] uppercase cursor-pointer transition-none ${
                                mediaTab === tab
                                  ? "bg-sunny text-ink shadow-neo-sm"
                                  : "bg-cloud text-ink/60 hover:bg-sky/20"
                              }`}>
                              {label}
                            </button>
                          ))}
                        </div>

                        <div className="px-2 pb-2">
                          <input
                            value={mediaSearch}
                            onChange={(e) => setMediaSearch(e.target.value)}
                            placeholder={
                              mediaTab === "sticker"
                                ? "Search stickers"
                                : mediaTab === "love"
                                  ? "Search love GIFs"
                                  : "Search GIFs"
                            }
                            className="w-full border-2 border-ink bg-cloud text-ink px-2 py-1 text-xs outline-none font-sans placeholder:text-ink/30"
                          />
                        </div>

                        <div className={`p-2 grid grid-cols-3 gap-2 overflow-y-auto ${isMobileViewport ? "max-h-[300px]" : "max-h-[240px]"}`}>
                          {mediaLoading ? (
                            <div className="col-span-full text-ink/50 font-pixel text-[8px] text-center py-3">
                              Loading from Giphy...
                            </div>
                          ) : null}

                          {!mediaLoading && mediaError ? (
                            <div className="col-span-full text-alert font-sans text-xs text-center pb-2">
                              {mediaError}
                            </div>
                          ) : null}

                          {!mediaLoading && mediaItems.length === 0 ? (
                            <div className="col-span-full text-ink/50 font-pixel text-[8px] text-center py-3">
                              No results found.
                            </div>
                          ) : null}

                          {!mediaLoading &&
                            mediaItems.map((item) => (
                              <button
                                key={item.id}
                                onClick={() =>
                                  selectMedia(
                                    mediaTab === "sticker" ? "sticker" : "gif",
                                    item,
                                  )
                                }
                                title={item.label}
                                className="border-2 border-ink bg-cloud cursor-pointer p-1 hover:bg-sunny transition-none">
                                <img
                                  src={item.url}
                                  alt={item.label}
                                  loading="lazy"
                                  style={{
                                    width: "100%",
                                    height: mediaTab === "sticker" ? 68 : 56,
                                    objectFit: "contain",
                                    display: "block",
                                  }}
                                />
                              </button>
                            ))}
                        </div>

                        <div className="px-2 pb-2">
                          <button
                            onClick={loadMoreMedia}
                            disabled={
                              mediaLoading ||
                              loadingMoreMedia ||
                              !mediaHasMoreByTab[mediaTab]
                            }
                            className={`w-full border-2 border-ink py-2 px-2 font-pixel text-[8px] uppercase transition-none ${
                              mediaLoading ||
                              loadingMoreMedia ||
                              !mediaHasMoreByTab[mediaTab]
                                ? "bg-cloud text-ink/30 cursor-not-allowed"
                                : "bg-action text-cloud cursor-pointer hover:-translate-y-0.5 shadow-neo-sm active:shadow-none active:translate-y-0.5"
                            }`}>
                            {loadingMoreMedia
                              ? "Loading more..."
                              : mediaHasMoreByTab[mediaTab]
                                ? "Load more"
                                : "No more results"}
                          </button>
                        </div>
                    </div>
                    ) : null}
                  </div>
                </div>

                <button
                  aria-label="Send message" onClick={send}
                  disabled={
                    sendingFile ||
                    (!text.trim() && !attachment && !selectedMedia)
                  }
                  className={`font-pixel uppercase border-4 border-ink transition-none ${
                    isMobileViewport
                      ? "w-8 h-8 p-0 min-w-0 flex items-center justify-center"
                      : "text-[10px] px-4 py-3 min-w-[80px]"
                  } ${
                    sendingFile
                      ? "bg-ink/20 text-ink/30 cursor-not-allowed"
                      : !text.trim() && !attachment && !selectedMedia
                        ? "bg-ink/20 text-ink/30 cursor-not-allowed"
                        : "bg-action text-cloud cursor-pointer shadow-neo hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none"
                  }`}>
                  {sendingFile ? (
                    isMobileViewport ? (
                      <span
                        aria-label="Sending"
                        className="inline-block w-3 h-3 border-2 border-ink border-t-transparent rounded-full animate-spin"
                      />
                    ) : (
                      "Sending..."
                    )
                  ) : isMobileViewport ? (
                    <Send size={12} />
                  ) : (
                    "Send"
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
