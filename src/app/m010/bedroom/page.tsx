import { notFound, redirect } from "next/navigation";

export default function Page() {
  if (process.env.SWY_REVIEW_BUILD !== "true") notFound();
  redirect("/rehearsal-preview?duo&place=home&mid=locked");
}
