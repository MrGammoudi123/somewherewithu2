// Preloaded into `next start` for measurements only: counts real SQL statements, bytes returned by
// the database, request wall time and response bytes. Writes a JSON snapshot twice a second.
const fs = require("node:fs"), http = require("node:http"), Module = require("node:module");
const s = { reads: 0, writes: 0, other: 0, dbBytes: 0, requests: 0, api: 0, ms: 0, out: 0, in: 0, routes: {} };
const load = Module._load;
const patched = new WeakSet();
Module._load = function (request, ...rest) {
  const mod = load.call(this, request, ...rest);
  if (request === "pg" && mod.Client && !patched.has(mod.Client)) {
    patched.add(mod.Client);
    const query = mod.Client.prototype.query;
    mod.Client.prototype.query = function (q, ...args) {
      const text = String(q?.text ?? q).trim().toLowerCase();
      if (/^(insert|update|delete)/.test(text)) s.writes++; else if (text.startsWith("select")) s.reads++; else s.other++;
      const done = (r) => { try { s.dbBytes += JSON.stringify(r?.rows ?? []).length; } catch {} };
      const last = args[args.length - 1];
      if (typeof last === "function") args[args.length - 1] = (e, r) => { done(r); last(e, r); };
      const out = query.call(this, q, ...args);
      if (out?.then) out.then(done, () => {});
      return out;
    };
  }
  return mod;
};
const emit = http.Server.prototype.emit;
http.Server.prototype.emit = function (name, req, res) {
  if (name === "request") {
    const t = process.hrtime.bigint(), api = req.url.startsWith("/api/") && !req.url.startsWith("/api/health");
    let out = 0;
    for (const k of ["write", "end"]) { const f = res[k]; res[k] = function (c, ...a) { if (c && typeof c !== "function") out += Buffer.byteLength(c); return f.call(this, c, ...a); }; }
    res.on("finish", () => {
      s.requests++; s.out += out; s.in += Number(req.headers["content-length"] ?? 0);
      if (api) { s.api++; s.ms += Number(process.hrtime.bigint() - t) / 1e6; const r = req.url.split("?")[0]; s.routes[r] = (s.routes[r] ?? 0) + 1; }
    });
  }
  return emit.apply(this, arguments);
};
if (process.env.SWY_COUNT_FILE) setInterval(() => fs.writeFileSync(process.env.SWY_COUNT_FILE, JSON.stringify(s)), 500).unref();
