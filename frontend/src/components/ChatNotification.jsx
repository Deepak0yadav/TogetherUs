import { useEffect, useState } from "react";

export default function ChatNotification({ notifications, onDismiss, onNotificationClick }) {
  return (
    <div
      style={{
        position: "fixed",
        top: 76,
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

  const senderName = String(notif.userName || "Partner");
  const notificationText = `${senderName} sent a message`;

  return (
    <div
      onClick={onClick}
      style={{
        pointerEvents: "auto",
        marginTop: 8,
        background: "#ffffff",
        border: "1px solid #eadde1",
        borderRadius: 18,
        padding: "7px 10px",
        boxShadow: "0 6px 18px #40122222",
        animation: isLeaving
          ? "slideUp 0.3s ease-out forwards"
          : "slideDown 0.3s ease-out forwards",
        minWidth: 160,
        maxWidth: 240,
        cursor: "pointer",
        transition: "all 0.2s ease",
        fontFamily: "'Space Grotesk', system-ui, sans-serif",
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.background = "#f5f5f5";
        e.currentTarget.style.boxShadow = "0 8px 22px #40122233";
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = "#ffffff";
        e.currentTarget.style.boxShadow = "0 6px 18px #40122222";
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
          color: "#000000",
          fontWeight: 700,
          fontSize: 8,
          lineHeight: 1.4,
          wordBreak: "break-word",
        }}>
        {notificationText}
      </div>
    </div>
  );
}

