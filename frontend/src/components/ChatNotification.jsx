import { useEffect, useState } from "react";

export default function ChatNotification({ notifications, onDismiss, onNotificationClick }) {
  return (
    <div
      style={{
        position: "fixed",
        top: 60,
        right: 20,
        zIndex: 1000,
        pointerEvents: "none",
      }}>
      {notifications.map((notif) => (
        <NotificationItem
          key={notif.id}
          notif={notif}
          onDismiss={() => onDismiss(notif.id)}
          onClick={() => {
            onNotificationClick?.();
            onDismiss(notif.id);
          }}
        />
      ))}
    </div>
  );
}

function NotificationItem({ notif, onDismiss, onClick }) {
  const [isLeaving, setIsLeaving] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setIsLeaving(true);
      setTimeout(onDismiss, 300);
    }, 3500);
    return () => clearTimeout(timer);
  }, [onDismiss]);

  const truncatedText = notif.text
    ? notif.text.slice(0, 40) + (notif.text.length > 40 ? "..." : "")
    : "[Sent an attachment]";

  return (
    <div
      onClick={onClick}
      style={{
        pointerEvents: "auto",
        marginTop: 10,
        background: "rgba(139, 92, 246, 0.9)",
        border: "1px solid rgba(168, 85, 247, 0.6)",
        borderRadius: 12,
        padding: "10px 14px",
        boxShadow: "0 8px 24px rgba(0, 0, 0, 0.4)",
        animation: isLeaving
          ? "slideUp 0.3s ease-out forwards"
          : "slideDown 0.3s ease-out forwards",
        minWidth: 200,
        maxWidth: 280,
        cursor: "pointer",
        transition: "all 0.2s ease",
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.background = "rgba(139, 92, 246, 1)";
        e.currentTarget.style.boxShadow = "0 8px 32px rgba(139, 92, 246, 0.6)";
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = "rgba(139, 92, 246, 0.9)";
        e.currentTarget.style.boxShadow = "0 8px 24px rgba(0, 0, 0, 0.4)";
      }}>
      <style>{`
        @keyframes slideDown {
          from {
            opacity: 0;
            transform: translateX(20px);
          }
          to {
            opacity: 1;
            transform: translateX(0);
          }
        }
        @keyframes slideUp {
          from {
            opacity: 1;
            transform: translateX(0);
          }
          to {
            opacity: 0;
            transform: translateX(20px);
          }
        }
      `}</style>

      <div
        style={{
          display: "flex",
          alignItems: "flex-start",
          gap: 8,
        }}>
        <div
          style={{
            fontSize: 16,
            flexShrink: 0,
          }}>
          💬
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              color: "#e9d5ff",
              fontWeight: 700,
              fontSize: 12,
              marginBottom: 2,
            }}>
            {notif.userName}
          </div>
          <div
            style={{
              color: "#f3e8ff",
              fontSize: 11,
              lineHeight: 1.3,
              wordBreak: "break-word",
            }}>
            {truncatedText}
          </div>
        </div>
      </div>
    </div>
  );
}
