"use client";
import Link from "next/link";
import { useMemo, useSyncExternalStore } from "react";
import Bedroom from "@/m010/bedroom/Bedroom";
import { DemoBedroom, DEMO_PEOPLE } from "@/m010/bedroom/link";
import type { ActKind, Role } from "@/m010/bedroom/state";
import { LABEL } from "@/m010/bedroom/words";

const never = () => () => {};

export default function Preview() {
  const query = useSyncExternalStore(never, () => window.location.search, () => null);
  if (query === null) return <main className="min-h-dvh bg-[#14102c]" />;
  return <Screens query={query} />;
}

function Screens({ query }: { query: string }) {
  const q = new URLSearchParams(query);
  const duo = q.has("duo");
  const role: Role = q.get("as") === "host" ? "host" : "guest";
  const world = useMemo(() => new DemoBedroom(), []);
  const links = useMemo(() => (duo ? [world.link("guest", false), world.link("host", false)] : [world.link(role, true)]), [world, duo, role]);
  const mate = DEMO_PEOPLE[role === "host" ? "guest" : "host"].name;

  if (duo)
    return (
      <main className="fixed inset-0 grid grid-rows-2 gap-1 bg-black landscape:grid-cols-2 landscape:grid-rows-1">
        {links.map((l, i) => (
          <section key={i} className="relative min-h-0 min-w-0">
            <Bedroom link={l} embedded />
            <p className="pointer-events-none absolute left-1/2 top-12 z-10 -translate-x-1/2 bg-[#28204b]/90 px-2 text-xs text-white">{i ? "Iheb’s screen" : "Maram’s screen"}</p>
          </section>
        ))}
      </main>
    );

  const asks: ActKind[] = ["cuddle", "kiss", "pillowfight", "breakfast"];
  return (
    <main className="fixed inset-0 flex flex-col bg-black">
      <div className="flex flex-wrap items-center gap-1 bg-[#28204b] px-2 py-1 text-xs text-white">
        <Link href="/m010" prefetch={false} className="mr-1 font-bold underline">Preview hub</Link>
        <span>{mate} asks you:</span>
        {asks.map((k) => (
          <button key={k} type="button" data-testid={`bot-${k}`} className="min-h-8 bg-[#574580] px-2 hover:bg-[#6b57a0]" onClick={() => world.botAsks(k)}>{LABEL[k]}</button>
        ))}
      </div>
      <div className="min-h-0 flex-1">
        <Bedroom link={links[0]} embedded />
      </div>
    </main>
  );
}
