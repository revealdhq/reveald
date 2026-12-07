/* REVEALD shared site chrome, driven by site-config.js (window.REVEALD_SITE):
   - header links (X, GitHub, Telegram) appear only when the admin has set a valid https URL
   - an optional notice bar
   - maintenance mode: the page is covered by a plain maintenance panel
   - development mode: the site works as normal under a DEVELOPMENT ribbon
   - header CA: the token contract address next to the X/GitHub icons, one click to copy,
     shown only when token.ca is a valid address (full address also sits in the mobile menu)
   Loaded on index.html and docs.html after i18n.js. */
(function () {
  "use strict";
  const S = window.REVEALD_SITE || {};
  const T = (k, v) => (window.RI18N ? window.RI18N.t(k, v) : k);
  const okUrl = (u, hosts) => {
    try {
      const x = new URL(String(u || ""));
      return x.protocol === "https:" && hosts.some((h) => x.hostname === h || x.hostname.endsWith("." + h));
    } catch (e) {
      return false;
    }
  };
  const links = S.links || {};
  const HOSTS = { x: ["x.com", "twitter.com"], github: ["github.com"], telegram: ["t.me", "telegram.me"] };

  function paintLinks() {
    let any = false;
    ["x", "github", "telegram"].forEach((k) => {
      const a = document.getElementById("soc-" + k);
      if (!a) return;
      const ok = okUrl(links[k], HOSTS[k]);
      a.hidden = !ok;
      if (ok) {
        a.href = links[k];
        any = true;
      }
    });
    const box = document.getElementById("socLinks");
    if (box) box.hidden = !any;
    let foot = false;
    document.querySelectorAll("a[data-soc-foot]").forEach((a) => {
      const k = a.getAttribute("data-soc-foot");
      const ok = okUrl(links[k], HOSTS[k]);
      a.hidden = !ok;
      if (ok) {
        a.href = links[k];
        foot = true;
      }
    });
    const row = document.getElementById("footSoc");
    if (row) row.hidden = !foot;
  }

  function paintNotice() {
    const bar = document.getElementById("siteNotice");
    if (!bar) return;
    const txt = String(S.notice || "").trim();
    bar.hidden = !txt;
    const p = bar.querySelector("p");
    if (p) p.textContent = txt;
  }

  function paintMaintenance() {
    if (S.mode !== "maintenance") return;
    let m = document.getElementById("maintenance");
    if (!m) {
      m = document.createElement("div");
      m.id = "maintenance";
      m.className = "maint";
      m.setAttribute("role", "alertdialog");
      m.setAttribute("aria-modal", "true");
      m.setAttribute("aria-labelledby", "maintH");
      m.innerHTML =
        '<div class="maint-in"><p class="idx-chip"><b>503</b><span id="maintK"></span></p>' +
        '<h1 class="maint-h" id="maintH"></h1><p class="maint-p" id="maintP"></p><p class="maint-note" id="maintNote"></p>' +
        '<dl class="maint-dl"><div><dt id="maintKeys"></dt><dd id="maintKeysD"></dd></div></dl></div>';
      document.body.appendChild(m);
      document.body.classList.add("is-maint");
    }
    document.getElementById("maintK").textContent = T("mt.k");
    document.getElementById("maintH").textContent = T("mt.h");
    document.getElementById("maintP").textContent = T("mt.p");
    const note = String(S.maintenanceNote || "").trim();
    const n = document.getElementById("maintNote");
    n.textContent = note;
    n.hidden = !note;
    document.getElementById("maintKeys").textContent = T("mt.safeK");
    document.getElementById("maintKeysD").textContent = T("mt.safeD");
  }

  function paintDev() {
    let r = document.getElementById("devRibbon");
    if (S.mode !== "development") {
      if (r) r.remove();
      return;
    }
    if (!r) {
      r = document.createElement("div");
      r.id = "devRibbon";
      r.className = "dev-ribbon";
      r.setAttribute("role", "status");
      r.innerHTML = '<p><b id="devK" data-dyn></b><span id="devP" data-dyn></span></p>';
      document.body.insertBefore(r, document.body.firstChild);
    }
    document.getElementById("devK").textContent = T("dev.k");
    const note = String(S.devNote || "").trim();
    document.getElementById("devP").textContent = note || T("dev.p");
  }

  const CA = /^0x[0-9a-fA-F]{40}$/.test(String((S.token || {}).ca || "")) ? S.token.ca : "";
  const short = (a) => a.slice(0, 6) + "\u2026" + a.slice(-4);
  async function copyText(txt) {
    try {
      await navigator.clipboard.writeText(txt);
      return true;
    } catch (e) {
      const ta = document.createElement("textarea");
      ta.value = txt;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;opacity:0;top:0;left:0";
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try {
        ok = document.execCommand("copy");
      } catch (x) {}
      ta.remove();
      return ok;
    }
  }
  const COPY_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 8V4h12v12h-4v4H4V8h4Zm2 0h6v6h2V6h-8v2Zm-4 2v8h8v-8H6Z"/></svg>';
  function flash(btn, label, back) {
    label.textContent = T("btn.copied");
    btn.classList.add("is-copied");
    clearTimeout(btn._t);
    btn._t = setTimeout(() => {
      label.textContent = back();
      btn.classList.remove("is-copied");
    }, 1600);
  }

  function paintCa() {
    const right = document.querySelector(".top-right");
    let b = document.getElementById("topCa");
    if (!CA || !right) {
      if (b) b.remove();
      return;
    }
    if (!b) {
      b = document.createElement("button");
      b.type = "button";
      b.id = "topCa";
      b.className = "top-ca";
      b.innerHTML = '<span class="top-ca-k" data-noi18n>CA</span><code class="top-ca-v" data-noi18n></code>' + COPY_SVG;
      const val = b.querySelector(".top-ca-v");
      val.textContent = short(CA);
      b.addEventListener("click", async () => {
        if (await copyText(CA)) flash(b, val, () => short(CA));
      });
      right.insertBefore(b, right.firstChild);
    }
    b.title = CA;
    b.setAttribute("aria-label", T("tk.ca") + " " + CA + " \u00b7 " + T("btn.copy"));

    const foot = document.querySelector("#mobileDrawer .drawer-foot");
    let d = document.getElementById("drawerCa");
    if (foot && !d) {
      d = document.createElement("div");
      d.id = "drawerCa";
      d.className = "drawer-ca";
      d.innerHTML = '<span class="drawer-ca-k" data-dyn></span><code data-noi18n></code><button class="btn btn-line" type="button" data-dyn></button>';
      d.querySelector("code").textContent = CA;
      const db = d.querySelector("button");
      db.addEventListener("click", async () => {
        if (await copyText(CA)) flash(db, db, () => T("btn.copy"));
      });
      foot.parentNode.insertBefore(d, foot);
    }
    if (d) {
      d.querySelector(".drawer-ca-k").textContent = T("tk.ca");
      const db = d.querySelector("button");
      if (!db.classList.contains("is-copied")) db.textContent = T("btn.copy");
    }
  }

  function run() {
    paintLinks();
    paintNotice();
    paintMaintenance();
    paintDev();
    paintCa();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run);
  else run();
  window.addEventListener("reveald:lang", () => {
    paintMaintenance();
    paintDev();
    paintCa();
  });
})();
