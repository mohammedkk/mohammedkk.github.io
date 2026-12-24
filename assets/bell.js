/* The account corner of the header on every page: a small photo, the @username (or the name when none was chosen),
   and a 🔔 notifications button with a count.
   Photo: the profile photo, otherwise the photo of the email account (Google) as it is.
   Notifications (read from the exam project, exam-test2026, with the same email's sign-in):
     • unread private messages (chats/{id}.unread[uid]);
     • new marks from a teacher (examResults/{uid}/r, "new" until opened in "My profile", same list as exam/me.js);
     • a class request accepted or refused (classes/{cid}/members/{uid}.status).
   Something new plays a short sound, vibrates the phone and shows a device notification when it is allowed.
   Device notifications reach the phone while the site or app is open (also in the background); with everything
   closed they need a push server, which this static site does not have. */
/* Class name lists. The teacher saves the names of a section; a request to join whose name is in the list is accepted at
   once while the teacher's account is open on any page of the site or app (there is no server). Kept where only the class
   teacher and the owner can read (classes/{cid}/lectures/_roster/gate/names), so students never see it.
   Accepted: the first three names (or more) are the same as exactly one listed name, and nobody else holds or asks for that
   name. Anything close but not the same is only pointed out to the teacher. */
window.MHKRoster = window.MHKRoster || (() => {
  const norm = s => String(s || "").normalize("NFKC").replace(/[\u0610-\u061A\u064B-\u065F\u0670\u0640\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, "")
    .replace(/[أإآٱ]/g, "ا").replace(/[ىئی]/g, "ي").replace(/ؤ/g, "و").replace(/ة/g, "ه").replace(/ک/g, "ك").replace(/ء/g, "")
    .replace(/[^\p{L}\s]/gu, " ").toLowerCase().replace(/\s+/g, " ").trim()
    .replace(/(^| )(عبد|ابو|ام) (?=\S)/g, "$1$2").replace(/ الدين(?= |$)/g, "الدين").replace(/ الله(?= |$)/g, "الله");
  const tok = s => norm(s).split(" ").filter(Boolean);
  const parse = t => { const seen = new Set(); return String(t || "").split(/[\n;،,]+/).map(x => x.replace(/[\d٠-٩۰-۹]+/g, " ").replace(/^[\s.\-–)(ـ:]+|[\s.\-–)(ـ:]+$/g, "").replace(/\s+/g, " ")).filter(x => { const k = norm(x); if (tok(x).length < 2 || seen.has(k)) return false; seen.add(k); return true; }).slice(0, 300); };
  const dist = (a, b) => { let p = Array.from({length: b.length + 1}, (_, i) => i); for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); p = c; } return p[b.length]; };
  // {hit: index in the list} or {near: the closest listed name} or {}
  const match = (name, list) => { const a = tok(name), hits = []; let near = "";
    list.forEach((x, i) => { const b = tok(x), n = Math.min(a.length, b.length), A = a.slice(0, n).join(" "), B = b.slice(0, n).join(" ");
      if (n >= 3 && A === B) hits.push(i); else if (!near && n >= 2 && (dist(A, B) <= 2 || (a[0] === b[0] && a[1] === b[1]))) near = x; });
    return hits.length === 1 ? {hit: hits[0]} : hits.length ? {near: list[hits[0]]} : near ? {near} : {}; };
  const ref = (db, cid) => db.collection("classes").doc(cid).collection("lectures").doc("_roster").collection("gate").doc("names");
  const get = async (db, cid) => { const d = await ref(db, cid).get(); return (d.exists && d.data().names) || []; };
  const save = (db, cid, names) => ref(db, cid).set({names, at: firebase.firestore.FieldValue.serverTimestamp()});
  // members: [{id, name, status}] → which listed names are held, and what to do with each request
  const plan = (list, members) => { const held = {}, ask = {}, out = {};
    members.forEach(m => { const r = match(m.name, list); out[m.id] = r; if (r.hit == null) return; if (m.status === "approved") held[r.hit] = m.id; else if (m.status === "pending") (ask[r.hit] = ask[r.hit] || []).push(m.id); });
    const ok = []; Object.entries(ask).forEach(([i, ids]) => { if (held[i] == null && ids.length === 1) { ok.push(ids[0]); held[i] = ids[0]; } else ids.forEach(id => out[id] = {dup: list[i]}); });
    return {ok, held, info: out, left: list.filter((_, i) => held[i] == null)}; };
  const run = async (db, cls, by, card) => { const list = await get(db, cls.id); if (!list.length) return 0;
    const col = db.collection("classes").doc(cls.id).collection("members"), docs = (await col.get()).docs, p = plan(list, docs.map(d => ({id: d.id, ...d.data()}))); let n = 0;
    for (const id of p.ok) { const x = docs.find(d => d.id === id).data(), y = new Date(), y0 = y.getMonth() >= 8 ? y.getFullYear() : y.getFullYear() - 1;
      try { await col.doc(id).update({status: "approved"}); n++; } catch (e) { console.warn("roster", e.code || e); continue; }
      // create only: an account verified before refuses this write, which is fine
      if (x.email) await db.collection("approved").doc(x.email).set({name: x.name || "", email: x.email, stage: cls.stage || "", ay: `${y0}-${y0 + 1}`, by, via: "class", classId: cls.id, memberUid: id, at: firebase.firestore.FieldValue.serverTimestamp()}).then(() => card && card(x.email)).catch(() => {}); }
    return n; };
  return {norm, parse, match, plan, get, save, run, drop: (db, cid) => ref(db, cid).delete()};
})();
(() => {
  "use strict";
  if (window.MHKBell) return; window.MHKBell = 1;
  if (window.parent !== window && /[?&]embed=1/.test(location.search)) return;   // the page around the frame has the bell
  const EXAMCFG = {apiKey: "AIzaSyC3b99ygVIeJUlly9amj1MCodZhj5eA4iA", authDomain: "exam-test2026.firebaseapp.com", projectId: "exam-test2026", storageBucket: "exam-test2026.firebasestorage.app", messagingSenderId: "150655928165", appId: "1:150655928165:web:cfb84e17d973b42aac038c"};
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
  const bi = (a, e) => `<span lang="ar">${a}</span><span lang="en">${e}</span>`;
  const en = () => document.documentElement.dataset.lang === "en";
  const low = s => String(s || "").trim().toLowerCase();
  const ls = {get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }};
  const ON_ME = /^\/(exam\/me|account)\.html$/.test(location.pathname);

  /* ---------- style ---------- */
  const st = document.createElement("style");
  st.textContent = `.mhk-av{width:24px;height:24px;border-radius:50%;object-fit:cover;flex:none;display:inline-flex;align-items:center;justify-content:center;background:#0b4f6c;color:#fff;font-size:12px;font-weight:700;border:1.5px solid rgba(255,255,255,.7);box-sizing:border-box}
:where(.accb.mhk-me){display:inline-flex;align-items:center;min-height:36px;padding:0 12px 0 5px;border-radius:20px;background:#e48a52;color:#10202a;text-decoration:none;font-weight:700;font-size:14px;white-space:nowrap;max-width:170px;overflow:hidden}
#acc{display:inline-flex;align-items:center;gap:6px}#acc .accb.mhk-me,#acct.in{gap:6px}#acc .accb.mhk-me{padding-inline-start:5px}
#acct.in .mt{display:inline-block!important;max-width:110px;overflow:hidden;text-overflow:ellipsis;vertical-align:middle}
#acct.in>svg{display:none}
.mhk-bell{position:relative;display:inline-flex;align-items:center;justify-content:center;width:38px;height:36px;flex:none;border-radius:50%;border:1.5px solid rgba(255,255,255,.45);background:rgba(255,255,255,.12);color:#fff;font-size:17px;cursor:pointer;padding:0;align-self:center}
.mhk-bell b{position:absolute;top:-5px;inset-inline-end:-5px;min-width:18px;height:18px;padding:0 5px;box-sizing:border-box;border-radius:9px;background:#d93025;color:#fff;font:700 11px/18px system-ui,sans-serif;text-align:center}
.mhk-bell.ring{animation:mhkring .9s ease 2}@keyframes mhkring{0%,100%{transform:rotate(0)}20%{transform:rotate(-18deg)}40%{transform:rotate(16deg)}60%{transform:rotate(-10deg)}80%{transform:rotate(6deg)}}
.mhk-np{position:fixed;z-index:99990;top:58px;inset-inline-end:10px;width:min(370px,calc(100vw - 20px));max-height:min(70vh,520px);overflow:auto;background:#fff;color:#14202b;border-radius:14px;box-shadow:0 14px 44px rgba(0,0,0,.35);font-size:14.5px;line-height:1.55}
html[data-theme=dark] .mhk-np{background:#16232d;color:#e8eef2}
.mhk-np h3{margin:0;padding:12px 14px;font-size:16px;border-bottom:1px solid rgba(127,127,127,.25);display:flex;align-items:center;gap:8px}
.mhk-np a.it{display:flex;gap:10px;align-items:flex-start;padding:10px 14px;text-decoration:none;color:inherit;border-bottom:1px solid rgba(127,127,127,.14)}
.mhk-np a.it:hover{background:rgba(11,79,108,.08)}.mhk-np a.it.nw{background:rgba(217,105,46,.09)}
.mhk-np .ic{font-size:20px;flex:none;width:32px;text-align:center}.mhk-np .ic img{width:32px;height:32px;border-radius:50%;object-fit:cover}
.mhk-np small{display:block;opacity:.7;font-size:12px}.mhk-np .t{flex:1;min-width:0}.mhk-np .t div{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mhk-np .em{padding:16px 14px;opacity:.7;margin:0}.mhk-np .ft{padding:10px 14px;display:flex;flex-wrap:wrap;gap:8px}
.mhk-np .ft button,.mhk-np .ft a{font:inherit;font-size:13px;font-weight:700;border-radius:10px;padding:6px 12px;border:1.5px solid #c2571a;background:transparent;color:#c2571a;cursor:pointer;text-decoration:none}
.mhk-np .ft .go{background:#c2571a;color:#fff}
@media(max-width:480px){.mhk-bell{width:34px;height:34px;font-size:15px}.mhk-np{top:52px}#acct.in .mt{max-width:84px}}`;
  document.head.appendChild(st);

  /* ---------- firebase ---------- */
  const ready = () => window.firebase && firebase.apps && firebase.apps.length && firebase.auth;
  const boot = () => { if (!ready()) return setTimeout(boot, 400); start(); };
  function examApp() { try { return firebase.app("exam"); } catch (e) { try { return firebase.initializeApp(EXAMCFG, "exam"); } catch (x) { return null; } } }

  /* ---------- a page for everyone ----------
     The profile (profiles/{uid}, read by the owner's lists, classes, groups and chats) used to be made only when the person
     opened «صفحتي». Now it is made on any page the first time they are signed in, so a click on any user opens their page.
     Opening «صفحتي» later fills in the rest (photo, academic details, hours and level). */
  const OWN = window.MHKV ? [] : ["mhmdhmazahkut@gmail.com"];
  let made = false;
  async function makeProfile(ea, eu, su) {
    if (made || !navigator.onLine) return; made = true;
    const db = ea.firestore(), em = low(eu.email), FV = firebase.firestore.FieldValue;
    try {
      const [t, a] = await Promise.all([db.collection("teachers").doc(em).get().catch(() => null), db.collection("approved").doc(em).get().catch(() => null)]);
      const role = OWN.includes(em) ? "own" : t && t.exists ? "tch" : a && a.exists ? "stu" : "sub";
      const rec = role === "tch" ? t.data() : role === "stu" ? a.data() : {};
      let name = String((rec && rec.name) || (() => { try { return localStorage.getItem("mhk-pname:" + em) || ""; } catch (e) { return ""; } })() || su.displayName || eu.displayName || em.split("@")[0]).trim().slice(0, 80);
      const base = autoHandle(em);
      let handle = "";
      for (let i = 0; i < 6 && !handle; i++) {
        const h = i ? (base.slice(0, 15) + Math.floor(Math.random() * 9000 + 1000)).slice(0, 20) : base, ref = db.collection("handles").doc(h);
        try { if (await db.runTransaction(async tx => { const d = await tx.get(ref); if (d.exists) return d.data().uid === eu.uid; tx.set(ref, {uid: eu.uid}); return true; })) handle = h; } catch (e) {}
      }
      const created = su.metadata && su.metadata.creationTime ? new Date(su.metadata.creationTime) : new Date();
      const p = {email: em, name, handle, bio: "", role, joined: created, lastSeen: FV.serverTimestamp()};
      const MAP = {univ: ["univ", "inst", "institution"], college: ["college"], dept: ["dept"], spec: ["spec"], stage: ["stage"], section: ["section"], shift: ["shift"], title: ["title"]};
      Object.keys(MAP).forEach(k => { const v = rec && MAP[k].map(x => rec[x]).find(Boolean); if (v) p[k] = String(v).slice(0, 100); });
      const ref = db.collection("profiles").doc(eu.uid);
      // only if it still does not exist (another tab may have made it meanwhile)
      await db.runTransaction(async tx => { const d = await tx.get(ref); if (!d.exists) tx.set(ref, p); });
    } catch (e) { console.warn("profile", e && e.code || e); }
  }

  /* ---------- an approved student's or teacher's page is incomplete ----------
     A welcome window lists what is missing and says where each part is filled in: every 3 hours, on any page but an exam, a
     simulator or the sign-in, never while the person is typing. Year, section and study are chosen right there (teachers pick
     who sits an exam by them); a teacher chooses the academic title there, and never sees the window on the exam, attendance and
     classroom screens (they are shown to a class). Once a day the same reminder goes to the bell and, where allowed, to the device's notifications.
     Both stop by themselves when nothing is missing (the same list as «ملفك ناقص» on My page, exam/profile.js). */
  const H3 = 3 * 3600e3, H24 = 24 * 3600e3; let detOn = false, detT = null, detR = "";
  function askDetails(db, eu, em, role) {
    if (detT && detR === role) return; clearInterval(detT); detR = role; const go = () => detCheck(db, eu, em, role).catch(() => {}); detT = setInterval(go, 5 * 60e3); go();
  }
  async function detCheck(db, eu, em, role) {
    const tch = role === "tch", K = "mhk-det2:" + (tch ? "t:" : "") + em, KN = "mhk-detn:" + em, was = ls.get(K, 0), wn = ls.get(KN, 0), now = Date.now();
    if (detOn || was === "ok" || document.hidden || !navigator.onLine || (now - was < H3 && now - wn < H24) || !SU || low(SU.email) !== em) return;
    if (/^\/(exam\/(index\.html)?$|login|vlab\/|sim\/|quiz)/.test(location.pathname) || document.fullscreenElement || document.querySelector(".mhk-ov")) return;
    if (tch && /^\/(exam|hub|labs)\//.test(location.pathname)) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName) || (ON_ME && (location.hash === "#edit" || ($("pf-dlg") && $("pf-dlg").childElementCount)))) return;
    detOn = true;
    try {
      const ref = db.collection("profiles").doc(eu.uid), p = await ref.get({source: "server"}), a = await db.collection(tch ? "teachers" : "approved").doc(em).get();
      const old = p.exists ? p.data() : {}, rec = a.exists ? a.data() : {}, raw = k => String(old[k] || rec[k] || "").trim(), sc = raw("section");
      const F = tch ? {title: [["اللقب العلمي", "Academic title"], [["مدرس مساعد", "Assistant Lecturer"], ["مدرس", "Lecturer"], ["أستاذ مساعد", "Assistant Professor"], ["أستاذ", "Professor"], ["مهندس", "Engineer"], ["مهندس أقدم", "Senior Engineer"], ["مدرب", "Trainer"]]]} : {stage: [["المرحلة", "Year"], [["الأولى", "1st"], ["الثانية", "2nd"], ["الثالثة", "3rd"], ["الرابعة", "4th"], ["الخامسة", "5th"], ["ماجستير", "MSc"], ["دكتوراه", "PhD"], ["خريج بكالوريوس", "Bachelor's graduate"], ["خريج دبلوم", "Diploma graduate"], ["خريج إعدادية", "Secondary school graduate"], ["بلا مرحلة", "No study year"]]],
        section: [["الشعبة", "Section"], [["أ", "A"], ["ب", "B"], ["ج", "C"], ["د", "D"], ["هـ", "E"], ["و", "F"], ["بدون شعبة", "No sections"]]],
        shift: [["الدراسة", "Study"], [["صباحي", "Morning"], ["مسائي", "Evening"], ["متخرج", "Graduated"], ["بلا", "None"]]]};
      const letter = sc.replace(/صباحي|مسائي|الشعبة|^شعبة|section|[\s.()\-_–·]/gi, "").toUpperCase();
      const V = tch ? {title: raw("title")} : {stage: raw("stage"), section: sc === "بدون شعبة" ? sc : ({A: "أ", B: "ب", C: "ج", D: "د", E: "هـ", F: "و", "ا": "أ", "ه": "هـ"})[letter] || letter, shift: raw("shift") || (sc.match(/صباحي|مسائي/) || [""])[0]};
      if (!tch) Object.keys(F).forEach(k => { if (!F[k][1].some(x => x[0] === V[k])) V[k] = ""; });
      const nm = String(old.name || rec.name || eu.displayName || "").trim(), full = () => Object.keys(F).every(k => V[k]);
      const save = () => p.exists ? ref.update(V) : ref.get().then(d => d.exists ? ref.update(V) : ref.set({email: em, name: (nm || em.split("@")[0]).slice(0, 80), handle: "", bio: "", role, joined: new Date(), lastSeen: firebase.firestore.FieldValue.serverTimestamp(), ...V}));
      const kept = Object.keys(F).every(k => old[k] === V[k]); let three = !full();
      if (!three && !kept) await save().catch(() => {});   // known from the approval: no need to ask
      // the rest: what is missing, and where on «صفحتي» it is filled in
      const NOU = /^(خريج إعدادية|بلا مرحلة)$/.test(V.stage || ""), rest = [], need = (ok, t, how, url) => { if (!ok) rest.push([t, how, url || "/account.html#edit"]); };
      need(nm.split(/\s+/).filter(Boolean).length >= 3, ["الاسم الثلاثي", "Full name (three parts)"], ["اكتبه في خانة «الاسم الثلاثي».", "Type it in the “Full name” box."]);
      need(chosen(old.handle, em), ["اسم المستخدم (يوزر) من اختيارك", "A username of your choice"], ["اكتبه في خانة «اسم المستخدم» بأحرف إنجليزية صغيرة، مثل ali_k.", "Type it in the “Username” box in small letters, e.g. ali_k."]);
      need(NOU || raw("univ") || rec.inst || rec.institution, tch ? ["الجامعة أو المؤسسة", "University or institution"] : ["الجامعة", "University"], ["اخترها من القائمة في «معلوماتك الدراسية».", "Choose it from the list under “Your academic details”."]);
      need(NOU || raw("dept"), ["القسم", "Department"], ["اختره من القائمة في «معلوماتك الدراسية».", "Choose it from the list under “Your academic details”."]);
      need(NOU || raw("spec"), ["التخصص", "Specialisation"], ["اختره من القائمة في «معلوماتك الدراسية».", "Choose it from the list under “Your academic details”."]);
      const total = () => (three ? Object.keys(F).filter(k => !V[k]).length || 1 : 0) + rest.length;
      if (!three && !rest.length) { ls.set(K, "ok"); SRC.det = []; merge("det"); clearInterval(detT); return; }
      const first = nm.split(/\s+/)[0] || "";
      if (now - wn >= H24) { ls.set(KN, now);
        const names = [...(three ? Object.keys(F).filter(k => !V[k]).map(k => F[k][0]) : []), ...rest.map(x => x[0])].map(x => x[en() ? 1 : 0]);
        const it = {key: "d:" + Math.floor(now / H24), nw: true, at: now, em: "📋", title: en() ? "Your profile is incomplete" : `${first ? "مرحباً " + first + "، " : ""}ملفك غير مكتمل`,
          body: (en() ? "Missing: " : "ينقصك: ") + names.join(en() ? ", " : "، ") + (en() ? ". Tap to complete it." : ". اضغط لإكماله."), url: "/account.html#edit"};
        SRC.det = [it]; merge("det"); deviceNote(it); }
      if (now - was < H3) return;
      ls.set(K, now); detWindow();

      function detWindow() {
        const css = document.createElement("style"); css.textContent = `#mhk-dt{position:fixed;inset:0;z-index:99980;display:flex;align-items:center;justify-content:center;padding:14px;background:rgba(6,19,28,.62)}
#mhk-dt form{width:min(540px,100%);max-height:92vh;overflow:auto;box-sizing:border-box;background:#fff;color:#14202b;border-radius:18px;padding:20px;box-shadow:0 18px 60px rgba(0,0,0,.4);line-height:1.6}
html[data-theme=dark] #mhk-dt form{background:#16232d;color:#e8eef2}#mhk-dt h2{margin:0 0 6px;font-size:21px;border:0;padding:0}#mhk-dt h3{margin:14px 0 6px;font-size:16.5px;border:0;padding:0}#mhk-dt p{margin:0 0 10px;font-size:15px}
#mhk-dt fieldset{border:0;margin:0 0 10px;padding:0;display:flex;flex-wrap:wrap;gap:8px}#mhk-dt legend{font-weight:700;padding:0;margin-bottom:6px}
#mhk-dt button,#mhk-dt .a{font:inherit;box-sizing:border-box;min-height:44px;padding:7px 16px;border-radius:999px;border:1.5px solid rgba(127,127,127,.5);background:transparent;color:inherit;cursor:pointer;text-decoration:none;text-align:center}#mhk-dt [aria-pressed=true]{background:#2e6db4;border-color:#2e6db4;color:#fff;font-weight:700}
#mhk-dt ul{margin:0 0 10px;padding:0;list-style:none}#mhk-dt li{padding:8px 0;border-bottom:1px solid rgba(127,127,127,.25);font-size:15px}#mhk-dt li small{display:block;opacity:.8;font-size:13.5px}#mhk-dt ol{margin:0 0 10px;padding-inline-start:22px;font-size:15px}
#mhk-dt .f{display:flex;flex-wrap:wrap;gap:10px;margin-top:12px}#mhk-dt .go{flex:1 1 180px;background:#b9541f;border-color:#b9541f;color:#fff;font-weight:700}#mhk-dt [disabled]{opacity:.45;cursor:not-allowed}#mhk-dt .e{color:#c62828;margin:6px 0 0}#mhk-dt .k{color:#1f8a4c;font-weight:700}`;
        document.head.appendChild(css);
        const box = document.createElement("div"); box.id = "mhk-dt"; const back = document.activeElement;
        const close = () => { removeEventListener("keydown", key); box.remove(); css.remove(); if (back && back.focus) back.focus(); };
        const key = e => { if (e.key === "Escape") return close(); if (e.key !== "Tab") return;
          const B = [...box.querySelectorAll("button:not([disabled]),a")], i = B.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === B.length - 1 || i < 0) { e.preventDefault(); B[e.shiftKey ? B.length - 1 : 0].focus(); } };
        const paint = saved => {
          box.innerHTML = `<form role="dialog" aria-modal="true" aria-labelledby="mhk-dt-h"><h2 id="mhk-dt-h">👋 ${bi("مرحباً" + (first ? " " + esc(first) : ""), "Welcome" + (first ? " " + esc(first) : ""))}</h2>
            ${saved ? `<p class="k" role="status">✅ ${tch ? bi("حُفظ لقبك العلمي.", "Your academic title is saved.") : bi("حُفظت بياناتك الدراسية.", "Your study details are saved.")}</p>` : `<p>${tch ? bi("أهلاً بك أستاذاً في بوابة الهندسة الكهربائية. ملفك غير مكتمل، وإكماله يعرّف طلابك بك وبجهة عملك وتخصصك.", "Welcome to the Electrical Engineering Hub. Your profile is incomplete; completing it tells your students who you are, where you work and your specialisation.") : bi("أهلاً بك في بوابة الهندسة الكهربائية. ملفك غير مكتمل، وإكماله يساعد أستاذك على إضافتك إلى الامتحانات والشُّعب الصحيحة.", "Welcome to the Electrical Engineering Hub. Your profile is incomplete; completing it helps your teacher add you to the right exams and classes.")}</p>`}
            ${three ? `<h3>🎓 ${tch ? bi("اختر لقبك العلمي من هنا", "Choose your academic title here") : bi("اختر بياناتك الدراسية من هنا", "Choose your study details here")}</h3>` + Object.keys(F).map(k => `<fieldset><legend>${bi(...F[k][0])}</legend>${F[k][1].map(([x, y]) => `<button type="button" data-k="${k}" data-v="${x}" aria-pressed="${V[k] === x}">${bi(x, y)}</button>`).join("")}</fieldset>`).join("") + `<button type="submit" class="go" style="width:100%"${full() ? "" : " disabled"}>${tch ? bi("حفظ اللقب العلمي", "Save academic title") : bi("حفظ البيانات الدراسية", "Save study details")}</button>` : ""}
            ${rest.length ? `<h3>📋 ${bi(three ? "وينقص ملفك أيضاً" : "ما ينقص ملفك", three ? "Also missing" : "What is missing")} (${rest.length})</h3><ul>${rest.map(([t, h]) => `<li>🔴 <b>${bi(...t)}</b><small>${bi(...h)}</small></li>`).join("")}</ul>
              <h3>🧭 ${bi("كيفية الإكمال", "How to complete it")}</h3><ol><li>${bi("اضغط «إكمال الملف الآن»، فتُفتح نافذة «تعديل الملف» في «صفحتي».", "Press “Complete my profile”; “Edit profile” opens on My page.")}</li><li>${bi("املأ الخانات المذكورة أعلاه.", "Fill in the boxes listed above.")}</li><li>${bi("اضغط «حفظ» أسفل النافذة.", "Press “Save” at the bottom.")}</li></ol>` : ""}
            <div class="f">${rest.length ? `<a class="a go" href="${rest.length === 1 ? rest[0][2] : "/account.html#edit"}" data-go>✏️ ${bi("إكمال الملف الآن", "Complete my profile")}</a>` : ""}
              ${"Notification" in window && Notification.permission === "default" ? `<button type="button" data-n>🔔 ${bi("تفعيل الإشعارات", "Turn on notifications")}</button>` : ""}
              <button type="button" data-later>${saved && !rest.length ? bi("إغلاق", "Close") : bi("لاحقاً", "Later")}</button></div><p class="e" role="alert"></p></form>`;
          box.firstElementChild.onsubmit = async e => { e.preventDefault(); if (!full()) return; const ok = box.querySelector("[type=submit]"); ok.disabled = true;
            try { await save(); three = false; if (!rest.length) { ls.set(K, "ok"); SRC.det = []; merge("det"); close(); if (ON_ME) location.reload(); return; } paint(true); box.querySelector("a,button").focus(); }
            catch (x) { ok.disabled = false; box.querySelector(".e").textContent = (en() ? "Not saved: " : "لم تُحفظ البيانات: ") + (x.code || x); } };
        };
        box.onclick = e => { const b = e.target.closest("button,a"); if (!b) return; if ("later" in b.dataset) return close();
          if ("go" in b.dataset) { if (ON_ME) setTimeout(() => location.reload(), 0); return; }   // already on My page: reopen it at the form
          if ("n" in b.dataset) { unlock(); Notification.requestPermission().then(() => b.remove()).catch(() => {}); return; }
          const k = b.dataset.k; if (!k) return; V[k] = b.dataset.v; if (k === "stage" && /^(خريج|بلا)/.test(V.stage)) { V.section = "بدون شعبة"; V.shift = V.stage === "بلا مرحلة" ? "بلا" : "متخرج"; } box.querySelectorAll("[data-k]").forEach(x => x.setAttribute("aria-pressed", V[x.dataset.k] === x.dataset.v)); box.querySelector("[type=submit]").disabled = !full(); };
        paint(); document.body.appendChild(box); addEventListener("keydown", key); box.querySelector("button:not([disabled]),a").focus();
      }
    } finally { detOn = false; }
  }

  /* ---------- who I am: label and photo ---------- */
  const autoHandle = em => low(em).split("@")[0].replace(/[^a-z0-9_.]/g, "").slice(0, 16).padEnd(3, "0");
  // a handle the person chose (not the one made from the email at first sign-in)
  const chosen = (h, em) => { if (!h) return false; const a = autoHandle(em); return h !== a && !(new RegExp("^" + a.slice(0, 15).replace(/\./g, "\\.") + "\\d{4}$").test(h)); };
  const shortName = n => { const w = String(n || "").trim().split(/\s+/); let t = w[0] || ""; if (w[1] && (t + " " + w[1]).length <= 14) t += " " + w[1]; return t.length > 14 ? t.slice(0, 13) + "…" : t; };
  const gPhoto = u => { const p = u && u.photoURL || (u && (u.providerData || []).map(x => x.photoURL).find(Boolean)) || ""; return /^https:\/\//.test(p) ? p.replace(/=s\d+-c$/, "=s128-c") : ""; };
  let SU = null, ME = {label: "", photo: ""};
  const missDot = () => { const n = SU ? +ls.get("mhk-miss:" + low(SU.email), 0) : 0;
    return n ? `<i class="mhk-miss" title="${en() ? "Your profile is incomplete" : "ملفك ناقص، أكمله"}" style="position:absolute;top:-2px;inset-inline-end:-2px;width:11px;height:11px;border-radius:50%;background:#e53935;border:2px solid #fff"></i>` : ""; };
  const avHtml0 = () => ME.photo ? `<img class="mhk-av" src="${esc(ME.photo)}" alt="" referrerpolicy="no-referrer">`
    : `<span class="mhk-av">${esc((ME.label.replace(/^@/, "")[0] || "?").toUpperCase())}</span>`;
  const avHtml = () => `<span style="position:relative;display:inline-flex">${avHtml0()}${missDot()}</span>`;
  function paint() {
    if (!SU) return;
    const acc = $("acc"), acct = $("acct");
    if (acc) {
      let a = acc.querySelector("a.accb");
      if (!a) { a = document.createElement("a"); a.className = "accb"; a.href = "/account.html"; acc.prepend(a); }
      const SNv = window.SiteNav, mlv = SNv ? SNv.myLevel() : {n: 0};
      const html = avHtml() + `<bdi>${SNv && mlv.n >= 2 ? SNv.nameHTML(ME.label, mlv.role, mlv.n, esc(ME.label)) : esc(ME.label)}</bdi>`;
      if (a.dataset.me !== html) { a.dataset.me = html; a.innerHTML = html; a.classList.add("mhk-me"); a.title = SU.displayName || SU.email || ""; }
    }
    if (acct && acct.classList.contains("in")) {
      let i = acct.querySelector(".mhk-av"); if (i) i.remove(); acct.insertAdjacentHTML("afterbegin", avHtml());
      const l = $("acctl"); if (l && l.textContent !== ME.label) l.textContent = ME.label;
    }
    placeBell();
  }
  const setMe = (label, photo) => { ME = {label: label || ME.label, photo: photo || ""}; if (SU) ls.set("mhk-me:" + low(SU.email), ME); paint(); };

  // the public role card (exam project roleOf/{sha256(email)}): role only, read by pages where the exam section is not signed in
  const sha = async t => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t))), b => b.toString(16).padStart(2, "0")).join("");
  async function roleCard(db, em, r, onlyIfDiff) { try { const ref = db.collection("roleOf").doc(await sha(low(em)));
    if (onlyIfDiff) { const d = await ref.get(); if (d.exists && d.data().r === r) return; }
    await ref.set({r, at: firebase.firestore.FieldValue.serverTimestamp()}); } catch (e) {}
    // the site copy of the role (roles/{email}, staff/{email} for teachers): written only by the developer or a teacher (the rules say so)
    if (!onlyIfDiff) try { const sd = firebase.firestore(), e2 = low(em), TS = firebase.firestore.FieldValue.serverTimestamp(); await sd.collection("roles").doc(e2).set({r, at: TS});
      if (r === "tch") await sd.collection("staff").doc(e2).set({at: TS}).catch(() => {}); else await sd.collection("staff").doc(e2).delete().catch(() => {}); } catch (e) {} }
  /* ---------- verification requests: by hand, automatic, or automatic for a while ----------
     The developer chooses for students and for teachers (site project config/verify, the ⚙️ beside each list in the requests
     panel); a copy the rules can read sits in the exam project (settings/verify). A request that passes the check is accepted at
     once, on the person's own page (the rules check it again) or, failing that, by the developer's open page. Any other request waits for him.
     The student check is about completeness (real full name, every field). A teacher also needs a university email. */
  const UNI = /^[^@\s]+@(?:[a-z0-9-]+\.)+(?:edu|ac)(?:\.[a-z]{2})?$/, STUMAIL = /@(?:st|std|stu|stud|student|students)\./;
  const V = window.MHKVerify = {
    cfg: null,
    on: k => { if (k !== "stu") return false; const c = V.cfg && V.cfg[k]; return !!c && (c.mode === "auto" || (c.mode === "temp" && +c.until > Date.now())); },
    load: async () => { try { const d = await firebase.firestore().collection("config").doc("verify").get(); V.cfg = d.exists ? d.data() : {}; } catch (e) { V.cfg = V.cfg || {}; } return V.cfg; },
    // what stops a request from being accepted automatically: [[Arabic, English], …]; empty = accepted
    why: (k, r, em) => { const out = [], t = x => String(r[x] || "").trim(), w = t("name").split(/\s+/);
      if (w.length < 3 || w.some(x => x.length < 2 || !/^[\u0621-\u0652A-Za-z'’-]+$/.test(x) || /^(.)\1+$/.test(x)) || new Set(w).size < 2) out.push(["الاسم ليس ثلاثياً صحيحاً", "not a proper three-part name"]);
      const need = k === "stu" ? {univ: ["الجامعة", "university"], college: ["الكلية", "college"], dept: ["القسم", "department"], spec: ["التخصص", "specialisation"], stage: ["المرحلة", "year"], section: ["الشعبة", "section"], shift: ["الدراسة", "study"]}
        : {inst: ["الجامعة", "university"], college: ["الكلية", "college"], dept: ["القسم", "department"], title: ["اللقب العلمي", "academic title"], spec: ["التخصص", "specialisation"], examSubj: ["المادة", "subject"]};
      Object.keys(need).forEach(f => { if (t(f).length < (/^(section|shift)$/.test(f) ? 1 : 2)) out.push([need[f][0] + " غير مكتوب", need[f][1] + " missing"]); });
      if (k === "tch") { if (t("title") === "أخرى") out.push(["اللقب العلمي غير محدد", "academic title not specified"]);
        if (!UNI.test(low(em)) || STUMAIL.test(low(em))) out.push(["البريد ليس بريداً جامعياً لأستاذ", "not a university staff email"]); }
      return out; },
    pick: (r, ks) => { const o = {}; ks.forEach(k => { if (r[k]) o[k] = r[k]; }); return o; },
    SK: ["name", "univ", "college", "dept", "spec", "stage", "section", "shift", "ay", "sno", "phone"],
    TK: ["name", "title", "inst", "college", "dept", "gen", "spec", "subjects", "examSubj", "stage", "phone", "note"],
    dir: t => ({name: t.name || "", title: t.title || "", inst: t.inst || "", college: t.college || "", dept: t.dept || "", spec: t.spec || "", examSubj: t.examSubj || ""}),
    // the person's own page: true when the account became verified at once; false = send the request as usual
    self: async (k, db, em, o) => { await V.load(); if (!V.on(k) || (k === "stu" && o.to) || V.why(k, o, em).length) return false;
      const at = firebase.firestore.FieldValue.serverTimestamp(), b = db.batch();
      try {
        if (k === "stu") { b.set(db.collection("studentRequests").doc(em), {...o, status: "auto"}); b.set(db.collection("approved").doc(em), {...V.pick(o, V.SK), by: "auto", via: "auto", at}); }
        else { b.set(db.collection("teacherRequests").doc(em), {...o, status: "auto"}); b.set(db.collection("teachers").doc(em), {...V.pick(o, V.TK), banks: [], by: "auto", via: "auto", at}); b.set(db.collection("teacherDir").doc(em), V.dir(o)); }
        await b.commit(); } catch (e) { return false; }
      await roleCard(db, em, k); if (window.MHKA) window.MHKA.send("auto", (k === "stu" ? "طالب موثّق: " : "أستاذ موثّق: ") + o.name, {name: o.name, force: 1});
      return true; }
  };
  // the developer or a teacher accepts one request
  async function acceptReq(db, stu, id, by, via) {
    if (!stu && via === "auto") throw new Error("teacher-manual-only");
    const FV = firebase.firestore.FieldValue, col = stu ? "studentRequests" : "teacherRequests", r = (await db.collection(col).doc(id).get()).data() || {}, extra = via ? {via} : {};
    if (stu) { const d0 = new Date(), y0 = d0.getMonth() >= 8 ? d0.getFullYear() : d0.getFullYear() - 1, prof = V.pick(r, V.SK);
      await db.collection("approved").doc(id).set({...prof, ay: prof.ay || `${y0}-${y0 + 1}`, by, ...extra, at: FV.serverTimestamp()}); await roleCard(db, id, "stu"); }
    else { const prof = V.pick(r, V.TK), tdoc = {...prof, name: prof.name || "", banks: [], by, ...extra, at: FV.serverTimestamp()};
      await db.collection("teachers").doc(id).set(tdoc); await db.collection("teacherDir").doc(id).set(V.dir(tdoc)).catch(() => {}); await roleCard(db, id, "tch"); }
    await db.collection(col).doc(id).update({status: "approved"});
  }
  /* ---------- the bell ---------- */
  let bell = null, panel = null, items = [], count = 0, EU = null, linked = false, EXDB = null, EXU = null;
  let rqb = null;   // 📥 beside the bell on every page while requests wait (developer, and teachers asked by their students)
  function placeRq() { const n = SU ? SRC.vreq.length + SRC.preq.length + (linked ? 0 : SRC.alr.filter(i => i.viaReq).length) : 0;
    if (!n || !bell) { if (rqb) rqb.remove(); rqb = null; return; }
    if (!rqb) { rqb = document.createElement("a"); rqb.className = "mhk-bell mhk-rq"; rqb.style.textDecoration = "none"; }
    const own = OWN.includes(low(SU.email)), h = `📥<b>${n > 99 ? "99+" : n}</b>`; rqb.href = own ? "/exam/teacher.html?admin#tab=req" : "/exam/teacher.html#requests";
    rqb.title = en() ? `${n} request(s) waiting for you` : `طلبات بانتظارك: ${n}`; rqb.setAttribute("aria-label", rqb.title); if (rqb.dataset.h !== h) { rqb.dataset.h = h; rqb.innerHTML = h; }
    if (bell.nextSibling !== rqb) bell.after(rqb); }
  function placeBell() { placeBell0(); placeRq(); placeMsg(); placeEdit(); }
  // «تعديل الملف» beside the messages on every page, for every signed-in person whatever their role
  let edb = null;
  function placeEdit() {
    if (!SU || !msb) { if (edb) edb.remove(); edb = null; return; }
    if (!edb) { edb = document.createElement("a"); edb.className = "mhk-bell mhk-edit"; edb.style.textDecoration = "none"; edb.href = "/account.html#edit"; edb.textContent = "✏️"; }
    edb.title = en() ? "Edit profile" : "تعديل الملف"; edb.setAttribute("aria-label", edb.title);
    if (msb.nextSibling !== edb) msb.after(edb); }
  // «الرسائل» beside the bell on every page: the number of chats with unread messages, plus those waiting for my reply
  let msb = null;
  function placeMsg() {
    if (!SU || !bell) { if (msb) msb.remove(); msb = null; return; }
    if (!msb) { msb = document.createElement("a"); msb.className = "mhk-bell mhk-msg"; msb.style.textDecoration = "none"; msb.href = "/account.html#me-chat"; }
    const un = SRC.chat.filter(i => !/^w:/.test(i.key)).length, wt = SRC.chat.filter(i => /^w:/.test(i.key)).length, n = un + wt;
    const h = "✉️" + (n ? `<b${wt && !un ? ' style="background:#b45309"' : ""}>${n > 99 ? "99+" : n}</b>` : "");
    msb.title = en() ? `Messages${un ? ` · ${un} unread` : ""}${wt ? ` · ${wt} awaiting your reply` : ""}` : `الرسائل${un ? ` · غير مقروءة: ${un}` : ""}${wt ? ` · بانتظار ردك: ${wt}` : ""}`;
    msb.setAttribute("aria-label", msb.title); if (msb.dataset.h !== h) { msb.dataset.h = h; msb.innerHTML = h; }
    const after = rqb && rqb.parentNode ? rqb : bell; if (after.nextSibling !== msb) after.after(msb); }
  function placeBell0() {
    if (!SU) { if (bell) bell.remove(); bell = null; return; }
    const acc = $("acc"), acct = $("acct"), host = acc || acct; if (!host) return;
    if (!bell) { bell = document.createElement("button"); bell.type = "button"; bell.className = "mhk-bell"; bell.onclick = e => { e.stopPropagation(); toggle(); }; }
    bell.title = en() ? "Notifications" : "الإشعارات"; bell.setAttribute("aria-label", bell.title);
    bell.innerHTML = "🔔" + (count ? `<b>${count > 99 ? "99+" : count}</b>` : "");
    if (acc) { if (bell.parentNode !== acc || acc.firstChild !== bell) acc.prepend(bell); }
    else if (bell.nextSibling !== acct && bell.nextSibling !== rqb) acct.before(bell);
  }
  // a short two-tone chime, made on the spot (no sound file to download)
  let AC = null;
  const unlock = () => { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === "suspended") AC.resume(); } catch (e) {} };
  ["pointerdown", "keydown", "touchstart"].forEach(t => addEventListener(t, unlock, {once: true, passive: true}));
  function chime() {
    try { unlock(); if (!AC) return; const t = AC.currentTime;
      [[880, 0], [1318.5, .14]].forEach(([f, d]) => { const o = AC.createOscillator(), g = AC.createGain(); o.type = "sine"; o.frequency.value = f;
        g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(.22, t + d + .02); g.gain.exponentialRampToValueAtTime(.001, t + d + .45);
        o.connect(g).connect(AC.destination); o.start(t + d); o.stop(t + d + .5); }); } catch (e) {}
    try { navigator.vibrate && navigator.vibrate([120, 60, 120]); } catch (e) {}
  }
  async function deviceNote(it) {
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    const title = it.title, opt = {body: it.body || "", icon: "/icons/icon-192.png", badge: "/icons/icon-192.png", tag: it.key, renotify: true, data: {url: it.url}};
    try { const r = navigator.serviceWorker && await navigator.serviceWorker.getRegistration(); if (r) { await r.showNotification(title, opt); return; } } catch (e) {}
    try { const n = new Notification(title, opt); n.onclick = () => { focus(); location.href = it.url; }; } catch (e) {}
  }
  // the three sources each keep their list; together they make the bell
  // A class section in words: course · year · section · study (morning or evening)
  const classLabel = (c, en) => [c.subjectName, c.stage && (en ? "Year " : "المرحلة ") + c.stage, c.section && (en ? "Section " : "شعبة ") + c.section, c.shift].filter(Boolean).join(" · ");
  // Before joining a section: the student's own year, section and study (profile) against the section's.
  // → {bad: [[k, Arabic, English, section's value, mine]], miss: [[k, Arabic, English]], other: the student's own section of this course,
  //    old: requests to other sections of this course still waiting, full: the section names a year and a letter (so a match means something)}
  const JK = [["stage", "المرحلة", "year"], ["section", "الشعبة", "section"], ["shift", "الدراسة (صباحي/مسائي)", "study (morning/evening)"]];
  const YRS = ["الأولى", "الثانية", "الثالثة", "الرابعة", "الخامسة", "ماجستير", "دكتوراه"];   // a course may carry another text here (a summer course): not compared
  const fitOf = (p, cls) => { const v = (o, k) => String(o[k] || "").trim(), yr = YRS.includes(v(cls, "stage")), r = {bad: [], miss: [], full: yr && !!v(cls, "section")};
    JK.forEach(([k, a, e]) => { if (!v(cls, k) || (k === "stage" && !yr)) return; if (!v(p, k)) r.miss.push([k, a, e]); else if (v(p, k) !== v(cls, k)) r.bad.push([k, a, e, v(cls, k), v(p, k)]); }); return r; };
  const joinJudge = async (db, uid, cls, cid, own) => {
    const p = own || await db.collection("profiles").doc(uid).get({source: "server"}).then(d => d.data() || {}), r = {...fitOf(p, cls), other: null, old: []};
    const q = await db.collectionGroup("members").where("uid", "==", uid).get().catch(() => ({docs: []}));
    await Promise.all(q.docs.filter(d => d.ref.parent.parent.id !== cid && /^(approved|pending)$/.test(d.data().status)).map(async d => {
      const c = await d.ref.parent.parent.get().then(x => x.data()).catch(() => null); if (!c || !c.subjectId || c.subjectId !== cls.subjectId) return;
      if (d.data().status === "approved") r.other = c; else r.old.push({ref: d.ref, c}); }));
    return r;
  };
  window.MHKJoin = {judge: joinJudge, label: classLabel};
  const SRC = {cqr: [], cqd: [], sys: [], chat: [], mark: [], cls: [], rank: [], grp: [], req: [], sim: [], upd: [], feed: [], gm: [], creq: [], add: [], det: [], flt: [], prp: [], vreq: [], preq: [], alr: [], phn: [], pls: [], pmr: [], pmd: [], png: [], dep: []};
  const t0 = x => x && x.toMillis ? x.toMillis() : 0;
  const PRIMED = {};   // a source rings only from its second reading on: what was already waiting shows as a count, without a burst of sounds
  function merge(src) {
    const old = new Set(items.filter(i => i.nw).map(i => i.key)); let loud = !src || PRIMED[src]; if (src) PRIMED[src] = true;
    items = [].concat(SRC.sys, SRC.chat, SRC.mark, SRC.cls, SRC.rank, SRC.grp, SRC.req, SRC.sim, SRC.upd, SRC.feed, SRC.creq, SRC.add, SRC.gm, SRC.det, SRC.flt, SRC.prp, SRC.vreq, SRC.preq, SRC.pls, SRC.pmr, SRC.pmd, SRC.png, SRC.phn, SRC.dep, SRC.alr.filter(i => !(linked && i.viaReq))).sort((a, b) => b.at - a.at);
    let fresh = items.filter(i => i.nw && !old.has(i.key));
    // a waiting request rings the first time this device sees it, also when it arrived while the site was closed
    if (src === "vreq" || src === "preq" || src === "pmr") { const seen = ls.get("mhk-rqseen", {}), k = i => i.key + "@" + i.at, nu = SRC[src].filter(i => !seen[k(i)]);
      if (nu.length) { if (!loud) { loud = true; fresh = nu; } nu.forEach(i => seen[k(i)] = 1); ls.set("mhk-rqseen", Object.fromEntries(Object.entries(seen).slice(-200))); } }
    count = items.filter(i => i.nw).reduce((a, i) => a + (i.n || 1), 0);
    placeBell();
    if (!ON_ME) try { document.title = (count ? `(${count}) ` : "") + document.title.replace(/^\(\d+\+?\) /, ""); } catch (e) {}
    if (panel) drawPanel();
    if (loud && src && fresh.length) { chime(); if (bell) { bell.classList.remove("ring"); void bell.offsetWidth; bell.classList.add("ring"); } fresh.slice(0, 3).forEach(deviceNote); }
  }
  const PC = {};
  // Every read counts against the free daily quota, and this file runs on every page: what changes rarely is kept a while.
  const sget = k => { try { const x = JSON.parse(sessionStorage.getItem(k) || "null"); return x && Date.now() - x.t < 30 * 60e3 ? x.v : null; } catch (e) { return null; } };
  const sset = (k, v) => { try { sessionStorage.setItem(k, JSON.stringify({t: Date.now(), v})); } catch (e) {} };
  const profOf = (db, uid) => PC[uid] || (PC[uid] = (async () => { const k = "mhk-pc:" + ((SU || {}).uid || "") + ":" + uid, c = sget(k); if (c) return c;
    const p = await db.collection("profiles").doc(uid).get().then(d => d.exists ? d.data() : {}).catch(() => null); if (!p) return {};
    const v = {name: p.name || "", handle: p.handle || "", photo: p.photo || ""}; sset(k, v); return v; })());
  function listen(ea, eu) {
    const db = ea.firestore(), un = []; let TR = null;
    const tchRec = () => TR || (TR = db.collection("teachers").doc(low(eu.email)).get());   // asked once a page
    const MINE = new Set(); let feedDraw = null;   // the sections I am in or asked for (from the listener below)
    // notices from the portal's information system (sent by the developer from the dashboard): notices/{uid}/n/{id}
    un.push(db.collection("notices").doc(eu.uid).collection("n").where("read", "==", false).live(q => {
      SRC.sys = q.docs.map(d => { const x = d.data(); return {key: "n:" + d.id, nw: true, at: t0(x.at), em: "📢",
        title: (en() ? "Portal information system · " : "نظام معلومات البوابة · ") + (x.title || ""), body: String(x.text || "").split("\n").filter(Boolean).slice(0, 2).join(" · ").slice(0, 140),
        url: location.pathname + location.search + "#notice=" + d.id}; });
      merge("sys"); noticeFromHash(); }, () => {}));
    un.push(db.collection("chats").where("members", "array-contains", eu.uid).live(async q => {
      const IGN = ls.get("mhk-ign:" + eu.uid, {});
      // delivered: this device now has the newest message of each chat (the sender sees ✓✓)
      q.docs.forEach(d => { const c = d.data(), at = t0(c.at), k = d.id + ":" + at;
        if (c.by && c.by !== eu.uid && at && !(t0((c.dlv || {})[eu.uid]) >= at) && !DLV[k]) { DLV[k] = 1;
          d.ref.update({["dlv." + eu.uid]: firebase.firestore.FieldValue.serverTimestamp()}).catch(() => {}); } });
      SRC.chat = await Promise.all(q.docs.map(async d => { const c = d.data(), n = (c.unread && c.unread[eu.uid]) || 0;
        // read but not answered: the other person wrote last, and it was not set aside with «تجاهل»
        const waits = !n && c.by && c.by !== eu.uid && c.last && !(IGN[d.id] >= t0(c.at));
        if (!n && !waits) return null;
        const o = (c.members || []).find(x => x !== eu.uid), p = await profOf(db, o);
        if (waits) { const url = "/account.html" + (p.handle ? "?chat=" + encodeURIComponent(p.handle) : "") + "#me-chat";
          return {key: "w:" + d.id + ":" + t0(c.at), nw: true, at: t0(c.at), ic: p.photo || "", em: "⏳",
            title: (en() ? "Awaiting your reply · " : "رسالة بانتظار ردك · ") + (p.name || ""), body: c.last || "",
            url, acts: [["rep", url, en() ? "Reply" : "الرد"], ["ign", d.id + "|" + t0(c.at), en() ? "Dismiss" : "تجاهل"]]}; }
        return {key: "c:" + d.id + ":" + t0(c.at), nw: true, n, at: t0(c.at), ic: p.photo || "", em: "💬",
          title: (p.name || (en() ? "New message" : "رسالة جديدة")) + (n > 1 ? ` (${n})` : ""), body: c.last || "",
          url: "/account.html" + (p.handle ? "?chat=" + encodeURIComponent(p.handle) : "") + "#me-chat"}; })).then(a => a.filter(Boolean));
      merge("chat"); }, () => {}));
    const CN = {};
    const clsName = cid => !cid ? Promise.resolve("") : CN[cid] || (CN[cid] = db.collection("classes").doc(cid).get().then(c => c.exists ? c.data().name || "" : "").catch(() => ""));
    un.push(db.collection("examResults").doc(eu.uid).collection("r").orderBy("at", "desc").limit(8).live(async q => {
      const seen = ls.get("exam-seen-msgs", {});
      SRC.mark = (await Promise.all(q.docs.filter(d => !seen[d.id]).map(async d => { const r = d.data(), t = r.title || {}; const nm = (en() ? t.en : t.ar) || t.ar || t.en || "", cn = await clsName(r.classId), gn = !cn && r.groupName || "";
        return {key: "m:" + d.id, nw: true, at: t0(r.at), em: "📝",
          title: en() ? `${r.from || "Your teacher"} sent your mark${cn || gn ? " in " + (cn || gn) : ""}` : `أرسل لك ${r.from ? "الأستاذ " + r.from : "أستاذك"} درجتك${cn ? " في شعبة " + cn : gn ? " في مجموعة " + gn : ""}`,
          body: `${r.subject ? r.subject + " · " : ""}${nm ? nm + " · " : ""}${r.mark ?? "—"} / ${r.weight ?? "—"}`, url: "/account.html#me-msgs"}; })));
      merge("mark"); }, () => {}));
    // a new class opened by a teacher: every verified student hears of it (last 14 days) and may ask to join
    // read at most every 30 minutes (it used to cost up to 45 reads on every page)
    (async () => { const FK = "mhk-cfc:" + eu.uid, em = low(eu.email), since = Date.now() - 14 * 864e5; let k = ls.get(FK, null);
      if (!k || Date.now() - k.t > 30 * 60e3) { const q = await db.collection("classFeed").orderBy("at", "desc").limit(15).get(), pf = await db.collection("profiles").doc(eu.uid).get().then(x => x.data() || {});
        const L = (await Promise.all(q.docs.map(async d => { const c = d.data(), at = t0(c.at); if (low(c.ownerEmail) === em || at < since) return null;
          // the section's year, section letter and study (morning/evening), so a student asks only their own section
          const f = c.stage && c.section ? {} : await db.collection("classes").doc(d.id).get().then(x => x.data() || {}).catch(() => ({})), o = {...c, ...f};
          return {id: d.id, at, c: Object.fromEntries(["name", "teacher", "subjectName", "stage", "section", "shift"].map(x => [x, o[x] || ""]))}; }))).filter(Boolean);
        k = {t: Date.now(), me: {stage: pf.stage || "", section: pf.section || "", shift: pf.shift || ""}, L}; ls.set(FK, k); }
      feedDraw = () => { const seen = ls.get("mhk-cf:" + eu.uid, {}), me = k.me;
      SRC.feed = k.L.filter(d => !seen[d.id] && !MINE.has(d.id) && d.at >= since).map(d => { const c = d.c;
        const off = fitOf(me, c).bad.length > 0;
        return {key: "f:" + d.id, nw: !off, at: d.at, em: "📢", cf: d.id, c,
          title: en() ? `${c.teacher} opened a new class section: ${classLabel(c, 1)}` : `أنشأ الأستاذ ${c.teacher} شعبة دراسية جديدة: ${classLabel(c)}`,
          body: (en() ? `Course: ${c.subjectName || "—"} · Year: ${c.stage || "all"} · Section: ${c.section || "all"} · Study: ${c.shift ? (c.shift === "صباحي" ? "morning" : "evening") : "both"}. `
                     : `المقرر: ${c.subjectName || "—"} · المرحلة: ${c.stage || "الكل"} · الشعبة: ${c.section || "الكل"} · الدراسة: ${c.shift || "الصباحي والمسائي"}. `)
            + (off ? (en() ? "⚠️ This is not your year, section or study as in your profile, so you can't join it." : "⚠️ هذه ليست مرحلتك أو شعبتك أو دراستك حسب ملفك، فلا يمكنك الانضمام إليها.")
                   : (en() ? "This is your own section: press Join and your details are checked first." : "هذه شعبتك: اضغط «الانضمام» وتُطابَق معلومات ملفك أولاً.")),
          url: "/account.html", acts: [...(off ? [] : [["cjoin", d.id, en() ? "Join" : "الانضمام"]]), ["chide", d.id, en() ? "Hide" : "إخفاء"]]}; });
      merge("feed"); }; feedDraw(); })().catch(() => {});
    // (teacher) requests to join my classes, to accept or refuse from the bell
    (async () => { try {
      const em = low(eu.email); if (!(await tchRec()).exists && !OWN.includes(em)) return;
      const cs = await db.collection("classes").where("ownerEmail", "==", em).get(), per = {};
      cs.docs.forEach(c => un.push(c.ref.collection("members").where("status", "==", "pending").live(q => {
        if (!q.empty) window.MHKRoster.run(db, {id: c.id, ...c.data()}, em, e => roleCard(db, e, "stu")).then(n => { if (n) dispatchEvent(new Event("mhk-roster")); }).catch(() => {});   // names in the section's list go in by themselves
        per[c.id] = q.docs.map(m => { const x = m.data();
          return {key: "p:" + c.id + ":" + m.id, nw: true, at: t0(x.at), em: "🙋", cm: [c.id, m.id], x,
            title: en() ? `${x.name} asks to join ${c.data().name}` : `${x.name} يطلب الانضمام إلى شعبة ${c.data().name}`, body: x.email || "", url: "/exam/teacher.html",
            acts: [["cok", c.id + "|" + m.id, en() ? "Accept" : "قبول"], ["cno", c.id + "|" + m.id, en() ? "Refuse" : "رفض"]]}; });
        SRC.creq = [].concat(...Object.values(per)); merge("creq"); }, () => {})));
    } catch (e) {} })();
    // requests to become a verified student (to the developer, or to the teacher they were sent to) or teacher (developer):
    // accept or refuse right from the bell
    (async () => { try { await 0;   // OWN is declared further down
      const em = low(eu.email), own = OWN.includes(em); if (!own && !(await tchRec()).exists) return;
      const per = {s: [], t: []}, raw = {s: [], t: []}, tried = {};
      const auto = async () => { if (!own) return; for (const [k, w] of [["s", "stu"]]) for (const [id, r] of raw[k]) {
        if (!V.on(w) || tried[k + id] || (k === "s" && r.to) || V.why(w, r, id).length) continue; tried[k + id] = 1;
        await acceptReq(db, k === "s", id, em, "auto").catch(e => console.warn("auto", e.code || e)); } };
      const hold = (k, w) => per[k].filter(i => !(own && V.on(w) && raw[k].some(([id, r]) => i.key.endsWith(":" + id) && !(k === "s" && r.to) && !V.why(w, r, id).length)));   // about to be accepted: no ringing
      const put = () => { if (own && !V.cfg) return; SRC.vreq = hold("s", "stu").concat(hold("t", "tch")); merge("vreq"); auto(); };
      if (own) un.push(firebase.firestore().collection("config").doc("verify").live(d => { V.cfg = d.exists ? d.data() : {}; put(); }, () => { V.cfg = V.cfg || {}; put(); }));
      un.push((own ? db.collection("studentRequests").where("status", "==", "pending") : db.collection("studentRequests").where("to", "==", em).where("status", "==", "pending")).live(q => {
        raw.s = q.docs.map(d => [d.id, d.data()]); per.s = q.docs.map(d => { const r = d.data(); return {key: "sr:" + d.id, nw: true, at: t0(r.at), em: "🎓",
          title: en() ? `${r.name || d.id} asks to become a verified student` : `${r.name || d.id} يطلب التوثيق كطالب`,
          body: [r.univ, r.college, r.dept, r.stage, r.section, d.id].filter(Boolean).join(" · "), url: "/exam/teacher.html#requests",
          acts: [["sok", d.id, en() ? "Accept" : "قبول"], ["sno", d.id, en() ? "Refuse" : "رفض"]]}; }); put(); }, () => {}));
      if (own) un.push(db.collection("teacherRequests").where("status", "==", "pending").live(q => {
        raw.t = q.docs.map(d => [d.id, d.data()]); per.t = q.docs.map(d => { const r = d.data(), W = {crd: ["مقرراً للقسم", "the department's coordinator", "🗂️"], head: ["رئيساً للقسم", "head of department", "🏛️"]}[r.want];
          // a coordinator or head is appointed from the requests panel, where the department and level are set
          if (W) return {key: "tr:" + d.id, nw: true, at: t0(r.at), em: W[2], title: `${[r.title, r.name].filter(Boolean).join(" ") || d.id} ${en() ? "asks to become " + W[1] : "يطلب تعيينه " + W[0]}`, body: [r.inst, r.dept, d.id].filter(Boolean).join(" · "), url: "/exam/teacher.html?admin#tab=req", acts: [["tno", d.id, en() ? "Refuse" : "رفض"]]};
          return {key: "tr:" + d.id, nw: true, at: t0(r.at), em: "👨‍🏫",
          title: en() ? `${[r.title, r.name].filter(Boolean).join(" ") || d.id} asks to become a verified teacher` : `${[r.title, r.name].filter(Boolean).join(" ") || d.id} يطلب التوثيق كأستاذ`,
          body: [r.inst, r.dept, r.examSubj, d.id].filter(Boolean).join(" · ") + (en() ? " · question banks can be chosen later in the teacher panel" : " · تُختار بنوك الأسئلة لاحقاً من لوحة الأستاذ"), url: "/exam/teacher.html#requests",
          acts: [["tok", d.id, en() ? "Accept" : "قبول"], ["tno", d.id, en() ? "Refuse" : "رفض"]]}; }); put(); }, () => {}));
    } catch (e) {} })();
    // the department coordinator (exam/coordinator.html): the post and its level, promotions, and students' requests waiting
    (async () => { try { await 0;
      const em = low(eu.email), CK = "mhk-crd:" + em; let role = ""; try { role = localStorage.getItem("mhk-role:" + em) || ""; } catch (e) {}
      if (role === "tch" && !window.MHKV) { let stop = null;
        un.push(db.collection("coordinators").doc(em).live(d => { const c = d.exists ? d.data() : null, was = +ls.get(CK, 0) || 0; if (stop) { stop(); stop = null; } per.p = []; per.c = [];
          if (!c) { try { localStorage.removeItem(CK); } catch (e) {} return put(); } ls.set(CK, c.level);
          if (c.level !== was) per.p = [{key: "cl:" + c.level + ":" + t0(c.levelAt), nw: true, at: t0(c.levelAt) || Date.now(), em: "🗂️", title: was ? (en() ? `Coordinator: you are now at level ${c.level}` : `المقرر: صرت في المستوى ${c.level}`) : (en() ? "You are now the department's coordinator" : "تم تعيينك مقرراً للقسم"), body: en() ? "Open your dashboard to see your permissions" : "افتح لوحة المقرر لترى صلاحياتك", url: "/exam/coordinator.html"}]; put();
          stop = db.collection("depts").doc(c.did).collection("cases").where("status", "==", "new").limit(30).live(q => { per.c = q.docs.map(x => { const r = x.data(); return {key: "dc:" + x.id, keep: 1, nw: true, at: t0(r.at), em: "📨", title: en() ? `${r.n} sent the coordinator a request` : `طلب إلى المقرر من ${r.n}`, body: r.text || "", url: "/exam/coordinator.html#tab=cases"}; }); put(); }, () => {}); }, () => {}));
        un.push(() => stop && stop()); }
      // the head of the department and the coordinator's deputy: looked up at most every 30 minutes
      if (role === "tch" && !window.MHKV) (async () => { await 0; const PK = "mhk-post:" + em; let c = ls.get(PK, null);
        if (!c || Date.now() - c.t > 30 * 60e3) { const g = k => db.collection(k).doc(em).get().then(d => d.exists ? d.data() : null), [h, p] = await Promise.all([g("heads"), g("deputies")]), on = p && t0(p.until) > Date.now(); c = {t: Date.now(), k: h ? "head" : on ? "dep" : "", at: t0((h || p || {}).at), u: on ? t0(p.until) : 0}; ls.set(PK, c); }
        if (c.k) { per.o = [{key: "po:" + c.k + ":" + c.at, at: c.at || Date.now(), em: c.k === "head" ? "🏛️" : "🤝", title: c.k === "head" ? (en() ? "You are the head of the department on the portal" : "مُنحت صفة رئيس القسم في البوابة") : (en() ? "You are the coordinator's deputy" : "كُلّفت وكيلاً لمقرر القسم"), body: c.u ? (en() ? "Until " : "حتى ") + new Date(c.u).toLocaleDateString(en() ? "en-GB" : "ar-IQ") : "", url: "/exam/coordinator.html"}]; put(); } })().catch(() => {});
      // announcements to the department, and notes for this person alone: read at most every 30 minutes, to spare the daily limit
      const per = {p: [], c: [], a: [], o: []}, put = () => { const s = ls.get("mhk-dep-seen", {}); SRC.dep = [].concat(per.p, per.c, per.a, per.o).map(i => ({...i, nw: i.keep ? true : !s[i.key]})); merge("dep"); };
      if (role !== "stu" && role !== "tch") return; const K = "mhk-dep:" + eu.uid, norm = s => String(s || "").replace(/[\u064B-\u0652\u0640]/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/[^\p{L}\p{N}]+/gu, " ").trim().toLowerCase();
      const pull = async () => { let c = ls.get(K, null); if (!c || Date.now() - c.t > 30 * 60e3) { const p = await db.collection("profiles").doc(eu.uid).get().then(d => d.data() || {}), a = norm(p.univ).replace(/^(ال)?جامعه /, ""), b = norm(p.dept).replace(/^قسم /, ""); c = {t: Date.now(), L: []};   // the same key as CRD.did (exam/crd-core.js)
          if (a && b) { const D = db.collection("depts").doc((a + "~" + b).replace(/ /g, "-").slice(0, 200)), [q, m] = await Promise.all([D.collection("ann").orderBy("at", "desc").limit(6).get().catch(() => ({docs: []})), role === "stu" ? D.collection("people").doc(em).get().then(x => x.data() || {}).catch(() => ({})) : {}]);
            const me = m.stage ? m : p; q.docs.forEach(d => { const x = d.data(); if (x.by === em || !(x.to === "all" || x.to === role) || (role === "stu" && ["stage", "section", "shift"].some(k => x[k] && x[k] !== me[k])) || t0(x.at) < Date.now() - 21 * 864e5) return; c.L.push({key: "da:" + d.id, at: t0(x.at), em: "📢", title: (en() ? "Department · " : "القسم · ") + x.title, body: x.text || "", url: x.url || "/exam/dept.html#ann"}); });
            (m.msg || []).slice(-5).forEach(x => c.L.push({key: "dm:" + t0(x.at), at: t0(x.at), em: "🗂️", title: en() ? "From the department's coordinator" : "من مقرر القسم إليك", body: x.t || "", url: "/exam/dept.html#notes"})); }
          ls.set(K, c); } per.a = c.L; put(); };
      pull().catch(() => {}); const iv = setInterval(() => { if (!document.hidden) pull().catch(() => {}); }, 31 * 60e3); un.push(() => clearInterval(iv));
    } catch (e) {} })();
    // lab equipment faults: new reports on my devices (all of them for the developer), and news of the ones I sent
    (async () => { try { await 0;   // OWN is declared further down
      const em = low(eu.email), own = OWN.includes(em), per = {a: [], b: []}, put = () => { SRC.flt = per.a.concat(per.b); merge("flt"); };
      if (own || (await tchRec()).exists) un.push((own ? db.collection("faults").where("st", "==", "new") : db.collection("faults").where("ownerEmail", "==", em)).live(q => {
        per.a = q.docs.filter(d => d.data().st === "new").map(d => { const x = d.data(); return {key: "ft:" + d.id + ":" + t0(x.at), nw: true, at: t0(x.at), em: x.kind === "hot" ? "🔥" : "🚨",
          title: en() ? `Fault report: ${x.devName}` : `بلاغ عطل: ${x.devName}`, body: [x.lab, x.text, x.name].filter(Boolean).join(" · "), url: "/exam/devices.html"}; }); put(); }, () => {}));
      un.push(db.collection("faults").where("uid", "==", eu.uid).live(q => {
        per.b = q.docs.filter(d => d.data().st !== "new" && t0(d.data().upd) > Date.now() - 3 * 864e5).map(d => { const x = d.data(); return {key: "fm:" + d.id + ":" + x.st, nw: ls.get("mhk-flt:" + d.id, "") !== x.st + t0(x.upd), fl: [d.id, x.st + t0(x.upd)], at: t0(x.upd), em: x.st === "done" ? "✅" : "🛠️",
          title: x.st === "done" ? (en() ? `Resolved: ${x.devName}` : `عولج عطل الجهاز: ${x.devName}`) : (en() ? `In progress: ${x.devName}` : `بدأت معالجة عطل: ${x.devName}`), body: x.reply || "", url: "/exam/devices.html"}; }); put(); }, () => {}));
    } catch (e) {} })();
    EXDB = db; EXU = eu;
    // a coming lab lecture with a preparation task in the simulators (exam/attendance.js), until this student finishes it
    const prepOf = async docs => { const PQ = "mhk-ppc:" + eu.uid, sig = docs.map(x => x.ref.parent.parent.id + x.data().status).sort().join(","), pc = ls.get(PQ, null);
      const show = L => { SRC.prp = L.map(i => ({...i, nw: !ls.get("mhk-prp:" + i.key, 0)})); merge("prp"); };
      if (pc && pc.sig === sig && Date.now() - pc.t < 20 * 60e3 && !/^\/exam\/(attendance|booking)/.test(location.pathname)) return show(pc.L);
      const d = new Date(), now = new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10), out = [];
      await Promise.all(docs.filter(x => x.data().status === "approved").map(async m => { try { const c = m.ref.parent.parent, q = await c.collection("lectures").where("status", "==", "plan").get();
        for (const x of q.docs) { const L = x.data(), t = (L.exps || []).filter(e => (e.lab === "fund" && +e.i <= 15) || (e.lab === "dig" && +e.i <= 27)); if (!t.length || L.date < now) continue;
          const p = await c.collection("lectures").doc(x.id).collection("prep").doc(eu.uid).get(), dn = (p.exists && p.data().done) || {}, left = t.filter(e => !dn[e.lab + "_" + e.i]); if (!left.length) continue;
          const key = "pp:" + x.id; out.push({key, nw: !ls.get("mhk-prp:" + key, 0), at: t0(L.startAt), em: "📝", title: en() ? `Preparation task for the lecture of ${L.date}` : `مهمة تحضيرية لمحاضرة ${L.date}`, body: left.map(e => en() ? e.en : e.ar).join(" · "), url: "/exam/attendance.html"}); } } catch (e) {} }));
      // a lab booking still open to this student, and their own booking on the day before it
      await Promise.all(docs.filter(x => x.data().status === "approved").map(async m => { try { const c = m.ref.parent.parent, q = await c.collection("rounds").where("open", "==", true).get(), n0 = Date.now();
        for (const x of q.docs) { const r = x.data(), S = Object.entries(r.slots || {}); if (!S.some(([, s]) => t0(s.s) > n0)) continue;
          const b = await c.collection("rounds").doc(x.id).collection("by").doc(eu.uid).get(), v = b.exists ? b.data() : null, at = v && r.slots[v.k] ? t0(r.slots[v.k].s) : 0; if (v && (at < n0 || at > n0 + 864e5)) continue;
          const key = (v ? "bd:" : "bk:") + x.id, w = at ? new Intl.DateTimeFormat(en() ? "en-GB" : "ar-IQ", {weekday: "long", hour: "numeric", minute: "2-digit", timeZone: "Asia/Baghdad"}).format(new Date(at)) : "";
          out.push({key, nw: !ls.get("mhk-prp:" + key, 0), at: v ? n0 : t0(r.at), em: v ? "⏰" : "🗓️", title: v ? (en() ? `Your lab booking: board ${v.b}` : `موعد حجزك في المختبر: اللوحة ${v.b}`) : (en() ? "Lab board booking is open" : "فُتح حجز لوحات المختبر"), body: [r.title, w].filter(Boolean).join(" · "), url: "/exam/booking.html"}); } } catch (e) {} }));
      ls.set(PQ, {t: Date.now(), sig, L: out}); show(out); };
    un.push(db.collectionGroup("members").where("uid", "==", eu.uid).live(async q => {
      prepOf(q.docs); MINE.clear(); q.docs.forEach(d => MINE.add(d.ref.parent.parent.id)); if (feedDraw) feedDraw();
      const k = "mhk-cls:" + eu.uid, first = ls.get(k, null) == null, seen = ls.get(k, {});
      if (first) { q.docs.forEach(d => seen[d.ref.parent.parent.id] = d.data().status); ls.set(k, seen); }
      SRC.cls = (await Promise.all(q.docs.map(async d => { const m = d.data(), cid = d.ref.parent.parent.id;
        if (m.status === "pending" || seen[cid] === m.status) return null;
        const c = await d.ref.parent.parent.get().then(x => x.data() || {}).catch(() => ({})), ok = m.status === "approved";
        return {key: "k:" + cid + ":" + m.status, nw: true, at: t0(m.at) || Date.now(), em: ok ? "✅" : "❌", cid, st: m.status,
          title: ok ? (en() ? "Class request accepted" : "قُبل طلب انضمامك إلى الصف") : (en() ? "Class request refused" : "رُفض طلب انضمامك إلى الصف"),
          body: [c.name, c.subjectName, c.teacher].filter(Boolean).join(" · "), url: "/account.html"}; }))).filter(Boolean);
      merge("cls"); }, () => {}));
    // promotions and changes of status: role (user / student / teacher / banned) and level (time in the app).
    // The last known state is kept on this device; any change becomes a notification until the panel is opened.
    const em = low(eu.email), K = "mhk-rank:" + em, KN = "mhk-rank-new:" + em, R = {own: null, tch: null, stu: null, ban: null, use: null}, AT = {tch: 0, stu: 0, ban: 0};
    const RT = {own: ["المطور", "Developer"], tch: ["أستاذ موثّق", "Verified teacher"], stu: ["طالب موثّق", "Verified student"], sub: ["مستخدم", "User"], ban: ["محظور", "Banned"]};
    const OWN = window.MHKV ? [] : ["mhmdhmazahkut@gmail.com"];
    // from level 3 a confirmed phone number opens the wider permissions: one standing note in the bell until it is confirmed
    let phAsked = false;
    const phoneAsk = async (role, n) => { const SN = window.SiteNav; if (phAsked || !SN || !SU || n < SN.PHONE_FROM || (role !== "stu" && role !== "tch") || !window.MHKPhoneRec) return; phAsked = true;
      try { const x = await window.MHKPhoneRec(SU); SRC.phn = x && (x.status === "ok" || x.status === "pending") ? [] : [{key: "ph3:" + em, nw: !ls.get("mhk-ph3:" + em, 0), at: Date.now(), em: "📱", title: en() ? `Level ${n}: confirm your phone number` : `بلغت المستوى ${n}: وثّق رقم هاتفك`,
        body: en() ? "Your permissions are wider now. Confirm your number on My page to open them." : "صلاحياتك صارت أوسع. وثّق رقمك من «صفحتي» لتُفتح لك.", url: "/account.html#a-phone"}]; ls.set("mhk-ph3:" + em, 1); merge("phn"); } catch (e) { phAsked = false; } };
    const ERR = {}; let SITE;
    const rankNow = () => {
      if ([R.tch, R.stu, R.ban, R.use].some(v => v === null)) return;   // wait until every part has been read once
      let role = OWN.includes(em) ? "own" : R.ban ? "ban" : R.tch ? "tch" : R.stu ? "stu" : "sub";
      // the lists could not be read (the exam account's email not confirmed yet, or a fault): never show the person as a plain user
      // for that; the site's own copy of the role says, and with no answer there the role shown stays as it is
      if (role === "sub" && (ERR.tch || ERR.stu)) { if (SITE === undefined) { SITE = null; firebase.firestore().collection("roles").doc(em).get().then(d => { SITE = d.exists ? d.data().r : ""; rankNow(); }).catch(() => {}); return; } if (!SITE) return; role = SITE; }
      const SN = window.SiteNav, lv = SN && (role === "stu" || role === "tch") ? SN.level(role, R.use) : null;
      // a device that has not met this person yet still tells of an approval of the last 14 days
      const recent = (role === "stu" || role === "tch") && AT[role] > Date.now() - 14 * 864e5;
      const cur = {role, lv: lv ? lv.n : 0}, old = ls.get(K, null) || (recent ? {role: "sub", lv: 0} : null), add = [];
      try { const was = localStorage.getItem("mhk-lvl"), now = JSON.stringify({role, n: cur.lv}); if (was !== now) { localStorage.setItem("mhk-lvl", now); paint(); dispatchEvent(new CustomEvent("mhk-level")); } } catch (e) {}
      phoneAsk(role, cur.lv);
      if (old && old.role !== role) {
        const up = {sub: 0, ban: -1, stu: 1, tch: 2, own: 3}, better = (up[role] || 0) > (up[old.role] || 0);
        add.push({key: "r:" + role + ":" + Date.now(), em: role === "ban" ? "⛔" : better ? "🎉" : "🔄",
          title: role === "stu" ? (en() ? "Your account is now a verified student" : "تم توثيق حسابك: طالب موثّق ومعتمد")
            : role === "tch" ? (en() ? "Your account is now a verified teacher" : "تم توثيق حسابك: أستاذ موثّق ومعتمد")
            : role === "ban" ? (en() ? "Your account was suspended" : "أُوقف حسابك")
            : (en() ? "Your status changed" : "تغيّرت صفتك"),
          body: (en() ? "From " : "من ") + (RT[old.role] || RT.sub)[en() ? 1 : 0] + (en() ? " to " : " إلى ") + (RT[role] || RT.sub)[en() ? 1 : 0]
            + (role === "stu" || role === "tch" ? (en() ? ". The blue mark is on your account; no verification request is needed." : ". ظهرت العلامة الزرقاء على حسابك، ولا حاجة إلى إرسال طلب توثيق.") : ""), url: (role === "stu" || role === "tch") && better ? "/account.html#letter=promo" : "/account.html"});
      }
      if (old && lv && old.role === role && cur.lv > (old.lv || 0)) {
        add.push({key: "l:" + role + ":" + cur.lv, em: lv.icon,
          title: en() ? `Level up: ${lv.en}` : `ارتقيت إلى المستوى ${cur.lv}: ${lv.ar}`,
          body: (en() ? "🎉 Well done! Your total: " : "🎉 أحسنت! رصيدك: ") + SN.hmText(R.use, en())
            + (role === "stu" && SN.PERKS[cur.lv - 1] && SN.PERKS[cur.lv - 1].length ? (en() ? " · New for you: " : " · الجديد لك: ") + SN.PERKS[cur.lv - 1].map(x => x[en() ? 1 : 0]).join(en() ? "; " : "؛ ") : "")
            + (SN.levelMins(role)[cur.lv] ? (en() ? ` · Next level at ${SN.levelMins(role)[cur.lv] / 60} h` : ` · المستوى التالي عند ${SN.levelMins(role)[cur.lv] / 60} ساعة`) : ""),
          url: "/account.html#letter=levelup"});
      }
      // a brand-new account: the welcome letter, once
      if (!old && role === "sub" && Date.now() - Date.parse((eu.metadata || {}).creationTime || 0) < 3 * 864e5)
        add.push({key: "w0:" + em, em: "👋", title: en() ? "Welcome to the Electrical Engineering Hub" : "أهلاً بك في بوابة الهندسة الكهربائية", body: en() ? "What you will find here, and how to get verified" : "ماذا تجد هنا، وكيف توثّق حسابك", url: "/account.html#letter=welcome"});
      ls.set(K, cur); LET = {role, em}; letterFromHash();
      // the profile card (read by everyone, and by the developer's lists) follows the real role at once
      if (role !== "ban") { try { localStorage.setItem("mhk-role:" + em, role); } catch (e) {}
        if (role !== "own") roleCard(db, em, role, true);
        if (role === "stu" || role === "tch") askDetails(db, eu, em, role); else { clearInterval(detT); detT = null; }
        db.collection("profiles").doc(eu.uid).get().then(p => { if (p.exists && p.data().role !== role) return p.ref.update({role}); }).catch(() => {}); }
      const pend = ls.get(KN, []).concat(add.map(a => Object.assign(a, {nw: true, at: Date.now()}))).slice(-10); ls.set(KN, pend);
      SRC.rank = pend; merge("rank");
      if (old && old.role !== role) dispatchEvent(new CustomEvent("mhk-role", {detail: role}));   // the open page follows (exam/me.js)
    };
    const watch = (ref, k, f) => un.push(ref.live(d => { R[k] = f(d); AT[k] = d.exists ? t0(d.data({serverTimestamps: "estimate"}).at) : 0; rankNow(); }, () => { ERR[k] = true; R[k] = R[k] === null ? false : R[k]; rankNow(); }));
    watch(db.collection("teachers").doc(em), "tch", d => d.exists);
    watch(db.collection("approved").doc(em), "stu", d => d.exists);
    watch(db.collection("blocked").doc(em), "ban", d => d.exists);
    // the level score (app time + lab time + done experiments), refreshed whenever the app time moves
    try { un.push(firebase.firestore().collection("users").doc(SU.uid).live(async d => { const base = (d.data() || {}).usageMin || 0;
      try { R.use = window.MHKLab ? (await window.MHKLab.score(SU.uid, SU.email, {app: base})).points : base; } catch (e) { R.use = base; } rankNow(); }, () => { R.use = R.use || 0; rankNow(); })); } catch (e) { R.use = 0; }
    // an evaluation point (Plus) from a teacher, or a promotion: the level follows at once, and each new point is told with its reason
    try { const d0 = firebase.firestore(), KP = "mhk-plus:" + low(SU.email); un.push(d0.collection("merits").doc(low(SU.email)).live(async x => { if (!x.exists) return; const n = x.data().plus || 0, old = ls.get(KP, 0);
      if (R.use !== null && window.MHKLab) { try { R.use = (await window.MHKLab.score(SU.uid, SU.email, {mt: x.data()})).points; rankNow(); } catch (e) {} }
      if (n <= old) { ls.set(KP, n); SRC.pls = []; merge("pls"); return; }
      const q = await d0.collection("plus").where("em", "==", low(SU.email)).get().catch(() => null); if (!q) return;
      SRC.pls = q.docs.map(y => ({id: y.id, ...y.data()})).sort((a, b) => t0(b.at) - t0(a.at)).slice(0, Math.min(5, n - old)).map(p => ({key: "pl:" + p.id, nw: true, at: t0(p.at) || Date.now(), em: "⭐", pl: n,
        title: en() ? `${p.byName} gave you an evaluation point (+1 hour)` : `منحك ${p.byName} نقطة تقييم (+ساعة إلى رصيدك)`, body: [p.reason, p.cls].filter(Boolean).join(" · "), url: "/account.html"})); merge("pls"); }, () => {})); } catch (e) {}
    return () => un.forEach(f => f());
  }

  /* ---------- work groups, simulator requests and app updates (site project, any signed-in person) ----------
     • a teacher who teaches me opened a group: "join?" → my request goes to that teacher (joinReqs), who accepts or refuses;
     • my request to join a group was accepted or refused; I was invited to / added to a group;
     • (teacher) someone asks to join one of my groups: accept or refuse right in the panel;
     • (teacher) my simulator request was approved or declined by the developer;
     • the app was updated (assets/version.json changed since my last visit). */
  function listenSite(u) {
    const d = firebase.firestore(), un = [], em = low(u.email), FV = firebase.firestore.FieldValue;
    let inv = [], mine = [], toMe = [];
    // (developer) WhatsApp number checks: verify or refuse right from the bell
    if (OWN.includes(em)) un.push(d.collection("phones").where("status", "==", "pending").live(q => {
      SRC.preq = q.docs.map(x => { const r = x.data(); return {key: "ph:" + x.id + ":" + t0(r.at), nw: true, at: t0(r.at), em: "📱",
        title: en() ? `${r.name || r.email} asks to verify the number ${r.phone}` : `${r.name || r.email} يطلب توثيق الرقم ${r.phone}`,
        body: (/^9/.test(r.code || "") ? (en() ? "Asked for a phone call, code " : "طلب مكالمة، الرمز ") : (en() ? "WhatsApp code " : "رمز واتساب ")) + (r.code || "") + " · " + (r.email || "") + (/^9/.test(r.code || "") ? (en() ? " · call the number, ask for the code, verify if it is the same" : " · اتصل بالرقم واسأله عن الرمز، ووثّقه إذا طابق") : en() ? " · verify only if the code reached you from this number" : " · وثّقه فقط إذا وصلك الرمز من هذا الرقم نفسه"),
        url: "/exam/teacher.html#requests", acts: [["pok", x.id, en() ? "Verify" : "توثيق"], ["pno", x.id, en() ? "Refuse" : "رفض"]]}; }); merge("preq"); }, () => {}));
    // (developer) dangers, and requests where the exam project is not signed in on this device
    if (OWN.includes(em)) un.push(d.collection("alerts").where("seen", "==", false).limit(60).live(q => {
      const T = {help: ["🤖", "مستخدم يواجه مشكلة ولم يصل إلى حل", "A user is stuck"], helpask: ["💬", "مستخدم يطلب مساعدة", "A user asks for help"], helpok: ["✅", "حُلّت مشكلة مستخدم", "A user's problem was solved"], intrude: ["🚨", "محاولة دخول صفحة المطور", "Developer page opened by someone else"], banned: ["🚫", "حساب محظور يحاول الدخول", "Banned account active"], deny: ["⛔", "محاولة إجراء غير مسموح", "Refused action"], req: ["🎓", "طلب توثيق طالب جديد", "New student request"], treq: ["👨‍🏫", "طلب توثيق أستاذ جديد", "New teacher request"]};
      SRC.alr = q.docs.map(x => { const r = x.data(), k = T[r.kind]; if (!k || t0(r.at) < Date.now() - 14 * 864e5) return null; const rq = /req$/.test(r.kind);
        return {key: "al:" + x.id, nw: true, at: t0(r.at), em: k[0], viaReq: rq, title: k[en() ? 2 : 1], body: [r.name, r.detail].filter(Boolean).join(" · "), url: "/exam/teacher.html?admin#tab=" + (rq ? "req" : "alerts")}; }).filter(Boolean);
      merge("alr"); }, () => {}));
    const redo = () => { SRC.grp = inv.concat(toMe); SRC.req = mine; merge("grp"); };
    un.push(d.collection("invites").doc(em).collection("g").live(q => {
      inv = q.docs.map(x => { const v = x.data(), gid = x.id;
        if (v.add) return null;   // a direct add is taken up on its own (sitenav autoJoin)
        return v.offer ? {key: "o:" + gid, nw: true, at: t0(v.at) || Date.now(), em: "👥",
            title: en() ? `${v.byName || "Your teacher"} opened the group “${v.name}”` : `أنشأ أستاذك ${v.byName || ""} مجموعة «${v.name}»`,
            body: en() ? "Do you want to join? Your teacher accepts or refuses." : "هل تريد الانضمام؟ أستاذك يقبل الطلب أو يرفضه.", url: "/team/",
            acts: [["ask", gid, en() ? "Ask to join" : "طلب الانضمام"], ["skip", gid, en() ? "Not now" : "لاحقاً"]], v}
          : {key: "i:" + gid, nw: true, at: t0(v.at) || Date.now(), em: "📨", title: en() ? `Invitation to “${v.name}”` : `دعوة إلى مجموعة «${v.name}»`,
            body: (en() ? "From " : "من ") + (v.byName || ""), url: "/team/"}; }).filter(Boolean);
      redo(); }, () => {}));
    // the newest message of each of my work groups (an exam sent by the teacher, a student's reply, or a plain message)
    const KG = "mhk-gmsg:" + u.uid, GMS = {};
    ls.get("mhk-groups:" + u.uid, []).slice(-8).forEach(gid => { let nm = null;
      un.push(d.collection("groups").doc(gid).collection("msgs").orderBy("at", "desc").limit(1).live(async q => {
        const x = q.docs[0], m = x && x.data(), at = m && t0(m.at), seen = ls.get(KG, {});
        // delivered in the group: my member record says when my device last received its messages
        if (m && at && m.uid !== u.uid && !DLV["g:" + gid + ":" + at]) { DLV["g:" + gid + ":" + at] = 1;
          d.collection("groups").doc(gid).collection("members").doc(u.uid).update({dlv: firebase.firestore.FieldValue.serverTimestamp()}).catch(() => {}); }
        if (seen[gid] == null) { seen[gid] = Date.now(); ls.set(KG, seen); }
        if (!m || !at || m.uid === u.uid || at <= seen[gid] || (window.MHKChatOpen === gid && !document.hidden)) delete GMS[gid];
        else { if (nm == null) nm = await d.collection("groups").doc(gid).get().then(g => (g.data() || {}).name || "").catch(() => "");
          const t = String(m.text || "") || (m.att ? (m.att.k === "img" ? (en() ? "📷 Photo" : "📷 صورة") : m.att.k === "aud" ? (en() ? "🎤 Voice note" : "🎤 مقطع صوتي") : "📄 " + (m.att.name || "")) : ""), ex = /\/exam\/#j=/.test(t), rp = /\/exam\/teacher\.html#s=/.test(t);
          GMS[gid] = {key: "gm:" + x.id, nw: true, at, gid, em: ex ? "📝" : rp ? "✅" : "💬", title: ex ? (en() ? `New exam in “${nm}”` : `امتحان جديد في مجموعة «${nm}»`) : rp ? (en() ? `${m.name} submitted the exam` : `سلّم ${m.name} الامتحان`) : (en() ? `Message in “${nm}”` : `رسالة في مجموعة «${nm}»`),
            body: ex || rp ? t.split("\n")[0] : m.name + ": " + t.slice(0, 80), url: "/team/?open=" + gid}; }
        SRC.gm = Object.values(GMS); merge("gm"); }, () => {})); });
    // my requests: accepted / refused (shown once)
    un.push(d.collection("joinReqs").where("uid", "==", u.uid).live(q => {
      const seen = ls.get("mhk-jr:" + u.uid, {});
      mine = q.docs.map(x => { const r = x.data(); if (r.status === "pending" || seen[x.id] === r.status) return null;
        return {key: "j:" + x.id + ":" + r.status, nw: true, at: t0(r.done) || t0(r.at), em: r.status === "ok" ? "✅" : "❌", jr: x.id, st: r.status,
          title: r.status === "ok" ? (en() ? `You joined “${r.gname}”` : `قُبل طلب انضمامك إلى «${r.gname}»`) : (en() ? `Request to “${r.gname}” refused` : `رُفض طلب انضمامك إلى «${r.gname}»`),
          body: r.makerName || "", url: "/team/"}; }).filter(Boolean);
      redo(); }, () => {}));
    // requests to my groups (teachers and group makers)
    un.push(d.collection("joinReqs").where("maker", "==", u.uid).where("status", "==", "pending").live(q => {
      toMe = q.docs.map(x => { const r = x.data();
        return {key: "q:" + x.id, nw: true, at: t0(r.at), em: "🙋", title: en() ? `${r.name} asks to join “${r.gname}”` : `${r.name} يطلب الانضمام إلى «${r.gname}»`,
          body: r.email || "", url: "/team/", acts: [["ok", x.id, en() ? "Accept" : "قبول"], ["no", x.id, en() ? "Refuse" : "رفض"]], r}; });
      redo(); }, () => {}));
    // my simulator requests: approved / declined by the developer
    un.push(d.collection("simReqs").where("by", "==", u.uid).live(q => {
      const seen = ls.get("mhk-sr:" + u.uid, {});
      SRC.sim = q.docs.map(x => { const r = x.data(); if (!r.status || r.status === "new" || seen[x.id] === r.status) return null; const ok = /^(ok|approved|done|yes)$/.test(r.status);
        return {key: "s:" + x.id + ":" + r.status, nw: true, at: t0(r.done) || t0(r.at), em: ok ? "🧪" : "❌", sr: x.id, st: r.status,
          title: ok ? (en() ? `Simulator approved: ${r.simName || r.sim}` : `وافق المطوّر على المحاكي: ${r.simName || r.sim}`) : (en() ? `Simulator request declined: ${r.simName || r.sim}` : `لم يُوافَق على المحاكي: ${r.simName || r.sim}`),
          body: (en() ? "Group: " : "المجموعة: ") + (r.gname || ""), url: "/team/"}; }).filter(Boolean);
      merge("sim"); }, () => {}));
    // a classmate answered my question on a lab page, or my answer was found helpful
    un.push(d.collection("pings").doc(u.uid).live(x => { const r = x.data(), at = r && t0(r.at); if (!at || at <= ls.get("mhk-png:" + u.uid, 0)) { SRC.png = []; merge("png"); return; }
      SRC.png = [{key: "pg:" + r.id + ":" + r.k, nw: true, at, em: r.k === "ok" ? "👍" : "💬", title: r.k === "ok" ? (en() ? `${r.name} found your answer helpful` : `عدّ ${r.name} إجابتك مفيدة`) : (en() ? `${r.name} answered your question` : `أجاب ${r.name} عن سؤالك`),
        body: r.k === "ok" ? (en() ? "Helpful answers raise your level" : "الإجابات المفيدة ترفع مستواك") : (en() ? "Open to read the answer" : "افتح لقراءة الإجابة"), url: "/labs/" + encodeURIComponent(r.lab) + ".html#c-" + r.id}]; merge("png"); }, () => {}));
    // promotion requests: the developer decides from the bell; the teacher who asked is told the decision
    const prq = r => ({at: t0(r.done) || t0(r.at) || Date.now(), nw: true, body: [r.cls, r.reason].filter(Boolean).join(" · ")});
    if (OWN.includes(em)) un.push(d.collection("promoReqs").where("status", "==", "new").live(q => {
      SRC.pmr = q.docs.map(x => { const r = x.data(); return {...prq(r), key: "pm:" + x.id + ":" + t0(r.at), pmid: x.id, em: "⬆️", title: en() ? `${r.byName} asks to promote ${r.name} to level ${r.lv}` : `${r.byName} يطلب ترقية الطالب ${r.name} إلى المستوى ${r.lv}`, url: "/account.html", acts: [["pmy", x.id, en() ? "Promote" : "موافقة وترقية"], ["pmn", x.id, en() ? "Decline" : "رفض"]]}; }); merge("pmr"); }, () => {}));
    else un.push(d.collection("promoReqs").where("by", "==", u.uid).live(q => { const seen = ls.get("mhk-pm:" + u.uid, {});
      SRC.pmd = q.docs.map(x => { const r = x.data(), k = r.status + t0(r.done); if (r.status === "new" || seen[x.id] === k) return null; const ok = r.status === "ok";
        return {...prq(r), key: "pd:" + x.id + ":" + k, pd: [x.id, k], em: ok ? "✅" : "❌", title: ok ? (en() ? `${r.name} was promoted to level ${r.lv}` : `وافق المطوّر على ترقية ${r.name} إلى المستوى ${r.lv}`) : (en() ? `Promotion of ${r.name} was declined` : `لم يوافق المطوّر على ترقية ${r.name}`), url: "/exam/teacher.html"}; }).filter(Boolean); merge("pmd"); }, () => {}));
    // credit: a new request reaches the developer; the person hears the answer (listening only while a request waits, to save reads)
    if (OWN.includes(em)) un.push(d.collection("creditReqs").where("status", "==", "new").live(q => {
      SRC.cqr = q.docs.map(x => { const r = x.data(), n = (window.SiteNav && window.SiteNav.simNames && window.SiteNav.simNames().filter(y => r.sims.includes(y[0])).map(y => y[en() ? 3 : 2]).join("، ")) || "";
        return {key: "cq:" + x.id + ":" + t0(r.at), nw: true, at: t0(r.at) || Date.now(), em: "💳", title: r.usd ? (en() ? `${r.name} paid $${r.usd} and asks for approval` : `${r.name} دفع ${r.usd}$ وينتظر موافقتك`) : (en() ? `${r.name} asks to use a simulator with credit` : `${r.name} يطلب استخدام محاكاة برصيده`), body: n, url: "/exam/teacher.html?admin#tab=credit"}; }); merge("cqr"); }, () => {}));
    else if (ls.get("mhk-creq:" + em, 0)) un.push(d.collection("creditReqs").doc(em).live(x => { const r = x.data(); if (!r || r.status === "new") return; const ok = r.status === "ok"; if (ok && r.left != null) ls.set("mhk-cleft", {u: u.uid, n: r.left});
      SRC.cqd = [{key: "cd:" + t0(r.done), nw: true, cqd: 1, at: t0(r.done) || Date.now(), em: ok ? "🔋" : "❌", title: ok ? (r.units ? (en() ? `Your account was topped up with $${r.paid}` : `تم شحن رصيدك بمبلغ ${r.paid}$`) : (en() ? "Your simulator request was approved" : "وافق المطور على طلبك، وانفتحت المحاكاة")) : (en() ? "Your credit request was declined" : "لم يوافق المطور على طلب الرصيد"),
        body: ok ? (r.units ? (en() ? `${r.units} units added. Your credit is now ${r.left} units` : `أُضيفت ${r.units} وحدة، وأصبح رصيدك ${r.left} وحدة`) : "") : r.note || "", url: "/credit/#balance"}]; merge("cqd"); }, () => {}));
    // added to a group (by the teacher, or by accepting): users/{uid}.groups grows
    un.push(d.collection("users").doc(u.uid).live(async x => { const gs = (x.data() || {}).groups || [], k = "mhk-gseen:" + u.uid, seen = ls.get(k, null);
      if (seen == null) { ls.set(k, gs); return; }
      SRC.add = (await Promise.all(gs.filter(g => !seen.includes(g)).map(async g => { const v = await d.collection("groups").doc(g).get().then(y => y.data() || {}).catch(() => ({}));
        return {key: "a:" + g, nw: true, at: t0(v.at) || Date.now(), em: "👥", gid: g, title: en() ? `You were added to “${v.name || ""}”` : `أُضفت إلى مجموعة «${v.name || ""}»`,
          body: v.byName ? (en() ? "By " : "بواسطة ") + v.byName : "", url: "/team/?g=" + g}; })));
      merge("add"); }, () => {}));
    // the app was updated since my last visit
    fetch("/assets/version.json", {cache: "no-store"}).then(r => r.json()).then(v => { const k = "mhk-ver-seen", old = ls.get(k, null);
      if (old == null) { ls.set(k, v.n); return; }
      if (v.n !== old) { SRC.upd = [{key: "u:" + v.n, nw: true, at: Date.now(), em: "🆕", ver: v.n, title: en() ? "The app was updated" : "تم تحديث التطبيق",
        body: (en() ? "Version " : "الإصدار ") + v.n + (v.date ? " · " + v.date : ""), url: "/"}]; merge("upd"); } }).catch(() => {});
    return () => un.forEach(f => f());
  }
  // the buttons inside the panel
  const DLV = {};
  async function act(kind, id) {
    if (kind === "rep") { location.href = id; return; }
    if (kind === "ign") { const [cid, at] = id.split("|"); if (EXU) { const g = ls.get("mhk-ign:" + EXU.uid, {}); g[cid] = +at || Date.now(); ls.set("mhk-ign:" + EXU.uid, g); }
      SRC.chat = SRC.chat.filter(i => !i.key.startsWith("w:" + cid + ":")); merge(); return; }
    const d = firebase.firestore(), FV = firebase.firestore.FieldValue, u = SU; if (!u) return;
    const em = low(u.email);
    try {
      if (kind === "cjoin" || kind === "chide") { if (!EXDB || !EXU) return;
        // joining is done on My page, where the section is checked against the profile first (exam/me.js)
        if (kind === "cjoin") { const c = await EXDB.collection("classes").doc(id).get().then(x => x.data() || {}); if (!c.code) return;
          try { sessionStorage.setItem("exam-class-go", c.code); } catch (e) {} location.href = "/account.html?class=" + encodeURIComponent(c.code); return; }
        const s = ls.get("mhk-cf:" + EXU.uid, {}); s[id] = 1; ls.set("mhk-cf:" + EXU.uid, s); SRC.feed = SRC.feed.filter(i => i.cf !== id); merge(); return; }
      if (kind === "cok" || kind === "cno") { if (!EXDB) return; const [ci, mi] = id.split("|"), it = SRC.creq.find(i => i.cm && i.cm[0] === ci && i.cm[1] === mi), x = it ? it.x : {};
        await EXDB.collection("classes").doc(ci).collection("members").doc(mi).update({status: kind === "cok" ? "approved" : "rejected"});
        if (kind === "cok" && x.email) await EXDB.collection("approved").doc(x.email).set({name: x.name || "", email: x.email, stage: "", by: em, via: "class", classId: ci, memberUid: mi, at: FV.serverTimestamp()})
          .then(() => roleCard(EXDB, x.email, "stu")).catch(() => {});
        return; }
      if (kind === "pmy" || kind === "pmn") {
        if (!window.MHKMerit) await new Promise((ok, no) => { const s = document.createElement("script"); s.src = "/assets/merit.js"; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
        await window.MHKMerit.decide(id, kind === "pmy"); SRC.pmr = SRC.pmr.filter(i => i.pmid !== id); merge(); return; }
      if (kind === "pok" || kind === "pno") { await d.collection("phones").doc(id).update({status: kind === "pok" ? "ok" : "no", okAt: FV.serverTimestamp()});
        SRC.preq = SRC.preq.filter(i => !i.key.startsWith("ph:" + id + ":")); merge(); return; }
      if (/^(sok|sno|tok|tno)$/.test(kind)) { if (!EXDB || !EXU) return; const by = low(EXU.email), stu = kind[0] === "s", col = stu ? "studentRequests" : "teacherRequests";
        if (kind === "sno" || kind === "tno") { await EXDB.collection(col).doc(id).update({status: "rejected"}); }
        else await acceptReq(EXDB, stu, id, by);
        SRC.vreq = SRC.vreq.filter(i => i.key !== (stu ? "sr:" : "tr:") + id); merge(); return; }
      if (kind === "ask" || kind === "skip") { const it = SRC.grp.find(i => i.key === "o:" + id), v = it && it.v || {};
        if (kind === "ask") {
          await d.collection("joinReqs").doc(id + "_" + u.uid).set({gid: id, gname: v.name || "", maker: v.maker || "", makerName: v.byName || "", uid: u.uid,
            email: em, name: String(u.displayName || em).slice(0, 60), status: "pending", at: FV.serverTimestamp()}); }
        await d.collection("invites").doc(em).collection("g").doc(id).delete().catch(() => {}); }
      if (kind === "ok" || kind === "no") { const it = SRC.grp.find(i => i.key === "q:" + id), r = it && it.r; if (!r) return;
        if (kind === "ok") { const g = (await d.collection("groups").doc(r.gid).get()).data() || {};
          await d.collection("invites").doc(r.email).collection("g").doc(r.gid).set({name: g.name || r.gname, code: g.code, byName: String(u.displayName || em).slice(0, 60), at: FV.serverTimestamp(), add: true}); }
        await d.collection("joinReqs").doc(id).update({status: kind, done: FV.serverTimestamp()}); }
    } catch (e) { alert((en() ? "Could not finish: " : "تعذّر الإكمال: ") + (e.code || e.message || e)); }
  }
  function seeAll() {   // opening the panel marks marks and class news as seen; chats clear when the chat is read
    if (EU) { const k = "mhk-cls:" + EU.uid, s = ls.get(k, {}); SRC.cls.forEach(i => s[i.cid] = i.st); ls.set(k, s); }
    SRC.cls = []; if (EU) ls.set("mhk-rank-new:" + low(EU.email), []); SRC.rank = [];
    { const s = ls.get("mhk-dep-seen", {}); SRC.dep.forEach(i => { if (!i.keep) { s[i.key] = 1; i.nw = false; } }); ls.set("mhk-dep-seen", Object.fromEntries(Object.entries(s).slice(-80))); }
    SRC.prp.forEach(i => { ls.set("mhk-prp:" + i.key, 1); i.nw = false; });
    SRC.flt.forEach(i => { if (i.fl) { ls.set("mhk-flt:" + i.fl[0], i.fl[1]); i.nw = false; } });
    if (SU) { const a = ls.get("mhk-jr:" + SU.uid, {}); SRC.req.forEach(i => a[i.jr] = i.st); ls.set("mhk-jr:" + SU.uid, a);
      if (SRC.cqd.length) ls.set("mhk-creq:" + low(SU.email), 0); const b = ls.get("mhk-sr:" + SU.uid, {}); SRC.sim.forEach(i => b[i.sr] = i.st); ls.set("mhk-sr:" + SU.uid, b);
      SRC.upd.forEach(i => ls.set("mhk-ver-seen", i.ver));
      const pd = ls.get("mhk-pm:" + SU.uid, {}); SRC.pmd.forEach(i => pd[i.pd[0]] = i.pd[1]); ls.set("mhk-pm:" + SU.uid, pd); if (SRC.png.length) ls.set("mhk-png:" + SU.uid, SRC.png[0].at); if (SRC.pls.length) ls.set("mhk-plus:" + low(SU.email), SRC.pls[0].pl);
      const g = ls.get("mhk-gseen:" + SU.uid, []); SRC.add.forEach(i => { if (!g.includes(i.gid)) g.push(i.gid); }); ls.set("mhk-gseen:" + SU.uid, g);
      const gm = ls.get("mhk-gmsg:" + SU.uid, {}); SRC.gm.forEach(i => gm[i.gid] = i.at); ls.set("mhk-gmsg:" + SU.uid, gm); }
    SRC.pmd = []; SRC.pls = []; SRC.png = []; SRC.req = []; SRC.sim = []; SRC.upd = []; SRC.add = []; SRC.gm = []; SRC.det = []; merge();
  }
  // the full text of a notice from the information system, opened from the bell (#notice=<id>)
  async function noticeFromHash() {
    const m = /#notice=([A-Za-z0-9]{6,40})/.exec(location.hash); if (!m || !EXDB || !EXU || document.getElementById("mhk-ntc")) return;
    const ref = EXDB.collection("notices").doc(EXU.uid).collection("n").doc(m[1]); let x;
    try { const d = await ref.get(); if (!d.exists) return; x = d.data(); } catch (e) { return; }
    showNotice(x.title, x.text); if (!x.read) ref.update({read: true}).catch(() => {});
  }
  // a letter the bell writes itself (status or level went up, a new account): #letter=promo|levelup|level|welcome, from the live figures
  let LET = null;
  async function letterFromHash() {
    const m = /^#letter=(welcome|promo|levelup|level)$/.exec(location.hash), SN = window.SiteNav; if (!m || !LET || !SU || !SN || !SN.letter || document.getElementById("mhk-ntc")) return;
    if (!/^(sub|stu|tch)$/.test(LET.role) || (LET.role === "sub" && m[1] !== "welcome")) return;
    let sc = {}; try { sc = await window.MHKLab.score(SU.uid, SU.email); } catch (e) {}
    const pr = EXDB && EXU ? await profOf(EXDB, EXU.uid) : {}, p = {name: pr.name || SU.displayName || "", role: LET.role, app: sc.app || 0, lab: sc.lab || 0, done: sc.done || 0, plus: sc.plus || 0, boost: sc.boost || 0, talk: sc.talk || 0};
    let tpl = null; if (!en()) try { const d = await firebase.firestore().collection("config").doc("letters").get(); tpl = d.exists ? d.data()[m[1]] : null; } catch (e) {}   // the developer's own text, if he saved one
    if (document.getElementById("mhk-ntc") || !location.hash.startsWith("#letter=")) return;
    showNotice(SN.letterTitle(m[1], p, en(), tpl), SN.letter(m[1], p, {en: en(), lv: true, tpl}));
  }
  function showNotice(title, text) {
    const ov = document.createElement("div"); ov.id = "mhk-ntc";
    ov.style.cssText = "position:fixed;inset:0;z-index:99998;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:14px";
    ov.innerHTML = `<div role="dialog" aria-modal="true" style="background:#fff;color:#10202a;max-width:520px;width:100%;max-height:88vh;overflow:auto;border-radius:16px;padding:18px 18px 14px;box-shadow:0 12px 40px rgba(0,0,0,.35)">
      <div style="display:flex;gap:10px;align-items:center;margin-bottom:8px"><span style="font-size:26px">📢</span><div><b>${bi("نظام معلومات البوابة", "Portal information system")}</b><br><small style="opacity:.7">${esc(title || "")}</small></div></div>
      <div style="white-space:pre-wrap;line-height:1.85;word-break:break-word">${esc(text || "").replace(/(https:\/\/mohammedkk\.github\.io\/[^\s<]*)/g, '<a href="$1" style="color:#0b4f6c">$1</a>')}</div>
      <div style="text-align:end;margin-top:12px"><button type="button" data-x style="font:inherit;font-weight:700;border:0;border-radius:10px;padding:9px 18px;background:#0b4f6c;color:#fff;cursor:pointer">${bi("تم", "OK")}</button></div></div>`;
    const close = () => { ov.remove(); try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {} };
    ov.onclick = e => { if (e.target === ov || e.target.closest("button")) close(); };
    document.body.appendChild(ov);
  }
  addEventListener("hashchange", () => letterFromHash());
  addEventListener("hashchange", () => noticeFromHash());

  function drawPanel() {
    const perm = "Notification" in window ? Notification.permission : "na";
    const row = i => { const inner = `<span class="ic">${typeof i.ic === "string" && i.ic.length <= 90000 && /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(i.ic) ? `<img src="${esc(i.ic)}" alt="">` : esc(i.em)}</span><span class="t"><div><b>${esc(i.title)}</b></div><div style="opacity:.8${/^r:/.test(i.key) ? ";white-space:normal" : ""}">${esc(i.body)}</div><small>${i.at ? new Intl.DateTimeFormat(en() ? "en-GB" : "ar-IQ", {dateStyle: "short", timeStyle: "short", timeZone: "Asia/Baghdad"}).format(new Date(i.at)) : ""}</small>${i.acts ? `<span style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap">${i.acts.map((a, n) => `<button type="button" data-act="${a[0]}" data-id="${esc(a[1])}" style="font:inherit;font-size:13px;font-weight:700;border-radius:9px;padding:5px 12px;border:1.5px solid #c2571a;cursor:pointer;${n ? "background:transparent;color:#c2571a" : "background:#c2571a;color:#fff"}">${a[2]}</button>`).join("")}</span>` : ""}</span>`;
      return i.acts ? `<div class="it${i.nw ? " nw" : ""}" style="display:flex;gap:10px;align-items:flex-start;padding:10px 14px;border-bottom:1px solid rgba(127,127,127,.14)">${inner}</div>` : `<a class="it${i.nw ? " nw" : ""}" href="${esc(i.url)}">${inner}</a>`; };
    const note = linked ? "" : `<p class="em" style="font-size:13px">${bi("لتصلك إشعارات الرسائل والدرجات والصفوف أيضاً افتح «صفحتي» مرة واحدة وسجّل فيها بنفس الحساب.", "For message, mark and class notifications too, open “My page” once and sign in there with the same account.")}</p>`;
    const list = (items.length ? items.map(row).join("") : `<p class="em">${bi("لا توجد إشعارات جديدة.", "No new notifications.")}</p>`) + note;
    panel.innerHTML = `<h3>🔔 ${bi("الإشعارات", "Notifications")}</h3>${list}<div class="ft">
      ${perm === "default" ? `<button type="button" class="go" id="mhk-perm">${bi("تفعيل إشعارات الجهاز", "Turn on device notifications")}</button>` : perm === "denied" ? `<small style="opacity:.75">${bi("إشعارات الجهاز محظورة من إعدادات المتصفح لهذا الموقع.", "Device notifications are blocked in this site's browser settings.")}</small>` : ""}
      <a href="/account.html#me-chat">${bi("الرسائل", "Messages")}</a><a href="/account.html">${bi("صفحتي", "My page")}</a></div>`;
    panel.querySelectorAll("[data-act]").forEach(b => b.onclick = async e => { e.preventDefault(); b.disabled = true; await act(b.dataset.act, b.dataset.id); });
    const p = $("mhk-perm"); if (p) p.onclick = async () => { unlock(); try { await Notification.requestPermission(); } catch (e) {} drawPanel(); };
  }
  function toggle() {
    unlock(); dispatchEvent(new Event("mhk-live-now"));   // the panel is opened: ask the server now
    if (panel) { panel.remove(); panel = null; return; }
    panel = document.createElement("div"); panel.className = "mhk-np"; panel.setAttribute("role", "dialog");
    panel.onclick = e => e.stopPropagation();
    const r = bell.getBoundingClientRect(); panel.style.top = Math.round(r.bottom + 8) + "px";
    document.body.appendChild(panel); drawPanel();
    setTimeout(seeAll, 1200);
  }
  addEventListener("click", () => { if (panel) { panel.remove(); panel = null; } });

  /* ---------- no connection: a thin bar says the app is working from what the device kept ---------- */
  function offBar() {
    let b = $("mhk-off");
    if (navigator.onLine) { if (b) b.remove(); return; }
    if (b) return;
    b = document.createElement("div"); b.id = "mhk-off"; b.setAttribute("role", "status");
    b.style.cssText = "position:fixed;z-index:99989;bottom:0;inset-inline:0;padding:7px 12px;background:#5f6b73;color:#fff;font:600 13.5px/1.4 system-ui,sans-serif;text-align:center";
    b.innerHTML = `📴 ${bi("بدون اتصال بالإنترنت: المحاكيات والملازم وصفحتك تعمل من النسخة المحفوظة على جهازك، والرسائل والطلبات تنتظر عودة النت.", "Offline: simulators, manuals and your page run from the copy kept on this device; messages and requests wait for the connection.")}`;
    document.body.appendChild(b);
  }
  addEventListener("online", offBar); addEventListener("offline", offBar);
  // what a signed-in person's page keeps on the device (profile, marks, classes, approval) leaves with them on sign-out: lab computers are shared
  const wipeKept = () => { try { Object.keys(localStorage).filter(k => /^mhk-(prof|marks|cls-html|appr|me|gwait|role|pname|groups)(:|$)/.test(k) || k.startsWith("exam-me") || k.startsWith("exam-adm:")).forEach(k => localStorage.removeItem(k)); Object.keys(sessionStorage).filter(k=>/^mhk-(prof|marks|cls-html|appr|me|gwait|role|pname|groups)(:|$)/.test(k)||k.startsWith("exam-me")||k.startsWith("exam-adm:")).forEach(k=>sessionStorage.removeItem(k)); } catch (e) {} };

  /* ---------- start ---------- */
  // not signed in to the exam section on this device: the site's copy of the role (roles/{email}) is followed live, so a promotion
  // by the developer shows at once here too
  const OWN0 = ["mhmdhmazahkut@gmail.com"];
  // the score card (labtime/{email}) for an account with no exam sign-in: the developer's list then shows the same hours as the person's page
  function cardOf(u) { const k = "mhk-card:" + u.uid; if (!window.MHKLab || Date.now() - ls.get(k, 0) < 30 * 60e3) return; ls.set(k, Date.now()); window.MHKLab.score(u.uid, u.email).catch(() => {}); }
  // no profile page yet, so no QR and no messages: one step on My page makes them
  function activate(u) {
    const k = "mhk-act:" + u.uid; if (/^\/(vlab|exam|account|login)/.test(location.pathname) || window.MHKV || document.getElementById("mhk-act") || Date.now() - ls.get(k, 0) < 864e5) return;
    if (!(u.emailVerified || (u.providerData || []).some(p => p.providerId === "google.com"))) return;
    const b = document.createElement("div"); b.id = "mhk-act"; b.setAttribute("role", "status"); b.style.cssText = "background:#fff4e5;color:#4a2b00;border-bottom:1px solid #e8b46a;padding:10px 16px;display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap;font-size:16px";
    b.innerHTML = `<span>🔳 ${bi("بقيت خطوة واحدة لتفعيل صفحتك الشخصية وباركودك ورسائلك.", "One step left to switch on your profile page, QR and messages.")}</span><a href="/account.html" style="background:#0b4f6c;color:#fff;border-radius:999px;padding:8px 18px;font-weight:700;text-decoration:none">${bi("تفعيل الآن", "Do it now")}</a><button type="button" style="font:inherit;background:transparent;border:0;color:inherit;cursor:pointer;text-decoration:underline">${bi("لاحقاً", "Later")}</button>`;
    b.querySelector("button").onclick = () => { ls.set(k, Date.now()); b.remove(); }; const m = document.querySelector("main"); if (m) m.before(b); else document.body.prepend(b);
  }
  // once a day per device: the site's record takes the profile's name, and a missing or lost @username is made again
  async function healMine(ea, eu, su, p) {
    const k = "mhk-heal:" + eu.uid, day = new Date().toDateString() + "|" + (p.name || "") + "|" + (p.handle || ""); if (ls.get(k, "") === day || window.MHKV) return;
    try { const db = ea.firestore(), ur = firebase.firestore().collection("users").doc(su.uid), n = String(p.name || "").trim().slice(0, 60), d = await ur.get();
      if (n && d.exists && d.data().name !== n) await ur.set({name: n}, {merge: true});
      const cur = p.handle ? await db.collection("handles").doc(p.handle).get() : null;
      if (!cur || !cur.exists || cur.data().uid !== eu.uid) { const base = autoHandle(low(eu.email)), T = [...(cur && !cur.exists ? [p.handle] : []), base, ...[1, 2, 3, 4].map(() => (base.slice(0, 15) + Math.floor(Math.random() * 9000 + 1000)).slice(0, 20))];
        for (const h of T) { const r = db.collection("handles").doc(h), x = await r.get(); if (x.exists && x.data().uid !== eu.uid) continue; if (!x.exists) await r.set({uid: eu.uid}); if (h !== p.handle) await db.collection("profiles").doc(eu.uid).update({handle: h}); break; } }
      ls.set(k, day); } catch (e) {}
  }
  function siteRole(em) {
    if (OWN0.includes(em) || window.MHKV) return () => {};
    return firebase.firestore().collection("roles").doc(em).live(d => { const r = d.exists ? d.data().r : ""; if (!/^(stu|tch|sub)$/.test(r)) return;
      const K = "mhk-rank:" + em, was = localStorage.getItem("mhk-role:" + em) || "sub"; if (was === r) return;
      localStorage.setItem("mhk-role:" + em, r); ls.set(K, {role: r, lv: (ls.get(K, null) || {}).lv || 0});
      if (r !== "sub") { const pend = ls.get("mhk-rank-new:" + em, []).concat({key: "r:" + r + ":" + Date.now(), em: "🎉", nw: true, at: Date.now(), title: r === "stu" ? (en() ? "Your account is now a verified student" : "تم توثيق حسابك: طالب موثّق ومعتمد") : (en() ? "Your account is now a verified teacher" : "تم توثيق حسابك: أستاذ موثّق ومعتمد"), body: en() ? "Open My page to complete your details." : "افتح «صفحتي» لإكمال بياناتك.", url: "/account.html"}).slice(-10); ls.set("mhk-rank-new:" + em, pend); SRC.rank = pend; merge("rank"); }
      dispatchEvent(new CustomEvent("mhk-role", {detail: r})); }, () => {});
  }
  function start() {
    const auth = firebase.auth(); let stop = null, was = false;
    offBar();
    auth.onAuthStateChanged(async u => {
      if (!u && was) wipeKept(); was = !!u;
      SU = u; LET = null; if (stop) { stop(); stop = null; } SRC.sys = []; SRC.chat = []; SRC.mark = []; SRC.cls = []; SRC.rank = []; SRC.grp = []; SRC.req = []; SRC.sim = []; SRC.upd = []; SRC.feed = []; SRC.creq = []; SRC.vreq = []; SRC.preq = []; SRC.alr = []; SRC.add = []; SRC.gm = []; SRC.det = []; SRC.flt = []; SRC.prp = []; SRC.pls = []; SRC.pmr = []; SRC.pmd = []; SRC.png = []; clearInterval(detT); detT = null; detR = ""; items = []; count = 0; linked = false; EU = null; Object.keys(PRIMED).forEach(k => delete PRIMED[k]);
      if (!u) { placeBell(); return; }
      const em = low(u.email);
      // the sign-up and verification video, once per account on this device: for an account made in the last 7 days,
      // or one that is not yet a verified student or teacher (no role card kept on this device)
      try { const gk = "mhk-guide:" + u.uid, made = u.metadata && u.metadata.creationTime ? Date.parse(u.metadata.creationTime) : 0;
        if (!localStorage.getItem(gk) && window.SiteNav && SiteNav.guide && !/\/exam\/(index\.html)?$/.test(location.pathname)
          && (Date.now() - made < 7 * 864e5 || !ls.get("mhk-rank:" + em, null))) { localStorage.setItem(gk, String(Date.now())); setTimeout(() => SiteNav.guide(), 1500); } } catch (e) {}
      const c = ls.get("mhk-me:" + em, null);
      setMe(c && c.label || shortName(u.displayName || em.split("@")[0]), (c && c.photo) || gPhoto(u));
      if (!firebase.firestore) return;
      // .live = a listener that starts from what the last page knew (assets/db.js); without that file, an ordinary one
      [firebase.firestore.Query, firebase.firestore.DocumentReference].forEach(c => { if (c && !c.prototype.live) c.prototype.live = function () { return this.onSnapshot.apply(this, arguments); }; });
      const stopSite = listenSite(u); stop = stopSite;
      const ea = examApp(); if (!ea) return;
      const exU = () => new Promise(res => { const off = ea.auth().onAuthStateChanged(x => { off(); res(x); }, () => res(null)); });
      let eu = await exU();
      if ((!eu || low(eu.email) !== em) && window.MHKLink && await MHKLink.ensure()) eu = await exU();   // opened from the portal's sign-in
      if (!eu || low(eu.email) !== em || SU !== u) { placeBell(); if (SU === u) { const off = siteRole(em); stop = () => { stopSite(); off(); }; cardOf(u); activate(u); } return; }
      EU = eu; linked = true;
      try { const pd = await ea.firestore().collection("profiles").doc(eu.uid).get(); if (!pd.exists) makeProfile(ea, eu, u);
        const p = pd.data() || {};
        const label = chosen(p.handle, em) ? "@" + p.handle : shortName(p.name || u.displayName || em.split("@")[0]);
        if (pd.exists) healMine(ea, eu, u, p);
        setMe(label, (typeof p.photo === "string" && /^data:image\//.test(p.photo) ? p.photo : "") || gPhoto(u));
      } catch (e) {}
      const stopEx = listen(ea, eu); stop = () => { stopSite(); stopEx(); }; merge();
    });
    // account.js and the home page redraw the header on their own: put the photo and the bell back when they do
    const mo = new MutationObserver(() => { mo.disconnect(); paint(); obs(); });
    const obs = () => { ["acc", "acct"].forEach(id => { const e = $(id); if (e) mo.observe(e, {childList: true, subtree: true, characterData: true}); }); };
    obs();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
