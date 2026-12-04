"use client";

import { useState } from "react";
import { apiUrl } from "@/lib/api";

type CreatedShare = { id: string; key: string; managerToken: string; expiresAt: string };

export default function HomePage() {
  const [share, setShare] = useState<CreatedShare | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function createShare() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(apiUrl("/api/shares"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: "" }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not create the share.");
      try {
        window.localStorage.setItem(`codeshare-access-key:${result.id}`, result.key);
      } catch {
        // The share still works if browser storage is unavailable.
      }
      setShare(result as CreatedShare);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create the share.");
    } finally {
      setBusy(false);
    }
  }

  const shareUrl = share ? `${window.location.origin}/${share.id}` : "";
  const managerUrl = share ? `${window.location.origin}/manage/${share.id}#${share.managerToken}` : "";

  function downloadShare() {
    if (!share) return;
    const details = `Watching You share\n\nShare URL: ${shareUrl}\nAccess key: ${share.key}\nKey manager: ${managerUrl}\nExpires: ${new Date(share.expiresAt).toLocaleString()}\n`;
    const file = new Blob([details], { type: "text/plain;charset=utf-8" });
    const fileUrl = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = fileUrl;
    link.download = `watching-you-share-${share.id}.txt`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(fileUrl), 1000);
  }

  return (
    <main className="welcome-screen">
      <section className="welcome-layout">
        <div className="welcome-copy-block">
          <p className="welcome-brand"><span className="welcome-brand-mark">w.</span> Watching You</p>
          <p className="welcome-kicker"><span className="kicker-dot" /> LITTLE SNIPPETS. LONG DISTANCE.</p>
          <h1>Code is<br />better <span>shared.</span></h1>
          <p className="welcome-copy">Send a clean link to the person who needs that piece.</p>
          <button className="share-button welcome-button" type="button" onClick={createShare} disabled={busy}>{busy ? "Making your link…" : "Share code"} <span aria-hidden="true">↗</span></button>
          {error && <p className="error-message" role="alert">{error}</p>}
          <p className="welcome-note">No account needed <span>·</span> Just paste and pass it on</p>
        </div>
        <div className="welcome-art" aria-hidden="true">
          <div className="art-glow" />
          <svg viewBox="0 0 560 520" fill="none" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <linearGradient id="link-stroke" x1="121" y1="158" x2="425" y2="363" gradientUnits="userSpaceOnUse">
                <stop stopColor="#C9EF77" />
                <stop offset=".48" stopColor="#83D9B4" />
                <stop offset="1" stopColor="#7D9EEA" />
              </linearGradient>
              <linearGradient id="link-fill" x1="175" y1="166" x2="375" y2="352" gradientUnits="userSpaceOnUse">
                <stop stopColor="#C9EF77" stopOpacity=".11" />
                <stop offset="1" stopColor="#7D9EEA" stopOpacity=".025" />
              </linearGradient>
            </defs>
            <path d="M74 381c74 0 95-62 142-86 51-26 92-3 135-31 36-23 51-62 111-91" stroke="#7D8A7E" strokeOpacity=".35" strokeWidth="1.5" strokeDasharray="3 10" />
            <circle cx="74" cy="381" r="5" fill="#C9EF77" />
            <circle cx="462" cy="173" r="5" fill="#7D9EEA" />
            <g transform="rotate(-38 280 260)">
              <rect x="115" y="176" width="234" height="144" rx="72" fill="url(#link-fill)" stroke="url(#link-stroke)" strokeWidth="2" />
              <rect x="211" y="200" width="234" height="144" rx="72" fill="#151C19" stroke="url(#link-stroke)" strokeWidth="2" />
              <path d="M223 272h112" stroke="#D8E8CE" strokeOpacity=".8" strokeWidth="2" strokeLinecap="round" />
            </g>
            <path d="m128 129 5 12 12 5-12 5-5 12-5-12-12-5 12-5 5-12Z" fill="#B5A0FF" />
            <path d="m429 351 4 9 9 4-9 4-4 9-4-9-9-4 9-4 4-9Z" fill="#C9EF77" />
            <circle cx="150" cy="310" r="3" fill="#83D9B4" />
            <circle cx="399" cy="125" r="3" fill="#B5A0FF" />
          </svg>
          <span className="art-label art-label-start">YOUR CODE</span>
          <span className="art-label art-label-end">THEIR SCREEN</span>
        </div>
      </section>
      {share && (
        <div className="share-modal-backdrop" onClick={() => setShare(null)}>
          <section className="share-modal" role="dialog" aria-modal="true" aria-labelledby="share-modal-title" onClick={(event) => event.stopPropagation()}>
            <button className="modal-close" type="button" onClick={() => setShare(null)} aria-label="Close">×</button>
            <div className="eyebrow">Your link is ready</div>
            <h2 id="share-modal-title">Share away.</h2>
            <p className="modal-note">Save these details. This link works for 24 hours.</p>
            <div className="modal-detail"><span>Share URL</span><a href={shareUrl} target="_blank" rel="noreferrer">{shareUrl}</a></div>
            <div className="modal-detail"><span>Access key</span><code>{share.key}</code></div>
            <p className="modal-key-note">The key changes every 45 minutes. Your private manager link in the download provides the latest key.</p>
            <div className="modal-actions">
              <button className="share-button" type="button" onClick={downloadShare}>Download details <span aria-hidden="true">↓</span></button>
              <a className="copy-button" href={shareUrl} target="_blank" rel="noreferrer">Open share ↗</a>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
