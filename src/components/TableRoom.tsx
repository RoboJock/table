"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { formatActivityTime } from "../lib/activity";
import { canDeleteChat, CHAT_REACTIONS, linkify } from "../lib/chat";
import { MAX_FILE_BYTES } from "../lib/files";
import { mayInvite } from "../lib/friends";
import { canSendNotice, joinPolicyLabel, MAX_SEATS, seatsRemaining, sortMembers } from "../lib/tables";
import type {
  ActivityDoc,
  ChatMessage,
  FriendDoc,
  JoinPolicy,
  MemberDoc,
  NoticeDoc,
  PresenceDoc,
  TableDoc,
} from "../lib/types";
import { useTableApp } from "./AppShell";
import { Fold } from "./Fold";
import { SeatMap, seatPlaces } from "./SeatMap";

type SidePanel = "seat" | "notices" | "activity" | "code" | "settings";

export function TableRoom() {
  const params = useSearchParams();
  const tableId = params.get("id") ?? "";
  const { backend, user, ready } = useTableApp();
  const router = useRouter();
  const [table, setTable] = useState<TableDoc | null>(null);
  const [members, setMembers] = useState<MemberDoc[]>([]);
  const [notices, setNotices] = useState<NoticeDoc[]>([]);
  const [activity, setActivity] = useState<ActivityDoc[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatDraft, setChatDraft] = useState("");
  const [chatFile, setChatFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const chatBoxRef = useRef<HTMLElement>(null);
  const [showJoinCode, setShowJoinCode] = useState(false);
  const [presence, setPresence] = useState<PresenceDoc[]>([]);
  const [me, setMe] = useState<MemberDoc | null>(null);
  const [rename, setRename] = useState("");
  const [seatLimit, setSeatLimit] = useState("4");
  const [joinPolicy, setJoinPolicy] = useState<JoinPolicy>("inviteOnly");
  const [welcomeDraft, setWelcomeDraft] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [seatNote, setSeatNote] = useState("");
  const [email, setEmail] = useState("");
  const [noticesMuted, setNoticesMuted] = useState(false);
  const [pingMoves, setPingMoves] = useState(true);
  const [showWelcome, setShowWelcome] = useState(false);
  const [reply, setReply] = useState<ChatMessage | null>(null);
  const [noticeSubject, setNoticeSubject] = useState("");
  const [noticeBody, setNoticeBody] = useState("");
  const [message, setMessage] = useState("");
  const [live, setLive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [panel, setPanel] = useState<SidePanel>("activity");
  const [sideCollapsed, setSideCollapsed] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [friendList, setFriendList] = useState<FriendDoc[]>([]);
  const [selectedUid, setSelectedUid] = useState<string | null>(null);

  useEffect(() => {
    if (window.localStorage.getItem("round-join-code") === "shown") setShowJoinCode(true);
    const box = chatBoxRef.current;
    if (!box) return;
    const saved = window.localStorage.getItem("round-chat-layout");
    if (saved) restoreChatSize(box, saved);
    const observer = new ResizeObserver(() => {
      window.localStorage.setItem("round-chat-layout", chatSizeValue(box));
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, [table?.id]);

  useEffect(() => {
    if (!ready || !user || !tableId) return;
    setMessage("");
    setLive(false);
    let seeded = false;
    const unsub = backend.subscribeTableRoom(tableId, (snapshot, error) => {
      if (error || !snapshot) {
        setTable(null);
        setMembers([]);
        setNotices([]);
        setActivity([]);
        setMessages([]);
        setPresence([]);
        setMe(null);
        setLive(false);
        setMessage(error?.message || "Couldn't open this table.");
        return;
      }
      setTable(snapshot.table);
      setMembers(snapshot.members);
      setNotices(snapshot.notices);
      setActivity(snapshot.activity);
      setMessages(snapshot.messages);
      setPresence(snapshot.presence);
      setMe(snapshot.me);
      if (!seeded) {
        seeded = true;
        setRename(snapshot.table.name);
        setSeatLimit(String(snapshot.table.seatLimit));
        setJoinPolicy(snapshot.table.joinPolicy);
        setWelcomeDraft(snapshot.table.welcome);
        setDisplayName(snapshot.me.displayName);
        setSeatNote(snapshot.me.seatNote);
        setEmail(snapshot.me.email || user.email || "");
        setNoticesMuted(snapshot.me.noticesMuted);
        setPingMoves(snapshot.me.pingMoves !== false);
        setShowWelcome(Boolean(snapshot.table.welcome.trim()));
      }
      setLive(true);
    });
    return () => {
      unsub();
    };
  }, [backend, ready, user, tableId]);

  const presenceNames = useRef<Map<string, string>>(new Map());
  const seenPresence = useRef<Set<string> | null>(null);

  useEffect(() => {
    seenPresence.current = null;
    presenceNames.current = new Map();
  }, [tableId]);

  useEffect(() => {
    if (!table || table.id !== tableId) return;
    for (const person of presence) presenceNames.current.set(person.uid, person.displayName);
    const now = new Set(presence.map((person) => person.uid));
    if (seenPresence.current === null) {
      seenPresence.current = now;
      return;
    }
    const previous = seenPresence.current;
    seenPresence.current = now;
    if (!me || me.pingMoves === false) return;
    const lines: string[] = [];
    for (const uid of now) {
      if (!previous.has(uid) && uid !== me.uid) {
        lines.push(`${presenceNames.current.get(uid) || "Someone"} is here.`);
      }
    }
    for (const uid of previous) {
      if (!now.has(uid) && uid !== me.uid) {
        lines.push(`${presenceNames.current.get(uid) || "Someone"} left.`);
      }
    }
    if (!lines.length) return;
    const text = lines.join(" ");
    setMessage(text);
    if (typeof Notification !== "undefined" && Notification.permission === "granted") {
      try {
        new Notification("Round", { body: text });
      } catch {
        // The page still shows the line if the browser blocks the notice.
      }
    }
  }, [presence, me, table, tableId]);

  useEffect(() => {
    if (!selectedUid) return;
    const detail = document.querySelector(".seat-detail");
    if (detail instanceof HTMLElement) detail.scrollIntoView({ block: "nearest" });
  }, [selectedUid]);

  if (!tableId) {
    return (
      <section className="panel">
        <p className="status">Pick a table from home.</p>
        <Link href="/">Back</Link>
      </section>
    );
  }

  if (!ready) return <p className="status">Loading…</p>;

  if (!user) {
    return (
      <section className="panel stack">
        <h2>Sign in</h2>
        <p className="muted">Sign in to open this table.</p>
        <Link className="button" href="/login?mode=signin">
          Sign in
        </Link>
      </section>
    );
  }

  if (!table || !me) {
    return (
      <section className="panel stack">
        <h2>Table</h2>
        <p className="status" role="status">
          {message || "Opening…"}
        </p>
        <Link href="/">Back to your tables</Link>
      </section>
    );
  }

  async function run(action: () => Promise<void>, ok: string) {
    setBusy(true);
    setMessage("");
    try {
      await action();
      setMessage(ok);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "That didn't work.");
    } finally {
      setBusy(false);
    }
  }

  function togglePanel(next: SidePanel) {
    setPanel(next);
    setSideCollapsed(false);
  }

  function changeSeats(next: number) {
    if (!table || next === table.seatLimit) return;
    void run(async () => {
      await backend.updateTableSettings(table.id, table.name, next, table.joinPolicy, table.welcome);
      setSeatLimit(String(next));
    }, "Seats saved.");
  }

  function commitSeatField() {
    if (!table) return;
    const next = Number(seatLimit);
    if (seatLimit.trim() === "" || !Number.isInteger(next)) {
      setSeatLimit(String(table.seatLimit));
      setMessage(`Choose between 1 and ${MAX_SEATS} seats.`);
      return;
    }
    if (next === table.seatLimit) return;
    changeSeats(next);
  }

  function stepSeats(delta: number) {
    if (!table) return;
    const typed = Number(seatLimit);
    const base = Number.isInteger(typed) ? typed : table.seatLimit;
    changeSeats(base + delta);
  }

  const seated = sortMembers(members);
  const hereIds = new Set(presence.map((person) => person.uid));
  const places = seatPlaces(seated, table.seatLimit, hereIds);
  const selected = seated.find((member) => member.uid === selectedUid) ?? null;
  const recipientReady = members.filter((member) => member.email.trim() && !member.noticesMuted).length;

  return (
    <div className="room">
      <header className="room-head">
        <div>
          <h2>{table.name}</h2>
          {showWelcome && table.welcome ? (
            <div className="welcome-pop" role="dialog" aria-label="Welcome">
              <p>{table.welcome}</p>
              <button type="button" onClick={() => setShowWelcome(false)}>
                Okay
              </button>
            </div>
          ) : null}
          <p className="muted">
            {joinPolicyLabel(table.joinPolicy)} · {table.memberCount}/{table.seatLimit} seated
            {seatsRemaining(table) === 0 ? " · full" : ` · ${seatsRemaining(table)} open`}
            {table.archived ? " · inactive" : " · active"}
            {live ? " · live" : ""}
          </p>
        </div>
        <Link className="button secondary" href="/">
          All tables
        </Link>
      </header>

      {table.archived ? (
        <p className="status">This table is inactive. Nobody can join until the owner turns it on.</p>
      ) : null}
      {message ? (
        <p className="status" role="status">
          {message}
        </p>
      ) : null}

      <div className="room-stage" data-side={sideCollapsed ? "collapsed" : "open"}>
        <div className="room-focus">
          <p className="presence-key">
            <span>
              <i className="swatch here" /> Here
            </span>
            <span>
              <i className="swatch away" /> Away
            </span>
          </p>
          <SeatMap places={places} selectedUid={selected?.uid ?? null} onSelect={setSelectedUid} />
          {me.role === "owner" && !table.archived ? (
            <label className="seat-count">
              <span className="muted">Seats</span>
              <span className="seat-stepper">
                <button
                  type="button"
                  aria-label="Fewer seats"
                  disabled={busy || Number(seatLimit) <= Math.max(1, table.memberCount)}
                  onClick={() => stepSeats(-1)}
                >
                  −
                </button>
                <input
                  type="number"
                  min={Math.max(1, table.memberCount)}
                  max={MAX_SEATS}
                  inputMode="numeric"
                  aria-label="Seat count"
                  value={seatLimit}
                  disabled={busy}
                  onChange={(event) => setSeatLimit(event.target.value)}
                  onBlur={(event) => {
                    const next = event.relatedTarget;
                    if (next instanceof HTMLElement && next.closest(".seat-stepper")) return;
                    commitSeatField();
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      commitSeatField();
                    }
                  }}
                />
                <button
                  type="button"
                  aria-label="More seats"
                  disabled={busy || Number(seatLimit) >= MAX_SEATS}
                  onClick={() => stepSeats(1)}
                >
                  +
                </button>
              </span>
            </label>
          ) : null}
          {selected ? (
            <div className="seat-detail">
              {selected.photo ? <img className="avatar detail" src={selected.photo} alt="" /> : null}
              <header>
                <strong>{selected.displayName}</strong>
                <span className={`pill ${selected.role}`}>{selected.role === "owner" ? "Owner" : "Member"}</span>
              </header>
              <p>{selected.seatNote || "No seat note yet."}</p>
              {me.role === "owner" && selected.role !== "owner" ? (
                <div className="row">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (
                        !window.confirm(
                          `Make ${selected.displayName} the owner? You'll be a regular member after that, and you can leave.`,
                        )
                      ) {
                        return;
                      }
                      void run(
                        () => backend.transferOwnership(table.id, selected.uid),
                        `${selected.displayName} is now the owner.`,
                      );
                    }}
                  >
                    Make owner
                  </button>
                  <button
                    type="button"
                    className="danger"
                    disabled={busy}
                    onClick={() => {
                      void run(async () => {
                        await backend.removeMember(table.id, selected.uid);
                        setSelectedUid(null);
                      }, "Removed.");
                    }}
                  >
                    Remove
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    disabled={busy}
                    onClick={() => {
                      const next = !selected.canInvite;
                      void run(
                        () => backend.setInvitePrivilege(table.id, selected.uid, next),
                        next ? `${selected.displayName} can invite.` : `${selected.displayName} can't invite now.`,
                      );
                    }}
                  >
                    {selected.canInvite ? "Stop them inviting" : "Let them invite"}
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    disabled={busy}
                    onClick={() => {
                      const next = !selected.canNotice;
                      void run(
                        () => backend.setNoticePrivilege(table.id, selected.uid, next),
                        next ? `${selected.displayName} can email.` : `${selected.displayName} can't email now.`,
                      );
                    }}
                  >
                    {selected.canNotice ? "Stop them emailing" : "Let them email"}
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        <aside className={`room-side${sideCollapsed ? " collapsed" : ""}`} aria-label="Table tools">
            <div className="room-side-head">
              <div className="room-tools" role="toolbar" aria-label="Table tools">
                {(
                  [
                    ["seat", "Your seat"],
                    ...(canSendNotice(me.role, me.canNotice) ? [["notices", "Notices"] as [SidePanel, string]] : []),
                    ["activity", "Activity log"],
                    ["code", "Join code"],
                    ...(me.role === "owner" ? [["settings", "Settings"] as [SidePanel, string]] : []),
                  ] as [SidePanel, string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className={panel === id ? "" : "secondary"}
                    aria-pressed={panel === id}
                    onClick={() => togglePanel(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="side-toggle"
                aria-expanded={!sideCollapsed}
                aria-label={sideCollapsed ? "Show panel" : "Hide panel"}
                onClick={() => setSideCollapsed((collapsed) => !collapsed)}
              >
                {sideCollapsed ? "›" : "‹"}
              </button>
            </div>
            {panel === "seat" ? (
              <form
                className="stack"
                onSubmit={(event) => {
                  event.preventDefault();
                  void run(async () => {
                    if (
                      pingMoves &&
                      typeof Notification !== "undefined" &&
                      Notification.permission === "default"
                    ) {
                      await Notification.requestPermission();
                    }
                    await backend.updateSeat(table.id, displayName, seatNote, email, noticesMuted, pingMoves);
                  }, "Seat saved.");
                }}
              >
                <label>
                  Display name
                  <input
                    value={displayName}
                    onChange={(event) => setDisplayName(event.target.value)}
                    maxLength={40}
                    required
                  />
                </label>
                <label>
                  Seat note
                  <textarea
                    value={seatNote}
                    onChange={(event) => setSeatNote(event.target.value)}
                    maxLength={500}
                    placeholder="A short note for the table"
                  />
                </label>
                <label>
                  Email for reminders
                  <input
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="you@example.com"
                  />
                </label>
                <label className="choice">
                  <input
                    type="checkbox"
                    checked={noticesMuted}
                    onChange={(event) => setNoticesMuted(event.target.checked)}
                  />
                  <span>
                    <strong>Mute reminders for this table</strong>
                    <span className="muted"> We’ll keep the address, and skip reminder emails.</span>
                  </span>
                </label>
                <label className="choice">
                  <input
                    type="checkbox"
                    checked={pingMoves}
                    onChange={(event) => setPingMoves(event.target.checked)}
                  />
                  <span>
                    <strong>Ping me when someone comes or goes</strong>
                    <span className="muted"> You’ll see it here, and in a browser notice if you allow it.</span>
                  </span>
                </label>
                <button type="submit" disabled={busy}>
                  Save seat
                </button>
              </form>
            ) : null}
            {panel === "seat" && me.role !== "owner" ? (
              <button
                type="button"
                className="danger"
                disabled={busy}
                onClick={() => {
                  void run(async () => {
                    await backend.leaveTable(table.id);
                    router.push("/");
                  }, "You left the table.");
                }}
              >
                Leave table
              </button>
            ) : null}

            {panel === "notices" ? (
              <div className="stack">
                {canSendNotice(me.role, me.canNotice) ? (
                <>
                <p className="muted">Email everyone here who left an address.</p>
                <p className="muted">
                  {recipientReady === 0
                    ? "Nobody has an email on their seat yet."
                    : `${recipientReady} ${recipientReady === 1 ? "person" : "people"} will get this.`}
                </p>
                <form
                  className="stack"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void (async () => {
                      setBusy(true);
                      setMessage("");
                      try {
                        const result = await backend.sendNotice(table.id, noticeSubject, noticeBody);
                        setNoticeSubject("");
                        setNoticeBody("");
                        setMessage(
                          `Sent to ${result.recipientCount} ${result.recipientCount === 1 ? "person" : "people"}.`,
                        );
                      } catch (error) {
                        setMessage(error instanceof Error ? error.message : "That didn't work.");
                      } finally {
                        setBusy(false);
                      }
                    })();
                  }}
                >
                  <label>
                    Subject
                    <input
                      value={noticeSubject}
                      onChange={(event) => setNoticeSubject(event.target.value)}
                      maxLength={120}
                      required
                      placeholder="Thursday review at 7"
                    />
                  </label>
                  <label>
                    Message
                    <textarea
                      value={noticeBody}
                      onChange={(event) => setNoticeBody(event.target.value)}
                      maxLength={2000}
                      required
                      placeholder="A note for everyone here"
                    />
                  </label>
                  <button type="submit" disabled={busy || recipientReady === 0}>
                    Send notice
                  </button>
                </form>
                </>
                ) : (
                  <p className="muted">Only the owner can email this table.</p>
                )}
                {notices.length > 0 ? (
                  <div className="stack notice-list">
                    <h3>Recent notices</h3>
                    {notices.map((notice) => {
                      const sender = members.find((member) => member.uid === notice.sentBy);
                      return (
                        <article className="notice-card" key={notice.id}>
                          <header>
                            <strong>{notice.subject}</strong>
                            <span className="muted">
                              {new Date(notice.sentAt).toLocaleString(undefined, {
                                dateStyle: "medium",
                                timeStyle: "short",
                              })}
                            </span>
                          </header>
                          <p>{notice.body}</p>
                          <p className="muted">
                            From {sender?.displayName ?? "someone"} · {notice.to.length}{" "}
                            {notice.to.length === 1 ? "person" : "people"}
                          </p>
                        </article>
                      );
                    })}
                  </div>
                ) : (
                  <p className="muted">No notices sent yet.</p>
                )}
              </div>
            ) : null}

            {panel === "activity" ? (
              activity.length === 0 ? (
                <p className="muted">Nothing yet.</p>
              ) : (
                <ul className="activity-list">
                  {activity.slice(0, 30).map((item) => (
                    <li key={item.id}>
                      <span>{item.summary}</span>
                      <time className="muted" dateTime={new Date(item.createdAt).toISOString()}>
                        {formatActivityTime(item.createdAt)}
                      </time>
                    </li>
                  ))}
                </ul>
              )
            ) : null}

            {panel === "settings" && me.role === "owner" ? (
              <div className="stack">
                  <Fold
                    title="Settings"
                    summary={`${table.archived ? "Inactive" : "Active"} · ${table.seatLimit} seats`}
                  >
                    <form
                      className="stack"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void run(
                          () =>
                            backend.updateTableSettings(
                              table.id,
                              rename,
                              Number(seatLimit),
                              joinPolicy,
                              welcomeDraft,
                            ),
                          "Table settings saved.",
                        );
                      }}
                    >
                      <div className="row">
                        <p className="muted">{table.archived ? "This table is inactive." : "This table is active."}</p>
                        {table.archived ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              void run(() => backend.restoreTable(table.id), "This table is active.");
                            }}
                          >
                            Make active
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="secondary"
                            disabled={busy}
                            onClick={() => {
                              void run(() => backend.archiveTable(table.id), "This table is inactive.");
                            }}
                          >
                            Make inactive
                          </button>
                        )}
                      </div>
                      {table.archived ? <p className="muted">Turn this table on before changing settings.</p> : null}
                      <div className="field-pair">
                        <label>
                          Table name
                          <input
                            value={rename}
                            onChange={(event) => setRename(event.target.value)}
                            maxLength={40}
                            required
                          />
                        </label>
                        <label>
                          Seat limit
                          <input
                            type="number"
                            min={table.memberCount}
                            max={MAX_SEATS}
                            value={seatLimit}
                            onChange={(event) => setSeatLimit(event.target.value)}
                            required
                          />
                        </label>
                      </div>
                      <fieldset className="join-policy">
                        <legend>Who can sit</legend>
                        <label className="choice">
                          <input
                            type="radio"
                            name="roomJoinPolicy"
                            checked={joinPolicy === "inviteOnly"}
                            onChange={() => setJoinPolicy("inviteOnly")}
                          />
                          <span>
                            <strong>Invite only</strong>
                            <span className="muted"> Share the join code with people you trust.</span>
                          </span>
                        </label>
                        <label className="choice">
                          <input
                            type="radio"
                            name="roomJoinPolicy"
                            checked={joinPolicy === "firstComeFirstServe"}
                            onChange={() => setJoinPolicy("firstComeFirstServe")}
                          />
                          <span>
                            <strong>First come, first serve</strong>
                            <span className="muted"> Anyone with the code can take an open seat.</span>
                          </span>
                        </label>
                      </fieldset>
                      <label>
                        Welcome message
                        <textarea
                          value={welcomeDraft}
                          onChange={(event) => setWelcomeDraft(event.target.value)}
                          maxLength={500}
                          placeholder="People see this when they open the table."
                        />
                      </label>
                      <div className="row">
                        <button type="submit" disabled={busy}>
                          Save settings
                        </button>
                        <button
                          type="button"
                          className="secondary"
                          disabled={busy}
                          onClick={() => {
                            void run(async () => {
                              await backend.rotateJoinCode(table.id);
                            }, "New code is ready. Copy it from the side.");
                          }}
                        >
                          New join code
                        </button>
                      </div>
                    </form>
                  </Fold>
                  <Fold title="Delete" summary="Delete forever">
                    <p className="muted">Make it inactive if you might want it back.</p>
                    <div className="row">
                      <button
                        type="button"
                        className="danger"
                        disabled={busy}
                        onClick={() => {
                          if (!window.confirm("Delete this table and every seat?")) {
                            return;
                          }
                          setBusy(true);
                          setMessage("");
                          void backend
                            .deleteTable(
                              table.id,
                              members.map((member) => member.uid),
                              notices.map((notice) => notice.id),
                            )
                            .then(
                              () => {
                                window.location.assign("/");
                              },
                              (error: unknown) => {
                                setBusy(false);
                                setMessage(error instanceof Error ? error.message : "Couldn't delete this table.");
                              },
                            );
                        }}
                      >
                        Delete forever
                      </button>
                    </div>
                  </Fold>
              </div>
            ) : null}
            {panel === "code" ? (
            <>
            <div className="code">
              <span className="muted">Join code</span>
              <span className="mono">{showJoinCode ? table.joinCode || "—" : "••••••"}</span>
              <button
                type="button"
                className="secondary code-eye"
                aria-pressed={showJoinCode}
                aria-label={showJoinCode ? "Hide join code" : "Show join code"}
                onClick={() => {
                  setShowJoinCode((shown) => {
                    const next = !shown;
                    window.localStorage.setItem("round-join-code", next ? "shown" : "hidden");
                    return next;
                  });
                }}
              >
                {showJoinCode ? <EyeOffIcon /> : <EyeIcon />}
              </button>
              {showJoinCode && table.joinCode ? (
                <button
                  type="button"
                  className="secondary"
                  onClick={() => {
                    void navigator.clipboard.writeText(table.joinCode).then(
                      () => setMessage("Code copied."),
                      () => setMessage("Couldn't copy the code."),
                    );
                  }}
                >
                  Copy
                </button>
              ) : null}
              {mayInvite(me.role, me.canInvite) ? (
                <button
                  type="button"
                  className="secondary"
                  aria-expanded={inviteOpen}
                  onClick={() => {
                    setInviteOpen((open) => !open);
                    if (!inviteOpen) {
                      void backend.listFriends().then(
                        (lists) => setFriendList(lists.friends),
                        (error: unknown) =>
                          setMessage(error instanceof Error ? error.message : "Couldn't load your friends."),
                      );
                    }
                  }}
                >
                  Invite
                </button>
              ) : null}
            </div>
            {inviteOpen && mayInvite(me.role, me.canInvite) ? (
              <div className="stack">
                {friendList.filter((friend) => !members.some((member) => member.uid === friend.uid)).length === 0 ? (
                  <p className="muted">No friends left to ask.</p>
                ) : (
                  friendList
                    .filter((friend) => !members.some((member) => member.uid === friend.uid))
                    .map((friend) => (
                      <div className="row" key={friend.uid}>
                        <strong>{friend.name}</strong>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            void run(
                              () => backend.inviteFriend(table.id, friend.uid),
                              `Asked ${friend.name} to sit.`,
                            );
                          }}
                        >
                          Ask them to sit
                        </button>
                      </div>
                    ))
                )}
              </div>
            ) : null}
            </>
            ) : null}
          </aside>
        <section className="room-chat" aria-label="Table chat" ref={chatBoxRef}>
          <div
            className="chat-resize"
            role="separator"
            aria-orientation="horizontal"
            aria-label="Resize chat height"
            onPointerDown={(event) => {
              event.preventDefault();
              resizeChatBox(chatBoxRef.current, event.clientY, event.clientX, "height");
            }}
          />
          <div
            className="chat-resize-x left"
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize chat width from the left"
            onPointerDown={(event) => {
              event.preventDefault();
              resizeChatBox(chatBoxRef.current, event.clientY, event.clientX, "left");
            }}
          />
          <div
            className="chat-resize-x right"
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize chat width from the right"
            onPointerDown={(event) => {
              event.preventDefault();
              resizeChatBox(chatBoxRef.current, event.clientY, event.clientX, "right");
            }}
          />
          <div className="chat-pop" role="log">
            {messages.length === 0 ? (
              <p className="muted">No messages yet.</p>
            ) : (
              messages.slice(-80).map((item) => (
                <article className="chat-line" key={item.id}>
                  <header>
                    <strong className="chat-name" style={{ color: chatNameColor(item.authorId) }}>
                      {item.authorName}
                      {item.authorId === table.ownerId ? <CrownIcon /> : null}
                    </strong>
                    <span className="muted">{formatActivityTime(item.createdAt)}</span>
                    <button type="button" className="secondary chat-remove" onClick={() => setReply(item)}>
                      Reply
                    </button>
                    {canDeleteChat(me.uid, me.role, item) ? (
                      <button
                        type="button"
                        className="secondary chat-remove"
                        disabled={busy}
                        onClick={() => {
                          void run(() => backend.deleteChat(table.id, item.id), "Message removed.");
                        }}
                      >
                        Remove
                      </button>
                    ) : null}
                  </header>
                  {item.replyTo ? (
                    <p className="chat-reply muted">
                      {item.replyName}: {item.replyBody}
                    </p>
                  ) : null}
                  <p>
                    {linkify(item.body).map((part, index) =>
                      part.kind === "link" ? (
                        <a key={index} href={part.text} target="_blank" rel="noreferrer">
                          {part.text}
                        </a>
                      ) : (
                        <span key={index}>{part.text}</span>
                      ),
                    )}
                  </p>
                  {item.link &&
                  !linkify(item.body).some(
                    (part) =>
                      part.kind === "link" &&
                      part.text.replace(/\/+$/, "") === item.link.replace(/\/+$/, ""),
                  ) ? (
                    <a href={item.link} target="_blank" rel="noreferrer">
                      {item.link}
                    </a>
                  ) : null}
                  {item.fileId ? (
                    <button
                      type="button"
                      className="secondary"
                      disabled={busy}
                      onClick={() => {
                        void run(() => backend.openFile(table.id, item.fileId), "Opening file…");
                      }}
                    >
                      {item.fileName || "Open file"}
                    </button>
                  ) : null}
                  <div className="chat-reacts">
                    {CHAT_REACTIONS.map((emoji) => {
                      const count = Object.values(item.reactions ?? {}).filter((value) => value === emoji).length;
                      const mine = item.reactions?.[me.uid] === emoji;
                      return (
                        <button
                          key={emoji}
                          type="button"
                          className={mine ? "chat-react mine" : "chat-react"}
                          aria-pressed={mine}
                          disabled={busy}
                          onClick={() => {
                            void run(
                              () => backend.reactToChat(table.id, item.id, emoji),
                              mine ? "Reaction removed." : "Reaction saved.",
                            );
                          }}
                        >
                          {emoji}
                          {count ? ` ${count}` : ""}
                        </button>
                      );
                    })}
                  </div>
                </article>
              ))
            )}
          </div>
          <form
            className="chat-compose"
            onSubmit={(event) => {
              event.preventDefault();
              const draft = chatDraft;
              const file = chatFile;
              void run(async () => {
                let fileId = "";
                let fileName = "";
                if (file) {
                  if (file.size > MAX_FILE_BYTES) {
                    throw new Error("Keep the file under 5 MB.");
                  }
                  const saved = await backend.uploadFile(table.id, file, "table", []);
                  fileId = saved.id;
                  fileName = saved.name;
                }
                const body = draft.trim() || fileName;
                await backend.sendChat(table.id, body, {
                  fileId,
                  fileName,
                  replyTo: reply?.id ?? "",
                  replyName: reply?.authorName ?? "",
                  replyBody: (reply?.body ?? "").slice(0, 80),
                });
                setChatDraft("");
                setChatFile(null);
                setReply(null);
                if (fileInputRef.current) fileInputRef.current.value = "";
              }, "Message sent.");
            }}
          >
            <label className="sr-only" htmlFor="table-chat">
              Message
            </label>
            {reply ? (
              <span className="muted chat-pending">
                Replying to {reply.authorName}
                <button type="button" className="secondary" onClick={() => setReply(null)}>
                  Clear
                </button>
              </span>
            ) : null}
            {chatFile ? (
              <span className="muted chat-pending">
                {chatFile.name}
                <button type="button" className="secondary" onClick={() => setChatFile(null)}>
                  Clear
                </button>
              </span>
            ) : null}
            <div className="chat-field">
              <input
                id="table-chat"
                value={chatDraft}
                onChange={(event) => setChatDraft(event.target.value)}
                maxLength={500}
                placeholder="Say something"
              />
              <input
                ref={fileInputRef}
                className="sr-only"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif,application/pdf"
                onChange={(event) => setChatFile(event.target.files?.[0] ?? null)}
              />
              <button type="button" className="chat-icon" aria-label="Attach a file" onClick={() => fileInputRef.current?.click()}>
                <PaperclipIcon />
              </button>
              <button
                type="submit"
                className="chat-icon send"
                aria-label="Send"
                disabled={busy || (chatDraft.trim().length === 0 && !chatFile)}
              >
                <SendArrowIcon />
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}

function chatSizeValue(box: HTMLElement) {
  const height = box.style.height || `${box.offsetHeight}px`;
  const width = box.style.width || "100%";
  const marginLeft = box.style.marginLeft || "0px";
  const marginRight = box.style.marginRight || "0px";
  return [height, width, marginLeft, marginRight].join("|");
}

function restoreChatSize(box: HTMLElement, saved: string) {
  if (saved.includes("|")) {
    const [height, width, marginLeft, marginRight] = saved.split("|");
    if (height) box.style.height = height;
    if (width) box.style.width = width;
    if (marginLeft) box.style.marginLeft = marginLeft;
    if (marginRight) box.style.marginRight = marginRight;
    return;
  }
  const height = saved.includes(",") ? saved.split(",")[1] : saved;
  if (height) box.style.height = height;
}

function resizeChatBox(box: HTMLElement | null, clientY: number, clientX: number, edge: "height" | "left" | "right") {
  if (!box) return;
  const parent = box.parentElement;
  if (!parent) return;
  const startY = clientY;
  const startX = clientX;
  const start = box.getBoundingClientRect();
  const bounds = parent.getBoundingClientRect();
  const startLeft = start.left - bounds.left;
  const startRight = bounds.right - start.right;
  const startWidth = start.width;
  const startHeight = start.height;
  const minWidth = 320;
  const move = (ev: PointerEvent) => {
    if (edge === "height") {
      const next = Math.min(window.innerHeight * 0.42, Math.max(128, startHeight - (ev.clientY - startY)));
      box.style.height = `${next}px`;
      return;
    }
    if (edge === "left") {
      const width = Math.min(bounds.width - startRight, Math.max(minWidth, startWidth - (ev.clientX - startX)));
      box.style.width = `${width}px`;
      box.style.marginRight = `${startRight}px`;
      box.style.marginLeft = "auto";
      return;
    }
    const width = Math.min(bounds.width - startLeft, Math.max(minWidth, startWidth + (ev.clientX - startX)));
    box.style.width = `${width}px`;
    box.style.marginLeft = `${startLeft}px`;
    box.style.marginRight = "auto";
  };
  const stop = () => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", stop);
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", stop);
}

const CHAT_NAME_COLORS = ["#e07a7a", "#e2b340", "#7eb6e0", "#c58be0", "#6fbf9a", "#e09262", "#8fd0c8", "#e7a0c4"];

function chatNameColor(id: string): string {
  let hash = 0;
  for (let index = 0; index < id.length; index += 1) hash = (hash * 31 + id.charCodeAt(index)) >>> 0;
  return CHAT_NAME_COLORS[hash % CHAT_NAME_COLORS.length];
}

function CrownIcon() {
  return (
    <svg className="chat-crown" viewBox="0 0 24 24" role="img" aria-label="Table owner">
      <path
        fill="currentColor"
        d="M3 17.5h18l-1.4-8.2-4.8 3.4L12 6.2 9.2 12.7 4.4 9.3 3 17.5zm1.2 2h15.6v1.6H4.2v-1.6z"
      />
    </svg>
  );
}

function PaperclipIcon() {
  return (
    <svg className="chat-glyph" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M21.4 11.1l-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5"
      />
    </svg>
  );
}

function SendArrowIcon() {
  return (
    <svg className="chat-glyph" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M5 12h14M13 6l6 6-6 6"
      />
    </svg>
  );
}

function EyeIcon() {
  return (
    <svg className="code-eye-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12z"
      />
      <circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

function EyeOffIcon() {
  return (
    <svg className="code-eye-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M3 3l18 18M9.9 5.1A10.4 10.4 0 0 1 12 4.5c6 0 9.5 7.5 9.5 7.5a16.7 16.7 0 0 1-3.2 3.8M6.1 6.1C3.9 7.7 2.5 12 2.5 12S6 18.5 12 18.5c1.1 0 2.1-.2 3-.5"
      />
    </svg>
  );
}
