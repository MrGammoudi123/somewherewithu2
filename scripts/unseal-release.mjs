import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve, join, relative, isAbsolute } from "node:path";
import { createDecipheriv } from "node:crypto";
import { gunzipSync } from "node:zlib";

if (process.env.VERCEL_ENV === "production" && process.env.SWY_INDEPENDENT_COPY !== "1") {
  const raw = process.env.SWY_RELEASE_KEY_0091;
  if (!raw) throw new Error("Required release key missing");
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) throw new Error("Invalid release key");
  const envelope = JSON.parse(readFileSync("release/009.sealed.json", "utf8"));
  if (envelope.v !== 1) throw new Error("Invalid release format");
  const dec = createDecipheriv("aes-256-gcm",key,Buffer.from(envelope.iv,"base64"));
  dec.setAuthTag(Buffer.from(envelope.tag,"base64"));
  const files = JSON.parse(gunzipSync(Buffer.concat([dec.update(Buffer.from(envelope.data,"base64")),dec.final()])).toString("utf8"));
  if (!Array.isArray(files) || files.length !== 46) throw new Error("Invalid release manifest");
  const root = process.cwd();
  const allowed = /^(?:src\/|confidential\/|tests\/|scripts\/|docs\/|next\.config\.ts$|CHANGELOG\.md$|\.gitignore$|\.vercelignore$)/;
  const seen = new Set();
  for (const [file,content] of files) {
    const dest = resolve(root,file), rel=relative(root,dest);
    if (typeof file!=="string" || typeof content!=="string" || !allowed.test(file) || rel.startsWith("..") || isAbsolute(rel) || seen.has(dest)) throw new Error("Invalid release path");
    seen.add(dest); mkdirSync(dirname(dest),{recursive:true});writeFileSync(dest,content);
  }
  console.log("Authenticated production release restored.");
}
