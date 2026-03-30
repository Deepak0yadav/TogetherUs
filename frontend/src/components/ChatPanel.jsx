import { useEffect, useRef, useState } from "react";
import EmojiPicker from "emoji-picker-react";
import {
  searchGiphyMedia,
  uploadChatMedia,
  getChatE2EEKeys,
  sendChatMessage,
} from "../api/client";
import { useAuthStore } from "../store/authStore";

const DRAWER_TOP = 48;
const DRAWER_BOTTOM = 88;
const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const ACCEPTED_FILE_TYPES = [
  "image/*",
  "video/*",
  "audio/*",
  ".pdf",
  ".txt",
  ".zip",
  ".doc",
  ".docx",
].join(",");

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
      console.warn("[chat] localStorage not available for peer key retrieval");
      return {};
    }
    const raw = localStorage.getItem(getPeerKeysStorageKey(userId, roomId));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch (err) {
    console.warn("[chat] failed to load peer keys:", err.message);
    return {};
  }
}

function saveStoredPeerKey(userId, roomId, peerUserId, publicKey) {
  if (!userId || !peerUserId || !publicKey) return;
  try {
    // Check if localStorage is available before saving
    if (!window.localStorage) {
      console.warn("[chat] localStorage not available for saving peer key");
      return;
    }
    const all = loadStoredPeerKeys(userId, roomId);
    all[String(peerUserId)] = publicKey;
    localStorage.setItem(
      getPeerKeysStorageKey(userId, roomId),
      JSON.stringify(all),
    );
  } catch (err) {
    console.warn("[chat] failed to save peer key:", err.message);
  }
}

async function loadStoredKeypair(userId) {
  if (!userId || !hasCryptoSupport()) return null;
  try {
    // Check if localStorage is available
    if (!window.localStorage) {
      console.warn("[chat] localStorage not available for keypair retrieval");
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

    console.log("[chat] successfully loaded stored keypair for user", {
      userId: userId.slice(0, 8),
    });
    return {
      publicKey: parsed.publicKey,
      privateKey,
    };
  } catch (err) {
    console.error("[chat] failed to load stored keypair:", err.message);
    return null;
  }
}

async function saveStoredKeypair(userId, privateKey, publicKey) {
  if (!userId || !privateKey || !publicKey || !hasCryptoSupport()) return;
  try {
    // Check if localStorage is available before saving
    if (!window.localStorage) {
      console.warn(
        "[chat] localStorage not available for keypair save - cannot persist keys",
      );
      return false;
    }

    // Test if localStorage write is actually possible (not Incognito/Safari Private)
    const testKey = `__e2ee_test_${Date.now()}__`;
    try {
      localStorage.setItem(testKey, "test");
      localStorage.removeItem(testKey);
    } catch (e) {
      console.warn(
        "[chat] localStorage write failed - browser may be in Incognito/Private mode",
        e.message,
      );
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
    console.log("[chat] successfully saved keypair for user", {
      userId: userId.slice(0, 8),
    });
    return true;
  } catch (err) {
    console.error("[chat] failed to save keypair:", err.message);
    return false;
  }
}

function renderAttachmentPreview(attachment) {
  if (!attachment) return null;

  if (attachment.kind === "image") {
    return (
      <img
        src={attachment.dataUrl}
        alt={attachment.name}
        style={{
          maxWidth: "100%",
          maxHeight: 220,
          borderRadius: 12,
          display: "block",
        }}
      />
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

  return (
    <a
      href={attachment.dataUrl}
      download={attachment.name}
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
      }}>
      <span style={{ fontSize: 20 }}>📎</span>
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
    </a>
  );
}

function renderMessageMedia(media) {
  if (!media?.url) return null;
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

export default function ChatPanel({
  socket,
  roomId,
  peerUserId = null,
  socketConnected = false,
  roomJoined = false,
  open,
  onClose,
}) {
  const selfUserId = useAuthStore((s) => s.user?.id);
  const selfUserName = useAuthStore(
    (s) => s.user?.name || s.user?.email?.split("@")[0] || "You",
  );
  const [messages, setMessages] = useState([]);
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
  const bottomRef = useRef(null);
  const inputRef = useRef(null);
  const fileInputRef = useRef(null);
  const emojiPickerRef = useRef(null);
  const mediaPickerRef = useRef(null);
  const e2eePrivateKeyRef = useRef(null);
  const e2eePublicKeyRef = useRef(null);
  const peerPublicKeysRef = useRef(new Map());
  const sharedKeysRef = useRef(new Map());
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
    setComposerError("");
    setE2eeStatus(currentPeerId ? "initializing" : "waiting");
  }, [peerUserId]);

  useEffect(() => {
    if (socketConnected && roomJoined) return;
    setMessages([]);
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
      console.log("[chat/e2ee] ensureE2EEKeys skipped: room not joined yet");
      return true;
    }
    console.log("[chat/e2ee] ensureE2EEKeys called", {
      selfUserId,
      socketConnected: socket?.connected,
      roomJoined,
    });
    if (!hasCryptoSupport()) {
      console.warn("[chat/e2ee] crypto unsupported");
      setE2eeStatus("unsupported");
      return false;
    }

    // ✅ CRITICAL FIX: Check if localStorage is available and working
    if (!window.localStorage) {
      console.error(
        "[chat] localStorage is not available - end-to-end encryption cannot be initialized",
      );
      setE2eeStatus("unsupported");
      return false;
    }

    if (!e2eePrivateKeyRef.current || !e2eePublicKeyRef.current) {
      const restored = await loadStoredKeypair(selfUserId);
      if (restored?.privateKey && restored?.publicKey) {
        e2eePrivateKeyRef.current = restored.privateKey;
        e2eePublicKeyRef.current = restored.publicKey;
        console.log("[chat] loaded existing keypair from storage");
      } else {
        console.log(
          "[chat] generating new ECDH P-256 keypair (first time or storage unavailable)",
        );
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
        if (!saved) {
          console.warn(
            "[chat] keypair could not be persisted - using session-only keys",
          );
        }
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
        const { keys } = await getChatE2EEKeys();
        const keyList = Array.isArray(keys) ? keys : [];
        console.log("[chat/e2ee] REST e2ee-keys response", {
          keysCount: keyList.length,
          peerIds: keyList.map((k) => k?.userId),
        });
        await processKeys(keyList);
        if (peerPublicKeysRef.current.size > 0) return true;
      } catch (err) {
        console.warn(
          "[chat/e2ee] REST e2ee-keys failed, trying socket",
          err?.message,
        );
      }

      // Fallback: socket ack (when REST fails or returns empty)
      if (socket?.connected) {
        return new Promise((resolve) => {
          const timeout = setTimeout(() => {
            setE2eeStatus("waiting");
            console.warn("[chat/e2ee] socket keys timeout, will retry");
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
      console.warn("[chat/e2ee] socket not connected or room not joined");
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
    const normalizedKey =
      typeof publicKey === "string" ? publicKey.trim() : "";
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
      console.warn("[chat] decryption: invalid peerId in message", {
        messageId: message.id,
        senderId,
        peerUserId: encrypted.peerUserId,
      });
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
        console.log(
          "[chat] decryption: imported sender public key from message",
          {
            messageId: message.id,
            senderId: senderId.slice(0, 8),
          },
        );
        if (sharedKey) setE2eeStatus("ready");
      } catch (err) {
        console.error("[chat] decryption: failed to import sender public key", {
          messageId: message.id,
          senderId: senderId.slice(0, 8),
          error: err.message,
        });
      }
    }

    if (!sharedKey) {
      console.warn("[chat] decryption: no shared key available", {
        messageId: message.id,
        peerId: peerId.slice(0, 8),
        e2eeStatus,
        publicKeysCount: peerPublicKeysRef.current.size,
      });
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
      if (senderId && senderId !== String(selfUserId) && encrypted?.senderPublicKey) {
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
        } catch (retryErr) {
          console.error("[chat] decryption retry with fresh sender key failed", {
            messageId: message.id,
            senderId: senderId.slice(0, 8),
            error: retryErr.message,
          });
        }
      }

      console.error("[chat] AES-GCM decryption failed - possible key mismatch", {
        messageId: message.id,
        peerId: peerId.slice(0, 8),
        error: err.message,
        e2eeStatus,
      });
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
      console.log("[chat/e2ee] received chat:e2ee:key event", {
        userId,
        hasPublicKey: Boolean(publicKey),
        selfUserId,
      });
      if (!userId || !publicKey || String(userId) === String(selfUserId))
        return;
      try {
        await importPeerPublicKey(userId, publicKey);
        setE2eeStatus("ready");
        console.log("[chat/e2ee] imported key from event, status=ready", {
          peerUserId: userId,
        });
      } catch (err) {
        console.warn("[chat/e2ee] failed to import key from event", {
          userId,
          err: err?.message,
        });
      }
    };

    const handler = (msg) => {
      decryptChatPayload(msg)
        .then((resolved) => {
          if (!active) return;
          setMessages((prev) => {
            const exists = prev.some((m) => m.id === resolved.id);
            if (exists)
              return prev.map((m) => (m.id === resolved.id ? resolved : m));
            const fromSelf = String(resolved.userId) === String(selfUserId);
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
          setMessages((prev) => {
            const exists = prev.some((m) => m.id === msg.id);
            if (exists) return prev.map((m) => (m.id === msg.id ? msg : m));
            const fromSelf = String(msg.userId) === String(selfUserId);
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

    const onChatError = ({ message } = {}) => {
      setComposerError(message || "Failed to send message.");
    };
    socket.on("chat:e2ee:key", onE2EEKey);
    socket.on("connect", onConnect);
    socket.on("chat:message", handler);
    socket.on("chat:error", onChatError);
    return () => {
      active = false;
      socket.off("connect", onConnect);
      socket.off("chat:e2ee:key", onE2EEKey);
      socket.off("chat:message", handler);
      socket.off("chat:error", onChatError);
    };
  }, [socket, socketConnected, roomJoined, roomId, open, selfUserId, peerUserId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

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

      currentUsers.forEach((user, userId) => {
        if (userId === String(selfUserId)) return;
        if (!previousUsers.has(userId)) {
          appendSystemMessage(`${user.name || "User"} has joined`);
        }
      });

      previousUsers.forEach((user, userId) => {
        if (userId === String(selfUserId)) return;
        if (!currentUsers.has(userId)) {
          appendSystemMessage(`${user.name || "User"} has left`);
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
      console.log("[chat/e2ee] retry: socket connected and room joined");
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
      console.warn("[chat/e2ee] send blocked: no peer keys", {
        peerCount: peerPublicKeysRef.current.size,
      });
      setComposerError("Waiting for partner secure connection...");
      setE2eeStatus("waiting");
      return;
    }

    let payloadAttachment = attachment;
    if (attachment?.file) {
      setSendingFile(true);
      try {
        const uploaded = await uploadChatMedia(attachment.file);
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
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      send();
    }
  }

  return (
    <div
      aria-hidden={!open}
      className="bg-cloud border-l-4 border-ink shadow-neo flex flex-col"
      style={{
        position: "fixed",
        top: DRAWER_TOP,
        right: 0,
        bottom: DRAWER_BOTTOM,
        width: "min(380px, calc(100vw - 24px))",
        zIndex: 900,
        transform: open ? "translateX(0)" : "translateX(100%)",
        opacity: open ? 1 : 0,
        pointerEvents: open ? "auto" : "none",
        transition:
          "transform 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease",
      }}>
      {/* Header */}
      <div className="px-5 py-4 border-b-4 border-ink flex items-center justify-between bg-sunny">
        <span className="font-pixel text-sm text-ink">
          Chat
        </span>
        <span
          className={`font-pixel text-[8px] px-2 py-1 border-2 border-ink ${
            e2eeStatus === "ready"
              ? "bg-grass text-ink"
              : "bg-cloud text-ink"
          }`}>
          {e2eeStatus === "ready"
            ? "🔒 E2EE"
            : e2eeStatus === "unsupported"
              ? "⚠️ NO E2EE"
              : "🔐 SYNCING..."}
        </span>
        <button
          onClick={onClose}
          className="bg-cloud border-2 border-ink text-ink cursor-pointer text-sm w-8 h-8 flex items-center justify-center hover:bg-alert hover:text-cloud transition-none shadow-neo-sm active:shadow-none active:translate-y-0.5">
          ✕
        </button>
      </div>

      {/* Messages area */}
      <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3 bg-sky/20">
        {messages.length === 0 && (
          <div className="m-auto text-center font-pixel text-[10px] text-ink/50 leading-relaxed px-4">
            No messages yet. Say hi!
          </div>
        )}

        {messages.map((m) => {
          const isSelf = String(m.userId) === String(selfUserId);
          return (
            <div
              key={m.id}
              className={`border-4 border-ink shadow-neo-sm px-4 py-3 max-w-[85%] ${
                isSelf
                  ? "bg-sunny self-end"
                  : "bg-cloud self-start"
              }`}>
              <div className="flex gap-2 items-baseline mb-1">
                <span className="font-pixel text-[9px] text-ink">
                  {m.userName}
                </span>
                <span className="font-pixel text-[8px] text-ink/40">
                  {new Date(m.ts).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
              {m.text ? (
                <div className="font-sans text-ink text-sm leading-relaxed break-words whitespace-pre-wrap"
                  style={{ marginBottom: m.attachment || m.media ? 10 : 0 }}>
                  {m.text}
                </div>
              ) : null}
              {m.media ? (
                <div style={{ marginBottom: m.attachment ? 10 : 0 }}>
                  {renderMessageMedia(m.media)}
                </div>
              ) : null}
              {m.attachment ? renderAttachmentPreview(m.attachment) : null}
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {/* Composer area */}
      <div className="p-4 border-t-4 border-ink bg-cloud">
        {attachment ? (
          <div className="mb-3 bg-sky/10 border-4 border-ink p-3">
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
                onClick={() => setAttachment(null)}
                className="bg-cloud border-2 border-ink text-ink cursor-pointer text-sm w-6 h-6 flex items-center justify-center hover:bg-alert hover:text-cloud transition-none">
                ✕
              </button>
            </div>
            {renderAttachmentPreview(attachment)}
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
            {renderMessageMedia(selectedMedia)}
          </div>
        ) : null}

        {composerError ? (
          <div className="bg-alert/15 border-2 border-alert text-alert font-sans text-xs mb-2 px-3 py-2">
            {composerError}
          </div>
        ) : null}

        <div style={{ position: "relative" }}>
          <div className="border-4 border-ink bg-cloud p-3">
            <textarea
              ref={inputRef}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                if (composerError) setComposerError("");
              }}
              onKeyDown={handleComposerKeyDown}
              onKeyUp={(e) => e.stopPropagation()}
              onKeyPress={(e) => e.stopPropagation()}
              placeholder="Type a message..."
              rows={2}
              className="w-full bg-transparent border-none text-ink text-sm leading-relaxed outline-none resize-none font-sans placeholder:text-ink/30"
            />

            <div className="flex items-center justify-between gap-3 mt-1">
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={ACCEPTED_FILE_TYPES}
                  onChange={handleFileChange}
                  style={{ display: "none" }}
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="w-9 h-9 border-2 border-ink bg-cloud text-ink cursor-pointer text-lg hover:bg-sunny transition-none shadow-neo-sm active:shadow-none active:translate-y-0.5"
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
                    className="w-9 h-9 border-2 border-ink bg-cloud text-ink cursor-pointer text-lg hover:bg-sunny transition-none shadow-neo-sm active:shadow-none active:translate-y-0.5"
                    title="Add emoji">
                    🙂
                  </button>

                  {emojiOpen ? (
                    <div
                      className="absolute bottom-11 w-[350px] max-h-[350px] overflow-y-auto bg-cloud border-4 border-ink shadow-neo p-3 z-50"
                      style={{ left: '50%', transform: 'translateX(-50%)' }}
                    >
                      <EmojiPicker onEmojiClick={(emojiData) => insertEmoji(emojiData.emoji)} width="100%" height={320} theme="light" previewConfig={{ showPreview: false }} />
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
                    className="w-9 h-9 border-2 border-ink bg-cloud text-ink cursor-pointer text-base hover:bg-sunny transition-none shadow-neo-sm active:shadow-none active:translate-y-0.5"
                    title="Add sticker or GIF">
                    GIF
                  </button>

                  {mediaPickerOpen ? (
                    <div
                      className="bg-cloud border-4 border-ink shadow-neo overflow-hidden z-50"
                      style={{
                        position: "fixed",
                        right: 10,
                        bottom: DRAWER_BOTTOM + 56,
                        width: 280,
                        maxWidth: "calc(100vw - 20px)",
                        maxHeight: 300,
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

                      <div className="p-2 grid grid-cols-3 gap-2 max-h-[240px] overflow-y-auto">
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
                onClick={send}
                disabled={sendingFile || (!text.trim() && !attachment && !selectedMedia)}
                className={`font-pixel text-[10px] uppercase border-4 border-ink px-4 py-3 min-w-[80px] transition-none ${
                  sendingFile
                    ? "bg-ink/20 text-ink/30 cursor-not-allowed"
                    : !text.trim() && !attachment && !selectedMedia
                      ? "bg-ink/20 text-ink/30 cursor-not-allowed"
                      : "bg-action text-cloud cursor-pointer shadow-neo hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none"
                }`}>
                {sendingFile ? "Sending..." : "Send"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

