"use client";

import { useEffect, useState } from "react";
import { apiUrl } from "@/lib/api";

type ManagerInfo = {
  id: string;
  title: string;
  key: string;
  time_shared: string;
  share_count: number;
};

export default function ShareManager({ shareId }: { shareId: string }) {
  const [info, setInfo] = useState<ManagerInfo | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const token = window.location.hash.slice(1);
    if (!token) {
      setError("This private manager link is incomplete. Use the full link you received when creating the snippet.");
      return;
    }

    fetch(apiUrl(`/api/shares/${shareId}/manage`), {
      cache: "no-store",
      headers: { "x-manager-token": token },
    })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Could not load the current key.");
        setInfo(result as ManagerInfo);
      })
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not load the current key."));
  }, [shareId]);

  async function copyKey() {
    if (!info) return;
    try {
      await navigator.clipboard.writeText(info.key);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Clipboard access failed. Select and copy the key manually.");
    }
  }

  return (
    <main className="app-shell">
      <section className="lock-card manager-card">
        <div className="lock-icon" aria-hidden="true">⌑</div>
        <div className="eyebrow">Private link</div>
        <h1>Access key manager</h1>
        {info ? (
          <>
            <p>Current key for <strong>{info.title}</strong>. This key rotates every 45 minutes.</p>
            <div className="manager-key"><code>{info.key}</code><button className="copy-button" onClick={copyKey} type="button">{copied ? "Copied" : "Copy key"}</button></div>
            <p className="manager-meta">Shared {info.share_count} {info.share_count === 1 ? "time" : "times"} · Key updated {new Date(info.time_shared).toLocaleString()}</p>
          </>
        ) : error ? <p className="inline-error" role="alert">{error}</p> : <p><span className="spinner" /> Loading current key…</p>}
        <p className="manager-warning">Anyone with this private manager link can reveal the access key. Don’t forward it with the public share link.</p>
      </section>
    </main>
  );
}
