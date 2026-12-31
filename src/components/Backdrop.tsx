"use client";
import { useEffect, useMemo, useRef } from "react";
import { paintVista } from "@/game/interiors";

/** The starry pier itself, painted by the same code as the game, behind the invitation screens. */
export default function Backdrop({ children }: { children: React.ReactNode }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const cv = paintVista();
    cv.className = "h-full w-full object-cover object-bottom";
    cv.setAttribute("aria-hidden", "true");
    host.current?.replaceChildren(cv);
  }, []);
  const petals = useMemo(() => Array.from({ length: 12 }, (_, i) => ({ l: (i * 29.1) % 100, dur: 11 + (i % 5) * 3, delay: -(i * 2.3) })), []);
  return (
    <div className="relative min-h-dvh overflow-hidden bg-[#0a0d2a]">
      <div ref={host} className="absolute inset-0" />
      <div className="absolute inset-0 bg-gradient-to-b from-[#0a0d2a]/55 via-[#0a0d2a]/25 to-transparent" />
      {petals.map((p, i) => <span key={i} className="petal-fall" style={{ left: `${p.l}%`, animationDuration: `${p.dur}s`, animationDelay: `${p.delay}s` }} />)}
      <div className="relative z-10 grid min-h-dvh place-items-center px-4 py-8">{children}</div>
    </div>
  );
}
