"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { apiUrl } from "@/lib/api";
import { textColors, type TextColor } from "@/lib/text-colors";

type ShareView = {
  id: string;
  title: string;
  code: string;
  language: string;
  textColor: TextColor;
  share_count: number;
};

type LoadState = "loading" | "ready" | "locked" | "missing" | "error";
const LOCK_AFTER_MS = 5 * 60 * 1000;

export default function SharedCode({ shareId }: { shareId: string }) {
  const [share, setShare] = useState<ShareView | null>(null);
  const [state, setState] = useState<LoadState>("loading");
  const [key, setKey] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const lockTimer = useRef<number | null>(null);

  const lock = useCallback(() => {
    setShare(null);
    setState("locked");
    setKey("");
    setMessage("This share is locked. Enter the current access key to continue.");
  }, []);

  useEffect(() => {
    let active = true;
    fetch(apiUrl(`/api/shares/${shareId}`), { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (!active) return;
        if (response.status === 401) {
          setState("locked");
          setMessage(result.error ?? "Enter the current access key.");
        } else if (response.status === 404) {
          setState("missing");
        } else if (!response.ok) {
          setState("error");
          setMessage(result.error ?? "Could not load this share.");
        } else {
          setShare(result as ShareView);
          setState("ready");
        }
      })
      .catch(() => {
        if (active) {
          setState("error");
          setMessage("Could not reach the server. Check your connection and try again.");
        }
      });
    return () => { active = false; };
  }, [shareId]);

  useEffect(() => {
    if (state !== "ready") return;
    const clearLockTimer = () => {
      if (lockTimer.current !== null) window.clearTimeout(lockTimer.current);
      lockTimer.current = null;
    };
    const resetLockTimer = () => {
      clearLockTimer();
      lockTimer.current = window.setTimeout(lock, LOCK_AFTER_MS);
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        clearLockTimer();
        lock();
      } else {
        resetLockTimer();
      }
    };

    resetLockTimer();
    document.addEventListener("visibilitychange", onVisibilityChange);
    for (const event of ["pointerdown", "keydown", "touchstart"]) {
      window.addEventListener(event, resetLockTimer, { passive: true });
    }
    return () => {
      clearLockTimer();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      for (const event of ["pointerdown", "keydown", "touchstart"]) {
        window.removeEventListener(event, resetLockTimer);
      }
    };
  }, [state, lock]);

  async function unlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(apiUrl(`/api/shares/${shareId}/unlock`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key }),
      });
      const result = await response.json();
      if (!response.ok) {
        setMessage(result.error ?? "That key did not work.");
        return;
      }
      setShare(result as ShareView);
      setState("ready");
      setKey("");
    } catch {
      setMessage("Could not reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function copyCode() {
    if (!share) return;
    try {
      await navigator.clipboard.writeText(share.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setMessage("Clipboard access failed. Select and copy the code manually.");
    }
  }

  return (
    <main className="app-shell">
      {state === "loading" && <div className="center-state"><span className="spinner" />Opening your snippet…</div>}
      {state === "missing" && <div className="center-state"><h1>Snippet not found</h1><p>This link may be incorrect or unavailable.</p><a className="text-link" href="/">Create a new snippet</a></div>}
      {state === "error" && <div className="center-state"><h1>Couldn’t open this snippet</h1><p>{message}</p><a className="text-link" href="/">Back to CodeShare</a></div>}
      {state === "locked" && (
        <section className="lock-card">
          <div className="lock-icon" aria-hidden="true">⌑</div>
          <div className="eyebrow">A quick security check</div>
          <h1>Enter the access key</h1>
          <p>{message || "This snippet needs its current access key."}</p>
          <form onSubmit={unlock}>
            <label htmlFor="access-key">Access key</label>
            <input id="access-key" value={key} onChange={(event) => setKey(event.target.value.toUpperCase())} placeholder="Enter the 16-character key" autoComplete="off" autoFocus maxLength={16} required />
            {message && <p className="inline-error" role="alert">{message}</p>}
            <button className="share-button full-button" type="submit" disabled={busy || key.length !== 16}>{busy ? "Checking key…" : "Unlock snippet"} <span aria-hidden="true">→</span></button>
          </form>
          <a className="text-link" href="/">Make your own snippet</a>
        </section>
      )}
      {state === "ready" && share && (
        <section className="shared-workspace">
          <div className="shared-heading">
            <div><div className="eyebrow">Shared snippet</div><h1>{share.title}</h1></div>
            <button className="copy-button" type="button" onClick={copyCode}>{copied ? "Copied" : "Copy code"}</button>
          </div>
          <div className="editor-card shared-editor">
            <div className="editor-toolbar"><span className="language-pill">{share.language}</span><span className="read-only-label"><span className="live-dot" /> Read only</span></div>
            <div className="code-entry view-code">
              <div className="line-gutter" aria-hidden="true">{share.code.split("\n").map((_, index) => <span key={index}>{index + 1}</span>)}</div>
              <pre style={{ color: textColors[share.textColor] }}><code>{share.code}</code></pre>
            </div>
          </div>
          <p className="shared-note">This snippet locks when you switch tabs or after 5 minutes of inactivity.</p>
          {message && <p className="error-message" role="alert">{message}</p>}
        </section>
      )}
    </main>
  );
}
