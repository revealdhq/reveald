/* REVEALD docs: sticky TOC scroll-spy, live browser RPC verifier (Re-run) with key portrait,
   filterable FAQ accordion, motion control in footer + drawer, language switch via i18n.js. */
(function () {
  "use strict";

  const S = window.REVEALD_SAMPLE,
    R = window.RVC;
  const T = (k, v) => (window.RI18N ? window.RI18N.t(k, v) : k);
  const $ = (s) => document.querySelector(s);
  const short = (h) => (h && h.length > 14 ? h.slice(0, 6) + "…" + h.slice(-4) : String(h || ""));

  /* ---------- Motion preference (shared localStorage with index.html) ---------- */
  const reduceMQ = matchMedia("(prefers-reduced-motion: reduce)");
  let motionPref = null;
  try {
    motionPref = localStorage.getItem("reveald-motion");
  } catch (e) {}
  const motionStill = () => (motionPref ? motionPref === "still" : reduceMQ.matches);

  function paintMotion() {
    const isStill = motionStill();
    const db = $("#drawerMotionBtn"),
      fb = $("#footMotionBtn");
    if (db) db.textContent = T(isStill ? "mo.drawerStill" : "mo.drawerFull");
    if (fb) {
      fb.textContent = T(isStill ? "mo.footStill" : "mo.footFull");
      fb.setAttribute("aria-pressed", String(isStill));
    }
  }
  function toggleMotion() {
    motionPref = motionStill() ? "full" : "still";
    try {
      localStorage.setItem("reveald-motion", motionPref);
    } catch (e) {}
    paintMotion();
    window.dispatchEvent(new CustomEvent("reveald:motion", { detail: { still: motionStill() } }));
  }
  if ($("#drawerMotionBtn")) $("#drawerMotionBtn").addEventListener("click", toggleMotion);
  if ($("#footMotionBtn")) $("#footMotionBtn").addEventListener("click", toggleMotion);
  if (reduceMQ.addEventListener) reduceMQ.addEventListener("change", paintMotion);
  paintMotion();

  window.REVEALD_PAGE = { still: () => motionStill() };

  /* ---------- Mobile drawer + Back to top ---------- */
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

  /* ---------- 100-cell score weight bar (formula weights, not data) ---------- */
  const docsScoreBar = $("#docsScoreBar");
  if (docsScoreBar) {
    for (let i = 0; i < 100; i++) {
      const cell = document.createElement("i");
      if (i < 40) cell.className = "p0";
      else if (i < 65) cell.className = "p1";
      else if (i < 80) cell.className = "p2";
      else if (i < 90) cell.className = "p3";
      docsScoreBar.appendChild(cell);
    }
  }

  /* ---------- Live RPC verifier (worked sample transaction, computed in this browser) ---------- */
  const set = (k, v, html) =>
    document.querySelectorAll(`[data-k="${k}"]`).forEach((e) => {
      if (html) e.innerHTML = v;
      else e.textContent = v;
      e.classList.remove("m");
    });

  let samplePub = "";
  let last = null; // { ok, dt, matches } for repainting in another language

  function paintVerdict() {
    const timingEl = $("#rpcTiming");
    if (!last) {
      if (timingEl) timingEl.textContent = T("d.ready");
      return;
    }
    if (last.err === "self") {
      set("status", T("d.selfFail"));
      if (timingEl) timingEl.textContent = T("d.selfFailT");
      return;
    }
    if (last.err) {
      set("status", T("d.err"));
      if (timingEl) timingEl.textContent = T("d.errT");
      return;
    }
    set("v", last.v + " (" + T("d.legacy") + ")");
    set("status", last.matches ? T("d.match", { dt: last.dt }) : T("d.noMatch"));
    if (timingEl) timingEl.textContent = T("d.timing", { dt: last.dt });
    const cap = $("#docsPortraitCap");
    if (cap && samplePub) {
      let ones = 0;
      for (let i = 0; i < 128; i++) {
        const n = parseInt(samplePub[i], 16);
        ones += (n & 1) + ((n >> 1) & 1) + ((n >> 2) & 1) + ((n >> 3) & 1);
      }
      cap.textContent = T("d.portrait", { n: ones });
    }
  }

  function runVerification() {
    if (!S || !R || !R.selfTest()) {
      last = { err: "self" };
      paintVerdict();
      return;
    }
    const t0 = performance.now();
    try {
      const sh = R.signingHash(S.tx);
      const p = R.proveTransaction(S.tx);
      const dt = (performance.now() - t0).toFixed(1);
      samplePub = p.pub;
      const addr = S.address.toLowerCase().slice(2);
      const spans = (a, b) => Array.from(a, (c, i) => `<span class="${c === b[i] ? "hit" : ""}">${c}</span>`).join("");
      set("tx", S.tx.hash);
      set("block", Number(BigInt(S.tx.blockNumber)).toLocaleString("en-US"));
      set("r", S.tx.r);
      set("s", S.tx.s);
      set("digest", "0x" + R.bytesToHex(sh.hash));
      set("pub", "0x" + p.pub);
      set("keccak", "0x" + p.keyHash);
      set("last40", spans(p.derived, addr), true);
      set("addr", "0x" + spans(addr, p.derived), true);
      last = { dt, matches: p.matches, v: String(Number(BigInt(S.tx.v))) };
      paintVerdict();
      drawDocsPortrait();
    } catch (e) {
      last = { err: "calc" };
      paintVerdict();
    }
  }

  function drawDocsPortrait() {
    const cv = $("#cvDocsPortrait");
    if (cv && window.REVEALD_DOTS) window.REVEALD_DOTS.portrait(cv, samplePub);
  }

  runVerification();
  if ($("#rerunRvcBtn")) $("#rerunRvcBtn").addEventListener("click", runVerification);
  document.addEventListener("DOMContentLoaded", drawDocsPortrait);
  let rz = 0;
  addEventListener("resize", () => {
    clearTimeout(rz);
    rz = setTimeout(drawDocsPortrait, 120);
  }, { passive: true });

  /* ---------- Copy console snippet ---------- */
  if ($("#copyRecipeBtn") && $("#recipeCode")) {
    $("#copyRecipeBtn").addEventListener("click", async () => {
      const btn = $("#copyRecipeBtn");
      try {
        await navigator.clipboard.writeText($("#recipeCode").textContent);
        btn.textContent = T("btn.copied");
      } catch (e) {
        btn.textContent = T("btn.selectText");
      }
      setTimeout(() => (btn.textContent = T("btn.copySnippet")), 1600);
    });
  }

  /* ---------- Live API snippet: real host of this page + copy ---------- */
  const curlHost = $("#curlHost");
  if (curlHost && /^https?:$/.test(location.protocol)) {
    curlHost.textContent = location.host;
    if (location.protocol === "http:") {
      const pre = $("#curlCode");
      if (pre) pre.innerHTML = pre.innerHTML.replace("https://", "http://");
    }
  }
  if ($("#copyCurlBtn") && $("#curlCode")) {
    $("#copyCurlBtn").addEventListener("click", async () => {
      const btn = $("#copyCurlBtn");
      try {
        await navigator.clipboard.writeText($("#curlCode").textContent);
        btn.textContent = T("btn.copied");
      } catch (e) {
        btn.textContent = T("btn.selectText");
      }
      setTimeout(() => (btn.textContent = T("btn.copySnippet")), 1600);
    });
  }

  /* ---------- Sticky TOC scroll-spy ---------- */
  const tocLinks = Array.from(document.querySelectorAll("#docToc a[href^='#']"));
  if (tocLinks.length) {
    const sections = tocLinks.map((a) => document.getElementById(a.getAttribute("href").slice(1))).filter(Boolean);
    const setActive = (id) =>
      tocLinks.forEach((a) => {
        if (a.getAttribute("href") === "#" + id) a.setAttribute("aria-current", "location");
        else a.removeAttribute("aria-current");
      });
    const spy = new IntersectionObserver(
      (entries) => entries.forEach((en) => en.isIntersecting && setActive(en.target.id)),
      { rootMargin: "-18% 0px -70% 0px", threshold: 0 }
    );
    sections.forEach((s) => spy.observe(s));
  }

  /* ---------- Filterable FAQ accordion (searches the visible language) ---------- */
  const faqItems = Array.from(document.querySelectorAll("#faqList .faq-item"));
  const faqSearch = $("#faqSearch"),
    faqCount = $("#faqCount"),
    faqEmpty = $("#faqEmpty");
  faqItems.forEach((item) => {
    const btn = item.querySelector(".faq-btn");
    const ans = item.querySelector(".faq-ans");
    const ico = item.querySelector(".faq-ico");
    if (!btn || !ans) return;
    btn.addEventListener("click", () => {
      const open = btn.getAttribute("aria-expanded") === "true";
      btn.setAttribute("aria-expanded", String(!open));
      ans.hidden = open;
      if (ico) ico.textContent = open ? "+" : "×";
    });
  });
  function filterFaq() {
    const q = faqSearch ? faqSearch.value.trim().toLowerCase() : "";
    let shown = 0;
    faqItems.forEach((item) => {
      const match = !q || item.textContent.toLowerCase().includes(q);
      item.hidden = !match;
      if (!match) return;
      shown++;
      if (q) {
        const btn = item.querySelector(".faq-btn"),
          ans = item.querySelector(".faq-ans"),
          ico = item.querySelector(".faq-ico");
        if (btn && ans) {
          btn.setAttribute("aria-expanded", "true");
          ans.hidden = false;
          if (ico) ico.textContent = "×";
        }
      }
    });
    if (faqCount) faqCount.textContent = `${shown} / ${faqItems.length}`;
    if (faqEmpty) faqEmpty.hidden = shown > 0;
  }
  if (faqSearch) faqSearch.addEventListener("input", filterFaq);

  /* ---------- Key-derived footer wordmark (docs worked example: the sample key) ---------- */
  function paintWordmark() {
    const host = $("#footWordmark"),
      capL = $("#fwCapLeft"),
      capR = $("#fwCapRight");
    if (!host) return;
    const word = "REVEALD";
    host.textContent = "";
    for (let i = 0; i < word.length; i++) {
      const col = document.createElement("div");
      col.className = "fw-ch";
      const b = document.createElement("span");
      b.className = "fw-byte";
      b.textContent = samplePub ? samplePub.slice(i * 16, i * 16 + 8) : "········";
      const g = document.createElement("span");
      g.className = "fw-glyph";
      g.textContent = word[i];
      col.append(b, g);
      host.appendChild(col);
    }
    if (capL) capL.textContent = samplePub ? T("fw.sample", { key: short("0x" + samplePub) }) : T("fw.await");
    if (capR) capR.textContent = T("fw.right");
  }
  paintWordmark();

  window.addEventListener("reveald:lang", () => {
    paintMotion();
    if (menuBtn) menuBtn.textContent = T(drawer && !drawer.hidden ? "menu.close" : "menu.open");
    paintVerdict();
    paintWordmark();
    filterFaq();
    const cb = $("#copyRecipeBtn");
    if (cb) cb.textContent = T("btn.copySnippet");
  });
})();
