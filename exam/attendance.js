/* Lab attendance. One lecture of a class: classes/{cid}/lectures/{lid} {date, exps[], boards, late, status, startAt, closedAt};
   the changing screen code: …/gate/g {t: [last four]} (the teacher only); one student's record: …/in/{uid} {at, st?, board?, by}.
   A coming lecture (status "plan") may be entered beforehand with its experiments: those with a simulator become a
   preparation task (assets/prelab.js), done by a student in …/prep/{uid} {done: {fund_5: true}}; it informs, it never blocks.
   A lecture names the experiments done in it, so the same records give the register by lecture and by experiment.
   Student link (the QR): /exam/attendance.html#c=<class>&s=<lecture>&k=<code>. Teacher link: #class=<class>. */
(() => {
const X = window.EXAM, $ = id => document.getElementById(id), bi = X.bi, esc = X.esc, root = $("at-root");
const ar = () => document.documentElement.dataset.lang !== "en", tx = (a, e) => ar() ? a : e, low = s => String(s || "").trim().toLowerCase();
const LABS = window.LAB_EXPS || [], H = new URLSearchParams(location.hash.slice(1));
const net = () => $("off").hidden = navigator.onLine; addEventListener("online", net); addEventListener("offline", net); net();
addEventListener("hashchange", () => { const h = new URLSearchParams(location.hash.slice(1)); if (h.get("s")) location.reload(); });
if (typeof EXA === "undefined") { root.innerHTML = `<p class="msg err">${bi("تعذّر الاتصال بالخادم. تأكد من الإنترنت ثم أعد فتح الصفحة.", "Could not reach the server. Check the internet, then open the page again.")}</p>`; return; }
const db = EXA.firestore(), FV = firebase.firestore.FieldValue, card = (h, id) => `<div class="card"${id ? ` id="${id}"` : ""}>${h}</div>`;
const ms = t => t && t.toMillis ? t.toMillis() : 0, day = d => new Date(d + "T12:00:00").toLocaleDateString(ar() ? "ar-IQ" : "en-GB", {weekday: "short", day: "numeric", month: "short"});
const clock = t => ms(t) ? new Date(ms(t)).toLocaleTimeString(ar() ? "ar-IQ" : "en-GB", {hour: "2-digit", minute: "2-digit"}) : "";
const why = e => e && e.code === "permission-denied" ? bi("رفضت قاعدة البيانات العملية. إن كنت أستاذ الشعبة فقواعد سجل الحضور لم تُنشر بعد.", "The database refused this. If you teach this class, the attendance rules are not published yet.") : e && e.code === "unavailable" ? bi("لا يوجد اتصال بالإنترنت.", "No internet connection.") : esc((e && (e.code || e.message)) || e);

// p present · l late · x excused · a absent · "" not recorded yet (the lecture is open) · "-" joined the class after it
const ST = {p: ["حاضر", "Present", "✅"], l: ["متأخر", "Late", "🕒"], a: ["غائب", "Absent", "❌"], x: ["مجاز", "Excused", "📄"], "": ["لم يُسجَّل بعد", "Not yet", "○"], "-": ["قبل انضمامه", "Before joining", "–"]};
const stOf = (L, r, m) => r ? r.st || (ms(r.at) && ms(r.at) > ms(L.startAt) + (L.late || 0) * 60000 && L.late ? "l" : "p") : L.status === "open" ? "" : m && ms(m.at) > (ms(L.closedAt) || ms(L.startAt)) ? "-" : "a";
const expKey = e => e.lab + ":" + e.i, expName = e => bi(esc(e.ar), esc(e.en || e.ar)), byDate = (a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : ms(a.startAt) - ms(b.startAt);
// one student's status in one experiment: the best of the lectures it was done in
const best = l => ["p", "l", "x", "a", "", "-"].find(s => l.includes(s)) ?? "-";
const expsOf = L => { const m = new Map(); L.forEach(l => (l.exps || []).forEach(e => { if (!m.has(expKey(e))) m.set(expKey(e), {...e, on: []}); m.get(expKey(e)).on.push(l); })); return [...m.values()]; };
// preparation: the experiments of a lecture that have a simulator, and how many of them this student finished
const SIM = {fund: ["/vlab/fund/", 15], dig: ["/vlab/del003/", 27]}, tasks = L => (L.exps || []).filter(e => SIM[e.lab] && +e.i >= 1 && +e.i <= SIM[e.lab][1]), tk = e => e.lab + "_" + e.i;
const tUrl = (cid, L, e) => `${SIM[e.lab][0]}?e=e${String(e.i).padStart(2, "0")}&task=${cid}.${L.id}.${e.lab}.${e.i}`, nDone = (L, d) => tasks(L).filter(e => d && d.done && d.done[tk(e)]).length;
const prepTag = (L, d) => { const n = tasks(L).length, k = nDone(L, d); return !n ? "—" : k === n ? `✅ ${bi("أنجزها", "Done")}` : k ? `◐ ${k}/${n}` : `○ ${bi("لم يُنجزها", "Not done")}`; };
// the safety test of this term (exam/safety.js): safety/{uid}_{term}
const term = window.SF ? SF.termOf() : "", safeGet = uid => db.collection("safety").doc(uid + "_" + term).get().then(d => d.exists);
let un = []; const stopAll = () => { un.forEach(f => f()); un = []; };

EXA.auth().onAuthStateChanged(async u => {
  stopAll(); $("at-auth").innerHTML = ""; root.innerHTML = "";
  const su = await X.siteUser;
  if (!u || (su && low(su.email) !== low(u.email))) return X.authBox($("at-auth"), bi("سجّل الدخول بحسابك في التطبيق لتسجيل الحضور أو عرض السجل.", "Sign in with your app account to record attendance or see the register."));
  const ver = u.emailVerified || (u.providerData || []).some(p => p.providerId === "google.com"), em = low(u.email);
  if (!ver) { root.innerHTML = card(`<p class="msg err" style="margin:0">${X.gateMsg({why: "verify"})}</p>`); return; }
  const owner = X.isAdmin(u), teach = owner || await db.collection("teachers").doc(em).get().then(d => d.exists).catch(() => false);
  if (teach && !H.get("s")) return teacher(u, em, owner);
  student(u, em);
});

// ---------- student ----------
async function student(u, em) {
  const cid = H.get("c") || "", lid = H.get("s") || "", ok = /^[\w-]{4,40}$/.test(cid) && /^[\w-]{4,40}$/.test(lid);
  root.innerHTML = (ok ? card(`<p>${bi("جارٍ تسجيل حضورك…", "Recording your attendance…")}</p>`, "at-in") : "")
    + `<div id="at-safe"></div><div id="at-next"></div>` + card(`<h2 style="margin-top:0">📷 ${bi("تسجيل الحضور", "Record attendance")}</h2><p class="lead">${bi("امسح الباركود المعروض على شاشة المختبر.", "Scan the code on the lab screen.")}</p><button class="btn big blue" id="at-scan" type="button">📷 ${bi("مسح باركود الحضور", "Scan the attendance code")}</button><div id="at-cam" hidden><div class="scanbox"><video muted></video></div><button class="btn ghost" type="button">⏹️ ${bi("إيقاف الكاميرا", "Stop the camera")}</button></div><p class="msg err" id="at-serr" hidden></p>`)
    + card(`<h2 style="margin-top:0">📋 ${bi("كشف حضوري", "My attendance")}</h2><div id="at-mine">${bi("جارٍ التحميل…", "Loading…")}</div>`);
  let stop = () => {}; const box = $("at-cam"), er = h => { $("at-serr").hidden = false; $("at-serr").innerHTML = h; };
  $("at-scan").onclick = async () => { $("at-serr").hidden = true; box.hidden = false;
    try { stop = await X.scanner(box.querySelector("video"), t => { let v; try { v = new URL(t); } catch (e) {}
      if (v && v.origin === location.origin && v.pathname === "/exam/attendance.html" && v.hash.includes("s=")) { stop(); if (v.hash === location.hash) location.reload(); else location.hash = v.hash; } else er(bi("هذا ليس باركود حضور.", "That is not an attendance code.")); }); }
    catch (e) { box.hidden = true; er(bi("تعذّر فتح الكاميرا. اسمح للموقع باستعمالها، أو اطلب من الأستاذ تسجيلك من القائمة.", "Could not open the camera. Allow it, or ask the teacher to mark you from the list.")); } };
  box.querySelector("button").onclick = () => { stop(); box.hidden = true; };
  if (ok) await enter(u, em, cid, lid); mine(u);
  if (term) safeGet(u.uid).then(y => { if (!y) $("at-safe").innerHTML = card(`<div class="row" style="align-items:center;justify-content:space-between"><span>🛡️ <b>${bi("لم تجتز اختبار السلامة المختبرية لهذا الفصل بعد", "You have not passed this term's safety test yet")}</b></span><a class="btn" href="/exam/safety.html">${bi("بدء الاختبار", "Start the test")}</a></div>`); }).catch(() => {});
}
async function enter(u, em, cid, lid) {
  const el = $("at-in"), bad = h => { el.innerHTML = `<p class="msg err" style="margin:0">${h}</p>`; }, cr = db.collection("classes").doc(cid), lr = cr.collection("lectures").doc(lid), me = lr.collection("in").doc(u.uid);
  try {
    const mem = await cr.collection("members").doc(u.uid).get().catch(() => null);
    if (!mem || !mem.exists || mem.data().status !== "approved") return bad(bi("لست عضواً معتمداً في هذه الشعبة. اطلب الانضمام من «صفحتي» برمز الشعبة، ثم امسح الباركود بعد موافقة الأستاذ.", "You are not an approved member of this class. Ask to join from My page with the class code, then scan again once accepted.") + ` <a class="btn" href="/exam/me.html">👤 ${bi("صفحتي", "My page")}</a>`);
    const [ld, cd] = await Promise.all([lr.get(), cr.get()]); if (!ld.exists) return bad(bi("هذه المحاضرة غير موجودة أو حُذفت.", "This lecture does not exist or was deleted."));
    const L = ld.data(), C = cd.data() || {}; let r = await me.get();
    if (!r.exists) {
      if (L.status === "plan") return bad(bi("لم يُفتح سجل هذه المحاضرة بعد.", "This lecture is not open yet."));
      if (L.status !== "open") return bad(bi("أُغلق تسجيل الحضور لهذه المحاضرة. راجع الأستاذ.", "Attendance for this lecture is closed. See the teacher."));
      try { await me.set({uid: u.uid, email: em, name: String(mem.data().name || u.displayName || em).slice(0, 80), at: FV.serverTimestamp(), tk: H.get("k") || "", by: "qr"}); }
      catch (e) { return bad(e.code === "permission-denied" ? bi("انتهت صلاحية الباركود. امسح الباركود الظاهر الآن على شاشة المختبر.", "The code expired. Scan the one on the lab screen now.") : why(e)); }
      r = await me.get(); }
    const show = () => { const d = r.data(), s = stOf(L, d, null), n = +L.boards || 0;
      el.innerHTML = `<div class="at-ok"><span style="font-size:44px" aria-hidden="true">${ST[s][2]}</span><b>${s === "p" || s === "l" ? bi("سُجّل حضورك", "Attendance recorded") : bi(ST[s][0], ST[s][1])}${s === "l" ? " · " + bi("متأخر", "late") : ""}</b>
        ${esc(d.name)} · ${clock(d.at)}<br><span class="lead">${esc([C.subjectName, C.name].filter(Boolean).join(" · "))} · ${day(L.date)}</span><br>${(L.exps || []).map(expName).join("<br>")}</div>
        ${n ? `<div class="row" style="justify-content:center;margin-top:12px"><label>${bi("📍 رقم لوحتك المختبرية (اختياري)", "📍 Your lab board number (optional)")}<select id="at-bd"${L.status === "open" ? "" : " disabled"}><option value="">—</option>${Array.from({length: n}, (_, i) => `<option${String(i + 1) === d.board ? " selected" : ""}>${i + 1}</option>`).join("")}</select></label></div><p class="msg" id="at-bm" hidden></p>` : ""}`;
      const b = $("at-bd"); if (b) b.onchange = async () => { const m = $("at-bm"); m.hidden = false; try { await me.update({board: b.value}); m.className = "msg ok"; m.innerHTML = bi("حُفظ رقم اللوحة.", "Board number saved."); } catch (e) { m.className = "msg err"; m.innerHTML = why(e); } }; };
    show();
  } catch (e) { bad(why(e)); }
}
async function mine(u) {
  const el = $("at-mine"), next = [];
  try {
    const q = await db.collectionGroup("members").where("uid", "==", u.uid).get(), ms1 = q.docs.filter(d => d.data().status === "approved"), out = [];
    for (const m of ms1) { const cr = m.ref.parent.parent, [c, ls] = await Promise.all([cr.get(), cr.collection("lectures").get()]), C = c.data() || {}, all = ls.docs.map(d => ({id: d.id, ...d.data()})).sort(byDate), L = all.filter(l => l.status !== "plan"), R = {};
      for (const l of all) if (l.status === "plan" || (l.status === "open" && tasks(l).length)) next.push({l, C, cid: cr.id, d: tasks(l).length ? await prep(u, cr, l) : null});
      if (!L.length) continue; await Promise.all(L.map(async l => { const d = await cr.collection("lectures").doc(l.id).collection("in").doc(u.uid).get(); R[l.id] = stOf(l, d.exists ? d.data() : null, m.data()); }));
      const n = L.filter(l => R[l.id] === "a").length, E = expsOf(L);
      out.push(`<h3>${esc(C.subjectName || "")} · ${esc(C.name || "")}</h3><p>${bi(`عدد الغيابات: <b>${n}</b> من ${L.length}`, `Absences: <b>${n}</b> of ${L.length}`)}</p><div class="at-wrap"><table class="at-t"><tr><th>${bi("المحاضرة", "Lecture")}</th><th>${bi("التجارب", "Experiments")}</th><th>${bi("الحالة", "Status")}</th></tr>${L.slice().reverse().map(l => `<tr><td>${day(l.date)}</td><td style="white-space:normal">${(l.exps || []).map(expName).join("<br>") || "—"}</td><td>${ST[R[l.id]][2]} ${bi(ST[R[l.id]][0], ST[R[l.id]][1])}</td></tr>`).join("")}</table></div>
        ${E.length ? `<details><summary>🧪 ${bi("حضوري حسب التجربة", "By experiment")}</summary>${E.map(e => { const s = best(e.on.map(l => R[l.id])); return `<div style="padding:6px 0">${ST[s][2]} ${expName(e)} <small>(${bi(ST[s][0], ST[s][1])})</small></div>`; }).join("")}</details>` : ""}`); }
    drawNext(next);
    el.innerHTML = out.join("") || `<p style="opacity:.8;margin:0">${bi("لا توجد محاضرات مسجّلة لشُعبك بعد.", "No lectures recorded for your classes yet.")}</p>`;
  } catch (e) { el.innerHTML = `<p class="msg err">${why(e)}</p>`; }
}

// this student's preparation record; a task finished in the simulator before signing in here is sent now
async function prep(u, cr, l) {
  const r = cr.collection("lectures").doc(l.id).collection("prep").doc(u.uid), o = await r.get().catch(() => null); let d = o && o.exists ? o.data() : null; const add = {};
  tasks(l).forEach(e => { if (d && d.done && d.done[tk(e)]) return; try { const v = JSON.parse(localStorage.getItem(`mhk-prep:${cr.id}.${l.id}.${tk(e)}`)); if (v && v.all && low(v.by) === low(u.email)) add[tk(e)] = true; } catch (x) {} });
  if (Object.keys(add).length) try { const v = {uid: u.uid, email: low(u.email), done: {...(d && d.done), ...add}, at: FV.serverTimestamp()}; await r.set(v); d = v; } catch (e) {}
  return d;
}
function drawNext(N) {
  $("at-next").innerHTML = N.length ? card(`<h2 style="margin-top:0">📝 ${bi("المحاضرة القادمة والمهام التحضيرية", "Next lecture and preparation tasks")}</h2>${N.sort((a, b) => byDate(a.l, b.l)).map(({l, C, cid, d}) => `<h3>${esc([C.subjectName, C.name].filter(Boolean).join(" · "))} · ${day(l.date)}</h3>${(l.exps || []).map(e => { const t = tasks(l).includes(e), ok = d && d.done && d.done[tk(e)];
    return `<div class="row" style="align-items:center;justify-content:space-between;padding:6px 0"><span>${t ? ok ? "✅" : "⬜" : "🧪"} ${expName(e)}</span>${t ? ok ? `<b>${bi("أُنجزت المهمة", "Task done")}</b>` : `<a class="btn blue" href="${esc(tUrl(cid, l, e))}">${bi("ابدأ المهمة التحضيرية", "Start the task")}</a>` : ""}</div>`; }).join("")}`).join("")}<p class="lead" style="margin-bottom:0">${bi("وصّل الدائرة بنفسك في المحاكي قبل المحاضرة. لا يؤثر عدم الإنجاز في تسجيل حضورك.", "Wire the circuit yourself in the simulator before the lecture. It does not affect recording your attendance.")}</p>`) : "";
}

// ---------- teacher ----------
async function teacher(u, em, owner) {
  const T = {cls: [], cid: "", C: null, mem: [], lec: [], rec: {}, prep: {}, safe: {}, view: "lec", open: null};
  root.innerHTML = card(`<div class="row"><label>${bi("🏫 الشعبة الدراسية", "🏫 Class section")}<select id="at-cls"></select></label><button class="btn" id="at-new" type="button">➕ ${bi("فتح سجل محاضرة", "Open a lecture")}</button><button class="btn ghost" id="at-plan" type="button">📝 ${bi("إضافة محاضرة قادمة", "Add a coming lecture")}</button></div><p class="msg err" id="at-err" hidden></p>`)
    + `<div class="card" id="at-form" hidden></div><div class="card" id="at-live" hidden></div><div class="card" id="at-reg"></div>`;
  const fail = e => { $("at-err").hidden = false; $("at-err").innerHTML = why(e); };
  try { T.cls = (await (owner ? db.collection("classes") : db.collection("classes").where("ownerEmail", "==", em)).get()).docs.map(d => ({id: d.id, ...d.data()})); } catch (e) { return fail(e); }
  if (!T.cls.length) { root.innerHTML = card(`<p style="margin-top:0">${bi("لا توجد شُعب دراسية لديك بعد. أنشئ الشعبة أولاً، ثم اقبل طلبتها.", "You have no class sections yet. Create one first, then accept its students.")}</p><a class="btn" href="/exam/teacher.html#tab=mine">🏫 ${bi("المقررات الدراسية والشُّعب", "Courses and class sections")}</a>`); return; }
  $("at-cls").innerHTML = T.cls.map(c => `<option value="${esc(c.id)}">${esc([c.subjectName, c.name, c.ownerEmail === em ? "" : c.teacher].filter(Boolean).join(" · "))}</option>`).join("");
  let was = H.get("class") || ""; try { was = was || localStorage.getItem("at-cls") || ""; } catch (e) {}
  if (T.cls.some(c => c.id === was)) $("at-cls").value = was;
  $("at-cls").onchange = () => pick($("at-cls").value); $("at-new").onclick = () => form(); $("at-plan").onclick = () => form(null, true);
  const lref = id => db.collection("classes").doc(T.cid).collection("lectures").doc(id);

  function pick(cid) {
    stopAll(); Object.assign(T, {cid, C: T.cls.find(c => c.id === cid), mem: [], lec: [], rec: {}, prep: {}, open: null, subs: {}}); try { localStorage.setItem("at-cls", cid); } catch (e) {}
    $("at-form").hidden = $("at-live").hidden = true; $("at-err").hidden = true; $("at-reg").hidden = false; $("at-reg").innerHTML = bi("جارٍ التحميل…", "Loading…"); const cr = db.collection("classes").doc(cid);
    un.push(cr.collection("members").where("status", "==", "approved").onSnapshot(async q => {
      const M = q.docs.map(d => ({uid: d.id, ...d.data()})).filter(m => m.status === "approved"); T.names = T.names || {};
      // the name as it stands in the student's profile now
      await Promise.all(M.map(async m => { if (!(m.uid in T.names)) T.names[m.uid] = await db.collection("profiles").doc(m.uid).get().then(d => (d.exists && d.data().name) || "").catch(() => ""); }));
      if (T.cid !== cid) return; safety(M); T.mem = M.map(m => ({...m, name: T.names[m.uid] || m.name || m.email})).sort((a, b) => a.name.localeCompare(b.name, "ar")); draw(); }, fail));
    un.push(cr.collection("lectures").onSnapshot(q => { if (T.cid !== cid) return; T.ready = true;
      T.lec = q.docs.map(d => ({id: d.id, ...d.data()})).sort(byDate);
      T.lec.forEach(l => { if (tasks(l).length && !T.subs["p" + l.id]) { T.subs["p" + l.id] = 1; un.push(lref(l.id).collection("prep").onSnapshot(s => { T.prep[l.id] = Object.fromEntries(s.docs.map(d => [d.id, d.data()])); draw(); }, () => {})); }
        if (!T.subs[l.id]) { T.subs[l.id] = 1; un.push(lref(l.id).collection("in").onSnapshot(s => { T.rec[l.id] = Object.fromEntries(s.docs.map(d => [d.id, d.data()])); draw(); }, fail)); } });
      if (T.open && !T.lec.some(l => l.id === T.open)) { T.open = null; $("at-live").hidden = true; } draw(); }, e => { $("at-reg").hidden = true; fail(e); }));
  }

  // a lecture was closed: whoever is on leave granted by the coordinator becomes excused, and the coordinator gets the count
  function leaves() { if (window.CRD && T.mem.length) CRD.syncClass(db, u, T.C, T.mem.map(m => ({uid: m.uid, email: m.email, name: m.name, at: m.at})), T.lec.map(l => ({...l, in: {...(T.rec[l.id] || {})}}))).catch(() => {}); }
  // who passed the safety test; a pass never changes, so only the others are asked again (when a lecture is shown)
  function safety(M) { if (term) M.forEach(m => { if (T.safe[m.uid] !== true) safeGet(m.uid).then(y => { if (T.safe[m.uid] !== y) { T.safe[m.uid] = y; draw(); } }).catch(() => {}); }); }
  const unsafe = m => T.safe[m.uid] === false ? `<br><small>🛡️ ${bi("لم يجتز اختبار السلامة", "Safety test not passed")}</small>` : "";

  // ----- open a lecture, or change its details -----
  function form(L, plan) {
    const f = $("at-form"), d = new Date(), today = new Date(d - d.getTimezoneOffset() * 60000 + (plan ? 7 * 864e5 : 0)).toISOString().slice(0, 10), used = L || T.lec[T.lec.length - 1] || {}, on = new Set(L ? (L.exps || []).map(expKey) : []);
    const sub = `${T.C.subjectName || ""}`, guess = ((used.exps || []).find(e => LABS.some(l => l[0] === e.lab)) || {}).lab || (LABS.find(l => sub && l[1].split(" ").some(w => w.length > 4 && !/مختبر|الهندسة|الكهربائية/.test(w) && sub.includes(w))) || LABS[0] || [])[0];
    f.hidden = false; f.innerHTML = `<h2 style="margin-top:0">${L ? "✏️ " + bi("تعديل بيانات المحاضرة", "Edit the lecture") : plan ? "📝 " + bi("إضافة محاضرة قادمة", "Add a coming lecture") : "➕ " + bi("فتح سجل محاضرة", "Open a lecture")}</h2>
      <div class="row"><label>${bi("تاريخ المحاضرة", "Lecture date")}<input type="date" id="af-d" value="${esc(L ? L.date : today)}"></label><label>${bi("المختبر", "Lab")}<select id="af-l">${LABS.map(l => `<option value="${esc(l[0])}"${l[0] === guess ? " selected" : ""}>${esc(tx(l[1], l[2]))}</option>`).join("")}</select></label></div>
      <p style="margin:14px 0 4px"><b>${bi("تجارب هذه المحاضرة", "Experiments of this lecture")}</b></p>${plan || (L && L.status === "plan") ? `<p class="lead" style="margin:0 0 6px">${bi("العلامة 💻 تعني أن للتجربة محاكياً، فتصبح مهمة تحضيرية تظهر للطلبة مباشرة.", "💻 marks an experiment with a simulator: it becomes a preparation task shown to the students at once.")}</p>` : ""}<div class="chk" id="af-x" style="max-height:300px;overflow:auto"></div>
      <div class="row" style="margin-top:12px"><label>${bi("تجربة أخرى غير مدرجة (اختياري)", "Another experiment (optional)")}<input type="text" id="af-o" maxlength="120" value="${esc(((L && L.exps || []).find(e => e.lab === "other") || {}).ar || "")}"></label>
      <label>${bi("يُعدّ متأخراً بعد (دقيقة)", "Late after (minutes)")}<select id="af-t">${[0, 5, 10, 15, 20, 30].map(v => `<option value="${v}"${v === (used.late ?? 15) ? " selected" : ""}>${v || tx("بلا تأخير", "Never")}</option>`).join("")}</select></label>
      <label>${bi("📍 تسجيل رقم اللوحة المختبرية", "📍 Record the board number")}<select id="af-b">${[0, 5, 8, 10, 12, 15, 20].map(v => `<option value="${v}"${v === (used.boards || 0) ? " selected" : ""}>${v ? tx(v + " لوحات", v + " boards") : tx("بدون", "No")}</option>`).join("")}</select></label></div>
      <div class="row" style="margin-top:14px"><button class="btn green" id="af-go" type="button">${L ? bi("حفظ التعديل", "Save") : plan ? bi("حفظ المحاضرة القادمة", "Save the coming lecture") : bi("فتح السجل وعرض الباركود", "Open and show the code")}</button><button class="btn ghost" id="af-no" type="button">${bi("إلغاء", "Cancel")}</button></div><p class="msg err" id="af-e" hidden></p>`;
    const list = () => { const l = LABS.find(x => x[0] === $("af-l").value); $("af-x").innerHTML = l ? l[3].map((e, i) => { const k = l[0] + ":" + (i + 1); return `<label><input type="checkbox" value="${esc(k)}"${on.has(k) ? " checked" : ""}> <b>${i + 1}.</b> ${bi(esc(e[0]), esc(e[1]))}${SIM[l[0]] && i < SIM[l[0]][1] ? " 💻" : ""}</label>`; }).join("") : ""; $("af-x").querySelectorAll("input").forEach(i => i.onchange = () => i.checked ? on.add(i.value) : on.delete(i.value)); };
    list(); $("af-l").onchange = list; $("af-no").onclick = () => f.hidden = true; f.scrollIntoView({behavior: "smooth", block: "start"});
    $("af-go").onclick = async () => { const er = h => { $("af-e").hidden = false; $("af-e").innerHTML = h; };
      const exps = [...on].filter(k => !k.startsWith("other:")).map(k => { const [lab, i] = k.split(":"), l = LABS.find(x => x[0] === lab), e = l && l[3][i - 1]; return e ? {lab, i: +i, ar: `${i}. ${e[0]}`.slice(0, 200), en: `${i}. ${e[1]}`.slice(0, 200)} : null; }).filter(Boolean).sort((a, b) => a.lab < b.lab ? -1 : a.lab > b.lab ? 1 : a.i - b.i), o = $("af-o").value.trim();
      if (o) exps.push({lab: "other", i: o, ar: o, en: o});
      if (!/^\d{4}-\d\d-\d\d$/.test($("af-d").value)) return er(bi("حدّد تاريخ المحاضرة.", "Choose the lecture date.")); if (!exps.length) return er(bi("اختر تجربة واحدة على الأقل.", "Choose at least one experiment.")); if (exps.length > 10) return er(bi("الحد الأعلى 10 تجارب في المحاضرة.", "At most 10 experiments."));
      const v = {date: $("af-d").value, exps, late: +$("af-t").value, boards: +$("af-b").value}; $("af-go").disabled = true;
      try { if (L) await lref(L.id).update(v); else { const r = db.collection("classes").doc(T.cid).collection("lectures").doc(); await r.set({...v, status: plan ? "plan" : "open", ownerEmail: em, startAt: FV.serverTimestamp()}); plan ? show(r.id) : live(r.id); } f.hidden = true; } catch (e) { er(why(e)); } $("af-go").disabled = false; };
  }

  // ----- one lecture: the code on the screen and the list -----
  let gateOff = null;
  function show(id) { if (gateOff) gateOff(); T.open = id; draw(); }   // a coming lecture has no code yet
  function live(id) {
    T.open = id; safety(T.mem); if (gateOff) gateOff(); const cid = T.cid, g = lref(id).collection("gate").doc("g"); let toks = [], at = 0, first = true;
    const rot = () => { const L = T.lec.find(l => l.id === id); if (T.open !== id || T.cid !== cid || !L || L.status !== "open" || first || Date.now() - at < 30000) return; at = Date.now(); g.set({t: [...toks.slice(-3), String(crypto.getRandomValues(new Uint32Array(1))[0] % 1e6).padStart(6, "0")]}).catch(fail); };
    const off = g.onSnapshot(d => { toks = (d.exists && d.data().t) || []; if (!first && toks.length) at = Date.now(); first = false; T.tok = toks[toks.length - 1] || ""; rot(); qr(); }, fail), t = setInterval(rot, 1000);
    gateOff = () => { off(); clearInterval(t); gateOff = null; }; un.push(() => gateOff && gateOff()); T.tok = ""; draw(); $("at-live").scrollIntoView({behavior: "smooth", block: "start"});
  }
  const link = () => `${X.BASE}/exam/attendance.html#c=${T.cid}&s=${T.open}&k=${T.tok}`;
  function qr() { const q = $("al-qr"); if (q && T.tok) q.innerHTML = X.qr(link(), 5); if (!$("at-big").hidden) big(); }
  function big() { const L = T.lec.find(l => l.id === T.open), n = Object.keys(T.rec[T.open] || {}).length; if (!L || L.status !== "open") { $("at-big").hidden = true; return; }
    $("at-big").hidden = false; $("at-big").innerHTML = `<button class="btn ghost" type="button" style="color:#000;border-color:#888">✕ ${bi("إغلاق", "Close")}</button><b>${bi("تسجيل حضور المختبر", "Lab attendance")} · ${esc(T.C.name || "")}</b>${T.tok ? X.qr(link(), 8) : "…"}<span style="font-size:20px">🔄 ${bi("امسحه الآن بكاميرا الهاتف: يتجدد كل 30 ثانية", "Scan now with the phone camera: it changes every 30 seconds")} · 👥 ${n}/${T.mem.length}</span>`;
    $("at-big").querySelector("button").onclick = () => { $("at-big").hidden = true; if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }; }
  const mark = (id, m, st) => { const r = (T.rec[id] || {})[m.uid], ref = lref(id).collection("in").doc(m.uid), now = r && stOf(T.lec.find(l => l.id === id), r);
    if (now === st) return r.by === "teacher" ? ref.delete().catch(fail) : null;   // pressing the same mark again takes a hand-made one back
    return (r ? ref.update({st}) : ref.set({uid: m.uid, email: low(m.email), name: String(m.name).slice(0, 80), at: FV.serverTimestamp(), by: "teacher", st})).catch(fail); };
  function drawLive() {
    const box = $("at-live"), L = T.lec.find(l => l.id === T.open); box.hidden = !L; if (!L) return;
    if (L.status === "plan") return drawPlan(box, L);
    const R = T.rec[L.id] || {}, P = T.prep[L.id] || {}, hasT = tasks(L).length > 0, op = L.status === "open", S = T.mem.map(m => [m, stOf(L, R[m.uid], m)]), n = k => S.filter(s => s[1] === k).length, seat = {}; Object.values(R).forEach(r => { if (r.board) seat[r.board] = (seat[r.board] || 0) + 1; });
    const y = box.querySelector(".at-wrap"), sx = y ? y.scrollLeft : 0;
    box.innerHTML = `<h2 style="margin-top:0">${op ? "🟢" : "🔒"} ${bi("محاضرة", "Lecture")} ${day(L.date)}</h2><div class="${op ? "at-live" : ""}">${op ? `<div style="text-align:center"><div class="qrbig" id="al-qr"></div><button class="btn blue" id="al-big" type="button" style="margin-top:8px">🖥️ ${bi("عرض على شاشة المختبر", "Show on the lab screen")}</button></div>` : ""}<div>
      <p style="margin-top:0">🧪 ${(L.exps || []).map(expName).join("<br>🧪 ")}</p><p><b>${["p", "l", "a", "x"].concat(op ? [""] : []).map(k => `${ST[k][2]} ${bi(ST[k][0], ST[k][1])}: ${n(k)}`).join(" &nbsp; ")}</b></p>
      <div class="row">${op ? `<button class="btn red" id="al-end" type="button">🔒 ${bi("إغلاق السجل (من لم يسجّل يُعدّ غائباً)", "Close (the rest are absent)")}</button>` : `<button class="btn blue" id="al-re" type="button">🔓 ${bi("إعادة فتح التسجيل", "Reopen")}</button>`}<button class="btn ghost" id="al-ed" type="button">✏️ ${bi("تعديل البيانات", "Edit")}</button><button class="btn ghost" id="al-del" type="button">🗑️ ${bi("حذف المحاضرة", "Delete")}</button><button class="btn ghost" id="al-x" type="button">✕ ${bi("إخفاء", "Hide")}</button></div></div></div>
      <div class="at-wrap" style="margin-top:12px"><table class="at-t"><tr><th>${bi("الطالب", "Student")}</th><th>${bi("الحالة", "Status")}</th><th>${bi("الوقت", "Time")}</th>${hasT ? `<th>${bi("المهمة التحضيرية", "Preparation")}</th>` : ""}${L.boards ? `<th>${bi("اللوحة", "Board")}</th>` : ""}</tr>${S.map(([m, s], i) => { const r = R[m.uid]; return `<tr><td>${esc(m.name)}${unsafe(m)}</td><td><span class="at-s" role="group" aria-label="${esc(m.name)}">${["p", "l", "a", "x"].map(k => `<button type="button" class="${k}" data-m="${i}" data-s="${k}" aria-pressed="${s === k}">${bi(ST[k][0], ST[k][1])}</button>`).join("")}</span></td><td>${r ? clock(r.at) + (r.by === "teacher" || r.st ? ` <small>✍️ ${bi("الأستاذ", "teacher")}</small>` : "") : "—"}</td>${hasT ? `<td>${prepTag(L, P[m.uid])}</td>` : ""}${L.boards ? `<td>${r && r.board ? esc(r.board) + (seat[r.board] > 1 ? ` <small>⚠️ ${bi("مكررة", "repeated")}</small>` : "") : "—"}</td>` : ""}</tr>`; }).join("")}</table></div>${T.mem.length ? "" : `<p>${bi("لا يوجد طلبة معتمدون في هذه الشعبة بعد.", "This class has no approved students yet.")}</p>`}`;
    const w = box.querySelector(".at-wrap"); if (w) w.scrollLeft = sx;
    box.querySelectorAll("[data-m]").forEach(b => b.onclick = () => mark(L.id, T.mem[+b.dataset.m], b.dataset.s));
    const on = (id, f) => { if ($(id)) $(id).onclick = f; };
    on("al-big", () => { big(); $("at-big").requestFullscreen && $("at-big").requestFullscreen().catch(() => {}); }); on("al-x", () => { T.open = null; box.hidden = true; });
    on("al-end", () => { if (confirm(tx("إغلاق سجل هذه المحاضرة؟ من لم يُسجَّل يُعدّ غائباً، ويمكنك التعديل لاحقاً.", "Close this lecture? Everyone not recorded counts as absent. You can still change it later."))) lref(L.id).update({status: "closed", closedAt: FV.serverTimestamp()}).then(() => setTimeout(leaves, 1500)).catch(fail); });
    on("al-re", () => lref(L.id).update({status: "open"}).then(() => live(L.id)).catch(fail)); on("al-ed", () => form(L));
    on("al-del", () => del(L)); qr();
  }
  async function del(L) { if (!confirm(tx("حذف هذه المحاضرة وسجل حضورها نهائياً؟ لا يمكن التراجع.", "Delete this lecture and its attendance for good? This cannot be undone."))) return; const r = lref(L.id); try { for (const c of ["in", "prep"]) { const q = await r.collection(c).get(); for (const d of q.docs) await d.ref.delete(); } await r.collection("gate").doc("g").delete(); await r.delete(); } catch (e) { fail(e); } }
  // a coming lecture: who has prepared, and opening it on its day
  function drawPlan(box, L) {
    const P = T.prep[L.id] || {}, n = tasks(L).length, full = T.mem.filter(m => n && nDone(L, P[m.uid]) === n).length;
    box.innerHTML = `<h2 style="margin-top:0">📝 ${bi("محاضرة قادمة", "Coming lecture")} ${day(L.date)}</h2><p>${(L.exps || []).map(e => (tasks(L).includes(e) ? "💻 " : "🧪 ") + expName(e)).join("<br>")}</p><p><b>${n ? bi(`أنجز المهمة التحضيرية ${full} من ${T.mem.length}`, `${full} of ${T.mem.length} have prepared`) : bi("لا توجد مهمة تحضيرية: لا محاكي لهذه التجارب.", "No preparation task: these experiments have no simulator.")}</b></p>
      <div class="row"><button class="btn green" id="al-go" type="button">🟢 ${bi("فتح السجل الآن وعرض الباركود", "Open now and show the code")}</button><button class="btn ghost" id="al-ed" type="button">✏️ ${bi("تعديل البيانات", "Edit")}</button><button class="btn ghost" id="al-del" type="button">🗑️ ${bi("حذف المحاضرة", "Delete")}</button><button class="btn ghost" id="al-x" type="button">✕ ${bi("إخفاء", "Hide")}</button></div>
      ${n ? `<div class="at-wrap" style="margin-top:12px"><table class="at-t"><tr><th>${bi("الطالب", "Student")}</th><th>${bi("المهمة التحضيرية", "Preparation")}</th></tr>${T.mem.map(m => `<tr><td>${esc(m.name)}</td><td>${prepTag(L, P[m.uid])}</td></tr>`).join("")}</table></div>` : ""}`;
    $("al-x").onclick = () => { T.open = null; box.hidden = true; }; $("al-ed").onclick = () => form(L); $("al-del").onclick = () => del(L);
    $("al-go").onclick = () => { const d = new Date(), today = new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); if (L.date !== today && !confirm(tx("تاريخ هذه المحاضرة ليس اليوم. هل تفتح سجلها الآن بتاريخ اليوم؟", "This lecture is not dated today. Open it now with today's date?"))) return;
      lref(L.id).update({status: "open", date: today, startAt: FV.serverTimestamp()}).then(() => live(L.id)).catch(fail); };
  }

  // ----- the register: by lecture or by experiment -----
  function drawReg() {
    const box = $("at-reg"); if (!T.ready) return; const N = T.lec.filter(l => l.status === "plan"), L = T.lec.filter(l => l.status !== "plan"), ex = T.view === "exp", E = expsOf(L), hasS = T.mem.some(m => m.uid in T.safe), of = (m, l) => stOf(l, (T.rec[l.id] || {})[m.uid], m);
    const cols = ex ? E.map(e => ({h: expName(e), t: tx(e.ar, e.en), s: m => best(e.on.map(l => of(m, l)))})) : L.map(l => ({h: `<button type="button" data-l="${esc(l.id)}">${day(l.date)}</button>${l.status === "open" ? "🟢" : ""}`, t: l.date + " " + (l.exps || []).map(e => tx(e.ar, e.en)).join(" + "), s: m => of(m, l)}));
    const tot = m => { const s = cols.map(c => c.s(m)).filter(k => k && k !== "-"), a = s.filter(k => k === "a").length; return {a, n: s.length, pc: s.length ? Math.round(a / s.length * 100) : 0}; }, sx = (box.querySelector(".at-wrap") || {}).scrollLeft || 0;
    box.innerHTML = `${N.length ? `<h2 style="margin-top:0">📝 ${bi("المحاضرات القادمة", "Coming lectures")}</h2><div class="row" style="margin-bottom:18px">${N.map(l => { const n = tasks(l).length; return `<button class="btn ghost" type="button" data-l="${esc(l.id)}">${day(l.date)}${n ? ` · ✅ ${T.mem.filter(m => nDone(l, (T.prep[l.id] || {})[m.uid]) === n).length}/${T.mem.length}` : ""}</button>`; }).join("")}</div>` : ""}<h2 style="margin-top:0">📊 ${bi("كشف حضور الشعبة", "Class register")}</h2>${L.length ? `<div class="at-tabs"><button type="button" data-v="lec" aria-pressed="${!ex}">📅 ${bi("حسب المحاضرة", "By lecture")}</button><button type="button" data-v="exp" aria-pressed="${ex}">🧪 ${bi("حسب التجربة", "By experiment")}</button></div>
      <div class="at-wrap"><table class="at-t"><tr><th>${bi("الطالب", "Student")}</th>${cols.map(c => `<th class="c"${ex ? ` style="white-space:normal;min-width:130px"` : ""}>${c.h}</th>`).join("")}<th class="c">${bi("الغيابات", "Absences")}</th><th class="c">${bi("نسبة الغياب", "Absent")}</th>${hasS ? `<th class="c">🛡️ ${bi("السلامة", "Safety")}</th>` : ""}</tr>${T.mem.map(m => { const t = tot(m); return `<tr><td>${esc(m.name)}</td>${cols.map(c => { const s = c.s(m); return `<td class="c" title="${esc(tx(ST[s][0], ST[s][1]))}"><span aria-label="${esc(tx(ST[s][0], ST[s][1]))}">${ST[s][2]}</span></td>`; }).join("")}<td class="c"><b>${t.a}</b></td><td class="c">${t.pc}%</td>${hasS ? `<td class="c">${T.safe[m.uid] ? "✅" : T.safe[m.uid] === false ? `<span title="${esc(tx("لم يجتز اختبار السلامة", "Safety test not passed"))}">⚠️</span>` : "—"}</td>` : ""}</tr>`; }).join("")}</table></div>
      <p><small>${["p", "l", "a", "x", "", "-"].map(k => `${ST[k][2]} ${bi(ST[k][0], ST[k][1])}`).join(" · ")}</small></p>${hasS ? `<p>🛡️ ${bi(`اجتاز اختبار السلامة لهذا الفصل ${T.mem.filter(m => T.safe[m.uid]).length} من ${T.mem.length}`, `${T.mem.filter(m => T.safe[m.uid]).length} of ${T.mem.length} passed this term's safety test`)} · ⚠️ ${bi("لم يجتز بعد", "not passed yet")}</p>` : ""}<button class="btn ghost" id="ar-csv" type="button">⬇️ ${bi("تصدير إلى Excel", "Export to Excel")}</button>` : `<p>${bi("لا توجد محاضرات بعد. اضغط «فتح سجل محاضرة» لبدء أول تسجيل.", "No lectures yet. Press Open a lecture to start.")}</p>`}`;
    const w = box.querySelector(".at-wrap"); if (w) w.scrollLeft = sx;
    box.querySelectorAll("[data-v]").forEach(b => b.onclick = () => { T.view = b.dataset.v; drawReg(); }); box.querySelectorAll("[data-l]").forEach(b => b.onclick = () => { (N.some(l => l.id === b.dataset.l) ? show : live)(b.dataset.l); $("at-live").scrollIntoView({behavior: "smooth", block: "start"}); });
    if ($("ar-csv")) $("ar-csv").onclick = () => X.csv([[tx("الطالب", "Student"), tx("البريد", "Email"), ...cols.map(c => c.t), tx("الغيابات", "Absences"), tx("من", "Of"), tx("نسبة الغياب %", "Absent %"), ...(hasS ? [tx("اختبار السلامة", "Safety test")] : [])], ...T.mem.map(m => { const t = tot(m); return [m.name, m.email, ...cols.map(c => { const s = c.s(m); return tx(ST[s][0], ST[s][1]); }), t.a, t.n, t.pc, ...(hasS ? [T.safe[m.uid] ? tx("اجتاز", "Passed") : tx("لم يجتز", "Not passed")] : [])]; })], `attendance-${ex ? "experiments" : "lectures"}-${String(T.C.name || "").replace(/\s+/g, "_")}.csv`);
  }
  let q = 0; function draw() { if (q) return; q = setTimeout(() => { q = 0; drawLive(); drawReg(); }, 40); }
  document.getElementById("lng").addEventListener("click", () => setTimeout(draw)); pick($("at-cls").value);
}
})();
