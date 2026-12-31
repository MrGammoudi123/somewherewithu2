import { notFound } from "next/navigation";
import Compare from "./compare";

export default function Page() {
  if (process.env.SWY_REVIEW_BUILD !== "true") notFound();
  return <Compare />;
}
