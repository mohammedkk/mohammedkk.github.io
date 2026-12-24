/* Fewer database reads. Every document read counts against the free daily quota (50,000 a day in each project), and this site is many
   pages: without a memory each page asked for everything again. Loaded right after the Firestore SDK on every page (scripts/build_pages.py):
   1. on a personal device («نعم، احفظ بياناتي على هذا الجهاز») the database keeps its copy on the device: a listener that starts again
      within 30 minutes is sent only what changed. Never on a shared computer: there everything stays in memory, as before. The copy
      is deleted after signing out, when another person signs in, or when the device stops being a personal one;
   2. ref.live(next, error): onSnapshot for the bell. The page opened within a minute of the last one starts from what that one knew,
      kept in this tab only, and goes to the server when the minute is over or the bell is opened;
   3. small records asked for by several scripts on each page (role, class, name) are kept in this tab for a minute or more. Asking with
      {source: "server"} always goes to the server, and writing a record drops its copy.
   A running exam (/exam/) uses none of this. MHKDB.reads() = this device's reads today, by page. */
(function (root) {
  "use strict";
  const fb = root.firebase, F = fb && fb.firestore; if (!F || !F.Query || root.MHKDB) return;
  const Q = F.Query.prototype, D = F.DocumentReference.prototype, C = F.CollectionReference.prototype, S = F.Firestore.prototype, B = F.WriteBatch && F.WriteBatch.prototype;
  const plain = function () { return this.onSnapshot.apply(this, arguments); };
  const EXAM = /^\/exam\/(index\.html)?$/.test(location.pathname); let view = false; try { view = !!sessionStorage.getItem("mhk-viewas"); } catch (e) {}
  if (EXAM || view) { Q.live = D.live = plain; root.MHKDB = {on: false, reads: () => ({})}; return; }
  const LG = k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, LS = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} };
  const now = () => Date.now(), uidOf = f => { try { return (f.app.auth().currentUser || {}).uid || ""; } catch (e) { return ""; } };

  // ---------- counting (a report for the developer; approximate) ----------
  const cnt = {n: 0}, page = location.pathname.replace(/index\.html$/, "");
  const tick = n => { cnt.n += n; };
  const flush = () => { if (!cnt.n) return; const d = new Date().toISOString().slice(0, 10); let x; try { x = JSON.parse(LG("mhk-rd") || "{}"); } catch (e) { x = {}; } if (x.d !== d) x = {d, p: {}, v: {}};
    x.p[page] = (x.p[page] || 0) + cnt.n; x.v[page] = (x.v[page] || 0) + (flush.done ? 0 : 1); flush.done = 1; cnt.n = 0; LS("mhk-rd", JSON.stringify(x)); };
  addEventListener("pagehide", flush);

  // ---------- 1. the copy on a personal device ----------
  const trusted = LG("mhk-trusted-device") === "1", NAMES = ["firestore/[DEFAULT]/ee-hub-59690/main", "firestore/exam/exam-test2026/main", "firestore/[DEFAULT]/exam-test2026/main"];
  // also once on every device: copies left from before 22 December 2026, when they were made on shared computers too
  const wipe = !LG("mhk-db-clean") || (LG("mhk-db-has") && (!trusted || LG("mhk-db-wipe")));
  if (wipe) try { let left = NAMES.length; NAMES.forEach(n => { const r = indexedDB.deleteDatabase(n); r.onsuccess = () => { if (!--left) { LS("mhk-db-has"); LS("mhk-db-wipe"); LS("mhk-db-clean", "1"); } }; }); } catch (e) {}
  const armed = new WeakSet(), kept = new WeakSet(), use = trusted && !wipe && LG("mhk-db-off") !== "1";
  function arm(f) {
    if (armed.has(f)) return; armed.add(f);
    if (use) try { LS("mhk-db-has", "1"); f.enablePersistence({synchronizeTabs: true}).then(() => kept.add(f), () => {}); } catch (e) {}
    try { const k = "mhk-db-u:" + f.app.name; f.app.auth().onAuthStateChanged(u => { const old = LG(k), id = u ? u.uid : ""; if (old && old !== id) { if (LG("mhk-db-has")) LS("mhk-db-wipe", "1"); forget(); } LS(k, id || null); }); } catch (e) {}
  }
  ["collection", "doc", "collectionGroup", "batch", "runTransaction"].forEach(n => { const f = S[n]; if (f) S[n] = function () { arm(this); return f.apply(this, arguments); }; });

  // ---------- values kept in this tab ----------
  const enc = v => v && typeof v.toMillis === "function" ? {__ts: [v.seconds, v.nanoseconds]} : v && v.path && v.firestore ? {__no: 1} : Array.isArray(v) ? v.map(enc) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([a, b]) => [a, enc(b)])) : v;
  const dec = v => v && v.__ts ? new F.Timestamp(v.__ts[0], v.__ts[1]) : Array.isArray(v) ? v.map(dec) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([a, b]) => [a, dec(b)])) : v;
  const META = {fromCache: false, hasPendingWrites: false};
  const docOf = (ref, x) => ({id: ref.id, ref, exists: x !== null, metadata: META, data: () => x === null ? undefined : dec(x), get: k => x === null ? undefined : k.split(".").reduce((o, p) => o == null ? undefined : o[p], dec(x))});
  const listOf = (col, L) => { const docs = L.map(([id, x]) => docOf(col.doc(id), x)); return {docs, size: docs.length, empty: !docs.length, forEach: f => docs.forEach(f), docChanges: () => docs.map((doc, i) => ({type: "added", doc, oldIndex: -1, newIndex: i})), metadata: META}; };
  const PRE = "mhk-dbt:", tab = {get: k => { try { return JSON.parse(sessionStorage.getItem(PRE + k) || "null"); } catch (e) { return null; } }, set: (k, v) => { try { const s = JSON.stringify(v); if (s.length < 60000) sessionStorage.setItem(PRE + k, s); else sessionStorage.removeItem(PRE + k); } catch (e) {} },
    del: m => { try { Object.keys(sessionStorage).forEach(k => k.startsWith(PRE) && m(k.slice(PRE.length)) && sessionStorage.removeItem(k)); } catch (e) {} }};
  const base = r => r.firestore.app.name + ":" + uidOf(r.firestore) + ":";
  const forget = () => { Object.keys(mem).forEach(k => delete mem[k]); tab.del(() => true); };

  // ---------- 3. small records: [seconds kept when it exists, when it does not] ----------
  const KEEP = {"exam/teachers": [180, 120], "exam/approved": [180, 0], "exam/blocked": [0, 60], "exam/studentRequests": [0, 120], "exam/teacherRequests": [0, 120], "exam/profiles": [180, 0], "exam/classes": [120, 0], "exam/roleOf": [300, 60],
    "exam/coordinators": [120, 120], "exam/heads": [180, 120], "exam/deputies": [120, 120], "[DEFAULT]/roles": [120, 0], "[DEFAULT]/staff": [180, 0], "[DEFAULT]/config": [120, 60]};
  const mem = {}, dget = D.get;
  D.get = function (o) {
    const p = this.path.split("/"), T = p.length === 2 && KEEP[this.firestore.app.name + "/" + p[0]], server = o && o.source;
    if (!T || server || !uidOf(this.firestore)) { if (server !== "cache") tick(1); return dget.apply(this, arguments); }
    const k = "d:" + base(this) + this.path, m = mem[k]; if (m) return m;   // the same record asked twice at once
    const h = tab.get(k); if (h && now() < h.u) return Promise.resolve(docOf(this, h.x));
    tick(1); const q = dget.call(this).then(d => { const s = T[d.exists ? 0 : 1]; if (mem[k] === q) { delete mem[k]; if (s && !(d.metadata || {}).fromCache && !(d.metadata || {}).hasPendingWrites) tab.set(k, {u: now() + s * 1000, x: d.exists ? enc(d.data()) : null}); } return d; });
    mem[k] = q; q.catch(() => { delete mem[k]; }); return q;
  };
  const drop = r => { const k = "d:" + base(r) + r.path; delete mem[k]; tab.del(x => x === k); };
  ["set", "update", "delete"].forEach(n => { const f = D[n]; D[n] = function () { drop(this); const p = f.apply(this, arguments); p.then(() => drop(this), () => {}); return p; };
    if (B) { const g = B[n]; B[n] = function (r) { (this.__r = this.__r || []).push(r); return g.apply(this, arguments); }; } });
  if (B) { const f = B.commit; B.commit = function () { const L = this.__r || []; L.forEach(drop); return f.apply(this, arguments).then(x => { L.forEach(drop); return x; }); }; }
  { const f = S.runTransaction; S.runTransaction = function () { return f.apply(this, arguments).then(x => { tab.del(k => k.startsWith("d:")); return x; }); }; }
  const qget = Q.get; Q.get = function (o) { return qget.apply(this, arguments).then(s => { if (!(s.metadata || {}).fromCache) tick(Math.max(1, s.size)); return s; }); };

  // ---------- 2. listeners that start from what the last page knew ----------
  const HOLD = 60e3, open = new Set();
  ["where", "orderBy", "limit"].forEach(n => { const f = Q[n]; if (f) Q[n] = function (...a) { const r = f.apply(this, a); try { if (!this.path && !this.__k) return r; r.__c = this.__c || this; r.__k = (this.__k || this.path || "") + "|" + n + JSON.stringify(a.map(enc)); } catch (e) {} return r; }; });
  function live(next, fail) {
    const me = this, doc = !!me.id && me instanceof F.DocumentReference, col = me.__c || me, id = doc || !me.__k ? me.path : me.__k, uid = uidOf(me.firestore);
    if (typeof next !== "function" || !id || !uid) return me.onSnapshot.apply(me, arguments);
    const k = "l:" + base(me) + id, h = tab.get(k); let off = null, dead = false, timer = 0, val;
    const it = {start() { clearTimeout(timer); if (dead || off) return; let seen = false;
      off = me.onSnapshot(s => { const m = s.metadata || {}; if (!m.fromCache) { tick(doc ? 1 : seen || kept.has(me.firestore) ? Math.max(seen ? 0 : 1, s.docChanges().length) : Math.max(1, s.size)); seen = true; if (!m.hasPendingWrites) val = doc ? (s.exists ? enc(s.data()) : null) : s.docs.map(d => [d.id, enc(d.data())]); }
        next(s); }, e => { val = undefined; tab.del(x => x === k); if (fail) fail(e); }); },
      save() { if (val !== undefined && !dead) tab.set(k, {t: now(), v: val}); }};
    if (h && now() - h.t < HOLD) { setTimeout(() => { if (!dead && !off) next(doc ? docOf(me, h.v) : listOf(col, h.v)); }); timer = setTimeout(() => it.start(), HOLD - (now() - h.t)); } else it.start();
    open.add(it); return () => { dead = true; clearTimeout(timer); open.delete(it); if (off) off(); };
  }
  Q.live = D.live = live;
  addEventListener("pagehide", () => open.forEach(i => i.save()));
  addEventListener("mhk-live-now", () => open.forEach(i => i.start()));

  root.MHKDB = {on: use, kept: f => kept.has(f), forget,
    // a whole list for the dashboards: on a personal device only what changed since the last look within 30 minutes is sent
    sync(col, raw) { if (!kept.has(col.firestore) || !navigator.onLine) return raw.call(col);
      return new Promise((ok, no) => { let t, off = () => {}; const end = f => { clearTimeout(t); setTimeout(() => off()); f(); };
        t = setTimeout(() => end(() => raw.call(col).then(ok, no)), 12000);
        off = col.onSnapshot({includeMetadataChanges: true}, s => { if (s.metadata.fromCache) return; tick(1); end(() => ok(s)); }, e => end(() => no(e))); }); },
    reads: () => { flush(); try { return JSON.parse(LG("mhk-rd") || "{}"); } catch (e) { return {}; } }};
})(typeof window !== "undefined" ? window : globalThis);
