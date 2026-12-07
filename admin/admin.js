/* REVEALD admin console client. One settings object, save bar, unsaved-change guard,
   instant maintenance toggle, health checks, change log. */
(function () {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const H = { "content-type": "application/json", "x-reveald-admin": "1" };
  let saved = null; // last saved config
  let draft = null; // working copy

  async function api(path, opt) {
    const r = await fetch(path, Object.assign({ credentials: "same-origin" }, opt || {}));
    let j = null;
    try {
      j = await r.json();
    } catch (e) {}
    if (r.status === 401 && path !== "/api/admin/login") {
      show("login");
      throw new Error("Signed out.");
    }
    if (!r.ok) {
      const err = new Error((j && j.error) || "Request failed (" + r.status + ").");
      err.fields = j && j.fields;
      throw err;
    }
    return j;
  }
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const getPath = (o, p) => p.split(".").reduce((a, k) => (a == null ? a : a[k]), o);
  const setPath = (o, p, v) => {
    const ks = p.split(".");
    let a = o;
    ks.slice(0, -1).forEach((k) => (a = a[k] = a[k] || {}));
    a[ks[ks.length - 1]] = v;
  };
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const dirty = () => JSON.stringify(draft) !== JSON.stringify(saved);

  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => (t.hidden = true), 3200);
  }
  function show(view) {
    $("#loginView").hidden = view !== "login";
    $("#consoleView").hidden = view !== "console";
    if (view === "login") setTimeout(() => $("#pw").focus(), 30);
  }

  /* ---------- login ---------- */
  $("#loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = $("#loginErr");
    err.hidden = true;
    $("#loginBtn").disabled = true;
    try {
      await api("/api/admin/login", { method: "POST", headers: H, body: JSON.stringify({ password: $("#pw").value }) });
      $("#pw").value = "";
      await load();
    } catch (x) {
      err.textContent = x.message;
      err.hidden = false;
    } finally {
      $("#loginBtn").disabled = false;
    }
  });
  $("#logoutBtn").addEventListener("click", async () => {
    if (dirty() && !confirm("Discard unsaved changes and log out?")) return;
    try {
      await api("/api/admin/logout", { method: "POST", headers: H });
    } catch (e) {}
    saved = draft = null;
    show("login");
  });

  /* ---------- tabs (arrow keys move between tabs) ---------- */
  const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
  function selectTab(t) {
    tabs.forEach((x) => {
      const on = x === t;
      x.setAttribute("aria-selected", String(on));
      x.tabIndex = on ? 0 : -1;
      document.getElementById(x.getAttribute("aria-controls")).hidden = !on;
    });
    if (t.id === "tab-system") runHealth(false);
  }
  tabs.forEach((t, i) => {
    t.addEventListener("click", () => selectTab(t));
    t.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      const n = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
      n.focus();
      selectTab(n);
    });
  });

  /* ---------- form binding ---------- */
  const fields = Array.from(document.querySelectorAll("[data-f]"));
  function fill() {
    fields.forEach((f) => {
      const v = getPath(draft, f.dataset.f);
      f.value = v == null ? "" : v;
    });
    renderContracts();
    paintMode();
    paintBar();
    document.querySelectorAll(".ferr").forEach((e) => (e.hidden = true));
  }
  fields.forEach((f) =>
    f.addEventListener("input", () => {
      setPath(draft, f.dataset.f, f.dataset.f === "token.chainId" ? f.value.replace(/[^0-9]/g, "") : f.value);
      paintBar();
    })
  );
  function paintBar() {
    $("#saveBar").hidden = !dirty();
    $("#saveMsg").textContent = "Unsaved changes";
  }
  const MODE_UI = {
    live: { big: "Live", chip: "", hint: "Visitors can scan. Development keeps the site working under a ribbon; Maintenance covers the pages. Switching saves instantly." },
    development: { big: "Development", chip: "Development", hint: "The site works as normal with a DEVELOPMENT ribbon on top of every page. Good for pre-launch and testing." },
    maintenance: { big: "Maintenance", chip: "Maintenance on", hint: "Public pages show the maintenance screen now. The scan API still answers for tools unless nginx serves the 503." },
  };
  function paintMode() {
    const m = (saved && MODE_UI[saved.mode] && saved.mode) || "live";
    const ui = MODE_UI[m];
    $("#maintChip").hidden = m === "live";
    $("#maintChip").textContent = ui.chip;
    $("#modeBig").textContent = ui.big;
    $("#modeHint").textContent = ui.hint;
    document.querySelectorAll(".seg [data-mode]").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.mode === m)));
    $("#savedAt").textContent = saved && saved.updatedAt ? "Saved " + new Date(saved.updatedAt).toLocaleString() : "Not saved yet";
  }
  function renderContracts() {
    const ol = $("#contractList");
    ol.innerHTML = "";
    (draft.contracts || []).forEach((c, i) => {
      const li = document.createElement("li");
      li.innerHTML =
        `<div class="row3"><div><label for="cl${i}">Name</label><input id="cl${i}" value="${esc(c.label)}" maxlength="60"><p class="ferr" data-e="contracts.${i}.label" hidden></p></div>` +
        `<div><label for="ca${i}">Address</label><input id="ca${i}" class="mono" value="${esc(c.address)}" placeholder="0x…"><p class="ferr" data-e="contracts.${i}.address" hidden></p></div>` +
        `<div><label for="cn${i}">Network</label><input id="cn${i}" value="${esc(c.network)}" maxlength="40"></div></div>` +
        `<button class="lnk danger" type="button" data-rm="${i}">Remove</button>`;
      ol.appendChild(li);
      li.querySelector(`#cl${i}`).addEventListener("input", (e) => ((draft.contracts[i].label = e.target.value), paintBar()));
      li.querySelector(`#ca${i}`).addEventListener("input", (e) => ((draft.contracts[i].address = e.target.value.trim()), paintBar()));
      li.querySelector(`#cn${i}`).addEventListener("input", (e) => ((draft.contracts[i].network = e.target.value), paintBar()));
    });
    if (!(draft.contracts || []).length) ol.innerHTML = '<li class="empty">No official contracts yet. The site says "Published here at launch."</li>';
  }
  $("#contractList").addEventListener("click", (e) => {
    const b = e.target.closest("[data-rm]");
    if (!b) return;
    draft.contracts.splice(+b.dataset.rm, 1);
    renderContracts();
    paintBar();
  });
  $("#addContract").addEventListener("click", () => {
    draft.contracts = draft.contracts || [];
    if (draft.contracts.length >= 12) return toast("Twelve contracts is the limit.");
    draft.contracts.push({ label: "", address: "", network: draft.token.network || "" });
    renderContracts();
    paintBar();
  });

  /* ---------- save / discard / maintenance ---------- */
  function showErrs(f) {
    document.querySelectorAll(".ferr").forEach((e) => {
      const m = f && f[e.dataset.e];
      e.textContent = m || "";
      e.hidden = !m;
    });
  }
  $("#saveBtn").addEventListener("click", async () => {
    $("#saveBtn").disabled = true;
    try {
      const j = await api("/api/admin/config", { method: "PUT", headers: H, body: JSON.stringify({ config: draft }) });
      saved = clone(j.config);
      draft = clone(j.config);
      fill();
      showErrs(null);
      toast(j.changed && j.changed.length ? "Saved. The public site shows it now." : "Saved. Nothing had changed.");
      loadLog();
    } catch (x) {
      showErrs(x.fields);
      $("#saveMsg").textContent = x.message;
      const first = x.fields && Object.keys(x.fields)[0];
      if (first) {
        const tab = first.startsWith("links") ? "#tab-links" : first.startsWith("token") || first.startsWith("contracts") ? "#tab-token" : "#tab-site";
        selectTab($(tab));
      }
    } finally {
      $("#saveBtn").disabled = false;
    }
  });
  $("#discardBtn").addEventListener("click", () => {
    draft = clone(saved);
    fill();
  });
  const MODE_ASK = {
    maintenance: "Turn maintenance on now? Public pages are covered immediately.",
    development: "Switch to development mode? Every page shows a DEVELOPMENT ribbon immediately.",
    live: "Go back live now?",
  };
  const MODE_DONE = { maintenance: "Maintenance is on. The public site shows it now.", development: "Development mode is on. The ribbon shows now.", live: "Back live." };
  document.querySelectorAll(".seg [data-mode]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      const mode = btn.dataset.mode;
      if (saved && saved.mode === mode) return;
      if (!confirm(MODE_ASK[mode])) return;
      try {
        const j = await api("/api/admin/mode", { method: "POST", headers: H, body: JSON.stringify({ mode, maintenanceNote: draft.maintenanceNote, devNote: draft.devNote }) });
        const keep = clone(draft);
        saved = clone(j.config);
        keep.mode = saved.mode;
        keep.maintenanceNote = saved.maintenanceNote;
        keep.devNote = saved.devNote;
        keep.updatedAt = saved.updatedAt;
        draft = keep;
        paintMode();
        paintBar();
        toast(MODE_DONE[mode]);
        loadLog();
      } catch (x) {
        toast(x.message);
      }
    })
  );
  addEventListener("beforeunload", (e) => {
    if (draft && dirty()) {
      e.preventDefault();
      e.returnValue = "";
    }
  });

  /* ---------- system ---------- */
  function row(k, ok, v) {
    return `<div><dt>${esc(k)}</dt><dd><span class="dot ${ok ? "ok" : "bad"}" aria-hidden="true"></span>${esc(v)}</dd></div>`;
  }
  async function runHealth(withAsk) {
    const dl = $("#healthList");
    dl.innerHTML = '<div><dt>Checking</dt><dd>Requesting the public site…</dd></div>';
    try {
      const h = await api("/api/admin/health" + (withAsk ? "?ask=1" : ""));
      let html =
        row("Public site", h.site.ok, `${h.origin}/index.html · ${h.site.status || "no answer"} · ${h.site.ms} ms`) +
        row("Published settings", h.config.ok, h.config.ok ? "site-config.js serves the saved version" : `site-config.js · ${h.config.status || "no answer"} · not the saved version yet`) +
        row("Scan API", h.scan.ok, `/api/scan · GET answered ${h.scan.status || "nothing"} (${h.scan.ok ? "alive, POST only" : "check the server"}) · ${h.scan.ms} ms`) +
        row("Maintenance flag file", !h.maintenanceFlag, h.maintenanceFlag ? "maintenance.on present (nginx can serve 503)" : "absent");
      if (h.ask)
        html += row("Explainer", h.ask.ok, h.ask.ok ? `answered in ${h.ask.ms} ms: “${h.ask.sample}”` : `status ${h.ask.status}: unavailable. Visitors see the clean fallback line; Larpcheck will note it. Configure the upstream env on the server.`);
      dl.innerHTML = html;
    } catch (x) {
      dl.innerHTML = row("Health", false, x.message);
    }
  }
  $("#healthBtn").addEventListener("click", () => runHealth(false));
  $("#askTestBtn").addEventListener("click", () => runHealth(true));

  async function loadLog() {
    try {
      const s = await api("/api/admin/state");
      const ol = $("#changeLog");
      ol.innerHTML = s.log.length
        ? s.log.map((e) => `<li><time>${esc(new Date(e.at).toLocaleString())}</time> <b>${esc(e.mode)}</b> ${esc((e.changed || []).join(", ") || "no field changes")}${e.note ? ` · ${esc(e.note)}` : ""}</li>`).join("")
        : '<li class="empty">No saves yet.</li>';
    } catch (e) {}
  }

  async function load() {
    const s = await api("/api/admin/state");
    saved = clone(s.config);
    draft = clone(s.config);
    $("#openSite").href = s.publicOrigin + "/";
    show("console");
    fill();
    loadLog();
  }
  load().catch(() => show("login"));
})();
