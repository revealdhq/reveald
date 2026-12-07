/* REVEALDEngine: one vanilla rAF engine, many data-bound scenes.
   - one shared loop capped at ~30 fps; IntersectionObserver visibility gating; document.hidden pause
   - per-scene try/catch fault isolation (a broken scene renders its final state, never blanks the page)
   - dead in still mode / prefers-reduced-motion: final frames only, zero rAF calls
   - dot exhibits use one canvas painter (cells bucketed by brightness, one fill per bucket)
   - every dot is a bit, a month, a point or a block from the visitor's own scan; masked until a scan lands */
(function () {
  "use strict";

  const PAGE = window.REVEALD_PAGE || {};
  const reduceMQ = matchMedia("(prefers-reduced-motion: reduce)");
  const isStill = () => (typeof PAGE.still === "function" ? PAGE.still() : reduceMQ.matches);
  const T = (k, v) => (window.RI18N ? window.RI18N.t(k, v) : k);

  const hexOf = (h) => String(h || "").replace(/^0x/i, "").toLowerCase();
  const fmtInt = (n) => Number(n).toLocaleString("en-US");
  const short = (h) => (h && h.length > 14 ? h.slice(0, 6) + "…" + h.slice(-4) : String(h || ""));
  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const byId = (id) => document.getElementById(id);
  const fmtDate = (ts) => new Date(ts * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

  /* =====================================================================
     CORE ENGINE
     ===================================================================== */
  const registry = new Map();
  let rafId = 0;
  let lastFrameAt = 0;

  function safeRender(s, t) {
    if (s.broken) return;
    s.lastT = t;
    try {
      s.render(t);
    } catch (err) {
      s.broken = true;
      s.done = true;
      try {
        s.render(s.dur);
      } catch (e2) {}
    }
  }

  function tick(now) {
    rafId = 0;
    if (document.hidden) return;
    if (now - lastFrameAt < 32) {
      rafId = requestAnimationFrame(tick);
      return;
    }
    lastFrameAt = now;
    let anyActive = false;
    const still = isStill();
    for (const s of registry.values()) {
      if (s.broken) continue;
      if (s.loop) {
        if (!still && s.visible && s.active()) {
          safeRender(s, now - s.t0);
          anyActive = true;
        }
        continue;
      }
      if (still || !s.started || s.done) continue;
      const t = now - s.t0;
      if (t >= s.dur) {
        safeRender(s, s.dur);
        s.done = true;
        continue;
      }
      if (s.visible) safeRender(s, t);
      anyActive = true;
    }
    if (anyActive) rafId = requestAnimationFrame(tick);
  }

  function kick() {
    if (!rafId && !document.hidden && !isStill()) rafId = requestAnimationFrame(tick);
  }

  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const s = e.target._rvScene;
        if (!s || s.broken) continue;
        s.visible = e.isIntersecting;
        if (!e.isIntersecting) continue;
        if (s.loop) {
          kick();
          continue;
        }
        if (isStill()) {
          s.started = true;
          s.done = true;
          safeRender(s, s.dur);
        } else if (!s.started) {
          s.started = true;
          s.t0 = performance.now();
          safeRender(s, 0);
          kick();
        } else if (s.done) safeRender(s, s.dur);
      }
    },
    { threshold: 0.08, rootMargin: "100px 0px" }
  );

  const ro = "ResizeObserver" in window
    ? new ResizeObserver((entries) => {
        for (const e of entries) {
          const s = e.target._rvScene;
          if (s && !s.broken && s.started) safeRender(s, s.loop ? s.lastT || 0 : s.done ? s.dur : s.lastT || 0);
        }
      })
    : null;

  function register(id, el, dur, render, opts) {
    if (!el) return null;
    const s = { id, el, dur, render, started: false, done: false, visible: false, broken: false, t0: performance.now(), lastT: 0, loop: !!(opts && opts.loop), active: (opts && opts.active) || (() => false) };
    el._rvScene = s;
    registry.set(id, s);
    if (s.loop) {
      s.started = true;
      safeRender(s, 0);
    } else if (isStill()) {
      s.started = true;
      s.done = true;
      safeRender(s, dur);
    } else safeRender(s, 0);
    io.observe(el);
    if (ro) ro.observe(el);
    return s;
  }

  /* Re-arm a scene for new data: plays its entry when visible, final frame when still. */
  function rearm(id) {
    const s = registry.get(id);
    if (!s || s.broken) return;
    if (isStill()) {
      s.started = true;
      s.done = true;
      safeRender(s, s.dur);
      return;
    }
    s.done = false;
    if (s.visible) {
      s.started = true;
      s.t0 = performance.now();
      safeRender(s, 0);
      kick();
    } else {
      s.started = false;
      safeRender(s, 0);
    }
  }

  function replay(id) {
    const s = registry.get(id);
    if (!s || s.broken) return;
    if (isStill()) {
      safeRender(s, s.dur);
      return;
    }
    s.started = true;
    s.done = false;
    s.visible = true;
    s.t0 = performance.now();
    safeRender(s, 0);
    kick();
  }

  function finishAll() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    for (const s of registry.values()) {
      if (s.broken) continue;
      s.started = true;
      if (!s.loop) s.done = true;
      safeRender(s, s.loop ? 0 : s.dur);
    }
  }

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) kick();
  });
  window.addEventListener("reveald:motion", (ev) => {
    if (ev.detail && ev.detail.still) finishAll();
    else kick();
  });
  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-replay]");
    if (btn) replay(btn.dataset.replay);
  });

  /* Active scan: the visitor's own (sample or live). Never a fallback to the sample. */
  function activeModel() {
    const cur = PAGE.current;
    return cur && !cur.idle && !cur.reading ? cur : null;
  }

  /* =====================================================================
     DOT PAINTER: cells bucketed by level, one path + fill per level
     ===================================================================== */
  const PAL = ["#25272c", "#34373d", "#5d6168", "#9a9ea6", "#b4b8bf", "#e7e8ea", "#ffa62b", "#8a5a1c", "#787c84"];
  // 0 ghost · 1 masked / bit 0 · 2 faint · 3 dim · 4 hash · 5 ink · 6 amber (matched) · 7 amber bit 0 · 8 mid

  function fit(cv, cols, rows) {
    const w = cv.clientWidth || (cv.parentNode && cv.parentNode.clientWidth) || 300;
    const cs = w / cols;
    const h = Math.max(1, Math.round(cs * rows));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv._w !== w || cv._h !== h || cv._dpr !== dpr) {
      cv.width = Math.max(1, Math.round(w * dpr));
      cv.height = Math.max(1, Math.round(h * dpr));
      cv.style.height = h + "px";
      cv._w = w;
      cv._h = h;
      cv._dpr = dpr;
    }
    const ctx = cv.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx, cs, w, h };
  }

  /* RunMoth-style rendering, adapted: a lit cell is a 3x3 cluster of fine dots (halftone dome,
     centre largest), so every picture reads as a dot-built object; dark cells stay one small dot.
     opt.swarm(c,r) -> [dx,dy] offsets cells for the assemble-in entry; opt.lens {c,r} brightens
     the cells under the pointer and frames the inspected cell. Bucketed: one fill per level. */
  const LIFT = [0, 2, 3, 4, 5, 5, 6, 6, 4];
  /* one pre-rendered 3x3 dot cluster per (cell size, level): a lit cell costs one drawImage */
  const SPRITES = new Map();
  function sprite(cs, lv, dpr) {
    const key = cs.toFixed(2) + "|" + lv + "|" + dpr;
    let s = SPRITES.get(key);
    if (s) return s;
    const px = Math.max(1, Math.ceil(cs * dpr));
    s = document.createElement("canvas");
    s.width = px;
    s.height = px;
    const c = s.getContext("2d");
    c.scale(dpr, dpr);
    c.fillStyle = PAL[lv];
    const step = cs / 3,
      ms = Math.max(1, cs * 0.2);
    for (let k = 0; k < 9; k++) {
      const kx = k % 3,
        ky = (k / 3) | 0;
      const big = kx === 1 && ky === 1 ? 1.35 : kx === 1 || ky === 1 ? 1.12 : 0.92;
      const z = ms * big;
      c.fillRect((kx + 0.5) * step - z / 2, (ky + 0.5) * step - z / 2, z, z);
    }
    if (SPRITES.size > 400) SPRITES.clear();
    SPRITES.set(key, s);
    return s;
  }
  function paintGrid(cv, cols, rows, levelAt, size, opt) {
    if (!cv) return;
    const { ctx, cs } = fit(cv, cols, rows);
    const micro = cs >= 6.5 && !(opt && opt.flat);
    const sz = Math.max(1.2, cs * (size || 0.62));
    const off = (cs - sz) / 2;
    const ms = Math.max(1, cs * 0.2);
    const lens = opt && opt.lens;
    const swarm = opt && opt.swarm;
    const buckets = PAL.map(() => []);
    const sprites = PAL.map(() => []);
    const dpr = cv._dpr || 1;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        let lv = levelAt(c, r);
        if (lv < 0) continue;
        if (lens) {
          const d = Math.abs(c - lens.c) + Math.abs(r - lens.r) * (lens.ry || 1);
          if (d <= (lens.rad || 2)) lv = LIFT[lv];
        }
        let x = c * cs,
          y = r * cs;
        if (swarm) {
          const o = swarm(c, r);
          if (o) {
            x += o[0];
            y += o[1];
          }
        }
        if (micro && lv >= 3 && lv !== 7) {
          sprites[lv].push(x, y);
        } else if (micro) {
          const s = ms * (lv === 0 ? 0.9 : 1.15);
          buckets[lv].push(x + cs / 2 - s / 2, y + cs / 2 - s / 2, s);
        } else {
          buckets[lv].push(x + off, y + off, sz);
        }
      }
    }
    for (let lv = 0; lv < PAL.length; lv++) {
      const b = buckets[lv];
      if (!b.length) continue;
      ctx.fillStyle = PAL[lv];
      ctx.beginPath();
      for (let i = 0; i < b.length; i += 3) ctx.rect(b[i], b[i + 1], b[i + 2], b[i + 2]);
      ctx.fill();
    }
    for (let lv = 0; lv < PAL.length; lv++) {
      const sp = sprites[lv];
      if (!sp.length) continue;
      const img = sprite(cs, lv, dpr);
      for (let i = 0; i < sp.length; i += 2) ctx.drawImage(img, sp[i], sp[i + 1], cs, cs);
    }
    if (lens && lens.c >= 0 && lens.c < cols && lens.r >= 0 && lens.r < rows) {
      ctx.strokeStyle = PAL[5];
      ctx.lineWidth = 1;
      ctx.strokeRect(lens.c * cs + 0.5, lens.r * cs + 0.5, cs - 1, cs - 1);
    }
  }

  /* deterministic scatter for the assemble-in: every start position comes from the cell index
     (golden-angle spiral), never from Math.random, so the same scan always assembles the same way */
  const easeOut3 = (k) => 1 - Math.pow(1 - k, 3);
  function swarmFor(p, cols, rows, cs, spread) {
    if (p >= 1) return null;
    return (c, r) => {
      const i = r * cols + c;
      const delay = ((i * 0.618034) % 1) * 0.45;
      const k = easeOut3(clamp01((p - delay) / 0.55));
      if (k >= 1) return null;
      const ang = i * 2.39996;
      const rad = (spread || 1) * cs * (6 + ((i * 7) % 11));
      return [Math.cos(ang) * rad * (1 - k), Math.sin(ang) * rad * 0.6 * (1 - k)];
    };
  }

  /* Pointer inspector shared by the dot exhibits: tracks the hovered cell, re-renders the scene,
     and shows a tooltip whose text comes from the scene (real byte / bit / month / point). */
  const lensOf = new Map();
  function inspector(cv, sceneId, cols, rows, describe) {
    if (!cv || !matchMedia("(hover: hover)").matches) return;
    const host = cv.parentNode;
    const tip = document.createElement("p");
    tip.className = "dot-tip";
    tip.hidden = true;
    host.appendChild(tip);
    let pend = false,
      ev = null;
    const apply = () => {
      pend = false;
      const s = registry.get(sceneId);
      if (!ev) {
        lensOf.delete(cv);
        tip.hidden = true;
      } else {
        const rc = cv.getBoundingClientRect();
        const fx = (ev.clientX - rc.left) / rc.width,
          fy = (ev.clientY - rc.top) / rc.height;
        const c = Math.floor(fx * cols(cv));
        const r = Math.floor(fy * rows(cv));
        const got = describe(c, r, fx, fy);
        const text = got && typeof got === "object" ? got.text : got;
        if (text == null) {
          lensOf.delete(cv);
          tip.hidden = true;
        } else {
          lensOf.set(cv, got && typeof got === "object" && got.lens ? got.lens : { c, r });
          tip.textContent = text;
          tip.hidden = false;
          const hr = host.getBoundingClientRect();
          const x = ev.clientX - hr.left,
            y = ev.clientY - hr.top;
          tip.style.left = Math.min(hr.width - tip.offsetWidth - 6, Math.max(6, x + 14)) + "px";
          tip.style.top = Math.max(6, y - tip.offsetHeight - 10) + "px";
        }
      }
      if (s && !s.broken) safeRender(s, s.done || !s.started ? s.dur : s.lastT || 0);
    };
    cv.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse") return;
      ev = e;
      if (!pend) {
        pend = true;
        requestAnimationFrame(apply);
      }
    });
    cv.addEventListener("pointerleave", () => {
      ev = null;
      if (!pend) {
        pend = true;
        requestAnimationFrame(apply);
      }
    });
  }

  /* One-shot sweep across a masked field (entry only; the bench is the only loop). */
  function sweepLevel(x, y, p) {
    const d = Math.abs(x * 0.86 + y * 0.14 - (p * 1.35 - 0.18));
    return d < 0.035 ? 5 : d < 0.09 ? 3 : d < 0.16 ? 2 : 1;
  }
  const wave = (c, r, cols, rows) => (c / cols) * 0.78 + (r / rows) * 0.2;

  const bitOf = (hex, bitIndex) => (parseInt(hex[bitIndex >> 2], 16) >> (3 - (bitIndex & 3))) & 1;

  /* Key portrait: 512 bits of X‖Y, 32 per row, X rows 0-7, blank row, Y rows 9-16 */
  function drawPortrait(cv, pub, p, masked, sweepP) {
    if (!cv) return;
    const lit = (c, r) => {
      if (r === 8) return -1;
      const rr = r > 8 ? r - 1 : r;
      return bitOf(pub, rr * 32 + c) ? (r < 8 ? 5 : 4) : 1;
    };
    if (masked || !pub) {
      paintGrid(cv, 32, 17, (c, r) => (r === 8 ? -1 : sweepP == null ? 1 : sweepLevel(c / 32, r / 17, sweepP)));
      return;
    }
    const cs = (cv.clientWidth || 300) / 32;
    paintGrid(cv, 32, 17, lit, 0.62, { swarm: swarmFor(p, 32, 17, cs, 1), lens: lensOf.get(cv) });
  }

  function drawRing(cv, parts, p, masked, sweepP) {
    if (!cv) return;
    const w = cv.clientWidth || 200;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv._w !== w || cv._dpr !== dpr) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(w * dpr);
      cv.style.height = w + "px";
      cv._w = w;
      cv._dpr = dpr;
    }
    const ctx = cv.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, w);
    const cx = w / 2,
      R = w * 0.43,
      R2 = w * 0.345,
      dot = Math.max(1.6, w * 0.022);
    const ends = [];
    let acc = 0;
    (parts || [0, 0, 0, 0, 0]).forEach((v) => ends.push((acc += v)));
    const lvFor = (i) => (i < ends[0] ? 5 : i < ends[1] ? 4 : i < ends[2] ? 3 : i < ends[3] ? 8 : i < ends[4] ? 2 : 0);
    const buckets = PAL.map(() => []);
    const hov = lensOf.get(cv);
    for (let i = 0; i < 100; i++) {
      const a = -Math.PI / 2 + (i / 100) * Math.PI * 2;
      let lv;
      if (masked) lv = sweepP == null ? 1 : sweepLevel(i / 100, 0, sweepP);
      else lv = i / 100 < p ? lvFor(i) : 0;
      let rr = R,
        dd = dot;
      if (!masked && i / 100 < p && p < 1) {
        // assemble-in: each point arrives from the ring's centre, in order
        const k = easeOut3(clamp01((p - i / 100) * 6));
        rr = R * (0.55 + 0.45 * k);
      }
      if (hov && hov.i === i) {
        lv = LIFT[lv];
        dd = dot * 1.8;
      }
      buckets[lv].push(cx + Math.cos(a) * rr, cx + Math.sin(a) * rr, dd);
      if (i % 5 === 0) buckets[masked ? 0 : i / 100 < p && i < ends[4] ? 2 : 0].push(cx + Math.cos(a) * R2, cx + Math.sin(a) * R2, dot * 0.55);
    }
    for (let lv = 0; lv < PAL.length; lv++) {
      const b = buckets[lv];
      if (!b.length) continue;
      ctx.fillStyle = PAL[lv];
      ctx.beginPath();
      for (let i = 0; i < b.length; i += 3) {
        ctx.moveTo(b[i] + b[i + 2], b[i + 1]);
        ctx.arc(b[i], b[i + 1], b[i + 2], 0, 6.2832);
      }
      ctx.fill();
    }
  }

  /* 16-byte fingerprint as 128 bits (32 x 4) for expanded board rows */
  function drawFingerprint(cv, hex32, p) {
    paintGrid(cv, 32, 4, (c, r) => {
      if (!hex32) return 1;
      if (p < 1 && c / 32 > p) return 1;
      return bitOf(hex32, r * 32 + c) ? 5 : 1;
    });
  }

  window.REVEALD_DOTS = {
    portrait: (cv, pub) => drawPortrait(cv, pub, 1, !pub),
    ring: (cv, parts) => drawRing(cv, parts, 1, !parts),
    fingerprint(cv, hex32, still) {
      if (still || !hex32) return drawFingerprint(cv, hex32, 1);
      const t0 = performance.now();
      const step = (now) => {
        const p = clamp01((now - t0) / 520);
        drawFingerprint(cv, hex32, p);
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    },
  };

  /* Shared source label for a model */
  function srcText(m) {
    if (!m) return T("src.masked");
    if (m.sim) return T("src.sim", { addr: short(m.address) });
    return T("src.live", { addr: short(m.address), date: m.readDate || "" });
  }
  function stateWord(m) {
    if (!m) return T("sw.masked");
    if (m.kind === "clean") return T("sw.noSig");
    if (m.kind === "contract") return T("sw.contract");
    return m.sim ? T("sw.sample") : T("sw.live");
  }

  /* =====================================================================
     SCENE · HERO: "a public key under a quantum sky" (RunMoth hero grammar, REVEALD concept)
     - static layer (drawn once per size): sky dust + two dotted ridges, the horizon of blocks
     - quantum orb: dotted meridians turning slowly, a third of its dots missing (not built yet)
     - the key: a dot-built key; its 16 teeth are the first 16 bytes of the rebuilt public key
     - rising hex: characters of the public key drifting up toward the orb; density = score/100;
       no signature, no particles
     - 7 chain tiles orbit the key and light from the scan's own nonces
     Masked (no scan): key teeth flat and dim, a sweep runs over it, tiles show "·".
     ===================================================================== */
  (function initHeroScene() {
    const host = byId("heroScene"),
      cv = byId("cvHero"),
      tilesEl = byId("hsTiles"),
      nOrb = byId("hsNoteOrb"),
      nKey = byId("hsNoteKey"),
      nBits = byId("hsNoteBits"),
      pauseBtn = byId("heroPause");
    if (!host || !cv) return;
    const chains = (PAGE.config && PAGE.config.chains) || [];
    const SHORT = { Ethereum: "ETH", "Robinhood Chain": "RH", Elysium: "ELY", "Arbitrum One": "ARB", Base: "BASE", "OP Mainnet": "OP", Polygon: "POL" };
    const tiles = chains.map((c) => {
      const d = document.createElement("div");
      d.className = "hs-tile";
      d.innerHTML = `<b>${esc(SHORT[c.name] || c.name)}</b><span>·</span>`;
      tilesEl.appendChild(d);
      return { el: d, c, v: d.querySelector("span") };
    });
    const hash01 = (i) => {
      const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
      return x - Math.floor(x);
    };

    let W = 0,
      Hh = 0,
      dpr = 1,
      G = null; // geometry
    let staticLayer = null;
    let paused = false;
    let model = null;
    let keyAt = 0; // time the current key arrived (assemble-in)
    let ptr = null; // pointer {x,y}, zone-local
    const par = { x: 0, y: 0 }; // eased parallax offset of the key
    let geoPending = false;

    /* The world lives in the box of #heroWorld (top-left of the hero, nothing in front of it).
       The live canvas + labels are moved onto that box, so every coordinate below is zone-local
       and the per-frame canvas stays small. The dust field behind the whole hero is static. */
    const worldEl = byId("heroWorld");
    const heroEl = host.parentElement;
    const dustCv = document.createElement("canvas");
    dustCv.className = "hs-dust";
    dustCv.setAttribute("aria-hidden", "true");
    host.insertBefore(dustCv, host.firstChild);
    const skyEl = byId("hsSky");

    let dustKey = "";
    function paintDust(hw, hh) {
      const k = hw + "x" + hh + "x" + dpr;
      if (k === dustKey) return; // static: repaint only when the hero changes size
      dustKey = k;
      dustCv.width = Math.round(hw * dpr);
      dustCv.height = Math.round(hh * dpr);
      const c = dustCv.getContext("2d");
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.round((hw * hh) / 4200);
      for (let i = 0; i < n; i++) {
        const x = Math.round(hash01(i + 3000) * hw),
          y = Math.round(hash01(i + 7000) * hh);
        c.fillStyle = hash01(i + 11000) < 0.12 ? "#3a3d43" : "#25272c";
        c.fillRect(x, y, 1.5, 1.5);
      }
    }

    function geometry() {
      atlasCache = null; // re-render glyphs after a resize or once the webfont has loaded
      dpr = Math.min(2, window.devicePixelRatio || 1);
      const hr = host.getBoundingClientRect();
      const zr = (worldEl || host).getBoundingClientRect();
      const zx = Math.round(zr.left - hr.left),
        zy = Math.round(zr.top - hr.top);
      W = Math.max(260, Math.round(zr.width));
      Hh = Math.max(150, Math.round(zr.height));
      [cv, skyEl].forEach((el) => {
        if (!el) return;
        el.style.left = zx + "px";
        el.style.top = zy + "px";
        el.style.width = W + "px";
        el.style.height = Hh + "px";
      });
      const cw = Math.round(W * dpr),
        ch = Math.round(Hh * dpr);
      if (cv.width !== cw) cv.width = cw;
      if (cv.height !== ch) cv.height = ch;
      paintDust(Math.round(hr.width), Math.round(hr.height));
      // Zone layout: key on the left, orb on the right, pause above the orb,
      // 7 chain tiles in a row on the horizon when the zone is wide and tall enough.
      const narrow = W < 560;
      const tilesOn = W >= 440 && Hh >= 200;
      const Hs = Hh - (tilesOn ? 50 : 8); // horizon line
      const KW = 72,
        KH = 26;
      // top row: the key's label (left, always shown: it carries SIMULATION/LIVE) + the pause button (right)
      const pw = pauseBtn && !pauseBtn.hidden ? (pauseBtn.offsetWidth || 110) + 12 : 0;
      let noteH = 0;
      if (nKey && nKey.textContent) {
        nKey.hidden = false;
        nKey.style.maxWidth = Math.max(150, Math.min(360, W - pw)) + "px";
        noteH = nKey.offsetHeight;
      }
      const top = Math.max(40, noteH + 12);
      const orbR = Math.max(24, Math.min(92, W * 0.13, (Hs - top) * 0.38));
      const ox = W - orbR - 6;
      const oy = Math.max(top + orbR + 4, Hs * 0.5);
      const areaW = ox - orbR - 26;
      // the key is the large figure of the band: as big as the band height allows, never wider than 80% of it
      const kp = Math.max(2.2, Math.min(12, (areaW * 0.8) / KW, ((Hs - top) * 0.78) / KH));
      const kx = Math.max(0, (areaW - KW * kp) / 2);
      const kcy = Math.max(top + (KH * kp) / 2, Hs * 0.56);
      const ky = kcy - (KH * kp) / 2;
      G = { kp, KW, KH, kx, ky, kcx: kx + (KW * kp) / 2, kcy, ox, oy, orbR, narrow, Hs, tilesOn };
      if (tilesEl) tilesEl.hidden = !tilesOn;
      const sk = cw + "x" + ch + "x" + Hs;
      if (sk !== staticKey) {
        staticKey = sk;
        buildStatic();
      }
      placeNotes();
    }
    let staticKey = "";

    /* static (zone): two ridges on the horizon, halftone fill fading downward */
    function buildStatic() {
      staticLayer = document.createElement("canvas");
      staticLayer.width = cv.width;
      staticLayer.height = cv.height;
      const c = staticLayer.getContext("2d");
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      const P = 4;
      const Hs = G.Hs;
      const ridge = (seed, base, amp, col, fillCol, fade) => {
        for (let x = 0; x < W; x += P) {
          const u = x / W;
          const h =
            base -
            amp * (0.55 * Math.sin(u * 7.1 + seed) + 0.3 * Math.sin(u * 17.3 + seed * 2.1) + 0.15 * Math.sin(u * 41.7 + seed * 3.7));
          const top = Math.round(h / P) * P;
          c.fillStyle = col;
          c.fillRect(x, top, 1.8, 1.8);
          c.fillStyle = fillCol;
          for (let y = top + P; y < Hh; y += P) {
            const k = (y - top) / (Hh - top);
            if ((x / P + y / P) % 2 === 0 && hash01(x * 3.1 + y) > k * fade) c.fillRect(x, y, 1.3, 1.3);
          }
        }
      };
      ridge(1.3, Hs - 20, Math.min(18, Hs * 0.08), "#3a3d43", "#222429", 1.4);
      ridge(4.2, Hs - 2, Math.min(9, Hs * 0.04), "#5d6168", "#2a2c31", 1.1);
    }

    /* annotations sit in clear space: orb note to the orb's left, key note above the key,
       rising-hex note under the key; each is clamped inside the scene */
    /* Each label tries a few spots in order and takes the first one that stays inside the zone
       and clear of the key, the orb, the tile row, the pause button and the labels placed before it.
       A label with no free spot is hidden rather than overlapping anything. */
    function placeNotes() {
      if (!G) return;
      const taken = [];
      const pad = 6;
      const free = (x, y, w, h) =>
        x >= 0 && y >= 0 && x + w <= W && y + h <= Hh &&
        !taken.some((r) => x < r.x + r.w + pad && x + w + pad > r.x && y < r.y + r.h + pad && y + h + pad > r.y);
      const clampX = (x, w) => Math.max(0, Math.min(W - w, x));
      if (pauseBtn && !pauseBtn.hidden) {
        const w = pauseBtn.offsetWidth || 110,
          h = pauseBtn.offsetHeight || 32;
        pauseBtn.style.left = W - w + "px";
        pauseBtn.style.top = "0px";
        taken.push({ x: W - w, y: 0, w, h });
      }
      taken.push({ x: G.kx, y: G.ky, w: G.KW * G.kp, h: G.KH * G.kp });
      taken.push({ x: G.ox - G.orbR, y: G.oy - G.orbR, w: G.orbR * 2, h: G.orbR * 2 });
      if (G.tilesOn) taken.push({ x: 0, y: Hh - 54, w: W, h: 54 });
      const put = (el, spots) => {
        if (!el) return;
        if (!el.textContent) {
          el.hidden = true;
          return;
        }
        el.hidden = false;
        const w = el.offsetWidth,
          h = el.offsetHeight;
        for (const [x, y] of spots(w, h)) {
          const px = Math.round(clampX(x, w)),
            py = Math.round(y);
          if (free(px, py, w, h)) {
            el.style.left = px + "px";
            el.style.top = py + "px";
            taken.push({ x: px, y: py, w, h });
            return;
          }
        }
        el.hidden = true;
      };
      const keyB = G.ky + G.KH * G.kp;
      put(nKey, () => [[0, 0]]);
      put(nOrb, (w, h) => [[G.ox - w / 2, G.oy + G.orbR + 8], [G.ox - G.orbR - w - 14, G.oy - h / 2], [G.ox - w / 2, G.oy - G.orbR - h - 8]]);
      put(nBits, (w, h) => [[G.kx, keyB + 8], [G.kx, G.ky - h - 10], [0, 0]]);
    }

    function paintText() {
      const m = model;
      if (nOrb) nOrb.textContent = T("hs.orb");
      if (nKey) nKey.textContent = !m ? T("hs.keyMasked") : m.proof ? T(m.sim ? "hs.keySample" : "hs.keyLive", { tx: short(m.proofTx ? m.proofTx.hash : "") }) : m.kind === "clean" ? T("hs.keyClean") : m.kind === "contract" ? T("hs.keyContract") : T("hs.keyNoProof");
      if (nBits) {
        nBits.textContent = m && m.proof && m.score ? T("hs.bits", { n: m.score.total }) : "";
        nBits.hidden = !(m && m.proof && m.score);
      }
      if (pauseBtn) {
        pauseBtn.textContent = T(paused ? "hs.resume" : "hs.pause");
        pauseBtn.setAttribute("aria-pressed", String(paused));
        pauseBtn.hidden = isStill();
      }
      // the key label's height decides how much room the key gets; measure on the next frame,
      // not inside the click that changed the model (avoids a forced layout mid-handler)
      if (!geoPending) {
        geoPending = true;
        requestAnimationFrame(() => {
          geoPending = false;
          geometry();
          const s = registry.get("hero-scene");
          if (s) safeRender(s, s.lastT || 0);
        });
      }
      tiles.forEach((t) => {
        const e = m && Array.isArray(m.nonces) ? m.nonces.find((x) => x.name === t.c.name) : null;
        const cls = !m ? "" : !e || e.n === null ? "miss" : e.n > 0 ? "on" : "zero";
        t.el.className = "hs-tile " + cls;
        t.v.textContent = !m ? "·" : !e || e.n === null ? "×" : fmtInt(e.n);
        t.el.title = t.c.name;
      });
    }

    /* the key, in cells: bow ring, shaft, 16 teeth from the public key bytes */
    function keyCells(pub) {
      const out = [];
      const { KW, KH } = G;
      for (let y = 0; y < KH; y++) {
        for (let x = 0; x < KW; x++) {
          const dx = x - 12.5,
            dy = y - 12.5;
          const d = Math.hypot(dx, dy);
          let on = 0,
            shade = 0.5;
          if (d <= 11.5 && d >= 5.2) {
            on = 1;
            shade = 0.55 + 0.45 * (1 - (dx + dy) / 24);
          } else if (x >= 23 && x <= 69 && y >= 10 && y <= 15) {
            on = 1;
            shade = 0.5 + 0.4 * (1 - (y - 10) / 6);
          } else if (x >= 36 && x <= 67 && y >= 16) {
            const i = (x - 36) >> 1;
            const hgt = pub ? 1 + (parseInt(pub.slice(i * 2, i * 2 + 2), 16) % 6) : 0;
            if (y - 16 < hgt) {
              on = 2;
              shade = 0.75;
            } else if (!pub && y - 16 < 3) on = 3; // masked tooth slots
          } else if (x >= 66 && x <= 70 && y >= 9 && y <= 16 && (x - 66) + Math.abs(y - 12.5) <= 6) {
            on = 1;
            shade = 0.6;
          }
          if (on) out.push(x, y, on, shade);
        }
      }
      return out;
    }
    let cellsCache = null,
      cellsFor = "#";
    /* hex glyphs 0-f in two inks, rendered once per size: particles cost one drawImage each */
    let atlasCache = null;
    function glyphAtlas(px) {
      const key = px + "|" + dpr;
      if (atlasCache && atlasCache.key === key) return atlasCache;
      const w = Math.ceil(px * 0.75),
        h = Math.ceil(px * 1.4);
      const c = document.createElement("canvas");
      c.width = w * 32 * dpr;
      c.height = h * dpr;
      const x = c.getContext("2d");
      x.scale(dpr, dpr);
      x.font = `400 ${px}px "Martian Mono", ui-monospace, monospace`;
      x.textBaseline = "middle";
      x.textAlign = "center";
      for (let i = 0; i < 32; i++) {
        x.fillStyle = i < 16 ? "#e7e8ea" : "#9a9ea6";
        x.fillText((i % 16).toString(16), i * w + w / 2, h / 2);
      }
      atlasCache = { key, c, w, h };
      return atlasCache;
    }

    function render(t) {
      if (!G) return;
      const ctx = cv.getContext("2d");
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.drawImage(staticLayer, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const still = isStill() || paused;
      const time = still ? 0 : t;
      const m = model;
      const pub = m && m.proof ? m.proof.pub : "";

      /* quantum orb: dotted meridians + equator, a third of the dots never drawn */
      const { ox, oy, orbR } = G;
      const rot = time * 0.00012;
      const orbDots = [];
      for (let k = 0; k < 6; k++) {
        const ph = rot + (k * Math.PI) / 6;
        const rx = Math.abs(Math.cos(ph)) * orbR;
        for (let a = 0; a < 64; a++) {
          if (hash01(k * 64 + a) < 0.36) continue;
          const ang = (a / 64) * Math.PI * 2;
          const x = ox + Math.cos(ang) * rx,
            y = oy + Math.sin(ang) * orbR;
          const front = Math.sin(ph) * Math.cos(ang) > 0;
          orbDots.push(x, y, front ? 1.9 : 1.2, front ? "#9a9ea6" : "#3a3d43");
        }
      }
      for (let a = 0; a < 90; a++) {
        if (hash01(500 + a) < 0.3) continue;
        const ang = (a / 90) * Math.PI * 2;
        orbDots.push(ox + Math.cos(ang) * orbR, oy + Math.sin(ang) * orbR * 0.28, 1.6, "#787c84");
        if (a % 3 === 0) orbDots.push(ox + Math.cos(ang) * orbR, oy + Math.sin(ang) * orbR, 1.5, "#5d6168");
      }
      for (let i = 0; i < orbDots.length; i += 4) {
        ctx.fillStyle = orbDots[i + 3];
        ctx.fillRect(orbDots[i], orbDots[i + 1], orbDots[i + 2], orbDots[i + 2]);
      }

      /* the key */
      if (cellsFor !== pub) {
        cellsCache = keyCells(pub);
        cellsFor = pub;
      }
      const { kp } = G;
      // pointer parallax: the key drifts a few px against the cursor and settles back when it leaves
      const tx = ptr && !still ? Math.max(-1, Math.min(1, ptr.x / W - 0.5)) * -10 : 0,
        ty = ptr && !still ? Math.max(-1, Math.min(1, ptr.y / Hh - 0.5)) * -6 : 0;
      par.x += (tx - par.x) * (still ? 1 : 0.12);
      par.y += (ty - par.y) * (still ? 1 : 0.12);
      const kx = G.kx + par.x,
        ky = G.ky + par.y;
      const asm = pub ? (still ? 1 : clamp01((performance.now() - keyAt) / 1600)) : 1;
      const sweep = !pub && !still ? ((time % 5200) / 3600) * 1.3 - 0.15 : -9;
      const buckets = PAL.map(() => []);
      const cells = cellsCache;
      for (let i = 0; i < cells.length; i += 4) {
        const x = cells[i],
          y = cells[i + 1],
          on = cells[i + 2],
          shade = cells[i + 3];
        let lv;
        if (on === 3) lv = 0;
        else if (!pub) {
          const d = Math.abs(x / G.KW - sweep);
          lv = d < 0.03 ? 4 : d < 0.08 ? 3 : on === 2 ? 2 : 1;
        } else lv = on === 2 ? 5 : shade > 0.8 ? 5 : shade > 0.62 ? 4 : 3;
        let px = kx + x * kp,
          py = ky + y * kp;
        if (pub && asm < 1) {
          const idx = i >> 2;
          const delay = ((idx * 0.618034) % 1) * 0.5;
          const k = easeOut3(clamp01((asm - delay) / 0.5));
          const ang = idx * 2.39996,
            rad = kp * (14 + (idx % 17));
          px += Math.cos(ang) * rad * (1 - k);
          py += Math.sin(ang) * rad * 0.7 * (1 - k);
        }
        if (ptr) {
          const dd = Math.hypot(px - ptr.x, py - ptr.y);
          if (dd < 46) lv = LIFT[lv];
        }
        const s = kp * (lv >= 4 ? 0.72 : lv >= 2 ? 0.6 : 0.46);
        buckets[lv].push(px + (kp - s) / 2, py + (kp - s) / 2, s);
      }
      for (let lv = 0; lv < PAL.length; lv++) {
        const b = buckets[lv];
        if (!b.length) continue;
        ctx.fillStyle = PAL[lv];
        ctx.beginPath();
        for (let i = 0; i < b.length; i += 3) ctx.rect(b[i], b[i + 1], b[i + 2], b[i + 2]);
        ctx.fill();
      }

      /* rising hex of the public key: density follows the printed score */
      if (pub && m.score && m.score.total > 0) {
        const n = Math.round((m.score.total / 100) * (G.narrow ? 26 : 54));
        const atlas = glyphAtlas(G.narrow ? 10 : 11);
        const life = 6200;
        for (let i = 0; i < n; i++) {
          const ph = ((time + hash01(i) * life) % life) / life; // 0..1
          const sx = G.kx + (23 + hash01(i + 40) * 46) * kp;
          const sy = G.ky + 9 * kp;
          const ex = ox + (hash01(i + 80) - 0.5) * orbR * 1.4,
            ey = oy + orbR * 0.6;
          const e = ph * ph * (3 - 2 * ph);
          let x = sx + (ex - sx) * e + Math.sin(ph * 6.28 + i) * 10,
            y = sy + (ey - sy) * e - Math.sin(ph * 3.14) * 30;
          if (ptr) {
            const dx = x - ptr.x,
              dy = y - ptr.y,
              dd = Math.hypot(dx, dy);
            if (dd < 70 && dd > 0) {
              x += (dx / dd) * (70 - dd) * 0.6;
              y += (dy / dd) * (70 - dd) * 0.6;
            }
          }
          const a = Math.sin(ph * Math.PI);
          if (still && i % 3) continue;
          ctx.globalAlpha = still ? 0.55 : 0.25 + a * 0.6;
          const gi = parseInt(pub[(i * 7) % 128], 16) + (a > 0.7 ? 0 : 16);
          ctx.drawImage(atlas.c, gi * atlas.w * dpr, 0, atlas.w * dpr, atlas.h * dpr, x, y - atlas.h / 2, atlas.w, atlas.h);
        }
        ctx.globalAlpha = 1;
      }

      /* chain tiles: a row of stations standing on the horizon across the zone, bobbing gently */
      if (G.tilesOn) {
        const x0 = 0,
          x1 = W;
        const y = Hh - 32; // tile bottom stays ~12px clear of the bench / controls below the zone
        tiles.forEach((tl, i) => {
          const x = x0 + ((i + 0.5) / tiles.length) * (x1 - x0);
          const bob = still ? 0 : Math.sin(time * 0.0012 + i * 0.9) * 2.5;
          const tf = `translate(${x.toFixed(1)}px,${(y + bob).toFixed(1)}px) translate(-50%,-50%)`;
          if (tl._tf !== tf) {
            tl.el.style.transform = tf;
            tl._tf = tf;
          }
        });
      }
    }

    function setModel(m) {
      const nm = m && !m.idle && !m.reading ? m : null;
      const newKey = nm && nm.proof && (!model || !model.proof || model.proof.pub !== nm.proof.pub);
      model = nm;
      if (newKey) keyAt = performance.now();
      paintText();
      const s = registry.get("hero-scene");
      if (s) safeRender(s, s.lastT || 0);
      kick();
    }

    geometry();
    register("hero-scene", host, 0, render, { loop: true, active: () => !paused });
    if (pauseBtn)
      pauseBtn.addEventListener("click", () => {
        paused = !paused;
        paintText();
        const s = registry.get("hero-scene");
        if (s) safeRender(s, s.lastT || 0);
        kick();
      });
    if (matchMedia("(pointer: fine)").matches) {
      let pend = false;
      heroEl.addEventListener("pointermove", (e) => {
        const r = cv.getBoundingClientRect();
        ptr = { x: e.clientX - r.left, y: e.clientY - r.top };
        if ((paused || isStill()) && !pend) {
          pend = true;
          requestAnimationFrame(() => {
            pend = false;
            const s = registry.get("hero-scene");
            if (s) safeRender(s, s.lastT || 0);
          });
        }
      });
      heroEl.addEventListener("pointerleave", () => {
        ptr = null;
        const s = registry.get("hero-scene");
        if (s) safeRender(s, s.lastT || 0);
      });
    }
    let rz = 0;
    let lastSize = "";
    const regeo = () => {
      clearTimeout(rz);
      rz = setTimeout(() => {
        const z = worldEl || host;
        const key = host.clientWidth + "x" + host.clientHeight + "x" + z.offsetLeft + "x" + z.offsetTop + "x" + z.offsetWidth + "x" + z.offsetHeight;
        if (key === lastSize) return;
        lastSize = key;
        geometry();
        const s = registry.get("hero-scene");
        if (s) safeRender(s, s.lastT || 0);
      }, 140);
    };
    addEventListener("resize", regeo, { passive: true });
    if ("ResizeObserver" in window) {
      const ro = new ResizeObserver(regeo);
      ro.observe(host);
      if (worldEl) ro.observe(worldEl);
    }
    window.addEventListener("reveald:model", (ev) => setModel(ev.detail));
    window.addEventListener("reveald:lang", paintText);
    window.addEventListener("reveald:motion", () => {
      paintText();
      const s = registry.get("hero-scene");
      if (s) safeRender(s, s.lastT || 0);
    });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => geometry());
    setModel(PAGE.current);
  })();

  /* =====================================================================
     SCENE · THE BENCH: numbered 128-hex layout + living sweep while masked
     ===================================================================== */
  (function initBench() {
    const frameEl = byId("benchFrame"),
      colsEl = byId("benchCols"),
      rowsEl = byId("benchRows"),
      stateEl = byId("benchState"),
      footR = byId("benchFootR"),
      srEl = byId("benchSr"),
      btn = byId("sweepBtn");
    if (!frameEl || !colsEl || !rowsEl) return;

    colsEl.appendChild(document.createElement("span")).className = "bc-corner";
    const colHeads = [];
    for (let b = 0; b < 8; b++) {
      const s = document.createElement("span");
      s.className = "bc";
      s.textContent = "+" + b;
      colsEl.appendChild(s);
      colHeads.push(s);
    }
    // 8 rows x 8 bytes; each byte cell holds its two hex digits (nibble spans, index i = r*16 + c)
    const cells = [];
    const bytes = [];
    const offs = [];
    for (let r = 0; r < 8; r++) {
      const row = document.createElement("div");
      row.className = "br" + (r === 4 ? " br-y" : "");
      const off = document.createElement("span");
      off.className = "bo";
      off.textContent = String(r * 8).padStart(2, "0");
      row.appendChild(off);
      offs.push(off);
      for (let b = 0; b < 8; b++) {
        const box = document.createElement("span");
        box.className = "bb";
        box.dataset.b = String(r * 8 + b);
        for (let k = 0; k < 2; k++) {
          const sp = document.createElement("span");
          sp.className = "s1";
          sp.textContent = "·";
          box.appendChild(sp);
          cells.push(sp);
        }
        row.appendChild(box);
        bytes.push(box);
      }
      rowsEl.appendChild(row);
    }

    let paused = false;
    let mode = "idle"; // idle | reading | key | nokey
    let pub = "";
    let resolveAt = 0;
    let hov = -1; // byte under the cursor (or last tapped), -1 = none

    /* cursor lens: frame on the pointed byte, wash on its 8 neighbours and a faint cross on its row/column */
    function applyHover() {
      const hr = hov >> 3,
        hc = hov & 7;
      bytes.forEach((el, i) => {
        let cls = "bb";
        if (hov >= 0) {
          const r = i >> 3,
            c = i & 7;
          const d = Math.max(Math.abs(r - hr), Math.abs(c - hc));
          cls = d === 0 ? "bb hv" : d === 1 ? "bb nb" : r === hr || c === hc ? "bb xh" : "bb";
        }
        if (el._k !== cls) {
          el.className = cls;
          el._k = cls;
        }
      });
    }
    function readout(n) {
      if (!footR) return;
      let txt;
      if (hov < 0) txt = T("bench.foot", { n });
      else {
        const o = String(hov).padStart(2, "0"),
          h = hov < 32 ? "X" : "Y";
        txt = mode === "key" ? T("bench.hoverKey", { o, h, v: pub.slice(hov * 2, hov * 2 + 2) }) : T("bench.hoverMasked", { o, h });
      }
      if (footR.textContent !== txt) footR.textContent = txt;
    }
    function setHover(i) {
      if (i === hov) return;
      hov = i;
      applyHover();
      const s = registry.get("bench");
      if (s) safeRender(s, s.lastT || 0);
    }

    function setState(m) {
      if (!m || m.idle) {
        mode = "idle";
        pub = "";
      } else if (m.reading) {
        mode = "reading";
        pub = "";
      } else if (m.proof && m.proof.pub) {
        mode = "key";
        pub = m.proof.pub;
      } else {
        mode = "nokey";
        pub = "";
      }
      resolveAt = performance.now();
      paint();
      const s = registry.get("bench");
      if (s) {
        s.t0 = performance.now();
        safeRender(s, 0);
      }
      kick();
    }

    function paint() {
      const m = PAGE.current;
      frameEl.classList.toggle("is-key", mode === "key");
      frameEl.classList.toggle("is-idle", mode === "idle" || mode === "reading");
      if (stateEl)
        stateEl.textContent =
          mode === "idle"
            ? T("bench.masked")
            : mode === "reading"
              ? T("bench.reading")
              : mode === "key"
                ? m && m.sim
                  ? T("bench.sample")
                  : T("bench.live", { addr: short(m && m.address) })
                : m && m.kind === "contract"
                  ? T("bench.contract")
                  : m && m.kind === "clean"
                    ? T("bench.clean")
                    : T("bench.notDrawn");
      if (btn) {
        const showBtn = (mode === "idle" || mode === "reading") && !isStill();
        btn.hidden = !showBtn;
        btn.setAttribute("aria-pressed", String(paused));
        btn.textContent = T(paused ? "bench.resume" : "bench.pause");
      }
      if (srEl) srEl.textContent = mode === "key" ? T("bench.sr", { x: pub.slice(0, 8), y: pub.slice(64, 72) }) : "";
    }

    function render(t) {
      if (mode === "key") {
        const p = isStill() ? 1 : clamp01((performance.now() - resolveAt) / 900);
        let resolved = 0;
        for (let i = 0; i < 128; i++) {
          const r = i >> 4,
            c = i & 15;
          const on = wave(c, r, 16, 8) <= p * 1.02;
          const want = on ? pub[i] : "·";
          const cls = on ? (r < 4 ? "kx" : "ky") + ((r << 3) + (c >> 1) === hov ? " kh" : "") : "s1";
          if (on) resolved++;
          if (cells[i]._c !== want) {
            cells[i].textContent = want;
            cells[i]._c = want;
          }
          if (cells[i]._k !== cls) {
            cells[i].className = cls;
            cells[i]._k = cls;
          }
        }
        colHeads.forEach((h, b) => (h.className = hov >= 0 && (hov & 7) === b ? "bc on" : "bc"));
        offs.forEach((o, r) => (o.className = hov >= 0 && hov >> 3 === r ? "bo on" : "bo"));
        readout(resolved);
        return;
      }
      const LIFTB = { s0: "s2", s1: "s3", s2: "s3", s3: "s4", s4: "s4" };
      // masked: a slow diagonal sweep brightens dots and the byte indices it passes
      const period = 4600;
      const ph = isStill() || paused ? -1 : (t % period) / 3400;
      for (let i = 0; i < 128; i++) {
        const r = i >> 4,
          c = i & 15;
        let cls = "s1";
        if (ph >= 0 && ph <= 1) {
          const d = Math.abs((c / 15) * 0.8 + (r / 7) * 0.2 - (ph * 1.3 - 0.15));
          cls = d < 0.04 ? "s4" : d < 0.1 ? "s3" : d < 0.18 ? "s2" : "s1";
        }
        if (mode === "nokey") cls = "s0";
        if (hov >= 0) {
          const d = Math.max(Math.abs(r - (hov >> 3)), Math.abs((c >> 1) - (hov & 7)));
          if (d === 0) cls = "s4";
          else if (d === 1) cls = LIFTB[cls];
        }
        if (cells[i]._c !== "·") {
          cells[i].textContent = "·";
          cells[i]._c = "·";
        }
        if (cells[i]._k !== cls) {
          cells[i].className = cls;
          cells[i]._k = cls;
        }
      }
      const at = ph >= 0 && ph <= 1 ? ph * 1.3 - 0.15 : -9;
      colHeads.forEach((h, b) => {
        const on = (hov >= 0 && (hov & 7) === b) || Math.abs(((b * 2 + 0.5) / 15) * 0.8 - at) < 0.09;
        const cls = on ? "bc on" : "bc";
        if (h.className !== cls) h.className = cls;
      });
      offs.forEach((o, r) => {
        const on = (hov >= 0 && hov >> 3 === r) || (at > 0.05 && at < 0.95 && Math.abs((r / 7) * 0.2 + 0.4 - at) < 0.12);
        const cls = on ? "bo on" : "bo";
        if (o.className !== cls) o.className = cls;
      });
      readout(0);
    }

    register("bench", frameEl, 0, render, {
      loop: true,
      active: () => !paused && (mode === "idle" || mode === "reading" || (mode === "key" && performance.now() - resolveAt < 1000)),
    });

    if (btn)
      btn.addEventListener("click", () => {
        paused = !paused;
        paint();
        const s = registry.get("bench");
        if (s) safeRender(s, s.lastT || 0);
        kick();
      });

    // pointer: mouse hover reads a byte; a tap (touch/pen) pins one; tapping outside the bench clears it
    const byteAt = (e) => {
      const el = e.target && e.target.closest ? e.target.closest(".bb") : null;
      return el && frameEl.contains(el) ? +el.dataset.b : -1;
    };
    frameEl.addEventListener("pointermove", (e) => {
      if (e.pointerType === "mouse") setHover(byteAt(e));
    });
    frameEl.addEventListener("pointerleave", (e) => {
      if (e.pointerType === "mouse") setHover(-1);
    });
    frameEl.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse") setHover(byteAt(e));
    });
    document.addEventListener("pointerdown", (e) => {
      if (hov >= 0 && e.pointerType !== "mouse" && !frameEl.contains(e.target)) setHover(-1);
    });

    window.addEventListener("reveald:model", (ev) => setState(ev.detail));
    window.addEventListener("reveald:motion", () => {
      paint();
      const s = registry.get("bench");
      if (s) safeRender(s, s.lastT || 0);
    });
    window.addEventListener("reveald:lang", () => {
      paint();
      const s = registry.get("bench");
      if (s) safeRender(s, s.lastT || 0);
    });
    setState(PAGE.current);
  })();

  /* =====================================================================
     SCENE · 7-CHAIN REACH STRIP
     ===================================================================== */
  (function initChainStrip() {
    const host = byId("chainStrip");
    const tag = byId("chainBandTag");
    if (!host) return;
    const chains = (PAGE.config && PAGE.config.chains) || [];
    const cells = chains.map((c) => {
      const box = document.createElement("div");
      box.className = "chain-cell";
      box.innerHTML = `<div class="chain-cell-top"><span class="chain-cell-name">${esc(c.name)}</span><span class="chain-dot">·</span></div><span class="chain-cell-val"></span><span class="chain-cell-role"></span>`;
      host.appendChild(box);
      return { box, c, name: c.name, dot: box.querySelector(".chain-dot"), val: box.querySelector(".chain-cell-val"), role: box.querySelector(".chain-cell-role") };
    });
    let curNonces = null;
    let curState = "idle";

    function applyModel(m) {
      if (!m || m.idle) {
        curNonces = null;
        curState = "idle";
        if (tag) {
          tag.textContent = T("cb.idle");
          tag.classList.remove("is-live");
        }
      } else if (m.reading) {
        curNonces = null;
        curState = "reading";
        if (tag) {
          tag.textContent = T("cb.reading");
          tag.classList.add("is-live");
        }
      } else {
        curNonces = Array.isArray(m.nonces) ? m.nonces : null;
        curState = m.sim ? "sim" : "live";
        if (tag) {
          tag.textContent = m.sim ? T("cb.sim", { date: window.REVEALD_SAMPLE ? window.REVEALD_SAMPLE.snapshot : "" }) : T("cb.live", { addr: short(m.address), date: m.readDate || "" });
          tag.classList.toggle("is-live", !m.sim);
        }
      }
      rearm("chain-strip");
    }

    register("chain-strip", host, 650, (t) => {
      cells.forEach((cell, i) => {
        cell.role.textContent = T(cell.c.recover ? "cb.roleKey" : "cb.roleNonce");
        if (t < i * 75) return;
        if (curState === "idle") {
          cell.box.className = "chain-cell";
          cell.dot.textContent = "·";
          cell.val.textContent = T("cb.await");
          return;
        }
        if (curState === "reading") {
          cell.box.className = "chain-cell";
          cell.dot.textContent = "…";
          cell.val.textContent = T("cb.checking");
          return;
        }
        const entry = curNonces && curNonces.find((x) => x.name === cell.name);
        if (!entry || entry.n === null) {
          cell.box.className = "chain-cell";
          cell.dot.textContent = "×";
          cell.val.textContent = T("w.notReached");
        } else if (entry.n > 0) {
          cell.box.className = "chain-cell signed";
          cell.dot.textContent = "●";
          cell.val.textContent = T("cb.sent", { n: fmtInt(entry.n) });
        } else {
          cell.box.className = "chain-cell clean";
          cell.dot.textContent = "○";
          cell.val.textContent = T("cb.sent", { n: 0 });
        }
      });
    });
    window.addEventListener("reveald:model", (ev) => applyModel(ev.detail));
    window.addEventListener("reveald:lang", () => applyModel(PAGE.current));
    applyModel(PAGE.current);
  })();

  /* =====================================================================
     SCENE · #proof sticky 4-step scrub (masked until a scan has a proof)
     ===================================================================== */
  (function initProofScrub() {
    const band = byId("proof");
    const canvas = byId("proofCanvas");
    const stepItems = Array.from(document.querySelectorAll("#proofSteps .proof-step"));
    const titleEl = byId("proofStepTitle"),
      metaEl = byId("proofStepMeta"),
      tagEl = byId("proofStepTag"),
      srcEl = byId("proofSourceTag");
    if (!band || !canvas || stepItems.length < 4) return;
    let activeIdx = -1;
    let lastLocal = -1;

    function masked(stepIdx) {
      const m = activeModel();
      const why = !m ? T("pf.maskedWhy") : m.kind === "clean" ? T("pf.cleanWhy") : m.kind === "contract" ? T("pf.contractWhy") : T("pf.noProofWhy");
      const counts = [128, 128, 64, 100];
      const cells = Array.from({ length: counts[stepIdx] }, () => `<span class="m">·</span>`).join("");
      canvas.innerHTML =
        `<p class="pv-title">${T("pf.maskedT")}</p>` +
        `<div class="pv-hex${stepIdx === 2 ? " h64" : ""}">${cells}</div>` +
        `<div class="pv-mask"><p>${why}</p>${m ? "" : `<button class="btn btn-line" type="button" data-fill-sample>${T("btn.fillSample")}</button>`}</div>`;
    }

    function renderProofStage(stepIdx, localP) {
      const m = activeModel();
      const titles = [T("pf.t1"), T("pf.t2"), T("pf.t3"), T("pf.t4")];
      if (titleEl) titleEl.textContent = titles[stepIdx];
      if (tagEl) tagEl.textContent = T("pf.step", { n: stepIdx + 1 });
      if (srcEl) {
        srcEl.textContent = srcText(m);
        srcEl.classList.toggle("is-live", !!(m && !m.sim));
      }
      if (!m || !m.proof) {
        if (metaEl) metaEl.textContent = m ? short(m.address) : T("pf.await");
        masked(stepIdx);
        return;
      }
      const P = m.proof;
      const addr = hexOf(m.address);
      const tx = m.proofTx || { hash: "", block: 0 };
      const sc = m.score || { total: 0, parts: [0, 0, 0, 0, 0] };
      if (metaEl) metaEl.textContent = `tx ${short(tx.hash)} · ${T("w.block")} ${fmtInt(tx.block)}`;
      const p = isStill() ? 1 : clamp01(localP);

      if (stepIdx === 0) {
        const shown = Math.max(16, Math.round(128 * Math.min(1, p * 1.25)));
        const cells = Array.from({ length: 128 }, (_, i) => (i < shown ? `<span class="sig">${P.sig[i]}</span>` : `<span class="m">·</span>`)).join("");
        canvas.innerHTML =
          `<p class="pv-title">${T("pf.sigT")}</p><div class="pv-hex">${cells}</div>` +
          `<dl class="pv-reg"><div><dt>r</dt><dd>0x${P.sig.slice(0, 16)}…</dd></div><div><dt>s</dt><dd>0x${P.sig.slice(64, 80)}…</dd></div><div><dt>${T("w.block")}</dt><dd>${fmtInt(tx.block)}</dd></div></dl>`;
      } else if (stepIdx === 1) {
        const flipped = Math.round(128 * Math.min(1, p * 1.2));
        const activeRow = Math.min(3, Math.floor((flipped / 128) * 4));
        const cells = Array.from({ length: 128 }, (_, i) => {
          const row = Math.floor(i / 32);
          if (i < flipped) return `<span class="${row === activeRow && p < 0.95 ? "xwire" : "key"}">${P.pub[i]}</span>`;
          return `<span class="sig">${P.sig[i]}</span>`;
        }).join("");
        canvas.innerHTML =
          `<p class="pv-title">${T("pf.keyT")}</p><div class="pv-hex">${cells}</div>` +
          `<div class="pv-dots-row"><canvas class="dots pv-dots" id="pvDots" aria-hidden="true"></canvas><dl class="pv-reg pv-reg-col"><div><dt>X</dt><dd>0x${P.pub.slice(0, 14)}…</dd></div><div><dt>Y</dt><dd>0x${P.pub.slice(64, 78)}…</dd></div><div><dt>${T("pf.resolved")}</dt><dd>${flipped} / 128 hex</dd></div></dl></div>`;
        drawPortrait(byId("pvDots"), P.pub, clamp01(p * 1.2), false);
      } else if (stepIdx === 2) {
        const hShown = Math.round(64 * Math.min(1, p * 1.5));
        const mShown = Math.round(40 * clamp01((p - 0.32) / 0.62));
        const hCells = Array.from({ length: 64 }, (_, i) => (i < hShown ? `<span class="${i >= 24 ? "tail" : ""}">${P.keyHash[i]}</span>` : `<span class="m">·</span>`)).join("");
        const aCells = Array.from({ length: 40 }, (_, i) => `<span class="${i < mShown && P.derived[i] === addr[i] ? "hit" : ""}">${addr[i]}</span>`).join("");
        const dCells = Array.from({ length: 40 }, (_, i) => {
          const hit = i < mShown && P.derived[i] === addr[i];
          return `<span class="${hit ? "hit" : "m"}">${i < mShown ? P.derived[i] : "·"}</span>`;
        }).join("");
        canvas.innerHTML =
          `<p class="pv-title">${T("pf.hashT")}</p><div class="pv-hex h64">${hCells}</div>` +
          `<p class="pv-title">${T("pf.matchT", { n: mShown })}</p><div class="pv-hex a40">${aCells}</div><div class="pv-hex a40">${dCells}</div>`;
      } else {
        const [p0, p1, p2, p3, p4] = sc.parts;
        const bar = Array.from({ length: 100 }, (_, i) => `<i class="${i < p0 ? "p0" : i < p0 + p1 ? "p1" : i < p0 + p1 + p2 ? "p2" : i < p0 + p1 + p2 + p3 ? "p3" : ""}"></i>`).join("");
        canvas.innerHTML =
          `<p class="pv-title">${T("pf.scoreT")}</p><p class="pv-eq">${p0} + ${p1} + ${p2} + ${p3} + ${p4} = ${sc.total} / 100</p>` +
          `<div class="score-bar pv-bar">${bar}</div>` +
          `<p class="pv-formula">${T("pf.formula", { m: P.matches ? "40/40" : "×", b: p1, c: p2, d: p3, e: p4 })}</p>`;
      }
    }

    function setStepState(idx, localP) {
      const q = Math.round(localP * 16) / 16;
      if (idx === activeIdx && q === lastLocal) return;
      activeIdx = idx;
      lastLocal = q;
      stepItems.forEach((li, i) => {
        const on = i === idx;
        li.classList.toggle("on", on);
        li.style.setProperty("--p", i < idx ? "1" : on ? String(clamp01(localP)) : "0");
        const b = li.querySelector("button");
        if (b) b.setAttribute("aria-pressed", String(on));
      });
      renderProofStage(idx, localP);
    }

    let scrollPending = false;
    function onScroll() {
      scrollPending = false;
      if (window.innerWidth <= 900) return;
      const rect = band.getBoundingClientRect();
      const span = Math.max(1, band.offsetHeight - window.innerHeight);
      const prog = clamp01(-rect.top / span);
      const scaled = prog * 4;
      const idx = Math.min(3, Math.floor(scaled));
      setStepState(idx, idx === 3 && prog >= 0.99 ? 1 : scaled - idx);
    }
    window.addEventListener(
      "scroll",
      () => {
        if (!scrollPending) {
          scrollPending = true;
          requestAnimationFrame(onScroll);
        }
      },
      { passive: true }
    );
    stepItems.forEach((li, i) => {
      const btn = li.querySelector("button");
      if (!btn) return;
      btn.addEventListener("click", () => {
        if (window.innerWidth <= 900 || isStill()) {
          activeIdx = -1;
          setStepState(i, 1);
          return;
        }
        const top = band.getBoundingClientRect().top + window.scrollY;
        const span = Math.max(1, band.offsetHeight - window.innerHeight);
        window.scrollTo({ top: top + ((i + 0.55) / 4) * span, behavior: "smooth" });
      });
    });
    const refresh = () => {
      const idx = activeIdx < 0 ? 0 : activeIdx;
      const lp = lastLocal < 0 ? 1 : lastLocal;
      activeIdx = -1;
      setStepState(idx, lp);
    };
    window.addEventListener("reveald:model", refresh);
    window.addEventListener("reveald:lang", refresh);
    window.addEventListener("reveald:motion", () => {
      const idx = activeIdx < 0 ? 0 : activeIdx;
      activeIdx = -1;
      setStepState(idx, 1);
    });
    setStepState(0, 1);
  })();

  /* =====================================================================
     EXHIBITS · shared header (source, address, tx, read date)
     ===================================================================== */
  function paintExSource() {
    const m = activeModel();
    const set = (id, v) => {
      const e = byId(id);
      if (e) e.textContent = v;
    };
    set("exSource", srcText(m));
    const s = byId("exSource");
    if (s) s.classList.toggle("is-live", !!(m && !m.sim));
    set("exAddr", m ? m.address : "·");
    set("exTx", m && m.proofTx ? short(m.proofTx.hash) + " · " + T("w.block") + " " + fmtInt(m.proofTx.block) : "·");
    set("exRead", m ? m.readDate || "" : "·");
    const fb = byId("exFillBox");
    if (fb) fb.hidden = !!m;
    document.querySelectorAll(".xb-st:not(.xb-rule)").forEach((e) => {
      e.textContent = stateWord(m);
      e.classList.toggle("on", !!m);
    });
  }

  /* DOM writes only when the text actually changes: keeps exhibit frames to canvas work */
  const setDl = (id, rows) => {
    const dl = byId(id);
    if (!dl) return;
    const html = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("");
    if (dl._h !== html) {
      dl.innerHTML = html;
      dl._h = html;
    }
  };
  const setTxt = (id, v) => {
    const e = byId(id);
    if (e && e._t !== v) {
      e.textContent = v;
      e._t = v;
    }
  };

  /* E.01 KEY PORTRAIT */
  (function () {
    const host = byId("xbPortrait"),
      cv = byId("cvPortrait");
    if (!host || !cv) return;
    register("ex-portrait", host, 1500, (t) => {
      const m = activeModel();
      const pub = m && m.proof ? m.proof.pub : "";
      if (!pub) {
        drawPortrait(cv, "", 1, true, isStill() ? null : clamp01(t / 1500));
        setTxt("chipPortrait", T("ex1.chip", { n: 0 }));
        setDl("dlPortrait", [
          [T("ex1.x"), "·"],
          [T("ex1.y"), "·"],
          [T("ex1.why"), m ? (m.kind === "clean" ? T("pf.cleanWhy") : m.kind === "contract" ? T("pf.contractWhy") : T("pf.noProofWhy")) : T("ex.maskedWhy")],
        ]);
        return;
      }
      const p = isStill() ? 1 : clamp01(t / 1400);
      drawPortrait(cv, pub, p, false);
      let ones = 0;
      for (let i = 0; i < 512; i++) ones += bitOf(pub, i);
      setTxt("chipPortrait", T("ex1.chip", { n: ones }));
      setDl("dlPortrait", [
        [T("ex1.x"), `<span class="mono">0x${pub.slice(0, 16)}…</span>`],
        [T("ex1.y"), `<span class="mono">0x${pub.slice(64, 80)}…</span>`],
        [T("ex1.from"), `<span class="mono">tx ${short(m.proofTx ? m.proofTx.hash : "")}</span>`],
      ]);
    });
    inspector(cv, "ex-portrait", () => 32, () => 17, (c, r) => {
      const m = activeModel();
      const pub = m && m.proof ? m.proof.pub : "";
      if (!pub || r === 8 || c < 0 || c > 31 || r < 0 || r > 16) return null;
      const bi = (r > 8 ? r - 1 : r) * 32 + c;
      const byte = bi >> 3;
      return T("tip.portrait", { half: byte < 32 ? "X" : "Y", byte: String(byte).padStart(2, "0"), hex: pub.slice(byte * 2, byte * 2 + 2), bit: 7 - (bi & 7), v: bitOf(pub, bi) });
    });
  })();

  /* E.02 MATCH TAIL */
  (function () {
    const host = byId("xbMatch"),
      cvH = byId("cvHash"),
      cvA = byId("cvAddr");
    if (!host || !cvH || !cvA) return;
    register("ex-match", host, 1800, (t) => {
      const m = activeModel();
      const P = m && m.proof;
      const sw = isStill() ? null : clamp01(t / 1600);
      if (!P) {
        paintGrid(cvH, 64, 4, (c, r) => (sw == null ? 1 : sweepLevel(c / 64, r / 4, sw)), 0.6);
        paintGrid(cvA, 64, 4, (c, r) => (c < 24 ? -1 : sw == null ? 1 : sweepLevel(c / 64, r / 4, sw)), 0.6);
        setTxt("chipMatch", T("ex2.chip", { n: 0 }));
        setDl("dlMatch", [
          ["keccak-256", "·"],
          [T("ex2.addr"), "·"],
          [T("ex2.result"), T("ex.maskedWhy")],
        ]);
        return;
      }
      const addr = hexOf(m.address);
      const hP = clamp01(t / 900);
      const aP = clamp01((t - 700) / 1000);
      let hits = 0;
      for (let i = 0; i < 40; i++) if (P.derived[i] === addr[i]) hits++;
      const colLv = (hex, j, bit, on) => {
        if (j < 24) return bit ? 3 : 1;
        const k = j - 24;
        const hit = on && P.derived[k] === addr[k];
        return hit ? (bit ? 6 : 7) : bit ? 5 : 1;
      };
      const hov = lensOf.get(cvH) || lensOf.get(cvA);
      const lens = hov ? { c: hov.c, r: -1, rad: 0, ry: 0 } : null;
      paintGrid(cvH, 64, 4, (c, r) => (c / 64 > hP ? 1 : colLv(P.keyHash, c, bitOf(P.keyHash, c * 4 + r), (c - 24) / 40 < aP)), 0.6, { lens });
      paintGrid(cvA, 64, 4, (c, r) => {
        if (c < 24) return -1;
        if ((c - 24) / 40 > aP) return 1;
        return colLv(addr, c, bitOf(addr, (c - 24) * 4 + r), true);
      }, 0.6, { lens });
      const shownHits = Math.round(hits * aP);
      setTxt("chipMatch", T("ex2.chip", { n: shownHits }));
      setDl("dlMatch", [
        ["keccak-256", `<span class="mono">0x${P.keyHash.slice(0, 10)}…${P.keyHash.slice(-8)}</span>`],
        [T("ex2.addr"), `<span class="mono">${short(m.address)}</span>`],
        [T("ex2.result"), aP >= 1 ? (P.matches ? T("ex2.yes") : T("ex2.no")) : "…"],
      ]);
    });
    const describeCol = (c) => {
      const m = activeModel();
      const P = m && m.proof;
      if (!P || c < 0 || c > 63) return null;
      const h = P.keyHash[c];
      if (c < 24) return { text: T("tip.hashHead", { n: c + 1, h }), lens: { c, r: -1 } };
      const a = hexOf(m.address)[c - 24];
      return { text: T(P.derived[c - 24] === a ? "tip.colMatch" : "tip.colMiss", { n: c + 1, k: c - 23, h, a }), lens: { c, r: -1 } };
    };
    inspector(cvH, "ex-match", () => 64, () => 4, (c) => describeCol(c));
    inspector(cvA, "ex-match", () => 64, () => 4, (c) => describeCol(c));
  })();

  /* E.03 EXPOSURE TIMELINE: 1 dot = 1 month */
  (function () {
    const host = byId("xbTime"),
      cv = byId("cvTime"),
      yearsEl = byId("tlYears");
    if (!host || !cv) return;
    let lastKey = "";
    register("ex-time", host, 1500, (t) => {
      const m = activeModel();
      const since = m && m.since && m.since.ts ? m.since : null;
      const endTs = m && (m.readTs || (m.scanData && m.scanData.readAt ? Date.parse(m.scanData.readAt) / 1000 : 0));
      if (!since || !endTs) {
        const rows = 10;
        const key = "masked";
        if (lastKey !== key && yearsEl) {
          yearsEl.innerHTML = Array.from({ length: rows }, () => `<span>····</span>`).join("");
          yearsEl.style.setProperty("--rows", rows);
          lastKey = key;
        }
        const sw = isStill() ? null : clamp01(t / 1500);
        paintGrid(cv, 12, rows, (c, r) => (sw == null ? 1 : sweepLevel(c / 12, r / rows, sw)), 0.56);
        setTxt("chipTime", T("ex3.chip", { n: 0 }));
        setDl("dlTime", [
          [T("ex3.first"), "·"],
          [T("f.days"), "·"],
          [T("ex3.points"), m ? T("ex3.undated") : T("ex.maskedWhy")],
        ]);
        return;
      }
      const s = new Date(since.ts * 1000),
        e = new Date(endTs * 1000);
      const y0 = s.getUTCFullYear(),
        y1 = e.getUTCFullYear();
      const rows = Math.max(1, y1 - y0 + 1);
      const m0 = s.getUTCMonth(),
        mEnd = (y1 - y0) * 12 + e.getUTCMonth() - m0;
      const key = y0 + "-" + y1;
      if (lastKey !== key && yearsEl) {
        yearsEl.innerHTML = Array.from({ length: rows }, (_, i) => `<span>${y0 + i}</span>`).join("");
        yearsEl.style.setProperty("--rows", rows);
        lastKey = key;
      }
      const months = mEnd + 1;
      const shown = Math.round(months * clamp01(t / 1300));
      paintGrid(cv, 12, rows, (c, r) => {
        const k = r * 12 + c - m0;
        if (k < 0 || k > mEnd) return 0;
        if (k >= shown) return 1;
        return k < 60 ? 5 : 3;
      }, 0.56, { lens: lensOf.get(cv) ? Object.assign({ rad: 0 }, lensOf.get(cv)) : null });
      const days = m.days != null ? m.days : Math.max(0, Math.floor((endTs - since.ts) / 86400));
      const pts = m.score ? m.score.parts[2] : 0;
      setTxt("chipTime", T("ex3.chip", { n: fmtInt(Math.min(shown, months)) }));
      setDl("dlTime", [
        [T("ex3.first"), `${since.atLeast ? T("since.atLeast") + " " : ""}${fmtDate(since.ts)} <span class="mono">· ${T("w.block")} ${fmtInt(since.block)}</span>`],
        [T("f.days"), fmtInt(days)],
        [T("ex3.points"), `<span class="mono">${pts} / 15</span>`],
      ]);
    });
    inspector(cv, "ex-time", () => 12, () => {
      const y = yearsEl ? yearsEl.children.length : 10;
      return Math.max(1, y);
    }, (c, r) => {
      const m = activeModel();
      const since = m && m.since && m.since.ts ? m.since : null;
      if (!since || !m.readTs || c < 0 || c > 11) return null;
      const s = new Date(since.ts * 1000);
      const e = new Date(m.readTs * 1000);
      const k = r * 12 + c - s.getUTCMonth();
      const mEnd = (e.getUTCFullYear() - s.getUTCFullYear()) * 12 + e.getUTCMonth() - s.getUTCMonth();
      if (k < 0 || k > mEnd) return null;
      const ym = `${s.getUTCFullYear() + r}-${String(c + 1).padStart(2, "0")}`;
      return T(k < 60 ? "tip.monthPts" : "tip.monthCap", { ym, n: k + 1 });
    });
  })();

  /* E.04 SCORE RING */
  (function () {
    const host = byId("xbRing"),
      cv = byId("cvRing"),
      nEl = byId("ringN");
    if (!host || !cv) return;
    register("ex-ring", host, 1200, (t) => {
      const m = activeModel();
      const sc = m && m.score;
      if (!sc) {
        drawRing(cv, null, 1, true, isStill() ? null : clamp01(t / 1200));
        if (nEl) nEl.textContent = m ? "—" : "··";
        setTxt("chipRing", m ? T("ex4.notScored") : "· + · + · + · + · = ·");
        setDl("dlRing", [[T("ex4.status"), m ? T("ex4.notScoredWhy") : T("ex.maskedWhy")]]);
        return;
      }
      const p = clamp01(t / 1000);
      drawRing(cv, sc.parts, p * (sc.total / 100) + (sc.total ? 0 : 1), false);
      if (nEl) nEl.textContent = String(sc.total);
      const [a, b, c, d, e] = sc.parts;
      setTxt("chipRing", `${a} + ${b} + ${c} + ${d} + ${e} = ${sc.total}`);
      setDl("dlRing", [
        [T("ex4.key"), `<span class="mono"><i class="lg lg5"></i>${a} / 40</span>`],
        [T("ex4.value"), `<span class="mono"><i class="lg lg4"></i>${b} / 25</span>`],
        [T("ex4.time"), `<span class="mono"><i class="lg lg3"></i>${c} / 15</span>`],
        [T("ex4.reach"), `<span class="mono"><i class="lg lg8"></i>${d} / 10</span>`],
        [T("ex4.controls"), `<span class="mono"><i class="lg lg2"></i>${e} / 10 · ${T("w.notChecked")}</span>`],
      ]);
    });
    inspector(cv, "ex-ring", () => 1, () => 1, (c, r, fx, fy) => {
      const m = activeModel();
      const sc = m && m.score;
      if (!sc) return null;
      const dx = fx - 0.5,
        dy = fy - 0.5;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.36 || dist > 0.5) return null;
      let a = Math.atan2(dy, dx) + Math.PI / 2;
      if (a < 0) a += Math.PI * 2;
      const i = Math.round((a / (Math.PI * 2)) * 100) % 100;
      const names = ["ex4.key", "ex4.value", "ex4.time", "ex4.reach", "ex4.controls"];
      let acc = 0,
        part = -1;
      for (let j = 0; j < 5; j++) {
        acc += sc.parts[j];
        if (i < acc) {
          part = j;
          break;
        }
      }
      return { text: part < 0 ? T("tip.pointEmpty", { n: i + 1, t: sc.total }) : T("tip.point", { n: i + 1, part: T(names[part]) }), lens: { i } };
    });
    window.addEventListener("reveald:score", (ev) => {
      const m = ev.detail;
      drawRing(byId("cvRingMini"), m && m.score ? m.score.parts : null, 1, !(m && m.score));
    });
    window.addEventListener("reveald:model", (ev) => {
      const m = ev.detail;
      if (!m || !m.score || m.idle || m.reading) drawRing(byId("cvRingMini"), null, 1, true);
    });
    drawRing(byId("cvRingMini"), null, 1, true);
  })();

  /* E.05 REACH: 7 chains, dots on a log scale beside the exact count */
  (function () {
    const host = byId("xbReach"),
      list = byId("rcList");
    if (!host || !list) return;
    const chains = (PAGE.config && PAGE.config.chains) || [];
    const rows = chains.map((c) => {
      const li = document.createElement("li");
      li.innerHTML = `<span class="rc-name">${esc(c.name)}</span><span class="rc-role"></span><span class="rc-dots">${"<i></i>".repeat(12)}</span><span class="rc-n">·</span>`;
      list.appendChild(li);
      return { c, li, role: li.querySelector(".rc-role"), dots: Array.from(li.querySelectorAll(".rc-dots i")), n: li.querySelector(".rc-n") };
    });
    register("ex-reach", host, 1300, (t) => {
      const m = activeModel();
      const nonces = m && Array.isArray(m.nonces) ? m.nonces : null;
      let signed = 0;
      rows.forEach((row, i) => {
        const roleTxt = T(row.c.recover ? "ex5.key" : "ex5.nonce");
        if (row.role.textContent !== roleTxt) row.role.textContent = roleTxt;
        const entry = nonces && nonces.find((x) => x.name === row.c.name);
        const p = clamp01((t - i * 110) / 520);
        if (!nonces) {
          const sw = isStill() ? -1 : clamp01(t / 1300);
          row.dots.forEach((d, j) => {
            const dd = Math.abs((j / 12) * 0.86 + (i / 7) * 0.14 - (sw * 1.35 - 0.18));
            d.className = sw >= 0 && dd < 0.05 ? "s3" : sw >= 0 && dd < 0.12 ? "s2" : "";
          });
          row.n.textContent = "·";
          row.li.className = "";
          return;
        }
        if (!entry || entry.n === null) {
          row.dots.forEach((d) => (d.className = "x"));
          row.n.textContent = T("w.notReached");
          row.li.className = "rc-miss";
          return;
        }
        if (entry.n > 0) signed++;
        const lit = entry.n > 0 ? Math.max(1, Math.round(12 * Math.min(1, Math.log10(entry.n + 1) / 4))) : 0;
        const show = Math.round(lit * p);
        row.dots.forEach((d, j) => {
          const c = j < show ? "on" : "";
          if (d.className !== c) d.className = c;
        });
        const nTxt = fmtInt(entry.n);
        if (row.n.textContent !== nTxt) row.n.textContent = nTxt;
        const lc = entry.n > 0 ? "rc-on" : "";
        if (row.li.className !== lc) row.li.className = lc;
      });
      const reached = nonces ? nonces.filter((x) => x.n !== null).length : 0;
      setTxt("chipReach", nonces ? T("ex5.chip", { n: signed, of: reached }) : T("ex5.chip", { n: 0, of: 7 }));
      setDl("dlReach", [
        [T("ex5.points"), m && m.score ? `<span class="mono">${m.score.parts[3]} / 10</span>` : "·"],
        [T("ex5.rule"), T("ex5.ruleD")],
      ]);
    });
  })();

  /* E.06 FIRST-BLOCK BISECT (block numbers from the scan; target never amber) */
  /* One bisect plan for the log (E.06 text) and the claw scene: 24 slots stand for the chain from
     block 0 to "latest"; each step probes the middle slot and keeps the half that holds the target. */
  const BS_N = 24;
  function bisectPlan(m) {
    const target = m && m.since && m.since.block ? m.since.block : m && m.proofTx && m.proofTx.block ? m.proofTx.block : 0;
    if (!target) return null;
    const chain = m && m.since && m.since.chain ? m.since.chain : "Ethereum";
    const latest = Math.max(target + 1000000, 21500000);
    const N = BS_N;
    const targetPos = Math.max(1, Math.min(N - 2, Math.round((target / latest) * (N - 1))));
    const steps = [];
    let lo = 0,
      hi = N - 1;
    while (hi - lo > 1 && steps.length < 5) {
      const mid = Math.floor((lo + hi) / 2);
      const hasSig = mid >= targetPos;
      steps.push({ mid, hasSig, lo, hi });
      if (hasSig) hi = mid;
      else lo = mid;
    }
    const blockAt = (slot, i) => (i === steps.length - 1 ? target : Math.round((slot / (N - 1)) * latest));
    return { target, chain, latest, N, targetPos, steps, blockAt };
  }

  (function () {
    const host = byId("xbBisect"),
      log = byId("bsLog");
    if (!host || !log) return;
    register("ex-bisect", host, 1900, (t) => {
      const m = activeModel();
      const plan = bisectPlan(m);
      if (!plan) {
        const h = `<li><span class="d">${T("ex6.await")}</span></li>`;
        if (log._h !== h) {
          log.innerHTML = h;
          log._h = h;
        }
        setTxt("chipBisect", T("w.block") + " ·");
        return;
      }
      const { target, chain, latest, N, steps } = plan;
      const stepDur = 1800 / (steps.length + 1);
      const si = Math.min(steps.length, Math.floor(t / stepDur));
      let L = 0,
        R = N - 1;
      for (let i = 0; i < si; i++) {
        if (steps[i].hasSig) R = steps[i].mid;
        else L = steps[i].mid;
      }
      const done = si >= steps.length;
      const bLo = Math.round((L / (N - 1)) * latest);
      const bHi = done ? target : Math.round((R / (N - 1)) * latest);
      const lines = [`<li><span class="d">${esc(chain)}</span> [${fmtInt(bLo)} .. ${fmtInt(bHi)}]</li>`];
      const showLogs = Math.min(si + 1, steps.length);
      for (let i = Math.max(0, showLogs - 2); i < showLogs; i++) {
        const s = steps[i];
        const bMid = i === steps.length - 1 ? target : Math.round((s.mid / (N - 1)) * latest);
        lines.push(`<li><span class="d">${T("ex6.probe")}</span> ${fmtInt(bMid)} → ${s.hasSig ? `<b>nonce &gt; 0</b>` : `<span class="d">nonce = 0</span>`}</li>`);
      }
      if (done) lines.push(`<li><b>${T("ex6.found", { block: fmtInt(target) })}</b></li>`);
      const logHtml = lines.join("");
      if (log._h !== logHtml) {
        log.innerHTML = logHtml;
        log._h = logHtml;
      }
      setTxt("chipBisect", `${T("w.block")} ${fmtInt(target)} · ${chain}`);
    });
  })();

  /* =====================================================================
     OBJECT SCENES (owner, 5 Dec: "RunMoth object scenes, our concept"). RunMoth's exhibit grammar,
     REVEALD's mechanism: every moving part is a step the scanner really takes, driven by the scan.
     - render language: voxel cubes (top / front / side faces) in graphite tones, sprite-cached
     - amber only on a vault pin whose address character the key's hash matched
     - loop while on screen; each has its own Pause; one meaningful final frame when still
     - before a scan: masked motion only (wheel turns, claw idles), no numbers
     ===================================================================== */
  const VOX = {
    faint: ["#2a2c31", "#212327", "#1c1d21"],
    dim: ["#41444a", "#313439", "#27292e"],
    mid: ["#71757d", "#575a61", "#44474d"],
    lit: ["#b4b8bf", "#8f939b", "#70747c"],
    ink: ["#f1f2f3", "#c8cbd0", "#9a9ea6"],
    amber: ["#ffc469", "#ffa62b", "#b5701a"],
  };
  const voxCache = new Map();
  function voxSprite(s, tone, dpr) {
    const k = s + "|" + tone + "|" + dpr;
    let c = voxCache.get(k);
    if (c) return c;
    const d = Math.max(1, Math.round(s * 0.38));
    c = document.createElement("canvas");
    c.width = Math.ceil((s + d) * dpr);
    c.height = Math.ceil((s + d) * dpr);
    const x = c.getContext("2d");
    x.scale(dpr, dpr);
    const [top, front, side] = VOX[tone];
    x.fillStyle = front;
    x.fillRect(0, d, s, s);
    x.fillStyle = top;
    x.beginPath();
    x.moveTo(0, d);
    x.lineTo(d, 0);
    x.lineTo(s + d, 0);
    x.lineTo(s, d);
    x.closePath();
    x.fill();
    x.fillStyle = side;
    x.beginPath();
    x.moveTo(s, d);
    x.lineTo(s + d, 0);
    x.lineTo(s + d, s);
    x.lineTo(s, s + d);
    x.closePath();
    x.fill();
    c._s = s + d;
    c._d = d;
    voxCache.set(k, c);
    // 7 scenes x ~5 sizes x 6 tones fit comfortably; a smaller cap made visible scenes evict each other
    if (voxCache.size > 640) voxCache.delete(voxCache.keys().next().value);
    return c;
  }
  /* one cube, front face centred on (x, y) */
  function vox(ctx, x, y, s, tone, dpr) {
    s = Math.max(2, Math.round(s));
    const sp = voxSprite(s, tone, dpr);
    ctx.drawImage(sp, x - s / 2, y - s / 2 - sp._d, sp._s, sp._s);
  }
  function fitObj(cv) {
    const w = cv.clientWidth || 300,
      h = cv.clientHeight || 220;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv._w !== w || cv._h !== h || cv._dpr !== dpr) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      cv._w = w;
      cv._h = h;
      cv._dpr = dpr;
    }
    const ctx = cv.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx, w, h, dpr };
  }
  const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
  const setCap = (el, v) => {
    if (el && el._t !== v) {
      el.textContent = v;
      el._t = v;
    }
  };
  function dottedFloor(ctx, x0, x1, y) {
    ctx.fillStyle = "#34373d";
    for (let x = x0; x < x1; x += 4) ctx.fillRect(x, y, 1.6, 1.6);
    ctx.fillStyle = "#25272c";
    for (let x = x0 + 2; x < x1; x += 8) ctx.fillRect(x, y + 4, 1.4, 1.4);
  }

  /* per-scene Pause (visible on every looping scene; hidden when motion is still) */
  const objPaused = new Set();
  function wirePause(id) {
    const btn = document.querySelector(`[data-pause="${id}"]`);
    if (!btn) return;
    const paint = () => {
      const p = objPaused.has(id);
      btn.textContent = T(p ? "obj.play" : "obj.pause");
      btn.setAttribute("aria-pressed", String(p));
      btn.hidden = isStill();
    };
    btn.addEventListener("click", () => {
      const s = registry.get(id);
      if (objPaused.has(id)) {
        objPaused.delete(id);
        if (s) s.t0 = performance.now() - (s.lastT || 0); // resume where it stopped
      } else objPaused.add(id);
      paint();
      if (s) safeRender(s, s.lastT || 0);
      kick();
    });
    window.addEventListener("reveald:lang", paint);
    window.addEventListener("reveald:motion", paint);
    paint();
  }
  function restartOnScan(id) {
    window.addEventListener("reveald:model", () => {
      const s = registry.get(id);
      if (!s) return;
      s.t0 = performance.now();
      safeRender(s, 0);
      kick();
    });
    window.addEventListener("reveald:lang", () => {
      const s = registry.get(id);
      if (s) safeRender(s, s.lastT || 0);
    });
  }

  /* E.02 OBJECT · THE VAULT
     40 pins around the door = the 40 characters of the pasted address. Each cycle the wheel turns one
     notch per pin; a pin lights amber only if that character of keccak-256(X‖Y)'s tail equals the
     address character. All 40 agree: the door swings open on the rebuilt key. Otherwise it stays shut. */
  (function initVault() {
    const host = byId("objVault"),
      cv = byId("cvVault"),
      cap = byId("capVault");
    if (!host || !cv) return;
    const ID = "obj-vault";
    const CYCLE = 9400;
    let plateKey = "",
      plateCv = null;
    function plate(R, s, dpr) {
      const k = R + "|" + s + "|" + dpr;
      if (plateKey === k) return plateCv;
      plateKey = k;
      const size = Math.ceil(R * 2 + s * 3);
      const c = document.createElement("canvas");
      c.width = Math.ceil(size * dpr);
      c.height = Math.ceil(size * dpr);
      const x = c.getContext("2d");
      x.scale(dpr, dpr);
      const o = size / 2;
      x.fillStyle = "#17181b"; // solid door: the interior never shows through the plate
      x.beginPath();
      x.arc(o, o, R - s * 0.3, 0, Math.PI * 2);
      x.fill();
      for (let yy = -R; yy <= R; yy += 4)
        for (let xx = -R; xx <= R; xx += 4) {
          const d = Math.hypot(xx, yy);
          if (d > R - s * 0.6) continue;
          x.fillStyle = d > R * 0.72 ? "#303338" : "#24262b";
          x.fillRect(o + xx - 0.8, o + yy - 0.8, 1.6, 1.6);
        }
      const ring = (r, tone, ss) => {
        const n = Math.max(12, Math.round((2 * Math.PI * r) / (ss * 1.12)));
        const pts = [];
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          pts.push([o + Math.cos(a) * r, o + Math.sin(a) * r]);
        }
        pts.sort((p, q) => p[1] - q[1]).forEach(([px, py]) => vox(x, px, py, ss, tone, dpr));
      };
      ring(R - s * 0.5, "mid", s);
      ring(R * 0.74, "dim", Math.max(3, Math.round(s * 0.62)));
      c._o = o;
      plateCv = c;
      return c;
    }

    register(ID, host, 0, (t) => {
      const { ctx, w, h, dpr } = fitObj(cv);
      const m = activeModel();
      const P = m && m.proof;
      const still = isStill();
      const s = Math.max(4, Math.round(Math.min(w / 52, h / 30)));
      const R = Math.round(Math.min(h * 0.3, w * 0.2));
      const cx = Math.round(w * 0.5),
        cy = Math.round(h * 0.49);
      const half = Math.round(R + s * 3.3);

      dottedFloor(ctx, cx - half - 60, cx + half + 60, cy + half + s * 1.6);

      // the safe body: a square frame of cubes, back rows first
      const stepB = s * 1.08;
      const nB = Math.max(4, Math.round((half * 2) / stepB));
      for (let j = 0; j <= nB; j++) {
        const y = cy - half + (j / nB) * half * 2;
        if (j === 0 || j === nB) for (let i = 0; i <= nB; i++) vox(ctx, cx - half + (i / nB) * half * 2, y, s, "dim", dpr);
        else {
          vox(ctx, cx - half, y, s, "dim", dpr);
          vox(ctx, cx + half, y, s, "dim", dpr);
        }
      }
      // feet
      vox(ctx, cx - half + s, cy + half + s * 1.1, s, "faint", dpr);
      vox(ctx, cx + half - s, cy + half + s * 1.1, s, "faint", dpr);

      // state for this frame
      let match = null,
        setN = 0,
        hits = 0,
        all = false,
        open = 0,
        wheelA;
      if (P) {
        const addr = hexOf(m.address);
        match = [];
        for (let i = 0; i < 40; i++) match.push(P.derived[i] === addr[i]);
        all = match.every(Boolean);
        const tc = still ? CYCLE * 0.7 : t % CYCLE;
        setN = still ? 40 : tc < 600 ? 0 : Math.min(40, Math.floor((tc - 600) / 100) + 1);
        if (all) {
          if (still) open = 1;
          else if (tc < 4800) open = 0;
          else if (tc < 5800) open = ease((tc - 4800) / 1000);
          else if (tc < 8400) open = 1;
          else if (tc < 9200) open = 1 - ease((tc - 8400) / 800);
        }
        for (let i = 0; i < setN; i++) if (match[i]) hits++;
        wheelA = setN * ((Math.PI * 2) / 40) + (still ? 0 : tc < 600 ? tc * 0.0012 : 0);
      } else wheelA = still ? 0.35 : t * 0.0008;

      // interior (behind the door): the rebuilt key, drawn in cubes, ink (never amber)
      if (open > 0) {
        ctx.fillStyle = "#0c0d0f";
        ctx.beginPath();
        ctx.arc(cx, cy, R - s * 0.4, 0, Math.PI * 2);
        ctx.fill();
        const ks = Math.max(3, Math.round(s * 0.72));
        const bowX = cx - R * 0.42;
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * Math.PI * 2;
          vox(ctx, bowX + Math.cos(a) * R * 0.2, cy + Math.sin(a) * R * 0.2, ks, "lit", dpr);
        }
        for (let x = bowX + R * 0.24; x <= cx + R * 0.5; x += ks * 1.05) vox(ctx, x, cy, ks, "ink", dpr);
        const pub = P.pub;
        for (let i = 0; i < 5; i++) {
          const hgt = 1 + (parseInt(pub.slice(i * 2, i * 2 + 2), 16) % 3);
          const x = cx + R * 0.05 + i * ks * 1.6;
          for (let k = 1; k <= hgt; k++) vox(ctx, x, cy + k * ks * 1.05, ks, "ink", dpr);
        }
      }

      // the door: plate + wheel, swinging on its left hinge
      const sx = 1 - 0.86 * open;
      const hx = cx - R;
      ctx.save();
      ctx.translate(hx, 0);
      ctx.scale(sx, 1);
      ctx.translate(-hx, 0);
      const pl = plate(R, s, dpr);
      ctx.drawImage(pl, cx - pl._o, cy - pl._o, pl._o * 2, pl._o * 2);
      const spokes = [];
      for (let k = 0; k < 6; k++) {
        const a = wheelA + (k * Math.PI) / 3;
        for (let j = 1; j <= 4; j++) {
          const r = R * (0.12 + j * 0.13);
          spokes.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r, j === 4 ? "lit" : "mid", j === 4 ? s : Math.max(3, s * 0.8)]);
        }
      }
      spokes.sort((p, q) => p[1] - q[1]).forEach(([x, y, tone, ss]) => vox(ctx, x, y, ss, tone, dpr));
      vox(ctx, cx, cy, s * 1.5, "lit", dpr);
      ctx.restore();

      // 40 pins on the frame ring, clockwise from the top; amber = this character matched
      const Rp = R + s * 1.85;
      const sweep = !P && !still ? (t * 0.00035) % 1 : -9;
      const pins = [];
      for (let i = 0; i < 40; i++) {
        const a = -Math.PI / 2 + (i / 40) * Math.PI * 2;
        let tone = "dim";
        if (P) tone = i < setN ? (match[i] ? "amber" : "faint") : "dim";
        else {
          const d = Math.min(Math.abs(i / 40 - sweep), 1 - Math.abs(i / 40 - sweep));
          tone = d < 0.02 ? "lit" : d < 0.06 ? "mid" : "dim";
        }
        pins.push([cx + Math.cos(a) * Rp, cy + Math.sin(a) * Rp, tone]);
      }
      pins.sort((p, q) => p[1] - q[1]).forEach(([x, y, tone]) => vox(ctx, x, y, Math.max(3, s * 0.78), tone, dpr));

      if (!P) setCap(cap, T("vault.masked"));
      else if (setN < 40) setCap(cap, T("vault.set", { n: hits, k: setN }));
      else setCap(cap, all ? T("vault.open") : T("vault.shut", { n: hits }));
    }, { loop: true, active: () => !objPaused.has(ID) });
    wirePause(ID);
    restartOnScan(ID);
  })();

  /* E.06 OBJECT · THE CLAW
     24 cubes = the chain from block 0 to "latest". The claw goes to the middle of the open range, dips,
     reads the nonce there (lit = above zero, dim = zero), keeps the half that holds the first signature,
     and repeats; then lifts the first signed block. Same plan and block numbers as the log below. */
  (function initClaw() {
    const host = byId("objClaw"),
      cv = byId("cvClaw"),
      cap = byId("capClaw");
    if (!host || !cv) return;
    const ID = "obj-claw";
    let segsFor = null,
      segs = null,
      total = 0;
    function timeline(plan, slotX, mid0) {
      const out = [];
      let px = mid0;
      plan.steps.forEach((st, i) => {
        out.push({ k: "move", d: 520, from: px, to: slotX(st.mid), i });
        px = slotX(st.mid);
        out.push({ k: "down", d: 320, i });
        out.push({ k: "probe", d: 300, i });
        out.push({ k: "up", d: 320, i });
      });
      const tx = slotX(plan.targetPos);
      out.push({ k: "move", d: 520, from: px, to: tx, i: -1 });
      out.push({ k: "down", d: 320, i: -1 });
      out.push({ k: "grip", d: 240, i: -1 });
      out.push({ k: "lift", d: 650, i: -1 });
      out.push({ k: "hold", d: 1600, i: -1 });
      out.push({ k: "drop", d: 520, i: -1 });
      out.push({ k: "reset", d: 600, from: tx, to: mid0, i: -1 });
      let at = 0;
      out.forEach((g) => {
        g.at = at;
        at += g.d;
      });
      return { out, total: at };
    }

    register(ID, host, 0, (t) => {
      const { ctx, w, h, dpr } = fitObj(cv);
      const m = activeModel();
      const plan = bisectPlan(m);
      const still = isStill();
      const N = BS_N;
      const padX = Math.max(26, w * 0.05);
      const step = (w - padX * 2) / N;
      const cs = Math.max(5, Math.round(Math.min(step * 0.74, 22)));
      const floorY = h - 46;
      const railY = 26;
      const cubeY = floorY - cs / 2; // bottom cube of each 2-cube block stack
      const topY = cubeY - cs * 1.04; // top cube of the stack
      const restY = railY + cs * 2.8;
      const downY = topY - cs * 1.2; // at the bottom of a dip the held cube sits exactly on its stack
      const slotX = (i) => padX + step * (i + 0.5);
      const mid0 = w / 2;

      // cabinet: two posts and the rail, back first
      const ps = Math.max(4, Math.round(cs * 0.6));
      for (let y = railY; y <= floorY; y += ps * 1.1) {
        vox(ctx, padX * 0.45, y, ps, "faint", dpr);
        vox(ctx, w - padX * 0.45, y, ps, "faint", dpr);
      }
      for (let x = padX * 0.45; x <= w - padX * 0.45; x += ps * 1.06) vox(ctx, x, railY, ps, "dim", dpr);
      dottedFloor(ctx, padX * 0.3, w - padX * 0.3, floorY + cs * 0.75);

      const tones = new Array(N).fill("faint");
      let clawX = mid0,
        clawY = restY,
        grip = 0,
        held = -1,
        label = null;
      if (!plan) {
        const ph = still ? 0.5 : Math.sin(t * 0.0007) * 0.5 + 0.5;
        clawX = slotX(0) + ph * (slotX(N - 1) - slotX(0));
        const near = Math.round((clawX - padX) / step - 0.5);
        for (let i = 0; i < N; i++) tones[i] = i === near ? "dim" : "faint";
        setCap(cap, T("claw.masked"));
      } else {
        if (segsFor !== plan.target + "|" + w) {
          const tl = timeline(plan, slotX, mid0);
          segs = tl.out;
          total = tl.total;
          segsFor = plan.target + "|" + w;
        }
        const tc = still ? segs.find((g) => g.k === "hold").at + 10 : t % (total + 300);
        let g = segs[segs.length - 1],
          u = 1;
        for (const sg of segs)
          if (tc < sg.at + sg.d) {
            g = sg;
            u = clamp01((tc - sg.at) / sg.d);
            break;
          }
        // how many probes have been read so far
        let done = 0;
        for (const sg of segs) if (sg.k === "probe" && tc >= sg.at + sg.d) done++;
        let L = 0,
          Rr = N - 1;
        const marks = new Array(N).fill(0);
        marks[0] = -1;
        marks[N - 1] = 1;
        for (let i = 0; i < done; i++) {
          const st = plan.steps[i];
          marks[st.mid] = st.hasSig ? 1 : -1;
          if (st.hasSig) Rr = st.mid;
          else L = st.mid;
        }
        const found = g.i === -1 && ["grip", "lift", "hold", "drop"].includes(g.k);
        for (let i = 0; i < N; i++) {
          let tone = i >= L && i <= Rr ? "mid" : "faint";
          if (marks[i] === -1) tone = "dim";
          if (marks[i] === 1) tone = "lit";
          tones[i] = tone;
        }
        // claw position
        const lastX = (() => {
          let x = mid0;
          for (const sg of segs) {
            if (sg.at > tc) break;
            if (sg.k === "move" || sg.k === "reset") x = sg.at + sg.d <= tc ? sg.to : sg.from + (sg.to - sg.from) * ease(u);
          }
          return x;
        })();
        clawX = lastX;
        if (g.k === "down") clawY = restY + (downY - restY) * ease(u);
        else if (g.k === "probe" || g.k === "grip") clawY = downY;
        else if (g.k === "up") clawY = downY + (restY - downY) * ease(u);
        else if (g.k === "lift") clawY = downY + (restY - downY) * ease(u);
        else if (g.k === "drop") clawY = restY + (downY - restY) * ease(u);
        else clawY = restY;
        grip = g.k === "grip" ? u : g.k === "lift" || g.k === "hold" ? 1 : g.k === "drop" ? 1 - (u > 0.85 ? (u - 0.85) / 0.15 : 0) : 0;
        if (found && g.k !== "grip") held = plan.targetPos;
        if (found) tones[plan.targetPos] = "ink";
        // the probed cube flashes while the claw reads it
        if (g.k === "probe" && g.i >= 0) tones[plan.steps[g.i].mid] = plan.steps[g.i].hasSig ? "ink" : "mid";
        // caption + the block number under the probe
        if (g.i >= 0) {
          const st = plan.steps[g.i];
          const b = plan.blockAt(st.mid, g.i);
          const read = g.k === "probe" || g.k === "up";
          setCap(cap, read ? T("claw.probe", { b: fmtInt(b), r: st.hasSig ? "nonce > 0" : "nonce = 0" }) : T("claw.go", { b: fmtInt(b) }));
          label = { x: slotX(st.mid), text: fmtInt(b) };
        } else if (found || g.k === "drop") {
          setCap(cap, T("claw.found", { b: fmtInt(plan.target), c: plan.chain }));
          label = { x: slotX(plan.targetPos), text: fmtInt(plan.target) };
        } else setCap(cap, T("claw.go", { b: fmtInt(plan.target) }));
      }

      // the blocks: each slot is a 2-cube stack (the lifted one is the top cube); out-of-range stacks stay dark
      for (let i = 0; i < N; i++) {
        vox(ctx, slotX(i), cubeY, cs, tones[i] === "faint" ? "faint" : "dim", dpr);
        if (i !== held) vox(ctx, slotX(i), topY, cs, tones[i], dpr);
      }
      if (label) {
        ctx.font = `400 10.5px "Martian Mono", ui-monospace, monospace`;
        ctx.textAlign = "center";
        ctx.fillStyle = "#b4b8bf";
        const lx = Math.max(padX + 34, Math.min(w - padX - 34, label.x));
        ctx.fillText(label.text, lx, floorY + cs * 0.75 + 22);
      }
      // carriage on the rail, dotted cable, claw head + two jaws
      const cps = Math.max(5, Math.round(cs * 0.75));
      for (let k = -1; k <= 1; k++) vox(ctx, clawX + k * cps, railY + cps * 0.15, cps, "lit", dpr);
      ctx.fillStyle = "#787c84";
      for (let y = railY + cps; y < clawY - cs * 0.9; y += 4) ctx.fillRect(clawX - 0.8, y, 1.6, 2.2);
      const hs = Math.max(5, Math.round(cs * 0.9));
      vox(ctx, clawX - hs * 0.55, clawY - cs * 0.45, hs, "lit", dpr);
      vox(ctx, clawX + hs * 0.55, clawY - cs * 0.45, hs, "lit", dpr);
      const js = Math.max(4, Math.round(cs * 0.6));
      const spread = cs * (1.15 - 0.5 * grip);
      for (const sgn of [-1, 1]) {
        vox(ctx, clawX + sgn * spread, clawY + cs * 0.35, js, "mid", dpr);
        vox(ctx, clawX + sgn * (spread - js * 0.55 * grip - js * 0.2), clawY + cs * 0.35 + js * 1.05, js, "mid", dpr);
      }
      if (held >= 0) vox(ctx, clawX, clawY + cs * 1.2, cs, "ink", dpr);
    }, { loop: true, active: () => !objPaused.has(ID) });
    wirePause(ID);
    restartOnScan(ID);
  })();

  const monoFont = (px) => `400 ${px}px "Martian Mono", ui-monospace, monospace`;
  const CHAIN_SHORT = { Ethereum: "ETH", "Robinhood Chain": "RH", Elysium: "ELY", "Arbitrum One": "ARB", Base: "BASE", "OP Mainnet": "OP", Polygon: "POL" };

  /* E.01 OBJECT · THE KEY CUTTER
     A blank key slides onto the bench; the cutter stops over each of 16 tooth slots and cuts it to a
     depth of 1 + (byte % 5) cubes, using bytes 00-15 of X; the cut key slides out. Masked: the blank
     passes uncut while the disc idles. */
  (function initCutter() {
    const host = byId("objCutter"),
      cv = byId("cvCutter"),
      cap = byId("capCutter");
    if (!host || !cv) return;
    const ID = "obj-cutter";
    const IN = 1000,
      CUT = 230,
      HOLD = 1800,
      OUT = 900,
      GAP = 350;
    const TOTAL = IN + CUT * 16 + HOLD + OUT + GAP;
    register(ID, host, 0, (t) => {
      const { ctx, w, h, dpr } = fitObj(cv);
      const m = activeModel();
      const pub = m && m.proof ? m.proof.pub : "";
      const still = isStill();
      const kc = Math.max(4, Math.round(Math.min(w / 44, h / 19)));
      const keyW = 34 * kc;
      const shaftY = Math.round(h * 0.36);
      const benchY = Math.round(shaftY + 8.2 * kc);
      const restX = Math.round((w - keyW) / 2);
      const tc = still ? IN + CUT * 16 + 10 : t % TOTAL;
      const endCut = IN + CUT * 16;
      let kx;
      if (tc < IN) kx = -keyW - 10 + (restX + keyW + 10) * ease(tc / IN);
      else if (tc < endCut + HOLD) kx = restX;
      else if (tc < endCut + HOLD + OUT) kx = restX + (w + 10 - restX) * ease((tc - endCut - HOLD) / OUT);
      else kx = w + 20;
      const cutN = !pub ? 0 : still ? 16 : Math.max(0, Math.min(16, Math.floor((tc - IN) / CUT)));
      const cutting = pub && !still && tc >= IN && tc < endCut ? Math.floor((tc - IN) / CUT) : -1;

      // the bench: a row of cubes under the key's path
      for (let x = w * 0.08; x <= w * 0.92; x += kc * 1.06) vox(ctx, x, benchY, kc, "faint", dpr);
      dottedFloor(ctx, 8, w - 8, benchY + kc * 1.1);

      // the key: bow ring, two-row shaft, 16 tooth columns under the shaft
      const toothX = (i) => kx + 10 * kc + i * 1.45 * kc;
      const depthOf = (i) => 1 + (parseInt(pub.slice(i * 2, i * 2 + 2), 16) % 5);
      const bowX = kx + 4 * kc,
        bowY = shaftY + kc * 0.5;
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        vox(ctx, bowX + Math.cos(a) * kc * 3.1, bowY + Math.sin(a) * kc * 3.1, kc, pub ? "lit" : "mid", dpr);
      }
      for (let x = kx + 7.4 * kc; x <= kx + keyW; x += kc * 1.04) {
        vox(ctx, x, shaftY, kc, pub ? "lit" : "mid", dpr);
        vox(ctx, x, shaftY + kc * 1.04, kc, pub ? "mid" : "dim", dpr);
      }
      for (let i = 0; i < 16; i++) {
        const cut = i < cutN;
        const d = cut ? depthOf(i) : 5;
        for (let k = 0; k < d; k++) vox(ctx, toothX(i), shaftY + kc * (2.1 + k * 1.04), kc, cut ? "ink" : "dim", dpr);
      }

      // the cutter: arm from the top rail, a disc of cubes turning at the tooth being cut
      let cx = restX + keyW / 2;
      if (cutting >= 0) cx = toothX(cutting);
      else if (pub && tc < IN) cx = restX + 10 * kc;
      else if (pub && tc >= endCut) cx = restX + keyW + kc * 2;
      else if (!pub) cx = restX + keyW / 2 + Math.sin(t * 0.0012) * keyW * 0.3;
      const discY = shaftY + kc * 2.6 + (cutting >= 0 ? depthOf(cutting) * kc * 1.04 : -kc * 4.5);
      for (let x = w * 0.06; x <= w * 0.94; x += kc * 1.06) vox(ctx, x, kc * 1.4, kc * 0.8, "dim", dpr);
      ctx.fillStyle = "#5d6168";
      for (let y = kc * 2.4; y < discY - kc * 2; y += 4) ctx.fillRect(cx - 0.8, y, 1.6, 2.2);
      const spin = still ? 0 : t * 0.012;
      for (let i = 0; i < 8; i++) {
        const a = spin + (i / 8) * Math.PI * 2;
        vox(ctx, cx + Math.cos(a) * kc * 1.4, discY - kc * 1.6 + Math.sin(a) * kc * 1.4, Math.max(3, kc * 0.7), "lit", dpr);
      }
      if (cutting >= 0) {
        // a few chips thrown off the cut
        const u = ((tc - IN) % CUT) / CUT;
        for (let k = 0; k < 3; k++) vox(ctx, cx + kc * (1 + k) * u * 2, discY + kc * (0.5 + k * 0.6) * u * 2, Math.max(2, kc * 0.4), "mid", dpr);
      }

      if (!pub) setCap(cap, m ? T("cut.nokey") : T("cut.masked"));
      else if (cutting >= 0) {
        const o = String(cutting).padStart(2, "0");
        setCap(cap, T("cut.tooth", { i: cutting + 1, o, v: pub.slice(cutting * 2, cutting * 2 + 2), d: depthOf(cutting) }));
      } else setCap(cap, T("cut.done"));
    }, { loop: true, active: () => !objPaused.has(ID) });
    wirePause(ID);
    restartOnScan(ID);
  })();

  /* E.03 OBJECT · THE HOURGLASS
     1 grain = 1 month from the first signed transaction to the scan (1 grain = n months only when the
     span is over 12 years, and the caption says so). Grains settle 12 to a row: one row per year.
     Grains past month 60 are dimmer: still exposed, but the time points are capped there. */
  function monthsOf(m) {
    const since = m && m.since && m.since.ts ? m.since : null;
    const endTs = m && (m.readTs || (m.scanData && m.scanData.readAt ? Date.parse(m.scanData.readAt) / 1000 : 0));
    if (!since || !endTs) return null;
    const s = new Date(since.ts * 1000),
      e = new Date(endTs * 1000);
    return { months: (e.getUTCFullYear() - s.getUTCFullYear()) * 12 + e.getUTCMonth() - s.getUTCMonth() + 1, y0: s.getUTCFullYear() };
  }
  (function initGlass() {
    const host = byId("objGlass"),
      cv = byId("cvGlass"),
      cap = byId("capGlass");
    if (!host || !cv) return;
    const ID = "obj-glass";
    register(ID, host, 0, (t) => {
      const { ctx, w, h, dpr } = fitObj(cv);
      const m = activeModel();
      const mo = monthsOf(m);
      const still = isStill();
      const cols = 12;
      const topY = 16,
        baseY = h - 22;
      const neckY = Math.round((topY + baseY) / 2);
      const g = Math.max(3, Math.floor(Math.min((w * 0.56) / (cols * 1.12), (baseY - neckY - 10) / (12 * 1.12))));
      const step = g * 1.12;
      const cx = Math.round(w / 2);
      const halfW = (cols / 2) * step + step;

      // frame: two plates and two posts; the glass is a dotted outline narrowing to the neck
      for (let x = cx - halfW - step; x <= cx + halfW + step; x += step) {
        vox(ctx, x, topY, g, "dim", dpr);
        vox(ctx, x, baseY, g, "dim", dpr);
      }
      for (let y = topY + step; y < baseY; y += step) {
        vox(ctx, cx - halfW - step, y, Math.max(3, g * 0.8), "faint", dpr);
        vox(ctx, cx + halfW + step, y, Math.max(3, g * 0.8), "faint", dpr);
      }
      ctx.fillStyle = "#3a3d43";
      const glassLine = (x0, y0, x1, y1) => {
        const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 4);
        for (let i = 0; i <= n; i++) ctx.fillRect(x0 + ((x1 - x0) * i) / n - 0.8, y0 + ((y1 - y0) * i) / n - 0.8, 1.6, 1.6);
      };
      for (const sx of [-1, 1]) {
        glassLine(cx + sx * halfW, topY + step, cx + sx * halfW, neckY - step * 3);
        glassLine(cx + sx * halfW, neckY - step * 3, cx + sx * step * 0.8, neckY);
        glassLine(cx + sx * step * 0.8, neckY, cx + sx * halfW, neckY + step * 3);
        glassLine(cx + sx * halfW, neckY + step * 3, cx + sx * halfW, baseY - step);
      }

      if (!mo) {
        setCap(cap, m ? T("glass.undated") : T("glass.masked"));
        return;
      }
      const per = Math.max(1, Math.ceil(mo.months / 144));
      const n = Math.ceil(mo.months / per);
      const FILL = Math.min(4800, Math.max(1600, n * 34)),
        HOLD = 2400,
        RESET = 600;
      const tc = still ? FILL + 10 : t % (FILL + HOLD + RESET);
      const flow = tc >= FILL ? n : (tc / FILL) * n;
      const fallen = Math.floor(flow);
      const fade = tc > FILL + HOLD ? Math.max(0, 1 - (tc - FILL - HOLD) / RESET) : 1;
      const slot = (k) => [cx + ((k % cols) - (cols - 1) / 2) * step, baseY - step * (1.15 + Math.floor(k / cols))];
      ctx.globalAlpha = fade;
      // settled grains: 12 per row, oldest at the bottom; amber never (time is not a match)
      for (let k = 0; k < fallen && k < n; k++) {
        const [x, y] = slot(k);
        vox(ctx, x, y, g, k * per < 60 ? "lit" : "mid", dpr);
      }
      // what is still above the neck, piled into the funnel
      let left = n - Math.min(n, fallen + (tc < FILL ? 1 : 0));
      for (let r = 0; left > 0 && r < 24; r++) {
        const wr = Math.min(cols, 2 + 2 * r);
        const take = Math.min(wr, left);
        for (let c = 0; c < take; c++) vox(ctx, cx + (c - (take - 1) / 2) * step, neckY - step * (1.4 + r), g, "mid", dpr);
        left -= take;
      }
      // the grain in the neck, falling to its slot
      if (tc < FILL && fallen < n) {
        const u = flow - fallen;
        const [x, y] = slot(fallen);
        vox(ctx, cx + (x - cx) * ease(u), neckY + (y - neckY) * u * u, g, "ink", dpr);
      }
      ctx.globalAlpha = 1;
      const shown = Math.min(mo.months, Math.max(0, Math.min(n, fallen)) * per);
      setCap(cap, T(per > 1 ? "glass.nPer" : "glass.n", { n: fmtInt(shown), y: mo.y0, p: per }));
    }, { loop: true, active: () => !objPaused.has(ID) });
    wirePause(ID);
    restartOnScan(ID);
  })();

  /* E.04 OBJECT · THE METER
     100 tick cubes on a half dial = 100 points. Each cycle the needle swings up to the printed score
     and the ticks behind it light part by part (key, value, time, reach, controls). The caption prints
     the exact sum the whole time; only the needle moves. */
  (function initMeter() {
    const host = byId("objMeter"),
      cv = byId("cvMeter"),
      cap = byId("capMeter");
    if (!host || !cv) return;
    const ID = "obj-meter";
    const PART_TONE = ["ink", "lit", "mid", "lit", "mid"];
    const CYCLE = 7200;
    register(ID, host, 0, (t) => {
      const { ctx, w, h, dpr } = fitObj(cv);
      const m = activeModel();
      const sc = m && m.score;
      const still = isStill();
      const cx = w / 2,
        cy = h - 40;
      const R = Math.min(w * 0.4, h - 70);
      const s = Math.max(3, Math.round(R / 22));
      const angOf = (v) => Math.PI + (v / 100) * Math.PI;
      // the dial base
      for (let x = cx - R - s * 2; x <= cx + R + s * 2; x += s * 1.06) vox(ctx, x, cy + s * 2.2, s, "faint", dpr);
      let v = 0;
      const cum = [];
      if (sc) {
        let a = 0;
        sc.parts.forEach((p) => cum.push((a += p)));
        const tc = still ? CYCLE * 0.6 : t % CYCLE;
        if (still || tc > 2200) v = sc.total;
        else if (tc > 400) v = sc.total * ease((tc - 400) / 1800);
        if (!still && tc > 6400) v = sc.total * (1 - ease((tc - 6400) / 800));
      }
      const sweep = !sc && !still ? (t * 0.0004) % 1 : -9;
      const ticks = [];
      for (let i = 0; i < 100; i++) {
        const a = angOf(i + 0.5);
        let tone = "dim";
        if (sc) {
          if (i < v && i < sc.total) {
            let part = 0;
            while (part < 4 && i >= cum[part]) part++;
            tone = PART_TONE[part];
          } else tone = i < sc.total ? "dim" : "faint";
        } else if (Math.abs(i / 100 - sweep) < 0.03) tone = "mid";
        ticks.push([cx + Math.cos(a) * R, cy + Math.sin(a) * R, tone]);
      }
      ticks.sort((p, q) => p[1] - q[1]).forEach(([x, y, tone]) => vox(ctx, x, y, s, tone, dpr));
      // scale numbers (language-free)
      ctx.font = monoFont(10);
      ctx.fillStyle = "#787c84";
      ctx.textAlign = "center";
      ctx.fillText("0", cx - R, cy + s * 4.6);
      ctx.fillText("50", cx, cy - R - s * 1.8);
      ctx.fillText("100", cx + R, cy + s * 4.6);
      // needle: a line of cubes from the pivot toward the value
      const na = angOf(v);
      for (let r = s * 2; r < R * 0.82; r += s * 1.1) vox(ctx, cx + Math.cos(na) * r, cy + Math.sin(na) * r, Math.max(3, s * 0.8), sc ? "ink" : "mid", dpr);
      vox(ctx, cx, cy, s * 2, "lit", dpr);
      if (sc) {
        const [a, b, c, d, e] = sc.parts;
        setCap(cap, T("meter.sum", { a, b, c, d, e, t: sc.total }));
      } else setCap(cap, m ? T("meter.none") : T("meter.masked"));
    }, { loop: true, active: () => !objPaused.has(ID) });
    wirePause(ID);
    restartOnScan(ID);
  })();

  /* E.05 OBJECT · THE PIPES
     One public key at the top feeds a main pipe; each of the 7 chains hangs below it. Packets flow only
     down to chains where this key sent transactions, faster on a log scale of the count. The station
     height is the same log scale; the exact count is printed above it. Not reached: dark, marked x. */
  (function initPipes() {
    const host = byId("objPipes"),
      cv = byId("cvPipes"),
      cap = byId("capPipes");
    if (!host || !cv) return;
    const ID = "obj-pipes";
    const chains = (PAGE.config && PAGE.config.chains) || [];
    register(ID, host, 0, (t) => {
      const { ctx, w, h, dpr } = fitObj(cv);
      const m = activeModel();
      const nonces = m && Array.isArray(m.nonces) ? m.nonces : null;
      const still = isStill();
      const N = chains.length || 7;
      const pad = 18;
      const colW = (w - pad * 2) / N;
      const s = Math.max(4, Math.round(Math.min(colW * 0.3, 11)));
      const srcY = 22,
        mainY = 66,
        baseY = h - 44;
      const cx = w / 2;
      const sx = (i) => pad + colW * (i + 0.5);
      const ps = Math.max(3, Math.round(s * 0.7));
      // source: the public key, a small block of cubes
      for (let r = 0; r < 2; r++) for (let c = -1; c <= 1; c++) vox(ctx, cx + c * s * 1.05, srcY + r * s * 1.05, s, nonces ? "ink" : "mid", dpr);
      ctx.font = monoFont(9.5);
      ctx.textAlign = "left";
      ctx.fillStyle = "#787c84";
      ctx.fillText("Q", cx + s * 2.2, srcY + s * 0.6);
      // pipes: riser, main, drops
      const pipeTone = nonces ? "dim" : "faint";
      for (let y = srcY + s * 2.2; y < mainY; y += ps * 1.1) vox(ctx, cx, y, ps, pipeTone, dpr);
      for (let x = sx(0); x <= sx(N - 1); x += ps * 1.1) vox(ctx, x, mainY, ps, pipeTone, dpr);
      const info = chains.map((c, i) => {
        const e = nonces ? nonces.find((x) => x.name === c.name) : null;
        const n = e ? e.n : null;
        const lv = n > 0 ? Math.min(1, Math.log10(n + 1) / 4) : 0;
        return { c, i, n, lv, on: n > 0 };
      });
      info.forEach(({ i, on }) => {
        for (let y = mainY + ps * 1.1; y < baseY - s * 6.4; y += ps * 1.1) vox(ctx, sx(i), y, ps, on ? "dim" : "faint", dpr);
      });
      // stations: stack height on the log scale, count above, short name below
      let signed = 0,
        reached = 0;
      info.forEach(({ c, i, n, lv, on }) => {
        if (n !== null) reached++;
        if (on) signed++;
        const hgt = on ? 1 + Math.round(lv * 4) : 1;
        for (let k = 0; k < hgt; k++) vox(ctx, sx(i), baseY - k * s * 1.05, s, on ? (k === hgt - 1 ? "ink" : "lit") : nonces && n === null ? "faint" : "dim", dpr);
        ctx.textAlign = "center";
        ctx.font = monoFont(9.5);
        ctx.fillStyle = on ? "#e7e8ea" : "#5d6168";
        ctx.fillText(CHAIN_SHORT[c.name] || c.name.slice(0, 4), sx(i), baseY + s * 2.4);
        if (nonces) {
          ctx.fillStyle = on ? "#b4b8bf" : "#5d6168";
          ctx.fillText(n === null ? "×" : fmtInt(n), sx(i), baseY - hgt * s * 1.05 - s * 0.6);
        }
      });
      // packets: travel riser -> main -> drop, only toward chains with transactions
      const pathAt = (i, u) => {
        const a = mainY - (srcY + s * 2.2),
          b = Math.abs(sx(i) - cx),
          c = baseY - s * 6.4 - mainY;
        const L = a + b + c;
        let d = u * L;
        if (d < a) return [cx, srcY + s * 2.2 + d];
        d -= a;
        if (d < b) return [cx + Math.sign(sx(i) - cx) * d, mainY];
        d -= b;
        return [sx(i), mainY + d];
      };
      if (nonces) {
        info.forEach(({ i, lv, on }) => {
          if (!on) return;
          const rate = 0.18 + lv * 0.5; // cycles per second
          for (let k = 0; k < 3; k++) {
            const u = still ? (k + 0.5) / 3 : ((t / 1000) * rate + k / 3 + i * 0.13) % 1;
            const [x, y] = pathAt(i, u);
            vox(ctx, x, y, Math.max(3, Math.round(s * 0.8)), "ink", dpr);
          }
        });
        setCap(cap, T("pipes.n", { n: signed, of: reached }));
      } else {
        const u = still ? 0.5 : (Math.sin(t * 0.0008) + 1) / 2;
        vox(ctx, sx(0) + (sx(N - 1) - sx(0)) * u, mainY, ps, "mid", dpr);
        setCap(cap, T("pipes.masked"));
      }
    }, { loop: true, active: () => !objPaused.has(ID) });
    wirePause(ID);
    restartOnScan(ID);
  })();

  /* E.07 OBJECT · THE GATE
     The paste-only rule, acted out (a rule, not scan data, and labelled so): a public 0x address walks
     through the gate into REVEALD; a signature and a private key walk up and are turned back. */
  (function initGate() {
    const host = byId("objGate"),
      cv = byId("cvGate"),
      cap = byId("capGate");
    if (!host || !cv) return;
    const ID = "obj-gate";
    const ITEMS = ["addr", "sig", "addr", "key"];
    const EACH = 2800;
    register(ID, host, 0, (t) => {
      const { ctx, w, h, dpr } = fitObj(cv);
      const still = isStill();
      const s = Math.max(4, Math.round(Math.min(w / 48, h / 22)));
      const floorY = h - 34;
      const gx = Math.round(w * 0.52);
      const gateH = Math.min(h - 70, s * 12);
      // the gate: two pillars and a lintel; a dotted line marks the boundary through it
      for (let y = floorY; y >= floorY - gateH; y -= s * 1.05) {
        vox(ctx, gx - s * 3, y, s, "mid", dpr);
        vox(ctx, gx + s * 3, y, s, "mid", dpr);
      }
      for (let x = gx - s * 3; x <= gx + s * 3; x += s * 1.05) vox(ctx, x, floorY - gateH - s * 1.05, s, "lit", dpr);
      ctx.fillStyle = "#3a3d43";
      for (let y = 14; y < floorY + 10; y += 5) ctx.fillRect(gx - 0.7, y, 1.4, 2.5);
      dottedFloor(ctx, 8, w - 8, floorY + s);
      // REVEALD on the far side: a small block of cubes
      const rx = w - Math.max(40, w * 0.12);
      for (let r = 0; r < 3; r++) for (let c = -1; c <= 1; c++) vox(ctx, rx + c * s * 1.05, floorY - r * s * 1.05, s, "dim", dpr);
      ctx.font = monoFont(10);
      ctx.textAlign = "center";
      ctx.fillStyle = "#787c84";
      ctx.fillText(T("gate.you"), Math.max(30, w * 0.08), floorY - s * 4);
      ctx.fillText("REVEALD", rx, floorY - s * 4.2);

      const idx = still ? 0 : Math.floor(t / EACH) % ITEMS.length;
      const u = still ? 0.62 : (t % EACH) / EACH;
      const kind = ITEMS[idx];
      const pass = kind === "addr";
      const x0 = Math.max(30, w * 0.08),
        stopX = gx - s * 5.2;
      let x,
        y = floorY - s * 1.05,
        alpha = 1,
        bar = false;
      if (u < 0.42) x = x0 + (stopX - x0) * ease(u / 0.42);
      else if (pass) {
        x = stopX + (rx - s * 3 - stopX) * ease((u - 0.42) / 0.4);
        if (u > 0.82) alpha = Math.max(0, 1 - (u - 0.82) / 0.12);
      } else {
        // refused: the bar drops in the gate, the item is pushed back and fades
        bar = true;
        const k = (u - 0.42) / 0.58;
        x = stopX - s * 6 * ease(k);
        y -= Math.sin(Math.min(1, k * 2) * Math.PI) * s * 2;
        alpha = Math.max(0, 1 - k * 1.2);
      }
      if (bar) for (let yy = floorY - s * 1.05; yy >= floorY - gateH + s; yy -= s * 1.05) vox(ctx, gx, yy, Math.max(3, s * 0.8), "lit", dpr);
      ctx.globalAlpha = alpha;
      const tone = pass ? "ink" : "mid";
      for (let c = 0; c < 3; c++) vox(ctx, x + (c - 1) * s * 1.05, y, s, tone, dpr);
      vox(ctx, x, y - s * 1.05, s, tone, dpr);
      ctx.font = monoFont(10);
      ctx.textAlign = "center";
      ctx.fillStyle = pass ? "#e7e8ea" : "#9a9ea6";
      const label = T(kind === "addr" ? "gate.addr" : kind === "sig" ? "gate.sig" : "gate.key");
      ctx.fillText(label, x, y - s * 2.6);
      ctx.globalAlpha = 1;
      setCap(cap, pass ? T("gate.pass", { x: label }) : T("gate.refuse", { x: label }));
    }, { loop: true, active: () => !objPaused.has(ID) });
    wirePause(ID);
    window.addEventListener("reveald:lang", () => {
      const s = registry.get(ID);
      if (s) safeRender(s, s.lastT || 0);
    });
  })();

  /* E.07 + DOCS · PASTE-ONLY BOUNDARY (DOM sequence diagram, translatable) */
  function buildSeq(host) {
    if (!host) return null;
    host.innerHTML =
      `<div class="sq-heads"><span class="sq-h sq-you"></span><span class="sq-h"></span><span class="sq-h"></span></div>` +
      `<div class="sq-body"><div class="sq-wall"><span></span></div><ol class="sq-msgs"></ol></div>`;
    const heads = host.querySelectorAll(".sq-h");
    const wall = host.querySelector(".sq-wall span");
    const ol = host.querySelector(".sq-msgs");
    const MSG = [
      { a: 0, b: 1, k: "seq.m1" },
      { a: 1, b: 2, k: "seq.m2" },
      { a: 2, b: 1, k: "seq.m3" },
      { a: 1, b: 1, k: "seq.m4" },
      { a: 1, b: 1, k: "seq.m5", hl: true },
    ];
    const lis = MSG.map((msg) => {
      const li = document.createElement("li");
      li.className = "sq-m" + (msg.a === msg.b ? " self" : msg.b > msg.a ? " fwd" : " back") + (msg.hl ? " hl" : "");
      li.style.setProperty("--a", Math.min(msg.a, msg.b));
      li.style.setProperty("--b", Math.max(msg.a, msg.b));
      li.innerHTML = `<span class="sq-line"></span><span class="sq-txt"></span>`;
      ol.appendChild(li);
      return { li, txt: li.querySelector(".sq-txt"), k: msg.k };
    });
    return (t) => {
      heads[0].textContent = T("seq.you");
      heads[1].textContent = T("seq.browser");
      heads[2].textContent = T("seq.chain");
      wall.textContent = T("seq.wall");
      const shown = Math.ceil(clamp01(t / 1100) * lis.length);
      lis.forEach((x, i) => {
        x.txt.textContent = `${i + 1} · ${T(x.k)}`;
        x.li.classList.toggle("on", i < Math.max(1, shown));
      });
    };
  }
  (function () {
    const a = byId("seqMain");
    if (a) register("ex-boundary", byId("xbBoundary") || a, 1100, buildSeq(a));
    const b = byId("seqDocs");
    if (b) register("docs-boundary", byId("docsBoundary") || b, 1100, buildSeq(b));
  })();

  /* =====================================================================
     SCROLL REVEAL: the page resolves as it is read.
     - section titles are read by a dotted scan line (left to right)
     - panels draw their top rule, then rise in order; grid cells resolve one after another
     - footer wordmark letters stand up one by one
     Hidden states exist only while html.rv-on (motion allowed and JS running).
     ===================================================================== */
  (function initReveal() {
    const root = document.documentElement;
    const groups = [
      [".h-sec, .proof-h, .doc-sec h2, .foot-stmt, .limits-lead .h-sec", "rv-scan"],
      [".band-head .idx-chip, .band-sub, .ex-src, .board-cap, .limits-lead p, .limits-lead .btn, .doc-callout, .rpc-box, .code-wrap, .tbl", "rv-rise"],
      [".xb, .registry-grid > .reg-col, .tfield, .result, .explain, .bench-row", "rv-panel"],
      [".spec5 > div, .chain-cell, .board-sum > div, .b-rows > li, .facts-static > div, .foot-ledger > div, .proof-step", "rv-cell"],
      [".fw-ch", "rv-letter"],
      [".band", "rv-band"],
    ];
    const items = [];
    groups.forEach(([sel, cls]) => {
      document.querySelectorAll(sel).forEach((el) => {
        if (el.closest(".hero") || el._rv) return;
        el._rv = cls;
        el.classList.add("rv", cls);
        const sibs = el.parentElement ? Array.from(el.parentElement.children).filter((x) => x.classList.contains(cls)) : [el];
        el.style.setProperty("--rvi", Math.min(12, sibs.indexOf(el)));
        items.push(el);
      });
    });
    const enable = () => root.classList.toggle("rv-on", !isStill());
    enable();
    window.addEventListener("reveald:motion", enable);
    if (!("IntersectionObserver" in window)) {
      items.forEach((el) => el.classList.add("in"));
      return;
    }
    const rio = new IntersectionObserver(
      (es) =>
        es.forEach((e) => {
          if (!e.isIntersecting) return;
          e.target.classList.add("in");
          rio.unobserve(e.target);
        }),
      { threshold: 0.12, rootMargin: "0px 0px -6% 0px" }
    );
    items.forEach((el) => rio.observe(el));
    // rows added later (boards re-render on language change) resolve immediately
    window.addEventListener("reveald:lang", () =>
      document.querySelectorAll(".b-rows > li, .board-sum > div, .fw-ch").forEach((el) => el.classList.add("in"))
    );
    // footer letters are rebuilt on every scan: re-arm them so they stand up again when in view
    window.addEventListener("reveald:model", () => {
      document.querySelectorAll(".fw-ch").forEach((el, i) => {
        el.classList.add("rv", "rv-letter");
        el.style.setProperty("--rvi", i);
        rio.observe(el);
      });
    });
  })();

  /* Re-arm every data exhibit whenever the visitor's scan changes */
  const EXHIBITS = ["ex-portrait", "ex-match", "ex-time", "ex-ring", "ex-reach", "ex-bisect"];
  window.addEventListener("reveald:model", () => {
    paintExSource();
    EXHIBITS.forEach(rearm);
  });
  window.addEventListener("reveald:lang", () => {
    paintExSource();
    for (const s of registry.values()) if (!s.loop && s.started) safeRender(s, s.done ? s.dur : s.lastT || 0);
  });
  paintExSource();

  /* =====================================================================
     LAUNCH ADDRESS GRID (CONFIG-driven 40-char registry strip)
     ===================================================================== */
  (function initLaunchGrid() {
    const host = byId("launchCaGrid");
    if (!host) return;
    const cfg = PAGE.config || {};
    const isAddr = (a) => /^0x[0-9a-fA-F]{40}$/.test(a || "");
    const addrs = [];
    if (isAddr(cfg.ca)) addrs.push({ hex: hexOf(cfg.ca) });
    (cfg.contracts || []).forEach((c) => {
      if (isAddr(c.address) && !addrs.some((x) => x.hex === hexOf(c.address))) addrs.push({ hex: hexOf(c.address) });
    });
    const targets = addrs.length ? addrs : [{ hex: "·".repeat(40) }];
    const rows = targets.map((item) => {
      const g = document.createElement("div");
      g.className = "tfield-g";
      const spans = Array.from({ length: 40 }, () => {
        const sp = document.createElement("span");
        sp.className = "m";
        sp.textContent = "·";
        g.appendChild(sp);
        return sp;
      });
      host.appendChild(g);
      return { spans, chars: item.hex.split(""), g };
    });
    const cap = document.createElement("p");
    cap.className = "tfield-k mono";
    host.appendChild(cap);
    const paintCap = () => (cap.textContent = addrs.length ? T("lg.active", { n: addrs.length }) : T("lg.masked"));
    paintCap();
    window.addEventListener("reveald:lang", paintCap);
    register("launch-ca-grid", host, 750, (t) => {
      rows.forEach((r, ri) => {
        const cols = parseInt(getComputedStyle(r.g).getPropertyValue("--cols"), 10) || 40;
        for (let i = 0; i < 40; i++) {
          if (t < ri * 120 + ((i % cols) / cols) * 580) continue;
          const ch = r.chars[i];
          if (r.spans[i].textContent !== ch) r.spans[i].textContent = ch;
          const cls = ch === "·" ? "m" : "";
          if (r.spans[i].className !== cls) r.spans[i].className = cls;
        }
      });
    });
  })();
})();
