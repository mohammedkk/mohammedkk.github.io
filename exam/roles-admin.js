/* The developer's dashboard, two tabs (exam/teacher.html?admin):
   - Coordinators: appoint one for a department, set the level, answer promotion requests and proposed teachers, take the post back;
   - under every role's tab, two lists: its people, and its permissions level by level (exam/role-perms.js); and the heads of department.
   The people come from teacher.js's users list (window.MHKUsers, event mhk-users), so nothing is read twice. */
(() => {
"use strict";
const X = window.EXAM, C = window.CRD, $ = id => document.getElementById(id), bi = X.bi, esc = X.esc;
if (!$("c-crd") || !new URLSearchParams(location.search).has("admin")) return;
const ar = () => document.documentElement.dataset.lang !== "en", tx = (a, e) => (ar() ? a : e), low = s => String(s || "").trim().toLowerCase();
let db = null, me = "", L = [], P = [];
const now = () => firebase.firestore.FieldValue.serverTimestamp(), SN = () => window.SiteNav;
const say = (h, bad) => { const m = $("cr-msg"); m.hidden = false; m.className = "msg " + (bad ? "err" : "ok"); m.innerHTML = h; };
const sm = 'style="min-height:32px;padding:3px 12px"';
const card = async (em, crd) => { const q = await db.collection("profiles").where("email", "==", em).get().catch(() => ({docs: []})); await Promise.all(q.docs.map(d => d.ref.update(crd ? {role: "tch", crd} : {crd: 0}).catch(() => {}))); return q.docs[0]; };
const dirOf = (x, uid) => ({name: x.name, title: x.title || "", univ: x.univ, college: x.college || "", dept: x.dept, did: x.did, level: x.level, uid: uid || x.uid || ""});

// appoint, or correct an appointment: a coordinator also holds a teacher's record, so the teacher's side is open to them
async function grant(em, o) {
  em = low(em); const did = C.did(o.univ, o.dept), old = await db.collection("coordinators").doc(em).get().then(d => d.exists ? d.data() : null), t = await db.collection("teachers").doc(em).get(), b = db.batch();
  const x = {name: o.name, title: o.title, univ: o.univ, college: o.college, dept: o.dept, did, level: o.level, by: me, at: old ? old.at : now(), levelAt: old && old.level === o.level ? old.levelAt || now() : now()};
  const tdoc = t.exists ? {...t.data(), inst: t.data().inst || o.univ, dept: t.data().dept || o.dept, title: t.data().title || o.title} : {name: o.name, title: o.title, inst: o.univ, college: o.college, dept: o.dept, banks: [], by: me, at: now()};
  b.set(db.collection("coordinators").doc(em), x); b.set(db.collection("teachers").doc(em), tdoc); b.set(db.collection("teacherDir").doc(em), {name: tdoc.name || "", title: tdoc.title || "", inst: tdoc.inst || "", college: tdoc.college || "", dept: tdoc.dept || "", spec: tdoc.spec || "", examSubj: tdoc.examSubj || ""});
  b.delete(db.collection("approved").doc(em)); b.set(db.collection("coordDir").doc(em), dirOf(x)); await b.commit();
  const p = await card(em, o.level); if (p) await db.collection("coordDir").doc(em).update({uid: p.id});
  X.roleCard(db, em, "tch"); firebase.firestore().collection("staff").doc(em).set({at: now()}).catch(() => {});
}
async function setLevel(em, n) { const f = firebase.firestore.FieldValue.delete(), b = db.batch(); b.update(db.collection("coordinators").doc(em), {level: n, levelAt: now(), ask: f, askAt: f}); b.update(db.collection("coordDir").doc(em), {level: n}); await b.commit(); await card(em, n); }
// the post ends; the person stays a teacher
async function revoke(em) { const b = db.batch(); b.delete(db.collection("coordinators").doc(em)); b.delete(db.collection("coordDir").doc(em)); await b.commit(); await card(em, 0); }
window.MHKCrd = {revoke: async em => { em = low(em); if (!db) return; if (HL.some(h => h.em === em)) await db.collection("heads").doc(em).delete(); if (L.some(c => c.em === em)) await revoke(em); }, open: (em, role) => { const n = document.querySelector(`.tnav [data-tab="${role === "head" ? "head" : "crd"}"]`); if (n) n.click(); role === "head" ? headForm(em) : form(em); }};

function form(em) {
  const c = L.find(x => x.em === low(em)) || {}, u = (window.MHKUsers || []).find(r => r.em === low(em)) || {}, last = L[0] || {};
  $("cr-form").innerHTML = `<h3>${c.em ? bi("تعديل بيانات المقرر", "Edit the coordinator") : bi("تعيين مقرر", "Appoint a coordinator")}</h3><div class="row"><label>${bi("البريد المسجّل في التطبيق", "App email")}<input type="email" id="cr-em" dir="ltr" list="cr-dl" value="${esc(em || "")}"></label><label>${bi("الاسم", "Name")}<input type="text" id="cr-n" maxlength="80" value="${esc(c.name || u.name || "")}"></label><label>${bi("اللقب العلمي", "Title")}<input type="text" id="cr-t" maxlength="40" value="${esc(c.title || "")}"></label></div>
    <div class="row" style="margin-top:8px">${[["univ", "الجامعة", "University", "جامعة واسط"], ["college", "الكلية", "College", "كلية الهندسة"], ["dept", "القسم", "Department", "قسم الهندسة الكهربائية"]].map(([k, a, e, d]) => `<label>${bi(a, e)}<input type="text" id="cr-${k}" list="cr-l-${k}" maxlength="100" value="${esc(c[k] || last[k] || d)}"><datalist id="cr-l-${k}">${((window.PROFILE_LISTS || {})[k] || []).flatMap(g => g[1]).map(v => `<option value="${esc(v)}">`).join("")}</datalist></label>`).join("")}
      <label>${bi("المستوى عند التعيين", "Level")}<select id="cr-lv">${C.LEVELS.map(l => `<option value="${l.n}"${(c.level || 1) === l.n ? " selected" : ""}>${l.n} · ${tx(l.ar, l.en)}</option>`).join("")}</select></label></div>
    <p class="note">${bi("اكتب الجامعة والقسم كما يكتبهما الطلبة في ملفاتهم، فبهما يُعرف طلبة القسم. المقرر يحصل على صلاحيات الأستاذ أيضاً.", "Write the university and department as the students' profiles do: that is how they are matched. A coordinator also has a teacher's permissions.")}</p><button class="btn" type="button" id="cr-ok">${bi("حفظ التعيين", "Save")}</button><datalist id="cr-dl">${(window.MHKUsers || []).map(r => `<option value="${esc(r.em)}">${esc(r.name)}</option>`).join("")}</datalist>`;
  $("cr-em").onchange = () => { const r = (window.MHKUsers || []).find(x => x.em === low($("cr-em").value)); if (r && !$("cr-n").value) $("cr-n").value = r.name; };
  $("cr-ok").onclick = async e => { const b = e.currentTarget, v = k => $("cr-" + k).value.trim(), m = low(v("em")); if (!/^[^@\s/]+@[^@\s/]+\.[^@\s/]+$/.test(m) || v("n").length < 3 || !C.did(v("univ"), v("dept"))) return say(bi("اكتب البريد والاسم والجامعة والقسم.", "Enter the email, name, university and department."), true);
    if (HL.some(h => h.em === m)) return say(bi("هذا الحساب رئيس قسم. أنهِ مهمته أولاً.", "This account is a head of department. End that post first."), true);
    if (X.ADMINS.includes(m)) return say(bi("حساب المطور يملك كل الصلاحيات، ولا يحتاج إلى تعيين.", "The developer already has every permission."), true);
    b.disabled = true; try { await grant(m, {name: v("n"), title: v("t"), univ: v("univ"), college: v("college"), dept: v("dept"), level: +$("cr-lv").value}); await load(); form(""); say(bi(`صار ${esc(m)} مقرراً للقسم.`, `${esc(m)} is now a coordinator.`)); $("us-load").click(); } catch (x) { b.disabled = false; say(esc(x.code || String(x)), true); } };
}
async function load() {
  const [a, b] = await Promise.all([db.collection("coordinators").get(), db.collection("crdProps").where("status", "==", "pending").get()]);
  L = a.docs.map(d => ({em: d.id, ...d.data()})); P = b.docs.map(d => ({em: d.id, ...d.data()})); draw(); follow();
}
function draw() {
  $("cr-n0").textContent = L.length; const asks = L.filter(x => x.ask === x.level + 1);
  $("cr-rows").innerHTML = (asks.length || P.length ? `<div class="msg"><b>${bi("بانتظار قرارك", "Waiting for you")}</b>${asks.map(x => `<div class="row" style="align-items:center;margin-top:6px"><span style="flex:1">⬆️ ${esc(x.name)}: ${bi(`طلب ترقية إلى ${C.level(x.ask).ar}`, `asks for ${C.level(x.ask).en}`)}</span><button class="btn" type="button" ${sm} data-up="${esc(x.em)}">${bi("اعتماد", "Approve")}</button><button class="btn ghost" type="button" ${sm} data-un="${esc(x.em)}">${bi("تأجيل", "Not yet")}</button></div>`).join("")}
      ${P.map(x => `<div class="row" style="align-items:center;margin-top:6px"><span style="flex:1">👨‍🏫 ${bi("ترشيح أستاذ", "Proposed teacher")}: <b>${esc([x.title, x.name].join(" "))}</b> · ${esc(x.examSubj || "")} <small dir="ltr">${esc(x.em)}</small> · ${bi("من", "by")} ${esc(x.byName)}</span><button class="btn" type="button" ${sm} data-pok="${esc(x.em)}">${bi("قبول", "Accept")}</button><button class="btn ghost" type="button" ${sm} data-pno="${esc(x.em)}">${bi("رفض", "Refuse")}</button></div>`).join("")}</div>` : "")
    + (L.length ? `<div class="tblw"><table class="tbl"><thead><tr><th>${bi("المقرر", "Coordinator")}</th><th>${bi("القسم", "Department")}</th><th>${bi("المستوى", "Level")}</th><th></th></tr></thead><tbody>${L.map(x => `<tr><td><b>${esc([x.title, x.name].filter(Boolean).join(" "))}</b><br><small dir="ltr">${esc(x.em)}</small></td><td>${esc([x.dept, x.univ].join(" · "))}</td><td>${C.badge(x.level)}<br><select data-lv="${esc(x.em)}" aria-label="${tx("تغيير المستوى", "Change level")}">${C.LEVELS.map(l => `<option value="${l.n}"${l.n === x.level ? " selected" : ""}>${l.n} · ${tx(l.ar, l.en)}</option>`).join("")}</select></td><td><a class="btn ghost" ${sm} href="/exam/coordinator.html#d=${encodeURIComponent(x.did)}">🗂️ ${bi("فتح لوحة القسم", "Open")}</a> <button class="btn ghost" type="button" ${sm} data-ce="${esc(x.em)}">✏️ ${bi("تعديل", "Edit")}</button> <button class="btn ghost" type="button" ${sm} data-cx="${esc(x.em)}">${bi("إنهاء المهمة", "End post")}</button></td></tr>`).join("")}</tbody></table></div>` : `<p>${bi("لم يُعيَّن أي مقرر بعد.", "No coordinators yet.")}</p>`);
  const on = (k, f) => $("cr-rows").querySelectorAll(`[data-${k}]`).forEach(b => b[b.tagName === "SELECT" ? "onchange" : "onclick"] = async () => { b.disabled = true; try { await f(b.dataset[k], b); } catch (e) { say(esc(e.code || String(e)), true); } b.disabled = false; });
  on("up", async em => { const x = L.find(c => c.em === em); await setLevel(em, x.ask); await load(); say(bi("اعتُمدت الترقية.", "Promoted.")); }); on("un", async em => { const f = firebase.firestore.FieldValue.delete(); await db.collection("coordinators").doc(em).update({ask: f, askAt: f}); await load(); });
  on("lv", async (em, s) => { await setLevel(em, +s.value); await load(); say(bi("تغيّر المستوى.", "Level changed.")); }); on("ce", async em => { form(em); $("cr-form").scrollIntoView({block: "center"}); });
  on("cx", async em => { if (!confirm(tx(`إنهاء مهمة المقرر ${em}؟ يبقى أستاذاً، وتبقى بيانات القسم محفوظة.`, `End ${em}'s post? They stay a teacher and the department's data is kept.`))) return; await revoke(em); await load(); $("us-load").click(); });
  on("pok", async em => { const x = P.find(p => p.em === em), o = {name: x.name, title: x.title || "", inst: x.inst, college: x.college || "", dept: x.dept, examSubj: x.examSubj || ""}, b = db.batch(); b.set(db.collection("teachers").doc(em), {...o, banks: [], by: me, at: now()}); b.set(db.collection("teacherDir").doc(em), {...o, spec: ""}); b.update(db.collection("crdProps").doc(em), {status: "ok"}); await b.commit(); X.roleCard(db, em, "tch"); await load(); say(bi("صار أستاذاً موثّقاً.", "Now a verified teacher.")); $("us-load").click(); });
  on("pno", async em => { await db.collection("crdProps").doc(em).update({status: "no"}); await load(); });
}

/* ---------- heads of department ---------- */
let HL = [];
async function loadHeads() { HL = await db.collection("heads").get().then(q => q.docs.map(d => ({em: d.id, ...d.data()}))).catch(() => []);
  $("hd-rows").innerHTML = HL.map(x => `<div class="row" style="align-items:center;margin:8px 0"><span style="flex:1"><b>${esc([x.title, x.name].filter(Boolean).join(" "))}</b> · ${esc([x.dept, x.univ].join(" · "))}<br><small dir="ltr">${esc(x.em)}</small></span><a class="btn ghost" ${sm} href="/exam/coordinator.html#d=${encodeURIComponent(x.did)}">🗂️ ${bi("لوحة القسم", "Department")}</a><button class="btn ghost" type="button" ${sm} data-hx="${esc(x.em)}">${bi("إنهاء المهمة", "End post")}</button></div>`).join("") || `<p>${bi("لم يُعيَّن رئيس قسم بعد.", "None yet.")}</p>`;
  $("hd-rows").querySelectorAll("[data-hx]").forEach(b => b.onclick = async () => { if (!confirm(tx("إنهاء مهمة رئيس القسم؟ يبقى أستاذاً.", "End this post? They stay a teacher."))) return; await db.collection("heads").doc(b.dataset.hx).delete(); await loadHeads(); $("us-load").click(); }); }
function headForm(em) {
  const u = (window.MHKUsers || []).find(r => r.em === low(em)) || {}, d = L[0] || {};
  $("hd-form").innerHTML = `<div class="row"><label>${bi("البريد المسجّل في التطبيق", "App email")}<input type="email" id="hd-em" dir="ltr" list="cr-dl" value="${esc(em || "")}"></label><label>${bi("الاسم", "Name")}<input type="text" id="hd-n" maxlength="80" value="${esc(u.name || "")}"></label><label>${bi("اللقب العلمي", "Title")}<input type="text" id="hd-t" maxlength="40"></label></div><div class="row" style="margin-top:8px"><label>${bi("الجامعة", "University")}<input type="text" id="hd-univ" list="cr-l-univ" value="${esc(d.univ || "جامعة واسط")}"></label><label>${bi("القسم", "Department")}<input type="text" id="hd-dept" list="cr-l-dept" value="${esc(d.dept || "قسم الهندسة الكهربائية")}"></label><button class="btn" type="button" id="hd-ok" style="align-self:end">${bi("تعيين", "Appoint")}</button></div>`;
  $("hd-ok").onclick = async e => { const b = e.currentTarget, v = k => $("hd-" + k).value.trim(), m = low(v("em")), did = C.did(v("univ"), v("dept")), out = (h, bad) => { const q = $("hd-msg"); q.hidden = false; q.className = "msg " + (bad ? "err" : "ok"); q.innerHTML = h; };
    if (!/^[^@\s/]+@[^@\s/]+\.[^@\s/]+$/.test(m) || v("n").length < 3 || !did) return out(bi("اكتب البريد والاسم والجامعة والقسم.", "Enter the email, name, university and department."), true);
    if (X.ADMINS.includes(m)) return out(bi("حساب المطور يملك كل الصلاحيات.", "The developer already has every permission."), true);
    if (L.some(c => c.em === m)) return out(bi("هذا الحساب مقرر القسم. أنهِ مهمته أولاً.", "This account is the coordinator. End that post first."), true); b.disabled = true;
    try { const t = await db.collection("teachers").doc(m).get(), w = db.batch(), T = t.exists ? t.data() : {name: v("n"), title: v("t"), inst: v("univ"), college: "", dept: v("dept"), banks: [], by: me, at: now()};
      w.set(db.collection("heads").doc(m), {name: v("n"), title: v("t"), univ: v("univ"), dept: v("dept"), did, by: me, at: now()}); if (!t.exists) { w.set(db.collection("teachers").doc(m), T); w.set(db.collection("teacherDir").doc(m), {name: T.name, title: T.title, inst: T.inst, college: "", dept: T.dept, spec: "", examSubj: ""}); } w.delete(db.collection("approved").doc(m)); await w.commit();
      if (!t.exists) await card(m, 0); X.roleCard(db, m, "tch"); firebase.firestore().collection("staff").doc(m).set({at: now()}).catch(() => {}); await loadHeads(); headForm(""); out(bi(`صار ${esc(m)} رئيساً للقسم في البوابة.`, `${esc(m)} is now the head.`)); $("us-load").click(); } catch (x) { b.disabled = false; out(esc(x.code || String(x)), true); } };
}

/* ---------- each role: its people, and its permissions level by level (exam/role-perms.js) ---------- */
const R = {own: ["المطور", "Developer", "🛡️"], head: ["رؤساء الأقسام", "Heads of department", "🏛️"], crd: ["المقررون", "Coordinators", "🗂️"], tch: ["الأساتذة", "Teachers", "👨‍🏫"], stu: ["الطلاب", "Students", "🎓"], sub: ["المستخدمون", "Users", "👤"], ban: ["المحظورون", "Banned", "⛔"]};
const HIS = {own: ["وصلاحياته", "صلاحيات المطور"], head: ["وصلاحياتهم", "صلاحيات رئيس القسم"], crd: ["وصلاحياتهم", "صلاحيات المقررين"], tch: ["وصلاحياتهم", "صلاحيات الأساتذة"], stu: ["وصلاحياتهم", "صلاحيات الطلاب"], sub: ["وصلاحياتهم", "صلاحيات المستخدمين"]};
const TAB = {users: "sub", stu: "stu", staff: "tch", crd: "crd", head: "head", own: "own"};
let pick = "stu", open = "";
const lvN = r => r.role === "crd" ? (L.find(c => c.em === r.em) || {}).level || 1 : r.role === "stu" || r.role === "tch" ? (SN() ? SN().level(r.role, r.score).n : 1) : 0;
function roles() {
  if (!SN() || !window.ROLE_PERMS) return setTimeout(roles, 300); const U = window.MHKUsers, P0 = window.ROLE_PERMS.of(pick), n = U ? U.filter(r => r.role === pick).length : "…";
  $("rl-h").innerHTML = `${R[pick][2]} ${bi(`${R[pick][0]} ${HIS[pick][0]}`, `${R[pick][1]} and permissions`)}`;
  $("rl-tabs").innerHTML = [["people", "👥", pick === "own" ? "حساب المطور" : "قائمة " + R[pick][0].replace(/ون$/, "ين"), R[pick][1], n], ["perms", "🔑", "قائمة " + HIS[pick][1], "Permissions", P0.perms.length]].map(x => `<button type="button" data-ro="${x[0]}" class="${open === x[0] ? "on" : ""}" aria-expanded="${open === x[0]}">${x[1]} <span>${bi(x[2], x[3])}</span><b>${x[4]}</b></button>`).join("");
  $("rl-tabs").querySelectorAll("[data-ro]").forEach(b => b.onclick = () => { open = open === b.dataset.ro ? "" : b.dataset.ro; if (open === "people" && !window.MHKUsers) $("us-load").click(); roles(); });
  $("rl-people").hidden = open !== "people"; $("rl-perms").hidden = open !== "perms"; if (open === "people") people(U); if (open === "perms") perms(P0);
}
function perms(p) {
  const CAT = window.ROLE_PERMS.CAT, U = window.MHKUsers, many = p.levels.length > 1;
  const block = q => q.levels.map(l => { const M = q.perms.filter(x => x[0] === l.n), lv = q.levels.length > 1;
    return `<details class="rl-lv" open style="--lc:${l.color}"><summary>${l.icon} ${lv ? bi(`المستوى ${l.n}: ${l.ar}`, `Level ${l.n}: ${l.en}`) : bi(l.ar, l.en)} · ${bi(M.length === 1 ? "صلاحية واحدة" : M.length === 2 ? "صلاحيتان" : `${M.length} ${M.length < 11 ? "صلاحيات" : "صلاحية"}`, `${M.length} permissions`)}${l.need ? ` <small>· ⏱️ ${bi(esc(l.need[0]), esc(l.need[1]))}</small>` : ""}${lv && U ? ` <small>· 👥 ${U.filter(r => r.role === pick && lvN(r) === l.n).length}</small>` : ""}</summary><table><tbody>${M.map((x, i) => `<tr><td>${i + 1}</td><td>${bi(esc(x[2]), esc(x[3]))}${x[4] ? `<br><small>🧪 ${bi("قيد التجربة: مفتوحة للمطور وحده حالياً", "On trial: the developer only for now")}</small>` : ""}</td><td><span class="rl-c">${bi(...CAT[x[1]])}${lv ? " · " : ""}</span>${lv ? `${bi(`تُفتح بالمستوى ${l.n}`, `opens at level ${l.n}`)}` : ""}</td></tr>`).join("")}</tbody></table></details>`; }).join("");
  $("rl-perms").innerHTML = `${p.below ? `<p><b>${bi(...p.below)}</b></p>` : ""}${many ? `<p class="note">${bi(`${p.perms.length} صلاحية على ${p.levels.length} مستويات. كل مستوى يحتفظ بصلاحيات ما قبله.`, `${p.perms.length} permissions over ${p.levels.length} levels; each keeps the ones below it.`)}</p>` : ""}${block(p)}`
    + (pick === "crd" ? (q => `<h3>🤝 ${bi("وكيل المقرر", "The coordinator's deputy")}</h3><p>${bi(...q.below)}</p>${block(q)}`)(window.ROLE_PERMS.of("dep")) : "");
}
function people(U) {
  const el = $("rl-body"); if (!U) { el.innerHTML = `<p>${bi("جارٍ التحميل…", "Loading…")}</p>`; return; } const q = C.norm($("rl-q").value);
  const hm = m => SN() ? SN().usageText(m) : Math.round(m) + " min";
  const badge = r => r.role === "crd" ? C.badge(lvN(r)) : (r.role === "stu" || r.role === "tch") && SN() ? SN().levelBadge(r.role, r.score) : "—", A = U.filter(r => r.role === pick), by = {}; A.forEach(r => { const n = lvN(r); by[n] = (by[n] || 0) + 1; }); const Z = A.filter(r => !q || C.norm(r.name).includes(q) || r.em.includes(low($("rl-q").value))).sort((a, b) => lvN(b) - lvN(a) || a.name.localeCompare(b.name, "ar"));
  el.innerHTML = `<p>${Object.keys(by).filter(n => +n).sort().map(n => `${bi("المستوى", "Level")} ${n}: <b>${by[n]}</b>`).join(" · ")}</p><div class="tblw"><table class="tbl own-n rl-pp"><thead><tr><th>#</th><th>${bi("الاسم", "Name")}</th><th>${bi("المستوى", "Level")}</th><th>${bi("وقت الاستخدام", "Time in the app")}</th><th>${bi("الرصيد الكامل", "Full total")}</th><th>${bi("آخر دخول", "Last visit")}</th><th>${bi("الباركود", "QR")}</th></tr></thead><tbody>${Z.slice(0, 500).map((r, i) => `<tr><td>${i + 1}</td><td>${r.uid ? `<a href="/account.html?id=${encodeURIComponent(r.uid)}" target="_blank" rel="noopener"><b>${esc(r.name || r.em)}</b></a>` : `<b>${esc(r.name || r.em)}</b>`}<br><small dir="ltr">${esc(r.em)}</small></td><td>${badge(r)}</td><td>${hm(r.use)}</td><td>${hm(r.score)}</td><td>${r.seen ? `${esc(new Date(r.seen).toLocaleDateString(ar() ? "ar-IQ" : "en-GB", {timeZone: "Asia/Baghdad"}))}<br><small>${esc(new Date(r.seen).toLocaleTimeString(ar() ? "ar-IQ" : "en-GB", {timeStyle: "short", timeZone: "Asia/Baghdad"}))}</small>` : tx("لم يدخل", "Never")}</td><td>${r.uid ? `<button type="button" class="rl-qr" data-pq="${esc(r.em)}" title="${tx("اضغط للتكبير والتنزيل", "Tap to enlarge and download")}">${X.qr(location.origin + "/account.html?id=" + encodeURIComponent(r.uid), 1)}</button><br><small>${tx("متوفّر", "Ready")}</small>` : `<small>${tx("لم يُفعّل صفحته", "Profile not on")}</small>`}</td></tr>`).join("") || `<tr><td colspan="7">${bi("لا يوجد أحد.", "Nobody.")}</td></tr>`}</tbody></table></div>`;
  el.querySelectorAll("[data-pq]").forEach(b => b.onclick = () => window.MHKQR && window.MHKQR(U.find(r => r.em === b.dataset.pq)));
  $("rl-csv").onclick = () => X.csv([[tx("الاسم", "Name"), tx("البريد", "Email"), tx("الصفة", "Role"), tx("المستوى", "Level"), tx("وقت الاستخدام (دقيقة)", "Time in the app (min)"), tx("الرصيد الكامل (دقيقة)", "Full total (min)"), tx("آخر دخول", "Last visit"), tx("رابط الباركود", "QR link")], ...Z.map(r => [r.name, r.em, tx(...R[r.role]), lvN(r) || "", Math.round(r.use), Math.round(r.score), r.seen ? new Date(r.seen).toLocaleString("en-GB", {timeZone: "Asia/Baghdad"}) : "", r.uid ? location.origin + "/account.html?id=" + r.uid : ""])], `${pick}.csv`);
}
const follow = () => { const k = TAB[window.MHKTab]; if (!k) return; if (k !== pick) { pick = k; open = ""; $("rl-q").value = ""; } roles(); };
$("rl-q").oninput = () => people(window.MHKUsers); addEventListener("mhk-users", follow); addEventListener("mhk-tab", follow);
EXA.auth().onAuthStateChanged(async u => { if (!u || !X.isAdmin(u) || db) return; db = EXA.firestore(); me = low(u.email); $("c-crd").hidden = $("c-roles").hidden = $("c-head").hidden = false; follow();
  try { await load(); await loadHeads(); follow(); } catch (e) { say(esc(e.code || String(e)), true); } form(""); headForm("");
  // the list is read once, when a role's tab is first opened
  document.addEventListener("click", e => { const t = e.target.closest(".tnav [data-tab]"); if (t && TAB[t.dataset.tab] && !window.MHKUsers) $("us-load").click(); });
  if (TAB[window.MHKTab] && !window.MHKUsers) $("us-load").click(); });
})();
