import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, ChevronDown, DoorOpen, MessageCircle, MoreHorizontal, RefreshCw, Send } from "lucide-react";
import { api } from "../api/client";
import { Modal, Safety } from "./DiscoveryDialogs";
import DiscoveryPhotos from "./DiscoveryPhotos";
import "./MatchChats.css";

function time(value) {
  const date = new Date(value);
  return date.toDateString() === new Date().toDateString()
    ? date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : date.toLocaleDateString([], { day: "numeric", month: "short" });
}

function Portrait({ profile }) {
  return (
    <div className="chat-portrait">
      <DiscoveryPhotos key={profile.user_id} profile={profile} thumbnail />
    </div>
  );
}

function ChatList({ chats, peer, refresh }) {
  return (
    <section className={"conversation-list " + (peer ? "hidden md:flex" : "flex")}>
      <div className="chat-heading bg-sunny">
        <MessageCircle fill="white" size={24} />
        <h1 className="font-pixel text-sm flex-1">Chats</h1>
        <button className="deck-button bg-white" onClick={refresh} aria-label="Refresh chats">
          <RefreshCw size={18} />
        </button>
      </div>
      <div className="overflow-y-auto">
        {chats.map(chat => (
          <Link key={chat.user_id} to={"/chats?with=" + chat.user_id}
            aria-current={peer === chat.user_id ? "page" : undefined}
            className="chat-row flex items-center gap-3 text-ink no-underline hover:bg-yellow-100">
            <Portrait profile={chat} />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 justify-between">
                <strong className="truncate">{chat.display_name}</strong>
                <time className="shrink-0 text-xs">{time(chat.updatedAt)}</time>
              </div>
              <div className="flex gap-1 items-center justify-between">
                <span className={"text-sm truncate " + (chat.unread ? "font-bold" : "")}>
                  {chat.preview ? (chat.mine ? "You: " : "") + chat.preview : "Say hello"}
                </span>
                {chat.unread > 0 && (
                  <span className="text-xs font-bold rounded-full bg-black text-white px-1.5 py-0.5" aria-label={chat.unread + " unread"}>
                    {chat.unread}
                  </span>
                )}
              </div>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}

// Live refreshes overlap the latest page. Preserve previously loaded history
// unless the client missed an entire page while offline.
function mergeRecent(previous, page) {
  if (!previous || !page.messages.length) return page;
  const start = previous.messages.findIndex(message => message.id === page.messages[0].id);
  if (start < 0) return page;
  return {
    ...page,
    messages: [...previous.messages.slice(0, start), ...page.messages],
    hasOlder: previous.hasOlder,
  };
}

function RoomInvitation({ chat, history, refresh }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { invitation, roomId } = history;

  function enter(id) {
    navigate("/room", { state: {
      autoJoin: true, matchRoom: { id, peer: chat.user_id, name: chat.display_name },
    } });
  }

  async function respond(action) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await api.post("/discovery/chats/" + chat.user_id + "/room-invite",
        { action, inviteId: invitation?.id });
      if (result.roomId) enter(result.roomId);
    } catch (err) {
      setError(err.message || "Could not update this invitation.");
    } finally {
      refresh();
      setBusy(false);
    }
  }

  return (
    <div className="room-invite">
      <div className="flex items-center flex-wrap gap-2">
        <DoorOpen size={20} aria-hidden="true" />
        {roomId ? (
          <>
            <span className="flex-1">Private room ready</span>
            <button className="deck-button bg-sunny px-3" onClick={() => enter(roomId)}>Enter room</button>
          </>
        ) : invitation ? (
          <>
            <div className="flex-1 min-w-[100px]">
              <p>{invitation.mine ? "Invitation sent" : "Room invite"}</p>
              <p className="text-xs font-normal">Expires {time(invitation.expiresAt)}</p>
            </div>
            {invitation.mine ? (
              <button className="deck-button bg-white px-2" disabled={busy} onClick={() => respond("cancel")}>Cancel invite</button>
            ) : (
              <>
                <button className="underline text-xs" disabled={busy} onClick={() => respond("decline")}>Decline</button>
                <button className="deck-button bg-sunny px-2" disabled={busy} onClick={() => respond("accept")}>Accept</button>
              </>
            )}
          </>
        ) : (
          <button className="underline underline-offset-2 py-1" disabled={busy} onClick={() => respond("invite")}>
            Invite to private room
          </button>
        )}
      </div>
      {error && <p role="alert" className="text-red-800 mt-1">{error}</p>}
    </div>
  );
}

function Conversation({ chat, revision, refresh }) {
  const path = "/discovery/chats/" + chat.user_id;
  const [history, setHistory] = useState(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [older, setOlder] = useState(false);
  const [atBottom, setAtBottom] = useState(true);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState(false);
  const [safety, setSafety] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const scroll = useRef(null);
  const previousHeight = useRef(null);
  const lastRead = useRef(null);
  const input = useRef(null);
  const messages = history?.messages || [];
  const latestReceived = messages.findLast(message => !message.mine)?.id;

  useEffect(() => {
    let active = true;
    api.get(path + "/messages")
      .then(page => {
        if (!active) return;
        setHistory(previous => mergeRecent(previous, page));
        setLoadError(false);
        setUnavailable(false);
      })
      .catch(err => {
        if (!active) return;
        if (err.status === 404) setUnavailable(true);
        else setLoadError(true);
      });
    return () => { active = false; };
  }, [path, revision]);

  useLayoutEffect(() => {
    const node = scroll.current;
    if (!node) return;
    if (previousHeight.current !== null) {
      node.scrollTop += node.scrollHeight - previousHeight.current;
      previousHeight.current = null;
    } else if (atBottom) node.scrollTop = node.scrollHeight;
  }, [history, atBottom]);

  useEffect(() => {
    if (!chat.unread || !atBottom || !latestReceived || unavailable || safety ||
        document.hidden || lastRead.current === latestReceived) return;
    lastRead.current = latestReceived;
    api.post(path + "/read", { through: latestReceived })
      .then(refresh)
      .catch(() => { lastRead.current = null; });
  }, [chat.unread, atBottom, latestReceived, path, refresh, revision, unavailable, safety]);

  async function loadOlder() {
    if (older || !messages.length) return;
    setOlder(true);
    setError("");
    const first = messages[0].id;
    try {
      const page = await api.get(path + "/messages?before=" + first);
      if (!scroll.current) return;
      previousHeight.current = scroll.current.scrollHeight;
      setHistory(current => current.messages[0]?.id === first
        ? { ...current, messages: [...page.messages, ...current.messages], hasOlder: page.hasOlder } : current);
    } catch (err) {
      if (err.status === 404) setUnavailable(true);
      else setError("Could not load earlier messages.");
    } finally {
      setOlder(false);
    }
  }

  async function send(event) {
    event.preventDefault();
    if (!draft.trim() || sending) return;
    setSending(true);
    setError("");
    try {
      await api.post(path + "/messages", { body: draft });
      setDraft("");
      setAtBottom(true);
      refresh();
      input.current?.focus();
    } catch (err) {
      if (err.status === 404) setUnavailable(true);
      else setError("Could not confirm delivery. Check the conversation before sending again.");
    } finally {
      setSending(false);
    }
  }

  async function protect(action, reason) {
    setSending(true);
    setError("");
    try {
      await api.post("/discovery/" + chat.user_id + "/actions", { action, reason });
      setSafety(false);
      setUnavailable(true);
      refresh();
    } catch {
      setError("Could not save this action. Please try again.");
    } finally {
      setSending(false);
    }
  }

  if (unavailable) return <Unavailable />;
  return (
    <section className="chat-thread" aria-label={"Chat with " + chat.display_name}>
      <div className="chat-heading bg-[#ffb7d4]">
        <Link className="md:hidden text-ink" aria-label="Back to chats" to="/chats"><ArrowLeft /></Link>
        <Portrait profile={chat} />
        <h2 className="font-bold truncate flex-1">{chat.display_name}</h2>
        <button className="deck-button bg-white" disabled={sending} aria-label="Block or report"
          onClick={() => { setError(""); setSafety(true); }}><MoreHorizontal /></button>
      </div>
      {history && <RoomInvitation key={history.invitation?.id || history.roomId || "idle"}
        chat={chat} history={history} refresh={refresh} />}
      {loadError && <button className="p-2 font-bold underline" onClick={refresh}>Could not update chat. Retry</button>}
      <div className="chat-history" role="log" aria-label="Messages" ref={scroll}
        onScroll={event => {
          const node = event.currentTarget;
          setAtBottom(node.scrollHeight - node.scrollTop - node.clientHeight < 28);
        }}>
        {!history && !loadError && <p className="text-center">Loading messages...</p>}
        {history?.hasOlder && (
          <button className="deck-button bg-white mx-auto px-3" disabled={older} onClick={loadOlder}>
            {older ? "Loading..." : "Earlier messages"}
          </button>
        )}
        {history && !messages.length && (
          <div className="m-auto text-center grid gap-3 justify-items-center break-words max-w-full">
            <Portrait profile={chat} />
            <strong>You matched with {chat.display_name}!</strong>
            <p className="text-sm">Say hello to start your conversation.</p>
          </div>
        )}
        {messages.map(message => (
          <div key={message.id} className={"chat-bubble " + (message.mine ? "self-end bg-[#ffcee2]" : "self-start bg-white")}>
            <span className="sr-only">{message.mine ? "You" : chat.display_name}</span>
            <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{message.body}</p>
            <time dateTime={message.createdAt} className="text-[11px] block text-right mt-1" title={new Date(message.createdAt).toLocaleString()}>
              {time(message.createdAt)}
            </time>
          </div>
        ))}
      </div>
      {!atBottom && (
        <button className="flex gap-1 text-sm font-bold self-center items-center py-1" onClick={() => setAtBottom(true)}>
          Latest messages <ChevronDown size={16} />
        </button>
      )}
      {error && !safety && <p role="alert" className="p-2 text-red-800">{error}</p>}
      <form onSubmit={send} className="flex items-center p-3 gap-2 border-t-[3px] border-black bg-white">
        <textarea ref={input} className="min-w-0 flex-1 border-2 border-black p-2 resize-none" rows={1}
          maxLength={2000} value={draft} readOnly={sending} onChange={event => setDraft(event.target.value)}
          placeholder="Write a message" aria-label="Message" onKeyDown={event => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              event.currentTarget.form.requestSubmit();
            }
          }} />
        <button aria-label="Send message" disabled={!draft.trim() || sending}
          className="deck-button bg-sunny px-3"><Send size={18} /></button>
      </form>
      {safety && (
        <Modal title="Block or report" close={() => setSafety(false)}>
          <Safety profile={chat} act={protect} busy={sending} />
          {error && <p role="alert" className="p-3 text-red-800">{error}</p>}
        </Modal>
      )}
    </section>
  );
}

function Unavailable() {
  return (
    <div className="m-auto text-center p-6">
      <p className="font-bold mb-3">This conversation is unavailable.</p>
      <Link className="underline" to="/chats">Back to chats</Link>
    </div>
  );
}

export default function MatchChats({ chats, error, revision, refresh }) {
  const [params] = useSearchParams();
  const peer = params.get("with");
  const current = chats?.find(chat => chat.user_id === peer);
  if (!chats && !error) return <p role="status">Loading chats...</p>;
  if (!chats || (!peer && !chats.length)) {
    return (
      <section className="bg-[#fff9e6] w-full max-w-md border-4 border-black shadow-neo p-7 grid justify-items-center gap-5 text-center">
        <MessageCircle size={40} fill="#ff9ec6" />
        <h1 className="font-pixel text-base">Chats</h1>
        {error ? <button className="underline" onClick={refresh}>Could not load chats. Retry</button> : (
          <>
            <p>Your matches appear here when you both have Discover enabled.</p>
            <Link className="deck-button bg-sunny px-4 text-ink no-underline" to="/discover">Open Discover</Link>
          </>
        )}
      </section>
    );
  }
  return (
    <div className="match-chats bg-[#fff9e6] border-4 border-black shadow-neo">
      <ChatList chats={chats} peer={peer} refresh={refresh} />
      {current ? <Conversation key={peer} chat={current} revision={revision} refresh={refresh} /> :
        peer ? <Unavailable /> : (
          <div className="hidden md:grid gap-4 justify-items-center text-center m-auto p-8">
            <MessageCircle size={48} fill="#ff9ec6" />
            <strong>Choose a match to start chatting</strong>
          </div>
        )}
    </div>
  );
}
