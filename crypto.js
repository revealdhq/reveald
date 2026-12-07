/* REVEALD crypto core: keccak-256, RLP, secp256k1 public-key recovery.
   Plain JS with BigInt. No dependencies, no network. Classic script: exposes window.RVC. */
(function () {
  "use strict";

  /* ---------- bytes / hex ---------- */
  const hexToBytes = (h) => {
    h = h.replace(/^0x/i, "");
    if (h.length % 2) h = "0" + h;
    const out = new Uint8Array(h.length / 2);
    for (let i = 0; i < out.length; i++) out[i] = parseInt(h.substr(i * 2, 2), 16);
    return out;
  };
  const bytesToHex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  const concat = (...parts) => {
    const len = parts.reduce((n, p) => n + p.length, 0);
    const out = new Uint8Array(len);
    let o = 0;
    for (const p of parts) { out.set(p, o); o += p.length; }
    return out;
  };

  /* ---------- keccak-256 (original Keccak padding, as Ethereum uses) ---------- */
  const M64 = (1n << 64n) - 1n;
  const RC = [
    0x0000000000000001n, 0x0000000000008082n, 0x800000000000808An, 0x8000000080008000n,
    0x000000000000808Bn, 0x0000000080000001n, 0x8000000080008081n, 0x8000000000008009n,
    0x000000000000008An, 0x0000000000000088n, 0x0000000080008009n, 0x000000008000000An,
    0x000000008000808Bn, 0x800000000000008Bn, 0x8000000000008089n, 0x8000000000008003n,
    0x8000000000008002n, 0x8000000000000080n, 0x000000000000800An, 0x800000008000000An,
    0x8000000080008081n, 0x8000000000008080n, 0x0000000080000001n, 0x8000000080008008n,
  ];
  const ROT = [0, 1, 62, 28, 27, 36, 44, 6, 55, 20, 3, 10, 43, 25, 39, 41, 45, 15, 21, 8, 18, 2, 61, 56, 14].map(BigInt);
  const rotl = (v, n) => (n === 0n ? v : ((v << n) | (v >> (64n - n))) & M64);

  function keccakF(A) {
    const C = new Array(5), B = new Array(25);
    for (let round = 0; round < 24; round++) {
      for (let x = 0; x < 5; x++) C[x] = A[x] ^ A[x + 5] ^ A[x + 10] ^ A[x + 15] ^ A[x + 20];
      for (let x = 0; x < 5; x++) {
        const D = C[(x + 4) % 5] ^ rotl(C[(x + 1) % 5], 1n);
        for (let y = 0; y < 25; y += 5) A[y + x] ^= D;
      }
      for (let x = 0; x < 5; x++)
        for (let y = 0; y < 5; y++) B[y + 5 * ((2 * x + 3 * y) % 5)] = rotl(A[x + 5 * y], ROT[x + 5 * y]);
      for (let x = 0; x < 5; x++)
        for (let y = 0; y < 5; y++)
          A[x + 5 * y] = B[x + 5 * y] ^ ((~B[((x + 1) % 5) + 5 * y] & M64) & B[((x + 2) % 5) + 5 * y]);
      A[0] ^= RC[round];
    }
  }

  function keccak256(bytes) {
    const rate = 136;
    const padLen = rate - (bytes.length % rate);
    const p = new Uint8Array(bytes.length + padLen);
    p.set(bytes);
    p[bytes.length] ^= 0x01;
    p[p.length - 1] ^= 0x80;
    const A = new Array(25).fill(0n);
    for (let off = 0; off < p.length; off += rate) {
      for (let i = 0; i < rate / 8; i++) {
        let v = 0n;
        for (let b = 7; b >= 0; b--) v = (v << 8n) | BigInt(p[off + i * 8 + b]);
        A[i] ^= v;
      }
      keccakF(A);
    }
    const out = new Uint8Array(32);
    for (let i = 0; i < 4; i++) {
      let v = A[i];
      for (let b = 0; b < 8; b++) { out[i * 8 + b] = Number(v & 0xffn); v >>= 8n; }
    }
    return out;
  }

  /* ---------- RLP ---------- */
  const intToBytes = (n) => {
    n = BigInt(n);
    if (n === 0n) return new Uint8Array(0);
    return hexToBytes(n.toString(16));
  };
  const lenPrefix = (len, off) => {
    if (len <= 55) return Uint8Array.of(off + len);
    const l = intToBytes(len);
    return concat(Uint8Array.of(off + 55 + l.length), l);
  };
  const rlpBytes = (b) => (b.length === 1 && b[0] < 0x80 ? b : concat(lenPrefix(b.length, 0x80), b));
  const rlpList = (items) => {
    const payload = concat(...items);
    return concat(lenPrefix(payload.length, 0xc0), payload);
  };
  const q = (hex) => rlpBytes(intToBytes(BigInt(hex || "0x0")));
  const addr = (hex) => rlpBytes(hex ? hexToBytes(hex) : new Uint8Array(0));
  const data = (hex) => rlpBytes(hexToBytes(hex || "0x"));
  const accessList = (list) =>
    rlpList((list || []).map((a) => rlpList([addr(a.address), rlpList((a.storageKeys || []).map((k) => rlpBytes(hexToBytes(k))))])));

  /* Rebuild the exact bytes the sender signed. Supports legacy (pre and post EIP-155), type 1 and type 2.
     Returns { hash, recid } or throws for types this version does not read. */
  function signingHash(tx) {
    const type = Number(BigInt(tx.type || "0x0"));
    if (type === 0) {
      const v = BigInt(tx.v);
      const base = [q(tx.nonce), q(tx.gasPrice), q(tx.gas), addr(tx.to), q(tx.value), data(tx.input)];
      if (v === 27n || v === 28n) return { hash: keccak256(rlpList(base)), recid: Number(v - 27n) };
      const chainId = (v - 35n) / 2n;
      const recid = Number((v - 35n) % 2n);
      return { hash: keccak256(rlpList([...base, q("0x" + chainId.toString(16)), q("0x0"), q("0x0")])), recid };
    }
    const recid = Number(BigInt(tx.yParity != null ? tx.yParity : tx.v));
    if (type === 1) {
      const body = rlpList([q(tx.chainId), q(tx.nonce), q(tx.gasPrice), q(tx.gas), addr(tx.to), q(tx.value), data(tx.input), accessList(tx.accessList)]);
      return { hash: keccak256(concat(Uint8Array.of(1), body)), recid };
    }
    if (type === 2) {
      const body = rlpList([q(tx.chainId), q(tx.nonce), q(tx.maxPriorityFeePerGas), q(tx.maxFeePerGas), q(tx.gas), addr(tx.to), q(tx.value), data(tx.input), accessList(tx.accessList)]);
      return { hash: keccak256(concat(Uint8Array.of(2), body)), recid };
    }
    throw new Error("unsupported-type-" + type);
  }

  /* ---------- secp256k1 ---------- */
  const P = 0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2fn;
  const N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
  const G = [
    0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n,
    0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8n,
  ];
  const mod = (a, m) => { const r = a % m; return r < 0n ? r + m : r; };
  function inv(a, m) {
    let o = mod(a, m), r = m, x0 = 1n, x1 = 0n;
    while (r) { const qq = o / r; [o, r] = [r, o - qq * r]; [x0, x1] = [x1, x0 - qq * x1]; }
    return mod(x0, m);
  }
  function powm(b, e, m) {
    let r = 1n; b = mod(b, m);
    while (e > 0n) { if (e & 1n) r = (r * b) % m; b = (b * b) % m; e >>= 1n; }
    return r;
  }
  function dbl(p) {
    if (!p || p[1] === 0n) return null;
    const l = mod(3n * p[0] * p[0] * inv(2n * p[1], P), P);
    const x = mod(l * l - 2n * p[0], P);
    return [x, mod(l * (p[0] - x) - p[1], P)];
  }
  function add(a, b) {
    if (!a) return b;
    if (!b) return a;
    if (a[0] === b[0]) return mod(a[1] + b[1], P) === 0n ? null : dbl(a);
    const l = mod((b[1] - a[1]) * inv(b[0] - a[0], P), P);
    const x = mod(l * l - a[0] - b[0], P);
    return [x, mod(l * (a[0] - x) - a[1], P)];
  }
  function mul(p, k) {
    let r = null, a = p;
    while (k > 0n) { if (k & 1n) r = add(r, a); a = dbl(a); k >>= 1n; }
    return r;
  }
  const pad32 = (n) => n.toString(16).padStart(64, "0");

  /* Q = r^-1 (sR - eG). Returns the 64-byte public key (X||Y) as 128 hex chars. */
  function recoverPublicKey(hashBytes, rHex, sHex, recid) {
    const r = BigInt(rHex), s = BigInt(sHex);
    if (r <= 0n || r >= N || s <= 0n || s >= N) throw new Error("bad-signature");
    const x = r;
    const y2 = mod(x * x * x + 7n, P);
    let y = powm(y2, (P + 1n) / 4n, P);
    if (mod(y * y, P) !== y2) throw new Error("r-not-on-curve");
    if ((y & 1n) !== BigInt(recid & 1)) y = P - y;
    const e = BigInt("0x" + bytesToHex(hashBytes));
    const ri = inv(r, N);
    const Q = add(mul(G, mod(-e * ri, N)), mul([x, y], mod(s * ri, N)));
    if (!Q) throw new Error("point-at-infinity");
    return pad32(Q[0]) + pad32(Q[1]);
  }

  /* Full proof for one signed transaction: signature -> key -> keccak -> address. */
  function proveTransaction(tx) {
    const { hash, recid } = signingHash(tx);
    const r = BigInt(tx.r), s = BigInt(tx.s);
    const pub = recoverPublicKey(hash, tx.r, tx.s, recid);
    const keyHash = bytesToHex(keccak256(hexToBytes(pub)));
    return {
      sig: pad32(r) + pad32(s),
      pub,
      keyHash,
      derived: keyHash.slice(24),
      matches: keyHash.slice(24) === String(tx.from).toLowerCase().replace(/^0x/, ""),
    };
  }

  /* Known-answer check, run once at load: keccak256("") */
  const selfTest = () =>
    bytesToHex(keccak256(new Uint8Array(0))) === "c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470";

  window.RVC = { keccak256, hexToBytes, bytesToHex, signingHash, recoverPublicKey, proveTransaction, selfTest };
})();
