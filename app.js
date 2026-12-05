/* Kris Kindle: draw names and send secret links. No server, no dependencies. */
(function () {
  "use strict";

  const MAX_PEOPLE = 20;
  const MIN_PEOPLE = 3;
  const XOR_KEY = "kris-kindle-family";
  const SETUP_KEY = "kk-setup-v1";
  const BACKUP_KEY = "kk-backup-v1";

  /* ================= core (also used by tests) ================= */

  function rand() {
    if (globalThis.crypto && globalThis.crypto.getRandomValues) {
      const a = new Uint32Array(1);
      globalThis.crypto.getRandomValues(a);
      return a[0] / 4294967296;
    }
    return Math.random();
  }

  function shuffle(list) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function toB64url(bytes) {
    let s = "";
    for (const b of bytes) s += String.fromCharCode(b);
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function fromB64url(str) {
    str = str.replace(/-/g, "+").replace(/_/g, "/");
    while (str.length % 4) str += "=";
    const s = atob(str);
    const out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }

  function xor(bytes) {
    const k = new TextEncoder().encode(XOR_KEY);
    return bytes.map((b, i) => b ^ k[i % k.length]);
  }

  /** Scramble a link payload so the recipient can't be read by glancing at the URL. */
  function encodePayload(obj) {
    return toB64url(xor(new TextEncoder().encode(JSON.stringify(obj))));
  }

  function decodePayload(str) {
    try {
      const o = JSON.parse(new TextDecoder().decode(xor(fromB64url(str))));
      if (!o || typeof o.g !== "string" || typeof o.r !== "string") return null;
      return o;
    } catch (e) {
      return null;
    }
  }

  /**
   * Draw names. ids: array of ids. exclusions: array of [idA, idB] (both ways).
   * Returns {pairs: {giverId: recipientId}} or {error: "noOptions", id} / {error: "impossible"}.
   */
  function draw(ids, exclusions) {
    const banned = new Set();
    for (const [a, b] of exclusions) {
      banned.add(a + "|" + b);
      banned.add(b + "|" + a);
    }
    const ok = (g, r) => g !== r && !banned.has(g + "|" + r);
    const options = (g) => ids.filter((r) => ok(g, r)).length;

    for (const id of ids) {
      if (options(id) === 0) return { error: "noOptions", id };
    }

    // 1) Rejection sampling: every valid draw is equally likely.
    for (let attempt = 0; attempt < 5000; attempt++) {
      const perm = shuffle(ids);
      if (ids.every((g, i) => ok(g, perm[i]))) {
        const pairs = {};
        ids.forEach((g, i) => (pairs[g] = perm[i]));
        return { pairs };
      }
    }

    // 2) Heavily constrained: randomised backtracking, most-constrained giver first.
    const givers = shuffle(ids).sort((a, b) => options(a) - options(b));
    const used = new Set();
    const pairs = {};
    let steps = 0;
    function place(i) {
      if (i === givers.length) return true;
      if (++steps > 500000) return false;
      const g = givers[i];
      for (const r of shuffle(ids)) {
        if (!used.has(r) && ok(g, r)) {
          used.add(r);
          pairs[g] = r;
          if (place(i + 1)) return true;
          used.delete(r);
          delete pairs[g];
        }
      }
      return false;
    }
    return place(0) ? { pairs } : { error: "impossible" };
  }

  const api = { encodePayload, decodePayload, draw };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
    return;
  }

  /* ================= browser ================= */

  const $ = (id) => document.getElementById(id);

  function el(tag, attrs, text) {
    const n = document.createElement(tag);
    if (attrs) for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (text != null) n.textContent = text;
    return n;
  }

  function prettyDate(d) {
    if (!d) return "";
    const dt = new Date(d + "T12:00:00");
    if (isNaN(dt)) return d;
    return dt.toLocaleDateString("en-IE", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  }

  function makeSnow() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const box = $("snow");
    const count = window.innerWidth < 500 ? 22 : 40;
    for (let i = 0; i < count; i++) {
      const f = el("span", { class: "flake" }, rand() < 0.5 ? "❄" : "•");
      f.style.left = rand() * 100 + "vw";
      f.style.fontSize = 8 + rand() * 14 + "px";
      f.style.opacity = (0.4 + rand() * 0.5).toFixed(2);
      f.style.animationDuration = 8 + rand() * 12 + "s";
      f.style.animationDelay = -rand() * 20 + "s";
      f.style.setProperty("--drift", (rand() * 80 - 40).toFixed(0) + "px");
      box.appendChild(f);
    }
  }

  function confetti() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const box = $("confetti");
    const colours = ["#e8b44c", "#b3202a", "#ffffff", "#2f9e63", "#f27d8a"];
    for (let i = 0; i < 90; i++) {
      const b = el("span", { class: "bit" });
      b.style.left = rand() * 100 + "vw";
      b.style.background = colours[i % colours.length];
      b.style.animationDelay = rand() * 0.6 + "s";
      b.style.animationDuration = 2 + rand() * 1.6 + "s";
      b.style.setProperty("--dx", (rand() * 200 - 100).toFixed(0) + "px");
      b.style.setProperty("--rot", (rand() * 1080).toFixed(0) + "deg");
      box.appendChild(b);
    }
    setTimeout(() => (box.textContent = ""), 4500);
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) {
      const t = el("textarea");
      t.value = text;
      t.style.position = "fixed";
      t.style.opacity = "0";
      document.body.appendChild(t);
      t.select();
      let ok = false;
      try { ok = document.execCommand("copy"); } catch (e2) { /* ignore */ }
      t.remove();
      return ok;
    }
  }

  /* ---------- reveal ---------- */

  function showReveal(token) {
    $("reveal").hidden = false;
    const p = decodePayload(token);
    const intro = [$("rEvent"), document.querySelector(".hi"), document.querySelector(".reveal .sub"), $("giftBtn")];
    if (!p) {
      intro.forEach((n) => (n.hidden = true));
      $("badLink").hidden = false;
      return;
    }
    document.title = "🎁 " + p.g + "'s Kris Kindle";
    $("rEvent").textContent = p.e || "Kris Kindle";
    $("rGiver").textContent = p.g;
    $("rGiver2").textContent = p.g;
    $("rRecipient").textContent = p.r;
    if (p.b) { $("rBudget").textContent = p.b; $("rBudgetWrap").hidden = false; }
    if (p.d) { $("rDate").textContent = prettyDate(p.d); $("rDateWrap").hidden = false; }
    if (p.n) { $("rNote").textContent = p.n; $("rNoteWrap").hidden = false; }

    const gift = $("giftBtn");
    gift.addEventListener("click", () => {
      if (gift.classList.contains("open")) return;
      gift.classList.add("open");
      confetti();
      setTimeout(() => {
        gift.classList.add("gone");
        $("answer").hidden = false;
      }, 650);
    });
    $("hideBtn").addEventListener("click", () => {
      $("answer").hidden = true;
      gift.classList.remove("open", "gone");
    });
  }

  /* ---------- organiser ---------- */

  let state;
  let lastDraw = null; // {e, b, d, pairs: [{g, r, n}]}: kept in memory only
  let loadedBackup = null;

  function loadSetup() {
    try {
      const s = JSON.parse(localStorage.getItem(SETUP_KEY));
      if (s && Array.isArray(s.people)) return s;
    } catch (e) { /* ignore */ }
    return { event: "", budget: "", date: "", people: [], exclusions: [] };
  }

  function saveSetup() {
    try { localStorage.setItem(SETUP_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
  }

  const nameOf = (id) => (state.people.find((p) => p.id === id) || {}).name || "?";

  function newId() {
    return Date.now().toString(36) + Math.floor(rand() * 1e9).toString(36);
  }

  function renderPeople() {
    const ul = $("people");
    ul.textContent = "";
    state.people.forEach((p) => {
      const li = el("li");
      li.appendChild(el("span", { class: "pname" }, p.name));
      const rm = el("button", { class: "icon-btn", type: "button", "aria-label": "Remove " + p.name, title: "Remove" }, "✕");
      rm.addEventListener("click", () => {
        state.people = state.people.filter((x) => x.id !== p.id);
        state.exclusions = state.exclusions.filter(([a, b]) => a !== p.id && b !== p.id);
        saveSetup();
        renderAll();
      });
      li.appendChild(rm);
      const note = el("input", {
        class: "pnote", type: "text", maxlength: "200",
        placeholder: "Gift ideas for " + p.name + " (optional)", "aria-label": "Gift ideas for " + p.name,
      });
      note.value = p.note || "";
      note.addEventListener("input", () => { p.note = note.value; saveSetup(); });
      li.appendChild(note);
      ul.appendChild(li);
    });
    $("count").textContent = state.people.length + " / " + MAX_PEOPLE;
    const full = state.people.length >= MAX_PEOPLE;
    $("newName").disabled = full;
    $("newName").placeholder = full ? "That's the maximum of 20" : "Name";
  }

  function renderExclusions() {
    for (const sel of [$("exA"), $("exB")]) {
      const prev = sel.value;
      sel.textContent = "";
      sel.appendChild(el("option", { value: "" }, "Choose…"));
      state.people.forEach((p) => sel.appendChild(el("option", { value: p.id }, p.name)));
      if (state.people.some((p) => p.id === prev)) sel.value = prev;
    }
    const ul = $("exclusions");
    ul.textContent = "";
    state.exclusions.forEach(([a, b], i) => {
      const li = el("li", null, nameOf(a) + " & " + nameOf(b));
      const rm = el("button", { class: "icon-btn", type: "button", "aria-label": "Remove exclusion" }, "✕");
      rm.addEventListener("click", () => {
        state.exclusions.splice(i, 1);
        saveSetup();
        renderExclusions();
      });
      li.appendChild(rm);
      ul.appendChild(li);
    });
  }

  function renderAll() {
    renderPeople();
    renderExclusions();
  }

  function setLocked(locked) {
    document.querySelectorAll("#organiser .setup input, #organiser .setup select, #organiser .setup button")
      .forEach((n) => (n.disabled = locked));
    document.querySelectorAll("#organiser .setup").forEach((c) => c.classList.toggle("locked", locked));
    $("drawBtn").textContent = locked ? "↺ Start a new draw" : "🎁 Draw names";
    if (!locked) renderPeople(); // restores the max-people state of the name box
  }

  function linkFor(pair, meta) {
    const base = location.href.split("#")[0];
    return base + "#k=" + encodePayload({ e: meta.e, g: pair.g, r: pair.r, n: pair.n, b: meta.b, d: meta.d });
  }

  function renderLinks(ul, data) {
    ul.textContent = "";
    const pairs = data.pairs.slice().sort((x, y) => x.g.localeCompare(y.g));
    pairs.forEach((pair) => {
      const url = linkFor(pair, data);
      const msg = "🎁 " + pair.g + ", here's your secret Kris Kindle link" +
        (data.e ? " for " + data.e : "") + "! Open it on your own 🤫\n" + url;
      const li = el("li");
      li.appendChild(el("span", { class: "lname" }, pair.g));
      const done = () => {
        if (!li.querySelector(".sent")) li.appendChild(el("span", { class: "sent" }, "✓ sent"));
      };

      const copy = el("button", { class: "btn btn-small btn-ghost", type: "button" }, "Copy link");
      copy.addEventListener("click", async () => {
        const ok = await copyText(url);
        copy.textContent = ok ? "Copied!" : "Copy failed";
        if (ok) done();
        setTimeout(() => (copy.textContent = "Copy link"), 1800);
      });
      li.appendChild(copy);

      const wa = el("a", {
        class: "btn btn-small btn-green", target: "_blank", rel: "noopener",
        href: "https://wa.me/?text=" + encodeURIComponent(msg),
      }, "WhatsApp");
      wa.addEventListener("click", done);
      li.appendChild(wa);

      if (navigator.share) {
        const sh = el("button", { class: "btn btn-small", type: "button" }, "Share");
        sh.addEventListener("click", async () => {
          try {
            await navigator.share({ title: "Your Kris Kindle", text: msg.split("\n")[0], url });
            done();
          } catch (e) { /* cancelled */ }
        });
        li.appendChild(sh);
      }
      ul.appendChild(li);
    });
  }

  function doDraw() {
    $("drawError").textContent = "";
    if (lastDraw) {
      if (!confirm("Start a new draw? Any links you've already sent will no longer match.")) return;
      lastDraw = null;
      $("results").hidden = true;
      $("links").textContent = "";
      setLocked(false);
      return;
    }
    if (state.people.length < MIN_PEOPLE) {
      $("drawError").textContent = "Add at least " + MIN_PEOPLE + " people first.";
      return;
    }
    const res = draw(state.people.map((p) => p.id), state.exclusions);
    if (res.error === "noOptions") {
      $("drawError").textContent = nameOf(res.id) + " can't draw anyone with these exclusions. Remove one of theirs.";
      return;
    }
    if (res.error) {
      $("drawError").textContent = "No draw works with these exclusions. Try removing one.";
      return;
    }
    const byId = Object.fromEntries(state.people.map((p) => [p.id, p]));
    lastDraw = {
      e: state.event.trim(),
      b: state.budget.trim(),
      d: state.date,
      pairs: Object.entries(res.pairs).map(([g, r]) => ({
        g: byId[g].name, r: byId[r].name, n: (byId[r].note || "").trim(),
      })),
    };
    setLocked(true);
    $("backupMsg").textContent = "";
    $("passphrase").value = "";
    renderLinks($("links"), lastDraw);
    $("results").hidden = false;
    $("results").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  /* ---------- sealed backup (AES-GCM) ---------- */

  async function deriveKey(pass, salt) {
    const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey(
      { name: "PBKDF2", salt, iterations: 250000, hash: "SHA-256" },
      base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]
    );
  }

  async function seal(data, pass) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(pass, salt);
    const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify(data)));
    return { app: "kris-kindle", v: 1, saved: new Date().toISOString(), salt: toB64url(salt), iv: toB64url(iv), ct: toB64url(new Uint8Array(ct)) };
  }

  async function unseal(box, pass) {
    const key = await deriveKey(pass, fromB64url(box.salt));
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64url(box.iv) }, key, fromB64url(box.ct));
    return JSON.parse(new TextDecoder().decode(pt));
  }

  async function saveBackup() {
    const msg = $("backupMsg");
    const pass = $("passphrase").value;
    if (!lastDraw) return;
    if (pass.length < 4) {
      msg.className = "error";
      msg.textContent = "Use a passphrase of at least 4 characters.";
      return;
    }
    if (!window.crypto || !crypto.subtle) {
      msg.className = "error";
      msg.textContent = "This browser can't make a sealed backup here. Open the site from its web address.";
      return;
    }
    const box = await seal(lastDraw, pass);
    const json = JSON.stringify(box);
    try { localStorage.setItem(BACKUP_KEY, json); } catch (e) { /* ignore */ }
    const a = el("a", {
      href: URL.createObjectURL(new Blob([json], { type: "application/json" })),
      download: "kris-kindle-backup.json",
    });
    document.body.appendChild(a);
    a.click();
    a.remove();
    msg.className = "ok";
    msg.textContent = "✓ Backup saved on this device and downloaded. Keep the passphrase safe!";
  }

  function restoreMessage(text, good) {
    $("restoreMsg").className = good ? "ok" : "error";
    $("restoreMsg").textContent = text;
  }

  async function unlockBackup() {
    $("restoreLinks").textContent = "";
    let box = loadedBackup;
    if (!box) {
      try { box = JSON.parse(localStorage.getItem(BACKUP_KEY)); } catch (e) { box = null; }
    }
    if (!box) {
      restoreMessage("There's no backup on this device. Load your backup file instead.");
      return;
    }
    if (!window.crypto || !crypto.subtle) {
      restoreMessage("This browser can't open backups here. Open the site from its web address.");
      return;
    }
    try {
      const data = await unseal(box, $("restorePass").value);
      restoreMessage("Unlocked. Here are everyone's links again:", true);
      renderLinks($("restoreLinks"), data);
    } catch (e) {
      restoreMessage("That passphrase didn't work.");
    }
  }

  function initOrganiser() {
    $("organiser").hidden = false;
    // Sections 1-3 are the editable setup.
    document.querySelectorAll("#organiser .card").forEach((c, i) => { if (i < 3) c.classList.add("setup"); });

    state = loadSetup();
    $("eventName").value = state.event;
    $("budget").value = state.budget;
    $("date").value = state.date;
    $("eventName").addEventListener("input", (e) => { state.event = e.target.value; saveSetup(); });
    $("budget").addEventListener("input", (e) => { state.budget = e.target.value; saveSetup(); });
    $("date").addEventListener("input", (e) => { state.date = e.target.value; saveSetup(); });

    $("addForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const name = $("newName").value.trim().replace(/\s+/g, " ");
      if (!name) return;
      if (state.people.length >= MAX_PEOPLE) return;
      if (state.people.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
        $("newName").setCustomValidity(name + " is already on the list");
        $("newName").reportValidity();
        return;
      }
      state.people.push({ id: newId(), name, note: "" });
      saveSetup();
      $("newName").value = "";
      renderAll();
      $("newName").focus();
    });
    $("newName").addEventListener("input", () => $("newName").setCustomValidity(""));

    $("addEx").addEventListener("click", () => {
      const a = $("exA").value, b = $("exB").value;
      if (!a || !b || a === b) return;
      const dup = state.exclusions.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
      if (!dup) state.exclusions.push([a, b]);
      $("exA").value = "";
      $("exB").value = "";
      saveSetup();
      renderExclusions();
    });

    $("drawBtn").addEventListener("click", doDraw);
    $("saveBackup").addEventListener("click", saveBackup);
    $("unlockBtn").addEventListener("click", unlockBackup);
    $("restorePass").addEventListener("keydown", (e) => { if (e.key === "Enter") unlockBackup(); });
    $("backupFile").addEventListener("change", async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        const box = JSON.parse(await f.text());
        if (box.app !== "kris-kindle" || !box.ct) throw new Error("bad");
        loadedBackup = box;
        restoreMessage("Backup file loaded. Now enter its passphrase and tap Unlock.", true);
      } catch (err) {
        restoreMessage("That doesn't look like a Kris Kindle backup file.");
      }
    });

    window.addEventListener("beforeunload", (e) => {
      if (lastDraw && !$("backupMsg").textContent.startsWith("✓")) {
        e.preventDefault();
        e.returnValue = "";
      }
    });

    renderAll();
  }

  function init() {
    makeSnow();
    const m = location.hash.match(/^#k=([A-Za-z0-9_-]+)/);
    if (m) showReveal(m[1]);
    else if (location.hash.startsWith("#k=")) showReveal("");
    else initOrganiser();
    window.addEventListener("hashchange", () => location.reload());
  }

  init();
})();
