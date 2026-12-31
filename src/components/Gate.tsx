"use client";
import { gameRequest } from "@/lib/game-request";
import { useState } from "react";
import { T } from "@/i18n/tn";
import Backdrop from "./Backdrop";
import Icon from "./Icon";

export default function Gate({ onEnter, notice = "" }: { onEnter: () => void; notice?: string }) {
  const [code, setCode] = useState("");
  const [err, setErr] = useState(notice);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const r = await gameRequest("/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code }) });
      if (r.ok) return onEnter();
      const d = (await r.json().catch(() => ({}))) as { error?: string };
      setErr(d.error ?? T.err.generic);
    } catch {
      setErr(T.err.offline);
    }
    setBusy(false);
  }

  return (
    <Backdrop>
      <div className="fadeup w-full max-w-sm text-center">
        <p className="pixel-font text-xl text-[#ffc4da]">{T.gate.tagline}</p>
        <h1 className="pixel-font mt-2 text-6xl leading-[0.95] sm:text-7xl" style={{ textShadow: "0 4px 0 #4a3270, 0 8px 0 rgba(10,13,42,.6)" }}>
          Somewhere
          <br />
          With You
        </h1>
        <p className="mx-auto mt-4 max-w-xs text-[#ffeedd]" style={{ textShadow: "0 1px 0 #0a0d2a" }}>{T.gate.sub}</p>
        <form onSubmit={submit} className="panel mt-7 p-5 text-left">
          <label className="pixel-font mb-2 block text-lg text-[#ffe0ec]" htmlFor="code">{T.gate.label}</label>
          <input id="code" className="input text-center text-lg tracking-widest" autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="••••-••••-••••" value={code} onChange={(e) => setCode(e.target.value)} />
          {err && <p role="alert" className="mt-3 text-center text-sm text-[#ffb3c4]">{err}</p>}
          <button className="btn btn-primary mt-4 w-full !min-h-12 text-lg" disabled={busy || code.trim().length < 4}>
            <Icon name="door" size={22} /> {busy ? T.gate.opening : T.gate.open}
          </button>
          <p className="mt-3 text-center text-xs text-[#ffeedd]/75">{T.gate.foot}</p>
        </form>
      </div>
    </Backdrop>
  );
}
