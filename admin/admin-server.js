/* REVEALD admin console server. Separate process from server.js (which stays untouched).
   - Serves /admin (console UI) and /api/admin/* only. Run behind nginx on its own port.
   - Writes ../site-config.js (public, read by the site) and ../maintenance.on (flag nginx can use for a real 503).
   - Password: scrypt hash in env ADMIN_PASSWORD_HASH or in <DATA_DIR>/admin.json (set with set-admin-password.js).
   - Session: random token in an HttpOnly SameSite=Strict cookie, 12 h. 5 wrong passwords lock the IP for 10 min.
   - Writes require the header x-reveald-admin: 1 (no cross-site form can send it).
   - DATA_DIR defaults to ../../admin-data, outside the web root, so the hash and the log are never served.
   Env: ADMIN_PORT (8790), ADMIN_HOST (127.0.0.1), PUBLIC_ORIGIN (http://127.0.0.1:3000), TRUST_PROXY=1 behind https. */
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const WEB = path.resolve(__dirname, "..");
const DATA_DIR = path.resolve(process.env.REVEALD_ADMIN_DATA || path.join(WEB, "..", "admin-data"));
const CONFIG_FILE = path.join(WEB, "site-config.js");
const FLAG_FILE = path.join(WEB, "maintenance.on");
const PASS_FILE = path.join(DATA_DIR, "admin.json");
const LOG_FILE = path.join(DATA_DIR, "changes.json");
const PORT = Number(process.env.ADMIN_PORT || 8790);
const HOST = process.env.ADMIN_HOST || "127.0.0.1";
const PUBLIC_ORIGIN = String(process.env.PUBLIC_ORIGIN || "http://127.0.0.1:3000").replace(/\/+$/, "");
const SECURE = process.env.TRUST_PROXY === "1";
const COOKIE = "reveald_admin";

/* ---------- password + sessions ---------- */
function checkPassword(pw, stored) {
  const [alg, N, r, p, saltHex, keyHex] = String(stored || "").split("$");
  if (alg !== "scrypt" || !keyHex) return false;
  const key = crypto.scryptSync(String(pw), Buffer.from(saltHex, "hex"), 32, { N: +N, r: +r, p: +p });
  const want = Buffer.from(keyHex, "hex");
  return key.length === want.length && crypto.timingSafeEqual(key, want);
}
function storedHash() {
  if (process.env.ADMIN_PASSWORD_HASH) return process.env.ADMIN_PASSWORD_HASH;
  try {
    return JSON.parse(fs.readFileSync(PASS_FILE, "utf8")).hash || "";
  } catch (e) {
    return "";
  }
}
const sessions = new Map();
const fails = new Map();
const ipOf = (req) => (SECURE && req.headers["x-forwarded-for"] ? String(req.headers["x-forwarded-for"]).split(",")[0].trim() : req.socket.remoteAddress || "");
function locked(ip) {
  const f = fails.get(ip);
  return f && f.n >= 5 && Date.now() - f.at < 10 * 60 * 1000;
}
function sessionOk(req) {
  const m = new RegExp(`(?:^|;\\s*)${COOKIE}=([a-f0-9]{64})`).exec(req.headers.cookie || "");
  if (!m) return false;
  const exp = sessions.get(m[1]);
  if (!exp || exp < Date.now()) {
    sessions.delete(m[1]);
    return false;
  }
  return true;
}
const cookie = (v, age) => `${COOKIE}=${v}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${SECURE ? "; Secure" : ""}`;

/* ---------- config read / validate / write ---------- */
const DEFAULTS = {
  mode: "live",
  maintenanceNote: "",
  devNote: "",
  notice: "",
  links: { x: "", github: "", telegram: "" },
  token: { ticker: "", ca: "", explorerAddressUrl: "", venue: "Pons launchpad", network: "Robinhood Chain", chainId: 4663, launchUrl: "" },
  contracts: [],
  updatedAt: null,
};
function readConfig() {
  try {
    const src = fs.readFileSync(CONFIG_FILE, "utf8");
    const m = /window\.REVEALD_SITE\s*=\s*(\{[\s\S]*\})\s*;?\s*$/.exec(src);
    const j = m ? JSON.parse(m[1]) : {};
    return Object.assign({}, DEFAULTS, j, {
      links: Object.assign({}, DEFAULTS.links, j.links || {}),
      token: Object.assign({}, DEFAULTS.token, j.token || {}),
      contracts: Array.isArray(j.contracts) ? j.contracts : [],
    });
  } catch (e) {
    return JSON.parse(JSON.stringify(DEFAULTS));
  }
}
const isAddr = (s) => /^0x[0-9a-fA-F]{40}$/.test(String(s || ""));
const str = (v, max) => String(v == null ? "" : v).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
function httpsUrl(v, hosts, field, errs) {
  const s = str(v, 300);
  if (!s) return "";
  try {
    const u = new URL(s);
    if (u.protocol !== "https:") throw 0;
    if (hosts && !hosts.some((h) => u.hostname === h || u.hostname.endsWith("." + h))) throw 0;
    return u.toString();
  } catch (e) {
    errs[field] = hosts ? `Use an https link on ${hosts.join(" or ")}.` : "Use a full https:// link.";
    return "";
  }
}
const MODES = ["live", "maintenance", "development"];
const MODE_LOG = { live: "Back live", maintenance: "Maintenance on", development: "Development mode on" };
function validate(input) {
  const errs = {};
  const c = input && typeof input === "object" ? input : {};
  const L = c.links || {},
    K = c.token || {};
  const out = {
    mode: MODES.includes(c.mode) ? c.mode : "live",
    maintenanceNote: str(c.maintenanceNote, 200),
    devNote: str(c.devNote, 200),
    notice: str(c.notice, 200),
    links: {
      x: httpsUrl(L.x, ["x.com", "twitter.com"], "links.x", errs),
      github: httpsUrl(L.github, ["github.com"], "links.github", errs),
      telegram: httpsUrl(L.telegram, ["t.me", "telegram.me"], "links.telegram", errs),
    },
    token: {
      ticker: str(K.ticker, 16).replace(/^\$/, ""),
      ca: str(K.ca, 42),
      explorerAddressUrl: httpsUrl(K.explorerAddressUrl, null, "token.explorerAddressUrl", errs),
      venue: str(K.venue, 40),
      network: str(K.network, 40),
      chainId: Number.parseInt(K.chainId, 10) || 0,
      launchUrl: httpsUrl(K.launchUrl, null, "token.launchUrl", errs),
    },
    contracts: [],
    updatedAt: new Date().toISOString(),
  };
  if (out.token.ticker && !/^[A-Za-z0-9]{1,12}$/.test(out.token.ticker)) errs["token.ticker"] = "Letters and digits only, up to 12.";
  if (out.token.ca && !isAddr(out.token.ca)) errs["token.ca"] = "Must be 0x followed by 40 hex characters.";
  if (!out.token.chainId || out.token.chainId < 1) errs["token.chainId"] = "Chain id must be a positive number.";
  const list = Array.isArray(c.contracts) ? c.contracts.slice(0, 12) : [];
  list.forEach((k, i) => {
    const item = { label: str(k && k.label, 60), address: str(k && k.address, 42), network: str(k && k.network, 40) };
    if (!item.label && !item.address) return;
    if (!item.label) errs[`contracts.${i}.label`] = "Give the contract a name.";
    if (!isAddr(item.address)) errs[`contracts.${i}.address`] = "Must be 0x followed by 40 hex characters.";
    out.contracts.push(item);
  });
  return { out, errs };
}
function writeConfig(cfg) {
  const body =
    "/* REVEALD public site settings. Written by the admin console (admin/admin-server.js); safe to edit by hand.\n" +
    "   Empty values stay hidden on the site: no link, address or ticker is shown until it is set here. */\n" +
    "window.REVEALD_SITE = " + JSON.stringify(cfg, null, 2) + ";\n";
  const tmp = CONFIG_FILE + ".tmp";
  fs.writeFileSync(tmp, body, "utf8");
  fs.renameSync(tmp, CONFIG_FILE);
  if (cfg.mode === "maintenance") fs.writeFileSync(FLAG_FILE, cfg.updatedAt + "\n");
  else if (fs.existsSync(FLAG_FILE)) fs.unlinkSync(FLAG_FILE);
}
function diffKeys(a, b, prefix, out) {
  const keys = new Set(Object.keys(a || {}).concat(Object.keys(b || {})));
  keys.forEach((k) => {
    if (k === "updatedAt") return;
    const x = a ? a[k] : undefined,
      y = b ? b[k] : undefined;
    if (x && y && typeof x === "object" && typeof y === "object" && !Array.isArray(x)) diffKeys(x, y, prefix + k + ".", out);
    else if (JSON.stringify(x) !== JSON.stringify(y)) out.push(prefix + k);
  });
  return out;
}
function readLog() {
  try {
    const j = JSON.parse(fs.readFileSync(LOG_FILE, "utf8"));
    return Array.isArray(j) ? j : [];
  } catch (e) {
    return [];
  }
}
function appendLog(entry) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const log = readLog();
  log.unshift(entry);
  fs.writeFileSync(LOG_FILE, JSON.stringify(log.slice(0, 200), null, 1));
}

/* ---------- health: real requests to the public site ---------- */
async function probe(url, init) {
  const t0 = Date.now();
  try {
    const ctl = new AbortController();
    const to = setTimeout(() => ctl.abort(), 20000);
    const r = await fetch(url, Object.assign({ signal: ctl.signal }, init || {}));
    clearTimeout(to);
    const text = await r.text();
    return { status: r.status, ms: Date.now() - t0, text: text.slice(0, 8000) };
  } catch (e) {
    return { status: 0, ms: Date.now() - t0, text: String((e && e.message) || e) };
  }
}
async function health(withAsk) {
  const out = { origin: PUBLIC_ORIGIN, at: new Date().toISOString() };
  const site = await probe(PUBLIC_ORIGIN + "/index.html");
  out.site = { ok: site.status === 200, status: site.status, ms: site.ms };
  const cfg = await probe(PUBLIC_ORIGIN + "/site-config.js");
  const local = readConfig();
  out.config = { ok: cfg.status === 200 && (!local.updatedAt || cfg.text.includes(String(local.updatedAt))), status: cfg.status };
  const scan = await probe(PUBLIC_ORIGIN + "/api/scan");
  out.scan = { ok: scan.status === 405, status: scan.status, ms: scan.ms, note: "GET must answer 405 (POST only): the route is alive." };
  if (withAsk) {
    const ask = await probe(PUBLIC_ORIGIN + "/api/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question: "In one sentence, what does REVEALD check?" }) });
    out.ask = { ok: ask.status === 200, status: ask.status, ms: ask.ms, sample: ask.text.slice(0, 220) };
  }
  out.maintenanceFlag = fs.existsSync(FLAG_FILE);
  return out;
}

/* ---------- http ---------- */
const STATIC = {
  "/admin": ["admin.html", "text/html; charset=utf-8"],
  "/admin/": ["admin.html", "text/html; charset=utf-8"],
  "/admin/admin.js": ["admin.js", "application/javascript; charset=utf-8"],
  "/admin/admin.css": ["admin.css", "text/css; charset=utf-8"],
};
function send(res, status, obj, headers) {
  const body = Buffer.from(JSON.stringify(obj));
  res.writeHead(status, Object.assign({ "content-type": "application/json; charset=utf-8", "content-length": body.length, "cache-control": "no-store", "x-content-type-options": "nosniff" }, headers || {}));
  res.end(body);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let n = 0;
    const chunks = [];
    req.on("data", (c) => {
      n += c.length;
      if (n > 32 * 1024) {
        reject(Object.assign(new Error("Request too large."), { code: 413 }));
        req.destroy();
      } else chunks.push(c);
    });
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8").trim();
        resolve(raw ? JSON.parse(raw) : {});
      } catch (e) {
        reject(Object.assign(new Error("Invalid JSON."), { code: 400 }));
      }
    });
    req.on("error", reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://admin.local");
  const p = url.pathname;
  try {
    if (req.method === "GET" && STATIC[p]) {
      const [file, mime] = STATIC[p];
      const data = fs.readFileSync(path.join(__dirname, file));
      res.writeHead(200, { "content-type": mime, "cache-control": "no-store", "x-content-type-options": "nosniff", "x-frame-options": "DENY", "referrer-policy": "same-origin" });
      return res.end(data);
    }
    if (req.method === "GET" && /^\/fonts\/[a-z0-9-]+\.woff2$/.test(p)) {
      const data = fs.readFileSync(path.join(WEB, p));
      res.writeHead(200, { "content-type": "font/woff2", "cache-control": "public, max-age=604800" });
      return res.end(data);
    }
    if (!p.startsWith("/api/admin/")) {
      res.writeHead(404, { "content-type": "text/plain" });
      return res.end("Not found");
    }
    const ip = ipOf(req);
    const write = req.method !== "GET";
    if (write && req.headers["x-reveald-admin"] !== "1") return send(res, 403, { error: "Missing admin header." });

    if (p === "/api/admin/login" && req.method === "POST") {
      if (locked(ip)) return send(res, 429, { error: "Too many wrong passwords. Try again in 10 minutes." });
      const hash = storedHash();
      if (!hash) return send(res, 503, { error: "No admin password is set. Run: node admin/set-admin-password.js" });
      const body = await readBody(req);
      if (!checkPassword(body.password || "", hash)) {
        const f = fails.get(ip) || { n: 0, at: Date.now() };
        f.n++;
        f.at = Date.now();
        fails.set(ip, f);
        return send(res, 401, { error: "Wrong password." });
      }
      fails.delete(ip);
      const token = crypto.randomBytes(32).toString("hex");
      sessions.set(token, Date.now() + 12 * 3600 * 1000);
      return send(res, 200, { ok: true }, { "set-cookie": cookie(token, 43200) });
    }
    if (p === "/api/admin/logout" && req.method === "POST") {
      const m = new RegExp(`(?:^|;\\s*)${COOKIE}=([a-f0-9]{64})`).exec(req.headers.cookie || "");
      if (m) sessions.delete(m[1]);
      return send(res, 200, { ok: true }, { "set-cookie": cookie("", 0) });
    }
    if (!sessionOk(req)) return send(res, 401, { error: "Sign in first." });

    if (p === "/api/admin/state" && req.method === "GET") {
      return send(res, 200, { config: readConfig(), log: readLog().slice(0, 30), publicOrigin: PUBLIC_ORIGIN, maintenanceFlag: fs.existsSync(FLAG_FILE) });
    }
    if (p === "/api/admin/config" && req.method === "PUT") {
      const body = await readBody(req);
      const { out, errs } = validate(body.config);
      if (Object.keys(errs).length) return send(res, 422, { error: "Some fields need fixing.", fields: errs });
      const before = readConfig();
      writeConfig(out);
      const changed = diffKeys(before, out, "", []);
      appendLog({ at: out.updatedAt, changed, mode: out.mode, note: str(body.reason, 140) });
      return send(res, 200, { ok: true, config: out, changed });
    }
    /* /api/admin/mode {mode, maintenanceNote?, devNote?} switches live / maintenance / development instantly.
       /api/admin/maintenance {on, note} stays for older clients. */
    if ((p === "/api/admin/mode" || p === "/api/admin/maintenance") && req.method === "POST") {
      const body = await readBody(req);
      const cur = readConfig();
      const mode = p === "/api/admin/mode" ? body.mode : body.on ? "maintenance" : "live";
      if (!MODES.includes(mode)) return send(res, 422, { error: "Unknown mode." });
      cur.mode = mode;
      if (body.note != null) cur.maintenanceNote = body.note;
      if (body.maintenanceNote != null) cur.maintenanceNote = body.maintenanceNote;
      if (body.devNote != null) cur.devNote = body.devNote;
      const { out, errs } = validate(cur);
      if (Object.keys(errs).length) return send(res, 422, { error: "Fix the other fields first.", fields: errs });
      writeConfig(out);
      appendLog({ at: out.updatedAt, changed: ["mode"], mode: out.mode, note: MODE_LOG[mode] });
      return send(res, 200, { ok: true, config: out });
    }
    if (p === "/api/admin/health" && req.method === "GET") {
      return send(res, 200, await health(url.searchParams.get("ask") === "1"));
    }
    return send(res, 404, { error: "Unknown admin route." });
  } catch (e) {
    return send(res, e && e.code >= 400 && e.code < 600 ? e.code : 500, { error: (e && e.code && e.message) || "Admin server error." });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`REVEALD admin on http://${HOST}:${PORT}/admin · writes ${path.relative(process.cwd(), CONFIG_FILE)} · data ${DATA_DIR}`);
  if (!storedHash()) console.log("No admin password yet. Run: node admin/set-admin-password.js");
});
