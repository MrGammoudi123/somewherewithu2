/** Refuses state-changing requests that another website asked the browser to send. */
export const crossSite = (req: Request) => req.headers.get("sec-fetch-site") === "cross-site";
export const refused = () => Response.json({ error: "Request refused" }, { status: 403, headers: { "Cache-Control": "no-store" } });
