"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { AccountTable } from "../lib/types";
import { useTableApp } from "./AppShell";
import { Avatar, PhotoCrop } from "./PhotoCrop";

const MAX_SOURCE_BYTES = 8 * 1024 * 1024;

export function AccountPage() {
  const { backend, user, ready } = useTableApp();
  const [name, setName] = useState("");
  const [photo, setPhoto] = useState("");
  const [tables, setTables] = useState<AccountTable[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [nextPassword, setNextPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!user) return;
    setName(user.name);
    setPhoto(user.photo);
  }, [user]);

  useEffect(() => {
    if (!ready || !user) return;
    void backend.listAccountTables().then(setTables).catch((error: unknown) => {
      setMessage(error instanceof Error ? error.message : "Couldn't load your tables.");
    });
  }, [backend, ready, user]);

  if (!ready) return <p className="status">Loading…</p>;
  if (!user) {
    return (
      <section className="panel stack">
        <h2>Account</h2>
        <p className="muted">Sign in to see your account.</p>
        <Link className="button" href="/login?mode=signin">
          Sign in
        </Link>
      </section>
    );
  }

  async function saveProfile(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      await backend.updateAccount(name, photo);
      setMessage("Saved.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "That didn't work.");
    } finally {
      setBusy(false);
    }
  }

  async function savePassword(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      if (nextPassword !== confirmPassword) throw new Error("Passwords do not match.");
      await backend.changePassword(currentPassword, nextPassword);
      setCurrentPassword("");
      setNextPassword("");
      setConfirmPassword("");
      setMessage("Password changed.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "That didn't work.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack account">
      <section className="panel stack">
        <h2>Account</h2>
        <div className="account-photo">
          {photo ? <Avatar photo={photo} className="account" /> : <span className="avatar empty">No picture</span>}
        </div>
        {file ? (
          <PhotoCrop
            file={file}
            onCancel={() => setFile(null)}
            onSave={(dataUrl) => {
              setPhoto(dataUrl);
              setFile(null);
            }}
          />
        ) : (
          <div className="row">
            <button type="button" className="secondary" onClick={() => fileInput.current?.click()}>
              Choose a picture
            </button>
            <input
              ref={fileInput}
              className="sr-only"
              type="file"
              accept="image/*"
              onChange={(event) => {
                const next = event.target.files?.[0];
                event.target.value = "";
                if (!next) return;
                if (next.size > MAX_SOURCE_BYTES) {
                  setMessage("That picture is too big to open here.");
                  return;
                }
                setMessage("");
                setFile(next);
              }}
            />
            {photo ? (
              <button type="button" className="secondary" onClick={() => setPhoto("")}>
                Remove picture
              </button>
            ) : null}
          </div>
        )}
        {photo !== user.photo ? <p className="muted">Save to keep this picture.</p> : null}
        <form className="stack" onSubmit={(event) => void saveProfile(event)}>
          <label>
            Name
            <input value={name} onChange={(event) => setName(event.target.value)} required maxLength={40} />
          </label>
          <label>
            Email
            <input value={user.email} readOnly />
          </label>
          <p className="muted">This is the email you sign in with.</p>
          <button type="submit" disabled={busy || Boolean(file)}>
            Save
          </button>
        </form>
      </section>

      <section className="panel stack">
        <h2>Password</h2>
        <form className="stack" onSubmit={(event) => void savePassword(event)}>
          <label>
            Current password
            <input
              type="password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              autoComplete="current-password"
              required
            />
          </label>
          <label>
            New password
            <input
              type="password"
              value={nextPassword}
              onChange={(event) => setNextPassword(event.target.value)}
              autoComplete="new-password"
              minLength={8}
              required
            />
          </label>
          <label>
            Confirm new password
            <input
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              autoComplete="new-password"
              minLength={8}
              required
            />
          </label>
          <button type="submit" className="secondary" disabled={busy}>
            Change password
          </button>
        </form>
      </section>

      <section className="panel stack">
        <h2>Tables</h2>
        {tables.length === 0 ? <p className="muted">No tables yet.</p> : null}
        <ul className="table-list">
          {tables.map((table) => (
            <li key={table.id}>
              <Link href={`/table?id=${encodeURIComponent(table.id)}`}>
                <strong>{table.name}</strong>
                <span className="muted">
                  {table.role === "owner" ? "Owner" : "Member"}
                  {table.archived ? " · inactive" : " · active"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      {message ? (
        <p className="status" role="status">
          {message}
        </p>
      ) : null}
    </div>
  );
}
