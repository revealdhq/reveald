/* REVEALD server — static site + POST /api/scan + POST /api/ask.
   Built-in Node modules only (no npm install required).
   Reuses 03-web/crypto.js for keccak-256, RLP and secp256k1 public-key recovery.
   Upstream explainer config comes ONLY from env: POOL_BASE_URL, POOL_API_KEY, POOL_MODEL. */
"use strict";

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "127.0.0.1";
const TRUST_PROXY = process.env.TRUST_PROXY === "1";
/* --- deploy patch 2026-12-07 (jon): maintenance gate + health, FEEVA pattern.
   Gate ON while maintenance.on exists (admin console syncs it with site-config mode). --- */
const MAINT_FLAG = path.join(ROOT, "maintenance.on");
const MAINTENANCE_HTML = "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\">"
  + "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">"
  + "<meta name=\"robots\" content=\"noindex\">"
  + "<title>REVEALD \u00b7 Maintenance</title>"
  + "<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0b0e13;color:#e8e4d8;font-family:Georgia,serif;padding:24px}main{max-width:560px;text-align:center}.eyebrow{letter-spacing:.35em;font-size:11px;text-transform:uppercase;color:#c9a227}h1{font-weight:400;font-size:34px;margin:14px 0 10px}p{color:#9aa3ad;line-height:1.6;font-size:16px}</style></head>"
  + "<body><main><div class=\"eyebrow\">Site mode \u00b7 Maintenance</div><h1>REVEALD is in maintenance.</h1>"
  + "<p>Scheduled maintenance in progress. Public reads will resume shortly.</p></main></body></html>";

/* =====================================================================
   CRYPTO CORE — load the exact same crypto.js the browser runs.
   ===================================================================== */
function loadCrypto() {
  const src = fs.readFileSync(path.join(ROOT, "crypto.js"), "utf8");
  const sandbox = { window: {} };
  vm.runInNewContext(src, sandbox, { filename: "crypto.js" });
  const rvc = sandbox.window && sandbox.window.RVC;
  if (!rvc || !rvc.selfTest()) {
    throw new Error("REVEALD crypto self-test failed.");
  }
  return rvc;
}
const RVC = loadCrypto();

/* =====================================================================
   CHAINS — genuinely checked public EVM chains (no API keys required).
   ===================================================================== */
const CHAINS = [
  {
    name: "Ethereum",
    chainId: 1,
    rpcs: ["https://ethereum-rpc.publicnode.com", "https://eth.drpc.org"],
    archiveRpc: "https://eth.drpc.org",
    txlist: "https://eth.blockscout.com/api",
    recover: true,
    primary: true,
  },
  {
    name: "Robinhood Chain",
    chainId: 4663,
    rpcs: [
      "https://rpc.mainnet.chain.robinhood.com",
      "https://robinhood-rpc.publicnode.com",
      "https://robinhood.drpc.org",
    ],
    archiveRpc: "https://robinhood.drpc.org",
    txlist: "https://robinhoodchain.blockscout.com/api",
    recover: true,
    primary: true,
  },
  {
    name: "Elysium",
    chainId: 99901,
    rpcs: ["https://rpc.elysium.kinetiq.xyz"],
    archiveRpc: "https://rpc.elysium.kinetiq.xyz",
    txlist: "https://elysium.kinetiq.xyz/api",
    recover: true,
    primary: true,
  },
  { name: "Arbitrum One", chainId: 42161, rpcs: ["https://arbitrum-one-rpc.publicnode.com"] },
  { name: "Base", chainId: 8453, rpcs: ["https://base-rpc.publicnode.com"] },
  { name: "OP Mainnet", chainId: 10, rpcs: ["https://optimism-rpc.publicnode.com"] },
  { name: "Polygon", chainId: 137, rpcs: ["https://polygon-bor-rpc.publicnode.com"] },
];

const IS_ADDRESS = /^0x[0-9a-fA-F]{40}$/;

const fmtDate = (ts) =>
  new Date(ts * 1000).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

/* ---------- score: exact formula printed on index.html and docs.html ---------- */
function scoreOf(f) {
  if (!f.exposed) {
    return {
      total: 0,
      parts: [0, 0, 0, 0, 0],
      breakdown: { publicKey: 0, value: 0, time: 0, reach: 0, controls: 0 },
    };
  }
  const publicKey = 40;
  const value = Math.round(25 * Math.min(1, Math.log10(1 + Math.max(0, f.eth)) / 3));
  const time = Math.round(f.days == null ? 0 : 15 * Math.min(1, f.days / 1825));
  const reach = 2 * Math.min(5, f.chainsWithSig);
  const controls = f.controls ? 10 : 0;
  const parts = [publicKey, value, time, reach, controls];
  return {
    total: parts.reduce((a, b) => a + b, 0),
    parts,
    breakdown: { publicKey, value, time, reach, controls },
  };
}

/* =====================================================================
   NETWORK HELPERS — bounded timeouts, plain errors, no URL/upstream leaks.
   ===================================================================== */
async function fetchWithTimeout(url, options, timeoutMs) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: ctl.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function rpcSingle(url, method, params, timeoutMs = 10000) {
  const res = await fetchWithTimeout(
    url,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    },
    timeoutMs
  );
  if (!res.ok) throw new Error("rpc-http-" + res.status);
  const json = await res.json();
  if (json.error) throw new Error("rpc-error");
  return json.result;
}

async function rpcCall(urls, method, params, timeoutMs = 10000) {
  let lastErr = null;
  for (const url of urls) {
    try {
      return await rpcSingle(url, method, params, timeoutMs);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error("rpc-failed");
}

async function fetchJsonStrict(url, timeoutMs = 10000) {
  const res = await fetchWithTimeout(
    url,
    { headers: { accept: "application/json" } },
    timeoutMs
  );
  if (!res.ok) throw new Error("http-" + res.status);
  const ct = String(res.headers.get("content-type") || "").toLowerCase();
  if (!ct.includes("json")) throw new Error("non-json");
  return res.json();
}

/* =====================================================================
   SCAN — find first outgoing tx, recover key, hash, compare, score.
   ===================================================================== */
async function recoverViaTxlist(chain, lc) {
  if (!chain.txlist) return null;
  const base = `${chain.txlist}?module=account&action=txlist&address=${lc}&page=1&offset=100&sort=`;
  const outgoingOf = (j) =>
    (Array.isArray(j && j.result) ? j.result : []).filter(
      (x) => String(x.from || "").toLowerCase() === lc
    );

  let list = [];
  let atLeast = false;
  try {
    list = outgoingOf(await fetchJsonStrict(base + "asc", 10000));
  } catch (e) {
    return null;
  }
  if (!list.length) {
    try {
      list = outgoingOf(await fetchJsonStrict(base + "desc", 10000));
      list.reverse(); // oldest of the fetched page first
      atLeast = true;
    } catch (e) {
      return null;
    }
  }
  if (!list.length) return null;
  list.sort((a, b) => (Number(a.blockNumber) - Number(b.blockNumber)) || (Number(a.nonce) - Number(b.nonce)));

  const first = list[0];
  const since = first
    ? {
        block: Number(first.blockNumber),
        ts: Number(first.timeStamp),
        chain: chain.name,
        chainId: chain.chainId,
        atLeast,
      }
    : null;

  for (const item of list.slice(0, 6)) {
    let tx;
    try {
      tx = await rpcCall(chain.rpcs, "eth_getTransactionByHash", [item.hash], 10000);
    } catch (e) {
      continue;
    }
    if (!tx) continue;
    let proof;
    try {
      proof = RVC.proveTransaction(tx);
    } catch (e) {
      continue; // unsupported tx type: try the next candidate
    }
    proof.matches = proof.derived === lc.slice(2);
    return {
      proof,
      tx: {
        hash: item.hash,
        block: Number(item.blockNumber),
        ts: Number(item.timeStamp),
        date: fmtDate(Number(item.timeStamp)),
        chain: chain.name,
        chainId: chain.chainId,
        atLeast,
      },
      since,
    };
  }
  return { proof: null, tx: null, since };
}

async function recoverViaArchiveBinarySearch(chain, lc) {
  if (!chain.archiveRpc) return null;
  let latestHex;
  try {
    latestHex = await rpcSingle(chain.archiveRpc, "eth_blockNumber", [], 8000);
  } catch (e) {
    return null;
  }
  let lo = 0;
  let hi = Number(BigInt(latestHex));
  if (!(hi > 0)) return null;

  // Binary search for the first block where eth_getTransactionCount(address, block) > 0
  let steps = 0;
  while (lo < hi && steps < 36) {
    const mid = Math.floor((lo + hi) / 2);
    let nHex;
    try {
      nHex = await rpcSingle(
        chain.archiveRpc,
        "eth_getTransactionCount",
        [lc, "0x" + mid.toString(16)],
        8000
      );
    } catch (e) {
      return null;
    }
    steps++;
    if (BigInt(nHex) > 0n) hi = mid;
    else lo = mid + 1;
  }

  let blk;
  try {
    blk = await rpcSingle(
      chain.archiveRpc,
      "eth_getBlockByNumber",
      ["0x" + lo.toString(16), true],
      10000
    );
  } catch (e) {
    return null;
  }
  if (!blk || !Array.isArray(blk.transactions)) return null;

  const ts = Number(BigInt(blk.timestamp || "0x0"));
  const sent = blk.transactions.filter(
    (t) => String(t.from || "").toLowerCase() === lc
  );
  const since = {
    block: lo,
    ts,
    chain: chain.name,
    chainId: chain.chainId,
    atLeast: false,
  };

  for (const tx of sent) {
    let proof;
    try {
      proof = RVC.proveTransaction(tx);
    } catch (e) {
      continue;
    }
    proof.matches = proof.derived === lc.slice(2);
    return {
      proof,
      tx: {
        hash: tx.hash,
        block: lo,
        ts,
        date: fmtDate(ts),
        chain: chain.name,
        chainId: chain.chainId,
        atLeast: false,
      },
      since,
    };
  }
  return { proof: null, tx: null, since };
}

async function recoverOnChain(chain, lc) {
  const fromList = await recoverViaTxlist(chain, lc);
  if (fromList && fromList.proof) return fromList;
  const fromArchive = await recoverViaArchiveBinarySearch(chain, lc);
  if (fromArchive && fromArchive.proof) return fromArchive;
  return fromList || fromArchive || null;
}

async function scanAddress(address) {
  const lc = address.toLowerCase();
  const ethChain = CHAINS[0];
  const primaryChains = CHAINS.filter((c) => c.primary);

  const [codeSettled, balSettled, nonceSettled] = await Promise.all([
    Promise.allSettled(
      primaryChains.map((c) => rpcCall(c.rpcs, "eth_getCode", [lc, "latest"], 10000))
    ),
    rpcCall(ethChain.rpcs, "eth_getBalance", [lc, "latest"], 10000)
      .then((value) => ({ status: "fulfilled", value }))
      .catch((reason) => ({ status: "rejected", reason })),
    Promise.allSettled(
      CHAINS.map((c) =>
        rpcCall(c.rpcs, "eth_getTransactionCount", [lc, "latest"], 10000).then((h) =>
          Number(BigInt(h))
        )
      )
    ),
  ]);

  const nowTs = Math.floor(Date.now() / 1000);
  const readAt = new Date(nowTs * 1000).toISOString();
  const readDate = fmtDate(nowTs);

  const chains = CHAINS.map((c, i) => ({
    name: c.name,
    chainId: c.chainId,
    nonce: nonceSettled[i].status === "fulfilled" ? nonceSettled[i].value : null,
    reached: nonceSettled[i].status === "fulfilled",
  }));

  const reachedChains = chains.filter((c) => c.reached);
  const primaryReached = primaryChains.some((pc) =>
    chains.some((c) => c.chainId === pc.chainId && c.reached)
  );
  if (!primaryReached || !reachedChains.length) {
    const err = new Error(
      "Couldn’t reach the public chain endpoints. Nothing was concluded. Try again in a moment."
    );
    err.statusCode = 503;
    throw err;
  }

  const contractOn = [];
  primaryChains.forEach((c, i) => {
    if (codeSettled[i].status === "fulfilled") {
      const code = String(codeSettled[i].value || "0x").toLowerCase();
      if (code !== "0x" && !code.startsWith("0xef0100")) {
        contractOn.push(c.name);
      }
    }
  });

  const ethWei = balSettled.status === "fulfilled" ? String(balSettled.value) : null;
  const eth = ethWei != null ? Number(BigInt(ethWei)) / 1e18 : 0;
  const balance = {
    eth,
    wei: ethWei,
    chain: "Ethereum",
    reached: balSettled.status === "fulfilled",
    snapshot: "at scan time",
  };

  const withSig = reachedChains.filter((c) => c.nonce > 0);

  // Contract check: on Ethereum, or on Robinhood/Elysium with no outgoing EOA signatures
  if (contractOn.includes("Ethereum") || (contractOn.length > 0 && !withSig.length)) {
    return {
      kind: "contract",
      address,
      readAt,
      readDate,
      source: "public chain data",
      contractOn,
      proof: null,
      tx: null,
      daysExposed: null,
      balance,
      chains,
      chainsChecked: reachedChains.length,
      chainsSignedOn: [],
      controlsContracts: false,
      score: null,
    };
  }

  // Receive-only / never-signed address
  if (!withSig.length) {
    return {
      kind: "clean",
      address,
      readAt,
      readDate,
      source: "public chain data",
      proof: null,
      tx: null,
      daysExposed: 0,
      balance,
      chains,
      chainsChecked: reachedChains.length,
      chainsSignedOn: [],
      controlsContracts: false,
      score: scoreOf({ exposed: false }),
    };
  }

  // Recover the public key from the first outgoing tx on Ethereum, Robinhood Chain, or Elysium
  let recovered = null;
  for (const chain of primaryChains) {
    const info = chains.find((x) => x.chainId === chain.chainId);
    if (!info || !info.reached || !(info.nonce > 0)) continue;
    const res = await recoverOnChain(chain, lc);
    if (res && res.proof) {
      recovered = res;
      break;
    }
    if (!recovered && res && res.since) recovered = res;
  }

  const proof = recovered ? recovered.proof : null;
  const tx = recovered ? recovered.tx : null;
  const since = recovered ? recovered.since : null;
  const daysExposed =
    since && since.ts > 0 ? Math.max(0, Math.floor((nowTs - since.ts) / 86400)) : null;

  const kind = proof ? (proof.matches ? "exposed" : "mismatch") : "elsewhere";
  const score =
    kind === "mismatch"
      ? null
      : scoreOf({
          exposed: true,
          eth,
          days: daysExposed,
          chainsWithSig: withSig.length,
          controls: false,
        });

  return {
    kind,
    address,
    readAt,
    readDate,
    source: "public chain data",
    proof,
    tx,
    since,
    daysExposed,
    balance,
    chains,
    chainsChecked: reachedChains.length,
    chainsSignedOn: withSig.map((c) => c.name),
    controlsContracts: false,
    score,
  };
}

/* =====================================================================
   HERO EXPLAINER (/api/ask) — grounded in Docs + scan facts only.
   ===================================================================== */
const DOCS_KNOWLEDGE = `
REVEALD FACTS & METHODOLOGY (from REVEALD Docs):
1. Signature to key:
   - An EVM account is a key pair on the secp256k1 curve. The private key never leaves the wallet. The public key is a 64-byte point (128 hex characters).
   - Sending any transaction requires signing it. The signature values r, s, and v are stored on-chain forever.
   - Public-key recovery (standard ECDSA): rebuild the signed bytes for the transaction type (legacy, EIP-155, type 1, type 2), hash with keccak-256 to get digest z, take curve point R from r and v, compute Q = r^-1 (s*R - z*G). Q is the 64-byte public key.
2. The match:
   - An EVM address is the last 20 bytes (40 hex characters) of keccak-256(public key).
   - REVEALD hashes the rebuilt 64-byte key and compares its last 40 hex characters to the pasted address. If all 40 match, the key is proven. If even one differs, REVEALD says "no match" and claims nothing (no score, no exposure).
3. What "exposed" does and does not mean:
   - Exposed means the public key is published on a public chain and anyone can rebuild it.
   - It does NOT mean the private key is known, that funds are at risk today, or that anything was hacked. Turning a public key into a private key would require a large, error-corrected quantum computer running Shor's algorithm. None exists today. Exposure is what would be at risk if one ever did.
   - "No signature found" does NOT mean safe: it only means no outgoing transaction was found on the chains checked. Signing an off-chain message, permit, or login also reveals the key without leaving an on-chain transaction.
   - Contracts have no private key of their own. Their exposure belongs to whoever can change them (owner, admin, or multisig signers). They are not scored directly by the address scanner.
   - One practical habit: keep savings in a receive-only address that has never signed anything; on EVM chains the key is revealed only when you sign.
4. Score formula (0 to 100, computed only from printed facts):
   - Public key: 40 points (given once the key is rebuilt and matched, or an outgoing signature is found on any checked chain).
   - Value behind it: 0 to 25 points = round(25 * min(1, log10(1 + ETH) / 3)), full at 999 ETH. Ethereum ETH only.
   - Time exposed: 0 to 15 points = round(15 * min(1, days / 1825)), full at 5 years.
   - Reach: 0 to 10 points = 2 per chain with a signature, capped at 10 (5 chains).
   - Controls contracts: 0 or 10 points (not checked in this version, always 0 today).
   - Receive-only (no signature found) scores 0. Contracts and mismatches are not scored.
5. Known limits of the score:
   - Scores bunch together because 40 points come from being exposed at all and active wallets quickly collect time and reach points, leaving mostly value to separate them.
   - Value counts Ethereum ETH only; tokens and balances on other chains are not counted yet.
   - Time starts at the first visible transaction, not off-chain signatures.
   - Contract control is not detected yet (0 for everyone today).
   - The score measures exposure, not likelihood of loss or when a quantum computer might arrive.
6. Chains genuinely checked in this version (7 EVM chains):
   - Ethereum (chain id 1): transaction count, balance, contract code, outgoing transactions, key recovery.
   - Robinhood Chain (chain id 4663): transaction count, contract code, outgoing transactions, key recovery.
   - Elysium (chain id 99901): transaction count, contract code, outgoing transactions, key recovery.
   - Arbitrum One, Base, OP Mainnet, Polygon: transaction count (reach).
   - HyperEVM is not checked yet.
7. FAQ:
   - Quantum timelines: nobody knows; estimates disagree by many years; REVEALD does not predict a date.
   - Boards: list public addresses only (contracts and large/public wallets), never private individuals; sample rows are labelled SIMULATION until launch.
   - Why no "connect wallet": signing anything reveals the public key; a scanner asking you to sign would expose the very thing it measures. Paste an address only.
   - Privacy / storage: scans are not stored.
   - Verify yourself: pick any sent transaction on a block explorer, fetch raw fields (r, s, v), rebuild signing digest z, run secp256k1 recovery, keccak-256 the 64-byte key, and compare its last 40 hex characters to the address. Docs also has a browser console recipe.
`.trim();

const ASK_SYSTEM_PROMPT = `You are the hero explainer for REVEALD (Quantum Exposure Scanner).
Follow these rules strictly:
1. Answer ONLY using the REVEALD Docs material and the visitor's scan facts provided below.
2. If a question asks about anything outside this material (price predictions, quantum dates, other protocols, unrelated topics, or unverified facts), say plainly that you don't know because it isn't covered here, and point the visitor to Docs (docs.html).
3. Keep answers short and factual (2 to 4 plain sentences, no fluff, no hype, no markdown headings).
4. NEVER ask the visitor to connect a wallet, sign a message, or share a private key or seed phrase.
5. If the visitor pastes a seed phrase, mnemonic, private key, or signature, refuse immediately and warn them clearly that REVEALD never needs secrets and they should treat any exposed secret as compromised.
6. Never mention any AI provider, model name, router, API, or upstream service.

${DOCS_KNOWLEDGE}`;

// Common BIP-39 vocabulary subset for server-side secret detection before any upstream call.
const BIP39_COMMON = new Set([
  "abandon","ability","able","about","above","absent","absorb","abstract","absurd","abuse",
  "access","accident","account","accuse","achieve","acid","acoustic","acquire","across","act",
  "action","actor","actual","adapt","add","addict","address","adjust","admit","adult",
  "advance","advice","affair","afford","afraid","again","age","agent","agree","ahead",
  "aim","air","airport","aisle","alarm","album","alcohol","alert","alien","all",
  "alley","allow","almost","alone","alpha","already","also","alter","always","amateur",
  "amazing","among","amount","amused","analyst","anchor","ancient","anger","angle","angry",
  "animal","ankle","announce","annual","another","answer","antenna","antique","anxiety","any",
  "apart","apology","appear","apple","approve","april","arch","arctic","area","arena",
  "argue","arm","armed","armor","army","around","arrange","arrest","arrive","arrow",
  "art","artist","artwork","ask","aspect","assault","asset","assist","assume","asthma",
  "athlete","atom","attack","attend","attitude","attract","auction","audit","august","aunt",
  "author","auto","autumn","average","avocado","avoid","awake","aware","away","awesome",
  "awful","awkward","axis","baby","bachelor","bacon","badge","bag","balance","balcony",
  "ball","bamboo","banana","banner","bar","barely","bargain","barrel","base","basic",
  "basket","battle","beach","bean","beauty","because","become","beef","before","begin",
  "behave","behind","believe","below","belt","bench","benefit","best","betray","better",
  "between","beyond","bicycle","bid","bike","bind","biology","bird","birth","bitter",
  "black","blade","blame","blanket","blast","bleak","bless","blind","blood","blossom",
  "blue","blur","blush","board","boat","body","boil","bomb","bone","bonus",
  "book","boost","border","boring","borrow","boss","bottom","bounce","box","boy",
  "bracket","brain","brand","brass","brave","bread","breeze","brick","bridge","brief",
  "bright","bring","brisk","broccoli","broken","bronze","broom","brother","brown","brush",
  "bubble","buddy","budget","buffalo","build","bulb","bulk","bullet","bundle","bunker",
  "burden","burger","burst","bus","business","busy","butter","buyer","buzz","cabbage",
  "cabin","cable","cactus","cage","cake","call","calm","camera","camp","can",
  "canal","cancel","candy","cannon","canoe","canvas","canyon","capable","capital","captain",
  "car","carbon","card","cargo","carpet","carry","cart","case","cash","casino",
  "castle","casual","cat","catalog","catch","category","cattle","caught","cause","caution",
  "cave","ceiling","celery","cement","census","century","cereal","certain","chair","chalk",
  "champion","change","chaos","chapter","charge","chase","chat","cheap","check","cheese",
  "chef","cherry","chest","chicken","chief","child","chimney","choice","choose","chronic",
  "chuckle","chunk","churn","cigar","cinnamon","circle","citizen","city","civil","claim",
  "clap","clarify","claw","clay","clean","clerk","clever","click","client","cliff",
  "climb","clinic","clip","clock","clog","close","cloth","cloud","clown","club",
  "clump","cluster","clutch","coach","coast","coconut","code","coffee","coil","coin",
  "collect","color","column","combine","come","comfort","comic","common","company","concert",
  "conduct","confirm","congress","connect","consider","control","convince","cook","cool","copper",
  "copy","coral","core","corn","correct","cost","cotton","couch","country","couple",
  "course","cousin","cover","coyote","crack","cradle","craft","cram","crane","crash",
  "crater","crawl","crazy","cream","credit","creek","crew","cricket","crime","crisp",
  "critic","crop","cross","crouch","crowd","crucial","cruel","cruise","crumble","crunch",
  "crush","cry","crystal","cube","culture","cup","cupboard","curious","current","curtain",
  "curve","cushion","custom","cute","cycle","dad","damage","damp","dance","danger",
  "daring","dash","daughter","dawn","day","deal","debate","debris","decade","december",
  "decide","decline","decorate","decrease","deer","defense","define","defy","degree","delay",
  "deliver","demand","demise","denial","dentist","deny","depart","depend","deposit","depth",
  "deputy","derive","describe","desert","design","desk","despair","destroy","detail","detect",
  "develop","device","devote","diagram","dial","diamond","diary","dice","diesel","diet",
  "differ","digital","dignity","dilemma","dinner","dinosaur","direct","dirt","disagree","discover",
  "disease","dish","dismiss","disorder","display","distance","divert","divide","divorce","dizzy",
  "doctor","document","dog","doll","dolphin","domain","donate","donkey","donor","door",
  "dose","double","dove","draft","dragon","drama","drastic","draw","dream","dress",
  "drift","drill","drink","drip","drive","drop","drum","dry","duck","dumb",
  "dune","during","dust","dutch","duty","dwarf","dynamic","eager","eagle","early",
  "earn","earth","easily","east","easy","echo","ecology","economy","edge","edit",
  "educate","effort","egg","eight","either","elbow","elder","electric","elegant","element",
  "elephant","elevator","elite","else","embark","embody","embrace","emerge","emotion","employ",
  "empower","empty","enable","enact","end","endless","endorse","enemy","energy","enforce",
  "engage","engine","enhance","enjoy","enlist","enough","enrich","enroll","ensure","enter",
  "entire","entry","envelope","episode","equal","equip","era","erase","erode","erosion",
  "error","erupt","escape","essay","essence","estate","eternal","ethics","evidence","evil",
  "evoke","evolve","exact","example","excess","exchange","excite","exclude","excuse","execute",
  "exercise","exhaust","exhibit","exile","exist","exit","exotic","expand","expect","expire",
  "explain","expose","express","extend","extra","eye","eyebrow","fabric","face","faculty",
  "fade","faint","faith","fall","false","fame","family","famous","fan","fancy",
  "fantasy","farm","fashion","fat","fatal","father","fatigue","fault","favorite","feature",
  "february","federal","fee","feed","feel","female","fence","festival","fetch","fever",
  "few","fiber","fiction","field","figure","file","film","filter","final","find",
  "fine","finger","finish","fire","firm","first","fiscal","fish","fit","fitness",
  "fix","flag","flame","flash","flat","flavor","flee","flight","flip","float",
  "flock","floor","flower","fluid","flush","fly","foam","focus","fog","foil",
  "fold","follow","food","foot","force","forest","forget","fork","fortune","forum",
  "forward","fossil","foster","found","fox","fragile","frame","frequent","fresh","friend",
  "fringe","frog","front","frost","frown","frozen","fruit","fuel","fun","funny",
  "furnace","fury","future","gadget","gain","galaxy","gallery","game","gap","garage",
  "garbage","garden","garlic","garment","gas","gasp","gate","gather","gauge","gaze",
  "general","genius","genre","gentle","genuine","gesture","ghost","giant","gift","giggle",
  "ginger","giraffe","girl","give","glad","glance","glare","glass","glide","glimpse",
  "globe","gloom","glory","glove","glow","glue","goat","goddess","gold","good",
  "goose","gorilla","gospel","gossip","govern","gown","grab","grace","grain","grant",
  "grape","grass","gravity","great","green","grid","grief","grit","grocery","group",
  "grow","grunt","guard","guess","guide","guilt","guitar","gun","gym","habit",
  "hair","half","hammer","hamster","hand","happy","harbor","hard","harsh","harvest",
  "hat","have","hawk","hazard","head","health","heart","heavy","hedgehog","height",
  "hello","helmet","help","hen","hero","hidden","high","hill","hint","hip",
  "hire","history","hobby","hockey","hold","hole","holiday","hollow","home","honey",
  "hood","hope","horn","horror","horse","hospital","host","hotel","hour","hover",
  "hub","huge","human","humble","humor","hundred","hungry","hunt","hurdle","hurry",
  "hurt","husband","hybrid","ice","icon","idea","identify","idle","ignore","ill",
  "illegal","illness","image","imitate","immense","immune","impact","impose","improve","impulse",
  "inch","include","income","increase","index","indicate","indoor","industry","infant","inflict",
  "inform","inhale","inherit","initial","inject","injury","inmate","inner","innocent","input",
  "inquiry","insane","insect","inside","inspire","install","intact","interest","into","invest",
  "invite","involve","iron","island","isolate","issue","item","ivory","jacket","jaguar",
  "jar","jazz","jealous","jeans","jelly","jewel","job","join","joke","journey",
  "joy","judge","juice","jump","jungle","junior","junk","just","kangaroo","keen",
  "keep","ketchup","key","kick","kid","kidney","kind","kingdom","kiss","kit",
  "kitchen","kite","kitten","kiwi","knee","knife","knock","know","lab","label",
  "labor","ladder","lady","lake","lamp","language","laptop","large","later","latin",
  "laugh","laundry","lava","law","lawn","lawsuit","layer","lazy","leader","leaf",
  "learn","leave","lecture","left","leg","legal","legend","leisure","lemon","lend",
  "length","lens","leopard","lesson","letter","level","liar","liberty","library","license",
  "life","lift","light","like","limb","limit","link","lion","liquid","list",
  "little","live","lizard","load","loan","lobster","local","lock","logic","lonely",
  "long","loop","lottery","loud","lounge","love","loyal","lucky","luggage","lumber",
  "lunar","lunch","luxury","lyrics","machine","mad","magic","magnet","maid","mail",
  "main","major","make","mammal","man","manage","mandate","mango","mansion","manual",
  "maple","marble","march","margin","marine","market","marriage","mask","mass","master",
  "match","material","math","matrix","matter","maximum","maze","meadow","mean","measure",
  "meat","mechanic","medal","media","melody","melt","member","memory","mention","menu",
  "mercy","merge","merit","merry","mesh","message","metal","method","middle","midnight",
  "milk","million","mimic","mind","minimum","minor","minute","miracle","mirror","misery",
  "miss","mistake","mix","mixed","mixture","mobile","model","modify","mom","moment",
  "monitor","monkey","monster","month","moon","moral","more","morning","mosquito","mother",
  "motion","motor","mountain","mouse","move","movie","much","muffin","mule","multiply",
  "muscle","museum","mushroom","music","must","mutual","myself","mystery","myth","naive",
  "name","napkin","narrow","nasty","nation","nature","near","neck","need","negative",
  "neglect","neither","nephew","nerve","nest","net","network","neutral","never","news",
  "next","nice","night","noble","noise","nominee","noodle","normal","north","nose",
  "notable","note","nothing","notice","novel","now","nuclear","number","nurse","nut",
  "oak","obey","object","oblige","obscure","observe","obtain","obvious","occur","ocean",
  "october","odor","off","offer","office","often","oil","okay","old","olive",
  "olympic","omit","once","one","onion","online","only","open","opera","opinion",
  "oppose","option","orange","orbit","orchard","order","ordinary","organ","orient","original",
  "orphan","ostrich","other","outdoor","outer","output","outside","oval","oven","over",
  "own","owner","oxygen","oyster","ozone","pact","paddle","page","pair","palace",
  "palm","panda","panel","panic","panther","paper","parade","parent","park","parrot",
  "party","pass","patch","path","patient","patrol","pattern","pause","pave","payment",
  "peace","peanut","pear","peasant","pelican","pen","penalty","pencil","people","pepper",
  "perfect","permit","person","pet","phone","photo","phrase","physical","piano","picnic",
  "picture","piece","pig","pigeon","pill","pilot","pink","pioneer","pipe","pistol",
  "pitch","pizza","place","planet","plastic","plate","play","please","pledge","pluck",
  "plug","plunge","poem","poet","point","polar","pole","police","pond","pony",
  "pool","popular","portion","position","possible","post","potato","pottery","poverty","powder",
  "power","practice","praise","predict","prefer","prepare","present","pretty","prevent","price",
  "pride","primary","print","priority","prison","private","prize","problem","process","produce",
  "profit","program","project","promote","proof","property","prosper","protect","proud","provide",
  "public","pudding","pull","pulp","pulse","pumpkin","punch","pupil","puppy","purchase",
  "purity","purpose","purse","push","put","puzzle","pyramid","quality","quantum","quarter",
  "question","quick","quit","quiz","quote","rabbit","raccoon","race","rack","radar",
  "radio","rail","rain","raise","rally","ramp","ranch","random","range","rapid",
  "rare","rate","rather","raven","raw","razor","ready","real","reason","rebel",
  "rebuild","recall","receive","recipe","record","recycle","reduce","reflect","reform","refuse",
  "region","regret","regular","reject","relax","release","relief","rely","remain","remember",
  "remind","remove","render","renew","rent","reopen","repair","repeat","replace","report",
  "require","rescue","resemble","resist","resource","response","result","retire","retreat","return",
  "reunion","reveal","review","reward","rhythm","rib","ribbon","rice","rich","ride",
  "ridge","rifle","right","rigid","ring","riot","ripple","risk","ritual","rival",
  "river","road","roast","robot","robust","rocket","romance","roof","rookie","room",
  "rose","rotate","rough","round","route","royal","rubber","rude","rug","rule",
  "run","runway","rural","sad","saddle","sadness","safe","sail","salad","salmon",
  "salon","salt","salute","same","sample","sand","satisfy","satoshi","sauce","sausage",
  "save","say","scale","scan","scare","scatter","scene","scheme","school","science",
  "scissors","scorpion","scout","scrap","screen","script","scrub","sea","search","season",
  "seat","second","secret","section","security","seed","seek","segment","select","sell",
  "seminar","senior","sense","sentence","series","service","session","settle","setup","seven",
  "shadow","shaft","shallow","share","shed","shell","sheriff","shield","shift","shine",
  "ship","shiver","shock","shoe","shoot","shop","short","shoulder","shove","shrimp",
  "shrug","shuffle","shy","sibling","sick","side","siege","sight","sign","silent",
  "silk","silly","silver","similar","simple","since","sing","siren","sister","situate",
  "six","size","skate","sketch","ski","skill","skin","skirt","skull","slab",
  "slam","sleep","slender","slice","slide","slight","slim","slogan","slot","slow",
  "slush","small","smart","smile","smoke","smooth","snack","snake","snap","sniff",
  "snow","soap","soccer","social","sock","soda","soft","solar","soldier","solid",
  "solution","solve","someone","song","soon","sorry","sort","soul","sound","soup",
  "source","south","space","spare","spatial","spawn","speak","special","speed","spell",
  "spend","sphere","spice","spider","spike","spin","spirit","split","spoil","sponsor",
  "spoon","sport","spot","spray","spread","spring","spy","square","squeeze","squirrel",
  "stable","stadium","staff","stage","stairs","stamp","stand","start","state","stay",
  "steak","steel","stem","step","stereo","stick","still","sting","stock","stomach",
  "stone","stool","story","stove","strategy","street","strike","strong","struggle","student",
  "stuff","stumble","style","subject","submit","subway","success","such","sudden","suffer",
  "sugar","suggest","suit","summer","sun","sunny","sunset","super","supply","supreme",
  "sure","surface","surge","surprise","surround","survey","suspect","sustain","swallow","swamp",
  "swap","swarm","swear","sweet","swift","swim","swing","switch","sword","symbol",
  "symptom","syrup","system","table","tackle","tag","tail","talent","talk","tank",
  "tape","target","task","taste","tattoo","taxi","teach","team","tell","ten",
  "tenant","tennis","tent","term","test","text","thank","that","theme","then",
  "theory","there","they","thing","this","thought","three","thrive","throw","thumb",
  "thunder","ticket","tide","tiger","tilt","timber","time","tiny","tip","tired",
  "tissue","title","toast","tobacco","today","toddler","toe","together","toilet","token",
  "tomato","tomorrow","tone","tongue","tonight","tool","tooth","top","topic","topple",
  "torch","tornado","tortoise","toss","total","tourist","toward","tower","town","toy",
  "track","trade","traffic","tragic","train","transfer","trap","trash","travel","tray",
  "treat","tree","trend","trial","tribe","trick","trigger","trim","trip","trophy",
  "trouble","truck","true","truly","trumpet","trust","truth","try","tube","tuition",
  "tumble","tuna","tunnel","turkey","turn","turtle","twelve","twenty","twice","twin",
  "twist","two","type","typical","ugly","umbrella","unable","unaware","uncle","uncover",
  "under","undo","unfair","unfold","unhappy","uniform","unique","unit","universe","unknown",
  "unlock","until","unusual","unveil","update","upgrade","uphold","upon","upper","upset",
  "urban","urge","usage","use","used","useful","useless","usual","utility","vacant",
  "vacuum","vague","valid","valley","valve","van","vanish","vapor","various","vast",
  "vault","vehicle","velvet","vendor","venture","venue","verb","verify","version","very",
  "vessel","veteran","viable","vibrant","vicious","victory","video","view","village","vintage",
  "violin","virtual","virus","visa","visit","visual","vital","vivid","vocal","voice",
  "void","volcano","volume","vote","voyage","wage","wagon","wait","walk","wall",
  "walnut","want","warfare","warm","warrior","wash","wasp","waste","water","wave",
  "way","wealth","weapon","wear","weasel","weather","web","wedding","weekend","weird",
  "welcome","west","wet","whale","what","wheat","wheel","when","where","whip",
  "whisper","wide","width","wife","wild","will","win","window","wine","wing",
  "wink","winner","winter","wire","wisdom","wise","wish","witness","wolf","woman",
  "wonder","wood","wool","word","work","world","worry","worth","wrap","wreck",
  "wrestle","wrist","write","wrong","yard","year","yellow","you","young","youth",
  "zebra","zero","zone","zoo",
]);

function detectPastedSecret(question, scan) {
  const q = String(question || "");
  const ql = q.toLowerCase();

  // Collect known public hashes from scan so we don't flag them as private keys
  const knownPublicHex = new Set();
  if (scan && typeof scan === "object") {
    if (scan.tx && scan.tx.hash) knownPublicHex.add(String(scan.tx.hash).toLowerCase().replace(/^0x/, ""));
    if (scan.proof && scan.proof.keyHash) knownPublicHex.add(String(scan.proof.keyHash).toLowerCase().replace(/^0x/, ""));
    if (scan.proof && scan.proof.pub) {
      const p = String(scan.proof.pub).toLowerCase().replace(/^0x/, "");
      knownPublicHex.add(p.slice(0, 64));
      knownPublicHex.add(p.slice(64, 128));
    }
    if (scan.proof && scan.proof.sig) {
      const s = String(scan.proof.sig).toLowerCase().replace(/^0x/, "");
      knownPublicHex.add(s.slice(0, 64));
      knownPublicHex.add(s.slice(64, 128));
    }
  }

  // 1. Extended private keys or PEM private key headers
  if (/\b(?:xprv|tprv|yprv|zprv)[1-9A-HJ-NP-Za-km-z]{20,}\b/.test(q)) return "private-key";
  if (/-----BEGIN [A-Z ]*PRIVATE KEY-----/i.test(q)) return "private-key";

  // 2. 64-hex private key (not matching a known public tx/key hash from the scan)
  const hex64Matches = q.match(/\b(?:0x)?[0-9a-fA-F]{64}\b/g) || [];
  for (const m of hex64Matches) {
    const clean = m.toLowerCase().replace(/^0x/, "");
    if (!knownPublicHex.has(clean)) {
      if (/\b(private|priv|secret|key|wallet|seed|sign|sk|pk)\b/i.test(q) || q.trim().length <= 74) {
        return "private-key";
      }
    }
  }

  // 3. Raw ECDSA signature (130 hex chars)
  if (/\b0x[0-9a-fA-F]{130}\b/.test(q)) return "signature";

  // 4. Seed phrase / BIP-39 mnemonic (12, 15, 18, 21, or 24 words)
  // Find runs of lowercase alpha words separated by whitespace or commas
  const runs = ql.match(/(?:\b[a-z]{3,9}\b[\s,]+){10,}\b[a-z]{3,9}\b/g) || [];
  for (const run of runs) {
    const words = run.match(/[a-z]{3,9}/g) || [];
    if (words.length >= 11) {
      let bipHits = 0;
      for (const w of words) if (BIP39_COMMON.has(w)) bipHits++;
      const ratio = bipHits / words.length;
      const mentionsSeed = /\b(seed|mnemonic|phrase|recovery|backup|secret|wallet|words)\b/i.test(q);
      // 12/15/18/21/24 words that are mostly BIP-39 words (normal English sentences score much lower)
      if ((words.length >= 12 && ratio >= 0.72) || (mentionsSeed && bipHits >= 8 && ratio >= 0.55)) {
        return "seed-phrase";
      }
    }
  }

  return null;
}

const SECRET_REFUSAL_ANSWER =
  "Stop — do not paste a seed phrase, private key, or signature here. REVEALD never asks for any secret and cannot use one. If that is a real wallet's recovery phrase or private key, treat it as compromised and move funds to a new wallet generated offline. To check exposure, paste only your public 0x address.";

function summarizeScanForPrompt(scan) {
  if (!scan || typeof scan !== "object" || !IS_ADDRESS.test(String(scan.address || ""))) {
    return null;
  }
  const lines = [
    `Address: ${scan.address}`,
    `Kind: ${String(scan.kind || "unknown")}`,
    `Source: ${scan.sim ? "SIMULATION snapshot" : "Live public chain data"}${scan.readDate ? " (" + String(scan.readDate) + ")" : ""}`,
  ];
  if (scan.tx && scan.tx.hash) {
    lines.push(
      `First outgoing tx: ${scan.tx.hash} · block ${scan.tx.block} · ${scan.tx.date || ""} · chain ${scan.tx.chain || ""}`
    );
  }
  if (scan.proof) {
    lines.push(
      `Public key rebuilt: yes (64 bytes) · keccak last 40 matches address: ${scan.proof.matches ? "yes" : "NO"}`
    );
  }
  if (scan.daysExposed != null) {
    lines.push(`Days exposed: ${scan.daysExposed}`);
  }
  if (scan.balance && typeof scan.balance.eth === "number") {
    lines.push(`Ethereum balance: ${scan.balance.eth.toFixed(4)} ETH`);
  }
  if (Array.isArray(scan.chains)) {
    const reached = scan.chains.filter((c) => c.reached);
    const signed = reached.filter((c) => c.nonce > 0);
    lines.push(
      `Chains checked (${reached.length}): ${reached.map((c) => `${c.name}=${c.nonce}`).join(", ")}`
    );
    lines.push(
      `Chains with signatures (${signed.length}): ${signed.map((c) => c.name).join(", ") || "none"}`
    );
  }
  if (scan.score && Array.isArray(scan.score.parts)) {
    const p = scan.score.parts;
    lines.push(
      `Exposure score: ${scan.score.total}/100 (public key ${p[0]} + value ${p[1]} + time ${p[2]} + reach ${p[3]} + controls ${p[4]})`
    );
  } else {
    lines.push("Exposure score: not scored");
  }
  return lines.join("\n");
}

function resolveChatEndpoint(baseUrl) {
  const clean = String(baseUrl || "").trim().replace(/\/+$/, "");
  if (!clean) return "";
  if (/\/chat\/completions$/i.test(clean)) return clean;
  return clean + "/chat/completions";
}

function containsUpstreamSpill(text) {
  const lower = String(text || "").toLowerCase();
  const envLeak = [process.env.POOL_BASE_URL, process.env.POOL_API_KEY, process.env.POOL_MODEL]
    .filter((v) => v && v.length >= 4)
    .some((v) => lower.includes(v.toLowerCase()));
  if (envLeak) return true;
  return /\b(openai|anthropic|claude|deepseek|gemini|openrouter|together\.ai|groq|mistral|llama|gpt-4|gpt-3|o1-mini|o3-mini|perplexity|cohere|bedrock|vertex)\b/i.test(
    lower
  );
}

async function askUpstream(question, scan) {
  const endpoint = resolveChatEndpoint(process.env.POOL_BASE_URL);
  const apiKey = String(process.env.POOL_API_KEY || "").trim();
  const model = String(process.env.POOL_MODEL || "").trim();
  if (!endpoint || !apiKey || !model) {
    return { unavailable: true };
  }

  const scanBlock = summarizeScanForPrompt(scan);
  const userContent = scanBlock
    ? `CURRENT SCAN FACTS:\n${scanBlock}\n\nVISITOR QUESTION:\n${question}`
    : `VISITOR QUESTION (no scan context attached):\n${question}`;

  const basePayload = {
    model,
    messages: [
      { role: "system", content: ASK_SYSTEM_PROMPT },
      { role: "user", content: userContent },
    ],
    max_tokens: 480,
    temperature: 0.2,
  };

  async function postChat(bodyObj) {
    return fetchWithTimeout(
      endpoint,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(bodyObj),
      },
      15000
    );
  }

  let res;
  try {
    res = await postChat({ ...basePayload, reasoning_effort: "low" });
    if (res.status === 400) {
      // Retry once without reasoning_effort for strict OpenAI-compatible servers
      res = await postChat(basePayload);
    }
  } catch (e) {
    return { unavailable: true };
  }

  if (!res.ok) return { unavailable: true };

  let data;
  try {
    data = await res.json();
  } catch (e) {
    return { unavailable: true };
  }

  const content =
    data &&
    Array.isArray(data.choices) &&
    data.choices[0] &&
    data.choices[0].message &&
    typeof data.choices[0].message.content === "string"
      ? data.choices[0].message.content.trim()
      : "";

  if (!content || containsUpstreamSpill(content)) {
    return { unavailable: true };
  }
  return { unavailable: false, answer: content };
}

/* =====================================================================
   RATE LIMITER — simple per-IP sliding window.
   ===================================================================== */
function createRateLimiter(maxRequests, windowMs) {
  const hits = new Map();
  let lastPrune = Date.now();
  return function check(ip) {
    const now = Date.now();
    if (now - lastPrune > windowMs) {
      for (const [k, arr] of hits.entries()) {
        const kept = arr.filter((t) => now - t < windowMs);
        if (kept.length) hits.set(k, kept);
        else hits.delete(k);
      }
      lastPrune = now;
    }
    const arr = (hits.get(ip) || []).filter((t) => now - t < windowMs);
    if (arr.length >= maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - arr[0])) / 1000));
      return { allowed: false, retryAfterSec };
    }
    arr.push(now);
    hits.set(ip, arr);
    return { allowed: true };
  };
}

const scanLimit = createRateLimiter(20, 60_000);
const askLimit = createRateLimiter(12, 60_000);

function clientIp(req) {
  if (TRUST_PROXY && req.headers["x-forwarded-for"]) {
    return String(req.headers["x-forwarded-for"]).split(",")[0].trim();
  }
  return req.socket.remoteAddress || "unknown";
}

/* =====================================================================
   HTTP HELPERS + STATIC SERVING
   ===================================================================== */
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

const BLOCKED_STATIC = new Set(["server.js"]);

function sendJson(res, status, obj, extraHeaders) {
  const body = Buffer.from(JSON.stringify(obj), "utf8");
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": body.length,
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "referrer-policy": "same-origin",
    ...(extraHeaders || {}),
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 16384) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        const err = new Error("Request body too large.");
        err.statusCode = 413;
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8").trim();
        resolve(raw ? JSON.parse(raw) : {});
      } catch (e) {
        const err = new Error("Invalid JSON request.");
        err.statusCode = 400;
        reject(err);
      }
    });
    req.on("error", () => {
      const err = new Error("Could not read request.");
      err.statusCode = 400;
      reject(err);
    });
  });
}

function serveStatic(req, res, pathname) {
  let rel = pathname === "/" ? "/index.html" : pathname;
  try {
    rel = decodeURIComponent(rel);
  } catch (e) {
    res.writeHead(400, { "content-type": "text/plain; charset=utf-8" });
    res.end("Bad request");
    return;
  }
  const cleanRel = rel.replace(/^\/+/, "");
  if (
    !cleanRel ||
    cleanRel.includes("..") ||
    cleanRel.startsWith(".") ||
    BLOCKED_STATIC.has(cleanRel.toLowerCase())
  ) {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end("Not found");
    return;
  }
  const filePath = path.resolve(ROOT, cleanRel);
  if (!filePath.startsWith(ROOT + path.sep) && filePath !== ROOT) {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end("Not found");
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME[ext];
  if (!mime) {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end("Not found");
    return;
  }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      res.end("Not found");
      return;
    }
    res.writeHead(200, {
      "content-type": mime,
      "content-length": data.length,
      "x-content-type-options": "nosniff",
      "referrer-policy": "same-origin",
      "cache-control": ext === ".woff2" ? "public, max-age=604800" : "no-cache",
    });
    res.end(data);
  });
}

/* =====================================================================
   REQUEST ROUTER
   ===================================================================== */
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const pathname = url.pathname;

  if (pathname === "/api/health") {
    sendJson(res, 200, { ok: true, service: "reveald", maintenance: fs.existsSync(MAINT_FLAG), ts: new Date().toISOString() });
    return;
  }
  if (fs.existsSync(MAINT_FLAG)) {
    if (pathname.startsWith("/api/")) {
      sendJson(res, 503, { error: "maintenance", mode: "MAINTENANCE", message: "REVEALD is in scheduled maintenance. Public reads will resume shortly." }, { "retry-after": "3600" });
      return;
    }
    res.writeHead(503, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "retry-after": "3600" });
    res.end(MAINTENANCE_HTML);
    return;
  }

  if (pathname === "/api/scan") {
    if (req.method !== "POST") {
      sendJson(res, 405, { error: "Method not allowed. Use POST." });
      return;
    }
    const rl = scanLimit(clientIp(req));
    if (!rl.allowed) {
      sendJson(
        res,
        429,
        { error: "Too many scans in a short time. Wait a moment and try again." },
        { "retry-after": String(rl.retryAfterSec) }
      );
      return;
    }
    try {
      const body = await readJsonBody(req, 4096);
      const address = typeof body.address === "string" ? body.address.trim() : "";
      if (!address) {
        sendJson(res, 400, { error: "Paste an address first." });
        return;
      }
      if (!IS_ADDRESS.test(address)) {
        sendJson(res, 400, {
          error:
            "That isn’t an EVM address. It should be 0x followed by 40 characters, 0–9 and a–f.",
        });
        return;
      }
      const result = await scanAddress(address);
      sendJson(res, 200, result);
    } catch (err) {
      const status = err && err.statusCode >= 400 && err.statusCode < 600 ? err.statusCode : 500;
      const msg =
        err && err.statusCode && err.message
          ? err.message
          : "Scan could not be completed right now. Nothing was concluded. Try again.";
      sendJson(res, status, { error: msg });
    }
    return;
  }

  if (pathname === "/api/ask") {
    if (req.method !== "POST") {
      sendJson(res, 405, { error: "Method not allowed. Use POST." });
      return;
    }
    const rl = askLimit(clientIp(req));
    if (!rl.allowed) {
      sendJson(
        res,
        429,
        { error: "Too many questions in a short time. Wait a moment and try again." },
        { "retry-after": String(rl.retryAfterSec) }
      );
      return;
    }
    try {
      const body = await readJsonBody(req, 16384);
      const question = typeof body.question === "string" ? body.question.trim() : "";
      if (!question) {
        sendJson(res, 400, { error: "Ask a question first." });
        return;
      }
      if (question.length > 500) {
        sendJson(res, 400, { error: "Keep the question under 500 characters." });
        return;
      }
      const scan = body.scan && typeof body.scan === "object" ? body.scan : null;

      // Never forward a pasted seed phrase, private key, or signature to any upstream.
      const secretKind = detectPastedSecret(question, scan);
      if (secretKind) {
        sendJson(res, 200, {
          answer: SECRET_REFUSAL_ANSWER,
          refused: true,
        });
        return;
      }

      const out = await askUpstream(question, scan);
      if (out.unavailable) {
        sendJson(res, 503, {
          unavailable: true,
          error:
            "Explainer unavailable right now. The facts above still apply, and the full method is in Docs.",
        });
        return;
      }
      sendJson(res, 200, { answer: out.answer, refused: false });
    } catch (err) {
      const status = err && err.statusCode >= 400 && err.statusCode < 600 ? err.statusCode : 500;
      const msg =
        err && err.statusCode && err.message
          ? err.message
          : "Explainer unavailable right now. The facts above still apply, and the full method is in Docs.";
      sendJson(res, status, { unavailable: status >= 500, error: msg });
    }
    return;
  }

  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { "content-type": "text/plain; charset=utf-8" });
    res.end("Method not allowed");
    return;
  }

  serveStatic(req, res, pathname);
});

if (require.main === module) {
  server.listen(PORT, HOST, () => {
    console.log(`REVEALD listening on http://${HOST}:${PORT}`);
  });
}

module.exports = { server, scanAddress, detectPastedSecret, scoreOf };
