import { redirect } from "next/navigation";

/** The bed is now part of Darna; old direct links return to the game. */
export default function Page() { redirect("/"); }
