"use client";

import { FormEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import { HocuspocusProvider } from "@hocuspocus/provider";
import * as Y from "yjs";
import { apiUrl } from "@/lib/api";
import { isTextColor, textColorOptions, textColors, type TextColor } from "@/lib/text-colors";

const languages = ["plaintext", "javascript", "typescript", "python", "html", "css", "json", "sql", "bash"];

type ShareView = {
  id: string;
  title: string;
  code: string;
  language: string;
  textColor: TextColor;
  share_count: number;
  expiresAt: string;
};

type LoadState = "loading" | "ready" | "locked" | "error";
const accessKeyStorageKey = (shareId: string) => `codeshare-access-key:${shareId}`;

// Lock instantly when the tab is hidden (tab switch / minimize) or the window loses focus.
// Lock after this much time with no mouse/keyboard/touch/scroll activity on the page.
// 0 disables the idle lock (only tab switch / minimize / focus loss will lock).
const IDLE_LOCK_MS = 2 * 60 * 1000;
const activityEvents = ["mousemove", "mousedown", "keydown", "touchstart", "wheel", "scroll"] as const;

export default function SharedCode({ shareId }: { shareId: string }) {
  const [share, setShare] = useState<ShareView | null>(null);
  const [state, setState] = useState<LoadState>("loading");
  const [key, setKey] = useState("");
  const [code, setCode] = useState("");
  const [language, setLanguage] = useState("plaintext");
  const [textColor, setTextColor] = useState<TextColor>("dark");
  const [connectionStatus, setConnectionStatus] = useState("Connecting…");
  const [linkCopied, setLinkCopied] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const documentRef = useRef<Y.Doc | null>(null);
  const codeRef = useRef("");
  const gutterRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const selectionRef = useRef<[number, number] | null>(null);
  const localEditRef = useRef(false);

  useLayoutEffect(() => {
    const textarea = textareaRef.current;
    const selection = selectionRef.current;
    if (textarea && selection && window.document.activeElement === textarea) {
      textarea.setSelectionRange(...selection);
      selectionRef.current = null;
    }
  }, [code]);

  useEffect(() => {
    let active = true;
    const storageKey = accessKeyStorageKey(shareId);
    let savedKey = "";
    try {
      savedKey = window.localStorage.getItem(storageKey) ?? "";
    } catch {
      // Continue with manual key entry when browser storage is unavailable.
    }

    fetch(apiUrl(`/api/shares/${shareId}`), {
      cache: "no-store",
      headers: savedKey ? { "x-access-key": savedKey } : undefined,
    })
      .then(async (response) => {
        const result = await response.json();
        if (!active) return;
        if (response.status === 401) {
          try {
            window.localStorage.removeItem(storageKey);
          } catch {
            // Ignore unavailable browser storage.
          }
          setState("locked");
          setMessage(result.error ?? "Enter the current access key or master key.");
        } else if (response.status === 404) {
          window.location.replace("/");
        } else if (!response.ok) {
          setState("error");
          setMessage(result.error ?? "Could not load this share.");
        } else {
          setShare(result as ShareView);
          setCode((result as ShareView).code);
          codeRef.current = (result as ShareView).code;
          setLanguage((result as ShareView).language);
          setTextColor((result as ShareView).textColor);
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
    if (state !== "ready" || !share) return;
    const expiryDelay = new Date(share.expiresAt).getTime() - Date.now();
    if (expiryDelay <= 0) {
      window.location.replace("/");
      return;
    }
    const document = new Y.Doc();
    documentRef.current = document;
    const expiryTimer = window.setTimeout(() => window.location.replace("/"), expiryDelay);
    const base = new URL(apiUrl("/"), window.location.href);
    base.protocol = base.protocol === "https:" ? "wss:" : "ws:";
    const provider = new HocuspocusProvider({ url: base.origin, name: shareId, document, sessionAwareness: false });
    const sharedCode = document.getText("code");
    const settings = document.getMap<string>("settings");
    const onTextChange = (event: Y.YTextEvent) => {
      const textarea = textareaRef.current;
      if (!localEditRef.current && textarea && window.document.activeElement === textarea) {
        let start = textarea.selectionStart;
        let end = textarea.selectionEnd;
        let index = 0;
        for (const change of event.delta) {
          if (change.retain !== undefined) index += change.retain;
          else if (change.insert !== undefined) {
            const length = typeof change.insert === "string" ? change.insert.length : 0;
            if (index <= start) start += length;
            if (index <= end) end += length;
            index += length;
          } else if (change.delete !== undefined) {
            if (index < start) start -= Math.min(change.delete, start - index);
            if (index < end) end -= Math.min(change.delete, end - index);
          }
        }
        selectionRef.current = [start, end];
      }
      const next = sharedCode.toString();
      codeRef.current = next;
      setCode(next);
    };
    const onSettingsChange = () => {
      const nextLanguage = settings.get("language");
      const nextColor = settings.get("textColor");
      if (typeof nextLanguage === "string") setLanguage(nextLanguage);
      if (isTextColor(nextColor)) setTextColor(nextColor);
    };
    const onStatus = ({ status }: { status: string }) => setConnectionStatus(status === "connected" ? "Live" : "Reconnecting…");
    sharedCode.observe(onTextChange);
    settings.observe(onSettingsChange);
    provider.on("status", onStatus);
    provider.on("synced", () => setConnectionStatus("Live"));
    return () => {
      window.clearTimeout(expiryTimer);
      sharedCode.unobserve(onTextChange);
      settings.unobserve(onSettingsChange);
      provider.off("status", onStatus);
      provider.destroy();
      document.destroy();
      documentRef.current = null;
    };
  }, [share, shareId, state]);

  useEffect(() => {
    if (state !== "ready") return;
    let idleTimer = 0;

    const lock = () => {
      try {
        window.localStorage.removeItem(accessKeyStorageKey(shareId));
      } catch {
        // Ignore unavailable browser storage.
      }
      setShare(null);
      setCode("");
      codeRef.current = "";
      setKey("");
      setMessage("You left this snippet, so it was locked. Enter the access key to continue.");
      setState("locked");
    };
    const resetIdle = () => {
      if (IDLE_LOCK_MS <= 0) return;
      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(lock, IDLE_LOCK_MS);
    };
    const onVisibility = () => { if (document.visibilityState === "hidden") lock(); };

    if (document.visibilityState === "hidden") {
      lock();
      return;
    }
    resetIdle();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", lock);
    activityEvents.forEach((name) => window.addEventListener(name, resetIdle, { passive: true, capture: true }));
    return () => {
      window.clearTimeout(idleTimer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", lock);
      activityEvents.forEach((name) => window.removeEventListener(name, resetIdle, { capture: true }));
    };
  }, [shareId, state]);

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
      try {
        window.localStorage.setItem(accessKeyStorageKey(shareId), key);
      } catch {
        // The snippet is unlocked even if browser storage is unavailable.
      }
      setShare(result as ShareView);
      setCode((result as ShareView).code);
      setLanguage((result as ShareView).language);
      setTextColor((result as ShareView).textColor);
      setState("ready");
      setKey("");
    } catch {
      setMessage("Could not reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  function editCode(value: string) {
    const document = documentRef.current;
    if (document) {
      const current = document.getText("code").toString();
      let start = 0;
      while (start < current.length && start < value.length && current[start] === value[start]) start += 1;
      let end = 0;
      while (end < current.length - start && end < value.length - start && current[current.length - 1 - end] === value[value.length - 1 - end]) end += 1;
      localEditRef.current = true;
      try {
        document.transact(() => {
          const removed = current.length - start - end;
          if (removed) document.getText("code").delete(start, removed);
          const inserted = value.slice(start, value.length - end);
          if (inserted) document.getText("code").insert(start, inserted);
        });
      } finally {
        localEditRef.current = false;
      }
    }
    setCode(value);
    codeRef.current = value;
  }

  function editSettings(nextLanguage: string, nextTextColor: TextColor) {
    const settings = documentRef.current?.getMap<string>("settings");
    if (settings) documentRef.current?.transact(() => {
      settings.set("language", nextLanguage);
      settings.set("textColor", nextTextColor);
    });
    setLanguage(nextLanguage);
    setTextColor(nextTextColor);
  }

  async function shareLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setLinkCopied(true);
      window.setTimeout(() => setLinkCopied(false), 1800);
    } catch {
      setMessage("Clipboard access failed. Copy the link from your address bar.");
    }
  }

  return (
    <main className="app-shell shared-app">
      {state === "loading" && <div className="center-state"><span className="spinner" />Opening your snippet…</div>}
      {state === "error" && <div className="center-state"><h1>Couldn’t open this snippet</h1><p>{message}</p><a className="text-link" href="/">Back to Watching You</a></div>}
      {state === "locked" && (
        <section className="lock-card">
          <div className="lock-icon" aria-hidden="true">⌑</div>
          <div className="eyebrow">A quick security check</div>
          <h1>Enter an access key</h1>
          <p>{message || "Use the current access key or master key."}</p>
          <form onSubmit={unlock}>
            <label htmlFor="access-key">Access key or master key</label>
            <input id="access-key" value={key} onChange={(event) => setKey(event.target.value.toUpperCase())} placeholder="Enter your key" autoComplete="off" autoFocus required />
            {message && <p className="inline-error" role="alert">{message}</p>}
            <button className="share-button full-button" type="submit" disabled={busy || !key}>{busy ? "Checking key…" : "Unlock snippet"} <span aria-hidden="true">→</span></button>
          </form>
          <a className="text-link" href="/">Make your own snippet</a>
        </section>
      )}
      {state === "ready" && share && (
        <section className="shared-workspace">
          <div className="editor-card shared-editor">
            <div className="editor-toolbar">
              <div className="toolbar-controls">
                <label className="language-select"><span className="sr-only">Language</span><select value={language} onChange={(event) => editSettings(event.target.value, textColor)}>{languages.map((item) => <option key={item}>{item}</option>)}</select></label>
                <label className="text-color-select"><span className="sr-only">Code text color</span><span className="color-preview" style={{ backgroundColor: textColors[textColor] }} /><select value={textColor} onChange={(event) => { if (isTextColor(event.target.value)) editSettings(language, event.target.value); }}>{textColorOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
              </div>
              <div className="shared-toolbar-actions"><span className="save-status" role="status">{linkCopied ? "Link copied" : connectionStatus}</span><button className="copy-button" type="button" onClick={shareLink}>{linkCopied ? "Copied" : "Share code ↗"}</button></div>
            </div>
            <div className="code-entry view-code">
              <div className="line-gutter" ref={gutterRef} aria-hidden="true">{code.split("\n").map((_, index) => <span key={index}>{index + 1}</span>)}</div>
              <label className="sr-only" htmlFor="shared-code">Shared code. Anyone with this link can edit.</label>
              <textarea ref={textareaRef} id="shared-code" value={code} onChange={(event) => editCode(event.target.value)} onScroll={(event) => { if (gutterRef.current) gutterRef.current.scrollTop = event.currentTarget.scrollTop; }} spellCheck={false} maxLength={100_000} style={{ color: textColors[textColor] }} />
            </div>
          </div>
        </section>
      )}
    </main>
  );
}
