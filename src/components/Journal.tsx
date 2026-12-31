"use client";
import { gameRequest } from "@/lib/game-request";
import { useCallback, useEffect, useState } from "react";
import { T } from "@/i18n/tn";
import Modal from "./Modal";

type Entry = { id: number; title: string; body: string; at: number; author: string; mine: boolean };

async function fetchEntries(): Promise<Entry[] | string> {
  try {
    const r = await gameRequest("/api/journal", { cache: "no-store" });
    return r.ok ? ((await r.json()) as { entries: Entry[] }).entries : T.err.generic;
  } catch { return T.err.offline; }
}

export default function Journal({ onClose }: { onClose: () => void }) {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const show = useCallback((r: Entry[] | string) => { if (typeof r === "string") setErr(r); else setEntries(r); }, []);
  useEffect(() => { void fetchEntries().then(show); }, [show]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!title.trim() || !body.trim()) return setErr(T.journal.need);
    setBusy(true);
    try {
      const r = await gameRequest("/api/journal", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title, body }) });
      if (r.ok) { setTitle(""); setBody(""); setErr(""); show(await fetchEntries()); }
      else setErr(((await r.json().catch(() => ({}))) as { error?: string }).error ?? T.err.generic);
    } catch { setErr(T.err.offline); }
    setBusy(false);
  }

  return (
    <Modal title={T.journal.title} icon="journal" onClose={onClose} closeLabel={T.journal.close} wide>
      <form onSubmit={add} className="space-y-2">
        <input className="input" placeholder={T.journal.titlePh} value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />
        <textarea className="input min-h-20" placeholder={T.journal.bodyPh} value={body} maxLength={2000} onChange={(e) => setBody(e.target.value)} />
        {err && <p role="alert" className="text-sm text-[#ffb3c4]">{err}</p>}
        <button className="btn btn-primary w-full" disabled={busy}>{T.journal.save}</button>
      </form>
      <div className="mt-4 space-y-3">
        {entries?.length === 0 && <p className="py-6 text-center text-sm text-[#ffeedd]/65">{T.journal.empty}</p>}
        {entries?.map((e) => (
          <article key={e.id} className="bg-[#fff3e0] p-3 text-[#3a2a55]" style={{ boxShadow: "0 3px 0 0 #c9b590, inset 4px 0 0 0 " + (e.mine ? "#ff8fb4" : "#ffd27a") }}>
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="pixel-font text-base font-semibold">{e.title}</h3>
              <time className="shrink-0 text-xs text-[#7a6a8a]">{new Date(e.at).toLocaleDateString("fr-TN")}</time>
            </div>
            <p className="mt-1 whitespace-pre-wrap break-words text-sm">{e.body}</p>
            <p className="mt-1 text-xs font-bold text-[#a8456d]">{e.author}</p>
          </article>
        ))}
      </div>
    </Modal>
  );
}
