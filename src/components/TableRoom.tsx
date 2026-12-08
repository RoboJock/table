"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { formatActivityTime } from "../lib/activity";
import { canDeleteChat } from "../lib/chat";
import { fileVisibilityLabel, formatFileSize } from "../lib/files";
import { mayInvite } from "../lib/friends";
import { canSendNotice, joinPolicyLabel, MAX_SEATS, seatsRemaining, sortMembers } from "../lib/tables";
import type {
  ActivityDoc,
  ChatMessage,
  FileDoc,
  FileVisibility,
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

type SidePanel = "seat" | "notices" | "more";

export function TableRoom() {
  const params = useSearchParams();
  const tableId = params.get("id") ?? "";
  const { backend, user, ready } = useTableApp();
  const router = useRouter();
  const [table, setTable] = useState<TableDoc | null>(null);
  const [members, setMembers] = useState<MemberDoc[]>([]);
  const [notices, setNotices] = useState<NoticeDoc[]>([]);
  const [files, setFiles] = useState<FileDoc[]>([]);
  const [activity, setActivity] = useState<ActivityDoc[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatDraft, setChatDraft] = useState("");
  const [presence, setPresence] = useState<PresenceDoc[]>([]);
  const [me, setMe] = useState<MemberDoc | null>(null);
  const [rename, setRename] = useState("");
  const [seatLimit, setSeatLimit] = useState("4");
  const [joinPolicy, setJoinPolicy] = useState<JoinPolicy>("inviteOnly");
  const [displayName, setDisplayName] = useState("");
  const [seatNote, setSeatNote] = useState("");
  const [email, setEmail] = useState("");
  const [noticesMuted, setNoticesMuted] = useState(false);
  const [noticeSubject, setNoticeSubject] = useState("");
  const [noticeBody, setNoticeBody] = useState("");
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadVisibility, setUploadVisibility] = useState<FileVisibility>("private");
  const [uploadSharedWith, setUploadSharedWith] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [live, setLive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [panel, setPanel] = useState<SidePanel | null>(null);
  const [sideCollapsed, setSideCollapsed] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [friendList, setFriendList] = useState<FriendDoc[]>([]);
  const [selectedUid, setSelectedUid] = useState<string | null>(null);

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
        setFiles([]);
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
      setFiles(snapshot.files);
      setActivity(snapshot.activity);
      setMessages(snapshot.messages);
      setPresence(snapshot.presence);
      setMe(snapshot.me);
      if (!seeded) {
        seeded = true;
        setRename(snapshot.table.name);
        setSeatLimit(String(snapshot.table.seatLimit));
        setJoinPolicy(snapshot.table.joinPolicy);
        setDisplayName(snapshot.me.displayName);
        setSeatNote(snapshot.me.seatNote);
        setEmail(snapshot.me.email || user.email || "");
        setNoticesMuted(snapshot.me.noticesMuted);
      }
      setLive(true);
    });
    return () => {
      unsub();
    };
  }, [backend, ready, user, tableId]);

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
    setPanel((current) => (current === next ? null : next));
    setSideCollapsed(false);
  }

  function changeSeats(next: number) {
    if (!table || next === table.seatLimit) return;
    void run(async () => {
      await backend.updateTableSettings(table.id, table.name, next, table.joinPolicy);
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
  const activitySummary = activity[0]?.summary || "Nothing yet";
  const fileSummary = files.length === 0 ? "No files yet" : `${files.length} file${files.length === 1 ? "" : "s"}`;

  return (
    <div className="room">
      <header className="room-head">
        <div>
          <h2>{table.name}</h2>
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

      <div className="room-stage" data-side={panel ? (sideCollapsed ? "collapsed" : "open") : "closed"}>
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

        {panel ? (
          <aside className={`room-side${sideCollapsed ? " collapsed" : ""}`} aria-label="Table tools">
            <div className="room-side-head">
              <button
                type="button"
                className="side-toggle"
                aria-expanded={!sideCollapsed}
                aria-label={sideCollapsed ? "Show panel" : "Hide panel"}
                onClick={() => setSideCollapsed((collapsed) => !collapsed)}
              >
                {sideCollapsed ? "›" : "‹"}
              </button>
              <strong>
                {panel === "seat" ? "Your seat" : panel === "notices" ? "Notices" : "More"}
              </strong>
              <button type="button" className="secondary" onClick={() => setPanel(null)}>
                Close
              </button>
            </div>

            {panel === "seat" ? (
              <form
                className="stack"
                onSubmit={(event) => {
                  event.preventDefault();
                  void run(
                    () => backend.updateSeat(table.id, displayName, seatNote, email, noticesMuted),
                    "Seat saved.",
                  );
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

            {panel === "more" ? (
              <div className="stack">
                {me.role === "owner" ? (
                  <Fold
                    title="Settings"
                    summary={`${table.archived ? "Inactive" : "Active"} · ${table.seatLimit} seats`}
                  >
                    <form
                      className="stack"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void run(
                          () => backend.updateTableSettings(table.id, rename, Number(seatLimit), joinPolicy),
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
                            }, "New code is ready. Copy it from the bar.");
                          }}
                        >
                          New join code
                        </button>
                      </div>
                    </form>
                  </Fold>
                ) : null}

                <Fold title="What’s happening" summary={activitySummary}>
                  <p className="muted">Joins, leaves, and owner changes show up here.</p>
                  {activity.length === 0 ? (
                    <p className="muted">Nothing yet.</p>
                  ) : (
                    <ul className="activity-list">
                      {activity.slice(0, 30).map((item) => (
                        <li key={item.id}>
                          <span>{item.summary}</span>
                          <span className="muted">{formatActivityTime(item.createdAt)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </Fold>

                <Fold title="Files" summary={fileSummary}>
                  <p className="muted">Images or PDFs, up to 5 MB.</p>
                  <form
                    className="stack"
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (!uploadFile) {
                        setMessage("Choose a file first.");
                        return;
                      }
                      void run(async () => {
                        await backend.uploadFile(table.id, uploadFile, uploadVisibility, uploadSharedWith);
                        setUploadFile(null);
                        setUploadVisibility("private");
                        setUploadSharedWith([]);
                      }, "File uploaded.");
                    }}
                  >
                    <label>
                      Choose file
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif,application/pdf"
                        onChange={(event) => setUploadFile(event.target.files?.[0] ?? null)}
                      />
                    </label>
                    <fieldset className="join-policy">
                      <legend>Who can open it</legend>
                      <label className="choice">
                        <input
                          type="radio"
                          name="fileVisibility"
                          checked={uploadVisibility === "private"}
                          onChange={() => {
                            setUploadVisibility("private");
                            setUploadSharedWith([]);
                          }}
                        />
                        <span>
                          <strong>Only you</strong>
                        </span>
                      </label>
                      <label className="choice">
                        <input
                          type="radio"
                          name="fileVisibility"
                          checked={uploadVisibility === "table"}
                          onChange={() => {
                            setUploadVisibility("table");
                            setUploadSharedWith([]);
                          }}
                        />
                        <span>
                          <strong>Everyone at this table</strong>
                        </span>
                      </label>
                      <label className="choice">
                        <input
                          type="radio"
                          name="fileVisibility"
                          checked={uploadVisibility === "shared"}
                          onChange={() => setUploadVisibility("shared")}
                        />
                        <span>
                          <strong>Shared with selected people</strong>
                        </span>
                      </label>
                    </fieldset>
                    {uploadVisibility === "shared" ? (
                      <div className="stack">
                        <p className="muted">Who else can open it</p>
                        {members
                          .filter((member) => member.uid !== me.uid)
                          .map((member) => (
                            <label className="choice" key={member.uid}>
                              <input
                                type="checkbox"
                                checked={uploadSharedWith.includes(member.uid)}
                                onChange={(event) => {
                                  setUploadSharedWith((current) =>
                                    event.target.checked
                                      ? [...current, member.uid]
                                      : current.filter((uid) => uid !== member.uid),
                                  );
                                }}
                              />
                              <span>{member.displayName}</span>
                            </label>
                          ))}
                      </div>
                    ) : null}
                    <button type="submit" disabled={busy || !uploadFile}>
                      Upload file
                    </button>
                  </form>
                  {files.length === 0 ? (
                    <p className="muted">No files you can open yet.</p>
                  ) : (
                    <div className="stack file-list">
                      {files.map((file) => {
                        const owner = members.find((member) => member.uid === file.ownerId);
                        const mine = file.ownerId === me.uid;
                        return (
                          <article className="file-card" key={file.id}>
                            <header>
                              <strong>{file.name}</strong>
                              <span className="muted">{formatFileSize(file.size)}</span>
                            </header>
                            <p className="muted">
                              {fileVisibilityLabel(file.visibility)}
                              {owner ? ` · from ${owner.displayName}` : ""}
                            </p>
                            <div className="row">
                              <button
                                type="button"
                                className="secondary"
                                disabled={busy}
                                onClick={() => {
                                  void run(() => backend.openFile(table.id, file.id), "Opening file…");
                                }}
                              >
                                Open
                              </button>
                              {mine ? (
                                <button
                                  type="button"
                                  className="danger"
                                  disabled={busy}
                                  onClick={() => {
                                    void run(() => backend.deleteFile(table.id, file.id), "File deleted.");
                                  }}
                                >
                                  Delete
                                </button>
                              ) : null}
                            </div>
                            {mine ? (
                              <form
                                className="stack"
                                onSubmit={(event) => {
                                  event.preventDefault();
                                  const form = new FormData(event.currentTarget);
                                  const nextVisibility = String(form.get("visibility") || "private") as FileVisibility;
                                  const nextShared = members
                                    .filter((member) => member.uid !== me.uid && form.get(`share-${member.uid}`) === "on")
                                    .map((member) => member.uid);
                                  void run(
                                    () => backend.updateFileSharing(table.id, file.id, nextVisibility, nextShared),
                                    "Sharing updated.",
                                  );
                                }}
                              >
                                <label>
                                  Change who can open it
                                  <select name="visibility" defaultValue={file.visibility}>
                                    <option value="private">Only you</option>
                                    <option value="table">Everyone at this table</option>
                                    <option value="shared">Shared with selected people</option>
                                  </select>
                                </label>
                                <div className="stack">
                                  {members
                                    .filter((member) => member.uid !== me.uid)
                                    .map((member) => (
                                      <label className="choice" key={member.uid}>
                                        <input
                                          type="checkbox"
                                          name={`share-${member.uid}`}
                                          defaultChecked={file.sharedWith.includes(member.uid)}
                                        />
                                        <span>{member.displayName}</span>
                                      </label>
                                    ))}
                                </div>
                                <button type="submit" className="secondary" disabled={busy}>
                                  Save sharing
                                </button>
                              </form>
                            ) : null}
                          </article>
                        );
                      })}
                    </div>
                  )}
                </Fold>

                <Fold title="Export" summary="Download a JSON copy">
                  <p className="muted">A JSON file of the seats, notices, and file list.</p>
                  <button
                    type="button"
                    className="secondary"
                    disabled={busy}
                    onClick={() => {
                      void run(async () => {
                        const result = await backend.exportTable(table.id);
                        setMessage(`Downloaded ${result.filename}.`);
                      }, "Export ready.");
                    }}
                  >
                    Download table data
                  </button>
                </Fold>

                {me.role === "owner" ? (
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
                ) : null}
              </div>
            ) : null}
          </aside>
        ) : null}
        <section className="room-chat" aria-label="Table chat">
          <div className="chat-pop" role="log">
            {messages.length === 0 ? (
              <p className="muted">No messages yet.</p>
            ) : (
              messages.slice(-80).map((item) => (
                <article className="chat-line" key={item.id}>
                  <header>
                    <strong>{item.authorName}</strong>
                    <span className="muted">{formatActivityTime(item.createdAt)}</span>
                  </header>
                  <p>{item.body}</p>
                  {canDeleteChat(me.uid, me.role, item) ? (
                    <button
                      type="button"
                      className="secondary"
                      disabled={busy}
                      onClick={() => {
                        void run(() => backend.deleteChat(table.id, item.id), "Message removed.");
                      }}
                    >
                      Remove
                    </button>
                  ) : null}
                </article>
              ))
            )}
          </div>
          <form
            className="chat-compose"
            onSubmit={(event) => {
              event.preventDefault();
              const draft = chatDraft;
              void run(async () => {
                await backend.sendChat(table.id, draft);
                setChatDraft("");
              }, "Message sent.");
            }}
          >
            <label className="sr-only" htmlFor="table-chat">
              Message
            </label>
            <input
              id="table-chat"
              value={chatDraft}
              onChange={(event) => setChatDraft(event.target.value)}
              maxLength={500}
              placeholder="Say something"
            />
            <button type="submit" disabled={busy || chatDraft.trim().length === 0}>
              Send
            </button>
          </form>
        </section>
      </div>

      <footer className="room-bar">
        {inviteOpen && mayInvite(me.role, me.canInvite) ? (
          <div className="chat-pop">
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
        <div className="room-bar-row">
          <div className="code">
            <span className="muted">Code</span>
            <span className="mono">{table.joinCode || "—"}</span>
            {table.joinCode ? (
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
        </div>
        <div className="room-tools" role="toolbar" aria-label="Table tools">
          {(
            [
              ["seat", "Your seat"],
              ["notices", "Notices"],
              ["more", "More"],
            ] as const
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
      </footer>
    </div>
  );
}
