"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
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
  const [busy, setBusy] = useState(false);
  const [homeAction, setHomeAction] = useState<"create" | "join" | null>(null);

  async function refreshOwned() {
    if (!user) return;
    setOwned(await backend.listOwnedTables());
  }

  useEffect(() => {
    if (!ready || !user) {
      setOwned([]);
      setRecent([]);
      return;
    }
    setRecent(readRecentTableIds(user.id));
    void refreshOwned().catch((error: unknown) => {
      setMessage(error instanceof Error ? error.message : "Could not load tables.");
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
      setMessage(error instanceof Error ? error.message : "Could not create the table.");
    } finally {
      setBusy(false);
    }
  }

  async function lookUpCode(event: React.FormEvent) {
    event.preventDefault();
    const code = joinCodeInput.trim();
    if (!code) {
      setMessage("Enter a join code first.");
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
      setMessage(error instanceof Error ? error.message : "Could not look up that code.");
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
      setMessage(error instanceof Error ? error.message : "Could not join that table.");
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
          <p className="lede">Signed in as {user.name}. Share a table’s join code when you want people in.</p>
        </div>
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
                <span className="muted"> Anyone with the join code can grab an open seat.</span>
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
        <p className="muted">
          Enter the 6-character code from the table owner. If you already belong, you go straight in.
        </p>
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
          <p className="muted">None yet. Create one above.</p>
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
        <Fold title="Archived tables" summary={`${archivedOwned.length} put away · restore from here`}>
          <p className="muted">Put away for later. Restore to use the join code again, or open to export or delete forever.</p>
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
                          setMessage(error instanceof Error ? error.message : "Could not restore.");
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
