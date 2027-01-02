import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { joinCouple } from "../api/client";
import { useAuthStore } from "../store/authStore";
import { trackEvent } from "../lib/analytics";

const PENDING_INVITE_KEY = "togetherus-pending-invite";

export default function InviteRedirect() {
  const { inviteCode } = useParams();
  const navigate = useNavigate();
  const userId = useAuthStore((s) => s.user?.id);
  const signedIn = useAuthStore((s) => Boolean(s.token));
  const [error, setError] = useState("");

  useEffect(() => {
    if (!inviteCode) {
      navigate("/", { replace: true });
      return;
    }
    trackEvent({
      category: "invite",
      action: "invite_link_opened",
      label: "redirect",
    });

    if (!userId || !signedIn) {
      try {
        sessionStorage.setItem(PENDING_INVITE_KEY, inviteCode);
      } catch {}
      trackEvent({
        category: "invite",
        action: "invite_requires_login",
      });
      navigate("/login", {
        replace: true,
        state: { from: `/invite/${inviteCode}` },
      });
      return;
    }

    let cancelled = false;

    async function acceptInvite() {
      try {
        await joinCouple(inviteCode);
        trackEvent({
          category: "invite",
          action: "invite_join_success",
          label: "redirect",
        });
        try {
          sessionStorage.removeItem(PENDING_INVITE_KEY);
        } catch {}
        if (!cancelled) navigate("/room", { replace: true, state: { autoJoin: true } });
      } catch (joinError) {
        if (!cancelled) {
          try { sessionStorage.removeItem(PENDING_INVITE_KEY); } catch {}
          setError(joinError?.message || "Failed to join room from invite link.");
        }
      }
    }

    acceptInvite();

    return () => {
      cancelled = true;
    };
  }, [inviteCode, navigate, signedIn, userId]);

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#0F0C20",
        color: "#fff",
        padding: 24,
        textAlign: "center",
      }}>
      <div>
        <div style={{ fontSize: 20, fontWeight: 700, marginBottom: 12 }}>
          {error ? "Unable to join" : "Joining room..."}
        </div>
        <div style={{ color: "#9ca3af", fontSize: 14 }}>
          {error || "Please wait while we open your TogetherUs invite."}
        </div>
        {error && <button className="mt-4 underline" onClick={() => navigate("/home", { replace: true })}>Back to Home</button>}
      </div>
    </div>
  );
}
