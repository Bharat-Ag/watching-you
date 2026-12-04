"use client";

import { FormEvent, useEffect, useState } from "react";
import { apiUrl } from "@/lib/api";
import { isTextColor, textColorOptions, textColors, type TextColor } from "@/lib/text-colors";

const languages = ["plaintext", "javascript", "typescript", "python", "html", "css", "json", "sql", "bash"];

type CreatedShare = {
  id: string;
  key: string;
  managerToken: string;
};

export default function SnippetEditor() {
  const [title, setTitle] = useState("");
  const [language, setLanguage] = useState("javascript");
  const [textColor, setTextColor] = useState<TextColor>("dark");
  const [code, setCode] = useState("");
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [share, setShare] = useState<CreatedShare | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState("");

  useEffect(() => {
    try {
      setCode(window.localStorage.getItem("codeshare-draft") ?? "");
    } catch {
      // Keep the editor usable when browser storage is unavailable.
    }
    setDraftLoaded(true);
  }, []);

  useEffect(() => {
    if (draftLoaded) {
      try {
        window.localStorage.setItem("codeshare-draft", code);
      } catch {
        // Draft persistence is best effort.
      }
    }
  }, [code, draftLoaded]);

  async function createShare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    setShare(null);
    try {
      const response = await fetch(apiUrl("/api/shares"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, language, code, textColor }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not create this share.");
      try {
        window.localStorage.setItem(`codeshare-access-key:${result.id}`, result.key);
      } catch {
        // The share was created even if browser storage is unavailable.
      }
      setShare(result as CreatedShare);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create this share.");
    } finally {
      setBusy(false);
    }
  }

  const shareUrl = share ? `${window.location.origin}/${share.id}` : "";
  const managerUrl = share ? `${window.location.origin}/manage/${share.id}#${share.managerToken}` : "";

  async function copy(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      window.setTimeout(() => setCopied(""), 1800);
    } catch {
      setError("Clipboard access failed. Select and copy the link manually.");
    }
  }

  return (
    <main className="app-shell">
      <section className="workspace">
        <header className="intro">
          <div className="eyebrow">Watching You · simple, private snippets</div>
          <h1>A home for your code.</h1>
          <p>Paste a snippet, choose its language, and create a link you can share anywhere.</p>
        </header>
        <form className="editor-card" onSubmit={createShare}>
          <div className="editor-toolbar">
            <label className="title-field">
              <span className="sr-only">Snippet title</span>
              <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Untitled snippet" maxLength={100} />
            </label>
            <div className="toolbar-controls">
              <label className="language-select">
                <span className="sr-only">Language</span>
                <select value={language} onChange={(event) => setLanguage(event.target.value)}>
                  {languages.map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
              </label>
              <label className="text-color-select">
                <span className="sr-only">Code text color</span>
                <span className="color-preview" style={{ backgroundColor: textColors[textColor] }} />
                <select value={textColor} onChange={(event) => {
                  if (isTextColor(event.target.value)) setTextColor(event.target.value);
                }}>
                  {textColorOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </label>
            </div>
          </div>
          <div className="code-entry">
            <div className="line-gutter" aria-hidden="true">
              {Array.from({ length: Math.max(12, code.split("\n").length) }, (_, index) => <span key={index}>{index + 1}</span>)}
            </div>
            <label className="sr-only" htmlFor="code-input">Code</label>
            <textarea
              id="code-input"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              placeholder={"// Paste or write your code here\n\nfunction sayHello() {\n  console.log(\"Hello, world!\");\n}"}
              spellCheck={false}
              maxLength={100_000}
              style={{ color: textColors[textColor] }}
            />
          </div>
          <div className="editor-footer">
            <button className="share-button" type="submit" disabled={busy}>
              {busy ? "Creating link…" : "Share code"} <span aria-hidden="true">↗</span>
            </button>
          </div>
        </form>

        {error && <p className="error-message" role="alert">{error}</p>}

        {share && (
          <section className="share-result" aria-live="polite">
            <div className="result-heading">
              <span className="result-check">✓</span>
              <div><h2>Your snippet is ready</h2><p>The first visitor can open it without a key.</p></div>
            </div>
            <div className="result-row">
              <div className="result-copy"><span>Share link</span><code>{shareUrl}</code></div>
              <button className="copy-button" onClick={() => copy("link", shareUrl)} type="button">{copied === "link" ? "Copied" : "Copy link"}</button>
            </div>
            <div className="result-row">
              <div className="result-copy"><span>Current access key</span><code className="key-value">{share.key}</code></div>
              <button className="copy-button" onClick={() => copy("key", share.key)} type="button">{copied === "key" ? "Copied" : "Copy key"}</button>
            </div>
            <a className="manager-link" href={managerUrl}>Keep your private key manager link <span aria-hidden="true">↗</span></a>
            <p className="result-footnote">This link expires after 24 hours. After the first open, visitors need the current key, which changes every 45 minutes. The manager link reveals the latest key—keep it private.</p>
          </section>
        )}
      </section>
    </main>
  );
}
