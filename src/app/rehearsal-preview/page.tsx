import { notFound } from "next/navigation";
import RehearsalPreview from "./preview";

/** Build-time gate. This route does not import or access the database. */
export default function Page() {
  if (process.env.SWY_REVIEW_BUILD !== "true") notFound();
  return <RehearsalPreview />;
}
