import { useEffect, useRef, useState } from "react";
import {
  searchGiphyMedia,
  uploadChatMedia,
  getChatE2EEKeys,
  sendChatMessage,
} from "../api/client";
import { useAuthStore } from "../store/authStore";

const DRAWER_TOP = 48;
const DRAWER_BOTTOM = 88;
const CHAT_SESSION_PREFIX = "togetherus-chat-session";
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
const EMOJI_OPTIONS = [
  "😀",
  "😃",
  "😄",
  "😁",
  "😂",
  "🤣",
  "😊",
  "😉",
  "😋",
  "😎",
  "🤩",
  "😍",
  "😘",
  "😗",
  "😙",
  "😚",
  "🥹",
  "😇",
  "🙂",
  "🙃",
  "🤗",
  "🫶",
  "❤️",
  "💖",
  "💕",
  "💞",
  "💘",
  "💝",
  "🔥",
  "⭐",
  "✨",
  "🌟",
  "🎯",
  "💯",
  "🎉",
  "🎊",
  "🥳",
  "🙌",
  "👏",
  "🤝",
  "👍",
  "👌",
  "✌️",
  "🤞",
  "🙏",
  "💪",
  "👀",
  "🤔",
  "😮",
  "😯",
  "😲",
  "🤯",
  "😭",
  "😢",
  "🥲",
  "😅",
  "😴",
  "😌",
  "🤍",
  "🖤",
  "💙",
  "💚",
  "💛",
  "🧡",
  "💜",
  "🍀",
  "🌈",
  "☕",
  "🍫",
  "🍕",
  "🧋",
  "🎵",
  "🎮",
  "📚",
  "🚀",
];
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

const STICKER_OPTIONS = STICKER_EMOJIS.map((emoji, index) => ({
  id: `st-${index + 1}`,
  label: `Sticker ${index + 1}`,
  url: emojiToTwemojiUrl(emoji),
}));

const GIF_OPTIONS = [
  {
    id: "gif-1",
    label: "Happy Dance",
    url: "https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExdHgyZ2VvbnlyNXQ1cDc5MmszYXlnZzI2N3Q5bzQ5NjRhbDBjMmpuYiZlcD12MV9naWZzX3NlYXJjaCZjdD1n/3ohhwfAa9rbXaZe86c/giphy.gif",
  },
  {
    id: "gif-2",
    label: "Yay",
    url: "https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExYWh5bnNwN3AxeTR4NmJ6djQ3YmM3NW4zYjk2MWkyc2FzMzl4bHhlaiZlcD12MV9naWZzX3NlYXJjaCZjdD1n/l0MYt5jPR6QX5pnqM/giphy.gif",
  },
  {
    id: "gif-3",
    label: "Thumbs Up",
    url: "https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExN3V5b2Q2NDAyeXI2NDA2N3ZpbzhhMG8yaHJoejh4d2lxODQ2MzQzNiZlcD12MV9naWZzX3NlYXJjaCZjdD1n/xT9DPIlGnuHpr2yObu/giphy.gif",
  },
  {
    id: "gif-4",
    label: "LOL",
    url: "https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExYzlhN2NtbjMzdmh4Z2F5bHBxN2hzaGs2YjJidTE0N2N4eXJ4NzhhdyZlcD12MV9naWZzX3NlYXJjaCZjdD1n/fUYhyT9IjftxrxJXcE/giphy.gif",
  },
  {
    id: "gif-5",
    label: "Wow",
    url: "https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExZDNlY3Y4bzQ1aGF1bmN0NndhM2J2bDF2YjN0MzY5OGt6MTQwY2duYSZlcD12MV9naWZzX3NlYXJjaCZjdD1n/l3q2K5jinAlChoCLS/giphy.gif",
  },
  {
    id: "gif-6",
    label: "Love",
    url: "https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExYjJjN2U5N2V3aTJ0MDFhNjd0ZGhnZmRuYW5sdGw3a3F1NTQwdWQ4aCZlcD12MV9naWZzX3NlYXJjaCZjdD1n/26FLdmIp6wJr91JAI/giphy.gif",
  },
  {
    id: "gif-7",
    label: "Hug",
    url: "https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExMmEydTR5b3V5MXAxYWo0ODNqN3Q1aGk2cW4yOW5sb2k5M3NnZ2UxNSZlcD12MV9naWZzX3NlYXJjaCZjdD1n/od5H3PmEG5EVq/giphy.gif",
  },
  {
    id: "gif-8",
    label: "Applause",
    url: "https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExN2xteHh1MnBrd3V6N3h6eDVhYXowbTZhYWd6d3RjN2hsbm1ydnM4NyZlcD12MV9naWZzX3NlYXJjaCZjdD1n/l3q2XhfQ8oCkm1Ts4/giphy.gif",
  },
  {
    id: "gif-9",
    label: "Excited",
    url: "https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExM2NnY3ludjg4ZGQ2emI5d2M3ZjFlN2ltb2gzaDR2aDF0M3FsM2cwMCZlcD12MV9naWZzX3NlYXJjaCZjdD1n/3oz8xAFtqoOUUrsh7W/giphy.gif",
  },
  {
    id: "gif-10",
    label: "Thank You",
    url: "https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExajd1cTdqcWJ1cWFwbnlkOHV0M2h3bTV1YjN1OG4yc2h3bjN6N2R5aCZlcD12MV9naWZzX3NlYXJjaCZjdD1n/26gsjCZpPolPr3sBy/giphy.gif",
  },
  {
    id: "gif-11",
    label: "Celebration",
    url: "https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExbHJrYm5wa2Y2YWQ3dzQ5aXJqb2F0M3gwNjMzMXN4eDlmZGx6eW9jNSZlcD12MV9naWZzX3NlYXJjaCZjdD1n/5GoVLqeAOo6PK/giphy.gif",
  },
  {
    id: "gif-12",
    label: "Cute",
    url: "https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExejJ0Ym56aW9jN2l2b2x0a2wzaGF6OXV4djNud3Q0ZWhjZmt5MXN0aSZlcD12MV9naWZzX3NlYXJjaCZjdD1n/ICOgUNjpvO0PC/giphy.gif",
  },
];
const LOVE_GIF_OPTIONS = [
  {
    id: "love-1",
    label: "Heart Eyes",
    url: "https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExNnR2bnllOTI0N2R2a2MwcXQ4MHdrY2hoZXV6M3I4OHd3ZHQxMGxvNiZlcD12MV9naWZzX3NlYXJjaCZjdD1n/xTiTnMhJTwNHChdTZS/giphy.gif",
  },
  {
    id: "love-2",
    label: "Sending Love",
    url: "https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExM3U2dHJicGN3MjVhNmd6aTE4bzFlM2h2eWM5amF6YnY3aGx6cHI4dCZlcD12MV9naWZzX3NlYXJjaCZjdD1n/3oriO6qJiXajN0TyDu/giphy.gif",
  },
  {
    id: "love-3",
    label: "Love You",
    url: "https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExejdoNnpwbjV4c2NnNWJ3NnQ0NnVkdW8yNXB5Nzk4aWxscGQwejU0dCZlcD12MV9naWZzX3NlYXJjaCZjdD1n/e5nATuISYAZ4Q/giphy.gif",
  },
  {
    id: "love-4",
    label: "Kiss",
    url: "https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExOXl4Y3RoOHY5bzI2MHE2bmM2M2VxYTdkZjVlcXJwM2tvMDRuNGw4NSZlcD12MV9naWZzX3NlYXJjaCZjdD1n/l0HlBO7eyXzSZkJri/giphy.gif",
  },
  {
    id: "love-5",
    label: "Hearts",
    url: "https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExMTN0NTE0N2JidWdyM2Q2YXJxZnY2cm84ZnMyZ2Q5N3dyN2x2Y3R5dCZlcD12MV9naWZzX3NlYXJjaCZjdD1n/l4KhQo2MESJkc6QbS/giphy.gif",
  },
  {
    id: "love-6",
    label: "Blushing",
    url: "https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExdnh4Ym1nOHJjZzk2cDhlNmY1dWMxN3IxM2F4b3NzeW11ZzY3eGJ4YiZlcD12MV9naWZzX3NlYXJjaCZjdD1n/l0MYB8Ory7Hqefo9a/giphy.gif",
  },
  {
    id: "love-7",
    label: "Together",
    url: "https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExMzY5N3Q4d2V4dXRjZ3BnczN5ZGQ3N2N6cWg0MHZhcnM2cnZhNjNlaiZlcD12MV9naWZzX3NlYXJjaCZjdD1n/3orieKZ9ax8nsJnSs8/giphy.gif",
  },
  {
    id: "love-8",
    label: "Cute Love",
    url: "https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExd3kzdmM4N2N2ZXdweDdxM2QyM29mZzdiZW50Nmpjb3Noa2s5OGM3NyZlcD12MV9naWZzX3NlYXJjaCZjdD1n/10UUe8ZsLnaqwo/giphy.gif",
  },
  {
    id: "love-9",
    label: "Hugs",
    url: "https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExMGNweGp0M2I4aDc3cWNkM2JvcWlwY2xvZXNzeTRpN2ttZ2Y4a2FvdiZlcD12MV9naWZzX3NlYXJjaCZjdD1n/wnsgren9NtITS/giphy.gif",
  },
  {
    id: "love-10",
    label: "Forever",
    url: "https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExZG8ydDZiYzJ6YW9mN2M5N3R1Z2w3MnRtN3I3MWVxbDJoY2Y5M3VtMSZlcD12MV9naWZzX3NlYXJjaCZjdD1n/26FL4IAAT5URD9IWY/giphy.gif",
  },
  {
    id: "love-11",
    label: "Heart Rain",
    url: "https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExMDRlN2M1cmEzeG80MXBjYzI2bWJhcmJpd3N2M2N4eDVpbmJ4MXo3aSZlcD12MV9naWZzX3NlYXJjaCZjdD1n/WrbMkd0JovWrrgiBCS/giphy.gif",
  },
  {
    id: "love-12",
    label: "So Much Love",
    url: "https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExN2R1YWdwM3VzaTFhM3dkMHQzNWhhNm1oM3F6a3A2N2ptdWY0dW80eiZlcD12MV9naWZzX3NlYXJjaCZjdD1n/3o6Zt481isNVuQI1l6/giphy.gif",
  },
];

function getFallbackMediaByTab(tab) {
  if (tab === "sticker") return STICKER_OPTIONS;
  if (tab === "love") return LOVE_GIF_OPTIONS;
  return GIF_OPTIONS;
}

function getDefaultQueryByTab(tab) {
  if (tab === "sticker") return "emoji sticker pack";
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

function getChatSessionStorageKey(userId, roomId) {
  return `${CHAT_SESSION_PREFIX}:${String(userId || "anon")}:${String(roomId || "default")}`;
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

  useEffect(() => {
    if (!roomJoined || !socketConnected || !roomId || !selfUserId) return;
    try {
      const raw = sessionStorage.getItem(
        getChatSessionStorageKey(selfUserId, roomId),
      );
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        setMessages(parsed);
      }
    } catch (error) {
      console.warn("[chat] failed to restore session chat", error?.message || error);
    }
  }, [roomJoined, socketConnected, roomId, selfUserId]);

  useEffect(() => {
    if (!roomJoined || !socketConnected || !roomId || !selfUserId) return;
    try {
      sessionStorage.setItem(
        getChatSessionStorageKey(selfUserId, roomId),
        JSON.stringify(messages.slice(-100)),
      );
    } catch (error) {
      console.warn("[chat] failed to persist session chat", error?.message || error);
    }
  }, [messages, roomJoined, socketConnected, roomId, selfUserId]);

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
        return;
      }
    }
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
      style={{
        position: "fixed",
        top: DRAWER_TOP,
        right: 0,
        bottom: DRAWER_BOTTOM,
        width: "min(380px, calc(100vw - 24px))",
        background: "rgba(25, 27, 48, 0.97)",
        backdropFilter: "blur(18px)",
        WebkitBackdropFilter: "blur(18px)",
        borderLeft: "1px solid rgba(255,255,255,0.08)",
        display: "flex",
        flexDirection: "column",
        zIndex: 900,
        boxShadow: "-20px 0 40px rgba(0,0,0,0.28)",
        transform: open ? "translateX(0)" : "translateX(100%)",
        opacity: open ? 1 : 0,
        pointerEvents: open ? "auto" : "none",
        transition:
          "transform 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease",
      }}>
      <div
        style={{
          padding: "22px 24px 18px",
          borderBottom: "1px solid rgba(255,255,255,0.07)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}>
        <span
          style={{
            color: "#ffffff",
            fontWeight: 700,
            fontSize: 18,
            letterSpacing: "0.01em",
          }}>
          Chat
        </span>
        <span
          style={{
            color: e2eeStatus === "ready" ? "#4ade80" : "#fbbf24",
            fontSize: 11,
            marginLeft: 8,
          }}>
          {e2eeStatus === "ready"
            ? "🔒 End-to-end encrypted"
            : e2eeStatus === "unsupported"
              ? "⚠️ Secure chat unavailable"
              : "🔐 Securing chat..."}
        </span>
        <button
          onClick={onClose}
          style={{
            background: "transparent",
            border: "none",
            color: "#cbd5e1",
            cursor: "pointer",
            fontSize: 18,
            width: 32,
            height: 32,
            borderRadius: 8,
          }}>
          x
        </button>
      </div>

      <div
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "18px 18px 24px",
          display: "flex",
          flexDirection: "column",
          gap: 12,
        }}>
        {messages.length === 0 && (
          <div
            style={{
              margin: "auto 12px",
              textAlign: "center",
              color: "#7c859f",
              fontSize: 14,
              lineHeight: 1.6,
            }}>
            No messages yet. Say hi!
          </div>
        )}

        {messages.map((m) =>
          m.kind === "system" ? (
            <div
              key={m.id}
              style={{
                alignSelf: "center",
                maxWidth: "80%",
                background: "rgba(255,255,255,0.04)",
                border: "1px solid rgba(255,255,255,0.06)",
                borderRadius: 999,
                padding: "8px 14px",
                color: "#aeb7d4",
                fontSize: 12,
                lineHeight: 1.4,
                textAlign: "center",
              }}>
              {m.text}
            </div>
          ) : (
            <div
              key={m.id}
              style={{
                alignSelf: "stretch",
                background: "rgba(255,255,255,0.03)",
                border: "1px solid rgba(255,255,255,0.05)",
                borderRadius: 14,
                padding: "12px 14px",
              }}>
              <div
                style={{
                  display: "flex",
                  gap: 8,
                  alignItems: "baseline",
                  marginBottom: 4,
                }}>
                <span style={{ color: "#ffffff", fontWeight: 600, fontSize: 13 }}>
                  {m.userName}
                </span>
                <span style={{ color: "#7c859f", fontSize: 11 }}>
                  {new Date(m.ts).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
              {m.text ? (
                <div
                  style={{
                    color: "#dde3f1",
                    fontSize: 14,
                    lineHeight: 1.55,
                    marginBottom: m.attachment || m.media ? 10 : 0,
                    wordBreak: "break-word",
                    whiteSpace: "pre-wrap",
                  }}>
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
          ),
        )}
        <div ref={bottomRef} />
      </div>

      <div
        style={{
          padding: "16px",
          borderTop: "1px solid rgba(255,255,255,0.07)",
          background:
            "linear-gradient(180deg, rgba(25,27,48,0) 0%, rgba(25,27,48,0.92) 18%)",
        }}>
        {attachment ? (
          <div
            style={{
              marginBottom: 12,
              background: "rgba(255,255,255,0.04)",
              border: "1px solid rgba(255,255,255,0.08)",
              borderRadius: 14,
              padding: 12,
            }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                marginBottom: 10,
              }}>
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    color: "#fff",
                    fontSize: 13,
                    fontWeight: 600,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}>
                  {attachment.name}
                </div>
                <div style={{ color: "#98a3c7", fontSize: 12 }}>
                  {formatFileSize(attachment.size)}
                </div>
              </div>
              <button
                onClick={() => setAttachment(null)}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "#94a3b8",
                  cursor: "pointer",
                  fontSize: 16,
                }}>
                x
              </button>
            </div>
            {renderAttachmentPreview(attachment)}
          </div>
        ) : null}

        {selectedMedia ? (
          <div
            style={{
              marginBottom: 12,
              background: "rgba(255,255,255,0.04)",
              border: "1px solid rgba(255,255,255,0.08)",
              borderRadius: 14,
              padding: 12,
            }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                marginBottom: 10,
              }}>
              <div style={{ color: "#fff", fontSize: 13, fontWeight: 600 }}>
                {selectedMedia.kind === "gif" ? "GIF" : "Sticker"} selected
              </div>
              <button
                onClick={() => setSelectedMedia(null)}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "#94a3b8",
                  cursor: "pointer",
                  fontSize: 16,
                }}>
                x
              </button>
            </div>
            {renderMessageMedia(selectedMedia)}
          </div>
        ) : null}

        {composerError ? (
          <div style={{ color: "#fca5a5", fontSize: 12, marginBottom: 10 }}>
            {composerError}
          </div>
        ) : null}

        <div style={{ position: "relative" }}>
          <div
            style={{
              background: "rgba(255,255,255,0.04)",
              border: "1px solid rgba(255,255,255,0.1)",
              borderRadius: 18,
              padding: 12,
            }}>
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
              style={{
                width: "100%",
                background: "transparent",
                border: "none",
                color: "#e8e8f0",
                fontSize: 15,
                lineHeight: 1.5,
                outline: "none",
                resize: "none",
                fontFamily: "Inter, system-ui, sans-serif",
              }}
            />

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                marginTop: 6,
              }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={ACCEPTED_FILE_TYPES}
                  onChange={handleFileChange}
                  style={{ display: "none" }}
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 12,
                    border: "1px solid rgba(255,255,255,0.1)",
                    background: "rgba(255,255,255,0.05)",
                    color: "#fff",
                    cursor: "pointer",
                    fontSize: 18,
                  }}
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
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 12,
                      border: "1px solid rgba(255,255,255,0.1)",
                      background: "rgba(255,255,255,0.05)",
                      color: "#fff",
                      cursor: "pointer",
                      fontSize: 18,
                    }}
                    title="Add emoji">
                    🙂
                  </button>

                  {emojiOpen ? (
                    <div
                      style={{
                        position: "absolute",
                        left: 0,
                        bottom: 46,
                        width: 250,
                        maxHeight: 220,
                        overflowY: "auto",
                        background: "rgba(18, 20, 36, 0.98)",
                        border: "1px solid rgba(255,255,255,0.08)",
                        borderRadius: 16,
                        padding: 12,
                        display: "grid",
                        gridTemplateColumns: "repeat(7, 1fr)",
                        gap: 8,
                        boxShadow: "0 16px 32px rgba(0,0,0,0.35)",
                      }}>
                      {EMOJI_OPTIONS.map((emoji) => (
                        <button
                          key={emoji}
                          onClick={() => insertEmoji(emoji)}
                          style={{
                            width: 28,
                            height: 28,
                            border: "none",
                            background: "transparent",
                            cursor: "pointer",
                            fontSize: 20,
                          }}>
                          {emoji}
                        </button>
                      ))}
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
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 12,
                      border: "1px solid rgba(255,255,255,0.1)",
                      background: "rgba(255,255,255,0.05)",
                      color: "#fff",
                      cursor: "pointer",
                      fontSize: 16,
                    }}
                    title="Add sticker or GIF">
                    ✨
                  </button>

                  {mediaPickerOpen ? (
                    <div
                      style={{
                        position: "fixed",
                        right: 10,
                        bottom: DRAWER_BOTTOM + 56,
                        width: 280,
                        maxWidth: "calc(100vw - 20px)",
                        maxHeight: 300,
                        overflow: "hidden",
                        background: "rgba(18, 20, 36, 0.98)",
                        border: "1px solid rgba(255,255,255,0.08)",
                        borderRadius: 16,
                        boxShadow: "0 16px 32px rgba(0,0,0,0.35)",
                      }}>
                      <div style={{ display: "flex", padding: 8, gap: 8 }}>
                        <button
                          onClick={() => setMediaTab("love")}
                          style={{
                            flex: 1,
                            border: "1px solid rgba(255,255,255,0.12)",
                            background:
                              mediaTab === "love"
                                ? "rgba(124,58,237,0.35)"
                                : "rgba(255,255,255,0.04)",
                            color: "#fff",
                            borderRadius: 10,
                            padding: "6px 8px",
                            fontSize: 12,
                            cursor: "pointer",
                          }}>
                          Love GIFs
                        </button>
                        <button
                          onClick={() => setMediaTab("sticker")}
                          style={{
                            flex: 1,
                            border: "1px solid rgba(255,255,255,0.12)",
                            background:
                              mediaTab === "sticker"
                                ? "rgba(124,58,237,0.35)"
                                : "rgba(255,255,255,0.04)",
                            color: "#fff",
                            borderRadius: 10,
                            padding: "6px 8px",
                            fontSize: 11,
                            cursor: "pointer",
                          }}>
                          Stickers
                        </button>
                        <button
                          onClick={() => setMediaTab("gif")}
                          style={{
                            flex: 1,
                            border: "1px solid rgba(255,255,255,0.12)",
                            background:
                              mediaTab === "gif"
                                ? "rgba(124,58,237,0.35)"
                                : "rgba(255,255,255,0.04)",
                            color: "#fff",
                            borderRadius: 10,
                            padding: "6px 8px",
                            fontSize: 11,
                            cursor: "pointer",
                          }}>
                          GIFs
                        </button>
                      </div>

                      <div style={{ padding: "0 8px 8px" }}>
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
                          style={{
                            width: "100%",
                            border: "1px solid rgba(255,255,255,0.12)",
                            background: "rgba(255,255,255,0.04)",
                            color: "#fff",
                            borderRadius: 10,
                            padding: "8px 10px",
                            fontSize: 12,
                            outline: "none",
                          }}
                        />
                      </div>

                      <div
                        style={{
                          padding: 8,
                          display: "grid",
                          gridTemplateColumns: "repeat(3, 1fr)",
                          gap: 8,
                          maxHeight: 240,
                          overflowY: "auto",
                        }}>
                        {mediaLoading ? (
                          <div
                            style={{
                              gridColumn: "1 / -1",
                              color: "#9aa4c3",
                              fontSize: 12,
                              textAlign: "center",
                              padding: "12px 0",
                            }}>
                            Loading from Giphy...
                          </div>
                        ) : null}

                        {!mediaLoading && mediaError ? (
                          <div
                            style={{
                              gridColumn: "1 / -1",
                              color: "#fca5a5",
                              fontSize: 12,
                              textAlign: "center",
                              paddingBottom: 8,
                            }}>
                            {mediaError}
                          </div>
                        ) : null}

                        {!mediaLoading && mediaItems.length === 0 ? (
                          <div
                            style={{
                              gridColumn: "1 / -1",
                              color: "#9aa4c3",
                              fontSize: 12,
                              textAlign: "center",
                              padding: "12px 0",
                            }}>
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
                              style={{
                                border: "1px solid rgba(255,255,255,0.1)",
                                borderRadius: 10,
                                background: "rgba(255,255,255,0.03)",
                                cursor: "pointer",
                                padding: 4,
                              }}>
                              <img
                                src={item.url}
                                alt={item.label}
                                loading="lazy"
                                style={{
                                  width: "100%",
                                  height: mediaTab === "sticker" ? 68 : 56,
                                  objectFit: "contain",
                                  borderRadius: 8,
                                  display: "block",
                                }}
                              />
                            </button>
                          ))}
                      </div>

                      <div style={{ padding: "0 8px 8px" }}>
                        <button
                          onClick={loadMoreMedia}
                          disabled={
                            mediaLoading ||
                            loadingMoreMedia ||
                            !mediaHasMoreByTab[mediaTab]
                          }
                          style={{
                            width: "100%",
                            border: "1px solid rgba(255,255,255,0.12)",
                            background: "rgba(255,255,255,0.06)",
                            color: "#fff",
                            borderRadius: 10,
                            padding: "8px 10px",
                            fontSize: 12,
                            cursor:
                              mediaLoading ||
                              loadingMoreMedia ||
                              !mediaHasMoreByTab[mediaTab]
                                ? "not-allowed"
                                : "pointer",
                            opacity:
                              mediaLoading ||
                              loadingMoreMedia ||
                              !mediaHasMoreByTab[mediaTab]
                                ? 0.6
                                : 1,
                          }}>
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
                disabled={!text.trim() && !attachment && !selectedMedia}
                style={{
                  background:
                    !text.trim() && !attachment && !selectedMedia
                      ? "rgba(124,58,237,0.35)"
                      : "linear-gradient(135deg, #7c3aed, #6d28d9)",
                  border: "none",
                  borderRadius: 14,
                  padding: "12px 18px",
                  color: "#fff",
                  fontWeight: 700,
                  cursor:
                    !text.trim() && !attachment && !selectedMedia
                      ? "not-allowed"
                      : "pointer",
                  fontSize: 14,
                  minWidth: 82,
                }}>
                Send
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

