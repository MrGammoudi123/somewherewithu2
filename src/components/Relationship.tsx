"use client";
import Modal from "./Modal";
import Icon from "./Icon";
import { T } from "@/i18n/tn";
import { relationshipDuration } from "@/lib/relationship";

export default function Relationship({ startDate, now, names, sample, onClose }: {
  startDate: string; now: number; names: string[]; sample?: boolean; onClose: () => void;
}) {
  const r = T.relationship;
  const elapsed = relationshipDuration(startDate, now);
  const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(startDate + "T00:00:00Z"));
  return (
    <Modal title={r.title} icon="heart" onClose={onClose}>
      <div className="border-2 border-[#b06898]/65 bg-gradient-to-b from-[#503465] to-[#2b234d] px-3 py-4 text-center shadow-inner">
        <div className="mx-auto flex w-fit items-center justify-center gap-3 text-[#ffb0cf]">
          <span className="text-[#ffe0a0]">✦</span><Icon name="heart" size={36} /><span className="text-[#ffe0a0]">✦</span>
        </div>
        <p className="mt-2 text-lg font-bold text-[#ffe0a0]">{names.join(" & ")}</p>
        <p className="mt-1 text-xs text-[#ffeedd]/85">{r.since(date)}</p>
        {elapsed ? <>
          <div className="my-4 grid grid-cols-3 gap-1.5" aria-label={r.label}>
            {([[r.years, elapsed.years], [r.months, elapsed.months], [r.days, elapsed.days]] as const).map(([label, value]) => (
              <div key={label} className="border-2 border-[#6f5aa6] bg-[#28204b] px-1 py-3">
                <p className="pixel-font text-3xl leading-none text-[#ffd27a]">{value}</p>
                <p className="mt-1 text-xs font-bold text-[#ffeedd]">{label}</p>
              </div>
            ))}
          </div>
          <p className="font-bold text-[#ffc4da]">{r.total(elapsed.totalDays.toLocaleString("en-US"))}</p>
          <p className="mt-3 text-sm text-[#ffeedd]">{r.message}</p>
        </> : <p className="mt-3 text-sm text-[#ffeedd]">{r.beginning}</p>}
        <p className="mt-3 text-xs text-[#ffeedd]/65">{sample ? r.sample : r.clock}</p>
      </div>
    </Modal>
  );
}
