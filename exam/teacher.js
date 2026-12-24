/* Teacher side of the exam system: question banks, creating exams, the lab-screen QR,
   live tracking (online) or scanning result codes (offline), marking and export. */
(() => {
const X = window.EXAM, $ = id => document.getElementById(id), bi = X.bi, esc = X.esc;
const ar = () => document.documentElement.dataset.lang !== "en", tx = (a, e) => ar() ? a : e;
const LS = {get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { alert("Storage full"); } }};
// inside a work group (/team/ shows this page in a frame): window.MHKGroup of the page around it gives the group and its chat
const EMBED = /[?&]embed=1/.test(location.search) && window.parent !== window;
const GRP = () => { try { return EMBED ? window.parent.MHKGroup || null : null; } catch (e) { return null; } };
const T = {user: null, db: null, banks: {}, sess: null, unsub: [], rows: [], gradeQ: new Set()};
const localSessions = () => T.user && (LS.get("exam-offlist:" + T.user.uid) || (T.role === "owner" ? LS.get("exam-offlist") : [])) || [];
const keyMap = b => { const m = {}; (b.questions || []).forEach(q => m[q.id] = q); return m; };
const fmtDate = ms => new Date(ms).toLocaleString(ar() ? "ar-IQ" : "en-GB", {dateStyle: "short", timeStyle: "short"});

// ---------- access ----------
function boot() {
  if (typeof firebase === "undefined") { $("no-admin").hidden = false; $("t-app").hidden = true; return; }
  try { firebase.app(); } catch (e) { return setTimeout(boot, 300); }
  T.db = EXA.firestore();
  EXA.auth().onAuthStateChanged(async u => {
    T.unsub.forEach(f => f()); T.unsub = []; T.sess = null;
    $("t-app").hidden = true;
    T.user = u; T.role = null; T.allowed = null; T.banks = {};
    const siteUser = await X.siteUser;
    if (u && (!siteUser || (siteUser.email || "").toLowerCase() !== (u.email || "").toLowerCase())) { $("no-admin").hidden = false; return; }
    const em = u ? (u.email || "").toLowerCase() : "", ver = u && (u.emailVerified || (u.providerData || []).some(p => p.providerId === "google.com"));
    if (u && X.isAdmin(u)) T.role = "owner";
    else if (u && ver) { try { const d = await T.db.collection("teachers").doc(em).get(); if (d.exists) { T.role = "teacher"; T.allowed = d.data().banks || []; } } catch (e) {} }
    if (!T.role) {
      $("no-admin").hidden = false; $("t-app").hidden = true;
      if (u) requestForm(u, ver);
      else { X.authBox($("t-auth")); $("t-auth").insertAdjacentHTML("beforeend", `<div class="card">${contactHTML()}</div>`); }
      return;
    }
    // No unverified or shared-device offline teacher bypass. Keep offline banks scoped to a verified account.
    T.banks = {}; $("no-admin").hidden = true; $("t-auth").innerHTML = "";
    try {
      if (T.role === "owner") { const s = await T.db.collection("examBanks").get(); s.forEach(d => mergeBank(d.data())); }
      else { for (const id of T.allowed) { const d = await T.db.collection("examBanks").doc(id).get().catch(() => null); if (d && d.exists) mergeBank(d.data()); }
        const own = await T.db.collection("examBanks").where("ownerEmail", "==", em).get().catch(() => null); if (own) own.forEach(d => { mergeBank(d.data()); T.allowed.push(d.id); }); }
      /* bank content is not persisted on the browser */
    } catch (e) {}
    if (T.role === "teacher") Object.keys(T.banks).forEach(id => { if (!T.allowed.includes(id)) delete T.banks[id]; });
    $("b-imp").hidden = T.role !== "owner"; $("c-staff").hidden = T.role !== "owner"; $("c-stu").hidden = false; $("c-inbox").hidden = false; $("ib-tch").hidden = T.role !== "owner"; $("ap-direct").hidden = T.role !== "owner"; $("ap-sync").hidden = T.role !== "owner";
    T.tname = T.role === "owner" ? (u.displayName || em) : null;
    if (T.role === "teacher") { try { const d = await T.db.collection("teachers").doc(em).get(); const x = d.data() || {}; T.tname = ((x.title || "") + " " + (x.name || em)).trim(); } catch (e) { T.tname = em; } }
    $("c-mine").hidden = false; $("c-bed").hidden = false; $("c-users").hidden = T.role !== "owner"; $("c-sims").hidden = $("c-credit").hidden = T.role !== "owner";
    if (T.role === "owner") { usersUI(); simsUI(); vouchersUI(); creditReqsUI(); directoryUI(); inspectUI(); }
    ready(); staffUI(); mineUI(); joinQrUI(); lobResume();
  });
}
function ready() {
  $("t-app").hidden = false; drawBanks(); drawHistory();
  const h = new URLSearchParams(location.hash.slice(1));
  if (h.get("s")) openOnline(h.get("s")); else if (h.get("off")) openOffline(h.get("off"));
  if (h.get("u") && T.sess) T.sess.focus = h.get("u");
  window.MHKOpenExam = (sid, uid) => { if (!T.sess || T.sess.code !== sid) openOnline(sid); T.sess.focus = uid || ""; focusRow(); };
}
// the student whose reply was pressed in the group chat
function focusRow() { const u = T.sess && T.sess.focus, tr = u && $("s-rows").querySelector(`tr[data-u="${CSS.escape(u)}"]`); if (!tr) return; T.sess.focus = ""; setTimeout(() => { const x = $("s-rows").querySelector(`tr[data-u="${CSS.escape(u)}"]`); if (x) x.scrollIntoView({block: "center"}); }, 250); tr.style.outline = "3px solid var(--cu,#d9692e)"; setTimeout(() => tr.style.outline = "", 4000); }

// ---------- who may teach ----------
const OWNER_EMAIL = "mhmdhmazahkut@gmail.com", OWNER_WA = "9647809908166";   // WhatsApp 07809908166 in international form
const contactHTML = () => `<p style="margin:0">${bi("لوحة الأستاذ تجريبية حالياً ومتاحة بإذن فقط. للحصول على صلاحية الأستاذ لموادّك تواصل مع:", "The teacher dashboard is in trial and available by permission. To get teacher access for your subjects, contact:")}
  <a href="mailto:${OWNER_EMAIL}?subject=${encodeURIComponent("طلب صلاحية أستاذ - الامتحانات")}" dir="ltr">${OWNER_EMAIL}</a>${OWNER_WA ? ` · <a href="https://wa.me/${OWNER_WA}" target="_blank" rel="noopener">WhatsApp</a>` : ""}</p>`;
// ---------- teacher access requests ----------
const RQ = [["name", "الاسم الكامل", "Full name", "text", 1], ["title", "اللقب العلمي", "Academic title", "sel", 1], ["inst", "الجامعة / المؤسسة", "University / institution", "text", 1],
  ["college", "الكلية", "College", "text", 1], ["dept", "القسم", "Department", "text", 1], ["gen", "التخصص العام", "General specialisation", "text", 1], ["spec", "التخصص الدقيق", "Specific specialisation", "text", 1],
  ["subjects", "المواد التي تدرّسها (كل مادة في سطر)", "Subjects you teach (one per line)", "area", 1], ["examSubj", "المادة أو المختبر الذي تريد إجراء امتحاناته هنا", "Subject or lab you want to examine here", "text", 1],
  ["stage", "المرحلة الدراسية", "Study year", "text", 1], ["phone", "رقم الهاتف أو واتساب", "Phone or WhatsApp", "tel", 1], ["note", "ملاحظات (اختياري)", "Notes (optional)", "area", 0]];
const TITLES = [["مهندس", "Engineer"], ["مدرس مساعد", "Assistant Lecturer"], ["مدرس", "Lecturer"], ["أستاذ مساعد", "Assistant Professor"], ["أستاذ", "Professor"], ["أخرى", "Other"]];
// the staff role asked for (exam/role-perms.js ROLE_ASK, go: "want"); a request with none is a teacher's
const WANTS = () => (window.ROLE_ASK || []).filter(x => x.go === "want"), wantOf = r => WANTS().find(x => x.k === (r && r.want)) || WANTS()[0] || {k: "tch", icon: "👨‍🏫", ar: "أستاذ", en: "Teacher"};
const TEACH = ["subjects", "examSubj", "stage"];   // asked of a teacher only
async function requestForm(u, ver) {
  const box = $("t-auth"), em = (u.email || "").toLowerCase();
  if (!ver) { box.innerHTML = `<div class="card"><p class="msg err" style="margin:0">${bi("أكّد بريدك أولاً من الرابط الذي وصلك، ثم أعد تحميل الصفحة.", "Confirm your email first, then reload.")}</p></div>`; return; }
  const isStu = () => X.verifiedRole(T.db, em).then(r => { if (r) box.innerHTML = `<div class="card">${X.verifiedMsg(r)}<p style="margin:0 0 10px">${r === "tch" ? bi("أعد تحميل الصفحة لفتح لوحة الأستاذ.", "Reload the page to open the teacher dashboard.")
      : `🚫 ${bi("هذه اللوحة غير مخصّصة لك. أنت حالياً بصفة «طالب موثّق»، ولا تملك الصلاحيات اللازمة للوصول إلى لوحة الأستاذ؛ فهي للأساتذة الموثّقين وحدهم. سُجّلت هذه المحاولة. إن كنت أستاذاً وسُجّل حسابك طالباً، فتواصل مع المطوّر لتغيير صفتك.", "This panel is not for you. You are currently a verified student and do not have the permissions needed to reach the teacher dashboard; it is for verified teachers alone. This attempt has been logged. If you are a teacher registered as a student, contact the developer to change your status.")}`}</p>
      ${r === "tch" ? `<button class="btn" type="button" onclick="location.reload()">${bi("إعادة تحميل الصفحة", "Reload the page")}</button>` : `<a class="btn" href="/account.html">${bi("صفحتي", "My page")}</a> ${contactHTML()}`}</div>`; return !!r; });
  if (await isStu()) return;
  let old = null; try { const d = await T.db.collection("teacherRequests").doc(em).get(); if (d.exists) old = d.data(); } catch (e) {}
  const status = old ? ({pending: bi("⏳ طلبك قيد المراجعة. سيُفعَّل حسابك حين يوافق المطور.", "⏳ Your request is under review."), rejected: bi("لم تتم الموافقة على طلبك. تستطيع تعديله وإعادة إرساله.", "Your request was not approved. You can edit and send it again."), approved: bi("✅ وافق المطور على طلبك. أعد تحميل الصفحة.", "✅ Approved. Reload the page.")}[old.status] || "") : "";
  box.innerHTML = `<div class="card"><h2 style="margin-top:0">${bi("طلب صفة: أستاذ أو مقرر القسم أو رئيس القسم", "Request a role: teacher, coordinator or head of department")}</h2>
    ${status ? `<p class="msg ${old.status === "rejected" ? "err" : "ok"}">${status}</p>` : `<p class="lead">${bi("اختر الصفة واملأ معلوماتك كاملة ليراجعها المطور. تُفتح لوحتك وصلاحياتك بعد الموافقة.", "Choose the role and fill in your details for the developer's review. Your dashboard opens once approved.")}</p>`}
    <form id="rq-f"><label style="display:block;margin-bottom:10px"><span>${bi("الصفة المطلوبة *", "Role requested *")}</span><select data-k="want">${WANTS().map(x => `<option value="${x.k}">${x.icon} ${tx(x.ar, x.en)}</option>`).join("")}</select></label><p class="note" id="rq-w" style="margin:0 0 10px"></p>
    <div class="row" style="flex-wrap:wrap">${RQ.map(([k, a, e, t, req]) => `<label style="min-width:240px;flex:1 1 240px"><span>${bi(a, e)}${req ? " *" : ""}</span>${
      t === "sel" ? `<select data-k="${k}">${TITLES.map(([x, y]) => `<option value="${esc(x)}">${tx(x, y)}</option>`).join("")}</select>`
      : t === "area" ? `<textarea data-k="${k}" rows="3"${req ? " required" : ""}></textarea>`
      : `<input type="${t}" data-k="${k}"${req ? " required" : ""}${t === "tel" ? ' dir="ltr"' : ""}>`}</label>`).join("")}</div>
    <p>${bi("البريد:", "Email:")} <b dir="ltr">${esc(em)}</b></p>
    <button class="btn" type="submit">${bi(old ? "تحديث الطلب" : "إرسال الطلب", old ? "Update request" : "Send request")}</button></form>
    <p class="msg" id="rq-m" hidden></p>${contactHTML()}</div>`;
  const f = $("rq-f");
  if (old) f.querySelectorAll("[data-k]").forEach(i => { if (old[i.dataset.k] != null) i.value = old[i.dataset.k]; });
  else if (u.displayName) f.querySelector('[data-k="name"]').value = u.displayName;
  const ws = f.querySelector('[data-k="want"]'), as = (location.hash.match(/as=(\w+)/) || [])[1];
  if (as && WANTS().some(x => x.k === as)) ws.value = as; if (!ws.value) ws.value = "tch";
  const fit = () => { const w = wantOf({want: ws.value}); $("rq-w").innerHTML = bi(w.dar || "", w.den || ""); TEACH.forEach(k => { const i = f.querySelector(`[data-k="${k}"]`), on = w.k === "tch"; i.required = on; i.closest("label").hidden = !on; i.closest("label").style.display = on ? "" : "none"; }); };
  ws.onchange = fit; fit();
  f.onsubmit = async e => { e.preventDefault();
    const o = {email: em, status: "pending", at: firebase.firestore.FieldValue.serverTimestamp()};
    f.querySelectorAll("[data-k]").forEach(i => o[i.dataset.k] = i.value.trim().slice(0, i.tagName === "TEXTAREA" ? 1000 : 120));
    if (o.want !== "tch") TEACH.forEach(k => { delete o[k]; });
    if (await isStu()) return;
    const m = $("rq-m"); m.hidden = false;
    if (o.want === "tch" && window.MHKVerify && await MHKVerify.self("tch", T.db, em, o)) { await isStu(); return; }
    try { await T.db.collection("teacherRequests").doc(em).set(o); window.MHKA && MHKA.send("treq", ["الصفة المطلوبة: " + wantOf(o).ar, o.title, o.name, o.inst, o.dept, o.examSubj].filter(Boolean).join(" · "), {name: o.name, force: 1}); m.className = "msg ok"; m.innerHTML = bi("✅ أُرسل طلبك. سيُراجعه المطور ويتواصل معك.", "✅ Sent. The developer will review it and contact you."); }
    catch (x) { m.className = "msg err"; m.innerHTML = esc(x.code || String(x)); } };
}

// a person verified by the developer directly has nothing left to ask: their waiting request leaves the inbox
async function closeReqs(em, role) {
  const cols = role === "tch" ? ["teacherRequests", "studentRequests"] : role === "stu" ? ["studentRequests"] : [];
  await Promise.all(cols.map(async c => { try { const d = await T.db.collection(c).doc(em).get(); if (d.exists && d.data().status === "pending") await d.ref.update({status: "approved"}); } catch (e) {} }));
}
const mergeBank = data => { try { const b = JSON.parse(data.json); if (!T.banks[b.id] || (T.banks[b.id].questions || []).length !== b.questions.length || T.banks[b.id].key !== b.key) T.banks[b.id] = b; } catch (e) {} };
const lowE = s => (s || "").trim().toLowerCase();
// the name each person keeps on their profile is the one every list shows (email -> name, uid -> name), read once per load
let PNP = null, PNT = 0;   // kept for a minute, so a name changed by its owner shows here without reopening the page
const profNames = () => PNP && Date.now() - PNT < 60e3 ? PNP : (PNT = Date.now(), PNP = T.db.collection("profiles").get().then(q => { const em = {}, id = {}, uid = {};
  const lv = {}; q.forEach(d => { const x = d.data(); if (x.lv) lv[d.id] = x.lv; if (x.email) uid[lowE(x.email)] = d.id; if (x.name) { id[d.id] = x.name; if (x.email) em[lowE(x.email)] = x.name; } }); return {em, id, uid, lv}; }).catch(() => ({em: {}, id: {}, uid: {}, lv: {}})));
// a person's own QR (the same one on their profile page): /account.html?id=<profile uid>
const personLink = uid => location.origin + "/account.html?id=" + encodeURIComponent(uid);
function bigQR(link, name, sub) {
  const ov = document.createElement("div");
  ov.style.cssText = "position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:16px";
  ov.innerHTML = `<div style="background:#fff;color:#10202a;border-radius:16px;padding:16px;text-align:center;width:min(380px,92vw)"><div style="width:100%">${X.qr(link, 6)}</div>
    <b style="display:block;margin-top:6px">${esc(name || "")}</b><small dir="ltr" style="opacity:.75">${esc(sub || "")}</small>
    <div class="row" style="justify-content:center;margin-top:10px">${X.dlBtn("btn")}<button class="btn ghost" type="button" data-x style="color:#10202a">✖ ${bi("إغلاق", "Close")}</button></div></div>`;
  ov.querySelector("svg").style.cssText = "width:100%;height:auto";
  ov.onclick = e => { if (e.target === ov || e.target.closest("[data-x]")) ov.remove(); };
  ov.querySelector("[data-qrdl]").onclick = () => X.qrPng(link, name, sub, "qr-" + (name || sub || "person"));
  document.body.appendChild(ov);
}
const SRF = [["name", "الاسم", "Name"], ["univ", "الجامعة", "University"], ["college", "الكلية", "College"], ["dept", "القسم", "Department"], ["spec", "التخصص", "Specialisation"], ["stage", "المرحلة", "Year"], ["section", "الشعبة", "Section"], ["shift", "الدراسة", "Study"], ["ay", "السنة الدراسية", "Academic year"], ["sno", "الرقم الجامعي", "Student no."], ["phone", "الهاتف", "Phone"]];
// the public teacher directory: the fields students see when choosing who approves them (no phone, no notes)
const dirOf = (em, t) => ({name: t.name || "", title: t.title || "", inst: t.inst || "", college: t.college || "", dept: t.dept || "", spec: t.spec || "", examSubj: t.examSubj || ""});
// ---------- register of verified students: year, section, morning/evening and academic year at a glance ----------
// The owner fills what a student left empty (several at once); the values go into the approval record (approved/{email}),
// which exam rosters read when the student's own profile says nothing. A teacher sees his own students, read-only.
async function apRegister() {
  const box = $("ap-reg"); if (!box) return;
  const own = T.role === "owner", me = lowE(T.user.email);
  box.innerHTML = `<p class="note">${bi("… جارٍ تحميل سجل الطلاب", "… loading the register")}</p>`;
  let rows = [];
  try {
    const [aq, pq] = await Promise.all([(own ? T.db.collection("approved") : T.db.collection("approved").where("by", "==", me)).get(), T.db.collection("profiles").get().catch(() => ({docs: []}))]);
    const P = new Map(); pq.docs.forEach(d => { const x = d.data(); if (x.email) P.set(lowE(x.email), x); });
    // what the student wrote on his profile comes first; the approval record fills the rest
    rows = aq.docs.map(d => { const a = d.data(), p = P.get(d.id) || {}, v = k => String(p[k] || a[k] || "").trim();
      return {em: d.id, a, name: v("name"), handle: p.handle || "", stage: v("stage"), section: v("section"), shift: v("shift"), ay: a.ay || "", own: {stage: !!p.stage, section: !!p.section, shift: !!p.shift}}; })
      .sort((x, y) => (x.name || x.em).localeCompare(y.name || y.em, "ar"));
  } catch (e) { box.innerHTML = `<p class="msg err">${esc(e.code || String(e))}</p>`; return; }
  const YRS = ["الأولى", "الثانية", "الثالثة", "الرابعة", "الخامسة", "ماجستير", "دكتوراه"], SC = ["أ", "ب", "ج", "د", "هـ", "و", "بدون شعبة"], SH = ["صباحي", "مسائي"];
  const AYS = [...new Set(rows.map(r => r.ay).filter(Boolean).concat(X.acadYear()))].sort().reverse();
  const F = {q: "", stage: "", section: "", shift: "", ay: "", gap: false}, SEL = new Set();
  const gap = r => !r.stage || !r.section || !r.shift;
  const sel = (id, list, all) => `<select id="${id}"><option value="">${all}</option>${list.map(x => `<option value="${esc(x)}">${esc(x)}</option>`).join("")}</select>`;
  box.innerHTML = `<h3 style="margin:0 0 4px">📋 ${bi("سجل الطلاب الموثّقين", "Register of verified students")} <small id="rg-n" style="font-weight:500;opacity:.75"></small></h3>
    <p class="lead" style="margin:0 0 8px">${bi("المرحلة والشعبة والدراسة والسنة الدراسية لكل طالب. ما كتبه الطالب في صفحته يُعتمد أولاً.", "Each student's year, section, study and academic year. What the student wrote on his page comes first.")}${own ? " " + bi("تستطيع إكمال الناقص لعدة طلاب معاً: حدّدهم ثم اختر القيم واضغط «تطبيق».", "You can fill the gaps for several students at once: tick them, choose values, press “Apply”.") : ""}</p>
    <div class="row" style="flex-wrap:wrap;align-items:flex-end;gap:6px">
      <label style="flex:2 1 180px"><span>${bi("بحث", "Search")}</span><input id="rg-q" placeholder="${ar() ? "الاسم أو البريد أو اليوزر" : "Name, email or username"}"></label>
      <label style="flex:1 1 110px"><span>${bi("المرحلة", "Year")}</span>${sel("rg-st", YRS, tx("الكل", "All"))}</label>
      <label style="flex:1 1 100px"><span>${bi("الشعبة", "Section")}</span>${sel("rg-sc", SC, tx("الكل", "All"))}</label>
      <label style="flex:1 1 100px"><span>${bi("الدراسة", "Study")}</span>${sel("rg-sh", SH, tx("الكل", "All"))}</label>
      <label style="flex:1 1 120px"><span>${bi("السنة الدراسية", "Academic year")}</span>${sel("rg-ay", AYS, tx("الكل", "All"))}</label>
      <label style="flex:none;display:flex;gap:6px;align-items:center;padding-bottom:8px"><input type="checkbox" id="rg-gap" style="width:auto"> ${bi("بيانات ناقصة فقط", "Incomplete only")}</label>
      <button class="btn ghost" type="button" id="rg-csv" style="flex:none">⬇ ${bi("تصدير إلى Excel", "Export to Excel")}</button></div>
    ${own ? `<div class="row" id="rg-bulk" style="flex-wrap:wrap;align-items:flex-end;gap:6px;margin-top:6px;padding:8px;border-radius:10px;background:rgba(46,109,180,.08)">
      <b style="flex:1 1 100%">✏️ ${bi("للمحددين", "For the ticked students")} (<span id="rg-sn">0</span>):</b>
      <label style="flex:1 1 110px"><span>${bi("المرحلة", "Year")}</span>${sel("rb-st", YRS, tx("— بلا تغيير —", "— no change —"))}</label>
      <label style="flex:1 1 100px"><span>${bi("الشعبة", "Section")}</span>${sel("rb-sc", SC, tx("— بلا تغيير —", "— no change —"))}</label>
      <label style="flex:1 1 100px"><span>${bi("الدراسة", "Study")}</span>${sel("rb-sh", SH, tx("— بلا تغيير —", "— no change —"))}</label>
      <label style="flex:1 1 120px"><span>${bi("السنة الدراسية", "Academic year")}</span>${sel("rb-ay", AYS, tx("— بلا تغيير —", "— no change —"))}</label>
      <button class="btn" type="button" id="rb-go" style="flex:none">${bi("تطبيق", "Apply")}</button></div>` : ""}
    <p class="msg" id="rg-m" hidden></p>
    <div class="tblw" style="margin-top:8px;max-height:460px;overflow:auto"><table class="tbl own-f"><thead><tr>${own ? `<th><input type="checkbox" id="rg-all" style="width:auto" aria-label="all"></th>` : ""}<th>${bi("الاسم", "Name")}</th><th>${bi("المرحلة", "Year")}</th><th>${bi("الشعبة", "Section")}</th><th>${bi("الدراسة", "Study")}</th><th>${bi("السنة الدراسية", "Academic year")}</th></tr></thead><tbody id="rg-rows"></tbody></table></div>`;
  const shown = () => rows.filter(r => (!F.q || (r.name + " " + r.em + " @" + r.handle).toLowerCase().includes(F.q)) && (!F.stage || r.stage === F.stage)
    && (!F.section || r.section === F.section) && (!F.shift || r.shift === F.shift) && (!F.ay || r.ay === F.ay) && (!F.gap || gap(r)));
  const cell = (r, k) => r[k] ? `${esc(r[k])}${r.own[k] === false ? ` <small title="${tx("من سجل الاعتماد، لا من صفحة الطالب", "From the approval record, not the student's page")}" style="opacity:.55">•</small>` : ""}` : `<span style="color:#d32f2f">—</span>`;
  const draw = () => { const L = shown();
    $("rg-n").textContent = `(${L.length} / ${rows.length} · ${tx("ناقص", "incomplete")}: ${rows.filter(gap).length})`;
    $("rg-rows").innerHTML = L.map(r => `<tr>${own ? `<td><input type="checkbox" data-rg="${esc(r.em)}" style="width:auto"${SEL.has(r.em) ? " checked" : ""}></td>` : ""}
      <td><b>${esc(r.name || r.em)}</b>${r.handle ? ` <small dir="ltr" style="opacity:.7">@${esc(r.handle)}</small>` : ""}<br><small dir="ltr" style="opacity:.65">${esc(r.em)}</small></td>
      <td>${cell(r, "stage")}</td><td>${cell(r, "section")}</td><td>${cell(r, "shift")}</td><td>${r.ay ? esc(r.ay) : "—"}</td></tr>`).join("")
      || `<tr><td colspan="6" class="note">${bi("لا يوجد طلاب بهذه الشروط.", "No students match.")}</td></tr>`;
    if (own) { $("rg-sn").textContent = SEL.size; $("rg-rows").querySelectorAll("[data-rg]").forEach(c => c.onchange = () => { c.checked ? SEL.add(c.dataset.rg) : SEL.delete(c.dataset.rg); $("rg-sn").textContent = SEL.size; }); }
  };
  $("rg-q").oninput = e => { F.q = e.target.value.trim().toLowerCase(); draw(); };
  [["rg-st", "stage"], ["rg-sc", "section"], ["rg-sh", "shift"], ["rg-ay", "ay"]].forEach(([id, k]) => $(id).onchange = e => { F[k] = e.target.value; draw(); });
  $("rg-gap").onchange = e => { F.gap = e.target.checked; draw(); };
  // the list as it is filtered now, as a sheet that opens in Excel (Arabic kept)
  $("rg-csv").onclick = () => { const L = shown(), H = [["الاسم", "Name"], ["اسم المستخدم", "Username"], ["البريد", "Email"], ["المرحلة", "Year"], ["الشعبة", "Section"], ["الدراسة", "Study"], ["السنة الدراسية", "Academic year"], ["الجامعة", "University"], ["القسم", "Department"], ["الرقم الجامعي", "Student no."]];
    X.csv([H.map(h => tx(h[0], h[1])), ...L.map(r => [r.name, r.handle ? "@" + r.handle : "", r.em, r.stage, r.section, r.shift, r.ay, r.a.univ || "", r.a.dept || "", r.a.sno || ""])],
      `students-${[F.ay, F.stage, F.section, F.shift].filter(Boolean).join("-") || "all"}.csv`.replace(/\s+/g, "_")); };
  if (own) {
    $("rg-all").onchange = e => { shown().forEach(r => e.target.checked ? SEL.add(r.em) : SEL.delete(r.em)); draw(); };
    $("rb-go").onclick = async () => {
      const ch = {}; [["rb-st", "stage"], ["rb-sc", "section"], ["rb-sh", "shift"], ["rb-ay", "ay"]].forEach(([id, k]) => { if ($(id).value) ch[k] = $(id).value; });
      const m = $("rg-m"); m.hidden = false;
      if (!SEL.size || !Object.keys(ch).length) { m.className = "msg err"; m.innerHTML = bi("حدّد طلاباً واختر قيمة واحدة على الأقل.", "Tick students and choose at least one value."); return; }
      if (!confirm(ar() ? `تطبيق على ${SEL.size} طالباً؟` : `Apply to ${SEL.size} students?`)) return;
      const b = $("rb-go"); b.disabled = true;
      try { const ids = [...SEL];
        for (let i = 0; i < ids.length; i += 400) { const w = T.db.batch(); ids.slice(i, i + 400).forEach(em => w.update(T.db.collection("approved").doc(em), ch)); await w.commit(); }
        rows.forEach(r => { if (SEL.has(r.em)) Object.entries(ch).forEach(([k, v]) => { if (k === "ay" || !r.own[k]) { r[k] = v; r.a[k] = v; } }); });
        const kept = ids.filter(em => { const r = rows.find(x => x.em === em); return r && Object.keys(ch).some(k => k !== "ay" && r.own[k] && r[k] !== ch[k]); }).length;
        m.className = "msg ok"; m.innerHTML = bi(`✅ حُفظ لـ ${ids.length} طالباً.`, `✅ Saved for ${ids.length} students.`) + (kept ? " " + bi(`${kept} منهم كتبوا قيمة أخرى في صفحتهم، فتبقى قيمتهم هي المعروضة.`, `${kept} of them wrote another value on their page, which stays the one shown.`) : "");
        SEL.clear(); PICKERS = null; draw();
      } catch (e) { m.className = "msg err"; m.innerHTML = esc(e.code || String(e)); }
      b.disabled = false;
    };
  }
  draw();
}
function staffUI() {
  const say = (id, h, ok) => { const m = $(id); m.hidden = false; m.className = ok ? "msg ok" : "msg err"; m.innerHTML = h; };
  const count = () => (T.role === "owner" ? T.db.collection("approved") : T.db.collection("approved").where("by", "==", lowE(T.user.email))).get().then(q => $("ap-n").textContent = q.size).catch(() => $("ap-n").textContent = "?");
  count(); apRegister();
  const IB = {s: null, t: null};
  const ibTotal = () => { const n = (IB.s || 0) + (T.role === "owner" ? (IB.t || 0) + (window.MHKPhN || 0) : 0), b = $("ib-n");
    b.textContent = (IB.s === null || (T.role === "owner" && IB.t === null)) ? "…" : n; b.style.background = n ? "#b3261e" : "#1f7a5a"; };
  // with automatic acceptance on: why this one still waits for the developer
  const vWhy = (k, r, id) => { const V = window.MHKVerify; if (T.role !== "owner" || !V || !V.on(k) || r.to) return ""; const w = V.why(k, r, id);
    return w.length ? `<div style="color:#c2571a;font-size:.9em;margin-top:4px">⚠️ ${bi("لم يُقبل آلياً: ", "Not accepted automatically: ")}${bi(w.map(x => x[0]).join("، "), w.map(x => x[1]).join(", "))}</div>` : ""; };
  addEventListener("mhk-phn", ibTotal);   // the number checks count too (exam/teacher-ui.js)
  const drawSR = async () => {
    try { const me = lowE(T.user.email), q = T.role === "owner" ? await T.db.collection("studentRequests").where("status", "==", "pending").get()
        : await T.db.collection("studentRequests").where("to", "==", me).where("status", "==", "pending").get();
      IB.s = q.size; $("ib-sn").textContent = q.size; ibTotal();
      $("sr-rows").innerHTML = q.empty ? `<p style="opacity:.7">${bi("لا توجد طلبات جديدة.", "No new requests.")}</p>` : q.docs.map(d => { const r = d.data();
        return `<div class="card" style="margin:8px 0;padding:10px"><b>${esc(r.name || "")}</b> · ${esc([r.univ, r.college, r.dept, r.stage].filter(Boolean).join(" · "))}${r.at && r.at.toDate ? ` <small style="opacity:.65">· ${esc(r.at.toDate().toLocaleDateString(ar() ? "ar-IQ" : "en-GB"))}</small>` : ""}
          <div style="font-size:.9em;opacity:.8">${SRF.slice(5).map(([k, a, e]) => r[k] ? `${bi(a, e)}: ${esc(r[k])}` : "").filter(Boolean).join(" · ")} <span dir="ltr">${esc(d.id)}</span>${T.role === "owner" && r.to ? ` · ${bi("مُرسَل إلى الأستاذ:", "To teacher:")} <span dir="ltr">${esc(r.to)}</span>` : ""}</div>${vWhy("stu", r, d.id)}
          <div class="row" style="margin-top:6px"><button class="btn" type="button" data-sacc="${esc(d.id)}">${bi("قبول", "Accept")}</button><button class="btn ghost" type="button" data-srej="${esc(d.id)}">${bi("رفض", "Reject")}</button></div></div>`; }).join("");
      $("sr-rows").querySelectorAll("[data-sacc]").forEach(b => b.onclick = async () => { const id = b.dataset.sacc, r = q.docs.find(d => d.id === id).data(), prof = {};
        SRF.forEach(([k]) => { if (r[k]) prof[k] = r[k]; });
        try { await T.db.collection("approved").doc(id).set({...prof, ay: prof.ay || X.acadYear(), by: lowE(T.user.email), at: firebase.firestore.FieldValue.serverTimestamp()}); X.roleCard(T.db, id, "stu");
          await T.db.collection("studentRequests").doc(id).update({status: "approved"}); drawSR(); count(); } catch (e) { alert(e.code || e); } });
      $("sr-rows").querySelectorAll("[data-srej]").forEach(b => b.onclick = async () => { if (!confirm(ar() ? "رفض هذا الطلب؟" : "Reject this request?")) return;
        await T.db.collection("studentRequests").doc(b.dataset.srej).update({status: "rejected"}); drawSR(); });
    } catch (e) { $("sr-rows").innerHTML = esc(e.code || String(e)); }
  };
  drawSR();
  $("ib-ref").onclick = () => { drawSR(); if (T.role === "owner") drawReq(); };
  document.querySelectorAll("[data-goib]").forEach(a => a.onclick = e => { e.preventDefault(); $("c-inbox").scrollIntoView({behavior: "smooth", block: "start"}); });
  if (/requests/.test(location.hash)) setTimeout(() => $("c-inbox").scrollIntoView({behavior: "smooth", block: "start"}), 300);
  if (T.role !== "owner") return;
  const approve = async list => {
    let n = 0;
    for (let i = 0; i < list.length; i += 400) { const b = T.db.batch(); list.slice(i, i + 400).forEach(e => { b.set(T.db.collection("approved").doc(e.em), {name: e.nm || "", by: lowE(T.user.email), at: firebase.firestore.FieldValue.serverTimestamp()}); n++; }); await b.commit(); }
    for (const e of list) { await X.roleCard(T.db, e.em, "stu"); await closeReqs(e.em, "stu"); }
    return n;
  };
  $("ap-add").onclick = async () => {
    const list = [...new Set($("ap-list").value.split(/[\s,;]+/).map(lowE).filter(e => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)))].map(em => ({em}));
    if (!list.length) return say("ap-msg", bi("لم أجد بريداً صحيحاً.", "No valid email found."));
    try { const n = await approve(list); $("ap-list").value = ""; say("ap-msg", bi(`اعتُمد ${n} بريداً.`, `${n} approved.`), true); count(); } catch (e) { say("ap-msg", esc(e.code || String(e))); }
  };
  $("ap-sync").onclick = async () => {
    const su = await X.siteUser;
    if (!su || !X.isAdmin(su)) return say("ap-msg", bi("سجّل الدخول في التطبيق بحسابك (حساب المطور) أولاً، ثم أعد المحاولة.", "Sign in to the app with the developer account first."));
    try { const us = await firebase.firestore().collection("users").get(); const list = [];
      us.forEach(d => { const x = d.data(), em = lowE(x.email); if (em && !X.ADMINS.includes(em)) list.push({em, nm: x.name || ""}); });
      const n = await approve(list); say("ap-msg", bi(`اعتُمد ${n} طالباً من التطبيق.`, `${n} app students approved.`), true); count();
    } catch (e) { say("ap-msg", esc(e.code || String(e))); }
  };
  const drawStaff = async () => {
    $("st-banks").innerHTML = Object.keys(T.banks).map(id => `<label><input type="checkbox" value="${esc(id)}"> ${esc(ar() ? T.banks[id].title.ar : T.banks[id].title.en)} <small dir="ltr">${esc(id)}</small></label>`).join("") || bi("لا توجد بنوك بعد.", "No banks yet.");
    try { const q = await T.db.collection("teachers").get();
      $("st-rows").innerHTML = q.empty ? `<tr><td>${bi("لا يوجد أساتذة غيرك بعد.", "No other teachers yet.")}</td></tr>` : q.docs.map(d => { const t = d.data();
        return `<tr><td><b>${esc(t.title || "")} ${esc(t.name || "")}</b><br><small>${esc([t.inst, t.dept, t.spec].filter(Boolean).join(" · "))}</small><br><small dir="ltr">${esc(d.id)}</small></td><td>${(t.banks || []).map(esc).join("، ")}</td><td><button class="btn ghost" type="button" data-ed="${esc(d.id)}" style="min-height:32px;padding:4px 10px">✏️</button> <button class="btn ghost" type="button" data-rm="${esc(d.id)}" style="min-height:32px;padding:4px 10px">🗑️</button></td></tr>`; }).join("");
      $("st-rows").querySelectorAll("[data-ed]").forEach(b => b.onclick = () => { const t = q.docs.find(d => d.id === b.dataset.ed).data(); $("st-em").value = b.dataset.ed; $("st-nm").value = t.name || ""; $("st-banks").querySelectorAll("input").forEach(i => i.checked = (t.banks || []).includes(i.value)); });
      $("st-rows").querySelectorAll("[data-rm]").forEach(b => b.onclick = async () => { if (!confirm((ar() ? "إزالة صلاحية الأستاذ عن " : "Remove teacher access for ") + b.dataset.rm + "?")) return; await T.db.collection("teachers").doc(b.dataset.rm).delete(); await T.db.collection("teacherDir").doc(b.dataset.rm).delete().catch(() => {}); X.roleCard(T.db, b.dataset.rm, "sub"); drawStaff(); $("us-load").click(); });
    } catch (e) { $("st-rows").innerHTML = `<tr><td>${esc(e.code || String(e))}</td></tr>`; }
  };
  const drawReq = async () => {
    try { const q = await T.db.collection("teacherRequests").get(); const pend = q.docs.filter(d => d.data().status === "pending"), rej = q.docs.filter(d => d.data().status === "rejected");
      IB.t = pend.length; $("ib-tn").textContent = pend.length; ibTotal();
      const card = d => { const r = d.data();
        return `<details class="card" style="margin:8px 0;padding:10px"><summary>${wantOf(r).icon} ${bi(`طلب صفة «${wantOf(r).ar}»`, `asks to be: ${wantOf(r).en}`)} · <b>${esc(r.title || "")} ${esc(r.name || "")}</b> · ${esc(r.inst || "")} · ${esc(r.examSubj || r.dept || "")} ${r.status === "rejected" ? bi("(مرفوض)", "(rejected)") : ""}</summary>
          <div style="margin-top:8px">${RQ.map(([k, a, e]) => r[k] ? `<div><span style="opacity:.7">${bi(a, e)}:</span> ${esc(r[k]).replace(/\n/g, "<br>")}</div>` : "").join("")}<div dir="ltr">${esc(d.id)}</div></div>${r.status === "pending" ? vWhy("tch", r, d.id) : ""}
          <div class="row" style="margin-top:8px">${wantOf(r).k === "tch" ? `<button class="btn" type="button" data-acc="${esc(d.id)}">${bi("قبول ← اختر بنوكه", "Accept → choose banks")}</button>` : `<button class="btn" type="button" data-app="${esc(d.id)}">${bi(`قبول ← تعيينه «${wantOf(r).ar}»`, `Accept → appoint as ${wantOf(r).en}`)}</button>`}${r.status === "rejected" ? "" : `<button class="btn ghost" type="button" data-rej="${esc(d.id)}">${bi("رفض", "Reject")}</button>`}</div></details>`; };
      $("rq-rows").innerHTML = pend.length ? pend.map(card).join("") : `<p style="opacity:.7">${bi("لا توجد طلبات جديدة.", "No new requests.")}</p>`;
      $("rq-old").hidden = !rej.length; $("ib-rn").textContent = rej.length; $("rq-rej").innerHTML = rej.map(card).join("");
      $("ib-tch").querySelectorAll("[data-acc]").forEach(b => b.onclick = () => { const r = q.docs.find(d => d.id === b.dataset.acc).data(); $("st-em").value = b.dataset.acc; $("st-nm").value = r.name || ""; $("st-em").scrollIntoView({behavior: "smooth", block: "center"}); $("st-em").focus({preventScroll: true}); say("st-msg", bi("اختر بنوك مواده ثم اضغط «إضافة أو تحديث الأستاذ».", "Choose the banks, then press Add or update."), true); });
      // coordinator or head: the appointment form opens filled from the request (exam/roles-admin.js), and closes it once saved
      $("ib-tch").querySelectorAll("[data-app]").forEach(b => b.onclick = () => { const r = q.docs.find(d => d.id === b.dataset.app).data(); if (window.MHKCrd) MHKCrd.open(b.dataset.app, r.want, r); });
      $("ib-tch").querySelectorAll("[data-rej]").forEach(b => b.onclick = async () => { if (!confirm(ar() ? "رفض هذا الطلب؟" : "Reject this request?")) return; await T.db.collection("teacherRequests").doc(b.dataset.rej).update({status: "rejected"}); drawReq(); });
    } catch (e) { $("rq-rows").innerHTML = esc(e.code || String(e)); }
  };
  drawReq(); addEventListener("mhk-req", drawReq);   // an appointment closed a request (exam/roles-admin.js)
  $("st-add").onclick = async () => {
    const em = lowE($("st-em").value), banks = [...$("st-banks").querySelectorAll("input:checked")].map(i => i.value);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return say("st-msg", bi("اكتب بريد الأستاذ.", "Type the teacher's email."));
    if (!banks.length) return say("st-msg", bi("اختر بنكاً واحداً على الأقل.", "Choose at least one bank."));
    try { let prof = {}; try { const r = await T.db.collection("teacherRequests").doc(em).get(); if (r.exists) { const x = r.data(); RQ.forEach(([k]) => { if (x[k]) prof[k] = x[k]; }); } } catch (e) {}
      const tdoc = {...prof, name: $("st-nm").value.trim().slice(0, 60) || prof.name || "", banks, by: lowE(T.user.email), at: firebase.firestore.FieldValue.serverTimestamp()};
      await T.db.collection("teachers").doc(em).set(tdoc); await T.db.collection("teacherDir").doc(em).set(dirOf(em, tdoc)); X.roleCard(T.db, em, "tch");
      await closeReqs(em, "tch"); drawReq(); $("us-load").click();
      say("st-msg", bi(`صار ${esc(em)} أستاذاً لهذه البنوك. يدخل لوحة الأستاذ بهذا البريد.`, `${esc(em)} is now a teacher for these banks.`), true); $("st-em").value = ""; $("st-nm").value = ""; drawStaff();
    } catch (e) { say("st-msg", esc(e.code || String(e))); }
  };
  drawStaff();
}

// ---------- which simulators are paid (owner only; saved in the portal project: config/sims) ----------
const SIMS = [["vlab/antenna", "مختبر الهوائيات", "/vlab/antenna/"], ["vlab/comm", "مختبر الاتصالات الافتراضي", "/vlab/comm/"], ["vlab/del003", "محاكي لوحة DEL 003", "/vlab/del003/"], ["vlab/drive", "مختبر القيادة الإلكترونية وإلكترونيات القدرة", "/vlab/drive/"], ["vlab/earth", "مختبر التأريض وفحص المنظومات", "/vlab/earth/"], ["vlab/emag", "مختبر الكهرومغناطيسية والفيض المغناطيسي", "/vlab/emag/"], ["vlab/fund", "مختبر القياسات الافتراضي", "/vlab/fund/"], ["vlab/gen", "مختبر المولدات والتحويل والتزامن", "/vlab/gen/"], ["vlab/machines", "مختبر المكائن الافتراضي", "/vlab/machines/"], ["vlab/modbus", "مختبر الشبكات الصناعية Modbus وRS-485", "/vlab/modbus/"], ["vlab/motor", "مختبر لوحات تشغيل المحركات", "/vlab/motor/"], ["vlab/net", "مختبر الشبكات الافتراضي", "/vlab/net/"], ["vlab/power", "مختبر منظومات القدرة والحماية", "/vlab/power/"], ["vlab/scope", "مختبر راسم الإشارة ومولد الإشارات", "/vlab/scope/"], ["vlab/solar", "مختبر منظومات الطاقة الشمسية والخزن", "/vlab/solar/"], ["vlab/xfmr", "مختبر فحص المحولات والمكائن", "/vlab/xfmr/"], ["sim/advanced", "محاكاة السيطرة والاتصالات وPLC", "/sim/advanced.html"], ["sim/capacitor", "محاكي شحن وتفريغ المتسعة", "/sim/capacitor.html"], ["sim/circuit", "محاكي دوائر التوالي والتوازي", "/sim/circuit.html"], ["sim/engineer", "حاسبات المهندس العملية", "/sim/engineer.html"], ["sim/gates", "محاكي البوابات المنطقية وجداول الحقيقة", "/sim/gates.html"], ["sim/kmap", "خرائط كارنو التفاعلية", "/sim/kmap.html"], ["sim/laws", "حاسبات قوانين الكهرباء", "/sim/laws.html"], ["sim/opamp", "محاكي مكبر العمليات", "/sim/opamp.html"], ["sim/rectifier", "محاكي المقوّم ومتسعة التنعيم", "/sim/rectifier.html"], ["sim/resistor", "حاسبة الترميز اللوني للمقاومات", "/sim/resistor.html"], ["sim/units", "محوّل الوحدات الهندسية", "/sim/units.html"]];
// panels inside a page that can be charged on their own
SIMS.splice(SIMS.findIndex(x => x[0] === "vlab/machines") + 1, 0, ["vlab/machines:nv7012", "مختبر المكائن ← لوحة NV7012 (التشغيل المتوازي للمحولات)", "/vlab/machines/?t=nv7012"]);
async function simsUI() {
  const say = (h, ok) => { const m = $("sm-msg"); m.hidden = false; m.className = ok ? "msg ok" : "msg err"; m.innerHTML = h; };
  let paid = [], trial = {};
  try { const c = await firebase.firestore().collection("config").doc("sims").get(); if (c.exists) { paid = c.data().paid || []; trial = c.data().trial || {}; } } catch (e) {}
  const mode = k => paid.includes(k) ? "paid" : trial[k] ? "trial" : "free";
  $("sm-rows").style.display = "block";
  $("sm-rows").innerHTML = `<table class="tbl"><tbody>${SIMS.map(([k, t, href]) => `<tr><td><a href="${esc(href)}" target="_blank" rel="noopener">${esc(t)}</a></td>
    <td><select data-k="${esc(k)}"><option value="free"${mode(k) === "free" ? " selected" : ""}>${tx("مجانية", "Free")}</option><option value="paid"${mode(k) === "paid" ? " selected" : ""}>${tx("بالرصيد", "Credit")}</option><option value="trial"${mode(k) === "trial" ? " selected" : ""}>${tx("ساعات مجانية ثم رصيد", "Free hours, then credit")}</option></select>
    <input type="number" min="1" max="500" step="1" data-h="${esc(k)}" value="${trial[k] || 10}" style="width:70px${mode(k) === "trial" ? "" : ";display:none"}"> <small data-hl="${esc(k)}"${mode(k) === "trial" ? "" : " hidden"}>${bi("ساعة", "h")}</small></td></tr>`).join("")}</tbody></table>`;
  $("sm-rows").querySelectorAll("select[data-k]").forEach(s => s.onchange = () => { const k = s.dataset.k, on = s.value === "trial";
    $("sm-rows").querySelector(`[data-h="${k}"]`).style.display = on ? "" : "none"; $("sm-rows").querySelector(`[data-hl="${k}"]`).hidden = !on; });
  $("sm-save").onclick = async () => {
    const su = await X.siteUser; if (!su || !X.isAdmin(su)) return say(bi("سجّل الدخول في التطبيق بحساب المطور أولاً.", "Sign in to the app with the developer account first."));
    const P = [], Tr = {};
    $("sm-rows").querySelectorAll("select[data-k]").forEach(s => { const k = s.dataset.k; if (s.value === "paid") P.push(k); if (s.value === "trial") Tr[k] = Math.max(1, +$("sm-rows").querySelector(`[data-h="${k}"]`).value || 10); });
    try { await firebase.firestore().collection("config").doc("sims").set({paid: P, trial: Tr, price: 1, by: lowE(T.user.email), at: firebase.firestore.FieldValue.serverTimestamp()}, {mergeFields: ["paid", "trial", "price", "by", "at"]});
      paid = P; trial = Tr;
      say(bi(`حُفظت: ${P.length} مدفوعة، و${Object.keys(Tr).length} بساعات مجانية، والباقي مجاني.`, `Saved: ${P.length} paid, ${Object.keys(Tr).length} with free hours, the rest free.`), true); } catch (e) { say(esc(e.code || String(e))); }
  };
}

// ---------- sign-up QR codes (owner and teachers; joinCodes/{code}) ----------
// Whoever scans one while signed in becomes an approved student at once (approved/{email} with by = the code's maker).
const joinUrl = c => location.origin + "/account.html?join=" + c;
function joinQrUI() {
  $("c-qr").hidden = false;
  const me = lowE(T.user.email), col = T.db.collection("joinCodes");
  const mk = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), v => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[v % 32]).join("");
  const say = (h, ok) => { const m = $("qr-msg"); m.hidden = false; m.className = ok ? "msg ok" : "msg err"; m.innerHTML = h; };
  const show = (id, x) => {   // big QR on the screen, for the class projector or to print
    const ov = document.createElement("div");
    ov.style.cssText = "position:fixed;inset:0;z-index:9999;background:#fff;color:#10202a;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:16px;text-align:center";
    ov.innerHTML = `<h2 style="margin:0;font-size:clamp(20px,3.5vw,34px)">📷 ${bi("امسح الباركود لتسجّل طالباً", "Scan to sign up as a student")}</h2>
      <p style="margin:0;font-size:clamp(16px,2.4vw,24px)"><b>${esc(x.label || "")}</b>${x.stage ? " · " + bi("المرحلة", "Year") + " " + esc(x.stage) : ""}</p>
      <div style="width:min(70vh,86vw);max-width:620px">${X.qr(joinUrl(id), 8)}</div>
      <p style="margin:0" dir="ltr"><b style="font-family:monospace;font-size:clamp(18px,3vw,30px);letter-spacing:3px">${esc(id)}</b></p>
      <p style="margin:0;opacity:.75">${bi("افتح كاميرا الهاتف أو زر «📷 مسح الباركود» في صفحة «صفحتي»، وسجّل الدخول بحسابك.", "Use the phone camera or the “📷 Scan” button on “My profile”, and sign in.")}</p>
      <div class="row" style="justify-content:center">${X.dlBtn("btn")}<button class="btn" type="button" data-p>🖨️ ${bi("طباعة", "Print")}</button><button class="btn ghost" type="button" data-x style="color:#10202a">✖ ${bi("إغلاق", "Close")}</button></div>`;
    ov.querySelector("svg").style.cssText = "width:100%;height:auto";
    ov.querySelector("[data-x]").onclick = () => ov.remove(); ov.querySelector("[data-p]").onclick = () => print();
    ov.querySelector("[data-qrdl]").onclick = () => X.qrPng(joinUrl(id), x.label || (ar() ? "تسجيل طالب" : "Student sign-up"), id, "qr-" + (x.label || id));
    document.body.appendChild(ov);
  };
  const draw = async () => {
    try {
      const q = await (T.role === "owner" ? col : col.where("by", "==", me)).get();
      const rows = q.docs.map(d => ({id: d.id, ...d.data()})).sort((a, b) => ((b.at && b.at.toMillis()) || 0) - ((a.at && a.at.toMillis()) || 0));
      if (!rows.length) { $("qr-rows").innerHTML = `<p style="opacity:.7">${bi("لا توجد باركودات بعد.", "No QR codes yet.")}</p>`; return; }
      $("qr-rows").innerHTML = rows.map(x => { const until = x.until ? x.until.toMillis() : 0, live = x.active && until > Date.now() && (x.used || 0) < x.max;
        return `<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin:8px 0;padding:10px;border:1px solid rgba(127,127,127,.3);border-radius:12px${live ? "" : ";opacity:.65"}">
          <div style="width:74px;flex:none;background:#fff;border-radius:6px">${X.qr(joinUrl(x.id), 2)}</div>
          <div style="flex:1 1 220px"><b>${esc(x.label || "")}</b>${x.stage ? ` · ${esc(x.stage)}` : ""} ${live ? `<span class="tag" style="background:#1f7a5a;color:#fff">${bi("فعّال", "Active")}</span>` : `<span class="tag">${bi(x.active ? (until <= Date.now() ? "منتهي" : "اكتمل العدد") : "موقوف", x.active ? (until <= Date.now() ? "Expired" : "Full") : "Stopped")}</span>`}
            <div style="font-size:.9em;opacity:.85">${bi("سجّل به", "Used by")} <b>${x.used || 0}</b> ${bi("من", "of")} ${x.max} · ${bi("حتى", "until")} ${until ? fmtDate(until) : "—"}${T.role === "owner" && x.by !== me ? ` · <span dir="ltr">${esc(x.by)}</span>` : ""} · <span dir="ltr" style="font-family:monospace">${esc(x.id)}</span></div></div>
          <div class="row" style="gap:6px;flex-wrap:wrap">
            <button class="btn" type="button" data-show="${esc(x.id)}">🔳 ${bi("عرض كبير", "Show")}</button>
            <button class="btn ghost" type="button" data-cp="${esc(x.id)}">📋 ${bi("نسخ الرابط", "Copy link")}</button>
            <button class="btn ghost" type="button" data-dl="${esc(x.id)}">⬇️ ${bi("تنزيل الباركود", "Download QR")}</button>
            <button class="btn ghost" type="button" data-tog="${esc(x.id)}">${x.active ? "⏸ " + bi("إيقاف", "Stop") : "▶ " + bi("تفعيل", "Resume")}</button>
            <button class="btn ghost" type="button" data-more="${esc(x.id)}">➕ ${bi("أسبوع آخر", "1 more week")}</button>
            <button class="btn ghost" type="button" data-del="${esc(x.id)}">🗑️</button></div></div>`; }).join("");
      const R = Object.fromEntries(rows.map(x => [x.id, x])), box = $("qr-rows");
      box.querySelectorAll("[data-show]").forEach(b => b.onclick = () => show(b.dataset.show, R[b.dataset.show]));
      box.querySelectorAll("[data-dl]").forEach(b => b.onclick = () => { const x = R[b.dataset.dl]; X.qrPng(joinUrl(x.id), x.label || (ar() ? "تسجيل طالب" : "Student sign-up"), x.id, "qr-" + (x.label || x.id)); });
      box.querySelectorAll("[data-cp]").forEach(b => b.onclick = () => navigator.clipboard.writeText(joinUrl(b.dataset.cp)).then(() => { b.innerHTML = "✅"; }));
      box.querySelectorAll("[data-tog]").forEach(b => b.onclick = async () => { try { await col.doc(b.dataset.tog).update({active: !R[b.dataset.tog].active}); draw(); } catch (e) { say(esc(e.code || String(e))); } });
      box.querySelectorAll("[data-more]").forEach(b => b.onclick = async () => { const x = R[b.dataset.more], base = Math.max(Date.now(), x.until ? x.until.toMillis() : 0);
        try { await col.doc(x.id).update({until: firebase.firestore.Timestamp.fromMillis(base + 7 * 864e5), active: true}); draw(); } catch (e) { say(esc(e.code || String(e))); } });
      box.querySelectorAll("[data-del]").forEach(b => b.onclick = async () => { if (!confirm(ar() ? "حذف هذا الباركود؟ الطلاب الذين سجّلوا به يبقون موثّقين." : "Delete this QR? Students who joined with it stay approved.")) return;
        try { await col.doc(b.dataset.del).delete(); draw(); } catch (e) { say(esc(e.code || String(e))); } });
    } catch (e) { $("qr-rows").innerHTML = esc(e.code || String(e)) + (e.code === "permission-denied" ? " — " + bi("قواعد Firestore الجديدة لم تُنشر بعد.", "The new Firestore rules are not published yet.") : ""); }
  };
  $("qr-f").onsubmit = async e => { e.preventDefault();
    const label = $("qr-label").value.trim().slice(0, 80), max = Math.min(500, Math.max(1, Math.round(+$("qr-max").value || 60))), days = Math.min(365, Math.max(1, Math.round(+$("qr-days").value || 7)));
    if (!label) return;
    const id = mk(), x = {label, stage: $("qr-stage").value, max, used: 0, active: true, by: me, byName: T.tname || me,
      until: firebase.firestore.Timestamp.fromMillis(Date.now() + days * 864e5), at: firebase.firestore.FieldValue.serverTimestamp()};
    try { await col.doc(id).set(x); $("qr-label").value = ""; say(bi("✅ أُنشئ الباركود. اضغط «عرض كبير» لتعرضه على الطلاب.", "✅ QR created. Press “Show” to put it on screen."), true); await draw(); show(id, x); }
    catch (er) { say(esc(er.code || String(er)) + (er.code === "permission-denied" ? " — " + bi("قواعد Firestore الجديدة لم تُنشر بعد.", "The new Firestore rules are not published yet.") : "")); }
  };
  draw();
}

// ---------- activation codes (owner only; portal project: vouchers/{code}) ----------
const perUsd = () => (SN() && SN().CREDIT) || 60;
// ---------- requests to buy units and use them in a simulator (creditReqs/{email}): checked and answered here only ----------
function creditReqsUI() {
  const fs = firebase.firestore(), FV = firebase.firestore.FieldValue, say = (h, ok) => { const m = $("cq-msg"); m.hidden = false; m.className = ok ? "msg ok" : "msg err"; m.innerHTML = h; };
  const simN = id => { const s = SN().simNames().find(x => x[0] === id); return s ? bi(s[2], s[3]) : esc(id); };
  $("py-open").onchange = async () => { const c = $("py-open"); try { await fs.collection("config").doc("pay").set({open: !c.checked}, {merge: true}); say(c.checked ? bi("موافقة المطور مطلوبة لكل محاكاة.", "Each simulator needs your approval.") : bi("أُلغيت الموافقة: من عنده رصيد يفتح أي محاكاة. تأكيد وصول المبلغ يبقى عليك.", "Approval lifted: any credit opens any simulator. Confirming payments stays with you."), true); } catch (e) { c.checked = !c.checked; say(esc(e.code || String(e))); } };
  const old = async () => { try { const q = await fs.collection("creditReqs").orderBy("done", "desc").limit(30).get();
    $("cq-old").innerHTML = q.docs.map((d, i) => { const r = d.data(); return `<div style="margin:6px 0">${i + 1}. ${r.status === "ok" ? "✅" : "❌"} <b>${esc(r.name)}</b> <span dir="ltr">${esc(r.email)}</span> · ${r.status === "ok" ? bi(`${r.units || 0} وحدة`, `${r.units || 0} units`) : esc(r.note || "")} · ${(r.sims || []).map(simN).join("، ")} · ${fmtDate(r.done.toMillis())}</div>`; }).join("") || `<p style="opacity:.7">${bi("لا يوجد بعد.", "None yet.")}</p>`; } catch (e) { $("cq-old").innerHTML = esc(e.code || String(e)); } };
  const answer = async (id, ok, usd) => {
    const ref = fs.collection("creditReqs").doc(id), cr = fs.collection("credits").doc(id), units = usd * perUsd(); let note = "";
    if (ok) { if (!confirm(ar() ? (usd ? `هل تأكدت في كي كارد من وصول ${usd}$؟\nستُضاف ${units} وحدة إلى ${id} وتُفتح له المحاكاة المطلوبة.` : `الموافقة لـ ${id} على المحاكاة المطلوبة دون إضافة وحدات؟`) : (usd ? `Did $${usd} arrive in Qi Card?\n${units} units go to ${id} and the simulator opens.` : `Approve the simulator for ${id} without adding units?`))) return; }
    else { note = prompt(ar() ? "سبب الرفض (يظهر لصاحب الطلب):" : "Reason (shown to the person):", ar() ? "لم يصل المبلغ." : "The payment has not arrived."); if (note === null) return; }
    try { await fs.runTransaction(async tx => { const r = await tx.get(ref); if (!r.exists || r.data().status !== "new") throw {code: ar() ? "تغيّر هذا الطلب أو أُجيب عنه." : "This request has changed or was answered."};
        const c = ok ? (await tx.get(cr)).data() || {} : {}, left = Math.max(0, (c.bought || 0) - (c.used || 0)) + units;   // told to the person with the answer
        if (ok) tx.set(cr, {bought: FV.increment(units), used: FV.increment(0), sims: FV.arrayUnion(...r.data().sims), by: lowE(T.user.email), at: FV.serverTimestamp(), ...(units ? {topAt: FV.serverTimestamp()} : {})}, {merge: true});
        tx.update(ref, ok ? {status: "ok", units, paid: usd, left, done: FV.serverTimestamp()} : {status: "no", note: note.slice(0, 200), done: FV.serverTimestamp()}); });
      say(ok ? bi(`تمت الموافقة: ${units} وحدة إلى ${esc(id)}، ووصله إشعار.`, `Approved: ${units} units to ${esc(id)}.`) : bi(`رُفض طلب ${esc(id)}.`, `Declined ${esc(id)}.`), true); old(); } catch (e) { say(esc(e.code || String(e))); } };
  fs.collection("creditReqs").where("status", "==", "new").onSnapshot(async q => {
    const C = {}; await Promise.all(q.docs.map(d => fs.collection("credits").doc(d.id).get().then(x => { C[d.id] = x.data() || {}; }).catch(() => { C[d.id] = {}; })));
    $("cq-n").textContent = q.size;
    $("cq-rows").innerHTML = q.docs.map((d, i) => { const r = d.data({serverTimestamps: "estimate"}), c = C[d.id];
      return `<div class="card" style="margin:10px 0"><b>${i + 1}. ${esc(r.name)}</b> · <span dir="ltr">${esc(r.email)}</span> · ${fmtDate(r.at.toMillis())}
        <p style="margin:6px 0">${r.usd ? bi(`يقول إنه دفع <b>${r.usd}$</b> مقابل <b>${r.usd * perUsd()}</b> وحدة.`, `Says they paid <b>$${r.usd}</b> for <b>${r.usd * perUsd()}</b> units.`) : bi("يطلب استخدام رصيده الحالي دون دفع جديد.", "Wants to use the credit they already have.")} ${bi("رصيده الآن:", "Credit now:")} <b>${Math.max(0, (c.bought || 0) - (c.used || 0))}</b></p>
        <p style="margin:6px 0">${bi("المحاكاة المطلوبة:", "Simulators:")} <b>${r.sims.map(simN).join("، ")}</b></p>${r.ref ? `<p style="margin:6px 0">${bi("بيانات التحويل:", "Transfer details:")} <b>${esc(r.ref)}</b></p>` : ""}
        <div class="row" style="flex-wrap:wrap;align-items:end"><label>${bi("المبلغ الذي وصل فعلاً", "Amount that arrived")}<select data-cu="${esc(d.id)}">${[...new Set([0, 1, 2, 3, 5, 10, r.usd])].sort((a, b) => a - b).map(v => `<option value="${v}"${v === r.usd ? " selected" : ""}>${v}$ · ${v * perUsd()}</option>`).join("")}</select></label>
        <button class="btn" type="button" data-cy="${esc(d.id)}">✅ ${bi("تأكيد الدفع والموافقة", "Confirm and approve")}</button><button class="btn ghost" type="button" data-cx="${esc(d.id)}">❌ ${bi("رفض", "Decline")}</button></div></div>`; }).join("") || `<p style="opacity:.7">${bi("لا توجد طلبات بانتظارك.", "No requests waiting.")}</p>`;
    const by = (a, id) => $("cq-rows").querySelector(`[data-${a}="${CSS.escape(id)}"]`);
    q.docs.forEach(d => { by("cy", d.id).onclick = () => answer(d.id, true, +by("cu", d.id).value); by("cx", d.id).onclick = () => answer(d.id, false, 0); });
  }, e => { $("cq-rows").innerHTML = esc(e.code || String(e)); });
  old();
}
async function vouchersUI() {
  // where the payer sends the money (config/pay): shown to everyone on the payment page
  const pay = firebase.firestore().collection("config").doc("pay"), pm = (h, ok) => { const m = $("py-msg"); m.hidden = false; m.className = ok ? "msg ok" : "msg err"; m.innerHTML = h; };
  pay.get().then(d => { const x = d.data() || {}; $("py-qi").value = x.qi || SN().PAY_QI; $("py-iqd").value = x.iqd || ""; $("py-open").checked = x.open !== true; }).catch(() => {});
  $("py-save").onclick = async () => { try { await pay.set({qi: $("py-qi").value.trim().slice(0, 60), iqd: Math.max(0, Math.round(+$("py-iqd").value || 0)), at: firebase.firestore.FieldValue.serverTimestamp()}, {merge: true}); pm(bi("حُفظت بيانات الدفع، وتظهر الآن في صفحة الدفع.", "Saved; the payment page shows it now."), true); } catch (e) { pm(esc(e.code || String(e))); } };
  const fs = firebase.firestore(), mk = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), v => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[v % 32]).join("");
  const draw = async () => {
    try { const q = await fs.collection("vouchers").orderBy("at", "desc").limit(200).get();
      const free = q.docs.filter(d => !d.data().usedBy), used = q.docs.filter(d => d.data().usedBy);
      $("vc-rows").innerHTML = `<p><b>${bi(`${free.length} كوداً جاهزاً`, `${free.length} unused`)}</b></p>` + free.map(d => `<div style="margin:4px 0"><b dir="ltr" style="font-family:monospace;font-size:1.1em;letter-spacing:2px">${esc(d.id)}</b> · ${d.data().units ? bi(`${d.data().units} وحدة (${d.data().usd}$)`, `${d.data().units} units ($${d.data().usd})`) : d.data().months + " " + bi("شهر", "mo")}
          <button class="btn ghost" type="button" data-cp="${esc(d.id)}" style="min-height:26px;padding:0 8px">📋 ${bi("نسخ", "Copy")}</button> <button class="btn ghost" type="button" data-vd="${esc(d.id)}" style="min-height:26px;padding:0 8px">🗑️</button></div>`).join("")
        + (used.length ? `<details><summary>${bi(`المستعملة (${used.length})`, `Used (${used.length})`)}</summary>${used.map(d => `<div><span dir="ltr" style="font-family:monospace">${esc(d.id)}</span> ← <span dir="ltr">${esc(d.data().usedBy)}</span>${d.data().usedAt ? " · " + fmtDate(d.data().usedAt.toMillis()) : ""}</div>`).join("")}</details>` : "");
      $("vc-rows").querySelectorAll("[data-cp]").forEach(b => b.onclick = () => { navigator.clipboard.writeText(b.dataset.cp).then(() => { b.innerHTML = "✅"; }); });
      $("vc-rows").querySelectorAll("[data-vd]").forEach(b => b.onclick = async () => { if (!confirm(ar() ? "حذف هذا الكود؟" : "Delete this code?")) return; await fs.collection("vouchers").doc(b.dataset.vd).delete(); draw(); });
    } catch (e) { $("vc-rows").innerHTML = esc(e.code || String(e)); }
  };
  $("vc-gen").onclick = async () => {
    const n = Math.min(50, Math.max(1, +$("vc-n").value || 1)), usd = +$("vc-m").value || 1, b = fs.batch();
    for (let i = 0; i < n; i++) b.set(fs.collection("vouchers").doc(mk()), {units: usd * perUsd(), usd, usedBy: null, by: lowE(T.user.email), at: firebase.firestore.FieldValue.serverTimestamp()});
    try { await b.commit(); draw(); } catch (e) { $("vc-rows").innerHTML = esc(e.code || String(e)); }
  };
  draw();
}

// ---------- every subscriber and their role (owner only) ----------
// online now (the app reports every 2 minutes while it is on screen) or how long ago they were last seen
const ONLINE_MS = 5 * 60e3, SN = () => window.SiteNav;
const agoText = ms => { const m = Math.max(1, Math.round((Date.now() - ms) / 60e3)), h = Math.round(m / 60), d = Math.round(m / 1440);
  return m < 60 ? bi(`منذ ${m} دقيقة`, `${m} min ago`) : h < 24 ? bi(`منذ ${h} ساعة`, `${h} h ago`) : d < 31 ? bi(`منذ ${d} يوم`, `${d} days ago`) : fmtDate(ms); };
const seenCell = ms => !ms ? `<span style="opacity:.6;white-space:nowrap">⚪ ${bi("لم يتصل", "Never")}</span>`
  : Date.now() - ms < ONLINE_MS ? `<span style="white-space:nowrap;color:#1f9d55;font-weight:700"><span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:#22c55e;box-shadow:0 0 0 3px rgba(34,197,94,.25);vertical-align:middle"></span> ${bi("متصل", "Online")}</span>`
  : `<span style="white-space:nowrap" title="${esc(fmtDate(ms))}"><span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:#9aa5ab;vertical-align:middle"></span> ${agoShort(ms)}</span>`;
const agoShort = ms => { const m = Math.max(1, Math.round((Date.now() - ms) / 60e3)), h = Math.round(m / 60), d = Math.round(m / 1440);
  return m < 60 ? bi(`${m} د`, `${m}m`) : h < 24 ? bi(`${h} س`, `${h}h`) : d < 31 ? bi(`${d} يوم`, `${d}d`) : fmtDate(ms).split(",")[0]; };
// open someone's profile page (account.html?u=@handle) in a new tab: by exam uid (class members) or by email (owner's list)
async function openProfile(uid, em) {
  const w = window.open("about:blank", "_blank");
  try {
    let p = null;
    if (uid) { const d = await T.db.collection("profiles").doc(uid).get(); p = d.exists ? {uid, ...d.data()} : null; }
    if (!p && em) { const q = await T.db.collection("profiles").where("email", "==", lowE(em)).limit(1).get(); p = q.empty ? null : {uid: q.docs[0].id, ...q.docs[0].data()}; }
    if (p) { const h = personLink(p.uid); if (w) w.location.href = h; else location.href = h; return; }   // by the account, not the @username: some have none
    if (w) w.close(); basicCard(em);
  } catch (e) { if (w) w.close(); alert(e.code || String(e)); }
}
// no profile yet (made the next time they open any page signed in): show what the app account already knows
function basicCard(em) {
  em = lowE(em || ""); const r = (T.urows || []).find(x => x.em === em) || {em, name: "", seen: 0, use: 0, role: "sub"};
  const RL = {own: bi("المطور", "Developer"), tch: bi("أستاذ", "Teacher"), stu: bi("طالب", "Student"), sub: bi("مستخدم", "User"), ban: bi("محظور", "Banned")};
  const sub = (T.subs || {})[em], lv = (r.role === "stu" || r.role === "tch") && SN() ? SN().levelBadge(r.role, r.score) : "";
  const old = $("mhk-basic"); if (old) old.remove();
  document.body.insertAdjacentHTML("beforeend", `<div id="mhk-basic" style="position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:16px">
  <div class="card" style="max-width:420px;width:100%;margin:0;position:relative">
    <button type="button" class="btn ghost" data-x style="position:absolute;top:8px;inset-inline-end:8px;min-height:30px;padding:0 10px">✕</button>
    <div style="display:flex;gap:12px;align-items:center"><span style="width:54px;height:54px;border-radius:50%;background:#0b4f6c;color:#fff;display:flex;align-items:center;justify-content:center;font-size:24px;font-weight:800">${esc((r.name || em)[0].toUpperCase())}</span>
      <div><h3 style="margin:0">${esc(r.name || em.split("@")[0])}</h3><div style="opacity:.75;direction:ltr;text-align:start">${esc(em)}</div></div></div>
    <table style="width:100%;margin-top:12px;border-collapse:collapse">
      <tr><td style="opacity:.7;padding:4px 0">${bi("الصفة", "Role")}</td><td><b>${RL[r.role] || r.role}</b> ${lv}</td></tr>
      <tr><td style="opacity:.7;padding:4px 0">${bi("الاتصال", "Online")}</td><td>${seenCell(r.seen)}</td></tr>
      <tr><td style="opacity:.7;padding:4px 0">${bi("وقت الاستعمال", "Time in app")}</td><td>${SN() ? SN().usageText(r.use) : r.use + " min"}</td></tr>
      <tr><td style="opacity:.7;padding:4px 0">${bi("الاشتراك", "Subscription")}</td><td>${sub > Date.now() ? bi("فعّال حتى ", "Active until ") + fmtDate(sub) : sub ? bi("منتهٍ", "Ended") : "—"}</td></tr></table>
    <p class="msg" style="margin:12px 0 0">${bi("لم تُنشأ صفحته الشخصية بعد. تُنشأ تلقائياً أول مرة يفتح فيها أي صفحة من الموقع أو التطبيق وهو مسجّل الدخول، وبعدها يفتح اسمه صفحته الكاملة.", "Their profile page does not exist yet. It is made automatically the next time they open any page while signed in.")}</p>
  </div></div>`);
  const m = $("mhk-basic"); m.onclick = e => { if (e.target === m || e.target.closest("[data-x]")) m.remove(); };
}
function usersUI() {
  const say = (h, ok) => { const m = $("us-msg"); m.hidden = false; m.className = ok ? "msg ok" : "msg err"; m.innerHTML = h; };
  let rows = [];
  const ROLE = {sub: ["مستخدم", "User"], stu: ["طالب", "Student"], tch: ["أستاذ", "Teacher"], crd: ["مقرر القسم", "Coordinator"], head: ["رئيس القسم", "Head of department"], ban: ["محظور", "Banned"]};
  const load = async () => {
    const su = await X.siteUser;
    if (!su || !X.isAdmin(su)) { $("us-rows").innerHTML = `<tr><td colspan="4">${bi("سجّل الدخول في التطبيق بحساب المطور ليظهر المستخدمون.", "Sign in to the app with the developer account to list subscribers.")}</td></tr>`; return; }
    try {
      const subs = {}; try { (await firebase.firestore().collection("credits").get()).forEach(d => { const x = d.data(); subs[d.id] = {left: Math.max(0, (x.bought || 0) - (x.used || 0)), bought: x.bought || 0}; }); } catch (e) {}
      T.subs = subs;
      const [us, ap, tc, bl, sbl, co, hd] = await Promise.all([firebase.firestore().collection("users").get(), T.db.collection("approved").get(), T.db.collection("teachers").get(), T.db.collection("blocked").get(), firebase.firestore().collection("blocked").get().catch(() => ({docs: []})), T.db.collection("coordinators").get().catch(() => ({docs: []})), T.db.collection("heads").get().catch(() => ({docs: []}))]);
      const Co = new Set(co.docs.map(d => d.id)), Hd = new Set(hd.docs.map(d => d.id));   // the coordinators (exam/roles-admin.js)
      // teachers may open work groups on the site from the start: keep the site's staff/{email} list in step
      try { const sf = firebase.firestore().collection("staff"), cur = new Set((await sf.get()).docs.map(d => d.id)), want = new Set(tc.docs.map(d => d.id));
        want.forEach(em => { if (!cur.has(em)) sf.doc(em).set({at: firebase.firestore.FieldValue.serverTimestamp()}).catch(() => {}); });
        cur.forEach(em => { if (!want.has(em)) sf.doc(em).delete().catch(() => {}); }); } catch (e) {}
      const A = new Set(ap.docs.map(d => d.id)), Tc = new Set(tc.docs.map(d => d.id)), Bl = new Set([...bl.docs.map(d => d.id), ...sbl.docs.map(d => d.id)]);
      const PN = await profNames();
      // owner: the approval and teacher records take the profile's name too, so exams, sheets and reports carry the same name
      const fix = (q, col) => q.docs.forEach(d => { const n = PN.em[d.id]; if (n && d.data().name !== n) T.db.collection(col).doc(d.id).update({name: n}).catch(() => {}); });
      fix(ap, "approved"); fix(tc, "teachers");
      try { const td = await T.db.collection("teacherDir").get(); fix(td, "teacherDir"); } catch (e) {}
      const SC = {}; try { (await firebase.firestore().collection("labtime").get()).forEach(d => SC[d.id] = d.data()); } catch (e) {}
      // the total the person sees on their page: the score card, with the app time brought up to this minute
      const tot = (c, use) => c ? Math.max(c.points || 0, (c.points || 0) - (c.app || 0) + use) : use;
      rows = us.docs.map(d => { const x = d.data(), em = lowE(x.email); return {em, name: PN.em[em] || x.name || "", uid: (PN.uid || {})[em] || "", seen: x.lastSeen ? x.lastSeen.toMillis() : 0, use: x.usageMin || 0, score: tot(SC[em], x.usageMin || 0), card: SC[em] || null,
        role: X.ADMINS.includes(em) ? "own" : Bl.has(em) ? "ban" : Co.has(em) ? "crd" : Hd.has(em) ? "head" : Tc.has(em) ? "tch" : A.has(em) ? "stu" : "sub"}; }).filter(r => r.em).sort((a, b) => b.seen - a.seen); T.urows = rows; window.MHKUsers = rows; dispatchEvent(new Event("mhk-users"));
      $("us-n").textContent = rows.length; const on = rows.filter(r => Date.now() - r.seen < ONLINE_MS).length;
      $("us-on").innerHTML = `🟢 ${bi("متصل الآن", "online now")}: <b>${on}</b>`; draw();
    } catch (e) { $("us-rows").innerHTML = `<tr><td colspan="4">${esc(e.code || String(e))}</td></tr>`; }
  };
  // what the total is made of, as on the person's own page
  const partsOf = r => { const c = r.card || {}, h = m => `${Math.floor(m / 60)}:${String(Math.round(m % 60)).padStart(2, "0")}`; return [[tx("التطبيق", "App"), r.use], [tx("المختبرات", "Labs"), c.lab], [tx("المكتبة", "Library"), c.read], [tx("التجارب المنجزة", "Experiments done"), (c.done || 0) * 30], [tx("نقاط التقييم والترقية", "Points and promotion"), (c.plus || 0) * 60 + (c.boost || 0)], [tx("الأسئلة والإجابات", "Questions and answers"), c.talk]].filter(x => x[1]).map(x => `${x[0]} ${h(x[1])}`).join(" + "); };
  const draw = () => {
    const q = lowE($("us-q").value), f = $("us-f").value, now = Date.now(), v = id => ($(id) || {}).value || "";
    const fn = lowE(v("uf-name")), fe = lowE(v("uf-em")), fs = v("uf-seen"), fr = v("uf-role"), fu = v("uf-use"), fb = v("uf-sub");
    const subOf = r => { const c = (T.subs || {})[r.em]; return !c || !c.bought ? "none" : c.left ? "act" : "end"; };
    const lvOf = r => SN() ? String((SN().level(r.role === "stu" ? "stu" : "tch", r.score) || {n: 1}).n) : "1";
    const seenOk = r => !fs || (fs === "on" ? now - r.seen < ONLINE_MS : fs === "never" ? !r.seen : fs === "day" ? r.seen && now - r.seen < 864e5 : fs === "week" ? r.seen && now - r.seen < 7 * 864e5 : r.seen && now - r.seen >= 7 * 864e5);
    const useOk = r => !fu || (fu === "most" ? r.use > 0 : fu === "h1" ? r.use >= 60 : fu === "zero" ? !r.use : lvOf(r) === fu);
    let list = rows.filter(r => (!f || r.role === f || (f === "on" && now - r.seen < ONLINE_MS) || (f === "lv" && r.role === "stu" && r.use >= 60))
      && (!q || r.em.includes(q) || r.name.toLowerCase().includes(q)) && (!fn || r.name.toLowerCase().includes(fn)) && (!fe || r.em.includes(fe))
      && seenOk(r) && (!fr || r.role === fr) && useOk(r) && (!fb || subOf(r) === fb));
    const S = fu === "most" ? {k: "use", d: -1} : (usersUI.sort || {k: "seen", d: -1}), key = {name: r => r.name.toLowerCase(), em: r => r.em, seen: r => r.seen, role: r => r.role, use: r => r.score, sub: r => ((T.subs || {})[r.em] || {left: -1}).left}[S.k];
    list.sort((a, b) => { const x = key(a), y = key(b); return (x > y ? 1 : x < y ? -1 : 0) * S.d; });
    document.querySelectorAll("#c-users th[data-sort] .srt").forEach(e => e.textContent = e.parentElement.dataset.sort === S.k ? (S.d > 0 ? "▲" : "▼") : "");
    $("us-shown").textContent = (ar() ? "المعروض: " : "Shown: ") + list.length;
    list = list.slice(0, 400);
    $("us-rows").innerHTML = list.map(r => `<tr><td class="nm" title="${esc(r.name)}"><a href="#" data-prof="${esc(r.em)}" style="color:inherit">${esc(r.name || r.em.split("@")[0])}</a></td>
      <td class="qr">${r.uid ? `<button type="button" data-qr="${esc(r.em)}" title="${ar() ? "باركود الملف الشخصي: اضغط للتكبير والتنزيل" : "Profile QR: tap to enlarge and download"}">${X.qr(personLink(r.uid), 1)}</button>` : `<span title="${ar() ? "لا توجد صفحة شخصية بعد" : "No profile yet"}" style="opacity:.45">—</span>`}</td><td class="em" title="${esc(r.em)}">${esc(r.em)}</td><td>${seenCell(r.seen)}</td><td>${r.role === "own" ? bi("المطور", "Developer")
      : `<select data-em="${esc(r.em)}">${Object.keys(ROLE).map(k => `<option value="${k}"${k === r.role ? " selected" : ""}>${ROLE[k][ar() ? 0 : 1]}</option>`).join("")}</select>`}</td>
      <td style="white-space:nowrap" title="${partsOf(r)}"><b>${SN() ? SN().usageText(r.score) : r.score + " min"}</b> <button type="button" class="btn ghost" data-ltime="${esc(r.em)}" title="${ar() ? "الوقت في كل مختبر وكل تجربة" : "Time per lab and experiment"}" style="min-height:24px;padding:0 6px">⏱️</button>${(r.role === "stu" || r.role === "tch" || r.role === "crd" || r.role === "head") && SN() ? "<br>" + SN().levelBadge(r.role === "crd" || r.role === "head" ? "tch" : r.role, r.score) : ""}</td>
      <td>${subOf(r) === "none" ? "—" : `${subOf(r) === "act" ? "🔋" : "🪫"} <b>${T.subs[r.em].left}</b> / ${T.subs[r.em].bought} ${bi("وحدة", "units")}`}
        <button class="btn ghost" type="button" data-sub="${esc(r.em)}|1" title="${ar() ? "إضافة ما يقابل 1$ بعد وصول المبلغ" : "Add $1 worth once the payment has arrived"}" style="min-height:26px;padding:0 8px">+${perUsd()}</button>${subOf(r) === "act" ? ` <button class="btn ghost" type="button" data-sub="${esc(r.em)}|0" style="min-height:26px;padding:0 8px">${bi("تصفير", "Clear")}</button>` : ""}</td></tr>`).join("")
      || `<tr><td colspan="7">${bi("لا نتائج.", "No results.")}</td></tr>`;
    $("us-rows").querySelectorAll("select[data-em]").forEach(s => s.onchange = () => setRole(s.dataset.em, s.value, s));
    $("us-rows").querySelectorAll("[data-ltime]").forEach(b => b.onclick = () => labTimeRow(b, b.dataset.ltime, 7));
    $("us-rows").querySelectorAll("[data-qr]").forEach(b => b.onclick = () => { const r = rows.find(x => x.em === b.dataset.qr); if (r && r.uid) bigQR(personLink(r.uid), r.name || r.em, r.em); });
    $("us-rows").querySelectorAll("[data-prof]").forEach(a => a.onclick = e => { e.preventDefault(); openProfile("", a.dataset.prof); });
    $("us-rows").querySelectorAll("[data-sub]").forEach(b => b.onclick = async () => {
      const [em, n] = b.dataset.sub.split("|"), add = perUsd(), FV = firebase.firestore.FieldValue, ref = firebase.firestore().collection("credits").doc(em);
      if (!confirm(ar() ? (+n ? `إضافة ${add} وحدة (1$) إلى ${em}؟` : `تصفير رصيد ${em}؟`) : (+n ? `Add ${add} units ($1) to ${em}?` : `Clear the credit of ${em}?`))) return;
      try { if (+n) await ref.set({bought: FV.increment(add), used: FV.increment(0), by: lowE(T.user.email), topAt: FV.serverTimestamp(), at: FV.serverTimestamp()}, {merge: true});
        else await firebase.firestore().runTransaction(async tx => { const s = await tx.get(ref); if (s.exists) tx.update(ref, {used: s.data().bought || 0, at: FV.serverTimestamp()}); });
        const x = (await ref.get()).data() || {}; T.subs[em] = {left: Math.max(0, (x.bought || 0) - (x.used || 0)), bought: x.bought || 0}; draw();
        say(bi(`رصيد ${esc(em)} الآن: ${T.subs[em].left} وحدة.`, `${esc(em)} now has ${T.subs[em].left} units.`), true);
      } catch (e) { say(esc(e.code || String(e))); } });
  };
  const setRole = async (em, role, sel) => {
    const r = rows.find(x => x.em === em), prev = r.role;
    if (role === "crd" || role === "head") { sel.value = prev; if (window.MHKCrd) window.MHKCrd.open(em, role); return; }   // needs the department and the level: the Coordinators tab
    if (role === "ban" && !confirm((ar() ? "حظر الحساب " : "Ban ") + em + (ar() ? "؟ لن يستطيع الكتابة في التطبيق ولا دخول الامتحانات." : "?"))) { sel.value = prev; return; }
    const db = T.db, TSv = firebase.firestore.FieldValue.serverTimestamp(), by = lowE(T.user.email);
    try {
      if ((prev === "crd" || prev === "head") && window.MHKCrd) await window.MHKCrd.revoke(em);
      if (role !== "ban") { await db.collection("blocked").doc(em).delete().catch(() => {}); await firebase.firestore().collection("blocked").doc(em).delete().catch(() => {}); }
      if (role === "stu") { const old = await db.collection("approved").doc(em).get(); if (!old.exists) await db.collection("approved").doc(em).set({name: r.name, ay: X.acadYear(), by, at: TSv}); }
      if (role === "tch") { const old = await db.collection("teachers").doc(em).get(); const t = old.exists ? old.data() : {name: r.name, banks: [], by, at: TSv};
        if (!old.exists) await db.collection("teachers").doc(em).set(t); await db.collection("teacherDir").doc(em).set(dirOf(em, t)); }
      // the new status is written before the old one is removed: the person hears of one change, not two
      if (role !== "stu") await db.collection("approved").doc(em).delete().catch(() => {});
      if (role !== "tch") { await db.collection("teachers").doc(em).delete().catch(() => {}); await db.collection("teacherDir").doc(em).delete().catch(() => {}); }
      await closeReqs(em, role);
      if (role === "ban") { await db.collection("blocked").doc(em).set({by, at: TSv}); await firebase.firestore().collection("blocked").doc(em).set({by, at: TSv}); }
      X.roleCard(db, em, role === "ban" ? "sub" : role);
      // the person's profile card shows the new role at once (on their page and in every list)
      if (role !== "ban") { const ps = await db.collection("profiles").where("email", "==", em).get().catch(() => null);
        if (ps) await Promise.all(ps.docs.map(d => d.ref.update({role}).catch(e => console.warn("profile role", e.code || e)))); }
      r.role = role; say(bi(`صار ${esc(em)}: ${ROLE[role][0]}.`, `${esc(em)} is now: ${ROLE[role][1]}.`) + (role === "tch" ? bi(" اختر بنوك مواده من «الأساتذة وصلاحياتهم».", " Choose their banks under Teachers.") : ""), true);
      if (role === "tch" || prev === "tch") $("us-load").click();   // keeps the site's staff list in step
    } catch (e) { sel.value = prev; say(esc(e.code || String(e))); }
  };
  $("us-q").oninput = draw; $("us-f").onchange = draw;
  ["uf-name", "uf-em"].forEach(id => $(id).oninput = draw); ["uf-seen", "uf-role", "uf-use", "uf-sub"].forEach(id => $(id).onchange = draw);
  $("us-clr").onclick = () => { ["us-q", "uf-name", "uf-em", "uf-seen", "uf-role", "uf-use", "uf-sub", "us-f"].forEach(id => $(id).value = ""); draw(); };
  document.querySelectorAll("#c-users th[data-sort]").forEach(th => th.onclick = () => { const k = th.dataset.sort, S = usersUI.sort || {k: "seen", d: -1};
    usersUI.sort = {k, d: S.k === k ? -S.d : (k === "name" || k === "em" || k === "role" ? 1 : -1)}; draw(); });
  // Each load reads every user, approval and teacher record, and the free database plan has a daily limit of reads. So the list
  // loads when its tab is opened, then every 5 minutes while it is on screen; the Refresh button loads it at once.
  let at = 0;
  const load5 = () => { at = Date.now(); PNP = null; return load(); };
  window.MHKQR = r => r && r.uid && bigQR(personLink(r.uid), r.name || r.em, r.em);
  window.MHKUsersDraw = () => { PNP = null; draw(); };
  $("us-load").onclick = load5;
  setInterval(() => { const c = $("c-users"); if (Date.now() - at >= 10 * 60e3 && document.visibilityState === "visible" && c && c.offsetParent && !(at && c.contains(document.activeElement) && /INPUT|SELECT/.test(document.activeElement.tagName))) load5(); }, 1000);
}

// ---------- «فحص حساب مستخدم»: everything about one account, for the developer ----------
// Read only (nothing is written, the person is not told). Reads: the profiles once (for the search), then for the person
// chosen: the site record, the approval / teacher / blocked records, the level card with its labs and reading, classes
// and their membership, work groups, and the notices the system sent. Private chats are left out on purpose.
// Link: /exam/teacher.html?admin#tab=insp&em=<email>
function inspectUI() {
  const box = $("c-insp"); if (!box) return; box.hidden = false;
  let P = null; const sdb = firebase.firestore();
  const ms = x => x && x.toMillis ? x.toMillis() : x && x.seconds ? x.seconds * 1000 : 0;
  const when = t => t ? fmtDate(t) : "—";
  const hm = min => { min = Math.round(min || 0); return window.SiteNav && SiteNav.hmText ? SiteNav.hmText(min, !ar()) : min + " min"; };
  const row = (k, v) => `<tr><th style="text-align:start;white-space:nowrap;vertical-align:top;padding:4px 8px">${k}</th><td style="padding:4px 8px">${v}</td></tr>`;
  const sec = (t, body) => `<div class="card" style="margin:10px 0;padding:12px"><h3 style="margin:0 0 6px">${t}</h3>${body}</div>`;
  async function profiles() { if (P) return P; const q = await T.db.collection("profiles").get(); return P = q.docs.map(d => Object.assign({uid: d.id}, d.data())); }
  async function search(v) {
    const f = lowE(v).replace(/^@/, ""), out = $("in-res"); if (f.length < 2) { out.innerHTML = ""; return; }
    const L = (await profiles()).filter(p => [p.name, p.email, p.handle].some(x => lowE(x).includes(f))).slice(0, 12);
    let extra = "";
    if (!L.length && /@/.test(f)) { try { const q = await sdb.collection("users").where("email", "==", f).limit(1).get(); if (!q.empty) extra = `<button type="button" class="btn ghost" data-em="${esc(f)}" style="justify-content:flex-start">${esc(f)} <small style="opacity:.7">(${tx("بلا ملف شخصي بعد", "no profile yet")})</small></button>`; } catch (e) {} }
    out.innerHTML = L.map(p => `<button type="button" class="btn ghost" data-em="${esc(lowE(p.email))}" style="justify-content:flex-start;text-align:start">${p.photo ? `<img src="${esc(p.photo)}" alt="" style="width:26px;height:26px;border-radius:50%;object-fit:cover;margin-inline-end:6px">` : ""}<b>${esc(p.name || "—")}</b>&nbsp;<small dir="ltr">${esc(p.email || "")}${p.handle ? " · @" + esc(p.handle) : ""}</small></button>`).join("") + extra
      || `<p style="opacity:.7;margin:4px 0">${bi("لا توجد نتائج.", "No results.")}</p>`;
    out.querySelectorAll("[data-em]").forEach(b => b.onclick = () => { out.innerHTML = ""; $("in-q").value = b.dataset.em; show(b.dataset.em); });
  }
  async function show(em) {
    em = lowE(em); const out = $("in-out"); out.innerHTML = `<p>⏳ ${bi("جارٍ جمع معلومات الحساب…", "Gathering the account…")}</p>`;
    try { history.replaceState(null, "", location.pathname + location.search + "#tab=insp&em=" + encodeURIComponent(em)); } catch (e) {}
    const p = (await profiles().catch(() => [])).find(x => lowE(x.email) === em) || null;
    const g = (pr, d) => pr.catch(() => d);
    const [su, ap, tc, bl, card, labs, reads, cls, nts] = await Promise.all([
      g(sdb.collection("users").where("email", "==", em).limit(1).get().then(q => q.empty ? null : Object.assign({uid: q.docs[0].id}, q.docs[0].data())), null),
      g(T.db.collection("approved").doc(em).get().then(d => d.exists ? d.data() : null), null), g(T.db.collection("teachers").doc(em).get().then(d => d.exists ? d.data() : null), null),
      g(T.db.collection("blocked").doc(em).get().then(d => d.exists ? d.data() : null), null),
      g(sdb.collection("labtime").doc(em).get().then(d => d.exists ? d.data() : null), null), g(sdb.collection("labtime").doc(em).collection("labs").get().then(q => q.docs.map(d => d.data())), []),
      g(sdb.collection("labtime").doc(em).collection("read").get().then(q => q.docs.map(d => d.data())), []), g(T.db.collection("classes").get().then(q => q.docs.map(d => ({id: d.id, ...d.data()}))), []),
      p ? g(T.db.collection("notices").doc(p.uid).collection("n").orderBy("at", "desc").limit(10).get().then(q => q.docs.map(d => d.data())), []) : Promise.resolve([])]);
    const mem = p ? (await Promise.all(cls.map(c => T.db.collection("classes").doc(c.id).collection("members").doc(p.uid).get().then(d => d.exists ? Object.assign({c}, d.data()) : null).catch(() => null)))).filter(Boolean) : [];
    const grp = su && (su.groups || []).length ? await Promise.all(su.groups.slice(0, 12).map(id => sdb.collection("groups").doc(id).get().then(d => ({id, name: d.exists ? d.data().name : tx("(مجموعة محذوفة)", "(deleted)")})).catch(() => ({id, name: id})))) : [];
    const role = bl ? `⛔ ${tx("محظور", "Blocked")}` : tc ? `👨‍🏫 ${tx("أستاذ موثّق", "Verified teacher")}` : ap ? `🎓 ${tx("طالب موثّق", "Verified student")}` : su ? `👤 ${tx("مستخدم", "User")}` : tx("لا يوجد حساب بهذا البريد", "No account with this email");
    const miss = p ? remMissing(p) : [], labMin = Math.round(labs.reduce((a, l) => a + (l.total || 0), 0) / 60), readMin = Math.round(reads.reduce((a, r) => a + (r.total || 0), 0) / 60);
    const pts = card ? card.points : (su ? su.usageMin || 0 : 0), lr = (p && p.role) || (tc ? "tch" : ap ? "stu" : ""), lv = window.SiteNav && (lr === "stu" || lr === "tch") ? SiteNav.level(lr, pts) : null;
    const on = su && Date.now() - ms(su.lastSeen) < 5 * 60e3;
    const h = [];
    h.push(`<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">${p && p.photo ? `<img src="${esc(p.photo)}" alt="" style="width:64px;height:64px;border-radius:50%;object-fit:cover">` : ""}<div style="flex:1;min-width:200px"><h3 style="margin:0">${esc((p && p.name) || (su && su.name) || em)}</h3>
      <div dir="ltr" style="opacity:.8">${esc(em)}${p && p.handle ? " · @" + esc(p.handle) : ""}</div><div>${role}${lv ? " · " + SiteNav.levelBadge(lr, pts) : ""} · ${on ? `🟢 ${tx("متصل الآن", "online now")}` : tx("آخر ظهور: ", "Last seen: ") + when(ms(su && su.lastSeen))}</div></div>
      <div style="display:flex;gap:6px;flex-wrap:wrap">${p ? `<a class="btn ghost" href="/account.html?id=${encodeURIComponent(p.uid)}">👤 ${tx("ملفه", "Profile")}</a>` : ""}${p && p.handle ? `<a class="btn ghost" href="/account.html?chat=${encodeURIComponent(p.handle)}#me-chat">✉️ ${tx("مراسلته", "Message")}</a>` : ""}<a class="btn ghost" href="#tab=users">👥 ${tx("تغيير الصفة أو التوثيق من «المستخدمون»", "Change role or verification in “Users”")}</a></div></div>`);
    h.push(sec(`📋 ${tx("الملف الشخصي", "Profile")} ${p ? (miss.length ? `<small style="color:#d32f2f">(${tx(`${miss.length} نواقص`, `${miss.length} missing`)})</small>` : `<small style="color:#16a34a">✅ ${tx("مكتمل", "complete")}</small>`) : ""}`,
      p ? `<table>${row(tx("الجامعة / الكلية / القسم", "University / college / dept."), esc([p.univ, p.college, p.dept].filter(Boolean).join(" · ") || "—"))}${row(tx("التخصص", "Specialisation"), esc(p.spec || "—"))}
        ${row(tx("المرحلة / الشعبة / الدراسة", "Year / section / study"), esc([p.stage, p.section, p.shift].filter(Boolean).join(" · ") || "—"))}${row(tx("انضم في", "Joined"), when(ms(p.joined)))}</table>
        ${miss.length ? `<p style="margin:8px 0 0">🔴 <b>${tx("ينقصه:", "Missing:")}</b> ${miss.map(esc).join("، ")}</p>` : ""}`
      : `<p style="margin:0">⚠️ ${bi("لم يُنشأ له ملف شخصي بعد: يُنشأ تلقائياً أول ما يفتح أي صفحة وهو مسجّل الدخول.", "No profile yet: it is made the first time they open any page signed in.")}</p>`));
    h.push(sec(`🔐 ${tx("الحساب والتوثيق", "Account and verification")}`, `<table>${row(tx("الصفة", "Role"), role)}
      ${row(tx("التوثيق كطالب", "Student approval"), ap ? `✅ ${when(ms(ap.at))}${ap.by ? ` · ${tx("بواسطة", "by")} <span dir="ltr">${esc(ap.by)}</span>` : ""}` : "—")}
      ${row(tx("صلاحية الأستاذ", "Teacher access"), tc ? `✅ ${esc((tc.banks || []).join("، ") || tx("بلا بنوك", "no banks"))}` : "—")}
      ${row(tx("الحظر", "Blocked"), bl ? `⛔ ${when(ms(bl.at))}` : tx("غير محظور", "not blocked"))}</table>`));
    h.push(sec(`📈 ${tx("المستوى ومكوّناته", "Level and what makes it")}`, `<table>${row(tx("الرصيد", "Total"), `<b>${hm(pts)}</b>${lv && lv.next ? ` · ${tx("بقي للمستوى التالي:", "left to the next level:")} ${hm(lv.next - pts)}` : ""}`)}
      ${row("📱 " + tx("وقت التطبيق", "App time"), hm(su ? su.usageMin || 0 : 0))}${row("🧪 " + tx("وقت المختبرات", "Lab time"), hm(labMin))}${row("📚 " + tx("وقت المكتبة", "Library time"), hm(readMin))}${row("✅ " + tx("التجارب المنجزة", "Experiments done"), card ? card.done || 0 : "—")}</table>
      ${labs.length ? `<details style="margin-top:6px"><summary>${tx("التفصيل حسب المختبر", "By lab")} (${labs.length})</summary><ul>${labs.sort((a, b) => (b.total || 0) - (a.total || 0)).map(l => `<li>${esc(l.title || "")}: ${hm((l.total || 0) / 60)}</li>`).join("")}</ul></details>` : ""}
      ${reads.length ? `<details><summary>${tx("التفصيل حسب المصدر في المكتبة", "By library source")} (${reads.length})</summary><ul>${reads.map(r => `<li>${esc(r.title || r.book || "")}: ${hm((r.total || 0) / 60)} · ${tx("بدأ في", "since")} ${when(ms(r.start))}</li>`).join("")}</ul></details>` : ""}`));
    h.push(sec(`🏫 ${tx("الشُّعب الدراسية والمجاميع", "Class sections and groups")}`, `${mem.length ? `<ul style="margin:0">${mem.map(m => `<li>${esc(m.c.name || "")} · ${esc(m.c.subjectName || "")} · ${m.status === "pending" ? `⏳ ${tx("بانتظار القبول", "waiting")}` : m.status === "rejected" ? `❌ ${tx("مرفوض", "rejected")}` : `✅ ${tx("مقبول", "accepted")}`} <a href="/exam/section.html#c=${encodeURIComponent(m.c.id)}">📊</a></li>`).join("")}</ul>` : `<p style="margin:0">${tx("ليس عضواً في أي شعبة.", "Not in any section.")}</p>`}
      ${grp.length ? `<p style="margin:8px 0 0">👥 ${tx("المجاميع:", "Groups:")} ${grp.map(x => esc(x.name)).join("، ")}</p>` : ""}`));
    h.push(sec(`📢 ${tx("رسائل النظام إليه", "System notices to them")} (${nts.length})`, nts.length ? `<ul style="margin:0">${nts.map(n => `<li>${n.read ? "👁️" : "📩"} <b>${esc(n.title || "")}</b> · <small>${when(ms(n.at))}</small></li>`).join("")}</ul>` : `<p style="margin:0">${tx("لم يرسل له النظام أي رسالة بعد.", "No system notices yet.")}</p>`));
    out.innerHTML = h.join("");
  }
  let tm = 0; $("in-q").oninput = () => { clearTimeout(tm); const v = $("in-q").value; tm = setTimeout(() => search(v), 250); };
  $("in-q").onkeydown = e => { if (e.key === "Enter" && /@/.test($("in-q").value)) { e.preventDefault(); $("in-res").innerHTML = ""; show($("in-q").value); } };
  const fromHash = () => { const m = location.hash.match(/em=([^&]+)/); if (m && /tab=insp/.test(location.hash)) { const em = decodeURIComponent(m[1]); $("in-q").value = em; show(em); } };
  fromHash(); addEventListener("hashchange", fromHash);
}

// ---------- the developer's lists of every teacher and of every course and section ----------
// Read when the tab is opened (and once a minute while it stays open): teachers, teacherDir-like records in profiles,
// subjects, classes and each class's members. Nothing is written.
function directoryUI() {
  const ct = $("c-tchs"), cc = $("c-crs"); if (!ct || !cc) return; ct.hidden = false; cc.hidden = false;
  let D = null, at = 0;
  const nS = n => window.SiteNav && SiteNav.arN ? SiteNav.arN(n, "شعبة واحدة", "شعبتان", "شُعب", "شعبة") : n + " شعبة", nT = n => window.SiteNav && SiteNav.arN ? SiteNav.arN(n, "طالب واحد", "طالبان", "طلاب", "طالباً") : n + " طالب";
  const ms = x => x && x.toMillis ? x.toMillis() : x && x.seconds ? x.seconds * 1000 : 0;
  const ago = t => { if (!t) return "—"; const m = Math.round((Date.now() - t) / 60000); return m < 5 ? `🟢 ${tx("متصل الآن", "online")}` : m < 60 ? tx(`قبل ${m} دقيقة`, `${m} min ago`) : m < 1440 ? tx(`قبل ${Math.round(m / 60)} ساعة`, `${Math.round(m / 60)} h ago`) : fmtDate(t).split(",")[0]; };
  async function load() {
    const [tq, pq, sq, cq] = await Promise.all([T.db.collection("teachers").get(), T.db.collection("profiles").where("role", "==", "tch").get().catch(() => ({docs: []})),
      T.db.collection("subjects").get(), T.db.collection("classes").get()]);
    const prof = {}; pq.docs.forEach(d => { const p = d.data(); if (p.email) prof[lowE(p.email)] = Object.assign({uid: d.id}, p); });
    const classes = cq.docs.map(d => ({id: d.id, ...d.data()}));
    await Promise.all(classes.map(async c => { try { const m = await T.db.collection("classes").doc(c.id).collection("members").get();
      c.ok = m.docs.filter(x => (x.data().status || "approved") === "approved").length; c.wait = m.docs.filter(x => x.data().status === "pending").length; } catch (e) { c.ok = c.wait = 0; } }));
    const teachers = tq.docs.map(d => ({em: d.id, ...d.data()}));
    // the developer and anyone who owns a course or section count as teachers here too
    const seen = new Set(teachers.map(t => t.em));
    [...sq.docs.map(d => d.data().ownerEmail), ...classes.map(c => c.ownerEmail)].forEach(e => { e = lowE(e); if (e && !seen.has(e)) { seen.add(e); teachers.push({em: e, name: (prof[e] || {}).name || "", extra: true}); } });
    D = {teachers, prof, subjects: sq.docs.map(d => ({id: d.id, ...d.data()})), classes}; at = Date.now();
  }
  function drawT() {
    const f = lowE($("tl-q").value), rows = D.teachers.map(t => { const p = D.prof[t.em] || {}, cls = D.classes.filter(c => lowE(c.ownerEmail) === t.em), sj = D.subjects.filter(s => lowE(s.ownerEmail) === t.em);
      return {t, p, cls, sj, stu: cls.reduce((a, c) => a + (c.ok || 0), 0), seen: ms(p.lastSeen)}; })
      .filter(r => !f || [r.t.name, r.p.name, r.t.em, r.t.inst, r.t.dept, r.p.handle, ...r.sj.map(s => s.name)].some(x => lowE(x).includes(f)))
      .sort((a, b) => b.seen - a.seen);
    $("tl-n").textContent = D.teachers.length;
    $("tl-rows").innerHTML = rows.map(r => `<tr><td>${r.p.photo ? `<img src="${esc(r.p.photo)}" alt="" style="width:34px;height:34px;border-radius:50%;object-fit:cover;vertical-align:middle;margin-inline-end:6px">` : ""}<b>${esc([r.t.title, r.t.name || r.p.name].filter(Boolean).join(" ") || r.t.em)}</b>${r.t.extra ? ` <small style="opacity:.7">(${tx("مالك مقرر", "course owner")})</small>` : ""}<br><small dir="ltr">${esc(r.t.em)}</small>${r.p.handle ? ` <small dir="ltr">@${esc(r.p.handle)}</small>` : ""}</td>
      <td><small>${esc([r.t.inst || r.p.univ, r.t.dept || r.p.dept, r.t.spec || r.p.spec].filter(Boolean).join(" · ") || "—")}</small></td>
      <td>${r.sj.length ? r.sj.map(s => `<div><small>${esc(s.name)}${s.stage ? " · " + esc(s.stage) : ""}</small></div>`).join("") : "—"}</td>
      <td>${r.cls.length ? `${tx(`${nS(r.cls.length)} · ${nT(r.stu)}`, `${r.cls.length} sections · ${r.stu} students`)}` : "—"}</td>
      <td style="white-space:nowrap"><small>${ago(r.seen)}</small></td>
      <td style="white-space:nowrap">${r.p.uid ? `<a class="btn ghost" style="min-height:30px;padding:2px 10px" href="/account.html?id=${encodeURIComponent(r.p.uid)}" title="${tx("الملف الشخصي", "Profile")}">👤</a>` : ""}${r.p.handle ? ` <a class="btn ghost" style="min-height:30px;padding:2px 10px" href="/account.html?chat=${encodeURIComponent(r.p.handle)}#me-chat" title="${tx("مراسلة", "Message")}">✉️</a>` : ""}</td></tr>`).join("")
      || `<tr><td colspan="6">${bi("لا يوجد أساتذة بهذا الشرط.", "No teachers match.")}</td></tr>`;
  }
  function drawC() {
    const f = lowE($("crs-q").value), tname = em => { const t = D.teachers.find(x => x.em === lowE(em)) || {}, p = D.prof[lowE(em)] || {}; return [t.title, t.name || p.name].filter(Boolean).join(" ") || em || "—"; };
    const groups = D.subjects.map(s => ({s, cls: D.classes.filter(c => c.subjectId === s.id)}));
    const loose = D.classes.filter(c => !D.subjects.some(s => s.id === c.subjectId)); if (loose.length) groups.push({s: {name: tx("شُعب بلا مقرر مسجّل", "Sections without a registered course"), loose: true}, cls: loose});
    const ok = g => !f || [g.s.name, g.s.stage, g.s.dept, tname(g.s.ownerEmail), ...g.cls.map(c => [c.name, c.section, c.code, tname(c.ownerEmail)].join(" "))].some(x => lowE(x).includes(f));
    $("crs-n").textContent = `${D.subjects.length} ${tx("مقرر", "courses")} · ${tx(nS(D.classes.length), D.classes.length + " sections")}`;
    $("crs-rows").innerHTML = groups.filter(ok).map(g => `<details class="card" style="margin:8px 0;padding:10px" ${f ? "open" : ""}><summary style="cursor:pointer"><b>📘 ${esc(g.s.name)}</b> <small>${esc([g.s.stage && tx("المرحلة ", "Year ") + g.s.stage, g.s.dept].filter(Boolean).join(" · "))}</small>${g.s.loose ? "" : ` · <small>👨‍🏫 ${esc(tname(g.s.ownerEmail))}</small>`} · <small>${tx(`${nS(g.cls.length)} · ${nT(g.cls.reduce((a, c) => a + (c.ok || 0), 0))}`, `${g.cls.length} sections · ${g.cls.reduce((a, c) => a + (c.ok || 0), 0)} students`)}</small></summary>
      ${g.cls.length ? `<div class="tblw" style="margin-top:8px"><table class="tbl"><thead><tr><th>${tx("الشعبة", "Section")}</th><th>${tx("الأستاذ", "Teacher")}</th><th>${tx("المرحلة / الدراسة", "Year / study")}</th><th>${tx("رمز الانضمام", "Join code")}</th><th>${tx("الطلاب", "Students")}</th><th></th></tr></thead><tbody>
        ${g.cls.map(c => `<tr><td><b>${esc(c.name || "")}</b>${c.section ? ` <small>(${esc(c.section)})</small>` : ""}</td><td><small>${esc(tname(c.ownerEmail))}</small></td><td><small>${esc([c.stage, c.shift].filter(Boolean).join(" · ") || "—")}</small></td><td><b dir="ltr" style="letter-spacing:1px">${esc(c.code || "")}</b></td>
          <td>${c.ok || 0}${c.wait ? ` <small style="color:#b45309">+${c.wait} ${tx("بانتظار القبول", "waiting")}</small>` : ""}</td><td><a class="btn ghost" style="min-height:30px;padding:2px 10px;white-space:nowrap" href="/exam/section.html#c=${encodeURIComponent(c.id)}">📊 ${tx("لوحة الشعبة", "Section dashboard")}</a></td></tr>`).join("")}</tbody></table></div>`
        : `<p style="opacity:.7;margin:8px 0 0">${bi("لا توجد شُعب لهذا المقرر بعد.", "No sections for this course yet.")}</p>`}</details>`).join("")
      || `<p style="opacity:.7">${bi("لا توجد مقررات بهذا الشرط.", "No courses match.")}</p>`;
  }
  const show = async force => { if (!(ct.offsetParent || cc.offsetParent)) return; if (D && !force && Date.now() - at < 60000) return;
    if (!D) { $("tl-rows").innerHTML = `<tr><td colspan="6">…</td></tr>`; $("crs-rows").innerHTML = "…"; }
    try { await load(); drawT(); drawC(); } catch (e) { $("tl-rows").innerHTML = `<tr><td colspan="6">${esc(e.code || String(e))}</td></tr>`; $("crs-rows").innerHTML = esc(e.code || String(e)); } };
  $("tl-q").oninput = () => D && drawT(); $("crs-q").oninput = () => D && drawC();
  setInterval(() => { if (document.visibilityState === "visible") show(false); }, 1500);
}

// ---------- my subjects, classes and question banks (owner and approved teachers) ----------
function mineUI() {
  const em = lowE(T.user.email), say = (h, ok, id = "mine-msg") => { const m = $(id); m.hidden = false; m.className = ok ? "msg ok" : "msg err"; m.innerHTML = h; };
  const mineQ = col => T.role === "owner" ? T.db.collection(col) : T.db.collection(col).where("ownerEmail", "==", em);
  let subjects = [];
  const drawSubjects = async () => {
    try { const q = await mineQ("subjects").get(); subjects = q.docs.map(d => ({id: d.id, ...d.data()}));
      $("sj-rows").innerHTML = subjects.length ? `<ul>${subjects.map(s => `<li><b>${esc(s.name)}</b> ${esc([s.stage, s.dept].filter(Boolean).join(" · "))} <button class="btn ghost" type="button" data-sjd="${esc(s.id)}" style="min-height:28px;padding:2px 8px">🗑️</button></li>`).join("")}</ul>` : `<p style="opacity:.7">${bi("لم تسجّل مادة بعد.", "No subjects yet.")}</p>`;
      $("sj-rows").querySelectorAll("[data-sjd]").forEach(b => b.onclick = async () => { if (!confirm(ar() ? "حذف هذا المقرر؟" : "Delete this subject?")) return; await T.db.collection("subjects").doc(b.dataset.sjd).delete(); drawSubjects(); });
      const opts = subjects.filter(s => s.ownerEmail === em).map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join("");
      $("cl-subj").innerHTML = opts; $("be-subj").innerHTML = opts; groupFields(subjects.filter(s => s.ownerEmail === em));
    } catch (e) { $("sj-rows").innerHTML = esc(e.code || String(e)); }
  };
  $("sj-add").onclick = async () => {
    const name = $("sj-name").value.trim(); if (!name) return say(bi("اكتب اسم المقرر الدراسي.", "Type the course name."));
    try { await T.db.collection("subjects").add({name: name.slice(0, 100), stage: $("sj-stage").value.trim().slice(0, 40), dept: $("sj-dept").value.trim().slice(0, 100), ownerEmail: em, teacher: T.tname || em, at: firebase.firestore.FieldValue.serverTimestamp()});
      setVal("sj-name", ""); say(bi("سُجّل المقرر.", "Course registered."), true); drawSubjects(); } catch (e) { say(esc(e.code || String(e))); }
  };
  // classes and their members
  const drawClasses = async () => {
    try { const q = await mineQ("classes").get(); const cls = q.docs.map(d => ({id: d.id, ...d.data()}));
      const gp = GRP(), was = $("f-class").value, own = cls.filter(c => T.role !== "owner" || c.ownerEmail === em), rest = cls.filter(c => !own.includes(c)); CLS = cls;
      const co = c => `<option value="${esc(c.id)}">${esc([c.name, c.subjectName, c.ownerEmail === em ? "" : c.teacher].filter(Boolean).join(" · "))}</option>`;
      $("f-class").innerHTML = (gp ? `<option value="@group">👥 ${esc(tx("مجموعة: ", "Group: ") + gp.name)}</option>` : "") + (T.role === "owner" ? `<option value="">${tx("كل الطلاب الموثّقين", "All approved students")}</option>` : gp ? "" : `<option value="">${tx("— اختر —", "— Choose —")}</option>`)
        + (own.length ? `<optgroup label="${tx("شُعبي الدراسية", "My classes")}">${own.map(co).join("")}</optgroup>` : "") + (rest.length ? `<optgroup label="${tx("شُعب الأساتذة", "Teachers' classes")}">${rest.map(co).join("")}</optgroup>` : "")
        + `<option value="@pick">🎯 ${tx("طلبة محددون من كل طلابي", "Chosen students from all of mine")}</option>`;
      if (was && [...$("f-class").options].some(o => o.value === was)) $("f-class").value = was; else if (!gp && T.role !== "owner") $("f-class").value = own.length === 1 ? own[0].id : own.length ? "" : "@pick";
      $("f-class").onchange = () => loadRoster($("f-class").value); if (R.src !== $("f-class").value || !R.all.size) loadRoster($("f-class").value);
      if (!cls.length) { $("cl-rows").innerHTML = `<p style="opacity:.7">${bi("لا توجد شُعب دراسية بعد.", "No class sections yet.")}</p>`; return; }
      $("cl-rows").innerHTML = cls.map(c => `<div class="card" style="margin:8px 0;padding:10px"><b>${esc(c.name)}</b> · ${esc(c.subjectName || "")} · ${bi("رمز الانضمام:", "Join code:")} <b dir="ltr" style="font-size:1.2em;letter-spacing:2px">${esc(c.code)}</b>
        <button class="btn ghost" type="button" data-cld="${esc(c.id)}" style="min-height:28px;padding:2px 8px">🗑️</button><div data-mem="${esc(c.id)}">…</div></div>`).join("");
      $("cl-rows").querySelectorAll("[data-cld]").forEach(b => b.onclick = async () => { if (!confirm(ar() ? "حذف هذه الشعبة وأعضائها؟" : "Delete this class and its members?")) return;
        const ref = T.db.collection("classes").doc(b.dataset.cld); const m = await ref.collection("members").get(); for (const d of m.docs) await d.ref.delete(); if (window.MHKRoster) await MHKRoster.drop(T.db, ref.id).catch(() => {}); await ref.delete(); drawClasses(); });
      for (const c of cls) {
        const box = $("cl-rows").querySelector(`[data-mem="${c.id}"]`), m = await T.db.collection("classes").doc(c.id).collection("members").get();
        const pend = m.docs.filter(d => d.data().status === "pending"), ok = m.docs.filter(d => d.data().status === "approved"), PN = await profNames();
        const RS = window.MHKRoster, list = RS ? await RS.get(T.db, c.id).catch(() => []) : [], RP = RS && list.length ? RS.plan(list, m.docs.map(d => ({id: d.id, ...d.data()}))) : null;
        const hint = d => { const r = RP && RP.info[d.id]; return !r ? "" : `<br><small style="color:var(--cu,#b3541e)">${r.dup ? bi(`⚠️ أكثر من حساب بالاسم «${esc(r.dup)}»: تحقّق قبل القبول`, `⚠️ More than one account as “${esc(r.dup)}”: check first`) : r.near ? bi(`قريب من الاسم «${esc(r.near)}» في القائمة`, `Close to “${esc(r.near)}” in the list`) : r.hit == null ? bi("الاسم غير موجود في قائمة هذه الشعبة", "Not in this section's list") : ""}</small>`; };
        const out = m.docs.filter(d => d.data().status === "rejected"), outs = RP ? ok.filter(d => { const r = RP.info[d.id]; return !r || r.hit == null; }) : [];
        const mn = d => PN.id[d.id] || d.data().name || "";
        box.innerHTML = `<a class="btn" href="/exam/section.html#c=${encodeURIComponent(c.id)}">📊 ${bi("لوحة الشعبة الدراسية", "Section dashboard")}</a> <button class="btn" type="button" data-clqr>📷 ${bi("باركود الانضمام", "Join QR")}</button> <button class="btn ghost" type="button" data-roster="${esc(c.id)}">${bi("تصدير قائمة الشعبة", "Export class roster")}</button> <a class="btn ghost" href="/exam/attendance.html#class=${esc(c.id)}">📋 ${bi("سجل حضور المختبر", "Lab attendance register")}</a> <small>${bi(`${ok.length} طالباً في الشعبة`, `${ok.length} students`)}${pend.length ? bi(` · ${pend.length} طلب انضمام:`, ` · ${pend.length} requests:`) : ""}</small>`
          + pend.map(d => `<div><a href="#" data-mprof="${esc(d.id)}" style="color:inherit;font-weight:600">${esc(mn(d))}</a> <span dir="ltr">${esc(d.data().email || "")}</span> <button class="btn" type="button" data-macc="${esc(c.id)}|${esc(d.id)}" style="min-height:28px;padding:2px 8px">${bi("قبول", "Accept")}</button> <button class="btn ghost" type="button" data-mrej="${esc(c.id)}|${esc(d.id)}" style="min-height:28px;padding:2px 8px">${bi("رفض", "Reject")}</button>${hint(d)}</div>`).join("")
          + (RS ? `<details data-rs="${esc(c.id)}"><summary>${bi(`قائمة أسماء الشعبة والقبول التلقائي${list.length ? ` (${list.length} اسماً)` : ""}`, `Name list and automatic acceptance${list.length ? ` (${list.length})` : ""}`)}</summary>
            <p style="margin:6px 0"><small>${bi("اكتب كل اسم في سطر. كل طلب انضمام يطابق أحد الأسماء (الاسم الثلاثي على الأقل) يُقبل تلقائياً ما دام حسابك مفتوحاً في الموقع أو التطبيق، وما يصل أثناء غيابك يُقبل عند أول فتح. القائمة لا يراها الطلاب.", "One name per line. A request matching a name (three names at least) is accepted automatically while your account is open in the site or app; requests that came while you were away are accepted when you next open it. Students can't see the list.")}</small></p>
            <textarea rows="8" dir="rtl" style="width:100%;font:inherit;padding:8px">${esc(list.join("\n"))}</textarea><button class="btn" type="button" style="min-height:32px;padding:3px 12px">${bi("حفظ القائمة", "Save list")}</button> <small data-rsm></small>
            ${RP && RP.left.length ? `<p style="margin:6px 0"><small><b>${bi(`لم ينضمّوا بعد (${RP.left.length}):`, `Not joined yet (${RP.left.length}):`)}</b> ${RP.left.map(esc).join("، ")}</small></p>` : ""}</details>` : "")
          + (ok.length ? `<details><summary>${bi("الأعضاء", "Members")}</summary>${ok.map(d => `<div><a href="#" data-mprof="${esc(d.id)}" style="color:inherit;font-weight:600">${(PN.lv || {})[d.id] >= 2 && SN() && SN().nameHTML ? SN().nameHTML(mn(d), "stu", Math.min(PN.lv[d.id], 5), esc(mn(d))) : esc(mn(d))}</a>${d.data().asst ? ` <small style="background:#c58a00;color:#fff;border-radius:999px;padding:0 7px">🎖️ ${bi("طالب مساعد", "Student assistant")}</small>` : ""}${d.data().auto ? ` <small style="opacity:.8">🔁 ${bi("انضمام مباشر بمطابقة الملف", "Joined by matching details")}</small>` : ""} <span dir="ltr">${esc(d.data().email || "")}</span> <button class="btn ghost" type="button" data-msheet="${esc(c.id)}|${esc(d.id)}" style="min-height:28px;padding:2px 8px">📊 ${bi("كشف الدرجات", "Mark sheet")}</button> <button class="btn ghost" type="button" data-mtime="${esc(d.data().email || "")}" style="min-height:28px;padding:2px 8px">⏱️ ${bi("الوقت في المختبرات", "Lab time")}</button> <button class="btn ghost" type="button" data-merit="${esc(d.id)}" style="min-height:28px;padding:2px 8px">⭐ ${bi("نقاط التقييم والترقية", "Points and promotion")}</button> ${((PN.lv || {})[d.id] >= 5 && (T.role === "owner" || (SN() && SN().myLevel().role === "tch" && SN().myLevel().n >= 3))) || d.data().asst ? `<button class="btn ghost" type="button" data-masst="${esc(c.id)}|${esc(d.id)}|${d.data().asst ? 0 : 1}" style="min-height:28px;padding:2px 8px">🎖️ ${d.data().asst ? bi("إلغاء «طالب مساعد»", "Remove assistant") : bi("ترشيحه طالباً مساعداً", "Name as student assistant")}</button> ` : ""}<button class="btn ghost" type="button" data-mrej="${esc(c.id)}|${esc(d.id)}" style="min-height:28px;padding:2px 8px">${bi("إخراج", "Remove")}</button>${hint(d)}</div>`).join("")}</details>` : "")
          + (out.length ? `<details><summary>${bi(`المرفوضون والمُخرَجون (${out.length})`, `Refused or removed (${out.length})`)}</summary>${out.map(d => `<div>${esc(mn(d))} <span dir="ltr">${esc(d.data().email || "")}</span> <button class="btn ghost" type="button" data-macc="${esc(c.id)}|${esc(d.id)}" style="min-height:28px;padding:2px 8px">${bi("قبول", "Accept")}</button></div>`).join("")}</details>` : "")
          + (outs.length ? `<p class="msg" style="margin:8px 0 0">⚠️ ${bi(`في الشعبة ${outs.length} من الطلبة أسماؤهم غير مطابقة لقائمة الشعبة. راجع «الأعضاء».`, `${outs.length} members are not in the section's list. Check “Members”.`)}</p>` : "");
        // a level-5 (distinguished) student may be named the section's student assistant; the student sees it on My page
        box.querySelectorAll("[data-masst]").forEach(b => b.onclick = async () => { const [ci, mi, v] = b.dataset.masst.split("|"); try { await T.db.collection("classes").doc(ci).collection("members").doc(mi).update({asst: v === "1"}); drawClasses(); } catch (e) { say(esc(e.code || String(e))); } });
        box.querySelectorAll("[data-merit]").forEach(b => b.onclick = () => { const md = m.docs.find(d => d.id === b.dataset.merit); window.MHKMerit && MHKMerit.open({email: md.data().email, uid: md.id, name: mn(md), cls: [c.subjectName, c.name].filter(Boolean).join(" · "), by: c.teacher && lowE(c.ownerEmail) === lowE(T.user.email) ? c.teacher : ""}); });
        box.querySelectorAll("[data-mprof]").forEach(a => a.onclick = e => { e.preventDefault(); const md = m.docs.find(d => d.id === a.dataset.mprof); openProfile(a.dataset.mprof, md && md.data().email); });
        box.querySelector("[data-clqr]").onclick = () => bigQR(location.origin + "/account.html?class=" + encodeURIComponent(c.code), [c.subjectName, c.name].filter(Boolean).join(" · "), c.code);
        if (RS) { const D = box.querySelector("[data-rs]"); D.querySelector("button").onclick = async e => { const b = e.currentTarget, o = D.querySelector("[data-rsm]"); b.disabled = true;
          try { const names = RS.parse(D.querySelector("textarea").value); if (names.length) await RS.save(T.db, c.id, names); else await RS.drop(T.db, c.id);
            const n = await RS.run(T.db, c, lowE(T.user.email), x => X.roleCard(T.db, x, "stu")); await drawClasses();
            say(bi(`حُفظت قائمة ${esc(c.name)}: ${names.length} اسماً${n ? `، وقُبل ${n} من الطلبات المنتظرة` : ""}.`, `Saved ${esc(c.name)}: ${names.length} names${n ? `, ${n} waiting requests accepted` : ""}.`), true);
          } catch (x) { o.textContent = x.code || String(x); b.disabled = false; } }; }
        box.querySelector("[data-roster]").onclick = () => X.csv([["Name","Email","Status"],...m.docs.map(d=>[d.data().name||"",d.data().email||"",d.data().status||""])], "class-roster.csv");
        // accepting a member also verifies the account as a student of this teacher (if it isn't verified yet)
        box.querySelectorAll("[data-macc]").forEach(b => b.onclick = async () => { const [ci, mi] = b.dataset.macc.split("|"), md = m.docs.find(d => d.id === mi), x = md ? md.data() : {};
          await T.db.collection("classes").doc(ci).collection("members").doc(mi).update({status: "approved"});
          // create only: if the student is already verified the write is refused (an update), which is fine
          if (x.email) await T.db.collection("approved").doc(x.email).set({name: x.name || "", email: x.email, stage: c.stage || "", ay: X.acadYear(), by: lowE(T.user.email), via: "class", classId: ci, memberUid: mi, at: firebase.firestore.FieldValue.serverTimestamp()}).then(() => X.roleCard(T.db, x.email, "stu")).catch(() => {});
          drawClasses(); });
        // the student's mark sheet for this class (the class teacher and the owner may read it)
        box.querySelectorAll("[data-mtime]").forEach(b => b.onclick = () => labTimeRow(b, b.dataset.mtime));
        box.querySelectorAll("[data-msheet]").forEach(b => b.onclick = async () => { const [ci, mi] = b.dataset.msheet.split("|"), md = m.docs.find(d => d.id === mi), x = md ? md.data() : {};
          let out = b.parentElement.querySelector(".msheet"); if (out) { out.remove(); return; }
          out = document.createElement("div"); out.className = "msheet"; out.style.cssText = "overflow-x:auto;margin:6px 0 10px"; out.textContent = "…"; b.parentElement.appendChild(out);
          try { const q = await T.db.collection("examResults").doc(mi).collection("r").where("classId", "==", ci).get();
            const rows = q.docs.map(d => d.data()).sort((a, z) => ((a.at && a.at.seconds) || 0) - ((z.at && z.at.seconds) || 0));
            if (!rows.length) { out.innerHTML = `<small style="opacity:.7">${bi("لا توجد درجات لهذا الطالب في هذه الشعبة بعد.", "No marks in this class yet.")}</small>`; return; }
            const H = [["الامتحان", "Exam"], ["النوع", "Type"], ["التاريخ", "Date"], ["الدرجة", "Mark"], ["من", "Out of"], ["الإجابات", "Answers"]];
            const R = rows.map(r => [(r.title && (ar() ? r.title.ar : r.title.en)) || "", X.typeName(r.type)[ar() ? 0 : 1], r.at && r.at.toDate ? r.at.toDate().toLocaleDateString(ar() ? "ar-IQ" : "en-GB") : "", r.mark ?? "", r.weight ?? "", `${r.score}/${r.total}`]);
            out.innerHTML = `<table style="border-collapse:collapse;font-size:.9em;min-width:520px"><tr>${H.map(h => `<th style="text-align:start;padding:4px 8px;border-bottom:2px solid rgba(127,127,127,.4)">${bi(h[0], h[1])}</th>`).join("")}</tr>${R.map(r => `<tr>${r.map(v => `<td style="padding:4px 8px;border-bottom:1px solid rgba(127,127,127,.2)">${esc(v)}</td>`).join("")}</tr>`).join("")}</table>
              <button class="btn ghost" type="button" style="min-height:28px;padding:2px 8px;margin-top:6px">📥 Excel</button>`;
            out.querySelector("button").onclick = () => X.csv([H.map(h => ar() ? h[0] : h[1]), ...R], `marks-${(x.name || mi).replace(/\s+/g, "_")}.csv`);
          } catch (e) { out.innerHTML = `<small class="msg err">${esc(e.code || String(e))}</small>`; } });
        box.querySelectorAll("[data-mrej]").forEach(b => b.onclick = async () => { const [ci, mi] = b.dataset.mrej.split("|"); await T.db.collection("classes").doc(ci).collection("members").doc(mi).update({status: "rejected"}); drawClasses(); });   // kept as refused, so it can't join again by itself
      }
    } catch (e) { $("cl-rows").innerHTML = esc(e.code || String(e)); }
  };
  $("cl-add").onclick = async () => {
    const name = $("cl-name").value.trim(), sj = subjects.find(s => s.id === $("cl-subj").value);
    if (!name || !sj) return say(bi("اكتب اسم الشعبة واختر مقررها (سجّل المقرر أولاً إن لم يوجد).", "Type a class name and choose its subject."));
    const code = Array.from(crypto.getRandomValues(new Uint8Array(6)), v => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[v % 32]).join("");
    try { const ref = await T.db.collection("classes").add({name: name.slice(0, 60), subjectId: sj.id, subjectName: sj.name, stage: sj.stage || "", section: $("cl-sec").value, shift: $("cl-sh").value, code, ownerEmail: em, teacher: T.tname || em, at: firebase.firestore.FieldValue.serverTimestamp()});
      // announce the new class to every verified student (bell notification "join?"); the teacher still accepts each request
      await T.db.collection("classFeed").doc(ref.id).set({name: name.slice(0, 60), subjectName: sj.name, teacher: T.tname || em, ownerEmail: em, code, at: firebase.firestore.FieldValue.serverTimestamp()}).catch(e => console.warn("feed", e.code || e));
      say(bi(`أُنشئت الشعبة. رمز الانضمام: <b dir="ltr">${code}</b>`, `Class created. Join code: <b dir="ltr">${code}</b>`), true); drawClasses(); } catch (e) { say(esc(e.code || String(e))); }
  };
  const DL = (window.PROFILE_LISTS || {}).dept || [];
  pickList($("sj-name"), (window.EXAM_COURSES || []).map(([y, cs]) => [yearName(y), cs.map(c => [c[0], tx(c[0], c[1])])]), {ph: tx("— اختر المقرر —", "— Choose the course —")});
  pickList($("sj-stage"), [["", YEARS.map(y => [y[1], tx(y[1], y[2])])]], {ph: "—"}); pickList($("sj-dept"), DL, {ph: "—"});
  $("sj-name").addEventListener("change", () => { const y = (window.EXAM_COURSES || []).find(([, cs]) => cs.some(c => c[0] === $("sj-name").value)); if (y) setVal("sj-stage", YEARS.find(k => k[0] === y[0])[1]); });
  $("cl-sec").innerHTML = SECS.map(x => `<option>${x}</option>`).join("") + `<option value="">${tx("بلا شعبة", "No section")}</option>`; $("cl-sh").innerHTML = SHIFTS.map(x => `<option value="${x[0]}">${tx(...x)}</option>`).join("") + `<option value="">${tx("الكل", "Both")}</option>`;
  const clName = () => { const v = [$("cl-sec").value && "شعبة " + $("cl-sec").value, $("cl-sh").value].filter(Boolean).join(" · "); $("cl-name").value = v || "كل الطلاب"; }; $("cl-sec").onchange = $("cl-sh").onchange = clName; clName();
  addEventListener("mhk-roster", () => { const a = document.activeElement; if (!(a && a.closest && a.closest("[data-rs]"))) drawClasses(); });   // not while a list is being typed
  T.drawClasses = () => drawClasses(); drawSubjects().then(drawClasses);
  bankEditor(em);
}

// build a question bank in the browser; saved as examBanks (with answers, teacher only) + examPacks (encrypted, for students)
function bankEditor(em) {
  const say = (h, ok) => { const m = $("be-msg"); m.hidden = false; m.className = ok ? "msg ok" : "msg err"; m.innerHTML = h; };
  let B = null;
  const mineIds = () => Object.keys(T.banks).filter(id => T.banks[id].ownerEmail === em);
  const pick = () => { $("be-pick").innerHTML = `<option value="">${tx("➕ بنك جديد", "➕ New bank")}</option>` + mineIds().map(id => `<option value="${esc(id)}">${esc(T.banks[id].title.ar)} (${T.banks[id].questions.length})</option>`).join(""); };
  const load = id => {
    B = id ? JSON.parse(JSON.stringify(T.banks[id])) : null;
    $("be-title").value = B ? B.title.ar : ""; $("be-ch").value = B ? Object.keys(B.experiments).map(k => B.experiments[k][0]).join("\n") : "";
    if (B && B.subject) $("be-subj").value = B.subject;
    $("be-q").hidden = !B; drawQ();
  };
  const chapters = () => $("be-ch").value.split("\n").map(s => s.trim()).filter(Boolean);
  const syncCh = () => { const ch = chapters(); $("q-x").innerHTML = ch.map((c, i) => `<option value="${i + 1}">${i + 1}. ${esc(c)}</option>`).join(""); };
  const drawQ = () => { syncCh(); if (!B) { $("be-list").innerHTML = ""; return; }
    $("be-list").innerHTML = `<p><b>${bi(`${B.questions.length} سؤالاً`, `${B.questions.length} questions`)}</b></p>` + B.questions.slice().reverse().slice(0, 50).map(q => `<div style="border-top:1px solid rgba(127,127,127,.25);padding:6px 0"><small>${esc(q.x)} · ${q.c === "t" ? bi("نظري", "theory") : bi("عملي", "practical")} · ${esc(q.ty)}</small> ${esc(q.t)}
      <b style="color:#1f7a5a">${esc(q.ty === "mcq" ? q.o[q.a] : q.ty === "tf" ? (q.a ? "صح" : "خطأ") : q.a + " " + (q.u || ""))}</b> <button class="btn ghost" type="button" data-qd="${esc(q.id)}" style="min-height:26px;padding:0 8px">🗑️</button></div>`).join("");
    $("be-list").querySelectorAll("[data-qd]").forEach(b => b.onclick = () => { B.questions = B.questions.filter(q => q.id !== b.dataset.qd); drawQ(); });
  };
  $("be-ch").oninput = syncCh;
  $("be-pick").onchange = () => load($("be-pick").value);
  $("q-ty").onchange = () => { const t = $("q-ty").value; $("q-mcq").hidden = t !== "mcq"; $("q-tf").hidden = t !== "tf"; $("q-num").hidden = t !== "num"; };
  const ensure = () => {
    const ch = chapters(), title = $("be-title").value.trim();
    if (!title || !ch.length) { say(bi("اكتب عنوان البنك وفصلاً واحداً على الأقل.", "Type a title and at least one chapter.")); return false; }
    if (!B) B = {id: "t" + Date.now().toString(36) + Array.from(crypto.getRandomValues(new Uint8Array(3)), v => v.toString(16).padStart(2, "0")).join(""), questions: []};
    B.title = {ar: title, en: title}; B.lab = $("be-subj").value || ""; B.subject = $("be-subj").value || ""; B.ownerEmail = em;
    B.experiments = {}; ch.forEach((c, i) => B.experiments[String(i + 1)] = [c, c]);
    $("be-q").hidden = false; return true;
  };
  $("be-title").onchange = () => { if ($("be-title").value.trim() && chapters().length) ensure(), drawQ(); };
  $("q-add").onclick = () => {
    if (!ensure()) return;
    const ty = $("q-ty").value, t = $("q-t").value.trim(); if (!t) return say(bi("اكتب نص السؤال.", "Type the question."));
    const q = {id: B.id + "-" + Date.now().toString(36), x: +$("q-x").value || 1, c: $("q-c").value, d: +$("q-d").value, ty, t};
    if (ty === "mcq") { const o = [0, 1, 2, 3].map(i => $("q-o" + i).value.trim()).filter(Boolean); if (o.length < 2 || !$("q-o0").value.trim()) return say(bi("اكتب الخيار الصحيح وخياراً خاطئاً على الأقل.", "Type the correct option and at least one wrong one."));
      q.o = o; q.a = 0; }
    else if (ty === "tf") q.a = $("q-tfa").value === "true";
    else { const a = parseFloat($("q-na").value.replace(",", ".")); if (!isFinite(a)) return say(bi("اكتب الإجابة رقماً.", "Type a number.")); q.a = a; q.u = $("q-u").value.trim(); q.tol = +$("q-tol").value || 2; }
    B.questions.push(q); ["q-t", "q-o0", "q-o1", "q-o2", "q-o3", "q-na"].forEach(id => $(id).value = ""); $("q-t").focus(); drawQ();
    say(bi("أُضيف السؤال. اضغط «حفظ البنك ونشره» حين تنتهي.", "Added. Press Save and publish when done."), true);
  };
  $("be-save").onclick = async () => {
    if (!ensure()) return; if (!B.questions.length) return say(bi("أضف سؤالاً واحداً على الأقل.", "Add at least one question."));
    try { const {key, pack} = await X.makePack(B); B.key = key;
      await T.db.collection("examPacks").doc(B.id).set({...pack, ownerEmail: em, at: firebase.firestore.FieldValue.serverTimestamp()});
      await T.db.collection("examBanks").doc(B.id).set({json: JSON.stringify(B), title: B.title, count: B.questions.length, ownerEmail: em, subject: B.subject || "", updated: firebase.firestore.FieldValue.serverTimestamp()});
      T.banks[B.id] = JSON.parse(JSON.stringify(B)); if (T.allowed && !T.allowed.includes(B.id)) T.allowed.push(B.id); /* bank content is not persisted on the browser */
      drawBanks(); pick(); $("be-pick").value = B.id;
      say(bi(`✅ حُفظ البنك (${B.questions.length} سؤالاً) وصار متاحاً في «امتحان جديد».`, `✅ Saved (${B.questions.length} questions); available in New exam.`), true);
    } catch (e) { say(esc(e.code || e.message || String(e))); }
  };
  pick(); load("");
}

// ---------- banks ----------
function drawBanks() {
  const ids = Object.keys(T.banks);
  $("b-rows").innerHTML = ids.length ? ids.map(id => { const b = T.banks[id]; return `<tr><td><b>${bi(esc(b.title.ar), esc(b.title.en))}</b><br><small dir="ltr">${esc(id)}</small></td><td>${b.questions.length}</td><td><button class="btn ghost" data-del="${esc(id)}" type="button" style="min-height:36px;padding:6px 12px">🗑️</button></td></tr>`; }).join("")
    : `<tr><td colspan="3">${bi("لا توجد بنوك بعد. استورد ملف البنك.", "No banks yet. Import a bank file.")}</td></tr>`;
  if (T.role === "teacher") $("b-rows").querySelectorAll("[data-del]").forEach(b => b.remove());
  $("b-rows").querySelectorAll("[data-del]").forEach(b => b.onclick = async () => { const id = b.dataset.del; if (!confirm(ar() ? "حذف هذا البنك من هذا الجهاز وحسابك؟" : "Delete this bank from this device and your account?")) return;
    delete T.banks[id]; /* bank content is not persisted on the browser */ if (T.db && T.user) T.db.collection("examBanks").doc(id).delete().catch(() => {}); drawBanks(); });
  $("f-bank").innerHTML = ids.map(id => `<option value="${esc(id)}">${esc(ar() ? T.banks[id].title.ar : T.banks[id].title.en)} (${T.banks[id].questions.length})</option>`).join("");
  drawExps();
}
function drawExps() {
  const b = T.banks[$("f-bank").value]; const ex = (b && b.experiments) || {};
  const cnt = {}, cp = {}; ((b && b.questions) || []).forEach(q => { cnt[q.x] = (cnt[q.x] || 0) + 1; if ((q.c || "p") === "p") cp[q.x] = (cp[q.x] || 0) + 1; });
  $("f-exps").innerHTML = Object.keys(ex).map(k => `<label><input type="checkbox" value="${esc(k)}"> <b>${esc(k)}.</b> ${bi(esc(ex[k][0]), esc(ex[k][1]))} <span class="tag" title="عملي / نظري">${cp[k] || 0} ع · ${(cnt[k] || 0) - (cp[k] || 0)} ن</span></label>`).join("") || `<small>${bi("هذا البنك غير مقسّم على تجارب: ستشمل كل أسئلته.", "This bank is not split by experiment: all its questions are used.")}</small>`;
  $("f-exps").querySelectorAll("input").forEach(i => i.onchange = poolInfo); poolInfo();
  // the fixed resistor/ammeter question belongs to the measurements labs only
  if (b && b.lab === "digital" && $("p-on").checked) { $("p-on").checked = false; try { pExp(); } catch (e) {} }
}
function poolInfo() {
  $("f-err").hidden = true;
  const b = T.banks[$("f-bank").value]; if (!b) return;
  const on = [...$("f-exps").querySelectorAll("input:checked")].map(i => +i.value);
  const n = b.questions.filter(q => !on.length || on.includes(q.x)).length;
  try { sxInfo(); } catch (e) {}
  $("f-pool").innerHTML = on.length ? bi(`${on.length} تجارب · ${n} سؤالاً متاحاً`, `${on.length} experiments · ${n} questions available`) : bi("لم تحدد أي تجربة بعد", "No experiment chosen yet");
  const want = +$("f-n").value || 0; if (on.length && want > n) $("f-pool").innerHTML += " · " + bi(`⚠️ طلبت ${want} سؤالاً والمتاح ${n} فقط`, `⚠️ you asked for ${want} but only ${n} exist`);
}
$("f-n").oninput = poolInfo;
$("p-r").innerHTML = X.RES.map(r => `<option value="${r}"${r === 2 ? " selected" : ""}>${X.fmtR(r)}</option>`).join("");
$("p-r2").innerHTML = X.RES.map(r => `<option value="${r}"${r === 3.3 ? " selected" : ""}>${X.fmtR(r)}</option>`).join("");
// ③ the practical part on the simulator (online, the student at home) rides inside the practical config:
// prac.sim = {v: 2, lab, k tasks, m minutes for each, x: the chosen experiments}; prac.none when the fixed task is off
const chosenX = () => [...$("f-exps").querySelectorAll("input:checked")].map(i => +i.value);
const simLab = () => { const b = T.banks[$("f-bank").value], own = b && X.simOfBank(b.lab); return {lab: own || $("sx-lab").value, own: !!own}; };
const simPool = () => { const l = simLab(); return X.simPool(l.lab, l.own ? chosenX() : []); };
const simMin = () => Math.min(60, Math.max(2, Math.round(+$("sx-m").value || 8)));
const simK = () => !$("sx-on").checked ? 0 : Math.min(12, simPool().length, Math.max(1, Math.round(+$("sx-k").value || 1)));
const simCfg = p => { const k = simK(), l = simLab(); return !k ? p : Object.assign(p || {none: 1}, {sim: {v: 2, lab: l.lab, k, m: simMin(), x: l.own ? chosenX() : []}}); };
function sxInfo() {
  const l = simLab(), P = simPool(), on = $("sx-on").checked; $("sx-box").hidden = !on; if (l.own) $("sx-lab").value = l.lab; $("sx-lab").disabled = l.own; if (!on) return;
  $("sx-info").innerHTML = P.length ? bi(`المهام المتاحة من التجارب المختارة: ${P.length}، من ${l.own ? "التجارب " + [...new Set(P.map(t => t.x))].join("، ") : "كل تجارب المحاكي"}.`, `Tasks available: ${P.length}${l.own ? ", from experiments " + [...new Set(P.map(t => t.x))].join(", ") : ", from all the simulator's experiments"}.`)
    : `⚠️ ${bi("لا توجد مهمة على المحاكي للتجارب المختارة. اختر تجربة أخرى من خطوة «البنك والتجارب».", "No simulator task for the chosen experiments. Choose another one in the bank and experiments step.")}`;
}
const sxSync = () => { sxInfo(); if ($("sx-on").checked) { const on = document.querySelector("input[name=mode][value=on]"); if (on && !EMBED) on.checked = true; } if (window.qtSync) qtSync(); };
setTimeout(() => { try { sxSync(); } catch (e) {} }, 0);
let pWas = false;
$("sx-on").addEventListener("change", () => { const on = $("sx-on").checked; if (on) pWas = $("p-on").checked; if (on || pWas) { $("p-on").checked = !on; pExp(); } sxSync(); entryUI(); });   // at home there is no lab board: the fixed task is turned off (it can be turned on again)
["sx-k", "sx-m", "sx-lab"].forEach(id => $(id).addEventListener("input", sxSync));
document.querySelectorAll("input[name=mode]").forEach(r => r.addEventListener("change", () => { if (r.checked && r.value !== "on" && $("sx-on").checked) { $("sx-on").checked = false; sxSync(); alert(ar() ? "الامتحان المدمج بالمحاكي يعمل بالإنترنت فقط، فأُلغي." : "The simulator exam works online only, so it was turned off."); } }));
const pCfg = () => $("p-on").checked ? {k: $("p-k").value, v: +$("p-v").value, r1: +$("p-r").value, r2: +$("p-r2").value, tol: +$("p-tol").value || 5, photo: $("p-photo").checked, rand: $("p-rand").checked} : null;
const pExp = () => { const c = pCfg() || {k: $("p-k").value, v: +$("p-v").value, r1: +$("p-r").value, r2: +$("p-r2").value};
  $("p-r2w").hidden = c.k === "I"; $("p-box").style.opacity = $("p-on").checked ? 1 : .4;
  if ($("p-rand").checked) { $("p-exp").innerHTML = bi("ستُختار قيم الجهد والمقاومات لكل طالب على حدة من قيم البورد، ويُصحَّح كل طالب على قيمه.", "Values are chosen per student from the board values and each student is marked on their own values."); return; }
  const sp = X.pracSpec(c, ""); $("p-exp").innerHTML = (c.k === "V" ? bi("الجهد المتوقع على R2: ", "Expected voltage on R2: ") : bi("التيار المتوقع: ", "Expected current: ")) + `<b>${sp.target.toFixed(3)} ${sp.unit}</b>` + `<div style="max-width:320px">${X.circuitSVG(sp)}</div>`; };
["p-v", "p-r", "p-r2", "p-k", "p-on", "p-rand", "p-tol"].forEach(id => { $(id).addEventListener("input", pExp); $(id).addEventListener("change", pExp); }); pExp();
$("f-all").onclick = () => { $("f-exps").querySelectorAll("input").forEach(i => i.checked = true); poolInfo(); };
$("f-none").onclick = () => { $("f-exps").querySelectorAll("input").forEach(i => i.checked = false); poolInfo(); };
$("f-bank").onchange = drawExps;
$("b-file").onchange = async e => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  const m = $("b-msg"); m.hidden = false; m.className = "msg";
  try {
    const b = JSON.parse(await f.text());
    if (!b.id || !b.key || !Array.isArray(b.questions) || !b.questions.every(q => q.id && "a" in q)) throw new Error("format");
    if (!T.db || !T.user || !navigator.onLine) throw new Error("online-required");
    await T.db.collection("examBanks").doc(b.id).set({json: JSON.stringify(b), title: b.title, count: b.questions.length, ownerEmail: lowE(T.user.email), updated: firebase.firestore.FieldValue.serverTimestamp()});
    T.banks[b.id] = b; drawBanks();
    m.className = "msg ok"; m.innerHTML = bi(`تم استيراد ${b.questions.length} سؤالاً.`, `Imported ${b.questions.length} questions.`);
  } catch (err) { m.className = "msg err"; m.innerHTML = bi("الملف ليس بنك أسئلة صالحاً (يجب أن يكون ملف teacher.json فيه الإجابات).", "Not a valid bank file (it must be the teacher.json file with answers)."); }
};

// ---------- entering the exam: board codes and the changing screen code (both optional) ----------
const entryUI = () => { const on = $("f-bd").checked, live = EMBED || document.querySelector("input[name=mode]:checked").value === "on";
  $("f-bdnw").hidden = $("f-bdp").hidden = !on; $("f-bdp").href = "/exam/boards.html?n=" + (+$("f-bdn").value || 10);
  $("f-rot").disabled = !live; if (!live) $("f-rot").checked = false; $("f-rotw").style.opacity = live ? 1 : .5; $("f-lk").options[2].disabled = !live; if (!live && $("f-lk").value === "2") $("f-lk").value = "1"; };
["f-bd", "f-bdn"].forEach(id => $(id).addEventListener("input", entryUI));
// papers kept on the device (the "both" and "offline" modes) are for a trusted personal device only: say so here, not after the last step
const trustedDev = () => { try { return localStorage.getItem("mhk-trusted-device") === "1"; } catch (_) { return false; } };
if (!EMBED && !trustedDev()) {
  document.querySelectorAll("input[name=mode]").forEach(r => { if (r.value === "on") r.checked = true; else { r.disabled = true; r.closest("label").style.opacity = .55; } });
  const box = document.querySelector("input[name=mode]"); if (box) box.closest("div").insertAdjacentHTML("afterend", `<p class="msg" id="f-trust">🔒 ${bi("«كلاهما» و«بدون إنترنت» يحفظان الأسئلة والدرجات على الجهاز، فيعملان على جهازك الشخصي الموثوق فقط. لتفعيلهما سجّل الخروج، ثم ادخل وضع علامة على «هذا جهازي الشخصي — أبقِ حسابي مسجلاً».", "“Both” and “Offline” keep questions and marks on the device, so they work on your own trusted device only. To turn them on, sign out and sign in again with “This is my personal device — keep me signed in” ticked.")}</p>`);
}
document.querySelectorAll("input[name=mode]").forEach(r => r.addEventListener("change", entryUI)); entryUI();
const newTok = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1e6).padStart(6, "0");

// ---------- new exam ----------
// ---------- choosing, not typing: a drop-down over a text or number box; «غير ذلك» opens the box ----------
function pickList(inp, groups, o = {}) {
  if (!inp) return;
  let s = inp._pl; if (!s) { s = inp._pl = document.createElement("select"); s.id = inp.id + "-s"; inp.before(s); inp.addEventListener("sync", () => s._sync()); }
  const G = groups.map(([l, vs]) => [l, vs.map(v => Array.isArray(v) ? v : [String(v), String(v)])]).filter(g => g[1].length), has = v => G.some(g => g[1].some(x => x[0] === v));
  s.innerHTML = (o.ph ? `<option value="">${esc(o.ph)}</option>` : "") + G.map(([l, vs]) => (l ? `<optgroup label="${esc(l)}">` : "") + vs.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join("") + (l ? "</optgroup>" : "")).join("") + `<option value="__o">✏️ ${tx("غير ذلك…", "Other…")}</option>`;
  s._sync = () => { const v = String(inp.value || "").trim(), other = v !== "" && !has(v); s.value = v === "" && o.ph ? "" : other || v === "" ? "__o" : v; inp.hidden = s.value !== "__o"; };
  s.onchange = () => { const ot = s.value === "__o"; inp.hidden = !ot; inp.value = ot ? "" : s.value; ["input", "change"].forEach(t => inp.dispatchEvent(new Event(t))); if (ot) inp.focus(); };
  s._sync();
}
const setVal = (id, v) => { const i = $(id); if (!i) return; i.value = v; i.dispatchEvent(new Event("sync")); };
const num = (id, vals, u) => pickList($(id), [["", vals.map(v => [String(v), v + (u ? " " + u : "")])]]);
num("f-weight", [1, 2, 3, 4, 5, 10, 15, 20, 25, 30, 40, 50, 60, 100], ""); num("f-n", [5, 10, 15, 20, 25, 30, 40, 50], tx("سؤال", "questions")); num("f-dur", [5, 10, 15, 20, 30, 45, 60, 90, 120, 180], tx("دقيقة", "min"));
num("p-v", [1.5, 3, 5, 6, 9, 10, 12, 15, 24], "V"); num("p-tol", [2, 5, 10, 15, 20], "%");

// the study plan (exam/courses.js, made from scripts/curriculum.json), the teacher's own courses first
const YEARS = [["1", "الأولى", "1st"], ["2", "الثانية", "2nd"], ["3", "الثالثة", "3rd"], ["4", "الرابعة", "4th"], ["5", "الخامسة", "5th"]];
const yearName = y => { const x = YEARS.find(k => k[0] === String(y)); return x ? tx("المرحلة " + x[1], x[2] + " year") : ""; };
let MYSUBJ = [];
const courseGroups = yr => [[tx("المقررات التي أدرّسها", "Courses I teach"), [...new Set(MYSUBJ.map(s => s.name))]]].concat((window.EXAM_COURSES || []).filter(([y]) => !yr || y === yr).map(([y, cs]) => [yearName(y), cs.map(c => [c[0], ar() ? c[0] : c[1]])]));
function groupFields(subjects) {
  MYSUBJ = subjects; const i = $("f-subj"); if (!i.value && subjects.length === 1) i.value = subjects[0].name;
  pickList(i, courseGroups(R && R.y.size === 1 ? [...R.y][0] : ""), {ph: tx("— اختر المقرر —", "— Choose the course —")});
}

// ---------- who sits the exam: a list of students to tick, narrowed by year, section and morning/evening ----------
// The list comes from the work group, from one class, or from all the teacher's students. Ticked = sits the exam; for
// anything but a whole class or a whole group the exam lists their emails, and only they can open it.
const SECS = ["أ", "ب", "ج", "د", "هـ", "و"], SHIFTS = [["صباحي", "Morning"], ["مسائي", "Evening"]];
const STG = {"1": ["الأولى", "1", "1st", "first"], "2": ["الثانية", "2", "2nd", "second"], "3": ["الثالثة", "3", "3rd", "third"], "4": ["الرابعة", "4", "4th", "fourth"], "5": ["الخامسة", "5", "5th", "fifth"]};
const stageNo = s => { s = String(s || "").trim().toLowerCase(); return Object.keys(STG).find(k => STG[k].some(x => s === x.toLowerCase() || s.includes(x.toLowerCase()))) || ""; };
const secOf = x => { const s = String(x.section || "").replace(/صباحي|مسائي|الشعبة|شعبة|section|[\s.()\-_–·]/gi, "").toUpperCase(); return ({A: "أ", B: "ب", C: "ج", D: "د", E: "هـ", F: "و", "ا": "أ", "إ": "أ", "ه": "هـ"})[s] || (SECS.includes(s) ? s : ""); };
const shiftOf = x => x.shift || (/مسائي/.test(x.section || "") ? "مسائي" : /صباحي/.test(x.section || "") ? "صباحي" : "");
let PICKERS = null, CLS = [], PROFS = null;
const profs = () => PROFS || (PROFS = T.db.collection("profiles").get().then(q => { const m = new Map(); q.forEach(d => { const x = d.data(), em = lowE(x.email); if (em) m.set(em, {...x, uid: d.id}); }); return m; }).catch(() => new Map()));
async function pickPool() {   // every student this teacher may choose from: email -> profile
  if (PICKERS) return PICKERS;
  const me = lowE(T.user.email), out = new Map(), [P, aq] = await Promise.all([profs(), (T.role === "owner" ? T.db.collection("approved") : T.db.collection("approved").where("by", "==", me)).get().catch(() => ({docs: []}))]);
  const ok = new Set(aq.docs.map(d => d.id)), A = {}; aq.docs.forEach(d => A[d.id] = d.data());
  if (T.role !== "owner") { try { const cq = await T.db.collection("classes").where("ownerEmail", "==", me).get();
    for (const c of cq.docs) (await c.ref.collection("members").where("status", "==", "approved").get()).forEach(m => { const em = lowE(m.data().email); if (em) { ok.add(em); A[em] = A[em] || {name: m.data().name || ""}; } }); } catch (e) {} }
  ok.forEach(em => out.set(em, {...(A[em] || {}), ...(P.get(em) || {}), role: "stu", email: em}));   // no profile yet: name and year from the approval
  return PICKERS = out;
}
// R: the open list. src "" (everyone) | "@group" | "@pick" | a class id; all: email -> student; on: ticked; y, s, h: chosen years, sections, study; add: added one by one
let R = {src: "", all: new Map(), on: new Set(), add: new Set(), y: new Set(), s: new Set(), h: new Set(), a: new Set(), q: ""};
const canSit = x => !x.role || x.role === "stu";
const inFilter = x => (!R.y.size || R.y.has(stageNo(x.stage))) && (!R.s.size || R.s.has(secOf(x))) && (!R.h.size || R.h.has(shiftOf(x))) && (!R.a.size || R.a.has(x.ay || ""));
const filtered = () => !!(R.y.size || R.s.size || R.h.size || R.a.size);
const reTick = () => { R.on = new Set([...R.all].filter(([em, x]) => R.add.has(em) || (canSit(x) && (R.src === "@pick" ? filtered() : true) && inFilter(x))).map(([em]) => em)); };
async function loadRoster(src) {
  const my = R = {src, all: new Map(), on: new Set(), add: new Set(), y: new Set(), s: new Set(), h: new Set(), a: new Set(), q: "", wait: !!src};
  drawRoster(); courseFor(); if (!src) return;
  try {
    if (src === "@pick") my.all = new Map(await pickPool());
    else { const P = await profs(); let l;
      if (src === "@group") { const gp = GRP(); l = gp ? (gp.people ? gp.people() : gp.emails().map(email => ({email}))) : []; }
      else l = (await T.db.collection("classes").doc(src).collection("members").where("status", "==", "approved").get()).docs.map(d => ({...d.data(), uid: d.id, role: "stu"}));
      const c = CLS.find(k => k.id === src) || {};
      l.forEach(m => { const em = lowE(m.email), p = P.get(em) || {}; if (em) my.all.set(em, {stage: c.stage || "", section: c.section || "", shift: c.shift || "", ...Object.fromEntries(Object.entries(p).filter(([, v]) => v)), name: p.name || m.name || em, uid: m.uid || p.uid || "", email: em, role: src === "@group" ? p.role || "" : "stu"}); }); }
  } catch (e) { if (R === my) { my.wait = false; my.err = e.code || String(e); drawRoster(); } return; }
  // a profile may still say "user" for a student approved since; the public role card has the real role
  if (src === "@group") await Promise.all([...my.all.values()].filter(x => x.role !== "stu").map(async x => { try { const d = await T.db.collection("roleOf").doc(await X.sha(x.email)).get(); if (d.exists && d.data().r) x.role = d.data().r; } catch (e) {}
    if (x.role !== "stu") try { if ((await T.db.collection("approved").doc(x.email).get()).exists) x.role = "stu"; } catch (e) {} }));
  if (R !== my) return; my.wait = false; reTick(); drawRoster(); courseFor(); if (LOB) { LOB.seen.clear(); lobMerge(); }
}
// the course list follows the year; a class brings its own course
function courseFor() {
  const c = CLS.find(k => k.id === R.src), i = $("f-subj"); if (c && c.subjectName) i.value = c.subjectName;
  const ys = new Set([...R.on].map(em => stageNo((R.all.get(em) || {}).stage)).filter(Boolean)), y = R.y.size === 1 ? [...R.y][0] : !R.y.size && ys.size === 1 ? [...ys][0] : "";
  if (R.src) $("f-stage").value = y && +y < 5 ? y : ""; $("f-stage").closest("label").hidden = !!R.src;
  pickList(i, courseGroups(R.src ? y : $("f-stage").value), {ph: tx("— اختر المقرر —", "— Choose the course —")});
}
$("f-stage").onchange = () => courseFor();
const rosterSay = (h, ok) => { const m = $("pk-msg"); if (!m) return; m.hidden = !h; m.className = "msg " + (ok ? "ok" : "err"); m.innerHTML = h || ""; };
let pkStop = null;
const camOff = () => { if (pkStop) { pkStop(); pkStop = null; } const v = $("pk-vid"); if (v) v.hidden = true; const b = $("pk-cam"); if (b) b.innerHTML = `📷 ${bi("مسح باركود الطالب", "Scan student QR")}`; };
function drawRoster() {
  const box = $("f-who"); camOff(); if (!R.src) { box.hidden = true; box.innerHTML = ""; return; }
  box.hidden = false; const pick = R.src === "@pick", L = [...R.all.values()], cnt = f => L.filter(f).length;
  if (R.wait) { box.innerHTML = `⏳ ${bi("جارٍ تحميل الطلاب…", "Loading students…")}`; return; }
  if (R.err) { box.innerHTML = `<p class="msg err" style="margin:0">${bi("تعذّر تحميل الطلاب: ", "Could not load the students: ")}${esc(R.err)}</p>`; return; }
  const chips = (k, t, vals) => `<div class="rs-f"><b>${t}</b>${vals.map(([v, l, n]) => `<button type="button" data-f="${k}" data-v="${esc(v)}" aria-pressed="${R[k].has(v)}"${n || R[k].has(v) ? "" : " disabled"}>${esc(l)} <small>${n}</small></button>`).join("")}</div>`;
  const miss = cnt(x => canSit(x) && (!x.stage || (!secOf(x) && !/بدون/.test(x.section || "")) || !shiftOf(x)));
  box.innerHTML = `<b>🎯 ${bi("الطلبة المشمولون بالامتحان", "Students in this exam")}</b> <span class="rbadge" id="rs-n" style="display:inline-block;padding:1px 10px;border-radius:999px;color:#fff;background:#1f7a5a"></span>
    <p class="lead" style="margin:4px 0 8px">${pick ? bi("اضغط المرحلة والشعبة والدراسة فيُحدَّد المطابقون تلقائياً، ثم أضف طالباً أو احذفه من القائمة. لا يدخل الامتحان إلا من عليه علامة ✔.", "Press the year, section and study to tick the matching students, then tick or untick anyone. Only ticked students can enter.")
      : bi("الكل محدَّد. اختر شعبة أو دراسة ليُمتحن طلابها فقط، أو أزل العلامة عن أي طالب، أو اضغط «إلغاء التحديد» ثم اختر طالباً واحداً.", "Everyone is ticked. Press a section or study to keep only those, untick anyone, or clear all and tick one student.")}</p>
    ${L.length ? chips("y", bi("المرحلة", "Year"), YEARS.map(y => [y[0], tx(y[1], y[2]), cnt(x => stageNo(x.stage) === y[0])]))
      + chips("s", bi("الشعبة", "Section"), SECS.map(s => [s, s, cnt(x => secOf(x) === s)])) + chips("h", bi("الدراسة", "Study"), SHIFTS.map(s => [s[0], tx(...s), cnt(x => shiftOf(x) === s[0])]))
      + (() => { const ays = [...new Set(L.map(x => x.ay).filter(Boolean))].sort().reverse(); return ays.length ? chips("a", bi("سنة الانضمام", "Joined in"), ays.map(a => [a, a, cnt(x => x.ay === a)])) : ""; })() : ""}
    ${miss ? `<p class="lead" style="margin:6px 0;font-size:.88em">⚠️ ${bi(`${miss} من الطلاب لم يكملوا المرحلة أو الشعبة أو الدراسة (صباحي/مسائي) في صفحتهم، فلا يظهرون عند الاختيار بها. حدّدهم من القائمة.`, `${miss} students have not filled in year, section or study on their page, so those buttons miss them. Tick them in the list.`)}</p>` : ""}
    ${pick ? `<div class="row" style="flex-wrap:wrap;align-items:flex-end;margin:8px 0"><label style="flex:1 1 200px"><span>${bi("أو أضف باسم المستخدم أو البريد", "Or add by username or email")}</span><input class="rs-q" id="pk-u" dir="ltr" placeholder="@username" autocomplete="off"></label>
      <button class="btn ghost" type="button" id="pk-ua" style="flex:none">${bi("إضافة", "Add")}</button><button class="btn ghost" type="button" id="pk-cam" style="flex:none">📷 ${bi("مسح باركود الطالب", "Scan student QR")}</button><span id="pk-pic"></span></div>
      <video id="pk-vid" hidden playsinline muted style="width:100%;max-width:360px;border-radius:10px"></video>` : ""}
    <p class="msg" id="pk-msg" hidden></p>
    ${L.length ? `<div class="row" style="align-items:center;margin:8px 0"><button class="btn ghost rs-b" type="button" id="rs-all">${bi("تحديد الظاهرين", "Tick all shown")}</button><button class="btn ghost rs-b" type="button" id="rs-none">${bi("إلغاء التحديد", "Clear all")}</button><input type="search" class="rs-q" id="rs-q" placeholder="${tx("ابحث عن طالب", "Find a student")}" aria-label="${tx("ابحث عن طالب", "Find a student")}" value="${esc(R.q)}" style="flex:1 1 160px"></div><div class="rs-l" id="rs-l"></div>`
      : `<p class="msg err" style="margin:0">${pick ? bi("لا يوجد طلاب معتمدون لديك بعد. اقبل طلبات الطلاب، أو أعطهم باركود التسجيل.", "You have no approved students yet.") : R.src === "@group" ? bi("لا يوجد طلاب في المجموعة بعد. أضفهم من قسم «الطلاب».", "The group has no students yet. Add them under Students.") : bi("لا يوجد طلاب مقبولون في هذه الشعبة بعد.", "No accepted students in this class yet.")}</p>`}`;
  box.querySelectorAll("[data-f]").forEach(b => b.onclick = () => { const s = R[b.dataset.f], v = b.dataset.v; s.has(v) ? s.delete(v) : s.add(v); reTick(); drawRoster(); courseFor(); });
  if (L.length) { $("rs-q").oninput = () => { R.q = $("rs-q").value; drawList(); }; $("rs-all").onclick = () => { shown().forEach(x => canSit(x) && R.on.add(x.email)); drawList(); courseFor(); }; $("rs-none").onclick = () => { R.on.clear(); R.add.clear(); drawList(); courseFor(); }; }
  drawList(); if (!pick) return;
  $("pk-ua").onclick = () => { addOne($("pk-u").value); }; $("pk-u").onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); $("pk-ua").click(); } };
  $("pk-pic").appendChild(X.picBtn(t => addOne(t), () => rosterSay(bi("لم أجد باركوداً في الصورة.", "No QR found in the picture.")), "btn ghost"));
  $("pk-cam").onclick = async () => { if (pkStop) return camOff(); const v = $("pk-vid");
    try { v.hidden = false; $("pk-cam").innerHTML = `⏹ ${bi("إيقاف الكاميرا", "Stop camera")}`; pkStop = await X.scanner(v, t => addOne(t, true)); }
    catch (e) { camOff(); rosterSay(bi("تعذّر فتح الكاميرا. استعمل «باركود من صورة».", "Could not open the camera. Use “QR from a picture”.")); } };
}
const shown = () => { const q = lowE(R.q); return [...R.all.values()].filter(x => (q ? lowE([x.name, x.handle, x.email].join(" ")).includes(q) : inFilter(x) || R.on.has(x.email))).sort((a, b) => String(a.name).localeCompare(String(b.name), "ar")); };
function drawList() {
  const n = $("rs-n"), l = $("rs-l"); n.textContent = tx(`${R.on.size} من ${R.all.size}`, `${R.on.size} of ${R.all.size}`); n.style.background = R.on.size ? "#1f7a5a" : "#b3261e"; if (!l) return;
  const V = shown(); l.innerHTML = V.map(x => { const ok = canSit(x), d = [yearName(stageNo(x.stage)), secOf(x) && tx("شعبة ", "Section ") + secOf(x), shiftOf(x)].filter(Boolean).join(" · ");
    return `<label><input type="checkbox" value="${esc(x.email)}"${R.on.has(x.email) ? " checked" : ""}${ok ? "" : " disabled"}><span><b>${esc(x.name || x.email)}</b>${x.handle ? ` <small dir="ltr">@${esc(x.handle)}</small>` : ""}<br><small>${ok ? esc(d) || "⚠️ " + bi("لم يكمل بياناته", "details missing") : `<span style="color:#b3261e">${bi("ليس طالباً موثّقاً بعد، فلا يستطيع دخول الامتحان", "Not an approved student yet, so cannot enter")}</span>`}</small></span></label>`; }).join("") || `<p class="lead" style="margin:0">${bi("لا يوجد طالب مطابق.", "No matching student.")}</p>`;
  l.querySelectorAll("input").forEach(i => i.onchange = () => { i.checked ? R.on.add(i.value) : (R.on.delete(i.value), R.add.delete(i.value)); if (inLob(i.value)) i.checked ? LOB.off.delete(i.value) : LOB.off.add(i.value); n.textContent = tx(`${R.on.size} من ${R.all.size}`, `${R.on.size} of ${R.all.size}`); n.style.background = R.on.size ? "#1f7a5a" : "#b3261e"; courseFor(); });
}
// ---------- the joining QR of an exam that is still being prepared ----------
// Step 1 shows a QR at once. It opens a placeholder exam (exams/{sid} with lobby: 1) that has only an admission code; each verified
// student who scans it lands in exams/{sid}/in/{uid} and appears here ticked. "Create the exam" puts the real exam under the same
// code, so the same QR goes on working and the students' phones move on by themselves.
let LOB = null; const LOBK = () => "exam-lob:" + T.user.uid;
const inLob = em => !!LOB && LOB.people.has(em);
function lobMerge() {   // the students who scanned join the open list of chosen students
  if (!LOB || R.src !== "@pick" || R.wait) return; let n = 0;
  LOB.people.forEach((x, em) => { if (LOB.seen.has(em) && R.all.has(em)) return; if (!R.all.has(em)) R.all.set(em, x); if (!LOB.off.has(em)) { R.on.add(em); R.add.add(em); } LOB.seen.add(em); n++; });
  if (n) { redrawKeepCam(); courseFor(); } }
function lobBox(msg) {
  const b = $("f-lob"); if (EMBED) { b.hidden = true; return; } b.hidden = false;
  if (!LOB) { b.innerHTML = `<b>📲 ${bi("باركود الانضمام إلى الامتحان", "Joining QR for this exam")}</b><p class="lead" style="margin:4px 0 8px">${bi("اعرضه على الطلاب من الآن: من يمسحه وحسابه طالب موثّق ينضاف إلى هذا الامتحان مباشرة، وأنت تكمل بقية الخطوات.", "Show it to the students now: a verified student who scans it is added to this exam at once while you finish the other steps.")}</p>
      <button class="btn blue" type="button" id="lb-on">📲 ${bi("إظهار باركود الانضمام", "Show the joining QR")}</button>${msg ? `<p class="msg err" style="margin:8px 0 0">${msg}</p>` : ""}`;
    $("lb-on").onclick = e => { e.currentTarget.disabled = true; lobOpen(); }; return; }
  const url = X.BASE + "/exam/#j=" + LOB.sid + "&a=" + LOB.code;
  b.innerHTML = `<b>📲 ${bi("باركود الانضمام إلى الامتحان", "Joining QR for this exam")}</b> <span style="display:inline-block;padding:1px 10px;border-radius:999px;color:#fff;background:#1f7a5a" id="lb-n"></span>
    <div style="display:flex;flex-wrap:wrap;gap:14px;align-items:center;margin-top:8px"><div style="width:220px;max-width:100%;background:#fff;border-radius:12px;padding:8px" id="lb-qr">${X.qr(url, 5)}</div>
    <div style="flex:1 1 220px"><p class="lead" style="margin:0 0 8px">${bi("يمسحه الطالب من «دخول امتحان» أو بكاميرا هاتفه، فيظهر اسمه في الأسفل. يبقى الباركود نفسه بعد إنشاء الامتحان.", "Students scan it from Enter an exam or with the phone camera and appear below. The same QR stays after the exam is created.")}</p>
    <div id="lb-l" style="margin:0 0 8px"></div>
    <button class="btn blue" type="button" id="lb-big">🖥️ ${bi("اعرض على شاشة المختبر", "Show on the lab screen")}</button> <button class="btn ghost" type="button" id="lb-off">${bi("إلغاء الباركود", "Cancel the QR")}</button></div></div>`;
  $("lb-big").onclick = () => { $("screen").hidden = false; $("sc-title").innerHTML = bi("انضم إلى الامتحان", "Join the exam"); $("sc-qr").innerHTML = X.qr(url, 8); $("sc-sub").innerHTML = bi("امسح الباركود من تطبيق البوابة ← الامتحان، أو بكاميرا الهاتف", "Scan with the portal app → Exam, or with the phone camera"); try { $("screen").requestFullscreen(); } catch (e) {} };
  $("lb-off").onclick = () => { if (confirm(ar() ? "إلغاء باركود الانضمام؟ يخرج من انضم به من قائمة هذا الامتحان." : "Cancel the joining QR? Students who joined with it leave this exam's list.")) lobCancel(); };
  lobPeople(); }
function lobPeople() { if (!LOB || !$("lb-n")) return; $("lb-n").innerHTML = bi(`انضم: ${LOB.people.size}`, `Joined: ${LOB.people.size}`);
  $("lb-l").innerHTML = LOB.people.size ? "✅ " + [...LOB.people.values()].map(x => esc(x.name)).join("، ") : `<small style="opacity:.75">${bi("لم يمسحه أحد بعد.", "Nobody has scanned it yet.")}</small>`; }
function lobWatch(sid, code) {
  const me = LOB = {sid, code, people: new Map(), seen: new Set(), off: new Set(), stop: null};
  me.stop = T.db.collection("exams").doc(sid).collection("in").onSnapshot(async s => { const P = await profs(), m = new Map();
    s.docs.forEach(d => { const x = d.data(), em = lowE(x.email), p = P.get(em) || {}; if (em) m.set(em, {...p, email: em, uid: d.id, role: "stu", name: p.name || x.name || em}); });
    if (LOB !== me) return; me.people = m; lobPeople(); lobMerge(); }, () => {});
  lobBox();
  // a class or group keeps its own list (whoever scans is admitted beside it); with nothing chosen, the scanned students are the list
  if (!R.src && T.role !== "owner") { $("f-class").value = "@pick"; loadRoster("@pick"); } }
async function lobOpen() {
  const b = T.banks[$("f-bank").value] || Object.values(T.banks)[0], fail = h => { LOB = null; lobBox(h); };
  if (!T.db || !T.user || !navigator.onLine) return fail(bi("باركود الانضمام يحتاج إلى الإنترنت.", "The joining QR needs the internet."));
  if (!b) return fail(bi("لا يوجد بنك أسئلة متاح لك بعد، فلا يمكن فتح امتحان.", "You have no question bank yet, so an exam cannot be opened."));
  const sid = newSid(), ref = T.db.collection("exams").doc(sid), code = Array.from(crypto.getRandomValues(new Uint8Array(12)), v => "abcdefghjkmnpqrstuvwxyz23456789"[v % 31]).join("");
  try {
    await ref.set({lobby: 1, title: {ar: "امتحان قيد الإعداد", en: "Exam being prepared"}, type: "quiz", n: 0, dur: 0, weight: 0, maxExits: 0, status: "open", bank: b.id, classId: "", groupId: "lobby", groupName: "", emails: [lowE(T.user.email)], owner: T.user.uid, ownerEmail: lowE(T.user.email), created: firebase.firestore.FieldValue.serverTimestamp()});
    await ref.collection("priv").doc("a").set({code}); LS.set(LOBK(), sid); lobWatch(sid, code);
  } catch (e) { ref.delete().catch(() => {}); fail(bi("تعذّر فتح باركود الانضمام: ", "Could not open the joining QR: ") + esc(e.code || String(e))); } }
async function lobResume() {   // the page was reloaded while students were joining
  lobBox(); const sid = LS.get(LOBK()); if (!sid || EMBED) return;
  try { const ref = T.db.collection("exams").doc(sid), d = await ref.get(), a = d.exists && d.data().lobby ? await ref.collection("priv").doc("a").get() : null;
    if (a && a.exists) { if (!LOB) lobWatch(sid, a.data().code); } else LS.set(LOBK(), null); } catch (e) {} }
async function lobCancel() { const l = LOB; if (!l) return; l.stop(); LOB = null; LS.set(LOBK(), null);
  l.people.forEach((x, em) => { R.on.delete(em); R.add.delete(em); }); lobBox(); if (R.src) { drawRoster(); courseFor(); }
  const ref = T.db.collection("exams").doc(l.sid);
  try { await Promise.all([...l.people.values()].map(x => ref.collection("in").doc(x.uid).delete())); await ref.collection("priv").doc("a").delete(); await ref.delete(); } catch (e) {} }
const newSid = () => Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, "X");
// redraw the list without closing the camera window the teacher is scanning with
function redrawKeepCam() { const cam = !!pkStop; drawRoster(); if (cam && $("pk-cam")) $("pk-cam").click(); }
// someone who is not on this teacher's lists yet: into this exam, or into one of the teacher's classes (and this exam)
function addOther(p) { R.all.set(p.email, {...p, role: "stu"}); R.on.add(p.email); R.add.add(p.email); redrawKeepCam(); courseFor(); }
function offerOther(p, added) {
  const mine = CLS.filter(c => lowE(c.ownerEmail) === lowE(T.user.email)), nm = esc(p.name), note = p.role && p.role !== "stu" || !p.role ? `<br><small>⚠️ ${bi("لم يظهر أن حسابه طالب موثّق. لا يدخل الامتحان إلا بعد توثيقه.", "This account does not show as a verified student. They can enter only once verified.")}</small>` : "";
  rosterSay((added ? bi(`✅ أُضيف <b>${nm}</b> إلى هذا الامتحان. تستطيع أيضاً ضمّه إلى إحدى شُعبك.`, `✅ <b>${nm}</b> added to this exam. You can also add them to one of your classes.`) : bi(`<b>${nm}</b> ليس من طلابك حالياً. اختر ما تريد:`, `<b>${nm}</b> is not one of your students yet. Choose:`)) + note
    + `<span style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:8px">${added ? "" : `<button class="btn" type="button" id="of-ex">➕ ${bi("إضافة إلى هذا الامتحان", "Add to this exam")}</button>`}
      ${mine.length ? `<select id="of-cl" aria-label="${tx("الشعبة", "Class")}" style="flex:1 1 180px;max-width:320px">${mine.map(c => `<option value="${esc(c.id)}">${esc([c.name, c.subjectName].filter(Boolean).join(" · "))}</option>`).join("")}</select><button class="btn green" type="button" id="of-go">🏫 ${added ? bi("إضافة إلى الشعبة", "Add to the class") : bi("إضافة إلى الشعبة والامتحان", "Add to the class and exam")}</button>`
        : `<small>${bi("لإضافته إلى شعبة، أنشئ شعبة أولاً من «المقررات الدراسية والشُّعب».", "To add them to a class, first make one under Courses and class sections.")}</small>`}</span>`, true);
  if (!added) $("pk-msg").className = "msg";
  const ex = $("of-ex"); if (ex) ex.onclick = () => { addOther(p); $("pk-u").value = ""; offerOther(p, true); };
  const go = $("of-go"); if (go) go.onclick = async () => { const id = $("of-cl").value, c = mine.find(k => k.id === id); go.disabled = true;
    const ref = T.db.collection("classes").doc(id).collection("members").doc(p.uid), done = h => { if (!R.on.has(p.email)) addOther(p); if ($("pk-u")) $("pk-u").value = ""; rosterSay(h, true); };
    try { const m = await ref.get();
      if (m.exists && m.data().status === "approved") return done(bi(`${nm} عضو في ${esc(c.name)} أصلاً، وهو في هذا الامتحان.`, `${nm} is already in ${esc(c.name)} and is in this exam.`));
      if (m.exists) await ref.update({status: "approved"}); else await ref.set({uid: p.uid, email: p.email, name: String(p.name).slice(0, 80), status: "approved", at: firebase.firestore.FieldValue.serverTimestamp()});
      PICKERS = null; if (T.drawClasses) T.drawClasses();
      done(bi(`✅ صار <b>${nm}</b> من طلاب ${esc(c.name)}، وأُضيف إلى هذا الامتحان.`, `✅ <b>${nm}</b> is now in ${esc(c.name)} and in this exam.`));
    } catch (e) { if (e.code !== "permission-denied") { go.disabled = false; return rosterSay(esc(e.code || String(e))); }
      done(bi(`أُضيف <b>${nm}</b> إلى هذا الامتحان. أما الشعبة فلم تُضفه قاعدة البيانات مباشرة: أعطه رمز الانضمام <b dir="ltr">${esc(c.code || "")}</b> ثم اقبل طلبه.`, `<b>${nm}</b> is in this exam. The database did not add them to the class directly: give them the join code <b dir="ltr">${esc(c.code || "")}</b> and accept the request.`)); } };
}
// one student by @username, email or the QR of their page
async function addOne(raw, live) {
  raw = String(raw || "").trim(); if (!raw) return;
  const mi = raw.match(/\/(?:account|exam\/me)\.html\?(?:[^#]*&)?id=([A-Za-z0-9]{10,128})(?:[&#]|$)/), mu = raw.match(/[?&]u=([a-z0-9_.]{3,20})/i), em0 = raw.match(/[\w.+-]+@[\w-]+\.[\w.]+/), h = mu ? mu[1].toLowerCase() : raw.replace(/^@/, "").toLowerCase(); let em = em0 ? lowE(em0[0]) : "", nm = "", pr = null;
  try {
    // the QR of a person's page holds their profile id
    if (mi) { pr = (await T.db.collection("profiles").doc(mi[1]).get()).data() || {}; em = lowE(pr.email); nm = pr.name || ""; if (!em) return rosterSay(bi("هذا الباركود لحساب لم يفتح صفحته بعد. اطلب من الطالب فتح «صفحتي» ثم أعد المسح.", "This account has not opened its page yet. Ask the student to open My page, then scan again.")); pr.uid = mi[1]; }
    if (!em) { if (!/^[a-z0-9_.]{3,20}$/.test(h)) return rosterSay(bi("اكتب اسم المستخدم مثل @ali_k، أو البريد، أو امسح باركود صفحة الطالب.", "Type a username like @ali_k or an email, or scan the student's page QR."));
      const hd = await T.db.collection("handles").doc(h).get(); if (!hd.exists) return rosterSay(bi(`لا يوجد مستخدم باسم @${esc(h)}.`, `No user @${esc(h)}.`));
      const x = (await T.db.collection("profiles").doc(hd.data().uid).get()).data() || {}; em = lowE(x.email); nm = x.name || ""; pr = {...x, uid: hd.data().uid}; if (!em) return rosterSay(bi("لم أجد بريد هذا المستخدم.", "Could not find this user's email.")); }
    if (R.src !== "@pick") return; const x = R.all.get(em);
    if (x) { R.on.add(em); R.add.add(em); if (inLob(em)) LOB.off.delete(em); drawList(); courseFor(); if (!live && $("pk-u")) $("pk-u").value = ""; return rosterSay(bi(`✅ أُضيف ${esc(x.name || em)}.`, `✅ Added ${esc(x.name || em)}.`), true); }
    if (em === lowE(T.user.email)) return rosterSay(bi("هذا حسابك أنت.", "That is your own account."));
    if (T.role === "owner") return rosterSay(bi(`${esc(nm || em)} ليس طالباً موثّقاً بعد، فلا يستطيع دخول الامتحانات.`, `${esc(nm || em)} is not an approved student yet.`));
    if (!pr) pr = (await profs()).get(em);
    if (!pr || !pr.uid) return rosterSay(bi(`لا يوجد حساب في التطبيق بالبريد ${esc(em)}.`, `No app account with ${esc(em)}.`));
    pr = {...pr, email: em, name: nm || pr.name || em};
    if (mi) { addOther(pr); offerOther(pr, true); } else offerOther(pr);   // scanned in person: straight in; found by a search: the teacher chooses
  } catch (e) { rosterSay(esc(e.code || String(e))); }
}
// in words: who sits the exam
const whoText = () => { const c = CLS.find(k => k.id === R.src), f = [...YEARS.filter(y => R.y.has(y[0])).map(y => yearName(y[0])), ...[...R.s].map(s => tx("شعبة ", "Section ") + s), ...SHIFTS.filter(s => R.h.has(s[0])).map(s => tx(...s))];
  if (!R.src) return tx("كل الطلاب الموثّقين", "All approved students");
  const base = R.src === "@group" ? tx("المجموعة: ", "Group: ") + ((GRP() || {}).name || "") : c ? tx("الشعبة: ", "Class: ") + c.name : "";
  if (LOB && R.src === "@pick" && !R.on.size) return tx("من يمسح باركود الانضمام", "Whoever scans the joining QR");
  if (R.on.size === 1 && !LOB) { const x = R.all.get([...R.on][0]) || {}; return tx("طالب واحد: ", "One student: ") + (x.name || x.email); }
  return [base, ...f].filter(Boolean).join(" · ") || tx("طلبة محددون", "Chosen students"); };
const everyone = () => !filtered() && [...R.all.values()].filter(canSit).every(x => R.on.has(x.email));
// what is still missing in a step of the form (0 who, 1 bank, 2 practical, 3 settings); "" when complete
function missing(step) {
  if (step === 0) {
    if (R.wait) return bi("انتظر حتى يكتمل تحميل الطلاب.", "Wait until the students are loaded.");
    if (!R.src && T.role !== "owner") return bi("اختر من يُمتحن: إحدى شُعبك، أو طلبة محددين.", "Choose who sits the exam: one of your classes, or chosen students.");
    if (R.src && !R.on.size && !LOB) return bi("حدّد طالباً واحداً على الأقل.", "Tick at least one student.");
    if (R.on.size > 300 && !(everyone() && R.src[0] !== "@")) return bi("الحد الأعلى 300 طالب في الامتحان الواحد.", "At most 300 students per exam.");
    if (!$("f-subj").value.trim()) return bi("اختر المقرر الدراسي (أو «غير ذلك» واكتبه).", "Choose the course (or Other and type it).");
  }
  if (step === 1) {
    if (!T.banks[$("f-bank").value]) return bi("لا يوجد بنك أسئلة متاح لك. ابنِ بنكاً من «بنوك الأسئلة»، أو اطلب من المطور تخصيص بنك مادتك.", "No question bank is available to you. Build one under Question banks, or ask the developer for your subject's bank.");
    const a = [...$("f-exps").querySelectorAll("input")]; if (a.length && !a.some(i => i.checked)) return bi("اختر تجربة واحدة على الأقل.", "Choose at least one experiment.");
  }
  if (step === 2 && $("sx-on").checked && !simPool().length) return bi("لا توجد مهمة على المحاكي للتجارب المختارة. اختر تجربة أخرى، أو ألغِ الامتحان المدمج بالمحاكي.", "There is no simulator task for the chosen experiments. Choose another experiment, or turn the simulator off.");
  if (step === 3) { if (!(+$("f-n").value > 0) || !(+$("f-dur").value > 0) || !(+$("f-weight").value >= 0)) return bi("أكمل عدد الأسئلة والوقت والدرجة.", "Fill in the questions, time and marks."); }
  return "";
}
// the last step: everything chosen, in one table, before the exam is made
function summary() {
  const b = T.banks[$("f-bank").value]; if (!b) return "";
  const on = [...$("f-exps").querySelectorAll("input:checked")].map(i => i.value), pool = b.questions.filter(q => !on.length || on.includes(String(q.x))).length, n = Math.min(+$("f-n").value || 10, pool), w = +$("f-weight").value || 0, mode = EMBED ? "on" : document.querySelector("input[name=mode]:checked").value;
  const sk = simK(), sm = simMin(), mins = +$("f-dur").value + sk * sm, tq = n + (pCfg() ? 2 : 0) + sk * X.SIM_PT, V = id => { const s = $(id), o = s.options[s.selectedIndex]; return o ? o.textContent : ""; };
  const row = (a, e, v) => `<div><span>${bi(a, e)}</span><b>${v}</b></div>`;
  return `<div class="meta">${row("الطلبة", "Students", esc(whoText()) + (R.src ? ` (${R.on.size})` : ""))}${row("المقرر", "Course", esc($("f-subj").value))}${row("بنك الأسئلة", "Bank", bi(esc(b.title.ar), esc(b.title.en)))}${row("التجارب", "Experiments", on.length)}${row("النوع", "Type", bi(...X.typeName($("f-type").value)))}${row("الأسئلة", "Questions", n + (pCfg() ? " + " + bi("السؤال العملي", "practical") : ""))}${sk ? row("العملي على المحاكي", "On the simulator", bi(`${sk} × ${X.mins(sm)}، كل مهمة بـ ${X.SIM_PT} أسئلة`, `${sk} × ${sm} min, each counts as ${X.SIM_PT}`)) : ""}${row(sk ? "الوقت الكلي" : "الوقت", sk ? "Total time" : "Time", bi(mins + " دقيقة", mins + " min"))}${row("الدرجة", "Marks", `${w} <small style="font-weight:500">(${bi("لكل إجابة", "each")} ${tq ? +(w / tq).toFixed(2) : 0})</small>`)}${row("العملي والنظري", "Practical and theory", esc(V("f-pr")))}${row("الخروج المسموح", "Exits allowed", $("f-x").value)}${row("تأمين الهاتف", "Phone security", bi(...GUARD.LV[mode === "on" ? +$("f-lk").value : Math.min(1, +$("f-lk").value)]))}${$("f-bd").checked ? row("اللوحات المختبرية", "Lab boards", esc($("f-bdn").value)) : ""}${$("f-rot").checked && mode === "on" ? row("باركود الشاشة", "Screen code", bi("يتجدد كل 30 ثانية", "changes every 30 s")) : ""}</div>
    ${n < +$("f-n").value ? `<p class="msg err">${bi(`طلبت ${$("f-n").value} سؤالاً والمتاح في التجارب المختارة ${pool} فقط.`, `You asked for ${$("f-n").value} but the chosen experiments have only ${pool}.`)}</p>` : ""}
    ${R.src && mode === "off" ? `<p class="msg err">${bi("تنبيه: في وضع «بدون إنترنت» لا يستطيع النظام منع غير المحددين من فتح الامتحان. نتيجة من هو خارج القائمة تظهر بعلامة تحذير.", "Note: offline, others cannot be stopped from opening the exam. A result from outside the list is flagged.")}</p>` : ""}`;
}
// a new exam with the settings of an earlier one (the students are chosen again)
function repeatExam(c) {
  if (T.banks[c.bank]) $("f-bank").value = c.bank; drawExps(); const f = (c.filter || []).map(Number); $("f-exps").querySelectorAll("input").forEach(i => i.checked = !f.length || f.includes(+i.value));
  $("f-type").value = c.type || "quiz"; setVal("f-weight", c.weight ?? 5); setVal("f-n", c.n || 10); setVal("f-dur", c.dur || 10); if (c.pr != null) $("f-pr").value = String(c.pr); $("f-x").value = String(c.maxExits ?? 1); $("f-nb").checked = !!c.nb; $("f-tm").value = c.qt ? "q" : "all"; if (c.qt) setVal("f-qt", c.qt); if (window.qtSync) qtSync();
  $("f-bd").checked = !!c.bd; if (c.bd) $("f-bdn").value = c.bd; $("f-rot").checked = !!c.rot; $("f-lk").value = String(c.lk || 0); entryUI();
  $("p-on").checked = !!c.prac && !c.prac.none; $("sx-on").checked = !!(c.prac && c.prac.sim); if (c.prac && c.prac.sim) { $("sx-lab").value = c.prac.sim.lab; setVal("sx-k", c.prac.sim.k); setVal("sx-m", c.prac.sim.m || 8); if (c.prac.sim.b) setVal("f-dur", c.prac.sim.b); } sxSync(); if (c.prac && !c.prac.none) { $("p-k").value = c.prac.k || "I"; setVal("p-v", c.prac.v); $("p-r").value = String(c.prac.r1); $("p-r2").value = String(c.prac.r2); setVal("p-tol", c.prac.tol); $("p-photo").checked = !!c.prac.photo; $("p-rand").checked = !!c.prac.rand; }
  if (c.subject) $("f-subj").value = c.subject; pExp(); poolInfo(); courseFor();
  const t = document.querySelector('.tnav [data-tab="new"]'); if (t) t.click(); if (window.MHKWizard) MHKWizard(0);
}
window.MHKExam = {missing, summary};
["change", "click"].forEach(t => $("f-new").addEventListener(t, e => { if (!e.target.closest("[data-go],[type=submit]")) $("f-err").hidden = true; }));
// who and what, kept with every exam record whatever its mode

// ---------- per-question timing: each theory question gets qt seconds, each practical one four times that ----------
const qtSec = () => Math.min(600, Math.max(10, Math.round(+$("f-qt").value || 45)));
const qtTotal = (n, pr, prac) => { const p = Math.round(n * (pr == null ? 0.6 : pr)), t = n - p, q = qtSec(); return Math.ceil(((p + (prac ? 2 : 0)) * 4 * q + t * q) / 60) + 1; };
window.qtSync = () => { const on = $("f-tm").value === "q"; $("f-qtw").hidden = !on; $("f-dur").disabled = on; $("f-nb").disabled = on; if (on) $("f-nb").checked = true;
  if (on) { const n = +$("f-n").value || 10, pr = +$("f-pr").value, q = qtSec(), tot = qtTotal(n, pr, !!($("p-on") && $("p-on").checked)); $("f-dur").value = tot;
    $("f-qti").innerHTML = bi(`النظري ${q} ثانية، العملي ${4 * q} ثانية (${Math.round(4 * q / 6) / 10} دقيقة). المجموع نحو ${tot} دقيقة. ينتقل الطالب تلقائياً إلى السؤال التالي حين ينتهي وقت السؤال، ولا يرجع إلى سؤال سابق.`, `Theory ${q}s, practical ${4 * q}s. About ${tot} min in all. The student moves on automatically when a question's time ends and cannot go back.`); } };
["f-tm", "f-qt", "f-n", "f-pr"].forEach(id => { const e = document.getElementById(id); if (e) e.addEventListener(e.tagName === "SELECT" ? "change" : "input", () => qtSync()); });
setTimeout(() => { try { qtSync(); } catch (e) {} }, 0);
const extra = c => ({...(c.nb ? {nb: 1} : {}), ...(c.qt ? {qt: c.qt} : {}), subject: c.subject || "", stage: c.stage || "", who: c.who || "", ...(c.groupId ? {groupId: c.groupId, groupName: c.groupName || "", emails: c.emails || []} : {}), ...(c.only ? {only: 1} : {}), ...(c.fromClass ? {fromClass: c.fromClass} : {}), ...(c.cls ? {cls: c.cls} : {}), ...(c.review ? {review: 1} : {})});
// the new exam's code goes into the section's record, so its students find it on their page with its details (exam/me.js).
// Chosen students can be from any of the teacher's sections: the code goes to all of them, and the database shows the exam only to those chosen.
async function announce(sid, cfg) {
  const now = Date.now(), one = cfg.classId || cfg.fromClass, L = CLS.filter(c => one ? c.id === one : c.ownerEmail === lowE(T.user.email));
  await Promise.all(L.map(c => { const live = Object.fromEntries(Object.entries(c.live || {}).filter(([, t]) => now - t < 864e5)); live[sid] = now; c.live = live;
    return T.db.collection("classes").doc(c.id).update({live}).catch(e => console.warn("announce", e.code || e)); }));
}
$("f-new").onsubmit = async e => {
  e.preventDefault(); $("f-err").hidden = true;
  for (const k of [0, 1, 2, 3]) { const m = missing(k); if (m) { if (window.MHKWizard) MHKWizard(k); $("f-err").hidden = false; $("f-err").innerHTML = m; return; } }
  const b = T.banks[$("f-bank").value], on = [...$("f-exps").querySelectorAll("input:checked")].map(i => +i.value);
  const filter = on.length ? on : null;
  const pool = b.questions.filter(q => !filter || filter.includes(q.x)).length;
  const n = Math.min(+$("f-n").value || 10, pool);
  const cfg = {paperV: 1, bank: b.id, lab: b.lab, title: b.title, type: $("f-type").value, weight: +$("f-weight").value || 0, n, dur: Math.max(1, Math.round(+$("f-dur").value || 10)), maxExits: +$("f-x").value, classId: "", subject: $("f-subj").value.trim().slice(0, 100), nb: $("f-nb").checked || $("f-tm").value === "q" ? 1 : 0, ...($("f-tm").value === "q" ? {qt: qtSec()} : {}), stage: $("f-stage").value, prac: simCfg(pCfg()), pr: +$("f-pr").value, filter, exps: (filter || []).map(k => ({k: String(k), ar: ((b.experiments || {})[k] || [""])[0], en: ((b.experiments || {})[k] || ["", ""])[1]}))};
  const mode = EMBED ? "on" : document.querySelector("input[name=mode]:checked").value, gp = GRP();
  if (cfg.qt) cfg.qtx = 3600;   // students may start up to an hour after the teacher; each one's clock runs from their own start
  if (LOB && mode !== "on") { $("f-err").hidden = false; $("f-err").innerHTML = bi("باركود الانضمام يعمل مع «بالإنترنت» فقط. غيّر طريقة الاتصال في خطوة الإعدادات، أو ألغِ باركود الانضمام في الخطوة الأولى.", "The joining QR works with Online only. Change the connection in Settings, or cancel the QR in step 1."); return; }
  if (cfg.qt) cfg.dur = qtTotal(cfg.n, cfg.pr, !!cfg.prac && !cfg.prac.none);   // the whole paper's time, as a ceiling behind the per-question clocks
  const sim = cfg.prac && cfg.prac.sim; if (sim) { sim.b = cfg.dur; cfg.dur += sim.k * sim.m; }   // the simulator's minutes come on top of the questions' time
  if ($("f-bd").checked) cfg.bd = Math.min(40, Math.max(1, Math.round(+$("f-bdn").value || 10)));
  if (mode === "on" && $("f-rot").checked) cfg.rot = 1;
  { const lk = mode === "on" ? +$("f-lk").value : Math.min(1, +$("f-lk").value); if (lk) cfg.lk = lk; }
  cfg.review = 1;   // the teacher checks each paper before its mark goes to the student
  // the students: a whole class by its id; a whole group, a part of either, or chosen students by their emails
  if (R.src) { const all = everyone(), cl = CLS.find(k => k.id === R.src), emails = [...R.on];
    Object.assign(cfg, {who: whoText().slice(0, 160), section: [...R.s].join("، "), shift: [...R.h].join("، ")});
    // the class as it is today goes into the exam and then into each mark, so the mark sheet stays whole if the class is deleted later
    if (cl) cfg.cls = {name: cl.name || "", stage: cl.stage || "", section: cl.section || "", shift: cl.shift || "", subject: cl.subjectName || ""};
    if (cl && all) cfg.classId = cl.id;
    else if (R.src === "@group") Object.assign(cfg, {groupId: gp.id, groupName: gp.name, emails, ...(all ? {} : {only: 1})});
    else Object.assign(cfg, {groupId: "pick-" + Math.random().toString(36).slice(2, 10), groupName: cl ? cl.name : cfg.who, emails: emails.length ? emails : [lowE(T.user.email)], only: 1, ...(cl ? {fromClass: cl.id} : {})}); }
  if (mode === "on") {
    if (!T.db || !T.user || !navigator.onLine) { $("f-err").hidden = false; $("f-err").innerHTML = bi("لا يوجد إنترنت. اختر «بدون إنترنت».", "No internet. Choose offline."); return; }
    const lob = LOB, ref = T.db.collection("exams").doc(lob ? lob.sid : newSid());
    try {
      if (lob) { if (R.src === "@pick") for (const [em, x] of lob.people) { if (!R.on.has(em)) await ref.collection("in").doc(x.uid).delete().catch(() => {}); }   // unticked after scanning
        await ref.delete().catch(async e => { if (await ref.get().then(d => d.exists).catch(() => false)) throw e; }); }   // the placeholder gives way to the real exam under the same code; its admission list stays
      await ref.set({...cfg, status: "open", owner: T.user.uid, ownerEmail: lowE(T.user.email), created: firebase.firestore.FieldValue.serverTimestamp()});
      await ref.collection("key").doc("k").set({k: b.key});
      if (lob) { lob.stop(); LOB = null; LS.set(LOBK(), null); lobBox(); }
      // the changing code needs the new database rules; without them the exam goes on with a fixed code
      if (cfg.rot) await ref.collection("gate").doc("g").set({t: [newTok()]}).catch(async () => { await ref.update({rot: 0});
        alert(ar() ? "أُنشئ الامتحان بباركود ثابت، لأن قواعد قاعدة البيانات الجديدة لم تُنشر بعد." : "The exam was made with a fixed code, because the new database rules are not published yet."); });
    } catch (err) {
      $("f-err").hidden = false;
      $("f-err").innerHTML = (err && err.code) === "permission-denied" && cfg.groupId
        ? bi("رفضت قاعدة البيانات إنشاء امتحان للمجموعة: قواعد الامتحانات الجديدة لم تُنشر بعد. حتى تُنشر اختر إحدى شُعبك بدل المجموعة.", "The database refused a group exam: the new exam rules are not published yet. Until then choose one of your classes.")
        : (err && err.code) === "permission-denied"
        ? bi("رفضت قاعدة البيانات الإنشاء: قواعد Firebase الخاصة بالامتحانات لم تُنشر بعد. انسخ ملف firestore.rules من المستودع والصقه في Firebase Console ← Firestore ← Rules ثم اضغط Publish. حتى ذلك الحين اختر «بدون إنترنت».", "The database refused: the exam rules are not published in Firebase yet. Paste firestore.rules into Firebase Console → Firestore → Rules and press Publish. Until then use offline mode.")
        : bi("تعذّر إنشاء الامتحان عبر الإنترنت: ", "Could not create the online exam: ") + esc((err && (err.code || err.message)) || String(err));
      $("f-err").scrollIntoView({behavior: "smooth", block: "center"}); return;
    }
    await announce(ref.id, cfg);
    location.hash = "s=" + ref.id; openOnline(ref.id);
  } else {
    let trusted=false; try{trusted=localStorage.getItem("mhk-trusted-device")==="1"}catch(_){}
    if(!trusted){$("f-err").hidden=false;$("f-err").innerHTML=bi("لحماية الأسئلة والدرجات، الامتحان دون الإنترنت متاح فقط على جهاز شخصي موثوق. استخدم الوضع المتصل في المختبر.","Offline examinations are available only on a trusted personal device. Use online mode in shared labs.");return;}
    const hyb = mode === "both", sid = (hyb ? "HYB" : "OFF") + Math.random().toString(36).slice(2, 7).toUpperCase();
    if (hyb) {
      cfg.hyb = true;
      // the online channel: students who have internet drop their result code into exams/{sid}/sub/{uid}
      try {
        if (!T.db || !T.user || !navigator.onLine) throw {code: "offline"};
        await T.db.collection("exams").doc(sid).set({title: cfg.title, type: cfg.type, n: cfg.n, dur: cfg.dur, weight: cfg.weight, status: "hybrid", bank: cfg.bank, classId: cfg.classId || "", ...extra(cfg), owner: T.user.uid, ownerEmail: lowE(T.user.email), created: firebase.firestore.FieldValue.serverTimestamp()});
        await announce(sid, cfg);
      } catch (err) { cfg.hybOff = true; alert(ar() ? "لا يوجد إنترنت عندك الآن، لذلك سيعمل هذا الامتحان بالباركود فقط." : "No internet right now, so this exam will use result codes only."); }
    }
    const s = {sid, cfg, created: Date.now(), results: {}};
    LS.set("exam-offsess-" + sid, s); const list = localSessions(); list.unshift(sid); LS.set("exam-offlist:" + T.user.uid, list);
    location.hash = "off=" + sid; openOffline(sid);
  }
};

// ---------- history ----------
// every exam of this teacher (this device's offline/"both" sessions + online ones), newest first
async function allExams() {
  const rows = [], seen = new Set();
  (localSessions()).forEach(sid => { const s = LS.get("exam-offsess-" + sid); if (s) { seen.add(sid); rows.push({sid, t: s.created, title: s.cfg.title, local: true, online: !!(s.cfg.hyb && !s.cfg.hybOff)}); } });
  if (T.db && T.user) { try { const q = await (T.role === "owner" ? T.db.collection("exams") : T.db.collection("exams").where("ownerEmail", "==", lowE(T.user.email))).limit(100).get();
    q.forEach(d => { if (seen.has(d.id)) return; const e = d.data(); if (e.lobby) return; rows.push({sid: d.id, t: e.created ? e.created.toMillis() : Date.now(), title: e.title, local: false, online: true}); }); } catch (e) {} }
  return rows.sort((a, b) => b.t - a.t);
}
// Keep historical exams and marks; never delete records when creating an exam.
async function drawHistory() {
  const rows = [];
  (localSessions()).forEach(sid => { const s = LS.get("exam-offsess-" + sid); if (s) rows.push({t: s.created, title: s.cfg.title, type: s.cfg.type, cfg: s.cfg, mode: "off", st: Object.keys(s.results).length + " " + (ar() ? "نتيجة" : "results"), href: "#off=" + sid}); });
  if (T.db && T.user) { try { const q = await (T.role === "owner" ? T.db.collection("exams") : T.db.collection("exams").where("ownerEmail", "==", lowE(T.user.email))).limit(60).get();
    q.forEach(d => { const e = d.data(); if (e.lobby) return; rows.push({t: e.created ? e.created.toMillis() : 0, title: e.title, type: e.type, cfg: e, mode: "on", st: e.status, href: "#s=" + d.id}); }); } catch (e) {} }
  rows.sort((a, b) => b.t - a.t);
  const seenH = new Set(); for (let i = rows.length - 1; i >= 0; i--) { const id = new URLSearchParams(rows[i].href.slice(1)); const k = id.get("s") || id.get("off"); if (rows[i].mode === "on" && (localSessions()).includes(k)) rows.splice(i, 1); }

  const stName = s => ({open: bi("مفتوح للتسجيل", "Open"), running: bi("جارٍ", "Running"), ended: bi("انتهى", "Ended"), hybrid: bi("يستلم النتائج", "Receiving")}[s] || esc(s));
  const fs = $("h-fs"), ft = $("h-ft"), subs = [...new Set(rows.map(r => r.cfg.subject).filter(Boolean))], keep = fs.value;
  fs.innerHTML = `<option value="">${tx("كل المقررات", "All courses")}</option>` + subs.map(x => `<option>${esc(x)}</option>`).join(""); if (subs.includes(keep)) fs.value = keep;
  ft.options[0].textContent = tx("كل الأنواع", "All types");
  const draw = () => { const V = rows.filter(r => (!fs.value || r.cfg.subject === fs.value) && (!ft.value || r.type === ft.value));
    $("h-rows").innerHTML = V.length ? V.map(r => `<tr><td>${r.t ? fmtDate(r.t) : ""}</td><td><b>${esc(r.cfg.subject || "")}</b>${r.cfg.subject ? "<br>" : ""}<small>${bi(esc(r.title.ar), esc(r.title.en))}</small></td><td>${esc(r.cfg.who || r.cfg.groupName || "")}</td><td>${bi(...X.typeName(r.type))}<br><small>${r.cfg.n || ""} ${bi("سؤال", "q")} · ${r.cfg.dur || ""} ${bi("د", "min")}</small></td><td>${r.mode === "on" ? "🌐" : "📴"} ${stName(r.st)}</td><td style="white-space:nowrap"><a class="btn ghost" style="min-height:36px;padding:6px 12px" href="${r.href}">${bi("فتح", "Open")}</a> <button class="btn ghost" type="button" data-rep="${rows.indexOf(r)}" style="min-height:36px;padding:6px 12px">🔁 ${bi("تكرار", "Repeat")}</button></td></tr>`).join("")
      : `<tr><td colspan="6">${bi("لا توجد امتحانات.", "No exams.")}</td></tr>`;
    $("h-rows").querySelectorAll("[data-rep]").forEach(b => b.onclick = () => repeatExam(rows[+b.dataset.rep].cfg));
    $("h-rows").querySelectorAll("a").forEach(a => a.onclick = e => { e.preventDefault(); location.hash = a.getAttribute("href").slice(1); const h = new URLSearchParams(location.hash.slice(1)); h.get("s") ? openOnline(h.get("s")) : openOffline(h.get("off")); }); };
  fs.onchange = ft.onchange = draw; draw();
}
$("s-close").onclick = () => { T.unsub.forEach(f => f()); T.unsub = []; stopScan(); T.sess = null; history.replaceState(null, "", location.pathname); $("v-sess").hidden = true; $("v-home").hidden = false; drawHistory(); };

// ---------- session (shared) ----------
function sessHeader(cfg, code, joinUrl, sub) {
  if (T.sess.mode !== "on") { const ad = $("s-adm"); if (ad) ad.remove(); }
  $("v-home").hidden = true; $("v-sess").hidden = false; if (!T.sess.shown) { T.sess.shown = true; scrollTo(0, 0); }
  $("s-title").innerHTML = bi(esc(cfg.title.ar) + " · " + X.typeName(cfg.type)[0], esc(cfg.title.en) + " · " + X.typeName(cfg.type)[1]);
  $("s-sub").innerHTML = sub;
  joinQR(cfg, joinUrl, code);
  $("s-meta").innerHTML = `${cfg.subject ? `<div><span>${bi("المقرر", "Course")}</span><b>${esc(cfg.subject)}</b></div>` : ""}${cfg.who ? `<div><span>${bi("الطلبة", "Students")}</span><b>${esc(cfg.who)}${cfg.emails ? ` (${cfg.emails.length})` : ""}</b></div>` : ""}<div><span>${bi("الأسئلة", "Questions")}</span><b>${cfg.n}${cfg.pr != null ? ` <small style="font-weight:500">(${Math.round(cfg.pr * 100)}% ${bi("عملي", "practical")})</small>` : ""}</b></div><div><span>${bi("الوقت", "Time")}</span><b id="m-dur">${bi(cfg.dur + " د", cfg.dur + " min")}</b></div><div><span>${bi("الخروج المسموح", "Exits allowed")}</span><b>${cfg.maxExits}</b></div><div><span>${bi("الدرجة", "Marks")}</span><b>${cfg.weight}</b></div><div><span>${bi("الوقت المتبقي", "Time left")}</span><b id="m-left">—</b></div>${expsHTML(cfg)}${cfg.prac && cfg.prac.sim ? `<div style="grid-column:1/-1"><span>${bi("الامتحان المدمج بالمحاكي", "Simulator exam")}</span><b style="font-size:14.5px;font-weight:500">${bi(`${cfg.prac.sim.k} مهام على ${(X.SIMLABS[cfg.prac.sim.lab] || {}).ar || cfg.prac.sim.lab}`, `${cfg.prac.sim.k} tasks on the ${(X.SIMLABS[cfg.prac.sim.lab] || {}).en || cfg.prac.sim.lab}`)}</b></div>` : ""}${cfg.prac && !cfg.prac.none ? `<div style="grid-column:1/-1"><span>${bi("السؤال العملي الأول", "Practical first question")}</span><b style="font-size:14.5px;font-weight:500">${bi(...X.PK[cfg.prac.k || "I"])} · ${cfg.prac.rand ? bi("قيم مختلفة لكل طالب", "values per student") : `${cfg.prac.v} V · ${X.fmtR(cfg.prac.r1)}${cfg.prac.k !== "I" ? " · " + X.fmtR(cfg.prac.r2) : ""}`} · ±${cfg.prac.tol}%${cfg.prac.photo ? " · 📷" : ""}</b></div>` : ""}`;
  const gp = GRP(); let sb = $("s-grp"); if (sb) sb.remove();
  // a code sent to the chat stays the same, so it cannot open an exam whose code changes on the lab screen
  if (gp && T.sess.mode === "on" && cfg.status !== "ended" && cfg.rot) $("s-screen").insertAdjacentHTML("afterend", `<div id="s-grp" style="margin-top:8px"><p class="msg" style="margin:0">🔄 ${bi("رمز هذا الامتحان متغيّر، فيدخله الطلاب بمسح شاشة المختبر فقط، ولا يُرسل باركوده إلى المحادثة.", "This exam has a changing code: students enter by scanning the lab screen only, so it cannot be sent to the chat.")}</p></div>`);
  else if (gp && T.sess.mode === "on" && cfg.status !== "ended" && (!cfg.groupId || cfg.groupId === gp.id)) {
    $("s-screen").insertAdjacentHTML("afterend", `<div id="s-grp" style="margin-top:8px"><button class="btn" type="button">📤 ${bi("إرسال الباركود إلى المحادثة", "Send the code to the chat")}</button><p class="msg ok" style="margin:8px 0 0" hidden></p></div>`);
    sb = $("s-grp"); const b = sb.querySelector("button"), m = sb.querySelector("p"), done = () => { m.hidden = false; m.innerHTML = bi("وصل الباركود إلى محادثة المجموعة.", "The code is in the group chat."); b.innerHTML = "📤 " + bi("إرسال مرة أخرى", "Send again"); };
    if (T.sess.sent) done();
    b.onclick = async () => { b.disabled = true; try {
        await gp.send(`📝 ${cfg.subject || cfg.title.ar} · ${X.typeName(cfg.type)[0]}\n${cfg.only ? "👤 " + cfg.who + "\n" : ""}${cfg.n} سؤال · ${cfg.dur} دقيقة · الدرجة ${cfg.weight}\n${X.BASE}/exam/#j=${code}&g=${gp.id}`);
        T.sess.sent = true; done(); } catch (e) { m.hidden = false; m.className = "msg err"; m.textContent = e.code || e.message || e; } b.disabled = false; };
  }
  $("s-screen").onclick = () => { $("screen").hidden = false; T.sess.big = true; $("sc-title").innerHTML = $("s-title").innerHTML; bigJoin(); try { $("screen").requestFullscreen(); } catch (e) {} };
}
// the join code on the dashboard and on the lab screen; with the changing code this runs again for every new one
function joinQR(cfg, url, code) {
  const tok = new URLSearchParams(url.split("#")[1]).get("k"), shown = tok ? code + "-" + tok : code;
  T.sess.join = {url, shown, rot: !!tok};
  $("s-qr").innerHTML = X.qr(url, 5) + (tok ? "" : `<div style="text-align:center;margin-top:6px">${X.dlBtn()}</div>`); $("s-code").textContent = shown;
  const dl = $("s-qr").querySelector("[data-qrdl]");
  if (dl) dl.onclick = () => X.qrPng(url, cfg.title && (ar() ? cfg.title.ar : cfg.title.en), (ar() ? "رمز الامتحان " : "Exam code ") + code, "exam-" + code);
  if (T.sess.big && !$("screen").hidden) bigJoin();
}
function bigJoin() { const j = T.sess.join; $("sc-qr").innerHTML = X.qr(j.url, 8);
  $("sc-sub").innerHTML = bi(`امسح الباركود من تطبيق البوابة ← الامتحان · الرمز <bdi dir="ltr">${j.shown}</bdi>`, `Scan with the portal app → Exam · code ${j.shown}`) + (j.rot ? "<br>" + bi("🔄 يتجدد كل 30 ثانية", "🔄 Changes every 30 seconds") : ""); }
$("sc-x").onclick = () => { $("screen").hidden = true; if (T.sess) T.sess.big = false; try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) {} };
function drawRows(list, weight) {
  if (document.activeElement && document.activeElement.matches("[data-mk]")) { T.redraw = () => drawRows(list, weight); return; }   // a mark is being typed
  T.redraw = null; T.rows = list; const rev = T.sess.cfg && T.sess.cfg.review && T.sess.approve, ed = T.sess.edit = T.sess.edit || {}; $("s-count").textContent = list.length;
  const st = r => r.done ? (r.forced === "exits" ? `<span class="tag bad">${bi("سُلّم بسبب الخروج", "Auto: exits")}</span>` : r.forced === "time" ? `<span class="tag done">${bi("سُلّم بانتهاء الوقت", "Auto: time")}</span>` : `<span class="tag done">${bi("سلّم", "Submitted")}</span>`)
    : r.ids ? `<span class="tag run">${bi("يمتحن", "Writing")}</span>` : `<span class="tag wait">${bi("بانتظار البدء", "Waiting")}</span>`;
  const markCell = r => r.securityHold ? `<span class="tag bad">${bi("موقوف للتدقيق", "Review required")}</span><br><small>${bi("ورقة غير مطابقة للبنك المعتمد؛ لا تُرسل درجة تلقائياً.", "Paper does not match the approved bank; no automatic mark.")}</small>${r.mark != null ? `<br>${bi("درجة محفوظة سابقاً: ", "Previously saved: ")}${esc(r.mark)}` : ""}` : !rev || r.mark == null ? `<b>${r.mark != null ? r.mark : "—"}</b>` : `<span style="display:flex;gap:6px;align-items:center"><input type="number" data-mk="${esc(r.uid)}" value="${ed[r.uid] ?? r.mark}" min="0" max="${weight}" step="0.25" aria-label="${ar() ? "الدرجة" : "Mark"}" style="width:84px;min-height:40px;padding:4px 8px"><button class="btn${r.sentMark != null ? " ghost" : " green"}" type="button" data-app="${esc(r.uid)}" style="min-height:40px;padding:4px 12px;white-space:nowrap">${r.sentMark != null ? bi("إعادة الإرسال", "Send again") : bi("اعتماد وإرسال", "Approve and send")}</button></span>${r.sentMark != null ? `<small>✅ ${bi(`وصلت الطالب: ${r.sentMark}`, `Sent: ${r.sentMark}`)}</small>` : ""}`;
  const seeBtn = r => T.banks[(T.sess.cfg || {}).bank] && r.ids && r.done ? `<br><button class="btn ghost" type="button" data-see="${esc(r.uid || r.rkey)}" style="min-height:34px;padding:3px 10px;margin-top:4px">👁️ ${bi("الأجوبة", "Answers")}</button>` : "";
  const lkv = T.sess.cfg && T.sess.cfg.lk || 0; let nt = $("s-lk"); if (!nt) { nt = document.createElement("p"); nt.id = "s-lk"; nt.className = "msg"; $("s-rows").closest(".tblw").before(nt); } nt.innerHTML = T.sess.mode === "on" ? GUARD.teacher.note(list, lkv) : ""; nt.hidden = !nt.innerHTML;
  const seats = {}; list.forEach(r => { if (r.board) seats[r.board] = (seats[r.board] || 0) + 1; });
  const seat = r => !r.board ? "" : `<br><span class="tag${seats[r.board] > 1 ? " bad" : ""}">📍 ${bi("لوحة", "Board")} ${esc(r.board)}${seats[r.board] > 1 ? " · " + bi("مكررة", "repeated") : ""}</span>`;
  const more = r => { const s = T.sess; if (s.mode !== "on") return ""; const cap = s.newRules ? 30 : 5, x = r.extra || 0;
    return (x ? `<br><small>⏱️ +${x} ${bi("د", "min")}</small>` : "") + (s.cfg && s.cfg.status === "running" && r.ids && !r.done && x + 5 <= cap ? `<br><button class="btn ghost" type="button" data-more="${esc(r.uid)}" style="min-height:34px;padding:3px 10px;margin-top:4px">⏱️ ${bi("تمديد 5 دقائق", "+5 min")}</button>` : ""); };
  $("s-rows").innerHTML = list.map((r, i) => `<tr data-u="${esc(r.uid || "")}"><td>${i + 1}</td><td><b>${esc(r.name)}</b>${seat(r)}${T.sess.mode === "on" ? GUARD.teacher.tags(r, list, lkv) : ""}</td><td>${esc(r.stage)}</td><td>${st(r)}${more(r)}</td><td>${r.answered}/${r.n || "—"}</td><td>${r.exits ? `<span class="tag ${r.exits > 0 ? "bad" : ""}">${esc(r.exits)}</span>` : 0}${T.sess.mode === "on" ? GUARD.teacher.logBtn(r) : ""}</td><td>${r.score != null ? esc(r.score) + "/" + esc(r.total) : "—"}${r.nP != null ? `<br><small>${bi("ع", "P")} ${r.sP}/${r.nP} · ${bi("ن", "T")} ${r.sT}/${r.nT}</small>` : ""}${seeBtn(r)}</td><td>${markCell(r)}</td><td>${pracCell(r)}</td></tr>`).join("")
    || `<tr><td colspan="9">${bi("لم يدخل أي طالب بعد.", "No students yet.")}</td></tr>`;
  $("s-rows").querySelectorAll("[data-mk]").forEach(i => { i.oninput = () => { ed[i.dataset.mk] = i.value; }; i.onblur = () => setTimeout(() => { if (T.redraw) T.redraw(); }, 400); });
  $("s-rows").querySelectorAll("[data-app]").forEach(b => b.onclick = async () => { b.disabled = true; await T.sess.approve([b.dataset.app]); });
  $("s-rows").querySelectorAll("[data-more]").forEach(b => b.onclick = () => { b.disabled = true;
    T.db.collection("exams").doc(T.sess.code).collection("att").doc(b.dataset.more).update({extra: firebase.firestore.FieldValue.increment(5)}).catch(e => alert(e.code || e)); });
  $("s-rows").querySelectorAll("[data-see]").forEach(b => b.onclick = () => seeAnswers(list.find(r => (r.uid || r.rkey) === b.dataset.see)));
  if (T.sess.mode === "on") GUARD.teacher.bind($("s-rows"), list, T.db.collection("exams").doc(T.sess.code));
  let all = $("s-appall"); if (all) all.remove();
  const wait = rev ? list.filter(r => !r.securityHold && r.mark != null && r.sentMark == null) : [];
  if (wait.length) { $("s-csv").insertAdjacentHTML("beforebegin", `<button class="btn green" id="s-appall" type="button">✅ ${bi(`اعتماد الكل وإرسال الدرجات (${wait.length})`, `Approve all and send (${wait.length})`)}</button>`);
    $("s-appall").onclick = async e => { e.currentTarget.disabled = true; await T.sess.approve(wait.map(r => r.uid)); }; }
  focusRow(); drawStats(list, weight);
  $("s-rows").querySelectorAll("[data-ph]").forEach(b => b.onclick = async () => {
    const d = await T.db.collection("exams").doc(T.sess.code).collection("photo").doc(b.dataset.ph).get().catch(() => null);
    const img = d && d.exists && X.safeRaster(d.data().img); if (!img) return alert(ar() ? "لا توجد صورة." : "No photo.");
    $("screen").hidden = false; $("sc-title").textContent = (list.find(x => x.uid === b.dataset.ph) || {}).name || ""; $("sc-qr").innerHTML = `<img src="${img}" alt="" style="width:100%;border-radius:10px">`; $("sc-sub").textContent = ""; });
  $("s-rows").querySelectorAll("[data-pok]").forEach(b => b.onclick = () => { const ok = b.dataset.v === "1" ? null : false;
    if (T.sess.mode === "on") T.db.collection("exams").doc(T.sess.code).collection("att").doc(b.dataset.pok).update({photoOk: ok === null ? firebase.firestore.FieldValue.delete() : false});
    else T.sess.regradeOff(b.dataset.pok, ok === null ? undefined : false); });
  $("s-csv").onclick = () => X.csv([[ar() ? "الاسم" : "Name", ar() ? "المرحلة" : "Stage", ar() ? "الصحيح" : "Correct", ar() ? "من" : "Of", ar() ? "الدرجة" : "Mark", ar() ? "من" : "Out of", ar() ? "العملي" : "Practical", ar() ? "من" : "Of", ar() ? "النظري" : "Theory", ar() ? "من" : "Of", ar() ? "مرات الخروج" : "Exits", ar() ? "اللوحة" : "Board", ar() ? "ملاحظة" : "Note", ar() ? "سجل الجهاز" : "Device log"],
    ...list.map(r => [r.name, r.stage, r.score ?? "", r.total ?? "", r.mark ?? "", weight, r.sP ?? "", r.nP ?? "", r.sT ?? "", r.nT ?? "", r.exits || 0, r.board || "", r.forced === "exits" ? (ar() ? "سُلّم تلقائياً بسبب الخروج" : "auto-submitted: exits") : r.forced === "time" ? (ar() ? "انتهى الوقت" : "time up") : "", GUARD.teacher.text(r)]), ...(T.sess.away || []).map(x => [x.name, "", "", "", "", weight, "", "", "", "", "", "", ar() ? "لم يدخل" : "absent"])], `exam-${T.sess.code}.csv`);
}
// the class at a glance: average, pass rate, who has not come, and the questions most students missed
async function expected() {   // [{uid, name}] of everyone who should sit this exam; null for an open one
  const S = T.sess, c = S.cfg; if (!c || (!c.emails && !c.classId)) return null; const key = c.classId || c.emails.join();
  if (S.expK === key) return S.exp; S.expK = key; S.exp = null;
  try { if (c.classId) S.exp = (await T.db.collection("classes").doc(c.classId).collection("members").where("status", "==", "approved").get()).docs.map(d => ({uid: d.id, name: d.data().name || d.data().email}));
    else { const P = await profs(); S.exp = c.emails.filter(em => em !== lowE(c.ownerEmail)).map(em => ({uid: (P.get(em) || {}).uid || "", name: (P.get(em) || {}).name || em})); } } catch (e) {}
  if (S.exp && !S.exp.length) S.exp = null;
  return S.exp;
}
async function drawStats(list, weight) {
  const box = $("s-stats"), S = T.sess, exp = await expected(); if (T.sess !== S || !box) return;
  const M = list.filter(r => !r.securityHold && r.mark != null && r.total), pct = r => r.score / r.total * 100, avg = M.length ? M.reduce((a, r) => a + r.mark, 0) / M.length : 0, f = x => +x.toFixed(2);
  const here = new Set(list.map(r => r.uid).filter(Boolean)), names = new Set(list.map(r => r.name)), away = exp ? exp.filter(x => !(x.uid && here.has(x.uid)) && !names.has(x.name)) : []; S.away = away;
  const out = exp && S.mode === "off" ? list.filter(r => r.uid && !exp.some(x => x.uid === r.uid)) : [];
  const b = T.banks[(S.cfg || {}).bank], Q = {};
  if (b) { const km = keyMap(b); M.forEach(r => (r.ids || []).forEach(id => { const q = km[id]; if (!q) return; const k = Q[id] = Q[id] || {n: 0, ok: 0, q}; k.n++; if (X.gradeOne(q, (r.ans || {})[id])) k.ok++; })); }
  const hard = Object.values(Q).filter(k => k.n >= 2 && k.ok / k.n < .5).sort((x, y) => x.ok / x.n - y.ok / y.n || y.n - x.n).slice(0, 5);
  const t = (a, e, v) => `<div><span>${bi(a, e)}</span><b>${v}</b></div>`;
  box.innerHTML = !list.length && !exp ? "" : `<div class="meta" style="margin:10px 0">${exp ? t("دخلوا", "Entered", `${exp.length - away.length} / ${exp.length}`) : t("دخلوا", "Entered", list.length)}${t("سلّموا", "Submitted", list.filter(r => r.done).length)}${M.length ? t("المعدل", "Average", `${f(avg)} / ${weight}`) + t("أعلى درجة", "Highest", f(Math.max(...M.map(r => r.mark)))) + t("أدنى درجة", "Lowest", f(Math.min(...M.map(r => r.mark)))) + t("نسبة النجاح", "Pass rate", Math.round(M.filter(r => weight ? r.mark / weight >= .5 : pct(r) >= 50).length / M.length * 100) + "%") : ""}</div>
    ${away.length ? `<details${S.awayOpen ? " open" : ""} id="s-away"><summary>🚫 ${bi(`لم يدخلوا (${away.length})`, `Not here (${away.length})`)}</summary><p class="lead" style="margin:6px 0">${away.map(x => esc(x.name)).join("، ")}</p></details>` : ""}
    ${out.length ? `<p class="msg err">⚠️ ${bi("نتائج من خارج قائمة الطلبة: ", "Results from outside the list: ")}${out.map(r => esc(r.name)).join("، ")}</p>` : ""}
    ${hard.length ? `<details${S.hardOpen ? " open" : ""} id="s-hard"><summary>📉 ${bi("أكثر الأسئلة التي أخطأ فيها الطلاب", "Questions most students missed")}</summary>${hard.map(k => `<div style="padding:6px 0;border-bottom:1px solid rgba(127,127,127,.25)"><b>${Math.round(k.ok / k.n * 100)}%</b> <small>(${k.ok}/${k.n})</small> ${X.rtlHTML(k.q.t || "")}</div>`).join("")}</details>` : ""}`;
  [["s-away", "awayOpen"], ["s-hard", "hardOpen"]].forEach(([id, k]) => { const d = $(id); if (d) d.ontoggle = () => S[k] = d.open; });
}
// one student's paper: each question, the answer given and the right one
function seeAnswers(r) {
  if (!r) return; const c = T.sess.cfg, b = T.banks[c.bank], km = {...keyMap(b), ...X.pracKey(c.prac, r.seed || "", r.photoOk)}, a = r.ans || {};
  const val = (q, v) => v === undefined || v === null || v === "" ? "—" : q.ty === "tf" ? (v === true || v === "true" ? bi("صح", "True") : bi("خطأ", "False")) : q.ty === "mcq" || (!q.ty && q.o) ? X.rtlHTML((q.o || [])[+v] ?? String(v)) : `<bdi dir="ltr">${esc(v)}${q.u ? " " + esc(q.u) : ""}</bdi>`;
  const d = document.createElement("dialog"); d.style.cssText = "width:min(720px,94vw);max-height:88vh;overflow:auto;border:0;border-radius:16px;padding:18px;background:var(--bg,#fff);color:inherit";
  d.addEventListener("click", e => { const b = e.target.closest("[data-simv]"); if (b) simView(km[b.dataset.simv], a[b.dataset.simv], b); });
  d.innerHTML = `<div style="display:flex;align-items:center;gap:8px"><h3 style="margin:0;flex:1">${esc(r.name || "")} · ${r.score}/${r.total}</h3><button class="btn ghost" type="button" data-x>✕</button></div>` + (r.ids || []).map((id, i) => { const q = km[id] || {}, ok = km[id] && X.gradeOne(q, a[id]); if (q.v2) return simPaper(q, a[id], i);
    const t = q.t || (id === "prac-R" ? (ar() ? "العملي: قياس المقاومة" : "Practical: resistance") : id === "prac-X" ? (ar() ? "العملي: القياس الثاني" : "Practical: second reading") : id);
    return `<div style="padding:10px 0;border-bottom:1px solid rgba(127,127,127,.25)"><b>${ok ? "✅" : "❌"} ${i + 1}.</b> ${X.rtlHTML(t)}<div>${bi("جواب الطالب:", "Answer:")} <b>${val(q, a[id])}</b></div>${ok ? "" : `<div>${bi("الصحيح:", "Correct:")} <b>${val(q, typeof q.a === "number" ? +(+q.a).toFixed(3) : q.a)}</b></div>`}</div>`; }).join("");
  document.body.appendChild(d); d.showModal(); d.querySelector("[data-x]").onclick = () => d.close(); d.onclick = e => { if (e.target === d) d.close(); }; d.onclose = () => d.remove();
}
// a question done on the simulator: the three points, the recorded readings, and the student's own wiring on the bench
function simPaper(q, v, i) {
  const o = X.simAns(v), K = X.SIM_K[q.lab], g = X.gradeOne(q, v);
  return `<div style="padding:10px 0;border-bottom:1px solid rgba(127,127,127,.25)"><b>${g >= q.pt ? "✅" : g ? "🟡" : "❌"} ${i + 1}. 🧪 ${bi("على المحاكي", "On the simulator")} · ${g} / ${q.pt}</b> ${X.rtlHTML(ar() ? q.t : q.te)}
    ${o ? `<div class="meta">${K.map((k, n) => `<div><span>${bi(...k)}</span><b>${o.k[n] >= 1 ? "✅ 1" : o.k[n] > 0 ? "🟡 " + o.k[n] : "❌ 0"}</b></div>`).join("")}</div>
      ${o.by === "time" ? `<p class="msg">⏱️ ${bi("انتهى وقت المحاكي قبل أن يضغط الطالب «إرسال».", "The simulator's time ran out before the student pressed Send.")}</p>` : ""}
      ${(o.rows || []).length ? `<div style="overflow:auto;direction:ltr;text-align:left"><small><b>${esc((o.h || []).join(" | "))}</b><br>${o.rows.slice(0, 40).map(r => esc(r.x)).join("<br>")}</small></div>` : `<small>${bi("لم يسجّل أي قراءة.", "No reading recorded.")}</small>`}
      <button class="btn ghost" type="button" data-simv="${esc(q.id)}" style="min-height:36px;padding:6px 12px;margin-top:8px">🔍 ${bi("عرض توصيل الطالب", "See the student's wiring")}</button><div data-simb></div>` : `<div>${bi("لم ينفّذه الطالب.", "The student did not do it.")}</div>`}</div>`;
}
function simView(q, v, btn) {
  const box = btn.nextElementSibling; if (box.childElementCount) { box.innerHTML = ""; return; }
  document.querySelectorAll("[data-simb]").forEach(x => { x.innerHTML = ""; });
  window.MHKSIM = {q, state: X.simAns(v), view: 1}; box.innerHTML = `<iframe src="/exam/sim.html" title="simulator" style="width:100%;height:560px;border:1px solid rgba(127,127,127,.4);border-radius:12px;margin-top:8px"></iframe>`;
}
function expsHTML(cfg) {
  const b = T.banks[cfg.bank], ex = (b && b.experiments) || {};
  if (!cfg.filter || !cfg.filter.length) return "";
  return `<div style="grid-column:1/-1"><span>${bi("التجارب الداخلة", "Experiments included")}</span><b style="font-size:14.5px;font-weight:500">${cfg.filter.map(k => esc(k) + ". " + (ex[k] ? bi(esc(ex[k][0]), esc(ex[k][1])) : "")).join("<br>")}</b></div>`;
}
function pracCell(r) {
  const c = T.sess && T.sess.cfg && T.sess.cfg.prac; if (!c) return "—";
  const sims = c.sim && c.sim.v === 2 ? X.simTasks(c.sim, r.seed || "").map(q => { const v = (r.ans || {})[q.id]; return `<small style="display:block;white-space:nowrap">🧪 ${bi("تجربة", "Exp.")} ${q.x}: <b dir="ltr">${v ? `${X.gradeOne(q, v)} / ${q.pt}` : "—"}</b></small>`; }).join("") : "";
  if (c.none) return sims || "—";
  const sp = X.pracSpec(c, r.seed || ""), key = X.pracKey(c, r.seed || "", r.photoOk), a = r.ans || {};
  const ok = id => a[id] !== undefined && a[id] !== null && a[id] !== "" ? (X.gradeOne(key[id], a[id]) ? "✅" : "❌") : "";
  let h = sims + `<small dir="ltr" style="display:block;line-height:1.5">${c.rand ? `${sp.v} V · ${X.fmtR(sp.r1)}${sp.r2 ? " · " + X.fmtR(sp.r2) : ""}<br>` : ""}R: ${a["prac-R"] ?? "—"} kΩ ${ok("prac-R")} <span style="opacity:.6">(${X.fmtR(sp.rm)})</span><br>${sp.k === "V" ? "V" : "I"}: ${a["prac-X"] ?? "—"} ${sp.unit} ${ok("prac-X")} <span style="opacity:.6">(${sp.target.toFixed(2)})</span></small>`;
  if (c.photo) {
    if (T.sess.mode === "on" && r.photo) h += `<button class="btn ghost" type="button" data-ph="${esc(r.uid)}" style="min-height:32px;padding:4px 10px">📷</button>`;
    const id = T.sess.mode === "on" ? r.uid : r.rkey;
    if (id && (r.photo || T.sess.mode === "off")) h += r.photoOk === false ? ` <button class="btn ghost" type="button" data-pok="${esc(id)}" data-v="1" style="min-height:32px;padding:4px 10px;color:#b3261e">${bi("مرفوضة ↺", "Rejected ↺")}</button>`
      : ` <button class="btn ghost" type="button" data-pok="${esc(id)}" data-v="0" style="min-height:32px;padding:4px 10px">${bi("رفض الصورة", "Reject photo")}</button>`;
  }
  return h;
}
const markOf = (ok, n, w) => n ? Math.round(ok / n * w * 100) / 100 : 0;

// ---------- online session ----------
function openOnline(sid) {
  T.unsub.forEach(f => f()); T.unsub = []; T.sess = {mode: "on", code: sid};
  const ref = T.db.collection("exams").doc(sid); let ex = null, atts = [];
  // the changing code: the last four are accepted (about two minutes), so a slow student still gets in
  let toks = [], tokAt = 0; const gate = ref.collection("gate").doc("g");
  const joinUrl = () => X.BASE + "/exam/#j=" + sid + (ex && ex.rot && toks.length ? "&k=" + toks[toks.length - 1] : "") + (ex && ex.status !== "ended" && T.sess.admit ? "&a=" + T.sess.admit : "");
  const rotate = () => { if (!ex || !ex.rot || !T.sess.newRules || ex.status === "ended" || Date.now() - tokAt < 30000) return; tokAt = Date.now(); gate.set({t: [...toks.slice(-3), newTok()]}).catch(() => {}); };
  const sess = T.sess;
  T.unsub.push(gate.onSnapshot(d => { const first = !sess.newRules; sess.newRules = true; toks = (d.exists && d.data().t) || []; if (!first) tokAt = Date.now(); if (ex && ex.rot && toks.length) joinQR(ex, joinUrl(), sid); if (ex) regrade(); }, () => {}));
  const regrade = () => {
    if (!ex) return; const b = T.banks[ex.bank];
    const ended = ex.status === "ended" || (ex.startAt && Date.now() > ex.startAt.toMillis() + ex.dur * 60000 + 20000);
    const over = a => ended && (!a.extra || !ex.startAt || Date.now() > ex.startAt.toMillis() + (ex.dur + a.extra) * 60000 + 20000);
    const list = atts.map(a => { const r = {...a, answered: Object.values(a.ans || {}).filter(v => v !== "" && v !== null).length, n: (a.ids || []).length || ex.n};
      if (b && (a.done || (a.ids && over(a)))) {
        const g = X.assessPaper(b, ex, sid + ":" + a.uid, a.ids, a.ans, a.photoOk);
        const historic = !ex.paperV && ex.status === "ended" && a.mark != null;
        if (!g || !g.matches) {
          r.securityHold = true;
          if (g) { r.ids = g.ids; r.ans = g.ans; r.n = g.ids.length; r.answered = Object.values(g.ans).filter(v => v !== "" && v !== null).length; }
          if (!historic) { r.score = null; r.total = null; r.mark = null; }
        } else if (!historic) {
          const sp = {sP:g.sP,nP:g.nP,sT:g.sT,nT:g.nT};
          Object.assign(r,sp); r.ids=g.ids; r.ans=g.ans; r.n=g.ids.length; r.answered=Object.values(g.ans).filter(v=>v!==""&&v!==null).length;
          r.score=g.ok; r.total=g.n; r.mark=markOf(g.ok,g.n,ex.weight);
          r.sentMark=ex.review && a.mark!=null ? a.mark : null; if(r.sentMark!=null && a.score===g.ok)r.mark=a.mark;
          const gradeKey=[sid,a.uid,g.ok,g.n,r.mark,a.photoOk].join(":");
          if(!ex.review && (a.score!==g.ok||a.total!==g.n||a.mark!==r.mark) && !T.gradeQ.has(gradeKey)){
            T.gradeQ.add(gradeKey);
            sendResult(a.uid,sid,ex,{...r,...sp})
              .then(()=>ref.collection("att").doc(a.uid).update({score:g.ok,total:g.n,mark:r.mark,...sp}))
              .catch(()=>T.gradeQ.delete(gradeKey));
          }
        } else { r.ids=g.ids; r.ans=g.ans; r.n=g.ids.length; r.sentMark=ex.review?a.mark:null; }
      }
      r.split = r.nP != null ? {sP: r.sP, nP: r.nP, sT: r.sT, nT: r.nT} : {}; r.ans = r.ans || a.ans; r.seed = sid + ":" + a.uid; return r; }).sort((a, b2) => (a.name || "").localeCompare(b2.name || "", "ar"));
    drawRows(list, ex.weight);
    if (!b) { $("s-msg").hidden = false; $("s-msg").className = "msg err"; $("s-msg").innerHTML = bi("بنك الأسئلة غير موجود على هذا الجهاز، فلا يمكن التصحيح. استورده أولاً.", "The question bank is not on this device, so marking is not possible. Import it first."); }
  };
  // the teacher's approval: the mark (as counted, or as changed by hand) goes to the student's record and notifies them
  T.sess.approve = async uids => { const bad = [];
    for (const uid of uids) { const r = T.rows.find(x => x.uid === uid); if (!r || r.securityHold || r.mark == null) continue; const typed = (T.sess.edit || {})[uid], mark = Math.min(ex.weight, Math.max(0, typed === undefined || typed === "" || !isFinite(+typed) ? r.mark : +typed));
      try { await sendResult(uid, sid, ex, {...r, mark}); await ref.collection("att").doc(uid).update({score: r.score, total: r.total, mark, ...r.split}); if (T.sess.edit) delete T.sess.edit[uid]; } catch (e) { bad.push(`${r.name}: ${e.code || e.message || e}`); } }
    regrade(); if (bad.length) alert((ar() ? "لم تُرسل: " : "Not sent: ") + bad.join("\n")); };
  // students who joined the group after the exam was made may sit it too
  const syncGroup = () => { const gp = GRP(); if (!gp || !ex || ex.groupId !== gp.id || ex.only || ex.status === "ended") return; const now = gp.emails(), miss = now.filter(e => !(ex.emails || []).includes(e)); if (miss.length) ref.update({emails: [...new Set((ex.emails || []).concat(miss))]}).catch(() => {}); };
  if (GRP()) { const gt = setInterval(syncGroup, 5000); T.unsub.push(() => clearInterval(gt)); }
  // admission by QR: whoever scans the exam's QR on the screen (signed in, verified) is added to this exam's students,
  // even when the exam is for chosen students, a class or a group. exams/{sid}/priv/a {code} is read by the teacher only.
  const admRef = ref.collection("priv").doc("a"), ADMK = "exam-adm:" + sid;
  const head = () => { if (!ex) return;
    sessHeader(ex, sid, joinUrl(), bi("🌐 بالإنترنت · افتح هذه اللوحة على هاتفك من الباركود الصغير", "🌐 Online · open this dashboard on your phone from the small code") + `<span style="display:inline-block;width:64px;vertical-align:middle;margin-inline-start:8px;background:#fff;border-radius:6px">${X.qr(X.BASE + "/exam/teacher.html#s=" + sid, 2)}</span>`);
    admitBox(); };
  const setAdmit = async on => {
    try { if (on) { const d = await admRef.get(); let c = d.exists ? d.data().code : "";
        if (!c) { c = Array.from(crypto.getRandomValues(new Uint8Array(12)), v => "abcdefghjkmnpqrstuvwxyz23456789"[v % 31]).join(""); await admRef.set({code: c}); }
        T.sess.admit = c; }
      else { await admRef.delete().catch(() => {}); T.sess.admit = null; }
      LS.set(ADMK, on ? 1 : 0); } catch (e) { T.sess.admit = null; T.sess.admErr = e.code || String(e); }
    head(); };
  let admN = 0;
  const admitBox = () => { let b = $("s-adm"); if (!b) { $("s-qr").insertAdjacentHTML("afterend", `<div id="s-adm" style="margin:6px 0;text-align:start;font-size:.92em"></div>`); b = $("s-adm"); }
    b.innerHTML = ex.status === "ended" ? "" : `<label style="display:flex;gap:6px;align-items:flex-start;cursor:pointer"><input type="checkbox" id="s-admc"${T.sess.admit ? " checked" : ""} style="margin-top:4px">
      <span><b>➕ ${bi("إضافة تلقائية لمن يمسح الباركود", "Add whoever scans the QR")}</b><br><small style="opacity:.8">${T.sess.admErr ? bi("لم تُنشر قواعد الإضافة بالباركود بعد.", "The QR admission rules are not published yet.")
        : T.sess.admit ? bi(`الطالب الموثّق الذي يمسح هذا الباركود يُضاف إلى طلبة الامتحان فوراً، حتى لو لم يكن في القائمة أو الشعبة. أُضيف به: <b>${admN}</b>`, `A verified student who scans this QR joins the exam's students at once. Added so far: <b>${admN}</b>`)
        : bi("الباركود يُدخل الطلبة المحددين فقط.", "The QR admits only the chosen students.")}</small></span></label>`;
    const c = $("s-admc"); if (c) c.onchange = () => setAdmit(c.checked); };
  T.unsub.push(ref.collection("in").onSnapshot(s => { admN = s.size; if (ex) admitBox(); }, () => {}));
  T.sess.admit = null; let admInit = false;
  T.unsub.push(ref.onSnapshot(d => {
    ex = d.data(); if (!ex) return;
    T.sess.cfg = ex; syncGroup();
    if (!admInit) { admInit = true;   // off until the teacher ticks it; an exam that already has an admission code keeps it on every device
      if (ex.status !== "ended") admRef.get().then(a => { if (a.exists && T.sess === sess) { sess.admit = a.data().code; head(); } }).catch(() => {}); }
    head(); ctlOnline(ref, ex); regrade();
  }));
  T.unsub.push(ref.collection("att").onSnapshot(s => { atts = s.docs.map(d => d.data()); regrade(); }));
  const t = setInterval(() => {
    if (!ex || T.sess.code !== sid) return clearInterval(t);
    rotate();
    if (ex.status === "running" && ex.startAt) { const late = Math.max(0, ...atts.map(a => a.done ? 0 : a.extra || 0)) * 60, left = (ex.startAt.toMillis() + ex.dur * 60000 - Date.now()) / 1000; $("m-left").textContent = X.fmtTime(left);
      if (left + late < -20) { ref.update({status: "ended"}).catch(() => {}); } }
    else $("m-left").textContent = ex.status === "ended" ? (ar() ? "انتهى" : "Ended") : "—";
  }, 1000);
  T.unsub.push(() => clearInterval(t));
}
function ctlOnline(ref, ex) {
  const c = $("s-ctl"); $("s-scan-card").hidden = true;
  if (ex.status === "open") c.innerHTML = `<button class="btn big green" id="c-start" type="button">▶️ ${bi("ابدأ الامتحان للجميع", "Start the exam for everyone")}</button><p class="lead">${bi("اطلب من الطلاب مسح الباركود والتسجيل، ثم اضغط ابدأ.", "Ask students to scan and register, then press start.")}${GRP() ? " " + bi("أو أرسل الباركود إلى المحادثة ليدخلوا منها.", "Or send the code to the chat.") : ""}</p><button class="btn red" id="c-end" type="button">⏹️ ${bi("إنهاء الامتحان وإغلاق الدخول", "End the exam and close entry")}</button>`;
  else if (ex.status === "running") c.innerHTML = `<button class="btn blue" id="c-more" type="button">⏱️ ${bi("+5 دقائق", "+5 min")}</button><button class="btn red" id="c-end" type="button">⏹️ ${bi("إنهاء الامتحان الآن", "End the exam now")}</button>`;
  else c.innerHTML = `<p class="msg ok">${ex.review ? bi("انتهى الامتحان. دقّق الأجوبة ثم اعتمد الدرجات من الجدول لتصل الطلاب.", "The exam has ended. Check the answers, then approve the marks in the table to send them to the students.") : bi("انتهى الامتحان. الدرجات في الجدول ويمكن تصديرها.", "The exam has ended. Marks are in the table and can be exported.")}</p>`;
  const s = $("c-start"); if (s) s.onclick = () => ref.update({status: "running", startAt: firebase.firestore.FieldValue.serverTimestamp()});
  const m = $("c-more"); if (m) m.onclick = () => ref.update({dur: firebase.firestore.FieldValue.increment(5)});
  const e = $("c-end"); if (e) e.onclick = () => { if (confirm(ar() ? "إنهاء الامتحان لجميع الطلاب؟" : "End the exam for all students?")) ref.update({status: "ended"}); };
}

// ---------- offline session ----------
let stopScan = () => {};
// a copy of the mark in the student's own results list (examResults/{uid}/r/{sid}); writes wait in the queue while offline
const sendResult = async (uid, sid, cfg, r) => {
  if (!navigator.onLine) throw new Error("offline — results kept locally");
  if (T.role !== "owner" && sid.startsWith("OFF")) {
    const ref = T.db.collection("exams").doc(sid);
    const existing = await ref.get().catch(() => null);
    if (!existing || !existing.exists) await ref.set({title:cfg.title,type:cfg.type,n:cfg.n,dur:cfg.dur,weight:cfg.weight,status:"ended",bank:cfg.bank,classId:cfg.classId||"",...extra(cfg),owner:T.user.uid,ownerEmail:lowE(T.user.email),created:firebase.firestore.FieldValue.serverTimestamp()});
  }
  const p = T.db.collection("examResults").doc(uid).collection("r").doc(sid).set({sid, from: T.tname || "", title: cfg.title || null, type: cfg.type, weight: cfg.weight, name: r.name || "", score: r.score, total: r.total, mark: r.mark, sP: r.sP ?? null, nP: r.nP ?? null, sT: r.sT ?? null, nT: r.nT ?? null, classId: cfg.classId || cfg.fromClass || "", subject: cfg.subject || "", stage: (cfg.cls && cfg.cls.stage) || cfg.stage || "", ...(cfg.cls ? {cls: cfg.cls} : {}), ...(cfg.groupId ? {groupId: cfg.groupId, groupName: cfg.groupName || ""} : {}), at: firebase.firestore.FieldValue.serverTimestamp()});
  return p;
};
function openOffline(sid) {
  T.unsub.forEach(f => f()); T.unsub = []; stopScan();
  const s = localSessions().includes(sid) && LS.get("exam-offsess-" + sid); if (!s) return;
  const b = T.banks[s.cfg.bank];
  T.sess = {mode: "off", code: sid, cfg: s.cfg};
  const hyb = !!(s.cfg.hyb && !s.cfg.hybOff);
  const cfgQR = {v: 1, h: hyb ? 1 : 0, s: sid, b: s.cfg.bank, k: b ? b.key : "", n: s.cfg.n, m: s.cfg.dur, ty: s.cfg.type, w: s.cfg.weight, x: s.cfg.maxExits, nb: s.cfg.nb ? 1 : 0, ...(s.cfg.qt ? {qt: s.cfg.qt} : {}), ...(s.cfg.bd ? {bd: s.cfg.bd} : {}), ...(s.cfg.lk ? {lk: 1} : {}), r: s.cfg.pr, f: s.cfg.filter, p: s.cfg.prac ? [s.cfg.prac.k, s.cfg.prac.v, s.cfg.prac.r1, s.cfg.prac.r2, s.cfg.prac.tol, s.cfg.prac.photo ? 1 : 0, s.cfg.prac.rand ? 1 : 0] : null};
  const joinUrl = X.BASE + "/exam/#o=" + X.packObj(cfgQR);
  sessHeader(s.cfg, sid, joinUrl, hyb ? bi("🔀 كلاهما · من عنده إنترنت تصل نتيجته إلى الجدول تلقائياً، ومن ليس عنده يعرض لك باركود نتيجته فتمسحه هنا.", "🔀 Both · results from students with internet arrive in the table by themselves; the others show you a code to scan here.") : bi("📴 بدون إنترنت · كل طالب يبدأ وقته حين يضغط «ادخل الامتحان»، وبعد التسليم يعرض لك باركود نتيجته.", "📴 Offline · each student's time starts when they press Enter, and after submitting they show you a result code."));
  $("s-ctl").innerHTML = ""; $("s-scan-card").hidden = false; $("m-left").textContent = "—";
  const cur0 = () => LS.get("exam-offsess-" + sid);
  T.sess.regradeOff = (rkey, ok) => { const cur = cur0(), r = cur.results[rkey]; if (!r) return; r.photoOk = ok; const bank = T.banks[s.cfg.bank]; const ans = r.ans || {};
    const g = X.assessPaper(bank,s.cfg,r.seed,r.submittedIds || r.ids,ans,ok);
    if(!g || !g.matches){r.securityHold=true;r.score=null;r.total=null;r.mark=null;}else{Object.assign(r,{securityHold:false,ids:g.ids,ans:g.ans,sP:g.sP,nP:g.nP,sT:g.sT,nT:g.nT,score:g.ok,total:g.n,mark:markOf(g.ok,g.n,s.cfg.weight)});}
    LS.set("exam-offsess-" + sid, cur); draw(); autoSend(rkey); };
  const autoSend = rkey => { const cur = cur0(), r = cur.results[rkey]; if (!r || !r.uid || r.securityHold || r.identitySource !== "online" || r.score == null || !T.db || !T.user) return;
    if (cur.cfg.review && !r.sent) return;   // a first mark waits for the teacher's "send results"; later corrections follow by themselves
    sendResult(r.uid, sid, cur.cfg, r).then(() => { const c2 = cur0(); if (c2.results[rkey]) { c2.results[rkey].sent = true; LS.set("exam-offsess-" + sid, c2); } }).catch(() => {}); };
  const draw = () => { const cur = cur0(); drawRows(Object.values(cur.results).sort((a, c) => (a.name || "").localeCompare(c.name || "", "ar")), cur.cfg.weight); };
  draw();
  // one result code, from the camera or from the online channel
  const ingest = (txt, quiet, authUid = "") => {
    const m=$("r-last"); if (!quiet) m.hidden=false;
    const reject=()=>{m.hidden=false;m.className="msg err";m.innerHTML=bi("⚠️ رُفضت نتيجة غير مطابقة للامتحان أو هوية الحساب؛ لم تُحفظ درجة.","Invalid result or account identity; no mark was saved.");return false;};
    const r=X.decodeResult(txt,sid,authUid); if(!r)return reject();
    const bank=T.banks[s.cfg.bank], seed=sid+":"+r.nm+":"+r.d;
    // Authenticated submissions are keyed by the Firestore document UID; a claimed QR UID is not proof of identity.
    const cur=cur0(),key=authUid?"uid:"+authUid:"qr:"+r.nm+"|"+r.d;
    const existing=cur.results[key], pOk=existing?.photoOk;
    if(!authUid && r.u && cur.results["uid:"+r.u]?.seed === seed) return true;
    if(authUid){const qkey="qr:"+r.nm+"|"+r.d, old=cur.results[qkey];if(old && old.claimedUid===authUid && !old.sent)delete cur.results[qkey];}
    if(existing?.sent)return true; // a published result is not overwritten by another scan or replay
    const g=X.assessPaper(bank,s.cfg,seed,r.i,r.ans,pOk);
    const hold=!g||!g.matches, score=hold?null:g.ok, total=hold?null:g.n;
    cur.results[key]={ans:g?g.ans:r.ans,seed,photoOk:pOk,rkey:key,uid:authUid||"",claimedUid:authUid?"":r.u,identitySource:authUid?"online":"qr",name:r.nm,stage:r.st,board:r.b,exits:r.x,forced:r.f||"",done:true,ids:g?g.ids:r.i,submittedIds:r.i,answered:Object.values(g?g.ans:r.ans).filter(v=>v!==null&&v!=="").length,n:g?g.n:r.i.length,
      ...(g?{sP:g.sP,nP:g.nP,sT:g.sT,nT:g.nT}:{}),securityHold:hold,score,total,mark:hold?null:markOf(score,total,s.cfg.weight)};
    LS.set("exam-offsess-"+sid,cur);draw();autoSend(key);
    m.hidden=false;m.className=hold?"msg err":"msg ok";m.innerHTML=hold?bi("⚠️ الورقة لا تطابق البنك المعتمد؛ تُراجع قبل اعتماد الدرجة.","Paper differs from approved bank; held for review."):bi("✅ "+esc(r.nm)+": "+score+"/"+total,"✅ "+esc(r.nm)+": "+score+"/"+total);
    try{if(!quiet&&navigator.vibrate)navigator.vibrate(80)}catch(e){} return true;
  };
  if (hyb && T.db) {
    T.unsub.push(T.db.collection("exams").doc(sid).collection("sub").onSnapshot(q => q.docChanges().forEach(ch => {
      const d = ch.doc.data(); if (!d || !d.p) return;
      const seen = (cur0().seenSub || {}), fingerprint = d.p.length + ":" + X.hash(d.p); if (ch.type === "removed" || seen[ch.doc.id] === fingerprint) return;
      ingest(d.p, true, ch.doc.id); const c = cur0(); c.seenSub = {...(c.seenSub || {}), [ch.doc.id]: fingerprint}; LS.set("exam-offsess-" + sid, c);
    }), () => {}));
    $("s-ctl").innerHTML = `<button class="btn ghost" type="button" id="h-stop">${bi("⏹️ إيقاف استلام الإجابات عبر الإنترنت", "⏹️ Stop receiving answers online")}</button>`;
    $("h-stop").onclick = () => { if (!confirm(ar() ? "بعد الإيقاف لن تُقبل إجابات جديدة عبر الإنترنت (يبقى المسح بالباركود). متأكد؟" : "After this, no new answers are accepted online (scanning still works). Sure?")) return;
      T.db.collection("exams").doc(sid).update({status: "ended"}).then(() => { $("h-stop").disabled = true; $("h-stop").innerHTML = bi("الاستلام عبر الإنترنت متوقف", "Online receiving stopped"); }).catch(e => alert(e.code || e)); };
  }
  $("r-scan").onclick = async () => {
    try { $("r-box").hidden = false; $("r-scan").hidden = true; $("r-stop").hidden = false;
      stopScan = await X.scanner($("r-cam"), txt => ingest(txt));
    } catch (e) { $("r-box").hidden = true; $("r-stop").hidden = true; $("r-scan").hidden = false; alert(ar() ? "تعذّر فتح الكاميرا." : "Could not open the camera."); }
  };
  if (!$("r-pic")) { const pb = X.picBtn(txt => ingest(txt), () => alert(ar() ? "لم أجد باركوداً في الصورة." : "No QR found in the picture.")); pb.id = "r-pic"; $("r-scan").insertAdjacentElement("afterend", pb); }
  $("r-stop").onclick = () => { stopScan(); stopScan = () => {}; $("r-box").hidden = true; $("r-stop").hidden = true; $("r-scan").hidden = false; };
  $("r-send").onclick = async () => {
    const m = $("r-sent"); m.hidden = false; m.className = "msg";
    if (!T.db || !T.user) { m.className = "msg err"; m.innerHTML = bi("سجّل الدخول بحساب الأستاذ أولاً.", "Sign in with the teacher account first."); return; }
    const cur = cur0(), all = Object.values(cur.results);
    const roster=await expected();
    for(const r of all){
      if(r.sent||r.securityHold||r.score==null)continue;
      const claim=r.claimedUid || (!r.identitySource?r.uid:"");
      if(!claim||r.identitySource==="online"||r.identitySource==="teacher-verified")continue;
      let person=roster?.find(p=>p.uid===claim);
      if(!roster){try{const d=await T.db.collection("profiles").doc(claim).get();if(d.exists)person={uid:d.id,name:d.data().name||d.data().email};}catch(e){}}
      if(person&&confirm(ar() ? "تحقق شخصياً من هوية الطالب قبل ربط نتيجة الباركود بحساب: "+person.name+" (الاسم في الباركود: "+r.name+")" : "Verify the student's identity before linking this QR result to: "+person.name+" (QR name: "+r.name+")")){r.uid=person.uid;r.identitySource="teacher-verified";}
    }
    const withU = all.filter(r => r.uid && !r.securityHold && r.score != null && (r.identitySource==="online"||r.identitySource==="teacher-verified"));
    let ok = 0, fail = "";
    for (const r of withU) { try { await sendResult(r.uid, sid, cur.cfg, r); r.sent = true; ok++; } catch (e) { fail = (e && e.code) || String(e); } }
    LS.set("exam-offsess-" + sid, cur); draw();
    const noAcc = all.length - withU.length;
    m.className = fail ? "msg err" : "msg ok";
    m.innerHTML = bi(`أُرسلت ${ok} نتيجة.` + (noAcc ? ` ${noAcc} نتيجة لم تُرسل: بحاجة إلى تدقيق الورقة أو تأكيد هوية الحساب.` : "") + (fail === "permission-denied" ? " بعض الإرسال رُفض: تحقق من عضوية الشعبة وصلاحيات التدريسي." : fail ? " خطأ: " + esc(fail) : "") + (navigator.onLine ? "" : " لا يوجد إنترنت الآن: ستُرسل تلقائياً عند الاتصال."),
      `Sent ${ok}.` + (noAcc ? ` ${noAcc} held for paper or account-identity review.` : "") + (fail ? " Error: " + esc(fail) : ""));
  };
  T.unsub.push(() => { stopScan(); $("r-box").hidden = true; $("r-stop").hidden = true; $("r-scan").hidden = false; });
}

boot();
// time per lab and per experiment for one person (site project labtime/{email}/labs), shown under the clicked button
const hmsT = s => { s = Math.round(s || 0); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return h ? `${h}:${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}` : `${m}:${String(x).padStart(2, "0")}`; };
async function labTimeRow(btn, em, cols) {
  const host = cols ? btn.closest("tr") : btn.parentElement, old = cols ? host.nextElementSibling : host.querySelector(".ltime");
  if (old && old.classList.contains("ltime")) return old.remove();
  const box = document.createElement(cols ? "tr" : "div"); box.className = "ltime";
  const set = h => { if (cols) box.innerHTML = `<td colspan="${cols}" style="padding:6px 10px;background:rgba(127,127,127,.06)">${h}</td>`; else { box.style.margin = "6px 0 10px"; box.innerHTML = h; } };
  set("…"); cols ? host.after(box) : host.appendChild(box);
  try { const q = await firebase.firestore().collection("labtime").doc(lowE(em)).collection("labs").get();
    if (q.empty) return set(`<small style="opacity:.7">${bi("لا يوجد وقت مسجّل في المختبرات بعد.", "No lab time yet.")}</small>`);
    const labs = q.docs.map(x => x.data()).sort((a, b) => (b.total || 0) - (a.total || 0)), all = labs.reduce((a, l) => a + (l.total || 0), 0);
    set(`<b>${bi("الوقت الكلي في المختبرات:", "Total lab time:")}</b> <span dir="ltr">${hmsT(all)}</span>` + labs.map(l => {
      const ex = Object.entries(l.exps || {}).sort((a, b) => { const n = k => k[0] === "e" ? +k.slice(1) : 999; return n(a[0]) - n(b[0]); });
      return `<details style="margin:3px 0"><summary style="cursor:pointer">${esc(l.title)} · <span dir="ltr">${hmsT(l.total)}</span></summary>${ex.map(([k, v]) => `<div style="padding:1px 14px">${esc(v.t || k)} · <span dir="ltr">${hmsT(v.s)}</span></div>`).join("")}</details>`; }).join(""));
  } catch (e) { set(`<small class="msg err">${esc(e.code || String(e))}</small>`); }
}

// ---------- the developer's welcome and "complete your profile" messages ----------
// One private message (exam project chats, from the developer's account) to each verified student: a welcome, and the
// items still missing from their profile, numbered, with the link to complete them. The send date is kept per student
// on this device so the list shows who was told and when.
const REM_FIELDS = [["univ", "الجامعة"], ["college", "الكلية"], ["dept", "القسم"], ["spec", "التخصص"], ["stage", "المرحلة الدراسية"], ["section", "الشعبة"], ["shift", "نوع الدراسة (صباحي / مسائي)"]];
function remMissing(p) {
  const m = [], nm = String(p.name || "").trim().replace(/\s+/g, " ");
  // the name as in official papers: three parts, in Arabic letters, and a person's name (not a title, a place or a nickname)
  const odd = /\b(the|of|and|engineering|university|college|department|great|warrior|king|eng|student)\b|[:@\d_]/i.test(nm);
  if (nm.split(" ").length < 3 || odd) m.push(nm ? `الاسم الثلاثي الحقيقي كما في الوثائق الرسمية (المسجّل حالياً: «${nm}»)` : "الاسم الثلاثي");
  else if (/[A-Za-z]/.test(nm) && !/[\u0600-\u06FF]/.test(nm)) m.push(`كتابة الاسم الثلاثي بالحروف العربية كما في الوثائق الرسمية (المسجّل حالياً: «${nm}»)`);
  REM_FIELDS.forEach(([k, l]) => { if (p.role === "tch" && /^(stage|section|shift)$/.test(k)) return; if (!String(p[k] || "").trim()) m.push(l); });
  return m;
}
const remN = (n, one, two, few, many) => n === 1 ? one : n === 2 ? two : n >= 3 && n <= 10 ? `${n} ${few}` : `${n} ${many}`;
const remHM = sec => { const m = Math.max(1, Math.round((sec || 0) / 60)), h = Math.floor(m / 60), r = m % 60, M = x => remN(x, "دقيقة واحدة", "دقيقتان", "دقائق", "دقيقة");
  return h ? remN(h, "ساعة واحدة", "ساعتان", "ساعات", "ساعة") + (r ? " و" + M(r) : "") : M(m); };
// a message written for this one student: role and level, time in the app and in each lab, experiments done, and only the missing items
function remParts(p, miss, inf) {
  inf = inf || {};
  const SNv = window.SiteNav, use = inf.use || 0, lv = SNv && SNv.level ? SNv.level(p.role, inf.pts || 0) : null;   // the level counts app + labs + experiments
  const ago = inf.seen ? (Date.now() - inf.seen) / 864e5 : 99, labs = (inf.labs || []).filter(l => l.total >= 60).sort((x, y) => y.total - x.total);
  const L = [];
  L.push(`صفتك الحالية في التطبيق: ${({tch: "أستاذ موثّق", stu: "طالب موثّق"})[p.role] || "مستخدم"}${lv ? `، ومستواك: ${lv.icon} ${lv.ar}` : ""}.`);
  if (use > 0) L.push(`مجموع وقتك في التطبيق حتى الآن: ${remHM(use * 60)}${ago < 1 ? "، وآخر نشاط لك اليوم" : ago < 2 ? "، وآخر نشاط لك أمس" : ""}.`);
  if (labs.length) { L.push(`وقتك في المختبرات:`);
    labs.slice(0, 4).forEach(l => { const top = Object.values(l.exps || {}).filter(e => e && e.s >= 60 && e.t && !/صفحة المختبر|المحاكي الافتراضي/.test(e.t)).sort((x, y) => y.s - x.s).slice(0, 2);
      L.push(`• ${l.title}: ${remHM(l.total)}${top.length ? ` (أكثرها: ${top.map(e => `${e.t} ${remHM(e.s)}`).join("، ")})` : ""}`); }); }
  if (inf.done) L.push(`وأنجزت ${inf.done === 1 ? "تجربة واحدة" : inf.done === 2 ? "تجربتين" : inf.done + " تجارب"} وأشّرت عليها في صفحات المختبرات.`);
  L.push(use >= 60 && ago < 3 ? "استمرارك في استعمال التطبيق ملحوظ ومقدَّر، فواصل على هذا النحو."
    : use >= 60 ? "لديك استعمال جيد للتطبيق، ونتطلع إلى عودتك ومتابعة تجاربك."
    : "نتطلع إلى أن نراك أكثر في المختبرات الافتراضية والتجارب.");
  const use0 = L.splice(0).join("\n");
  if (miss.length) {
    L.push(`ولإكمال ملفك الشخصي ${miss.length === 1 ? "بقي نقص واحد" : miss.length === 2 ? "بقي نقصان" : `بقيت ${miss.length} نواقص`}:`);
    miss.forEach((x, i) => L.push(`${i + 1}. ${x}`));
    L.push("", `يُرجى إكمالها من «صفحتي» ثم «تعديل الملف»:`, `${X.BASE}/account.html`, `الملف المكتمل يُظهر اسمك صحيحاً في الامتحانات والتقارير وكشوف الدرجات.`);
  } else L.push("نشكرك على إكمال جميع متطلبات ملفك الشخصي، فهو مكتمل ويُظهر بياناتك صحيحة في الامتحانات والتقارير وكشوف الدرجات.");
  return {"بيان الاستعمال": use0, "حالة الملف": L.join("\n")};
}
// the kinds of message: who it is for (can), who should get it now (need), its title, its text, and how an earlier one is recognised
const MSG = [
  {k: "complete", ic: "📋", t: ["إكمال الملف الشخصي", "Profile completion"], d: ["لمن ملفه ناقص: قائمة بما ينقصه، ومن اكتمل ملفه يصله شكر.", "What is missing from the profile; a thank-you to those who completed it."],
    can: () => true, need: r => r.miss.length > 0, old: ["إكمال الملف الشخصي", "تحية وشكر"]},
  {k: "welcome", ic: "👋", t: ["الترحيب بالمستخدمين الجدد", "Welcome new users"], d: ["ترحيب بمن انضم حديثاً، وما يجده في البوابة، وكيف يوثّق حسابه.", "A welcome, what the portal offers and how to get verified."],
    can: () => true, need: r => r.joined > Date.now() - 7 * 864e5 && !r.sent.promo, lv: 0},   // congratulated on being verified = greeted already
  {k: "promo", ic: "🎓", t: ["تهنئة بالتوثيق (تغيّر الصفة)", "Verification congratulations"], d: ["لمن تحوّل من مستخدم إلى طالب موثّق أو إلى أستاذ موثّق: تأكيد وتهنئة وما صار متاحاً له.", "For a user who became a verified student or teacher: confirmation and what is now open to them."],
    can: r => r.role === "stu" || r.role === "tch", need: r => r.role === "stu" || r.role === "tch", lv: 1},
  {k: "levelup", ic: "🏅", t: ["تهنئة بالارتقاء في المستوى", "Level-up congratulations"], d: ["لمن بلغ المستوى الثاني فما فوق ولم يُهنّأ بمستواه الحالي.", "For those at level 2 or above not yet congratulated on their level."],
    can: r => r.lv > 1, need: r => r.lv > 1, lv: 1},
  {k: "level", ic: "📈", t: ["بيان المستوى ومتطلبات المستوى التالي", "Level and next-level requirements"], d: ["يشرح لكل شخص مستواه ورصيده، والمتبقي له، وكيف ينتقل إلى المستوى الأعلى.", "Each person's level, total, what is left and how to reach the next level."],
    can: r => r.lv > 0, need: r => r.lv > 0 && !r.sent.promo && !r.sent.levelup}   // those letters carry the same statement
];
// texts: the developer's saved one (site config/letters) or the original; fields: what may be written between { } in this kind
let TPL = {};
const msgFields = m => ({...SiteNav.LETTER_FIELDS, ...(m.k === "complete" ? {"بيان الاستعمال": "صفته ووقته في التطبيق والمختبرات", "حالة الملف": "النواقص مرقّمة، أو الشكر لمن اكتمل ملفه"} : {})});
MSG.forEach(m => { const P = r => ({name: r.miss.some(x => /الاسم/.test(x)) ? "" : r.name, role: r.role, app: r.inf.use, lab: r.inf.lab, done: r.inf.done, ...r.inf.ex});
  m.base = () => TPL[m.k] && TPL[m.k].b ? TPL[m.k] : SiteNav.LETTER_TPL[m.k];
  m.tag = r => "sys:" + m.k + (m.k === "levelup" ? ":" + r.role + ":" + r.lv : m.k === "promo" ? ":" + r.role : "");   // a new level or a new role is a new congratulation
  m.title = (r, tpl) => SiteNav.letterTitle(m.k, P(r), false, tpl || m.base());
  m.text = (r, lv, tpl) => SiteNav.letter(m.k, P(r), {lv, tpl: tpl || m.base(), extra: m.k === "complete" ? remParts(r, r.miss, r.inf) : null});
  m.is = (n, r) => n.from === m.tag(r) || (m.k === "levelup" && n.from === "sys:levelup:" + r.lv) || (m.k === "promo" && n.from === "sys:promo" && (r.role === "stu" || /أستاذ|teacher/.test(n.title))) || (n.from === "sys" && ((m.old || []).includes(n.title) || n.title === SiteNav.letterTitle(m.k, P(r)))); });
async function remindUI(start) {
  const ea = firebase.app("exam"), me = ea.auth().currentUser, db = ea.firestore(), FV = firebase.firestore.FieldValue;
  const ov = document.createElement("div");
  ov.style.cssText = "position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.6);display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow:auto";
  ov.innerHTML = `<div class="card" role="dialog" aria-modal="true" style="max-width:820px;width:100%;margin:0;position:relative"><button class="btn ghost" type="button" data-x aria-label="Close" style="position:absolute;top:8px;inset-inline-end:8px;min-height:30px;padding:0 10px">✕</button>
    <h2 style="margin-top:0">📨 ${bi("رسائل نظام المعلومات", "Information system messages")}</h2><div id="rm-b">⏳</div></div>`;
  document.body.appendChild(ov); ov.querySelector("[data-x]").onclick = () => ov.remove();
  const box = ov.querySelector("#rm-b");
  if (!me) { box.innerHTML = `<p class="msg err">${bi("سجّل الدخول في قسم الامتحانات بحساب المطوّر أولاً.", "Sign in to the exam section with the developer account first.")}</p>`; return; }
  try { const d = await firebase.firestore().collection("config").doc("letters").get(); TPL = d.exists ? d.data() : {}; } catch (e) {}
  let rows = [], noprof = 0; const ms = x => x && x.toMillis ? x.toMillis() : 0;
  try {
    const sdb = firebase.firestore();
    const [p, a, tc, bl, us, cards] = await Promise.all([db.collection("profiles").get(), db.collection("approved").get(), db.collection("teachers").get(), db.collection("blocked").get(), sdb.collection("users").get(), sdb.collection("labtime").get()]);
    const ids = q => new Set(q.docs.map(d => d.id)), A = ids(a), Tc = ids(tc), Bl = ids(bl), US = {}, CD = {}, has = new Set(p.docs.map(d => lowE(d.data().email)));
    us.forEach(d => { const x = d.data(); if (x.email) US[lowE(x.email)] = x; }); cards.forEach(d => CD[d.id] = d.data());
    noprof = new Set([...A, ...Tc, ...Object.keys(US)].filter(e => !has.has(e) && !X.ADMINS.includes(e))).size;
    rows = p.docs.map(d => ({uid: d.id, ...d.data()})).map(x => ({...x, em: lowE(x.email)})).filter(x => x.em && x.uid !== me.uid && !X.ADMINS.includes(x.em) && !Bl.has(x.em))
      .map(x => ({...x, role: Tc.has(x.em) ? "tch" : A.has(x.em) ? "stu" : "sub", joined: ms(x.joined), sent: {}, on: false}));
    await Promise.all(rows.map(async r => { const u = US[r.em] || {}, c = CD[r.em] || {}; r.miss = remMissing(r); r.inf = {use: u.usageMin || 0, seen: ms(u.lastSeen), labs: [], done: c.done || 0, ex: {read: c.read || 0, plus: c.plus || 0, boost: c.boost || 0, talk: c.talk || 0}};
      await Promise.all([sdb.collection("labtime").doc(r.em).collection("labs").get().then(q => q.forEach(d => r.inf.labs.push(d.data()))).catch(() => {}),
        // what the information system already sent to this person, from any device
        db.collection("notices").doc(r.uid).collection("n").orderBy("at", "desc").limit(30).get().then(q => { r.old = q.docs.map(d => d.data()); }).catch(() => { r.old = []; r.unk = true; })]);
      r.inf.lab = Math.round(r.inf.labs.reduce((t, l) => t + (l.total || 0), 0) / 60); r.inf.pts = SiteNav.letterPts({app: r.inf.use, lab: r.inf.lab, done: r.inf.done, read: c.read, plus: c.plus, boost: c.boost, talk: c.talk});
      const L = SiteNav.level(r.role, r.inf.pts); r.L = L; r.lv = L ? L.n : 0;
      MSG.forEach(m => { const o = m.can(r) && r.old.find(x => m.is(x, r)); if (o) r.sent[m.k] = {at: ms(o.at), read: !!o.read}; });
      const was = LS.get("rem-sent:" + r.uid); if (was && !r.sent.complete) r.sent.complete = {at: was}; }));
    rows.sort((x, y) => y.joined - x.joined);
  } catch (e) { box.innerHTML = `<p class="msg err">${esc(e.code || String(e))}</p>`; return; }
  const RN = {sub: ["مستخدم", "User"], stu: ["طالب موثّق", "Verified student"], tch: ["أستاذ موثّق", "Verified teacher"]};
  let M = MSG[0], F = {role: "", lv: "", join: "", sent: "", q: ""}, withLv = true, pv = null;
  const ED = {}, cur = () => ED[M.k] || M.base(), same = (a, b) => a.t === b.t && a.b === b.b;   // ED: texts changed in this window, kept while it is open
  const wrong = () => { const f = msgFields(M), c = cur(); return [...new Set(SiteNav.fieldsIn(c.t + "\n" + c.b).filter(x => !(x in f)))]; };
  const due = (m, r) => !r.unk && m.can(r) && m.need(r) && !r.sent[m.k], opt = (v, a, e, c) => `<option value="${v}"${v === c ? " selected" : ""}>${ar() ? a : e}</option>`;
  const shown = () => rows.filter(r => M.can(r) && (!F.role || r.role === F.role) && (!F.lv || r.lv === +F.lv) && (!F.join || r.joined > Date.now() - F.join * 864e5)
    && (!F.sent || (F.sent === "no") === !r.sent[M.k]) && (!F.q || (r.name + " " + r.em).toLowerCase().includes(F.q.toLowerCase())));
  const pick = m => { M = m; withLv = m.lv !== 0; pv = null; rows.forEach(r => r.on = due(m, r)); F = {role: "", lv: "", join: "", sent: "", q: ""}; draw(); };
  const text = r => M.text(r, withLv, cur()).slice(0, 4000);
  const draw = msg => {
    box.innerHTML = `<p style="margin:0 0 6px">${bi("اختر نوع الرسالة. الرقم هو عدد من يستحقونها ولم تصلهم بعد.", "Choose the message. The number is how many are due it and have not had it.")}</p>
      <div id="rm-k" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:8px;margin-bottom:10px">${MSG.map(m => `<button type="button" class="btn${m === M ? "" : " ghost"}" data-k="${m.k}" aria-pressed="${m === M}" style="justify-content:flex-start;text-align:start;white-space:normal;height:auto;padding:9px 12px">${m.ic} ${bi(...m.t)} <b style="margin-inline-start:auto">${rows.filter(r => due(m, r)).length}</b></button>`).join("")}</div>
      <p class="msg" style="margin:0 0 8px">${M.ic} ${bi(...M.d)}</p>
      <div style="border:2px solid var(--cu,#d9692e);border-radius:12px;padding:12px;margin:0 0 10px">
        <b>✏️ ${bi("نص الرسالة (قابل للتعديل، ويُرسَل إلى كل المحددين)", "Message text (editable, sent to everyone selected)")}</b> <span id="rm-st" style="font-size:.88em"></span>
        <label style="display:block;margin:8px 0 3px">${bi("العنوان", "Title")}</label><input id="rm-t" class="rs-q" type="text" dir="rtl" maxlength="110" style="width:100%;box-sizing:border-box">
        <label for="rm-x" style="display:block;margin:8px 0 3px">${bi("النص", "Text")}</label><textarea id="rm-x" dir="rtl" maxlength="3000" rows="12" style="width:100%;box-sizing:border-box;font:inherit;font-size:16px;line-height:1.8;padding:10px 12px;border:1px solid var(--line,#c5d0d8);border-radius:10px;background:var(--bg,#fff);color:inherit;resize:vertical"></textarea>
        <p style="margin:6px 0;font-size:.9em;opacity:.85">${bi("ما بين القوسين { } يُملأ تلقائياً ببيانات كل شخص. اضغط على حقل لإضافته في موضع المؤشر:", "What is between { } is filled in for each person. Press a field to insert it at the cursor:")}</p>
        <div class="row" style="gap:6px;flex-wrap:wrap">${Object.entries(msgFields(M)).map(([f, d]) => `<button type="button" class="btn ghost" data-f="${f}" title="${d}" style="min-height:32px;padding:2px 10px;font-size:.88em">{${f}}</button>`).join("")}</div>
        <p class="msg err" id="rm-w" role="alert" hidden style="margin:8px 0 0"></p>
        <div class="row" style="gap:6px;flex-wrap:wrap;margin-top:10px"><button type="button" class="btn" id="rm-sv">💾 ${bi("حفظ النص واعتماده", "Save as the standard text")}</button><button type="button" class="btn ghost" id="rm-rs">↩️ ${bi("استرجاع النص الأصلي", "Restore the original")}</button></div></div>
      ${M.lv != null ? `<label style="display:flex;gap:8px;align-items:center;margin:0 0 8px;cursor:pointer"><input type="checkbox" id="rm-lv"${withLv ? " checked" : ""}> ${bi("إضافة بيان المستوى ومتطلبات المستوى التالي إلى الرسالة نفسها", "Add the level and next-level requirements to the same message")}</label>` : ""}
      <div id="rm-f" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:8px;margin-bottom:8px">
        <label>${bi("الصفة", "Status")}<select id="rf-role">${opt("", "الكل", "All", F.role)}${Object.keys(RN).map(k => opt(k, ...RN[k], F.role)).join("")}</select></label>
        <label>${bi("المستوى", "Level")}<select id="rf-lv">${opt("", "الكل", "All", F.lv)}${[1, 2, 3, 4, 5].map(n => opt(String(n), "المستوى " + n, "Level " + n, F.lv)).join("")}</select></label>
        <label>${bi("تاريخ الانضمام", "Joined")}<select id="rf-join">${opt("", "أي وقت", "Any time", F.join)}${opt("1", "آخر 24 ساعة", "Last 24 h", F.join)}${opt("7", "آخر 7 أيام", "Last 7 days", F.join)}${opt("30", "آخر 30 يوماً", "Last 30 days", F.join)}</select></label>
        <label>${bi("حالة الإرسال", "Sent")}<select id="rf-sent">${opt("", "الكل", "All", F.sent)}${opt("no", "لم تُرسل له", "Not sent", F.sent)}${opt("yes", "أُرسلت له", "Sent", F.sent)}</select></label>
        <label>${bi("بحث", "Search")}<input id="rf-q" class="rs-q" type="search" value="${esc(F.q)}"></label></div>
      <div class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:8px"><button class="btn ghost" type="button" data-sel="due">${bi("تحديد المستحقين فقط", "Select those due")}</button><button class="btn ghost" type="button" data-sel="all">${bi("تحديد كل الظاهرين", "Select all shown")}</button><button class="btn ghost" type="button" data-sel="none">${bi("إلغاء التحديد", "Clear")}</button></div>
      <div id="rm-l" style="max-height:40vh;overflow:auto;border:1px solid rgba(127,127,127,.3);border-radius:10px"></div>
      <small style="display:block;opacity:.8;margin:6px 0">${bi(`لم يفتح ${noprof} حساباً التطبيق منذ إضافة الصفحات الشخصية، فلا يمكن مراسلتهم الآن. يظهرون هنا عند أول دخول.`, `${noprof} accounts have no profile page yet and cannot be messaged; they appear here once they open the app.`)}</small>
      <b>${bi("معاينة الرسالة", "Preview")}: <span id="rm-pn"></span></b>
      <pre id="rm-pv" style="white-space:pre-wrap;font-family:inherit;background:rgba(127,127,127,.12);border-radius:10px;padding:10px;margin:6px 0 10px;max-height:34vh;overflow:auto"></pre>
      <div class="row" style="gap:8px;align-items:center;position:sticky;bottom:-16px;background:${getComputedStyle(ov.firstElementChild).backgroundColor};border-top:1px solid rgba(127,127,127,.3);padding:10px 0"><button class="btn" type="button" id="rm-go">📨 ${bi("إرسال إلى المحددين", "Send to selected")} (<span id="rm-n"></span>)</button><span id="rm-m" role="status">${msg || ""}</span></div>`;
    box.querySelectorAll("#rm-f label").forEach(l => { l.style.cssText = "display:flex;flex-direction:column;gap:3px;min-width:0"; const c = l.querySelector("select,input"); c.style.width = "100%"; c.style.boxSizing = "border-box"; });
    const q = s => box.querySelector(s), chosen = () => rows.filter(r => r.on && M.can(r));
    const count = () => { q("#rm-n").textContent = chosen().length; q("#rm-go").disabled = !chosen().length || !!wrong().length || !cur().t.trim() || !cur().b.trim(); };
    const prev = r => { pv = r || null; q("#rm-pn").textContent = r ? r.name || r.em : ""; q("#rm-pv").textContent = r ? M.title(r, cur()) + "\n\n" + text(r) : ar() ? "لا أحد في هذه القائمة." : "Nobody in this list."; };
    const list = () => { const S = shown();
      q("#rm-l").innerHTML = S.map(r => { const s = r.sent[M.k]; return `<label style="display:flex;gap:8px;align-items:flex-start;padding:8px 10px;border-bottom:1px solid rgba(127,127,127,.18);cursor:pointer">
        <input type="checkbox" data-u="${esc(r.uid)}"${r.on ? " checked" : ""} style="margin-top:4px"><span style="flex:1;min-width:0"><b>${esc(r.name || r.em)}</b> <small dir="ltr" style="opacity:.7">${esc(r.em)}</small>
        <br><small>${bi(...RN[r.role])}${r.L ? ` · ${r.L.icon} ${bi(`المستوى ${r.lv}`, `Level ${r.lv}`)}` : ""}${r.joined ? ` · ${bi("انضم في", "joined")} ${fmtDate(r.joined)}` : ""}</small>
        ${M.k === "complete" ? `<br><small style="color:${r.miss.length ? "#d32f2f" : "#16a34a"}">${r.miss.length ? "✖ " + r.miss.map(esc).join(" · ") : "✔ " + bi("مكتمل", "Complete")}</small>` : ""}
        ${s ? `<br><small style="opacity:.75">📨 ${bi("أُرسلت له في", "Sent on")} ${fmtDate(s.at)}${s.read ? " · " + bi("قرأها ✓", "read ✓") : ""}</small>` : ""}</span>
        <button type="button" class="btn ghost" data-pv="${esc(r.uid)}" style="min-height:26px;padding:0 8px">👁️ ${bi("المعاينة", "Preview")}</button></label>`; }).join("") || `<p style="padding:10px;margin:0;opacity:.75">${bi("لا أحد يطابق هذا الاختيار.", "Nobody matches.")}</p>`;
      const by = id => rows.find(r => r.uid === id);
      q("#rm-l").querySelectorAll("[data-u]").forEach(c => c.onchange = () => { by(c.dataset.u).on = c.checked; count(); });
      q("#rm-l").querySelectorAll("[data-pv]").forEach(b => b.onclick = e => { e.preventDefault(); prev(by(b.dataset.pv)); q("#rm-pv").scrollIntoView({block: "nearest", behavior: "smooth"}); });
      if (!pv || !S.includes(pv)) prev(S.find(r => r.on) || S[0]); count(); };
    // the text box
    const tt = q("#rm-t"), tx = q("#rm-x"), orig = SiteNav.LETTER_TPL[M.k];
    const state = m => { const c = cur(), w = wrong(), e = q("#rm-w"); e.hidden = !w.length;
      if (w.length) e.innerHTML = bi(`حقل غير معروف: ${w.map(x => esc("{" + x + "}")).join("، ")}. صحّحه أو احذفه لتتمكن من الإرسال.`, `Unknown field: ${w.map(x => esc("{" + x + "}")).join(", ")}. Correct or remove it to send.`);
      q("#rm-st").innerHTML = m || (!same(c, M.base()) ? `<span style="color:#d97706">● ${bi("تعديل غير محفوظ: يُستعمل في الإرسال الآن فقط", "Unsaved change: used for this sending only")}</span>` : !same(c, orig) ? `✔ ${bi("نصّك المعتمد", "Your saved text")}` : bi("النص الأصلي", "Original text"));
      q("#rm-sv").disabled = !!w.length || same(c, M.base()) || !c.t.trim() || !c.b.trim(); q("#rm-rs").disabled = same(c, orig); count(); };
    const show = () => { tt.value = cur().t; tx.value = cur().b; };
    const typed = () => { ED[M.k] = {t: tt.value, b: tx.value}; state(); prev(pv); };
    tt.oninput = tx.oninput = typed; let last = tx; tt.onfocus = () => last = tt; tx.onfocus = () => last = tx;
    box.querySelectorAll("[data-f]").forEach(b => { b.onmousedown = e => e.preventDefault(); b.onclick = () => { last.focus(); last.setRangeText("{" + b.dataset.f + "}", last.selectionStart, last.selectionEnd, "end"); typed(); }; });
    const store = async v => { const FD = firebase.firestore.FieldValue; await firebase.firestore().collection("config").doc("letters").set({[M.k]: v || FD.delete()}, {merge: true}); if (v) TPL[M.k] = v; else delete TPL[M.k]; };
    const fail = e => state(`<span style="color:#d32f2f">${bi("تعذّر الحفظ: ", "Could not save: ")}${esc(e.code || String(e))}</span>`);
    q("#rm-sv").onclick = async () => { const v = {t: tt.value.trim(), b: tx.value.trim()}; try { await store(same(v, orig) ? null : v); delete ED[M.k]; show(); state(`<b style="color:#16a34a">✅ ${bi("حُفظ النص واعتُمد", "Saved")}</b>`); prev(pv); } catch (e) { fail(e); } };
    q("#rm-rs").onclick = async () => { if (!confirm(ar() ? "استرجاع النص الأصلي وحذف تعديلك؟" : "Restore the original and drop your changes?")) return;
      try { if (TPL[M.k]) await store(null); delete ED[M.k]; show(); state(`<b style="color:#16a34a">✅ ${bi("عاد النص الأصلي", "Original restored")}</b>`); prev(pv); } catch (e) { fail(e); } };
    show(); list(); state();
    box.querySelectorAll("[data-k]").forEach(b => b.onclick = () => pick(MSG.find(m => m.k === b.dataset.k)));
    if (q("#rm-lv")) q("#rm-lv").onchange = e => { withLv = e.target.checked; prev(pv); };
    // changing the filter never leaves somebody ticked out of sight
    ["role", "lv", "join", "sent", "q"].forEach(k => { const el = q("#rf-" + k); el[k === "q" ? "oninput" : "onchange"] = () => { F[k] = el.value; const S = new Set(shown()); rows.forEach(r => { if (!S.has(r)) r.on = false; }); list(); }; });
    box.querySelectorAll("[data-sel]").forEach(b => b.onclick = () => { const S = new Set(shown()), k = b.dataset.sel; rows.forEach(r => r.on = S.has(r) && (k === "all" || (k === "due" && due(M, r)))); list(); });
    q("#rm-go").onclick = async () => {
      const L = chosen(); if (!L.length) return; const again = L.filter(r => r.sent[M.k]).length;
      if (!confirm(ar() ? `سترسل رسالة «${M.t[0]}» باسم نظام معلومات البوابة إلى ${SiteNav.arN(L.length, "شخص واحد", "شخصين", "أشخاص", "شخصاً")}.${again ? ` عدد من وصلتهم هذه الرسالة من قبل: ${again}.` : ""} متابعة؟` : `Send “${M.t[1]}” to ${L.length} people?${again ? ` ${again} already had it.` : ""}`)) return;
      box.querySelectorAll("button,input,select,textarea").forEach(x => x.disabled = true); let ok = 0, bad = 0;
      for (const r of L) { q("#rm-m").textContent = `⏳ ${ok + bad + 1} / ${L.length}`;
        try { await db.collection("notices").doc(r.uid).collection("n").add({title: M.title(r, cur()).slice(0, 120), text: text(r), from: M.tag(r), read: false, at: FV.serverTimestamp()});
          r.sent[M.k] = {at: Date.now(), read: false}; r.old.unshift({title: M.title(r, cur()).slice(0, 120), text: text(r), from: M.tag(r), read: false, at: Date.now()}); r.on = false; ok++; } catch (e) { bad++; } }
      draw(`<b style="color:#16a34a">✅ ${bi(`أُرسلت ${ok}`, `${ok} sent`)}</b>${bad ? ` · <b style="color:#d32f2f">${bi(`تعذّر ${bad}`, `${bad} failed`)}</b>` : ""}`);
    };
  };
  /* the register of what was sent: read from the people's own notices, so it holds every earlier sending from any device */
  const KD = f => { const k = String(f || "").split(":")[1]; return MSG.find(m => m.k === k) || (f === "sys" ? MSG[0] : null); };
  const book = () => { const G = {}; rows.forEach(r => r.old.forEach(n => { if (!/^sys(:|$)/.test(n.from || "")) return; const t = ms(n.at) || n.at || 0, k = KD(n.from), id = (k ? k.k : n.title) + "|" + Math.floor(t / 36e5); const g = G[id] = G[id] || {k, title: n.title, at: 0, p: []}; g.at = Math.max(g.at, t); g.p.push({r, n, t}); }));
    const L = Object.values(G).sort((a, b) => b.at - a.at), tot = L.reduce((a, g) => a + g.p.length, 0), time = t => new Date(t).toLocaleString(ar() ? "ar-IQ" : "en-GB", {dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Baghdad"});
    box.innerHTML = `<p>${bi(`كل ما أرسلته باسم نظام معلومات البوابة: <b>${tot}</b> رسالة في <b>${L.length}</b> دفعات. اضغط الدفعة لترى من وصلته ومن قرأها.`, `Everything sent as the information system: <b>${tot}</b> messages in <b>${L.length}</b> batches.`)}</p><label>${bi("بحث باسم أو بريد", "Search by name or email")}<input id="bk-q" class="rs-q" type="search"></label><div id="bk-l"></div>`;
    const list = () => { const q = lowE(box.querySelector("#bk-q").value); box.querySelector("#bk-l").innerHTML = L.map(g => { const P = g.p.filter(x => !q || (x.r.name + " " + x.r.em).toLowerCase().includes(q)); if (!P.length) return ""; const rd = g.p.filter(x => x.n.read).length;
      return `<details${q ? " open" : ""} style="border:1px solid rgba(127,127,127,.3);border-radius:12px;padding:10px 12px;margin:8px 0"><summary style="cursor:pointer">${g.k ? g.k.ic : "📢"} <b>${g.k ? bi(...g.k.t) : esc(g.title)}</b> · ${time(g.at)}<br><small>${bi(`أُرسلت إلى ${g.p.length} · قرأها ${rd} · لم يفتحها ${g.p.length - rd}`, `Sent to ${g.p.length} · read by ${rd} · not opened ${g.p.length - rd}`)}</small></summary>
        ${P.sort((a, b) => a.r.name.localeCompare(b.r.name, "ar")).map(x => `<details style="border-top:1px solid rgba(127,127,127,.2);padding:7px 0"><summary style="cursor:pointer">${x.n.read ? "✅" : "📩"} ${esc(x.r.name || x.r.em)} <small dir="ltr" style="opacity:.7">${esc(x.r.em)}</small> <small>· ${time(x.t)}</small></summary><pre style="white-space:pre-wrap;font-family:inherit;background:rgba(127,127,127,.12);border-radius:10px;padding:10px">${esc(x.n.title)}\n\n${esc(x.n.text)}</pre></details>`).join("")}</details>`; }).join("") || `<p>${bi("لا توجد رسائل.", "No messages.")}</p>`; };
    box.querySelector("#bk-q").oninput = list; list(); };
  const top = document.createElement("div"); top.className = "row"; top.style.cssText = "gap:8px;margin-bottom:12px"; box.before(top);
  const unk = rows.filter(r => r.unk).length, view = v => { top.innerHTML = [["send", "✉️", "إرسال رسالة", "Send a message"], ["log", "📜", "سجل الرسائل المُرسلة", "Register of sent messages"]].map(x => `<button type="button" class="btn${x[0] === v ? "" : " ghost"}" data-vw="${x[0]}">${x[1]} ${bi(x[2], x[3])}</button>`).join("") + (unk ? `<p class="msg err" style="flex-basis:100%;margin:0">${bi(`تعذّر قراءة سجل ${unk} حساباً، فلم يُحسبوا ضمن المستحقين حتى لا تتكرر الرسالة. أعد فتح النافذة لاحقاً.`, `The history of ${unk} accounts could not be read, so they are not counted as due.`)}</p>` : "");
    top.querySelectorAll("[data-vw]").forEach(b => b.onclick = () => view(b.dataset.vw)); v === "log" ? book() : pick(M); };
  view(start === "log" ? "log" : "send");
}
window.MHKSys = remindUI;
// the users card is drawn again by the dashboard's tabs, so the button is put back whenever it is missing
setInterval(() => { const l = $("us-load"); if (!l || $("rm-open")) return; const rb = document.createElement("button"); rb.type = "button"; rb.id = "rm-open"; rb.className = "btn"; rb.style.alignSelf = "end";
  rb.innerHTML = `📨 ${bi("رسائل نظام المعلومات", "Information system messages")}`; rb.onclick = () => remindUI(); l.before(rb, " "); }, 1500);
})();
