import { notFound } from "next/navigation";
import Link from "next/link";

/** Review hub: build-time gate, synthetic data only, never touches the database. */
export default function Page() {
  if (process.env.SWY_REVIEW_BUILD !== "true") notFound();
  const home = "/rehearsal-preview?as=guest&place=home&hour=22";
  const links: [string, string, string][] = [
    ["/m010/bedroom?duo", "Bedroom · both screens", "Play Maram and Iheb side by side. Ask on one screen, accept on the other."],
    ["/m010/bedroom?as=guest", "Bedroom · with a simulated partner", "Iheb accepts what you ask, and can ask you too."],
    [home, "Inside the world", "Walk to the bed in Darna and use the button at the top right."],
    ["/m010/compare", "Before / after", "The same island with M010 off and on, plus measured numbers."],
  ];
  return (
    <main className="min-h-dvh bg-[#14102c] px-4 py-10 text-[#fff3e0]">
      <div className="mx-auto max-w-md">
        <p className="text-sm font-bold text-[#ffc4da]">Isolated preview · synthetic data · nothing is saved</p>
        <h1 className="pixel-font mt-1 text-5xl">Somewhere With You</h1>
        <p className="pixel-font text-2xl text-[#ffd27a]">M010: the bedroom</p>
        <ul className="mt-6 space-y-2">
          {links.map(([href, title, text]) => (
            <li key={href}>
              <Link prefetch={false} href={href} className="block border-2 border-[#1b1534] bg-[#3a2c68] p-3 hover:bg-[#4a3d80] focus-visible:outline-2 focus-visible:outline-[#ffd27a]">
                <b>{title}</b>
                <span className="block text-sm text-[#cfc6ee]">{text}</span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-6 text-sm">
          <a className="underline" href="/downloads/m010-overlay.zip" download>Download the integration overlay (ZIP)</a>
        </p>
      </div>
    </main>
  );
}
