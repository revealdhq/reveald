/* REVEALD index: full-bleed verification bench, empty masked bench on load,
   one brain / two doors Ask (/api/ask), live scan (/api/scan), zero dependencies.
   Requires i18n.js (window.RI18N), crypto.js (window.RVC) and sample.js (window.REVEALD_SAMPLE).
   Every public string goes through T(); numbers, dates, hashes and the score are language-invariant. */
(function () {
  "use strict";

  /* Launch values come from site-config.js (written by the admin console); defaults below. */
  const SITE = window.REVEALD_SITE || {};
  const TOK = SITE.token || {};
  const isAddr0x = (s) => /^0x[0-9a-fA-F]{40}$/.test(String(s || ""));
  const httpsOrEmpty = (u) => (/^https:\/\/[^\s"<>]+$/.test(String(u || "")) ? String(u) : "");
  const CONFIG = {
    ticker: String(TOK.ticker || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 12),
    ca: isAddr0x(TOK.ca) ? TOK.ca : "",
    venue: TOK.venue != null ? String(TOK.venue) : "Pons launchpad",
    network: TOK.network != null ? String(TOK.network) : "Robinhood Chain",
    chainId: Number(TOK.chainId) || 4663,
    explorerAddressUrl: httpsOrEmpty(TOK.explorerAddressUrl),
    launchUrl: httpsOrEmpty(TOK.launchUrl),
    contracts: (Array.isArray(SITE.contracts) ? SITE.contracts : [])
      .filter((c) => c && isAddr0x(c.address))
      .map((c) => ({ label: String(c.label || "Contract").slice(0, 60), address: c.address, network: String(c.network || "").slice(0, 40) })),
    chains: [
      { name: "Ethereum", chainId: 1, recover: true, rpc: "https://ethereum-rpc.publicnode.com", txlist: "https://eth.blockscout.com/api" },
      { name: "Robinhood Chain", chainId: 4663, recover: true, rpc: "https://rpc.mainnet.chain.robinhood.com" },
      { name: "Elysium", chainId: 99901, recover: true, rpc: "https://rpc.elysium.kinetiq.xyz", txlist: "https://elysium.kinetiq.xyz/api" },
      { name: "Arbitrum One", chainId: 42161, recover: false, rpc: "https://arbitrum-one-rpc.publicnode.com" },
      { name: "Base", chainId: 8453, recover: false, rpc: "https://base-rpc.publicnode.com" },
      { name: "OP Mainnet", chainId: 10, recover: false, rpc: "https://optimism-rpc.publicnode.com" },
      { name: "Polygon", chainId: 137, recover: false, rpc: "https://polygon-bor-rpc.publicnode.com" },
    ],
  };

  const SAMPLE = window.REVEALD_SAMPLE;
  const I18N = window.RI18N;
  const T = (k, v) => (I18N ? I18N.t(k, v) : k);

  /* ---------- helpers ---------- */
  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const easeOut = (k) => 1 - Math.pow(1 - k, 3);
  const easeInOut = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
  const short = (h) => (h && h.length > 14 ? h.slice(0, 6) + "…" + h.slice(-4) : String(h || ""));
  const fmtInt = (n) => Number(n).toLocaleString("en-US");
  const fmtDate = (ts) =>
    new Date(ts * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const fmtEth = (x) => (x >= 100 ? x.toLocaleString("en-US", { maximumFractionDigits: 1 }) : x.toFixed(4));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const isAddress = (s) => /^0x[0-9a-fA-F]{40}$/.test(s);

  /* ---------- score: exact formula printed on index.html and docs.html ---------- */
  function scoreOf(f) {
    if (!f.exposed) return { total: 0, parts: [0, 0, 0, 0, 0] };
    const parts = [
      40,
      Math.round(25 * Math.min(1, Math.log10(1 + Math.max(0, f.eth)) / 3)),
      Math.round(f.days == null ? 0 : 15 * Math.min(1, f.days / 1825)),
      2 * Math.min(5, f.chainsWithSig),
      f.controls ? 10 : 0,
    ];
    return { total: parts.reduce((a, b) => a + b, 0), parts };
  }

  /* =====================================================================
     MODELS. Each keeps its own inputs (_fn/_o) so a language switch rebuilds
     the same facts in the new language without touching a single value.
     ===================================================================== */
  const withSrc = (m, fn, o) => {
    m._fn = fn;
    m._o = o;
    return m;
  };
  const rebuild = (m) => (m && m._fn ? m._fn(m._o) : m);

  function idleBenchModel() {
    return withSrc(
      {
        kind: "idle",
        idle: true,
        sim: false,
        address: "",
        proof: null,
        scanData: null,
        meta: T("stage.metaIdle"),
        score: null,
        facts: [
          [T("f.status"), T("idle.status")],
          [T("f.chainsChecked"), T("idle.chains")],
          [T("f.verification"), T("idle.verification")],
          [T("f.trustRule"), T("idle.trust")],
          [T("f.score"), '<span class="sum">' + T("idle.score") + "</span>"],
        ],
        log: [],
      },
      idleBenchModel
    );
  }

  function exposedModel(o) {
    const days = o.since ? Math.max(0, Math.floor((o.nowTs - o.since.ts) / 86400)) : null;
    const checked = o.nonces.filter((x) => x.n !== null);
    const withSig = checked.filter((x) => x.n > 0);
    const sc = scoreOf({ exposed: true, eth: o.eth, days, chainsWithSig: withSig.length, controls: false });
    const [b, v, d, c, k] = sc.parts;
    const sinceTxt = o.since
      ? `${o.since.atLeast ? T("since.atLeast") + " " : ""}${fmtDate(o.since.ts)} <span class="mono">· ${T("w.block")} ${fmtInt(o.since.block)} · ${esc(o.since.chain)}</span>`
      : T("since.none");
    const nonceTxt = checked.map((x) => `${esc(x.name)} ${fmtInt(x.n)}`).join(" · ");
    const unreachable = o.nonces.filter((x) => x.n === null).map((x) => x.name);
    const ethTxt = fmtEth(o.eth);
    return withSrc(
      {
        kind: o.proof ? (o.proof.matches ? "exposed" : "mismatch") : "elsewhere",
        sim: !!o.sim,
        readDate: o.readDate || fmtDate(o.nowTs),
        readTs: o.nowTs,
        source: o.source || "public chain data",
        address: o.address,
        proof: o.proof,
        proofTx: o.proofTx || null,
        since: o.since || null,
        days,
        eth: o.eth,
        nonces: o.nonces,
        scanData: o.scanData || null,
        meta: o.proofTx ? `tx ${short(o.proofTx.hash)} · ${T("w.block")} ${fmtInt(o.proofTx.block)} · ${fmtDate(o.proofTx.ts)}` : "",
        score: o.proof && !o.proof.matches ? null : sc,
        facts: [
          [
            T("f.status"),
            o.proof ? (o.proof.matches ? T("ex.statusMatch") : T("ex.statusMismatch")) : T("ex.statusElsewhere", { chains: esc(withSig.map((x) => x.name).join(", ")) }),
          ],
          [T("f.since"), sinceTxt],
          [T("f.days"), days == null ? T("w.notDated") : fmtInt(days)],
          [T("f.value"), `${ethTxt} ETH ${T("w.onEthereum")} <span class="mono">· ${o.sim ? T("w.snapshot") + " " + esc(SAMPLE.snapshot) : T("w.atScan")}</span>`],
          [
            T("f.sigOn"),
            T("ex.sigOn", { n: withSig.length, of: checked.length }) +
              ` <span class="mono">· ${T("w.sent")}: ${nonceTxt}</span>` +
              (unreachable.length ? ` <span class="mono">· ${T("w.notReached")}: ${esc(unreachable.join(", "))}</span>` : ""),
          ],
          [T("f.controls"), T("w.notChecked")],
          [T("f.score"), `<span class="sum">${b} + ${v} + ${d} + ${c} + ${k} = ${sc.total}</span>`],
        ],
        log: o.proof
          ? [
              [`tx ${short(o.proofTx.hash)}`, T("log.tx", { block: fmtInt(o.proofTx.block), date: fmtDate(o.proofTx.ts) })],
              [T("log.kKey"), T("log.key")],
              ["keccak", o.proof.matches ? T("log.keccakMatch", { addr: short(o.address) }) : T("log.keccakMiss", { addr: short(o.address) })],
              [T("log.kChains"), T(withSig.length === 1 ? "log.chains1" : "log.chainsN", { n: withSig.length, of: checked.length })],
              [
                `${T("log.kScore")} ${sc.total}`,
                T("log.score", {
                  total: sc.total,
                  v,
                  eth: ethTxt,
                  d,
                  days: days == null ? T("log.undated") : T("log.daysOf", { n: fmtInt(days) }),
                  c,
                }),
              ],
            ]
          : [
              ["nonce", T("log.nonceElsewhere", { chains: esc(withSig.map((x) => x.name).join(", ")) })],
              [T("log.kKey"), T("log.keyElsewhere")],
              [`${T("log.kScore")} ${sc.total}`, T("log.scoreElsewhere", { total: sc.total, v, d, c })],
            ],
      },
      exposedModel,
      o
    );
  }

  function cleanModel(o) {
    const checked = o.nonces.filter((x) => x.n !== null);
    const unreachable = o.nonces.filter((x) => x.n === null).map((x) => x.name);
    return withSrc(
      {
        kind: "clean",
        sim: !!o.sim,
        readDate: o.readDate || fmtDate(Date.now() / 1000),
        source: o.source || "public chain data",
        address: o.address,
        proof: null,
        nonces: o.nonces,
        eth: o.eth,
        scanData: o.scanData || null,
        meta: short(o.address),
        score: scoreOf({ exposed: false }),
        facts: [
          [T("f.status"), T("cl.status", { n: checked.length })],
          [T("f.means"), T("cl.means")],
          [T("f.value"), `${fmtEth(o.eth)} ETH ${T("w.onEthereum")} <span class="mono">· ${T("w.atScan")}</span>`],
          [
            T("f.chainsChecked"),
            esc(checked.map((x) => x.name).join(", ")) +
              (unreachable.length ? ` <span class="mono">· ${T("w.notReached")}: ${esc(unreachable.join(", "))}</span>` : ""),
          ],
          [T("f.score"), '<span class="sum">0 + 0 + 0 + 0 + 0 = 0</span>'],
        ],
        log: [
          ["nonce", T("cl.log1", { n: checked.length })],
          [`${T("log.kScore")} 0`, T("cl.log2")],
        ],
      },
      cleanModel,
      o
    );
  }

  function contractModel(o) {
    const where = Array.isArray(o.contractOn) && o.contractOn.length ? esc(o.contractOn.join(", ")) : "";
    return withSrc(
      {
        kind: "contract",
        sim: false,
        readDate: o.readDate || fmtDate(Date.now() / 1000),
        source: o.source || "public chain data",
        address: o.address,
        proof: null,
        nonces: o.nonces || null,
        scanData: o.scanData || null,
        meta: short(o.address),
        score: null,
        facts: [
          [T("f.status"), where ? T("ct.statusOn", { where }) : T("ct.status")],
          [T("f.riskSits"), T("ct.risk")],
          [T("f.score"), T("ct.score")],
        ],
        log: [
          ["code", where ? T("ct.log1On", { where }) : T("ct.log1")],
          [T("log.kNext"), T("ct.log2")],
        ],
      },
      contractModel,
      o
    );
  }

  function readingModel(address) {
    return withSrc(
      {
        kind: "reading",
        reading: true,
        sim: false,
        address,
        proof: null,
        meta: short(address),
        score: null,
        facts: [
          [T("f.status"), T("rd.status")],
          [T("f.since"), T("rd.since")],
          [T("f.days"), T("rd.wait")],
          [T("f.value"), T("rd.value")],
          [T("f.sigOn"), T("rd.sig")],
          [T("f.controls"), T("w.notChecked")],
          [T("f.score"), T("rd.wait")],
        ],
        log: [[T("log.kReading"), T("rd.log", { addr: short(address) })]],
      },
      readingModel,
      address
    );
  }

  function buildSample() {
    const proof = window.RVC.proveTransaction(SAMPLE.tx);
    const block = Number(BigInt(SAMPLE.tx.blockNumber));
    const nonces = CONFIG.chains.map((c) => ({
      name: c.name,
      n: Object.prototype.hasOwnProperty.call(SAMPLE.nonces, c.name) ? SAMPLE.nonces[c.name] : 0,
    }));
    const eth = Number(BigInt(SAMPLE.balanceWei)) / 1e18;
    const days = Math.max(0, Math.floor((SAMPLE.snapshotTs - SAMPLE.blockTs) / 86400));
    const withSig = nonces.filter((x) => x.n > 0);
    const sc = scoreOf({ exposed: true, eth, days, chainsWithSig: withSig.length, controls: false });
    const m = exposedModel({
      sim: true,
      address: SAMPLE.address,
      proof,
      proofTx: { hash: SAMPLE.tx.hash, block, ts: SAMPLE.blockTs, v: Number(BigInt(SAMPLE.tx.v)), chainId: 1 },
      since: { ts: SAMPLE.blockTs, block, chain: SAMPLE.chain, atLeast: false },
      eth,
      nonces,
      nowTs: SAMPLE.snapshotTs,
      readDate: SAMPLE.snapshot,
      scanData: {
        sim: true,
        kind: proof.matches ? "exposed" : "mismatch",
        address: SAMPLE.address,
        readDate: SAMPLE.snapshot,
        proof,
        tx: { hash: SAMPLE.tx.hash, block, ts: SAMPLE.blockTs, date: fmtDate(SAMPLE.blockTs), chain: SAMPLE.chain },
        daysExposed: days,
        balance: { eth, chain: "Ethereum", snapshot: SAMPLE.snapshot },
        chains: nonces.map((x) => ({ name: x.name, nonce: x.n, reached: x.n !== null })),
        score: sc,
      },
    });
    m._fn = buildSample;
    m._o = null;
    return m;
  }

  function modelFromApi(d) {
    const nonces = Array.isArray(d.chains) ? d.chains.map((c) => ({ name: c.name, n: c.reached ? c.nonce : null })) : [];
    const eth = d.balance && typeof d.balance.eth === "number" ? d.balance.eth : 0;
    const readDate = d.readDate || fmtDate(Date.now() / 1000);
    const source = d.source || "public chain data";
    if (d.kind === "contract") return contractModel({ address: d.address, contractOn: d.contractOn, nonces, readDate, source, scanData: d });
    if (d.kind === "clean") return cleanModel({ address: d.address, nonces, eth, readDate, source, scanData: d });
    const nowTs = d.readAt ? Date.parse(d.readAt) / 1000 : Date.now() / 1000;
    const proofTx = d.tx ? { hash: d.tx.hash, block: d.tx.block, ts: d.tx.ts, chainId: d.tx.chainId || null } : null;
    const since = d.since
      ? { ts: d.since.ts, block: d.since.block, chain: d.since.chain, atLeast: !!d.since.atLeast }
      : d.tx
        ? { ts: d.tx.ts, block: d.tx.block, chain: d.tx.chain, atLeast: !!d.tx.atLeast }
        : null;
    return exposedModel({ sim: false, address: d.address, proof: d.proof || null, proofTx, since, eth, nonces, nowTs, readDate, source, scanData: d });
  }

  /* =====================================================================
     LIVE SCAN: POST /api/scan; degrades to browser reads on file:
     ===================================================================== */
  async function withTimeout(p, ms) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), ms);
    try {
      return await p(ctl.signal);
    } finally {
      clearTimeout(t);
    }
  }
  const rpc = (url, method, params) =>
    withTimeout(async (signal) => {
      const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }), signal });
      if (!r.ok) throw new Error("http " + r.status);
      const j = await r.json();
      if (j.error) throw new Error(j.error.message || "rpc error");
      return j.result;
    }, 12000);
  const getJSON = (url) =>
    withTimeout(async (signal) => {
      const r = await fetch(url, { signal });
      if (!r.ok) throw new Error("http " + r.status);
      return r.json();
    }, 12000);

  async function browserLiveScan(address) {
    const lc = address.toLowerCase();
    const main = CONFIG.chains[0];
    setStatusK("st.browserReading");
    const nonceP = CONFIG.chains.map((c) => rpc(c.rpc, "eth_getTransactionCount", [lc, "latest"]).then((h) => Number(BigInt(h))));
    const [codeR, balR, ...nonceR] = await Promise.allSettled([rpc(main.rpc, "eth_getCode", [lc, "latest"]), rpc(main.rpc, "eth_getBalance", [lc, "latest"]), ...nonceP]);
    if (codeR.status !== "fulfilled" || balR.status !== "fulfilled" || nonceR[0].status !== "fulfilled") {
      throw new Error(T("err.reach", { chain: main.name }));
    }
    const code = String(codeR.value || "0x").toLowerCase();
    if (code !== "0x" && !code.startsWith("0xef0100")) return contractModel({ address });
    const nonces = CONFIG.chains.map((c, i) => ({ name: c.name, n: nonceR[i].status === "fulfilled" ? nonceR[i].value : null }));
    const eth = Number(BigInt(balR.value)) / 1e18;
    const nowTs = Date.now() / 1000;
    const withSig = nonces.filter((x) => x.n > 0);
    if (!withSig.length) return cleanModel({ address, nonces, eth });
    if (!(nonces[0].n > 0)) return exposedModel({ address, proof: null, since: null, eth, nonces, nowTs });
    const base = `${main.txlist}?module=account&action=txlist&address=${lc}&page=1&offset=100&sort=`;
    const outgoing = (j) => (Array.isArray(j && j.result) ? j.result : []).filter((x) => String(x.from).toLowerCase() === lc);
    let list = outgoing(await getJSON(base + "asc"));
    let atLeast = false;
    let since = list[0];
    if (!list.length) {
      list = outgoing(await getJSON(base + "desc"));
      since = list[list.length - 1];
      atLeast = true;
    }
    const sinceObj = since ? { ts: Number(since.timeStamp), block: Number(since.blockNumber), chain: main.name, atLeast } : null;
    for (const c of list.slice(0, 6)) {
      let tx;
      try {
        tx = await rpc(main.rpc, "eth_getTransactionByHash", [c.hash]);
      } catch (e) {
        continue;
      }
      if (!tx) continue;
      let proof;
      try {
        proof = window.RVC.proveTransaction(tx);
      } catch (e) {
        continue;
      }
      proof.matches = proof.derived === lc.slice(2);
      return exposedModel({ address, proof, since: sinceObj, eth, nonces, nowTs, proofTx: { hash: c.hash, block: Number(c.blockNumber), ts: Number(c.timeStamp), chainId: 1 } });
    }
    return exposedModel({ address, proof: null, since: sinceObj, eth, nonces, nowTs });
  }

  async function liveScan(address) {
    if (location.protocol === "file:") return browserLiveScan(address);
    setStatusK("st.reading7");
    let res;
    try {
      res = await withTimeout(
        (signal) => fetch("/api/scan", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address }), signal }),
        45000
      );
    } catch (e) {
      if (e && e.name === "AbortError") throw new Error(T("err.timeout"));
      return browserLiveScan(address);
    }
    if (res.status === 404 || res.status === 405 || res.status === 501) return browserLiveScan(address);
    let data = null;
    try {
      data = await res.json();
    } catch (e) {}
    if (!res.ok) throw new Error((data && data.error) || T("err.scan"));
    return modelFromApi(data);
  }

  /* =====================================================================
     STAGE: DOM built once; frame(t) is pure. Exact score at paint (no count-up).
     ===================================================================== */
  const grid = $("#grid"),
    hashEl = $("#hash"),
    addrRow = $("#addrRow"),
    derivedRow = $("#derivedRow"),
    ghostsEl = $("#ghosts"),
    stage = $("#stage"),
    scoreBarEl = $("#scoreBar");
  const mk = (parent, n) => Array.from({ length: n }, () => parent.appendChild(el("span", "m", "·")));
  const cells = mk(grid, 128),
    hcells = mk(hashEl, 64),
    acells = mk(addrRow, 40),
    dcells = mk(derivedRow, 40),
    ghosts = mk(ghostsEl, 128);
  ghosts.forEach((g) => {
    g.className = "";
    g.style.opacity = "0";
  });
  const scoreCells = Array.from({ length: 100 }, () => scoreBarEl.appendChild(el("i")));

  const PROOF_T = { sig0: 0, sig1: 420, rec0: 480, rec1: 1220, fold0: 1320, foldDur: 720, foldSpread: 220, breakAt: 0.38, slide0: 2300, slideDur: 340, slideStep: 6, match0: 2880, matchStep: 9, score0: 3260, factStep: 65, end: 3820 };
  const PLAIN_T = { score0: 180, factStep: 60, end: 760 };

  let model = null,
    layout = null,
    rafId = 0,
    startAt = 0,
    lastT = 0,
    playing = false,
    visible = true;
  const state = { facts: [], logShown: -1, factShown: -1, scorePainted: false };

  function setCell(e, ch, cls) {
    if (e._c !== ch) {
      e.textContent = ch;
      e._c = ch;
    }
    if (e._k !== cls) {
      e.className = cls;
      e._k = cls;
    }
  }
  function setTf(e, tf, op) {
    if (e._t !== tf) {
      e.style.transform = tf;
      e._t = tf;
    }
    if (op != null && e._o !== op) {
      e.style.opacity = op;
      e._o = op;
    }
  }
  function setText(e, s) {
    if (e && e._v !== s) {
      e.textContent = s;
      e._v = s;
    }
  }

  function paintScoreBar(sc) {
    if (!sc || !Array.isArray(sc.parts)) {
      scoreCells.forEach((c) => {
        if (c.className !== "") c.className = "";
      });
      setText($("#scoreBarCap"), T("score.capIdle"));
      return;
    }
    const [p0, p1, p2, p3] = sc.parts;
    for (let i = 0; i < 100; i++) {
      let cls = "";
      if (i < p0) cls = "p0";
      else if (i < p0 + p1) cls = "p1";
      else if (i < p0 + p1 + p2) cls = "p2";
      else if (i < p0 + p1 + p2 + p3) cls = "p3";
      if (scoreCells[i].className !== cls) scoreCells[i].className = cls;
    }
    setText($("#scoreBarCap"), T("score.cap", { a: sc.parts[0], b: sc.parts[1], c: sc.parts[2], d: sc.parts[3], e: sc.parts[4], t: sc.total }));
  }

  function measure() {
    dcells.forEach((d) => {
      d.style.transform = "";
      d._t = "";
    });
    const s = stage.getBoundingClientRect();
    const rel = (e) => {
      const r = e.getBoundingClientRect();
      return { x: r.left - s.left, y: r.top - s.top, w: r.width, h: r.height };
    };
    const cols = parseInt(getComputedStyle(grid).getPropertyValue("--cols"), 10) || 32;
    const gFont = parseFloat(getComputedStyle(grid).fontSize);
    const hFont = parseFloat(getComputedStyle(hashEl).fontSize);
    const aFont = parseFloat(getComputedStyle(addrRow).fontSize);
    const k = cells.map(rel),
      h = hcells.map(rel),
      d = dcells.map(rel);
    ghosts.forEach((g, i) => {
      g.style.width = k[i].w + "px";
      g.style.height = k[i].h + "px";
      g.style.lineHeight = k[i].h + "px";
      g.style.fontSize = gFont + "px";
    });
    layout = { cols, k, h, d, hScale: hFont / gFont, dScale: hFont / aFont, sw: s.width };
  }

  function frame(t) {
    const M = model,
      L = layout;
    if (!M || !L) return;
    const P = M.proof,
      TT = P ? PROOF_T : PLAIN_T,
      C = L.cols;
    const addr = M.address ? M.address.toLowerCase().slice(2) : "";

    for (let i = 0; i < 128; i++) {
      if (M.reading) {
        const at = ((i % C) / Math.max(1, C - 1)) * 420;
        setCell(cells[i], "·", t >= at ? "sig" : "m");
        continue;
      }
      if (!P) {
        setCell(cells[i], "·", "m");
        continue;
      }
      const f = (i % C) / Math.max(1, C - 1);
      const rOff = Math.floor(i / C) * 28;
      const tSig = TT.sig0 + f * (TT.sig1 - TT.sig0);
      const tRec = TT.rec0 + f * (TT.rec1 - TT.rec0) + rOff;
      const fSt = TT.fold0 + f * TT.foldSpread;
      if (t < tSig) setCell(cells[i], "·", "m");
      else if (t < tRec) setCell(cells[i], P.sig[i], "sig");
      else if (t < tRec + 45 && t < TT.end) setCell(cells[i], "▐", "flip");
      else setCell(cells[i], P.pub[i], t >= fSt && t < fSt + TT.foldDur ? "kf" : "");
    }

    for (let i = 0; i < 128; i++) {
      const g = ghosts[i];
      if (!P) {
        setTf(g, "", "0");
        continue;
      }
      const st = TT.fold0 + ((i % C) / Math.max(1, C - 1)) * TT.foldSpread;
      const kk = clamp01((t - st) / TT.foldDur);
      if (kk <= 0 || kk >= 1) {
        setTf(g, "", "0");
        continue;
      }
      if (g._c !== P.pub[i]) {
        g.textContent = P.pub[i];
        g._c = P.pub[i];
      }
      const a = L.k[i],
        b = L.h[i >> 1];
      const v = parseInt(P.pub[i], 16);
      const ang = (v / 16) * 6.2832 + i * 2.39996,
        rad = a.w * (1.25 + (v & 3) * 0.6);
      const sx = Math.max(0, Math.min(L.sw - a.w, a.x + Math.cos(ang) * rad)),
        sy = a.y + Math.sin(ang) * rad * 0.78;
      const tx = b.x + b.w / 2 - a.w / 2,
        ty = b.y + b.h / 2 - a.h / 2;
      let x, y, sc;
      if (kk < TT.breakAt) {
        const e = easeOut(kk / TT.breakAt);
        x = a.x + (sx - a.x) * e;
        y = a.y + (sy - a.y) * e;
        sc = 1;
      } else {
        const e = easeInOut((kk - TT.breakAt) / (1 - TT.breakAt));
        x = sx + (tx - sx) * e;
        y = sy + (ty - sy) * e;
        sc = 1 + (L.hScale - 1) * e;
      }
      setTf(g, `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${sc.toFixed(3)})`, kk < 0.9 ? "1" : ((1 - kk) / 0.1).toFixed(2));
    }
    for (let j = 0; j < 64; j++) {
      if (!P) {
        setCell(hcells[j], "·", "m");
        continue;
      }
      const src = 2 * j + 1;
      const tj = TT.fold0 + ((src % C) / Math.max(1, C - 1)) * TT.foldSpread + 0.92 * TT.foldDur;
      const tail = j >= 24 && t >= TT.slide0;
      setCell(hcells[j], t >= tj ? P.keyHash[j] : "·", t >= tj ? (tail ? "tail" : "") : "m");
    }

    for (let d = 0; d < 40; d++) {
      if (!addr) {
        setCell(acells[d], "·", "m");
        setCell(dcells[d], "·", "m");
        setTf(dcells[d], "", "1");
        continue;
      }
      const tm = TT.match0 + d * TT.matchStep;
      const hit = P && t >= tm && P.derived[d] === addr[d];
      const miss = P && t >= tm && P.derived[d] !== addr[d];
      setCell(acells[d], addr[d], hit ? "hit" : miss ? "miss" : "");
      if (!P) {
        setCell(dcells[d], "·", "m");
        setTf(dcells[d], "", "1");
        continue;
      }
      const st = TT.slide0 + d * TT.slideStep;
      if (t < st) {
        setCell(dcells[d], P.derived[d], "");
        setTf(dcells[d], "", "0");
        continue;
      }
      const kk = easeOut(clamp01((t - st) / TT.slideDur));
      const a = L.h[24 + d],
        b = L.d[d];
      const dx = (a.x + a.w / 2 - (b.x + b.w / 2)) * (1 - kk),
        dy = (a.y + a.h / 2 - (b.y + b.h / 2)) * (1 - kk);
      const sc = L.dScale + (1 - L.dScale) * kk;
      setCell(dcells[d], P.derived[d], hit ? "hit" : miss ? "miss" : "");
      setTf(dcells[d], kk >= 1 ? "" : `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px) scale(${sc.toFixed(3)})`, "1");
    }

    const label = M.idle
      ? T("stage.idle")
      : M.reading
        ? T("stage.reading")
        : !P
          ? M.kind === "contract"
            ? T("stage.contract")
            : M.kind === "clean"
              ? T("stage.clean")
              : T("stage.notDrawn")
          : t < TT.rec0
            ? T("stage.sig")
            : t < TT.fold0
              ? T("stage.rebuild")
              : t < TT.slide0
                ? T("stage.fold")
                : T("stage.done");
    setText($("#stageLabel"), label);
    setText($("#stageMeta"), M.meta);

    const verdict = M.idle
      ? T("v.idle")
      : M.reading
        ? T("v.reading")
        : !P
          ? M.kind === "clean"
            ? T("v.clean")
            : M.kind === "contract"
              ? T("v.contract")
              : ""
          : t < TT.match0 + 40 * TT.matchStep
            ? ""
            : P.matches
              ? T("v.match")
              : T("v.miss");
    setText($("#verdict"), verdict);

    const sN = $("#scoreN");
    if (M.idle || M.reading) {
      setText(sN, "··");
      if (state.scorePainted) {
        paintScoreBar(null);
        state.scorePainted = false;
      }
    } else if (!M.score) {
      setText(sN, "—");
      if (state.scorePainted) {
        paintScoreBar(null);
        state.scorePainted = false;
      }
    } else if (t < TT.score0) {
      setText(sN, "··");
    } else {
      setText(sN, String(M.score.total));
      if (!state.scorePainted) {
        paintScoreBar(M.score);
        state.scorePainted = true;
        window.dispatchEvent(new CustomEvent("reveald:score", { detail: M }));
      }
    }

    const factsShown = M.idle || M.reading ? M.facts.length - 1 : t < TT.score0 ? -1 : Math.min(M.facts.length - 1, Math.floor((t - TT.score0) / TT.factStep));
    if (factsShown !== state.factShown) {
      state.facts.forEach((row, i) => {
        if (i <= factsShown) {
          if (!row.dd._on) {
            row.dd.innerHTML = M.facts[i][1];
            row.dd.className = "";
            row.dd._on = true;
          }
        } else {
          row.dd.textContent = "·".repeat(Math.min(24, M.facts[i][1].replace(/<[^>]+>/g, "").length));
          row.dd.className = "m";
          row.dd._on = false;
        }
      });
      state.factShown = factsShown;
    }

    const stamps = P ? [TT.sig1, TT.rec1, TT.match0 + 40 * TT.matchStep, TT.score0, TT.end] : [TT.score0, TT.score0, TT.end];
    let n = -1;
    if (M.reading) n = M.log.length - 1;
    else if (!M.idle)
      stamps.forEach((s, i) => {
        if (t >= s && i < M.log.length) n = i;
      });
    if (n !== state.logShown) {
      renderLog(n);
      state.logShown = n;
    }

    if (t >= TT.end) {
      $("#copyKey").hidden = !(P && P.matches);
      const kt = $("#keyText");
      const want = P ? `${T("sr.key")}: ${P.pub.match(/.{1,4}/g).join(" ")}` : "";
      if (kt._v !== want) {
        kt.textContent = want;
        kt._v = want;
      }
    } else {
      $("#copyKey").hidden = true;
    }
  }

  function renderLog(n) {
    const log = $("#log");
    log.textContent = "";
    if (!model || model.idle || n < 0) {
      log.appendChild(el("li", "empty", T("log.empty")));
      return;
    }
    for (let i = 0; i <= n; i++) {
      const li = el("li");
      li.appendChild(el("span", "st", model.log[i][0]));
      const p = el("span");
      p.innerHTML = model.log[i][1];
      li.appendChild(p);
      log.appendChild(li);
    }
  }

  function paintSimTag(m) {
    const tag = $("#simTag");
    if (m.idle) {
      tag.hidden = true;
      tag.classList.remove("is-live");
    } else if (m.sim) {
      tag.textContent = T("tag.sim");
      tag.classList.remove("is-live");
      tag.hidden = false;
    } else if (m.reading) {
      tag.textContent = T("tag.reading");
      tag.classList.add("is-live");
      tag.hidden = false;
    } else {
      tag.textContent = T("tag.live", { date: m.readDate || fmtDate(Date.now() / 1000) });
      tag.classList.add("is-live");
      tag.hidden = false;
    }
  }

  function mountModel(m) {
    model = m;
    paintSimTag(m);
    const facts = $("#facts");
    facts.textContent = "";
    state.facts = m.facts.map(([k]) => {
      const row = el("div"),
        dt = el("dt", null, k),
        dd = el("dd", "m", "·");
      row.append(dt, dd);
      facts.appendChild(row);
      return { dd };
    });
    state.factShown = -2;
    state.logShown = -2;
    state.scorePainted = false;
    cells.concat(hcells, acells, dcells).forEach((c) => {
      c._c = null;
      c._k = null;
    });
    ghosts.forEach((g) => {
      g._t = null;
      g._o = null;
      g._c = null;
    });
    renderFooterWordmark(m);
    window.dispatchEvent(new CustomEvent("reveald:model", { detail: m }));
  }

  const endOf = (m) => (m.idle || m.reading ? 0 : m.proof ? PROOF_T.end : PLAIN_T.end);

  function play(m, animate) {
    cancelAnimationFrame(rafId);
    rafId = 0;
    mountModel(m);
    measure();
    const end = endOf(m);
    if (!animate || motionStill() || end === 0) {
      lastT = end;
      frame(end);
      playing = false;
      return;
    }
    startAt = performance.now();
    lastT = 0;
    playing = true;
    let lastDraw = 0;
    const tick = (now) => {
      lastT = Math.min(end, now - startAt);
      if (visible && !document.hidden && (now - lastDraw >= 30 || lastT >= end)) {
        lastDraw = now;
        frame(lastT);
      }
      if (lastT < end) rafId = requestAnimationFrame(tick);
      else {
        playing = false;
        rafId = 0;
        frame(end);
      }
    };
    rafId = requestAnimationFrame(tick);
  }

  new IntersectionObserver(
    (es) => {
      visible = es[0].isIntersecting;
      if (visible && model) frame(lastT);
    },
    { rootMargin: "80px" }
  ).observe(stage);

  let rz = 0;
  addEventListener(
    "resize",
    () => {
      clearTimeout(rz);
      rz = setTimeout(() => {
        if (!model) return;
        measure();
        frame(playing ? lastT : endOf(model));
      }, 120);
    },
    { passive: true }
  );

  /* =====================================================================
     MOTION: the header toggle is retired for the language switcher.
     The manual control lives in the footer ledger and the mobile drawer;
     prefers-reduced-motion is honoured by default; the bench sweep has its own pause.
     ===================================================================== */
  const reduceMQ = matchMedia("(prefers-reduced-motion: reduce)");
  let motionPref = null;
  try {
    motionPref = localStorage.getItem("reveald-motion");
  } catch (e) {}
  const motionStill = () => (motionPref ? motionPref === "still" : reduceMQ.matches);

  function paintMotion() {
    const isStill = motionStill();
    const dBtn = $("#drawerMotionBtn");
    if (dBtn) dBtn.textContent = T(isStill ? "mo.drawerStill" : "mo.drawerFull");
    const fBtn = $("#footMotionBtn");
    if (fBtn) {
      fBtn.textContent = T(isStill ? "mo.footStill" : "mo.footFull");
      fBtn.setAttribute("aria-pressed", String(isStill));
    }
  }

  function toggleMotion() {
    motionPref = motionStill() ? "full" : "still";
    try {
      localStorage.setItem("reveald-motion", motionPref);
    } catch (e) {}
    paintMotion();
    if (motionStill() && model) {
      cancelAnimationFrame(rafId);
      rafId = 0;
      playing = false;
      lastT = endOf(model);
      frame(lastT);
    }
    window.dispatchEvent(new CustomEvent("reveald:motion", { detail: { still: motionStill() } }));
  }
  if ($("#drawerMotionBtn")) $("#drawerMotionBtn").addEventListener("click", toggleMotion);
  if ($("#footMotionBtn")) $("#footMotionBtn").addEventListener("click", toggleMotion);
  if (reduceMQ.addEventListener) reduceMQ.addEventListener("change", paintMotion);
  paintMotion();

  /* ---------- Mobile drawer + Back to top + section rail ---------- */
  const menuBtn = $("#menuBtn"),
    drawer = $("#mobileDrawer");
  function setDrawer(open) {
    if (!menuBtn || !drawer) return;
    drawer.hidden = !open;
    menuBtn.setAttribute("aria-expanded", String(open));
    menuBtn.textContent = T(open ? "menu.close" : "menu.open");
    document.body.style.overflow = open ? "hidden" : "";
  }
  if (menuBtn && drawer) {
    menuBtn.addEventListener("click", () => setDrawer(drawer.hidden));
    drawer.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => setDrawer(false)));
    addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !drawer.hidden) {
        setDrawer(false);
        menuBtn.focus();
      }
    });
  }
  if ($("#backTopBtn")) $("#backTopBtn").addEventListener("click", () => window.scrollTo({ top: 0, behavior: motionStill() ? "auto" : "smooth" }));

  const railLinks = Array.from(document.querySelectorAll("#sectionRail a[data-rail]"));
  const railLabel = $("#railLabel");
  let railId = "scan";
  const paintRail = () => {
    if (railLabel) railLabel.textContent = T("rail." + railId);
  };
  if (railLinks.length) {
    const railSections = railLinks.map((a) => document.getElementById(a.dataset.rail)).filter(Boolean);
    const railIO = new IntersectionObserver(
      (entries) => {
        entries.forEach((en) => {
          if (!en.isIntersecting) return;
          railId = en.target.id;
          railLinks.forEach((a) => a.setAttribute("aria-current", a.dataset.rail === railId ? "true" : "false"));
          paintRail();
        });
      },
      { rootMargin: "-35% 0px -55% 0px", threshold: 0 }
    );
    railSections.forEach((s) => railIO.observe(s));
  }
  paintRail();

  /* =====================================================================
     ONE BRAIN, TWO DOORS: Hero Ask + Result Ask (/api/ask)
     ===================================================================== */
  let askContext = null;
  let askBusy = false;
  const doors = [
    { name: "hero", form: $("#heroAskForm"), input: $("#heroAskInput"), btn: $("#heroAskBtn"), out: $("#heroAskOut"), qEl: $("#heroAskQ"), aEl: $("#heroAskA"), clear: $("#heroAskClear"), chips: $("#heroAskChips") },
    { name: "result", form: $("#askForm"), input: $("#askInput"), btn: $("#askBtn"), out: $("#askOut"), qEl: $("#askQ"), aEl: $("#askA"), clear: $("#askClear"), chips: $("#askChips") },
  ];

  function fillChips(host, list) {
    if (!host) return;
    host.textContent = "";
    list.forEach(([label, q]) => {
      const b = el("button", "ask-chip", label);
      b.type = "button";
      b.dataset.q = q;
      host.appendChild(b);
    });
  }

  function renderChips(m) {
    fillChips($("#heroAskChips"), [
      [T("chip.h1"), T("chip.h1q")],
      [T("chip.h2"), T("chip.h2q")],
      [T("chip.h3"), T("chip.h3q")],
    ]);
    let list;
    if (!m || m.idle) {
      list = [
        [T("chip.i1"), T("chip.i1q")],
        [T("chip.i2"), T("chip.i2q")],
        [T("chip.i3"), T("chip.i3q")],
      ];
    } else if (m.kind === "exposed" || m.kind === "elsewhere") {
      const sc = m.score ? m.score.total : 0;
      list = [
        [T("chip.e1", { n: sc }), T("chip.e1q", { n: sc })],
        [T("chip.e2"), T("chip.e2q")],
        [T("chip.e3"), T("chip.e3q")],
      ];
    } else if (m.kind === "clean") {
      list = [
        [T("chip.c1"), T("chip.c1q")],
        [T("chip.c2"), T("chip.c2q")],
      ];
    } else {
      list = [
        [T("chip.k1"), T("chip.k1q")],
        [T("chip.k2"), T("chip.k2q")],
      ];
    }
    fillChips($("#askChips"), list);
  }

  function setAskContext(m) {
    askContext = m && m.scanData ? m.scanData : null;
    const heroLbl = $("#heroAskLabel"),
      resLbl = $("#askLabel");
    if (heroLbl) heroLbl.textContent = askContext ? T("ask.heroLblAddr", { addr: short(askContext.address) }) : T("ask.heroLbl");
    if (resLbl) resLbl.textContent = askContext ? T(askContext.sim ? "ask.resLblSample" : "ask.resLblAddr", { addr: short(askContext.address) }) : T("ask.resLbl");
    renderChips(m);
  }

  async function submitAsk(question, door) {
    if (askBusy) return;
    const q = String(question || "").trim();
    if (!q) {
      if (door.input) door.input.focus();
      return;
    }
    askBusy = true;
    doors.forEach((d) => d.btn && (d.btn.disabled = true));
    door.out.hidden = false;
    door.qEl.textContent = q;
    door.aEl.textContent = T("ask.checking");
    const done = () => {
      askBusy = false;
      doors.forEach((d) => d.btn && (d.btn.disabled = false));
    };
    if (location.protocol === "file:") {
      door.aEl.textContent = T("ask.unavail");
      done();
      return;
    }
    const payload = askContext ? { question: q, scan: askContext } : { question: q };
    try {
      const res = await withTimeout(
        (signal) => fetch("/api/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload), signal }),
        20000
      );
      let data = null;
      try {
        data = await res.json();
      } catch (e) {}
      if (res.ok && data && typeof data.answer === "string") {
        if (data.refused) door.qEl.textContent = T("ask.hidden");
        door.aEl.textContent = data.answer;
        if (door.input) door.input.value = "";
      } else if (data && data.unavailable) {
        door.aEl.textContent = T("ask.unavail");
      } else {
        door.aEl.textContent = (data && data.error) || T("ask.unavail");
      }
    } catch (e) {
      door.aEl.textContent = T("ask.unavail");
    } finally {
      done();
    }
  }

  doors.forEach((door) => {
    if (!door.form) return;
    door.form.addEventListener("submit", (ev) => {
      ev.preventDefault();
      submitAsk(door.input.value, door);
    });
    if (door.clear) door.clear.addEventListener("click", () => (door.out.hidden = true));
    if (door.chips) {
      door.chips.addEventListener("click", (ev) => {
        const chip = ev.target.closest("[data-q]");
        if (!chip) return;
        door.input.value = chip.dataset.q;
        submitAsk(chip.dataset.q, door);
      });
    }
  });

  /* =====================================================================
     PASTE FORM & SAMPLE BUTTON
     ===================================================================== */
  let statusK = null;
  function setStatusK(k, v) {
    statusK = k ? [k, v] : null;
    setText($("#status"), k ? T(k, v) : "");
  }
  function setStatusRaw(s) {
    statusK = null;
    setText($("#status"), s);
  }
  const addrInput = $("#addr"),
    err = $("#addrErr"),
    scanBtn = $("#scanBtn"),
    sampleBtn = $("#sampleBtn");
  let errK = null;
  function showErr(k) {
    errK = k;
    err.textContent = k ? T(k) : "";
    err.hidden = !k;
    addrInput.setAttribute("aria-invalid", k ? "true" : "false");
  }
  addrInput.addEventListener("input", () => {
    if (!err.hidden) showErr(null);
  });

  let busy = false;
  $("#pasteForm").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (busy) return;
    const v = addrInput.value.trim();
    if (!isAddress(v)) {
      showErr(v ? "err.notAddr" : "err.empty");
      addrInput.focus();
      return;
    }
    showErr(null);
    busy = true;
    scanBtn.disabled = true;
    sampleBtn.disabled = true;
    const prevModel = model;
    play(readingModel(v), true);
    try {
      const m = await liveScan(v);
      setStatusK(m.kind === "exposed" ? "st.doneExposed" : "st.done");
      setAskContext(m);
      doors.forEach((d) => d.out && (d.out.hidden = true));
      play(m, true);
    } catch (e) {
      if (prevModel && !prevModel.reading) play(prevModel, false);
      if (e && e.message && !/abort/i.test(e.message)) setStatusRaw(e.message);
      else setStatusK("err.timeout");
    } finally {
      busy = false;
      scanBtn.disabled = false;
      sampleBtn.disabled = false;
    }
  });

  let SAMPLE_MODEL = null;
  function runSample(scroll) {
    if (!SAMPLE_MODEL) return;
    showErr(null);
    addrInput.value = SAMPLE.address;
    setStatusK("st.sample", { date: SAMPLE.snapshot });
    setAskContext(SAMPLE_MODEL);
    doors.forEach((d) => d.out && (d.out.hidden = true));
    if (scroll) $("#scan").scrollIntoView({ behavior: motionStill() ? "auto" : "smooth", block: "start" });
    play(SAMPLE_MODEL, true);
  }
  sampleBtn.addEventListener("click", () => runSample(false));
  if ($("#exFill")) $("#exFill").addEventListener("click", () => runSample(false));
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-fill-sample]");
    if (b) runSample(false);
  });

  $("#copyKey").addEventListener("click", async () => {
    if (!model || !model.proof) return;
    try {
      await navigator.clipboard.writeText("0x" + model.proof.pub);
      setText($("#copyKey"), T("btn.copied"));
      setTimeout(() => setText($("#copyKey"), T("btn.copyKey")), 1600);
    } catch (e) {
      setText($("#copyKey"), T("btn.selectKey"));
    }
  });

  /* =====================================================================
     EXPOSURE BOARDS: contracts first, then large & public wallets.
     Row text is SIMULATION sample content; keys are never invented.
     ===================================================================== */
  const sumRow = (p) => `<span class="sum">${p.join(" + ")} = ${p.reduce((a, b) => a + b, 0)}</span>`;
  const CONTRACT_ROWS = [
    { id: "bridge", sub: "sample C", since: "8 Feb 2023", parts: [40, 24, 12, 6, 10], facts: ["who", "signers", "value"] },
    { id: "stock", sub: "sample A", since: "30 Jun 2025", parts: [40, 21, 4, 2, 10], facts: ["who", "owner", "value"] },
    { id: "factory", sub: "sample B", since: "12 Nov 2024", parts: [40, 15, 6, 4, 10], facts: ["who", "signers", "value"] },
    { id: "hashwallet", sub: "sample D", since: "20 Nov 2026", parts: [40, 8, 0, 2, 10], facts: ["who", "upgrade", "value"] },
  ];
  const WALLET_ROWS = [
    { id: "hot", sub: "sample E", since: "2 Mar 2021", parts: [40, 25, 15, 10, 0], facts: ["since", "value", "sig"] },
    { id: "treasury", sub: "sample F", since: "17 Aug 2022", parts: [40, 22, 15, 6, 0], facts: ["since", "value", "sig"] },
    { real: true },
    { id: "cold", sub: "sample G", since: "—", parts: [0, 0, 0, 0, 0], facts: ["status", "means"] },
  ];
  const BOARD_FACT_KEY = { who: "bf.who", signers: "bf.signers", owner: "bf.owner", value: "bf.value", upgrade: "bf.upgrade", since: "f.since", sig: "f.sigOn", status: "f.status", means: "f.means" };

  function localRow(r) {
    if (r.local) return r;
    const p = "b." + r.id + ".";
    return {
      name: T(p + "name"),
      sub: r.sub,
      who: T(p + "who"),
      status: T(p + "status"),
      since: r.since,
      parts: r.parts,
      facts: r.facts.map((f) => [T(BOARD_FACT_KEY[f]), T(p + (f === "who" ? "whoF" : f === "status" ? "statusF" : f))]),
    };
  }

  function boardRow(r, idx, listId) {
    const li = el("li");
    const id = `${listId}-${idx}`;
    const btn = el("button", "b-row");
    btn.type = "button";
    btn.setAttribute("aria-expanded", "false");
    btn.setAttribute("aria-controls", id);
    const total = r.parts.reduce((a, b) => a + b, 0);
    btn.innerHTML =
      `<span class="b-name">${esc(r.name)}<small>${esc(r.sub)}</small></span>` +
      `<span class="b-cell">${esc(r.who)}</span>` +
      `<span class="b-cell">${esc(r.status)}</span>` +
      `<span class="b-cell mono">${esc(r.since)}</span>` +
      `<span class="b-score"><span class="b-pips" aria-hidden="true">${pips(r.parts)}</span>${total}</span>`;

    const more = el("div", "b-more");
    more.id = id;
    more.hidden = true;
    const fp = el("div", "fp");
    const fpg = el("div", "fp-grid");
    fpg.setAttribute("aria-hidden", "true");
    const fpCells = Array.from({ length: 32 }, () => fpg.appendChild(el("span", "m", "·")));
    const fpDots = el("canvas", "dots fp-dots");
    fpDots.setAttribute("aria-hidden", "true");
    fp.append(fpg, fpDots, el("p", "fp-k mono", r.key ? T("fp.real") : T("fp.sample")));
    more.appendChild(fp);

    const dl = el("dl", "facts");
    const rows = r.facts.concat([[T("f.score"), sumRow(r.parts)]]).map(([k, v]) => {
      const d = el("div"),
        dt = el("dt", null, k),
        dd = el("dd", "m", "·");
      d.append(dt, dd);
      dl.appendChild(d);
      return { dd, v };
    });
    more.appendChild(dl);
    if (r.run) {
      const b = el("button", "btn btn-line act", T("btn.runAbove"));
      b.type = "button";
      b.addEventListener("click", () => runSample(true));
      more.appendChild(b);
    }

    btn.addEventListener("click", () => {
      const open = btn.getAttribute("aria-expanded") === "true";
      btn.setAttribute("aria-expanded", String(!open));
      more.hidden = open;
      if (open) return;
      if (window.REVEALD_DOTS) window.REVEALD_DOTS.fingerprint(fpDots, r.key || "", motionStill());
      rows.forEach((x) => {
        x.dd.textContent = "·".repeat(Math.min(24, x.v.replace(/<[^>]+>/g, "").length));
        x.dd.className = "m";
      });
      const reveal = (i) => {
        rows[i].dd.innerHTML = rows[i].v;
        rows[i].dd.className = "";
      };
      fpCells.forEach((c) => {
        c.textContent = "·";
        c.className = "m";
      });
      if (motionStill()) {
        rows.forEach((_, i) => reveal(i));
        if (r.key)
          fpCells.forEach((c, i) => {
            c.textContent = r.key[i];
            c.className = "";
          });
      } else {
        rows.forEach((_, i) => setTimeout(() => reveal(i), 70 + i * 95));
        if (r.key) {
          fpCells.forEach((c, i) => {
            const delay = 30 + ((i % 16) + Math.floor(i / 16) * 2) * 22;
            setTimeout(() => {
              c.textContent = "▐";
              c.className = "flip";
            }, delay);
            setTimeout(() => {
              c.textContent = r.key[i];
              c.className = "";
            }, delay + 55);
          });
        }
      }
    });
    li.append(btn, more);
    return li;
  }

  function pips(parts) {
    let s = "";
    const total = parts.reduce((a, b) => a + b, 0);
    for (let i = 0; i < 10; i++) s += `<i class="${i < Math.round(total / 10) ? "on" : ""}"></i>`;
    return s;
  }

  function boardSummary(host, rows) {
    if (!host) return;
    const total = (r) => r.parts.reduce((a, b) => a + b, 0);
    const scores = rows.map(total).sort((a, b) => a - b);
    const keyed = rows.filter((r) => r.parts[0] > 0).length;
    const mid = scores.length % 2 ? scores[(scores.length - 1) / 2] : (scores[scores.length / 2 - 1] + scores[scores.length / 2]) / 2;
    host.innerHTML =
      `<div><dt>${T("bs.rows")}</dt><dd>${rows.length}</dd></div>` +
      `<div><dt>${T("bs.keyed")}</dt><dd>${keyed} / ${rows.length}</dd></div>` +
      `<div><dt>${T("bs.top")}</dt><dd>${scores[scores.length - 1]}</dd></div>` +
      `<div><dt>${T("bs.median")}</dt><dd>${mid}</dd></div>`;
  }

  function renderBoards() {
    const sm = SAMPLE_MODEL;
    const realRow = sm
      ? {
          local: true,
          name: short(SAMPLE.address),
          sub: T("b.real.sub", { date: SAMPLE.snapshot }),
          who: T("b.real.who"),
          status: T("b.real.status"),
          since: fmtDate(SAMPLE.blockTs),
          parts: sm.score.parts,
          run: true,
          key: sm.proof.pub.slice(0, 32),
          facts: [
            [T("f.since"), `${fmtDate(SAMPLE.blockTs)} <span class="mono">· ${T("w.block")} ${fmtInt(Number(BigInt(SAMPLE.tx.blockNumber)))}</span>`],
            [T("f.value"), sm.facts[3][1]],
            [T("f.sigOn"), sm.facts[4][1]],
          ],
        }
      : null;
    const total = (r) => r.parts.reduce((a, b) => a + b, 0);
    const wallets = WALLET_ROWS.map((r) => (r.real ? realRow : r && localRow(r)))
      .filter(Boolean)
      .sort((a, b) => total(b) - total(a));
    const contracts = CONTRACT_ROWS.map(localRow).sort((a, b) => total(b) - total(a));
    const c = $("#rowsContracts"),
      w = $("#rowsWallets");
    c.textContent = "";
    w.textContent = "";
    contracts.forEach((r, i) => c.appendChild(boardRow(r, i, "c")));
    wallets.forEach((r, i) => w.appendChild(boardRow(r, i, "w")));
    boardSummary($("#sumContracts"), contracts);
    boardSummary($("#sumWallets"), wallets);
  }

  /* =====================================================================
     TOKEN & OFFICIAL CONTRACTS: config-driven
     ===================================================================== */
  function renderToken() {
    const b = $("#tokenBody");
    const where = [CONFIG.venue, CONFIG.network].filter(Boolean).join(" · ");
    if (CONFIG.ca) {
      const name = CONFIG.ticker ? "$" + esc(CONFIG.ticker) : T("tk.theToken");
      b.innerHTML =
        `<p class="lead">${T("tk.trades", { name, where: esc(where) })}</p><dl class="facts">` +
        `<div><dt>${T("tk.ca")}</dt><dd class="ca"><code>${esc(CONFIG.ca)}</code><button class="btn-text mono" type="button" data-copy="${esc(CONFIG.ca)}">${T("btn.copy")}</button>` +
        (CONFIG.explorerAddressUrl ? `<a class="btn-text mono" href="${esc(CONFIG.explorerAddressUrl + CONFIG.ca)}" target="_blank" rel="noopener noreferrer">${T("btn.explorer")}</a>` : "") +
        (CONFIG.launchUrl ? `<a class="btn-text mono" href="${esc(CONFIG.launchUrl)}" target="_blank" rel="noopener noreferrer">${T("btn.venue")}</a>` : "") +
        `</dd></div>` +
        (CONFIG.network ? `<div><dt>${T("tk.network")}</dt><dd>${esc(CONFIG.network)} <span class="mono">· chain id ${esc(CONFIG.chainId)}</span></dd></div>` : "") +
        `<div><dt>${T("tk.venueNote")}</dt><dd>${T("tk.venueLive")}</dd></div></dl>`;
    } else {
      b.innerHTML =
        `<p class="lead">${T("tk.revealed")}</p><dl class="facts">` +
        (where ? `<div><dt>${T("tk.venue")}</dt><dd>${esc(where)}${CONFIG.chainId ? ` <span class="mono">· chain id ${esc(CONFIG.chainId)}</span>` : ""}</dd></div>` : "") +
        `<div><dt>${T("tk.howCheck")}</dt><dd>${T("tk.howCheckD")}</dd></div>` +
        `<div><dt>${T("tk.venueNote")}</dt><dd>${T("tk.venuePre")}</dd></div></dl>`;
    }
  }

  function renderContracts() {
    const b = $("#contractsBody");
    if (!CONFIG.contracts.length) {
      b.innerHTML =
        `<p class="lead">${T("oc.atLaunch")}</p><dl class="facts">` +
        `<div><dt>${T("oc.until")}</dt><dd>${T("oc.untilD")}</dd></div>` +
        `<div><dt>${T("oc.anti")}</dt><dd>${T("oc.antiD")}</dd></div></dl>`;
      return;
    }
    b.innerHTML =
      `<dl class="facts">` +
      CONFIG.contracts
        .map(
          (c) =>
            `<div><dt>${esc(c.label)}</dt><dd class="ca"><code>${esc(c.address)}</code>` +
            (c.network ? ` <span class="mono">· ${esc(c.network)}</span>` : "") +
            `<button class="btn-text mono" type="button" data-copy="${esc(c.address)}">${T("btn.copy")}</button></dd></div>`
        )
        .join("") +
      `</dl>`;
  }

  document.addEventListener("click", async (e) => {
    const t = e.target.closest("[data-copy]");
    if (!t) return;
    try {
      await navigator.clipboard.writeText(t.dataset.copy);
      t.textContent = T("btn.copied");
      setTimeout(() => (t.textContent = T("btn.copy")), 1600);
    } catch (x) {}
  });

  /* =====================================================================
     KEY-DERIVED FOOTER WORDMARK. Masked until a scan (or the sample) lands:
     no key bytes are shown before the visitor asks for them.
     ===================================================================== */
  function renderFooterWordmark(m) {
    const host = $("#footWordmark"),
      capL = $("#fwCapLeft"),
      capR = $("#fwCapRight");
    if (!host) return;
    const word = "REVEALD";
    const pub = m && m.proof && m.proof.pub ? m.proof.pub : "";
    host.textContent = "";
    for (let i = 0; i < word.length; i++) {
      const col = el("div", "fw-ch");
      col.append(el("span", "fw-byte", pub ? pub.slice(i * 16, i * 16 + 8) : "········"), el("span", "fw-glyph", word[i]));
      host.appendChild(col);
    }
    if (capL) capL.textContent = !pub ? T("fw.await") : m.sim ? T("fw.sample", { key: short("0x" + pub) }) : T("fw.live", { key: short("0x" + pub), addr: short(m.address) });
    if (capR) capR.textContent = T("fw.right");
  }

  /* =====================================================================
     CHECK IT WITHOUT US: link to this scan, raw result JSON, explorer pages.
     Every link points at public data a third party can open; nothing is summarised.
     ===================================================================== */
  const EXPLORER_TX = { 1: "https://etherscan.io/tx/", 42161: "https://arbiscan.io/tx/", 8453: "https://basescan.org/tx/", 10: "https://optimistic.etherscan.io/tx/", 137: "https://polygonscan.com/tx/" };
  function paintActions(m) {
    const box = $("#resAct");
    if (!box) return;
    const show = !!(m && !m.idle && !m.reading && m.address);
    box.hidden = !show;
    if (!show) return;
    $("#actLink").textContent = T("act.link");
    $("#actJson").textContent = T("act.json");
    $("#actJson").hidden = !m.scanData;
    const tx = $("#actTx"),
      ad = $("#actAddr");
    const base = m.proofTx && EXPLORER_TX[m.proofTx.chainId || 1];
    tx.hidden = !(m.proofTx && base);
    if (!tx.hidden) {
      tx.href = base + m.proofTx.hash;
      tx.textContent = T("act.tx");
    }
    ad.href = "https://etherscan.io/address/" + m.address;
    ad.textContent = T("act.addr");
    ad.hidden = false;
  }
  if ($("#actLink"))
    $("#actLink").addEventListener("click", async () => {
      if (!model || !model.address) return;
      const u = new URL(location.href);
      u.search = "";
      u.hash = "";
      u.searchParams.set(model.sim ? "sample" : "scan", model.sim ? "1" : model.address);
      if (I18N && I18N.lang !== "en") u.searchParams.set("lang", I18N.lang);
      try {
        await navigator.clipboard.writeText(u.toString());
        setText($("#actLink"), T("btn.copied"));
      } catch (e) {
        setText($("#actLink"), u.toString());
      }
      setTimeout(() => setText($("#actLink"), T("act.link")), 1800);
    });
  if ($("#actJson"))
    $("#actJson").addEventListener("click", () => {
      if (!model || !model.scanData) return;
      const blob = new Blob([JSON.stringify(model.scanData, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `reveald-${model.sim ? "sample-" : ""}${model.address.toLowerCase()}.json`;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        URL.revokeObjectURL(a.href);
        a.remove();
      }, 500);
    });
  window.addEventListener("reveald:model", (ev) => paintActions(ev.detail));

  /* =====================================================================
     PUBLIC HANDLE FOR scenes.js (one engine)
     ===================================================================== */
  window.REVEALD_PAGE = {
    get sample() {
      return SAMPLE_MODEL;
    },
    get current() {
      return model;
    },
    config: CONFIG,
    still: () => motionStill(),
    T,
  };

  /* =====================================================================
     LANGUAGE SWITCH: rebuild every dynamic string from the same inputs.
     ===================================================================== */
  window.addEventListener("reveald:lang", () => {
    paintMotion();
    paintRail();
    if (menuBtn) menuBtn.textContent = T(drawer && !drawer.hidden ? "menu.close" : "menu.open");
    if (errK) showErr(errK);
    if (statusK) setText($("#status"), T(statusK[0], statusK[1]));
    if (SAMPLE_MODEL) SAMPLE_MODEL = buildSample();
    renderBoards();
    renderToken();
    renderContracts();
    $("#copyKey").textContent = T("btn.copyKey");
    if (model) {
      const wasSample = model.sim && model._fn === buildSample;
      const nm = wasSample ? SAMPLE_MODEL : rebuild(model);
      const ctxModel = askContext ? nm : null;
      setAskContext(ctxModel || (model.idle ? nm : null));
      cancelAnimationFrame(rafId);
      rafId = 0;
      playing = false;
      mountModel(nm);
      measure();
      lastT = endOf(nm);
      frame(lastT);
    }
  });

  /* =====================================================================
     START: EMPTY MASKED BENCH. Nothing pre-resolved.
     ===================================================================== */
  renderToken();
  renderContracts();
  $("#copyKey").textContent = T("btn.copyKey");
  if (!window.RVC || !window.RVC.selfTest()) {
    setStatusK("st.selfTest");
    scanBtn.disabled = true;
    sampleBtn.disabled = true;
    renderBoards();
    play(idleBenchModel(), false);
    return;
  }
  try {
    SAMPLE_MODEL = buildSample();
  } catch (e) {
    setStatusK("st.sampleFail");
    sampleBtn.disabled = true;
  }
  renderBoards();
  const idle = idleBenchModel();
  setAskContext(idle);
  setStatusK("st.ready");
  play(idle, false);

  /* Shareable scans: ?scan=0x… runs a live scan on arrival; ?sample=1 runs the labelled sample. */
  try {
    const qp = new URLSearchParams(location.search);
    const qs = (qp.get("scan") || "").trim();
    if (isAddress(qs)) {
      addrInput.value = qs;
      setTimeout(() => $("#pasteForm").requestSubmit(), 60);
    } else if (qp.get("sample") === "1" && SAMPLE_MODEL) {
      setTimeout(() => runSample(false), 60);
    }
  } catch (e) {}

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      if (model) {
        measure();
        frame(playing ? lastT : endOf(model));
      }
    });
  }
})();
