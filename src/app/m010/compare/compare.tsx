"use client";
import Link from "next/link";
import { useState } from "react";

const PLACES = { River: "arrival", Plaza: "plaza", Home: "home" } as const;
const HOURS = { Day: 11, Sunset: 18.4, Night: 22 } as const;

/** Headless Chromium with software WebGL, three alternating runs, lowest–highest. */
const MEASURED: [scene: string, fpsOff: string, fpsOn: string, loadOff: string, loadOn: string][] = [
  ["Desktop · plaza day", "36.5–42.4", "40.8–44.5", "1468–1584", "1329–1463"],
  ["Desktop · plaza night", "20.5–24.7", "21.0–25.3", "1573–1765", "1500–1882"],
  ["Desktop · river day", "31.4–36.2", "30.9–35.0", "1347–1530", "1240–1330"],
  ["Desktop · river night", "19.0–21.9", "18.9–20.9", "1500–1879", "1525–1779"],
  ["Desktop · home", "25.3–34.3", "31.7–33.5", "1186–1457", "1258–1484"],
  ["Phone · plaza day", "60", "60", "1197–1696", "1169–1255"],
  ["Phone · plaza night", "47.2–55.9", "47.8–54.2", "1322–1449", "1288–1548"],
  ["Phone · river day", "60", "60", "1115–1218", "1124–1253"],
  ["Phone · river night", "45.8–58.2", "46.5–53.3", "1298–1638", "1336–1578"],
  ["Phone · home", "60", "60", "1076–1175", "1090–1167"],
];

export default function Compare() {
  const [place, setPlace] = useState<keyof typeof PLACES>("River");
  const [time, setTime] = useState<keyof typeof HOURS>("Day");
  const src = `/rehearsal-preview?as=guest&frame&mid=locked&place=${PLACES[place]}&hour=${HOURS[time]}`;
  const chip = (label: string, on: boolean, press: () => void) => (
    <button key={label} type="button" aria-pressed={on} onClick={press} className={`min-h-11 border-2 border-[#1b1534] px-4 font-bold ${on ? "bg-[#d99a45] text-[#2a1a0c]" : "bg-[#4a3d80]"}`}>{label}</button>
  );
  return (
    <main className="min-h-dvh bg-[#14102c] p-3 text-[#fff3e0]">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/m010" prefetch={false} className="mr-2 font-bold underline">Preview hub</Link>
          {(Object.keys(PLACES) as (keyof typeof PLACES)[]).map((p) => chip(p, place === p, () => setPlace(p)))}
          {(Object.keys(HOURS) as (keyof typeof HOURS)[]).map((t) => chip(t, time === t, () => setTime(t)))}
        </div>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          {([["Before (M010 off)", "&m010=off"], ["After (M010 on)", ""]] as const).map(([title, extra]) => (
            <figure key={title}>
              <figcaption className="mb-1 text-sm font-bold text-[#ffc4da]">{title}</figcaption>
              <iframe title={title} src={src + extra} className="h-[60dvh] w-full border-2 border-[#1b1534]" />
            </figure>
          ))}
        </div>
        <h2 className="pixel-font mt-6 text-3xl">Measured</h2>
        <p className="max-w-2xl text-sm text-[#cfc6ee]">Headless Chromium rendering in software, not a real phone or GPU. Use these to compare off with on, not as the speed you will see. Three runs each, lowest to highest; several FPS of difference between runs is normal here.</p>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full max-w-2xl text-left text-sm">
            <thead><tr className="text-[#ffd27a]"><th className="py-1">Scene</th><th>FPS off</th><th>FPS on</th><th>Load ms off</th><th>Load ms on</th></tr></thead>
            <tbody>
              {MEASURED.map(([name, a, b, c, d]) => (
                <tr key={name} className="border-t border-[#3a2c68]"><td className="py-1">{name}</td><td>{a}</td><td>{b}</td><td>{c}</td><td>{d}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
