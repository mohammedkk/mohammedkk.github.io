/* The class section dashboard (لوحة الشعبة الدراسية): one screen per section for its teacher and the developer.
   Reads what the portal already keeps (exam project): classes/{cid} and its members, lectures (+ in/{uid}, prep/{uid}),
   examResults/{uid}/r (classId = cid), reports/{uid}; and from the site project the lab time of each student
   (labtime/{email} and its labs). Writes: lab groups and the public roster on the class doc (labGroups {uid: board},
   roster [{u, n, g}], names only, so students see their classmates on My page), attendance corrections in
   lectures/{lid}/in/{uid}, and report grades in reports/{uid} {exps: {"fund:3": {s, m, w}}}.
   Link: /exam/section.html#c=<class id>. Students and other teachers get a notice instead. */
(() => {
"use strict";
const X = window.EXAM, $ = id => document.getElementById(id), bi = X.bi, esc = X.esc;
const ar = () => document.documentElement.dataset.lang !== "en", tx = (a, e) => (ar() ? a : e), low = s => String(s || "").trim().toLowerCase();
const root = $("sec-root"), cid = new URLSearchParams(location.hash.slice(1)).get("c") || "";
const LABS = window.LAB_EXPS || [], SN = () => window.SiteNav;
const ms = t => (t && t.toMillis ? t.toMillis() : t && t.seconds ? t.seconds * 1000 : 0);
const card = (h, id) => `<section class="card"${id ? ` id="${id}"` : ""}>${h}</section>`;
const ST = {p: ["حاضر", "Present", "✅"], l: ["متأخر", "Late", "🕒"], x: ["معذور", "Excused", "📄"], a: ["غائب", "Absent", "❌"]};
const RS = {"": ["لم يسلّم", "Not handed in"], s: ["سلّم", "Handed in"], g: ["مُقيَّم", "Graded"]};
const SIMKEY = {fund: "vlab-fund", dig: "vlab-del003"};
const expKey = e => e.lab + ":" + e.i;
const expName = e => { const L = LABS.find(l => l[0] === e.lab), x = L && L[3] && L[3][e.i - 1]; return x ? tx(x[0], x[1] || x[0]) : `${e.lab} ${e.i}`; };
addEventListener("hashchange", () => location.reload());

if (typeof EXA === "undefined") { root.innerHTML = card(`<p class="msg err">${bi("تعذّر الاتصال بالخادم. تأكد من الإنترنت ثم أعد فتح الصفحة.", "Could not reach the server.")}</p>`); return; }
const db = EXA.firestore(), FV = firebase.firestore.FieldValue, site = () => firebase.firestore();
const deny = (who) => card(`<p class="msg err" style="margin:0">🚫 ${bi(`هذه اللوحة غير مخصّصة لك. أنت حالياً بصفة «${who[0]}»، ولا تملك الصلاحيات اللازمة؛ فلوحة الشعبة لأستاذ الشعبة وللمطوّر وحدهما. سُجّلت هذه المحاولة.`, `This panel is not for you. You are currently ${who[1]} and do not have the needed permissions; the section dashboard is for the section's teacher and the developer alone. This attempt has been logged.`)}</p><p><a class="btn" href="/exam/me.html">${bi("صفحتي", "My page")}</a></p>`);

EXA.auth().onAuthStateChanged(async u => {
  root.innerHTML = "";
  if (!u) return X.authBox($("sec-auth"), bi("سجّل الدخول بحساب الأستاذ لفتح لوحة الشعبة.", "Sign in with the teacher account to open the section dashboard."));
  $("sec-auth").innerHTML = "";
  const em = low(u.email), owner = X.isAdmin(u);
  const teach = owner || await db.collection("teachers").doc(em).get().then(d => d.exists).catch(() => false);
  if (!teach) { const stu = await db.collection("approved").doc(em).get().then(d => d.exists).catch(() => false);
    try { window.MHKA && MHKA.send("intrude", "/exam/section.html"); } catch (e) {}
    root.innerHTML = deny(stu ? ["طالب موثّق", "a verified student"] : ["مستخدم غير موثّق", "an unverified user"]); return; }
  if (!cid) return pickClass(em, owner);
  let C; try { const d = await db.collection("classes").doc(cid).get(); if (!d.exists) throw {code: "not-found"}; C = {id: d.id, ...d.data()}; }
  catch (e) { root.innerHTML = card(`<p class="msg err">${bi("لم أجد هذه الشعبة.", "Section not found.")}</p>`); return; }
  if (!owner && low(C.ownerEmail) !== em) { root.innerHTML = deny(["أستاذ (لشعبة غير هذه)", "a teacher of another section"]); return; }
  board(C, u, owner);
});

// no section chosen: the teacher's own sections (the developer: every section)
async function pickClass(em, owner) {
  root.innerHTML = card(`<p>${bi("جارٍ تحميل الشعب…", "Loading sections…")}</p>`);
  const q = owner ? await db.collection("classes").get() : await db.collection("classes").where("ownerEmail", "==", em).get();
  const L = q.docs.map(d => ({id: d.id, ...d.data()})).sort((a, b) => String(a.subjectName || a.name).localeCompare(String(b.subjectName || b.name)));
  root.innerHTML = card(`<h2 style="margin-top:0">${bi("اختر الشعبة", "Choose a section")}</h2>${L.length ? L.map(c => `<p style="margin:6px 0"><a class="btn ghost" href="#c=${esc(c.id)}">📊 ${esc(label(c))}${owner ? ` <small class="muted">· ${esc(tname(c))}</small>` : ""}</a></p>`).join("") : `<p class="muted">${bi("لا توجد شعب بعد. أنشئها من «المقررات الدراسية والشُّعب» في لوحة الأستاذ.", "No sections yet. Create them from Courses and sections in the teacher dashboard.")}</p>`}`);
}
const tname = c => String(c.teacher || c.ownerEmail || "").replace(/^\s*(ال)?[اأ]ستاذ\s*:?\s*/, "");
const label = c => [c.subjectName || c.name, c.stage && tx("المرحلة ", "Year ") + c.stage, c.section && tx("شعبة ", "Section ") + c.section, c.shift].filter(Boolean).join(" · ");

async function board(C, u, owner) {
  root.innerHTML = card(`<p>${bi("جارٍ جمع بيانات الشعبة…", "Gathering the section's data…")}</p>`);
  const cref = db.collection("classes").doc(cid);
  // members and their profiles
  const mq = await cref.collection("members").get(), M = mq.docs.map(d => ({id: d.id, ...d.data()}));
  const ok = M.filter(m => m.status === "approved"), pend = M.filter(m => m.status === "pending");
  const P = {}; await Promise.all(ok.map(m => db.collection("profiles").doc(m.id).get().then(d => { P[m.id] = d.data() || {}; }).catch(() => { P[m.id] = {}; })));
  const nm = m => (P[m.id] && P[m.id].name) || m.name || m.email || m.id;
  ok.sort((a, b) => nm(a).localeCompare(nm(b), "ar"));
  // lectures with their attendance and preparation records
  const lq = await cref.collection("lectures").get().catch(() => ({docs: []}));
  const L = lq.docs.map(d => ({id: d.id, ...d.data()})).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : ms(a.startAt) - ms(b.startAt)));
  await Promise.all(L.map(async l => { const [i, p] = await Promise.all([cref.collection("lectures").doc(l.id).collection("in").get().catch(() => ({docs: []})), cref.collection("lectures").doc(l.id).collection("prep").get().catch(() => ({docs: []}))]);
    l.in = Object.fromEntries(i.docs.map(d => [d.id, d.data()])); l.prep = Object.fromEntries(p.docs.map(d => [d.id, d.data()])); }));
  // granted leave (the coordinator) counts as excused by itself, and the coordinator gets the count of absences
  if (window.CRD) await CRD.syncClass(db, u, C, ok.map(m => ({uid: m.id, email: m.email || (P[m.id] || {}).email, name: nm(m), at: m.at})), L).catch(() => 0);
  // reports, marks, lab time
  const R = {}, MK = {}, LT = {};
  await Promise.all(ok.map(async m => {
    R[m.id] = await cref.collection("reports").doc(m.id).get().then(d => (d.data() || {}).exps || {}).catch(() => ({}));
    MK[m.id] = await db.collection("examResults").doc(m.id).collection("r").where("classId", "==", cid).get().then(q => q.docs.map(d => d.data())).catch(() => []);
    const e2 = low(m.email || (P[m.id] || {}).email);
    if (e2) { const [cardD, labs] = await Promise.all([site().collection("labtime").doc(e2).get().then(d => d.data() || null).catch(() => null), site().collection("labtime").doc(e2).collection("labs").get().then(q => Object.fromEntries(q.docs.map(d => [d.id, d.data()]))).catch(() => ({}))]);
      LT[m.id] = {card: cardD, labs}; } else LT[m.id] = {card: null, labs: {}};
  }));
  const S = {C, ok, pend, P, nm, L, R, MK, LT, owner, u, tab: "stu"};
  // keep the roster students see on My page in step (names and lab groups only)
  syncRoster(S).catch(() => {});
  draw(S);
}

/* ---------- derived figures ---------- */
const stOf = (l, uid, m) => { const r = l.in && l.in[uid]; if (r) return r.st || "p"; if (l.status === "open") return ""; if (m && ms(m.at) > (ms(l.closedAt) || ms(l.startAt) || Date.parse(l.date))) return "-"; return l.status === "closed" ? "a" : ""; };
const attOf = (S, m) => { const v = S.L.map(l => stOf(l, m.id, m)).filter(x => x && x !== "-"); const pres = v.filter(x => x === "p" || x === "l" || x === "x").length, abs = v.filter(x => x === "a").length;
  return {n: v.length, pres, abs, pct: v.length ? Math.round(pres / v.length * 100) : null}; };
const expsOf = S => { const m = new Map(); S.L.forEach(l => (l.exps || []).forEach(e => { if (!m.has(expKey(e))) m.set(expKey(e), {...e, on: []}); m.get(expKey(e)).on.push(l); })); return [...m.values()]; };
const marksOf = (S, m) => { const ex = S.MK[m.id].map(r => ({id: "x:" + r.sid, t: r.title || [r.subject, r.type].filter(Boolean).join(" · ") || tx("امتحان", "Exam"), mark: r.mark, w: r.weight, at: ms(r.at)}));
  const rp = Object.entries(S.R[m.id] || {}).filter(([, v]) => v && v.s === "g" && v.m != null).map(([k, v]) => { const [lab, i] = k.split(":"); return {id: "r:" + k, t: tx("تقرير: ", "Report: ") + expName({lab, i: +i}), mark: v.m, w: v.w || 10, at: 9e15}; });
  const all = ex.concat(rp), avg = all.length ? Math.round(all.reduce((a, r) => a + (r.w ? r.mark / r.w : 0), 0) / all.length * 100) : null; return {all, avg}; };
const labMin = (S, m) => { const c = S.LT[m.id].card; return c ? (c.lab || 0) : Math.round(Object.values(S.LT[m.id].labs).reduce((a, x) => a + (x.total || 0), 0) / 60); };
const expTime = (S, m, e) => { const k = SIMKEY[e.lab], L = k && S.LT[m.id].labs[k], x = L && L.exps && L.exps["e" + e.i]; return x ? Math.round((x.t || 0) / 60) : 0; };
const prepDone = (S, m, e) => e.on.some(l => { const d = l.prep[m.id]; return d && d.done && d.done[e.lab + "_" + e.i]; });
const lvName = (S, m) => { const p = S.P[m.id] || {}, n = esc(S.nm(m)); return SN() && SN().nameHTML && p.lv >= 2 ? SN().nameHTML(S.nm(m), "stu", Math.min(+p.lv, 5), n) : n; };
const groups = S => S.C.labGroups || {};

/* ---------- drawing ---------- */
function draw(S) {
  const C = S.C, A = S.ok.map(m => attOf(S, m)), Mx = S.ok.map(m => marksOf(S, m));
  const attPct = (() => { const n = A.reduce((a, x) => a + x.n, 0), p = A.reduce((a, x) => a + x.pres, 0); return n ? Math.round(p / n * 100) : null; })();
  const mAvg = (() => { const v = Mx.map(x => x.avg).filter(x => x != null); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; })();
  const E = expsOf(S), lateRep = S.ok.filter(m => E.some(e => e.on.some(l => l.status === "closed") && !(S.R[m.id] || {})[expKey(e)])).length;
  const hrs = S.ok.length ? Math.round(S.ok.reduce((a, m) => a + labMin(S, m), 0) / S.ok.length / 6) / 10 : 0;
  const many = S.ok.filter((m, i) => A[i].abs >= 3);
  const joinUrl = location.origin + "/account.html?join=" + (C.code || "");
  root.innerHTML = card(`
    <div style="display:flex;gap:14px;flex-wrap:wrap;align-items:flex-start">
      <div style="flex:1;min-width:240px"><h2 style="margin:0">${esc(label(C))}</h2>
        <p class="muted" style="margin:4px 0">${bi("الأستاذ", "Teacher")}: ${esc(tname(C))} · ${bi("الطلبة", "Students")}: <b>${S.ok.length}</b> · ${bi("المحاضرات", "Lectures")}: <b>${S.L.length}</b></p>
        ${C.code ? `<p style="margin:6px 0">${bi("رمز الانضمام", "Join code")}: <b dir="ltr" style="font-size:18px;letter-spacing:2px">${esc(C.code)}</b> <button class="btn ghost" type="button" id="sc-qr" style="min-height:32px;padding:2px 10px">📷 ${bi("باركود الانضمام", "Join QR")}</button></p><div id="sc-qrbox" hidden style="width:220px;background:#fff;border-radius:10px;padding:6px">${X.qr(joinUrl, 4)}</div>` : ""}
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><a class="btn ghost" href="/exam/attendance.html#class=${esc(cid)}">🗓️ ${bi("سجل الحضور", "Attendance register")}</a><a class="btn ghost" href="/exam/teacher.html">${bi("لوحة الأستاذ", "Teacher dashboard")}</a></div>
    </div>
    ${S.pend.length ? `<div class="warn" style="margin-top:10px"><b>⏳ ${bi(`طلبات انضمام تنتظر قرارك (${S.pend.length})`, `Join requests waiting (${S.pend.length})`)}</b>${S.pend.map(m => `<div style="margin:4px 0">${esc(m.name || m.email)} <span dir="ltr" class="muted">${esc(m.email || "")}</span> <button class="btn" type="button" data-acc="${esc(m.id)}" style="min-height:30px;padding:2px 10px">${bi("قبول", "Accept")}</button> <button class="btn ghost" type="button" data-rej="${esc(m.id)}" style="min-height:30px;padding:2px 10px">${bi("رفض", "Refuse")}</button></div>`).join("")}</div>` : ""}
    <div class="kpis">
      <div class="kpi"><b>${attPct == null ? "—" : attPct + "%"}</b>${bi("نسبة الحضور", "Attendance")}</div>
      <div class="kpi"><b>${mAvg == null ? "—" : mAvg + "%"}</b>${bi("معدل الدرجات", "Average mark")}</div>
      <div class="kpi"><b>${lateRep}</b>${bi("طلبة متأخرون بالتقارير", "Students behind on reports")}</div>
      <div class="kpi"><b>${hrs}</b>${bi("متوسط ساعات المختبرات الافتراضية", "Avg. virtual-lab hours")}</div>
    </div>
    ${many.length ? `<p class="warn">⚠️ ${bi("غياب 3 مرات أو أكثر", "Absent 3 times or more")}: ${many.map(m => esc(S.nm(m)) + ` (${attOf(S, m).abs})`).join("، ")}</p>` : ""}
    <div class="tabs" role="tablist">${[["stu", "الطلبة", "Students"], ["grp", "مجاميع المختبر", "Lab groups"], ["att", "الحضور", "Attendance"], ["exp", "التجارب والتقارير", "Experiments & reports"], ["mk", "الدرجات", "Marks"]].map(([k, a, e]) => `<button type="button" class="btn ${S.tab === k ? "" : "ghost"}" data-tab="${k}" aria-current="${S.tab === k}">${bi(a, e)}</button>`).join("")}</div>
    <div id="sc-body"></div><p id="sc-msg" class="muted" role="status"></p>`);
  const qb = $("sc-qr"); if (qb) qb.onclick = () => { $("sc-qrbox").hidden = !$("sc-qrbox").hidden; };
  root.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => { S.tab = b.dataset.tab; draw(S); });
  root.querySelectorAll("[data-acc]").forEach(b => b.onclick = () => accept(S, b.dataset.acc, true));
  root.querySelectorAll("[data-rej]").forEach(b => b.onclick = () => accept(S, b.dataset.rej, false));
  ({stu: tabStudents, grp: tabGroups, att: tabAtt, exp: tabExp, mk: tabMarks})[S.tab](S, $("sc-body"));
}
const say = (a, e, bad) => { const m = $("sc-msg"); if (m) { m.textContent = tx(a, e); m.style.color = bad ? "#d9692e" : ""; } };
const fail = e => say("لم يُحفظ: " + (e.code || e), "Not saved: " + (e.code || e), true);

async function accept(S, mid, yes) {
  const m = S.pend.find(x => x.id === mid); if (!m) return;
  try { await db.collection("classes").doc(cid).collection("members").doc(mid).update({status: yes ? "approved" : "rejected"});
    if (yes && m.email) await db.collection("approved").doc(low(m.email)).set({name: m.name || "", email: low(m.email), stage: S.C.stage || "", ay: X.acadYear(), by: low(S.u.email), via: "class", classId: cid, memberUid: mid, at: FV.serverTimestamp()}).then(() => X.roleCard && X.roleCard(db, low(m.email), "stu")).catch(() => {});
    board(S.C, S.u, S.owner); } catch (e) { fail(e); }
}

// 2 · the students
function tabStudents(S, el) {
  const G = groups(S);
  el.innerHTML = `<div class="tw"><table><thead><tr><th>#</th><th>${bi("الطالب", "Student")}</th><th>${bi("المجموعة", "Group")}</th><th>${bi("الحضور", "Attendance")}</th><th>${bi("معدل الدرجات", "Avg. mark")}</th><th>${bi("ساعات المختبرات", "Lab hours")}</th><th></th></tr></thead><tbody>
    ${S.ok.map((m, i) => { const a = attOf(S, m), k = marksOf(S, m); return `<tr><td>${i + 1}</td><td>${lvName(S, m)}${m.asst ? ` <small style="background:#c58a00;color:#fff;border-radius:999px;padding:0 7px">🎖️ ${bi("طالب مساعد", "Assistant")}</small>` : ""}${m.auto ? ` <small class="muted">${bi("(انضم تلقائياً)", "(auto-joined)")}</small>` : ""}</td>
      <td>${G[m.id] ? bi("لوحة " + G[m.id], "Board " + G[m.id]) : "—"}</td><td>${a.pct == null ? "—" : `${a.pct}% <small class="muted">(${a.pres}/${a.n})</small>`}${a.abs >= 3 ? " ⚠️" : ""}</td>
      <td>${k.avg == null ? "—" : k.avg + "%"}</td><td>${(labMin(S, m) / 60).toFixed(1)}</td><td><a class="btn ghost" style="min-height:30px;padding:2px 10px" href="/exam/me.html#u=${esc(m.id)}">${bi("الملف", "Profile")}</a> <button class="btn ghost" type="button" data-merit="${esc(m.id)}" style="min-height:30px;padding:2px 10px">⭐ ${bi("نقاط التقييم والترقية", "Points and promotion")}</button></td></tr>`; }).join("") || `<tr><td colspan="7" class="muted">${bi("لا يوجد طلبة مقبولون بعد.", "No accepted students yet.")}</td></tr>`}
    </tbody></table></div>
    <p><button class="btn ghost" type="button" id="sc-csv1">⬇️ ${bi("تصدير قائمة الطلبة (Excel)", "Export the list (Excel)")}</button></p>`;
  el.querySelectorAll("[data-merit]").forEach(b => b.onclick = () => { const m = S.ok.find(x => x.id === b.dataset.merit); MHKMerit.open({email: m.email || (S.P[m.id] || {}).email, uid: m.id, name: S.nm(m), cls: label(S.C), by: low(S.C.ownerEmail) === low(S.u.email) ? tname(S.C) : ""}); });
  $("sc-csv1").onclick = () => X.csv([[tx("الاسم", "Name"), tx("البريد", "Email"), tx("المجموعة", "Group"), tx("نسبة الحضور", "Attendance %"), tx("الغياب", "Absences"), tx("معدل الدرجات", "Avg. mark %"), tx("ساعات المختبرات", "Lab hours")],
    ...S.ok.map(m => { const a = attOf(S, m), k = marksOf(S, m); return [S.nm(m), m.email || "", G[m.id] || "", a.pct ?? "", a.abs, k.avg ?? "", (labMin(S, m) / 60).toFixed(1)]; })], `section-${(S.C.code || cid)}-students.csv`);
}

// 3 · lab groups: students spread over the boards (by hand or at once), saved on the class with the names-only roster
function tabGroups(S, el) {
  const G = {...groups(S)}, nb = S.C.boards || 10;
  const draw2 = () => {
    const by = {}; S.ok.forEach(m => { const g = G[m.id] || 0; (by[g] = by[g] || []).push(m); });
    el.innerHTML = `<div class="row" style="gap:8px;flex-wrap:wrap;align-items:end">
        <label>${bi("عدد لوحات المختبر", "Lab boards")} <input type="number" id="sg-nb" min="1" max="30" value="${nb}" style="width:80px"></label>
        <label>${bi("طريقة التوزيع", "How")} <select id="sg-how"><option value="abc">${bi("حسب الاسم", "By name")}</option><option value="rnd">${bi("عشوائي", "Random")}</option></select></label>
        <button class="btn" type="button" id="sg-auto">${bi("وزّع تلقائياً", "Spread at once")}</button>
        <button class="btn" type="button" id="sg-save">💾 ${bi("حفظ المجاميع", "Save groups")}</button></div>
      <p class="muted">${bi("يرى كل طالب في صفحته رقم لوحته وأسماء زملائه في المجموعة والشعبة فقط، دون أي بيانات أخرى.", "Each student sees on My page their board number and the names of their group and section, nothing else.")}</p>
      <div class="grp">${Object.keys(by).sort((a, b) => a - b).map(g => card(`<h3 style="margin:0 0 6px">${+g ? bi("لوحة " + g, "Board " + g) : bi("غير موزّعين", "Not placed")} <small class="muted">(${by[g].length})</small></h3>${by[g].map(m => `<div style="display:flex;gap:6px;align-items:center;margin:3px 0"><span style="flex:1">${lvName(S, m)}</span><select data-g="${esc(m.id)}">${[0, ...Array.from({length: +($("sg-nb") || {}).value || nb}, (_, i) => i + 1)].map(i => `<option value="${i}"${(G[m.id] || 0) === i ? " selected" : ""}>${i || "—"}</option>`).join("")}</select></div>`).join("")}`)).join("")}</div>`;
    el.querySelectorAll("[data-g]").forEach(s => s.onchange = () => { G[s.dataset.g] = +s.value; if (!G[s.dataset.g]) delete G[s.dataset.g]; draw2(); });
    $("sg-auto").onclick = () => { const n = Math.max(1, +$("sg-nb").value || nb), L = S.ok.slice(); if ($("sg-how").value === "rnd") L.sort(() => Math.random() - .5);
      L.forEach((m, i) => { G[m.id] = (i % n) + 1; }); draw2(); };
    $("sg-save").onclick = async () => { const n = Math.max(1, Math.min(30, +$("sg-nb").value || nb));
      try { await db.collection("classes").doc(cid).update({labGroups: G, boards: n, roster: rosterOf(S, G), rosterAt: FV.serverTimestamp()}); S.C.labGroups = G; S.C.boards = n; say("حُفظت المجاميع، ويراها الطلبة في صفحاتهم.", "Groups saved; students see them on their pages."); }
      catch (e) { fail(e); } };
  };
  draw2();
}
const rosterOf = (S, G) => S.ok.map(m => ({u: m.id, n: String(S.nm(m)).slice(0, 80), g: (G || groups(S))[m.id] || 0, lv: Math.min(+((S.P[m.id] || {}).lv || 0), 5)}));
async function syncRoster(S) {
  const r = rosterOf(S), old = JSON.stringify(S.C.roster || []);
  if (JSON.stringify(r) !== old) await db.collection("classes").doc(cid).update({roster: r, rosterAt: FV.serverTimestamp()});
}

// 4 · attendance: every lecture a column; the teacher corrects a student's state in a closed lecture
function tabAtt(S, el) {
  if (!S.L.length) { el.innerHTML = `<p class="muted">${bi("لا توجد محاضرات مسجّلة بعد. أنشئها من «سجل الحضور».", "No lectures yet. Create them in the attendance register.")} <a href="/exam/attendance.html#class=${esc(cid)}">${bi("فتح سجل الحضور", "Open the register")}</a></p>`; return; }
  const opt = (v, cur) => `<option value="${v}"${cur === v ? " selected" : ""}>${ST[v][2]} ${tx(ST[v][0], ST[v][1])}</option>`;
  el.innerHTML = `<div class="tw"><table><thead><tr><th>${bi("الطالب", "Student")}</th>${S.L.map(l => `<th title="${esc((l.exps || []).map(expName).join("، "))}">${esc(l.date)}<br><small class="muted">${l.status === "open" ? bi("مفتوحة", "open") : l.status === "plan" ? bi("قادمة", "coming") : ""}</small></th>`).join("")}<th>%</th></tr></thead><tbody>
    ${S.ok.map(m => { const a = attOf(S, m); return `<tr><td>${lvName(S, m)}</td>${S.L.map(l => { const s = stOf(l, m.id, m);
      return `<td>${l.status === "plan" ? "—" : s === "-" ? `<small class="muted">${bi("انضم بعدها", "joined later")}</small>` : `<select data-at="${esc(l.id)}|${esc(m.id)}">${s === "" ? `<option value="" selected>○</option>` : ""}${["p", "l", "x", "a"].map(v => opt(v, s)).join("")}</select>`}</td>`; }).join("")}<td>${a.pct == null ? "—" : a.pct + "%"}${a.abs >= 3 ? " ⚠️" : ""}</td></tr>`; }).join("")}
    </tbody></table></div>
    <p><button class="btn ghost" type="button" id="sc-csv2">⬇️ ${bi("تصدير الحضور (Excel)", "Export attendance (Excel)")}</button></p>`;
  el.querySelectorAll("[data-at]").forEach(s => s.onchange = async () => { const [lid, mid] = s.dataset.at.split("|"), m = S.ok.find(x => x.id === mid), l = S.L.find(x => x.id === lid), ref = db.collection("classes").doc(cid).collection("lectures").doc(lid).collection("in").doc(mid);
    try { if (s.value === "a") { await ref.delete(); delete l.in[mid]; }
      else { const rec = {uid: mid, email: low(m.email), name: String(S.nm(m)).slice(0, 80), at: (l.in[mid] && l.in[mid].at) || FV.serverTimestamp(), by: "t", st: s.value}; await ref.set(rec, {merge: true}); l.in[mid] = {...l.in[mid], ...rec}; }
      say("حُفظت حالة الحضور.", "Attendance saved."); } catch (e) { fail(e); } });
  $("sc-csv2").onclick = () => X.csv([[tx("الطالب", "Student"), ...S.L.map(l => l.date), "%"], ...S.ok.map(m => [S.nm(m), ...S.L.map(l => { const s = stOf(l, m.id, m); return s && ST[s] ? tx(ST[s][0], ST[s][1]) : s === "-" ? "—" : ""; }), attOf(S, m).pct ?? ""])], `section-${S.C.code || cid}-attendance.csv`);
}

// 5 · experiments and reports: per experiment, who worked it in the simulator, their time, the preparation, and the report
function tabExp(S, el) {
  const E = expsOf(S);
  if (!E.length) { el.innerHTML = `<p class="muted">${bi("لم تُسجَّل تجارب في المحاضرات بعد. أضف التجارب عند إنشاء المحاضرة في «سجل الحضور».", "No experiments in the lectures yet. Add them when you create a lecture in the attendance register.")}</p>`; return; }
  const k0 = S.expSel && E.some(e => expKey(e) === S.expSel) ? S.expSel : expKey(E[0]), e = E.find(x => expKey(x) === k0);
  el.innerHTML = `<label>${bi("التجربة", "Experiment")} <select id="se-pick">${E.map(x => `<option value="${esc(expKey(x))}"${expKey(x) === k0 ? " selected" : ""}>${esc(expName(x))} · ${esc(x.on.map(l => l.date).join("، "))}</option>`).join("")}</select></label>
    <label style="margin-inline-start:10px">${bi("الدرجة الكلية للتقرير", "Report out of")} <input type="number" id="se-w" min="1" max="100" value="${S.repW || 10}" style="width:70px"></label>
    <div class="tw" style="margin-top:8px"><table><thead><tr><th>${bi("الطالب", "Student")}</th><th>${bi("الحضور", "Attended")}</th><th>${bi("المهمة التحضيرية", "Preparation")}</th><th>${bi("وقته على المحاكي", "Simulator time")}</th><th>${bi("التقرير", "Report")}</th><th>${bi("الدرجة", "Mark")}</th></tr></thead><tbody>
    ${S.ok.map(m => { const r = (S.R[m.id] || {})[k0] || {}, att = e.on.map(l => stOf(l, m.id, m)).find(s => s === "p" || s === "l" || s === "x"), t = expTime(S, m, e);
      return `<tr><td>${lvName(S, m)}</td><td>${att ? ST[att][2] : "❌"}</td><td>${SIMKEY[e.lab] ? (prepDone(S, m, e) ? "✅" : "○") : "—"}</td><td>${SIMKEY[e.lab] ? (t ? t + tx(" د", " min") : "—") : "—"}</td>
        <td><select data-rs="${esc(m.id)}">${Object.entries(RS).map(([v, n]) => `<option value="${v}"${(r.s || "") === v ? " selected" : ""}>${tx(n[0], n[1])}</option>`).join("")}</select></td>
        <td><input type="number" data-rm="${esc(m.id)}" min="0" step="0.5" style="width:70px" value="${r.m ?? ""}"> <small class="muted">/ ${r.w || S.repW || 10}</small></td></tr>`; }).join("")}
    </tbody></table></div>
    <p class="muted">${bi("حين تكتب الدرجة يصير التقرير «مُقيَّماً» وتدخل الدرجة في كشف الدرجات، ويراها الطالب في صفحته.", "Typing a mark makes the report Graded; it joins the mark sheet and the student sees it on My page.")}</p>`;
  $("se-pick").onchange = () => { S.expSel = $("se-pick").value; tabExp(S, el); };
  $("se-w").onchange = () => { S.repW = Math.max(1, +$("se-w").value || 10); };
  const save = async (mid, patch) => { const cur = {...((S.R[mid] || {})[k0] || {}), ...patch};
    try { await db.collection("classes").doc(cid).collection("reports").doc(mid).set({exps: {[k0]: cur}, at: FV.serverTimestamp()}, {merge: true});
      (S.R[mid] = S.R[mid] || {})[k0] = cur; say("حُفظ.", "Saved."); } catch (e2) { fail(e2); } };
  el.querySelectorAll("[data-rs]").forEach(s => s.onchange = () => save(s.dataset.rs, {s: s.value}));
  el.querySelectorAll("[data-rm]").forEach(i => i.onchange = () => { const w = S.repW || 10, v = i.value === "" ? null : Math.max(0, Math.min(w, +i.value));
    save(i.dataset.rm, v == null ? {m: null} : {m: v, w, s: "g"}).then(() => tabExp(S, el)); });
}

// the final mark of the course, sent to the department's coordinator (depts/{did}/marks/{class}): out of 100, open to change until
// the coordinator releases the results
async function finalMarks(S, el) {
  if (!window.CRD || low(S.C.ownerEmail) !== low(S.u.email)) return; const {did} = await CRD.mine(db, S.u); if (!did || S.tab !== "mk") return;
  const ref = db.collection("depts").doc(did).collection("marks").doc(cid), old = await ref.get().then(d => d.data()).catch(() => null), lock = old && old.st === "lock", R = (old && old.rows) || {}, box = document.createElement("div"); if (S.tab !== "mk") return;
  box.innerHTML = card(`<h3 style="margin-top:0">🎓 ${bi("الدرجة النهائية وإرسالها إلى مقرر القسم", "Final marks for the department's coordinator")}</h3><p class="muted">${lock ? "🔒 " + bi("اعتمد المقرر هذه الدرجات وأُعلنت النتائج، فلا تُعدَّل. للتصحيح راجع المقرر.", "The results are released, so these are closed. See the coordinator for a correction.") : bi("اكتب درجة كل طالب من 100. تستطيع التعديل وإعادة الإرسال حتى تُعلن النتائج. لا يراها الطلبة قبل الإعلان.", "Out of 100. You can change and send again until the results are released; students do not see them before.")}${old && old.at ? ` · ${bi("آخر إرسال:", "Last sent:")} ${new Date(ms(old.at)).toLocaleString(ar() ? "ar-IQ" : "en-GB", {dateStyle: "short", timeStyle: "short"})}` : ""}</p>
    <div class="tw"><table><thead><tr><th>#</th><th>${bi("الطالب", "Student")}</th><th>${bi("المعدل في البوابة", "Average here")}</th><th>${bi("الدرجة النهائية /100", "Final mark /100")}</th></tr></thead><tbody>${S.ok.map((m, i) => { const a = marksOf(S, m).avg; return `<tr><td>${i + 1}</td><td>${lvName(S, m)}</td><td>${a == null ? "—" : a + "%"}</td><td><input type="number" min="0" max="100" step="0.5" data-fm="${esc(m.id)}" value="${(R[m.id] || {}).m ?? ""}" style="width:90px"${lock ? " disabled" : ""}></td></tr>`; }).join("")}</tbody></table></div>
    ${lock ? "" : `<p><button class="btn" type="button" id="fm-ok">📤 ${bi("إرسال إلى المقرر", "Send to the coordinator")}</button></p>`}`); el.appendChild(box);
  const b = box.querySelector("#fm-ok"); if (b) b.onclick = async () => { const rows = {}; let none = 0, bad = 0; S.ok.forEach(m => { const v = box.querySelector(`[data-fm="${CSS.escape(m.id)}"]`).value, n = v === "" ? null : +v; if (n === null) none++; else if (!(n >= 0 && n <= 100)) bad++; rows[m.id] = {n: String(S.nm(m)).slice(0, 80), e: low(m.email || (S.P[m.id] || {}).email), m: n}; });
    if (bad) return say("الدرجة بين 0 و100.", "Marks go from 0 to 100.", true); if (none && !confirm(tx(`${none} طالباً بلا درجة. الإرسال مع ذلك؟`, `${none} without a mark. Send anyway?`))) return; b.disabled = true;
    try { await ref.set({subject: S.C.subjectName || S.C.name || "", teacher: tname(S.C), te: low(S.u.email), stage: S.C.stage || "", section: S.C.section || "", shift: S.C.shift || "", ay: X.acadYear(), rows, st: "sent", at: FV.serverTimestamp()}); say("أُرسلت الدرجات إلى مقرر القسم.", "Sent to the coordinator."); } catch (e) { fail(e); } b.disabled = false; };
}
// 6 · marks: exams of this section and graded reports in one sheet
function tabMarks(S, el) {
  setTimeout(() => finalMarks(S, el).catch(() => {}));
  const rows = S.ok.map(m => ({m, k: marksOf(S, m)})), cols = new Map(); rows.forEach(r => r.k.all.forEach(x => { if (!cols.has(x.id)) cols.set(x.id, x); }));
  const keys = [...cols.values()].sort((a, b) => a.at - b.at).map(x => x.id), titles = keys.map(id => cols.get(id).t);
  el.innerHTML = titles.length ? `<div class="tw"><table><thead><tr><th>${bi("الطالب", "Student")}</th>${titles.map(t => `<th>${esc(t)}</th>`).join("")}<th>${bi("المعدل", "Average")}</th></tr></thead><tbody>
    ${rows.map(({m, k}) => `<tr><td>${lvName(S, m)}</td>${keys.map(id => { const x = k.all.find(y => y.id === id); return `<td>${x ? `${x.mark}/${x.w}` : "—"}</td>`; }).join("")}<td><b>${k.avg == null ? "—" : k.avg + "%"}</b></td></tr>`).join("")}
    </tbody></table></div><p><button class="btn" type="button" id="sc-csv3">⬇️ ${bi("تصدير كشف الدرجات (Excel)", "Export the mark sheet (Excel)")}</button></p>`
    : `<p class="muted">${bi("لا توجد درجات لهذه الشعبة بعد: تظهر هنا امتحانات الشعبة والتقارير المُقيَّمة.", "No marks yet: this section's exams and graded reports appear here.")}</p>`;
  const b = $("sc-csv3"); if (b) b.onclick = () => X.csv([[tx("الطالب", "Student"), tx("البريد", "Email"), ...titles, tx("المعدل %", "Average %")],
    ...rows.map(({m, k}) => [S.nm(m), m.email || "", ...keys.map(id => { const x = k.all.find(y => y.id === id); return x ? `${x.mark}/${x.w}` : ""; }), k.avg ?? ""])], `section-${S.C.code || cid}-marks.csv`);
}
})();
