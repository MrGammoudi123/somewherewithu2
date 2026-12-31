"use client";
import { useState } from "react";
import Creator from "./Creator";
import Gate from "./Gate";
import GameView, { type Info } from "./GameView";
import Intro from "./Intro";

type Stage = "gate" | "intro" | "creator" | "game" | "edit";

export default function App({ initial, notice }: { initial: Info | null; notice?: string }) {
  const [info, setInfo] = useState<Info | null>(initial);
  const [stage, setStage] = useState<Stage>(initial ? (initial.me.onboarded ? "game" : "intro") : "gate");

  async function load(): Promise<Info | null> {
    const r = await fetch("/api/me", { cache: "no-store" });
    if (!r.ok) return null;
    const d = (await r.json()) as Info;
    setInfo(d);
    return d;
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setInfo(null);
    setStage("gate");
  }

  if (stage === "gate" || !info)
    return (
      <Gate
        notice={notice}
        onEnter={async () => {
          const d = await load();
          setStage(d ? (d.me.onboarded ? "game" : "intro") : "gate");
        }}
      />
    );
  if (stage === "intro") return <Intro name={info.me.name} onDone={() => setStage("creator")} />;
  if (stage === "creator")
    return (
      <Creator
        initialName={info.me.name}
        initial={info.me.appearance}
        onDone={async () => {
          await load();
          setStage("game");
        }}
      />
    );
  if (stage === "edit")
    return (
      <Creator
        initialName={info.me.name}
        initial={info.me.appearance}
        onCancel={() => setStage("game")}
        onDone={() => window.location.reload()}
      />
    );
  return <GameView info={info} onLogout={logout} onEditLook={() => setStage("edit")} />;
}
