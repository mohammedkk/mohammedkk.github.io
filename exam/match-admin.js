/* Account comparison (developer's dashboard, users tab): what the developer's records hold against each person's own account.
   Who is right: the ROLE comes from the official lists (approved, teachers); everything the person edits on their profile (name, university,
   college, department, specialisation, year, section, study, academic title) comes from the PROFILE, an empty field there never erases a record.
   - role: roles/{email} on the site, the public card roleOf/{sha}, profiles.role are written again when they differ
   - details: approved/{email}, teachers/{email}, teacherDir/{email} take the profile's values
   - hours and level: read from the same score card as the person's page; what only their device can write is listed as waiting
   - email: a verified email with no account, and the account it may belong to; the developer may move the verification
   - QR: each person's code is drawn, read back with the scanner and compared with their account
   Runs by the button and once a day by itself. While the dashboard is open and on screen, edits to profiles are followed live. */
(() => {
"use strict";
const X = window.EXAM, $ = id => document.getElementById(id), bi = X.bi, esc = X.esc, low = e => String(e || "").trim().toLowerCase(), DAY = "mhk-match2-day", str = v => String(v == null ? "" : v).trim();
if (typeof EXA === "undefined" || !$("c-match")) return;
const RN = {own: ["المطور", "Developer"], tch: ["أستاذ", "Teacher"], stu: ["طالب", "Student"], sub: ["مستخدم", "User"], "": ["غير مسجّلة", "None"]}, rn = r => (RN[r] || [r])[document.documentElement.dataset.lang === "en" ? 1 : 0] || r;
const FN = {name: ["الاسم", "Name"], univ: ["الجامعة", "University"], inst: ["الجامعة", "University"], college: ["الكلية", "College"], dept: ["القسم", "Department"], spec: ["التخصص", "Specialisation"], stage: ["المرحلة", "Year"], section: ["الشعبة", "Section"], shift: ["الدراسة", "Study"], title: ["اللقب العلمي", "Title"]};
const ITEMS = {role: ["🪪", "الصفة", "Role"], name: ["✏️", "الاسم", "Name"], data: ["🎓", "البيانات الدراسية", "Study details"], hrs: ["⏱️", "الساعات والمستوى", "Hours and level"], mail: ["📧", "البريد", "Email"], qr: ["🔳", "الباركود", "QR"]};
const SEC = {A: "أ", B: "ب", C: "ج", D: "د", "ا": "أ"}, norm = (f, v) => { v = str(v).slice(0, 100); return f === "section" ? SEC[v.toUpperCase()] || v : v; };
// what the records should hold, from the profile: {field: value}, only where it differs
const wants = (p, rec, tch) => { const o = {}, put = (f, v) => { v = norm(f, v); if (v && v !== str(rec[f])) o[f] = v; }; put("name", p.name); if (tch) { put("inst", p.univ); ["college", "dept", "spec", "title"].forEach(f => put(f, p[f])); } else ["univ", "college", "dept", "spec", "stage", "section", "shift"].forEach(f => put(f, p[f])); return o; };
let db, busy = false, REC = null;
const pool = async (L, n, fn) => { let i = 0; await Promise.all(Array.from({length: n}, async () => { while (i < L.length) await fn(L[i++]); })); };
const link = uid => location.origin + "/account.html?id=" + encodeURIComponent(uid);
const reader = () => window.jsQR ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement("script"); s.src = "/exam/lib/jsQR.min.js"; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
function readBack(text) { const q = qrcode(0, "M"); q.addData(text, "Byte"); q.make(); const n = q.getModuleCount(), c = 4, S = (n + 8) * c, a = new Uint8ClampedArray(S * S * 4).fill(255); for (let y = 0; y < n * c; y++) for (let x = 0; x < n * c; x++) if (q.isDark(Math.floor(y / c), Math.floor(x / c))) { const i = ((y + 4 * c) * S + x + 4 * c) * 4; a[i] = a[i + 1] = a[i + 2] = 0; } const r = jsQR(a, S, S); return r ? r.data : ""; }
// one person's records brought to their profile; answers the list of changes
async function syncPerson(e, p) {
  const out = [], T = REC.T[e], A = REC.A[e];
  const go = async (rec, tch, cols) => { const w = wants(p, rec, tch), k = Object.keys(w); if (!k.length) return; const old = k.map(f => [f, str(rec[f]), w[f]]); for (const c of cols) { const r = db.collection(c).doc(e); if (c === "teacherDir") await r.set(w, {merge: true}); else await r.update(w); } Object.assign(rec, w); old.forEach(x => out.push(x)); };
  if (T) await go(T, true, ["teachers", "teacherDir"]); if (A) await go(A, false, ["approved"]); return out;
}
async function run(auto) {
  if (busy) return; busy = true; const b = $("mt-go"), say = (h, c) => { const m = $("mt-msg"); m.hidden = false; m.className = "msg " + (c || ""); m.innerHTML = h; }; b.disabled = true; say("⏳ " + bi("جارٍ المقارنة…", "Comparing…"));
  try { const su = await X.siteUser; if (!su || !X.isAdmin(su)) throw {code: "signin"}; const sd = firebase.firestore(), SN = window.SiteNav;
    const [ap, tc, bl, pr, us, rl, lt, hd] = await Promise.all([db.collection("approved").get(), db.collection("teachers").get(), db.collection("blocked").get(), db.collection("profiles").get(), sd.collection("users").get(), sd.collection("roles").get(), sd.collection("labtime").get(), db.collection("handles").get()]), map = q => Object.fromEntries(q.docs.map(d => [d.id, d.data()]));
    await reader().catch(() => {}); REC = {A: map(ap), T: map(tc)}; const {A, T} = REC, B = map(bl), RL = map(rl), LT = map(lt), H = map(hd), P = {}, U = {};
    pr.docs.forEach(d => { const x = d.data(); if (x.email) P[low(x.email)] = {ref: d.ref, uid: d.id, ...x}; });
    us.docs.forEach(d => { const x = d.data(), e = low(x.email); if (!e) return; if (!U[e]) U[e] = {n: 0, use: 0, name: x.name || ""}; U[e].n++; if ((x.usageMin || 0) >= U[e].use) { U[e].use = x.usageMin || 0; U[e].name = x.name || U[e].name; } });
    const E = [...new Set([...Object.keys(A), ...Object.keys(T), ...Object.keys(U), ...Object.keys(P)])].filter(e => e && !X.ADMINS.includes(e) && !B[e]), D = [], nm = e => str((P[e] || {}).name || (A[e] || {}).name || (T[e] || {}).name || (U[e] || {}).name), C = Object.fromEntries(Object.keys(ITEMS).map(k => [k, {fix: 0, wait: 0, bad: 0}]));
    // st: fix = corrected now, wait = the person's own device completes it, bad = failed or needs the developer
    const add = (e, k, f, was, now, st, why) => { C[k][st]++; D.push({e, k, f, was, now, st, why}); }, at = () => firebase.firestore.FieldValue.serverTimestamp();
    await pool(E, 12, async e => { const p = P[e], real = T[e] ? "tch" : A[e] ? "stu" : "sub", F = v => v !== undefined && v !== real && !(real === "sub" && !v), tryDo = async (k, f, was, now, fn) => { try { await fn(); add(e, k, f, was, now, "fix"); } catch (x) { add(e, k, f, was, now, "bad", x.code || String(x)); } };
      const ref = db.collection("roleOf").doc(await X.sha(e)), card = await ref.get().then(d => d.exists ? d.data().r : "").catch(() => undefined);
      if (F(card)) await tryDo("role", ["البطاقة العامة", "Public card"], rn(card), rn(real), () => ref.set({r: real, at: at()})); if (F((RL[e] || {}).r || "")) await tryDo("role", ["نسخة الموقع", "Site copy"], rn((RL[e] || {}).r || ""), rn(real), () => sd.collection("roles").doc(e).set({r: real, at: at()})); if (p && F(p.role || "")) await tryDo("role", ["صفحته الشخصية", "Profile"], rn(p.role || ""), rn(real), () => p.ref.update({role: real}));
      if (p) { try { (await syncPerson(e, p)).forEach(([f, o, n]) => add(e, f === "name" ? "name" : "data", FN[f], o, n, "fix")); } catch (x) { add(e, "data", ["السجل", "Record"], "", "", "bad", x.code || String(x)); }
        const rec = T[e] || A[e] || {}, lack = Object.keys(FN).filter(f => f !== "name" && f !== "inst" && str(rec[f === "univ" && T[e] ? "inst" : f]) && !str(p[f])); if (lack.length) add(e, "data", ["صفحته الشخصية", "Profile"], "—", lack.map(f => FN[f][document.documentElement.dataset.lang === "en" ? 1 : 0]).join("، "), "wait");
        if (U[e] && U[e].name !== str(p.name).slice(0, 60)) add(e, "name", ["سجل الموقع", "Site record"], U[e].name, str(p.name), "wait");
        const ok = !window.jsQR || (() => { try { return readBack(link(p.uid)) === link(p.uid); } catch (x) { return false; } })(); if (!ok) add(e, "qr", ["قراءة الباركود", "Reading the code"], "", link(p.uid), "bad", "unreadable");
        if (!p.handle || !H[p.handle] || H[p.handle].uid !== p.uid) add(e, "qr", ["اسم المستخدم", "Username"], p.handle ? "@" + p.handle : "—", "", "wait"); }
      const u = U[e], c = LT[e]; if (u) { if (u.n > 1) add(e, "mail", ["حسابان بالبريد نفسه", "Two accounts, one email"], String(u.n), "1", "wait");
        const pts = c ? Math.max(c.points || 0, (c.points || 0) - (c.app || 0) + u.use) : u.use, L = SN && real !== "sub" ? SN.level(real, pts) : null, t = m => `${Math.floor(m / 60)}:${String(Math.round(m % 60)).padStart(2, "0")}`;
        if (!c && u.use) add(e, "hrs", ["بطاقة الرصيد", "Score card"], "—", t(u.use), "wait"); else if (p && L && (+p.lv || 0) !== L.n) add(e, "hrs", ["المستوى على صفحته", "Level on the profile"], String(p.lv || "—"), String(L.n), "wait"); } });
    // a verified email with no account: a mistyped or a changed email
    const words = s => new Set(X.arNorm ? X.arNorm(s).split(/\s+/) : str(s).replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").split(/\s+/)), like = (a, z) => { const w = words(nm(a)), v = words(nm(z)); return [...w].filter(x => x.length > 2 && v.has(x)).length * 3 + (a.split("@")[0].slice(0, 5) === z.split("@")[0].slice(0, 5) ? 3 : 0); };
    const lone = E.filter(e => (A[e] || T[e]) && !U[e] && !P[e]), free = E.filter(e => U[e] && !A[e] && !T[e]); lone.forEach(e => add(e, "mail", ["موثّق بلا حساب", "Verified, no account"], e, "", "bad", "no-account"));
    try { localStorage.setItem(DAY, new Date().toDateString()); } catch (x) {}
    const fx = D.filter(o => o.st === "fix").length, wt = new Set(D.filter(o => o.st === "wait").map(o => o.e)).size, bd = D.filter(o => o.st === "bad").length, noP = E.filter(e => !P[e]).length;
    say(`${bd ? "⚠️" : "✅"} ${bi(`قورن ${E.length} حساباً. التعديلات التي وُحّدت الآن: ${fx}. حسابات تكتمل عند فتح صاحبها للموقع: ${wt}. تحتاج قرارك: ${bd}.`, `${E.length} accounts compared. Brought together now: ${fx}. Completed when the person next opens the site: ${wt}. Need your decision: ${bd}.`)}`, bd ? "" : "ok");
    const ST = {fix: ["✅ وُحّد", "✅ Unified"], wait: ["⏳ يكتمل عند دخوله", "⏳ On their next visit"], bad: ["⚠️ يحتاج قرارك", "⚠️ Needs you"]};
    let pick = "", stt = D.some(o => o.st !== "wait") ? "" : "wait"; const box = $("mt-rows");
    const draw = () => { const Z = D.filter(o => (!pick || o.k === pick) && (!stt || o.st === stt)).sort((x, y) => "bad fix wait".indexOf(x.st) - "bad fix wait".indexOf(y.st));
      box.innerHTML = `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px;margin:12px 0">${Object.entries(ITEMS).map(([k, v]) => { const c = C[k], n = c.fix + c.wait + c.bad; return `<button type="button" class="btn${pick === k ? "" : " ghost"}" data-k="${k}" style="display:block;height:auto;text-align:start;padding:10px 12px;white-space:normal"><b>${v[0]} ${bi(v[1], v[2])}</b><br><small>${n ? [c.fix && bi(`وُحّد ${c.fix}`, `${c.fix} unified`), c.wait && bi(`بانتظار الدخول ${c.wait}`, `${c.wait} waiting`), c.bad && bi(`يحتاج قرارك ${c.bad}`, `${c.bad} need you`)].filter(Boolean).join(" · ") : "✅ " + bi("مطابق", "Matches")}</small></button>`; }).join("")}</div>
        <div class="row"><label>${bi("العرض", "Show")}<select id="mt-s">${[["", "الكل", "All"], ["fix", "ما وُحّد الآن", "Unified now"], ["wait", "بانتظار دخول صاحبه", "Waiting"], ["bad", "يحتاج قرارك", "Needs you"]].map(o => `<option value="${o[0]}"${stt === o[0] ? " selected" : ""}>${document.documentElement.dataset.lang === "en" ? o[2] : o[1]}</option>`).join("")}</select></label></div>
        ${Z.length ? `<div class="tblw" style="max-height:60vh;overflow:auto"><table class="tbl"><thead><tr><th>${bi("الاسم", "Name")}</th><th>${bi("البيان", "Item")}</th><th>${bi("كان", "Was")}</th><th>${bi("المعتمد", "Correct")}</th><th>${bi("الحالة", "State")}</th></tr></thead><tbody>${Z.map(o => `<tr><td>${esc(nm(o.e))}<br><small dir="ltr">${esc(o.e)}</small></td><td>${ITEMS[o.k][0]} ${bi(esc(o.f[0]), esc(o.f[1]))}</td><td>${esc(o.was || "—")}</td><td>${o.why === "no-account" ? `<select data-mv="${esc(o.e)}"><option value="">${document.documentElement.dataset.lang === "en" ? "Move to…" : "نقل التوثيق إلى…"}</option>${free.slice().sort((x, y) => like(o.e, y) - like(o.e, x)).map(z => `<option value="${esc(z)}">${esc(nm(z))} · ${esc(z)}</option>`).join("")}</select>` : esc(o.now || "—")}</td><td>${bi(...ST[o.st])}${o.why && o.why !== "no-account" ? `<br><small>${esc(o.why)}</small>` : ""}</td></tr>`).join("")}</tbody></table></div>` : `<p>✅ ${bi("لا يوجد اختلاف هنا.", "No differences here.")}</p>`}
        <p class="note">${bi(`${noP} حساباً بلا صفحة شخصية، فلا باركود لهم بعد. يظهر لهم في الموقع شريط «تفعيل الآن»، وبعده ينشأ الباركود مباشرة. باركود كل من له صفحة قُرئ فعلياً وقورن بحسابه.`, `${noP} accounts have no profile page, so no QR yet; the site shows them a “Do it now” strip that makes both. Every existing QR was read back and compared.`)}</p>`;
      box.querySelectorAll("[data-k]").forEach(x => x.onclick = () => { pick = pick === x.dataset.k ? "" : x.dataset.k; draw(); }); $("mt-s").onchange = e => { stt = e.target.value; draw(); };
      box.querySelectorAll("[data-mv]").forEach(s => s.onchange = () => move(s.dataset.mv, s.value, s)); };
    draw(); if (fx && window.MHKUsersDraw && $("us-load") && window.MHKUsers) $("us-load").click();
  } catch (e) { if (auto) $("mt-msg").hidden = true; else say(e.code === "signin" ? bi("سجّل الدخول في التطبيق بحساب المطور أولاً.", "Sign in to the app with the developer account first.") : esc(e.code || String(e)), "err"); }
  b.disabled = false; busy = false;
}
// the verification of an email with no account goes to the account the developer chose
async function move(from, to, s) {
  if (!to) return; if (!confirm((document.documentElement.dataset.lang === "en" ? "Move the verification from " : "نقل التوثيق من ") + from + (document.documentElement.dataset.lang === "en" ? " to " : " إلى ") + to + "؟")) { s.value = ""; return; }
  s.disabled = true; try { const w = db.batch(), role = REC.T[from] ? "tch" : "stu"; for (const c of role === "tch" ? ["teachers", "teacherDir"] : ["approved"]) { const d = await db.collection(c).doc(from).get(); if (d.exists) { w.set(db.collection(c).doc(to), d.data()); w.delete(d.ref); } } await w.commit(); await X.roleCard(db, to, role); await X.roleCard(db, from, "sub"); run(); } catch (e) { s.disabled = false; alert(e.code || String(e)); }
}
/* ---------- live: a person's edit reaches the records and the lists while the dashboard is on screen ---------- */
let off = null, SIG = {}; const sig = p => JSON.stringify(["name", "univ", "college", "dept", "spec", "stage", "section", "shift", "title", "email", "handle", "hrs", "lv"].map(f => p[f] || ""));
function follow() {
  const on = document.visibilityState === "visible" && /^(users|stu|staff|crd|head)$/.test(window.MHKTab || ""); if (!on) { if (off) { off(); off = null; SIG = {}; } return; } if (off || !db) return;
  let first = true; off = db.collection("profiles").onSnapshot(async q => { const ch = []; q.docs.forEach(d => { const p = {uid: d.id, ...d.data()}, s = sig(p); if (!first && SIG[d.id] !== s) ch.push(p); SIG[d.id] = s; }); if (first) { first = false; return; } if (!ch.length) return;
    for (const p of ch) { const e = low(p.email); if (!e) continue; try { if (!REC) REC = {A: {}, T: {}}; const [a, t] = await Promise.all([db.collection("approved").doc(e).get(), db.collection("teachers").doc(e).get()]); if (a.exists) REC.A[e] = a.data(); else delete REC.A[e]; if (t.exists) REC.T[e] = t.data(); else delete REC.T[e]; await syncPerson(e, p); } catch (x) { console.warn("match", x.code || x); }
      const r = (window.MHKUsers || []).find(x => x.em === e); if (r) { r.name = p.name || r.name; r.uid = p.uid; } }
    if (window.MHKUsersDraw && window.MHKUsers && !(document.activeElement && $("c-users").contains(document.activeElement) && /SELECT|INPUT/.test(document.activeElement.tagName))) window.MHKUsersDraw(); if (window.MHKUsers) dispatchEvent(new Event("mhk-users"));
  }, () => { off = null; });
}
EXA.auth().onAuthStateChanged(u => { if (!u || !X.isAdmin(u) || db) return; db = EXA.firestore(); $("c-match").hidden = $("c-sys").hidden = false; $("mt-go").onclick = () => run(); addEventListener("mhk-tab", follow); document.addEventListener("visibilitychange", follow); follow();
  let d = ""; try { d = localStorage.getItem(DAY); } catch (e) {} if (/[?&]admin/.test(location.search) && d !== new Date().toDateString()) setTimeout(() => run(true), 4000); });
})();
