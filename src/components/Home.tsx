"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { FriendLists } from "../lib/friends";
import { joinPolicyLabel, partitionOwnedTables, readRecentTableIds, seatsRemaining } from "../lib/tables";
import type { JoinCodeDoc, JoinPolicy, TableDoc } from "../lib/types";
import { useTableApp } from "./AppShell";
import { Fold } from "./Fold";
import { TableMark } from "./TableMark";

export function Home() {
  const { backend, user, ready } = useTableApp();
  const router = useRouter();
  const [owned, setOwned] = useState<TableDoc[]>([]);
  const [name, setName] = useState("");
  const [seatLimit, setSeatLimit] = useState("4");
  const [joinPolicy, setJoinPolicy] = useState<JoinPolicy>("inviteOnly");
  const [joinCodeInput, setJoinCodeInput] = useState("");
  const [joinPreview, setJoinPreview] = useState<JoinCodeDoc | null>(null);
  const [recent, setRecent] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [friendEmail, setFriendEmail] = useState("");
  const [friends, setFriends] = useState<FriendLists>({ friends: [], incoming: [], outgoing: [], invites: [] });
  const [busy, setBusy] = useState(false);
  const [homeAction, setHomeAction] = useState<"create" | "join" | null>(null);

  async function refreshOwned() {
    if (!user) return;
    setOwned(await backend.listOwnedTables());
  }

  async function refreshFriends() {
    setFriends(await backend.listFriends());
  }

  useEffect(() => {
    if (!ready || !user) {
      setOwned([]);
      setRecent([]);
      setFriends({ friends: [], incoming: [], outgoing: [], invites: [] });
      return;
    }
    setRecent(readRecentTableIds(user.id));
    void refreshOwned().catch((error: unknown) => {
      setMessage(error instanceof Error ? error.message : "Couldn't load your tables.");
    });
    void refreshFriends().catch((error: unknown) => {
      setMessage(error instanceof Error ? error.message : "Couldn't load your friends.");
    });
  }, [backend, ready, user]);

  const { active: activeOwned, archived: archivedOwned } = partitionOwnedTables(owned);

  if (!ready) return <p className="status">Loading…</p>;

  if (!user) {
    return (
      <section className="landing">
        <TableMark />
        <h1>Round</h1>
        <p className="lede">Sit down with a small group.</p>
        <Link className="button" href="/login">
          Sign in to start
        </Link>
      </section>
    );
  }

  async function createTable(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const table = await backend.createTable(name, Number(seatLimit), joinPolicy);
      setName("");
      router.push(`/table?id=${encodeURIComponent(table.id)}`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Couldn't create the table.");
    } finally {
      setBusy(false);
    }
  }

  async function lookUpCode(event: React.FormEvent) {
    event.preventDefault();
    const code = joinCodeInput.trim();
    if (!code) {
      setMessage("Enter a code first.");
      return;
    }
    setBusy(true);
    setMessage("");
    setJoinPreview(null);
    try {
      const peeked = await backend.peekJoinCode(code);
      try {
        const opened = await backend.openTable(peeked.tableId);
        router.push(`/table?id=${encodeURIComponent(opened.table.id)}`);
        return;
      } catch {
        setJoinPreview(peeked);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "No table with that code.");
    } finally {
      setBusy(false);
    }
  }

  async function takeSeat() {
    if (!joinPreview) return;
    setBusy(true);
    setMessage("");
    try {
      const joined = await backend.joinWithCode(joinPreview.code);
      router.push(`/table?id=${encodeURIComponent(joined.tableId)}`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Couldn't join that table.");
      try {
        setJoinPreview(await backend.peekJoinCode(joinPreview.code));
      } catch {
        setJoinPreview(null);
      }
    } finally {
      setBusy(false);
    }
  }

  const openSeats = (preview: typeof joinPreview) =>
    preview
      ? seatsRemaining({
          ...preview,
          id: preview.tableId,
          joinCode: preview.code,
          archivedAt: 0,
          createdAt: 0,
        })
      : 0;

  return (
    <div className="home stack">
      <section className="landing signed-in">
        <TableMark size="hero" />
        <div>
          <h1>Your tables</h1>
          <p className="lede">You’re {user.name}.</p>
        </div>
      </section>

      {friends.invites.length > 0 ? (
        <section className="panel stack">
          <h2>Asked to sit</h2>
          {friends.invites.map((invite) => (
            <div className="stack" key={invite.tableId}>
              <p>
                {invite.fromName} asked you to sit at {invite.tableName}.
              </p>
              <div className="row">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    void (async () => {
                      setBusy(true);
                      setMessage("");
                      try {
                        await backend.joinTable(invite.tableId);
                        await backend.declineInvite(invite.tableId);
                        router.push(`/table?id=${encodeURIComponent(invite.tableId)}`);
                      } catch (error) {
                        setMessage(error instanceof Error ? error.message : "Couldn't join that table.");
                      } finally {
                        setBusy(false);
                      }
                    })();
                  }}
                >
                  Sit down
                </button>
                <button
                  type="button"
                  className="secondary"
                  disabled={busy}
                  onClick={() => {
                    void (async () => {
                      setBusy(true);
                      setMessage("");
                      try {
                        await backend.declineInvite(invite.tableId);
                        await refreshFriends();
                      } catch (error) {
                        setMessage(error instanceof Error ? error.message : "That didn't work.");
                      } finally {
                        setBusy(false);
                      }
                    })();
                  }}
                >
                  No thanks
                </button>
              </div>
            </div>
          ))}
        </section>
      ) : null}

      <section className="panel stack">
        <h2>Friends</h2>
        {friends.incoming.map((request) => (
          <div className="stack" key={request.uid}>
            <p>{request.name} wants to be friends.</p>
            <div className="row">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  void (async () => {
                    setBusy(true);
                    setMessage("");
                    try {
                      await backend.acceptFriend(request.uid);
                      await refreshFriends();
                    } catch (error) {
                      setMessage(error instanceof Error ? error.message : "That didn't work.");
                    } finally {
                      setBusy(false);
                    }
                  })();
                }}
              >
                Accept
              </button>
              <button
                type="button"
                className="secondary"
                disabled={busy}
                onClick={() => {
                  void (async () => {
                    setBusy(true);
                    setMessage("");
                    try {
                      await backend.declineFriend(request.uid);
                      await refreshFriends();
                    } catch (error) {
                      setMessage(error instanceof Error ? error.message : "That didn't work.");
                    } finally {
                      setBusy(false);
                    }
                  })();
                }}
              >
                No thanks
              </button>
            </div>
          </div>
        ))}
        {friends.outgoing.map((request) => (
          <div className="row" key={request.uid}>
            <p className="muted">Waiting on {request.name}.</p>
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() => {
                void (async () => {
                  setBusy(true);
                  setMessage("");
                  try {
                    await backend.cancelFriendRequest(request.uid);
                    await refreshFriends();
                  } catch (error) {
                    setMessage(error instanceof Error ? error.message : "That didn't work.");
                  } finally {
                    setBusy(false);
                  }
                })();
              }}
            >
              Cancel
            </button>
          </div>
        ))}
        {friends.friends.length === 0 ? (
          <p className="muted">No friends yet.</p>
        ) : (
          <ul className="table-list">
            {friends.friends.map((friend) => (
              <li key={friend.uid}>
                <strong>{friend.name}</strong>
              </li>
            ))}
          </ul>
        )}
        <form
          className="stack"
          onSubmit={(event) => {
            event.preventDefault();
            void (async () => {
              setBusy(true);
              setMessage("");
              try {
                await backend.requestFriend(friendEmail);
                setFriendEmail("");
                await refreshFriends();
                setMessage("Asked them to be friends.");
              } catch (error) {
                setMessage(error instanceof Error ? error.message : "That didn't work.");
              } finally {
                setBusy(false);
              }
            })();
          }}
        >
          <label>
            Add a friend
            <input
              type="email"
              value={friendEmail}
              onChange={(event) => setFriendEmail(event.target.value)}
              placeholder="you@example.com"
              required
            />
          </label>
          <button type="submit" className="secondary" disabled={busy}>
            Ask
          </button>
        </form>
      </section>

      <div className="row home-actions">
        <button
          type="button"
          className={homeAction === "create" ? "" : "secondary"}
          aria-expanded={homeAction === "create"}
          onClick={() => setHomeAction((current) => (current === "create" ? null : "create"))}
        >
          Create a table
        </button>
        <button
          type="button"
          className={homeAction === "join" ? "" : "secondary"}
          aria-expanded={homeAction === "join"}
          onClick={() => setHomeAction((current) => (current === "join" ? null : "join"))}
        >
          Join with a code
        </button>
      </div>

      {homeAction === "create" ? (
      <section className="panel stack">
        <form className="stack" onSubmit={(event) => void createTable(event)}>
          <div className="field-pair">
            <label>
              Table name
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Friday campaign"
                required
                maxLength={40}
              />
            </label>
            <label>
              How many seats
              <input
                type="number"
                min={1}
                max={40}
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
                name="joinPolicy"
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
                name="joinPolicy"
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
              Create table
            </button>
          </div>
        </form>
      </section>
      ) : null}

      {homeAction === "join" ? (
      <section className="panel stack">
        <p className="muted">Type the 6-character code. If you’re already at that table, it opens.</p>
        <form className="stack" onSubmit={(event) => void lookUpCode(event)}>
          <label>
            Join code
            <input
              value={joinCodeInput}
              onChange={(event) => setJoinCodeInput(event.target.value.toUpperCase())}
              placeholder="ABC123"
              maxLength={8}
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
            />
          </label>
          <button type="submit" className="secondary" disabled={busy}>
            Look up
          </button>
        </form>
        {joinPreview ? (
          <div className="stack join-preview">
            <p>
              <strong>{joinPreview.name}</strong>
            </p>
            <p className="muted">
              {joinPolicyLabel(joinPreview.joinPolicy)} · {openSeats(joinPreview)} of {joinPreview.seatLimit} seats open
            </p>
            {openSeats(joinPreview) > 0 ? (
              <button type="button" disabled={busy} onClick={() => void takeSeat()}>
                Take a seat
              </button>
            ) : (
              <p className="status">This table is full.</p>
            )}
          </div>
        ) : null}
        {recent.length ? (
          <div className="stack">
            <p className="muted">Recent on this browser</p>
            <ul className="table-list">
              {recent.map((id) => (
                <li key={id}>
                  <Link href={`/table?id=${encodeURIComponent(id)}`}>
                    <strong>Open again</strong>
                    <span className="mono">{id}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>
      ) : null}

      <section className="panel owned-block">
        <h2>Tables you own</h2>
        {activeOwned.length === 0 ? (
          <p className="muted">You don’t have any yet.</p>
        ) : (
          <ul className="table-list">
            {activeOwned.map((table) => (
              <li key={table.id}>
                <Link href={`/table?id=${encodeURIComponent(table.id)}`}>
                  <strong>{table.name}</strong>
                  <span className="mono">
                    {table.memberCount}/{table.seatLimit}
                    {table.joinCode ? ` · code ${table.joinCode}` : ""}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {archivedOwned.length > 0 ? (
        <Fold title="Archived tables" summary={`${archivedOwned.length} archived`}>
          <p className="muted">These are put away. Restore one to use it again.</p>
          <ul className="table-list">
            {archivedOwned.map((table) => (
              <li key={table.id}>
                <div className="stack" style={{ gap: "0.45rem" }}>
                  <Link href={`/table?id=${encodeURIComponent(table.id)}`}>
                    <strong>{table.name}</strong>
                    <span className="mono">
                      {table.memberCount}/{table.seatLimit} · archived
                    </span>
                  </Link>
                  <button
                    type="button"
                    className="secondary"
                    disabled={busy}
                    onClick={() => {
                      void (async () => {
                        setBusy(true);
                        setMessage("");
                        try {
                          await backend.restoreTable(table.id);
                          await refreshOwned();
                          setMessage(`Restored “${table.name}”.`);
                        } catch (error) {
                          setMessage(error instanceof Error ? error.message : "Couldn't restore it.");
                        } finally {
                          setBusy(false);
                        }
                      })();
                    }}
                  >
                    Restore
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </Fold>
      ) : null}

      {message ? (
        <p className="status" role="status">
          {message}
        </p>
      ) : null}
    </div>
  );
}
