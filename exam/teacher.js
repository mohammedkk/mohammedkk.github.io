/* Teacher side of the exam system: question banks, creating exams, the lab-screen QR,
   live tracking (online) or scanning result codes (offline), marking and export. */
(() => {
const X = window.EXAM, $ = id => document.getElementById(id), bi = X.bi, esc = X.esc;
const ar = () => document.documentElement.dataset.lang !== "en";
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
    T.banks = LS.get("exam-banks:" + u.uid) || (T.role === "owner" ? LS.get("exam-banks") || {} : {}); $("no-admin").hidden = true; $("t-auth").innerHTML = "";
    try {
      if (T.role === "owner") { const s = await T.db.collection("examBanks").get(); s.forEach(d => mergeBank(d.data())); }
      else { for (const id of T.allowed) { const d = await T.db.collection("examBanks").doc(id).get().catch(() => null); if (d && d.exists) mergeBank(d.data()); }
        const own = await T.db.collection("examBanks").where("ownerEmail", "==", em).get().catch(() => null); if (own) own.forEach(d => { mergeBank(d.data()); T.allowed.push(d.id); }); }
      LS.set("exam-banks:" + T.user.uid, T.banks);
    } catch (e) {}
    if (T.role === "teacher") Object.keys(T.banks).forEach(id => { if (!T.allowed.includes(id)) delete T.banks[id]; });
    $("b-imp").hidden = T.role !== "owner"; $("c-staff").hidden = T.role !== "owner"; $("c-stu").hidden = false; $("c-inbox").hidden = false; $("ib-tch").hidden = T.role !== "owner"; $("ap-direct").hidden = T.role !== "owner"; $("ap-sync").hidden = T.role !== "owner";
    T.tname = T.role === "owner" ? (u.displayName || em) : null;
    if (T.role === "teacher") { try { const d = await T.db.collection("teachers").doc(em).get(); const x = d.data() || {}; T.tname = ((x.title || "") + " " + (x.name || em)).trim(); } catch (e) { T.tname = em; } }
    $("c-mine").hidden = false; $("c-bed").hidden = false; $("c-users").hidden = T.role !== "owner"; $("c-sims").hidden = T.role !== "owner";
    if (T.role === "owner") { usersUI(); simsUI(); vouchersUI(); }
    ready(); staffUI(); mineUI(); joinQrUI();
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
async function requestForm(u, ver) {
  const box = $("t-auth"), em = (u.email || "").toLowerCase();
  if (!ver) { box.innerHTML = `<div class="card"><p class="msg err" style="margin:0">${bi("أكّد بريدك أولاً من الرابط الذي وصلك، ثم أعد تحميل الصفحة.", "Confirm your email first, then reload.")}</p></div>`; return; }
  let old = null; try { const d = await T.db.collection("teacherRequests").doc(em).get(); if (d.exists) old = d.data(); } catch (e) {}
  const status = old ? ({pending: bi("⏳ طلبك قيد المراجعة. سيُفعَّل حسابك حين يوافق المطور.", "⏳ Your request is under review."), rejected: bi("لم تتم الموافقة على طلبك. تستطيع تعديله وإعادة إرساله.", "Your request was not approved. You can edit and send it again."), approved: bi("✅ وافق المطور على طلبك. أعد تحميل الصفحة.", "✅ Approved. Reload the page.")}[old.status] || "") : "";
  box.innerHTML = `<div class="card"><h2 style="margin-top:0">${bi("طلب صلاحية أستاذ", "Request teacher access")}</h2>
    ${status ? `<p class="msg ${old.status === "rejected" ? "err" : "ok"}">${status}</p>` : `<p class="lead">${bi("لوحة الأستاذ تجريبية ومتاحة بإذن. املأ معلوماتك كاملة ليراجعها المطور؛ ستكون امتحاناتك ومادتك خاصة بك.", "The dashboard is in trial and needs permission. Fill in your details for review; your exams and subject stay yours.")}</p>`}
    <form id="rq-f"><div class="row" style="flex-wrap:wrap">${RQ.map(([k, a, e, t, req]) => `<label style="min-width:240px;flex:1 1 240px"><span>${bi(a, e)}${req ? " *" : ""}</span>${
      t === "sel" ? `<select data-k="${k}">${TITLES.map(([x, y]) => `<option value="${esc(x)}">${bi(x, y)}</option>`).join("")}</select>`
      : t === "area" ? `<textarea data-k="${k}" rows="3"${req ? " required" : ""}></textarea>`
      : `<input type="${t}" data-k="${k}"${req ? " required" : ""}${t === "tel" ? ' dir="ltr"' : ""}>`}</label>`).join("")}</div>
    <p>${bi("البريد:", "Email:")} <b dir="ltr">${esc(em)}</b></p>
    <button class="btn" type="submit">${bi(old ? "تحديث الطلب" : "إرسال الطلب", old ? "Update request" : "Send request")}</button></form>
    <p class="msg" id="rq-m" hidden></p>${contactHTML()}</div>`;
  const f = $("rq-f");
  if (old) f.querySelectorAll("[data-k]").forEach(i => { if (old[i.dataset.k] != null) i.value = old[i.dataset.k]; });
  else if (u.displayName) f.querySelector('[data-k="name"]').value = u.displayName;
  f.onsubmit = async e => { e.preventDefault();
    const o = {email: em, status: "pending", at: firebase.firestore.FieldValue.serverTimestamp()};
    f.querySelectorAll("[data-k]").forEach(i => o[i.dataset.k] = i.value.trim().slice(0, i.tagName === "TEXTAREA" ? 1000 : 120));
    const m = $("rq-m"); m.hidden = false;
    try { await T.db.collection("teacherRequests").doc(em).set(o); window.MHKA && MHKA.send("treq", [o.title, o.name, o.inst, o.dept, o.examSubj].filter(Boolean).join(" · "), {name: o.name, force: 1}); m.className = "msg ok"; m.innerHTML = bi("✅ أُرسل طلبك. سيُراجعه المطور ويتواصل معك.", "✅ Sent. The developer will review it and contact you."); }
    catch (x) { m.className = "msg err"; m.innerHTML = esc(x.code || String(x)); } };
}

const mergeBank = data => { try { const b = JSON.parse(data.json); if (!T.banks[b.id] || (T.banks[b.id].questions || []).length !== b.questions.length || T.banks[b.id].key !== b.key) T.banks[b.id] = b; } catch (e) {} };
const lowE = s => (s || "").trim().toLowerCase();
// the name each person keeps on their profile is the one every list shows (email -> name, uid -> name), read once per load
let PNP = null;
const profNames = () => PNP || (PNP = T.db.collection("profiles").get().then(q => { const em = {}, id = {}, uid = {};
  q.forEach(d => { const x = d.data(); if (x.email) uid[lowE(x.email)] = d.id; if (x.name) { id[d.id] = x.name; if (x.email) em[lowE(x.email)] = x.name; } }); return {em, id, uid}; }).catch(() => ({em: {}, id: {}, uid: {}})));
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
const SRF = [["name", "الاسم", "Name"], ["univ", "الجامعة", "University"], ["college", "الكلية", "College"], ["dept", "القسم", "Department"], ["spec", "التخصص", "Specialisation"], ["stage", "المرحلة", "Year"], ["sno", "الرقم الجامعي", "Student no."], ["phone", "الهاتف", "Phone"]];
// the public teacher directory: the fields students see when choosing who approves them (no phone, no notes)
const dirOf = (em, t) => ({name: t.name || "", title: t.title || "", inst: t.inst || "", college: t.college || "", dept: t.dept || "", spec: t.spec || "", examSubj: t.examSubj || ""});
function staffUI() {
  const say = (id, h, ok) => { const m = $(id); m.hidden = false; m.className = ok ? "msg ok" : "msg err"; m.innerHTML = h; };
  const count = () => (T.role === "owner" ? T.db.collection("approved") : T.db.collection("approved").where("by", "==", lowE(T.user.email))).get().then(q => $("ap-n").textContent = q.size).catch(() => $("ap-n").textContent = "?");
  count();
  const IB = {s: null, t: null};
  const ibTotal = () => { const n = (IB.s || 0) + (T.role === "owner" ? (IB.t || 0) : 0), b = $("ib-n");
    b.textContent = (IB.s === null || (T.role === "owner" && IB.t === null)) ? "…" : n; b.style.background = n ? "#b3261e" : "#1f7a5a"; };
  const drawSR = async () => {
    try { const me = lowE(T.user.email), q = T.role === "owner" ? await T.db.collection("studentRequests").where("status", "==", "pending").get()
        : await T.db.collection("studentRequests").where("to", "==", me).where("status", "==", "pending").get();
      IB.s = q.size; $("ib-sn").textContent = q.size; ibTotal();
      $("sr-rows").innerHTML = q.empty ? `<p style="opacity:.7">${bi("لا توجد طلبات جديدة.", "No new requests.")}</p>` : q.docs.map(d => { const r = d.data();
        return `<div class="card" style="margin:8px 0;padding:10px"><b>${esc(r.name || "")}</b> · ${esc([r.univ, r.college, r.dept, r.stage].filter(Boolean).join(" · "))}${r.at && r.at.toDate ? ` <small style="opacity:.65">· ${esc(r.at.toDate().toLocaleDateString(ar() ? "ar-IQ" : "en-GB"))}</small>` : ""}
          <div style="font-size:.9em;opacity:.8">${SRF.slice(5).map(([k, a, e]) => r[k] ? `${bi(a, e)}: ${esc(r[k])}` : "").filter(Boolean).join(" · ")} <span dir="ltr">${esc(d.id)}</span>${T.role === "owner" && r.to ? ` · ${bi("مُرسَل إلى الأستاذ:", "To teacher:")} <span dir="ltr">${esc(r.to)}</span>` : ""}</div>
          <div class="row" style="margin-top:6px"><button class="btn" type="button" data-sacc="${esc(d.id)}">${bi("قبول", "Accept")}</button><button class="btn ghost" type="button" data-srej="${esc(d.id)}">${bi("رفض", "Reject")}</button></div></div>`; }).join("");
      $("sr-rows").querySelectorAll("[data-sacc]").forEach(b => b.onclick = async () => { const id = b.dataset.sacc, r = q.docs.find(d => d.id === id).data(), prof = {};
        SRF.forEach(([k]) => { if (r[k]) prof[k] = r[k]; });
        try { await T.db.collection("approved").doc(id).set({...prof, by: lowE(T.user.email), at: firebase.firestore.FieldValue.serverTimestamp()}); X.roleCard(T.db, id, "stu");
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
    for (const e of list) await X.roleCard(T.db, e.em, "stu");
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
      $("st-rows").querySelectorAll("[data-rm]").forEach(b => b.onclick = async () => { if (!confirm((ar() ? "إزالة صلاحية الأستاذ عن " : "Remove teacher access for ") + b.dataset.rm + "?")) return; await T.db.collection("teachers").doc(b.dataset.rm).delete(); await T.db.collection("teacherDir").doc(b.dataset.rm).delete().catch(() => {}); X.roleCard(T.db, b.dataset.rm, "sub"); drawStaff(); });
    } catch (e) { $("st-rows").innerHTML = `<tr><td>${esc(e.code || String(e))}</td></tr>`; }
  };
  const drawReq = async () => {
    try { const q = await T.db.collection("teacherRequests").get(); const pend = q.docs.filter(d => d.data().status === "pending"), rej = q.docs.filter(d => d.data().status === "rejected");
      IB.t = pend.length; $("ib-tn").textContent = pend.length; ibTotal();
      const card = d => { const r = d.data();
        return `<details class="card" style="margin:8px 0;padding:10px"><summary><b>${esc(r.title || "")} ${esc(r.name || "")}</b> · ${esc(r.inst || "")} · ${esc(r.examSubj || "")} ${r.status === "rejected" ? bi("(مرفوض)", "(rejected)") : ""}</summary>
          <div style="margin-top:8px">${RQ.map(([k, a, e]) => r[k] ? `<div><span style="opacity:.7">${bi(a, e)}:</span> ${esc(r[k]).replace(/\n/g, "<br>")}</div>` : "").join("")}<div dir="ltr">${esc(d.id)}</div></div>
          <div class="row" style="margin-top:8px"><button class="btn" type="button" data-acc="${esc(d.id)}">${bi("قبول ← اختر بنوكه", "Accept → choose banks")}</button>${r.status === "rejected" ? "" : `<button class="btn ghost" type="button" data-rej="${esc(d.id)}">${bi("رفض", "Reject")}</button>`}</div></details>`; };
      $("rq-rows").innerHTML = pend.length ? pend.map(card).join("") : `<p style="opacity:.7">${bi("لا توجد طلبات جديدة.", "No new requests.")}</p>`;
      $("rq-old").hidden = !rej.length; $("ib-rn").textContent = rej.length; $("rq-rej").innerHTML = rej.map(card).join("");
      $("ib-tch").querySelectorAll("[data-acc]").forEach(b => b.onclick = () => { const r = q.docs.find(d => d.id === b.dataset.acc).data(); $("st-em").value = b.dataset.acc; $("st-nm").value = r.name || ""; $("st-em").scrollIntoView({behavior: "smooth", block: "center"}); $("st-em").focus({preventScroll: true}); say("st-msg", bi("اختر بنوك مواده ثم اضغط «إضافة أو تحديث الأستاذ».", "Choose the banks, then press Add or update."), true); });
      $("ib-tch").querySelectorAll("[data-rej]").forEach(b => b.onclick = async () => { if (!confirm(ar() ? "رفض هذا الطلب؟" : "Reject this request?")) return; await T.db.collection("teacherRequests").doc(b.dataset.rej).update({status: "rejected"}); drawReq(); });
    } catch (e) { $("rq-rows").innerHTML = esc(e.code || String(e)); }
  };
  drawReq();
  $("st-add").onclick = async () => {
    const em = lowE($("st-em").value), banks = [...$("st-banks").querySelectorAll("input:checked")].map(i => i.value);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return say("st-msg", bi("اكتب بريد الأستاذ.", "Type the teacher's email."));
    if (!banks.length) return say("st-msg", bi("اختر بنكاً واحداً على الأقل.", "Choose at least one bank."));
    try { let prof = {}; try { const r = await T.db.collection("teacherRequests").doc(em).get(); if (r.exists) { const x = r.data(); RQ.forEach(([k]) => { if (x[k]) prof[k] = x[k]; }); } } catch (e) {}
      const tdoc = {...prof, name: $("st-nm").value.trim().slice(0, 60) || prof.name || "", banks, by: lowE(T.user.email), at: firebase.firestore.FieldValue.serverTimestamp()};
      await T.db.collection("teachers").doc(em).set(tdoc); await T.db.collection("teacherDir").doc(em).set(dirOf(em, tdoc)); X.roleCard(T.db, em, "tch");
      T.db.collection("teacherRequests").doc(em).update({status: "approved"}).catch(() => {}); drawReq();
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
    <td><select data-k="${esc(k)}"><option value="free"${mode(k) === "free" ? " selected" : ""}>${bi("مجانية", "Free")}</option><option value="paid"${mode(k) === "paid" ? " selected" : ""}>${bi("مدفوعة", "Paid")}</option><option value="trial"${mode(k) === "trial" ? " selected" : ""}>${bi("ساعات مجانية ثم اشتراك", "Free hours, then paid")}</option></select>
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
async function vouchersUI() {
  const fs = firebase.firestore(), mk = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), v => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[v % 32]).join("");
  const draw = async () => {
    try { const q = await fs.collection("vouchers").orderBy("at", "desc").limit(200).get();
      const free = q.docs.filter(d => !d.data().usedBy), used = q.docs.filter(d => d.data().usedBy);
      $("vc-rows").innerHTML = `<p><b>${bi(`${free.length} كوداً جاهزاً`, `${free.length} unused`)}</b></p>` + free.map(d => `<div style="margin:4px 0"><b dir="ltr" style="font-family:monospace;font-size:1.1em;letter-spacing:2px">${esc(d.id)}</b> · ${d.data().months === 12 ? bi("سنة", "1 year") : d.data().months + " " + bi("شهر", "mo")}
          <button class="btn ghost" type="button" data-cp="${esc(d.id)}" style="min-height:26px;padding:0 8px">📋 ${bi("نسخ", "Copy")}</button> <button class="btn ghost" type="button" data-vd="${esc(d.id)}" style="min-height:26px;padding:0 8px">🗑️</button></div>`).join("")
        + (used.length ? `<details><summary>${bi(`المستعملة (${used.length})`, `Used (${used.length})`)}</summary>${used.map(d => `<div><span dir="ltr" style="font-family:monospace">${esc(d.id)}</span> ← <span dir="ltr">${esc(d.data().usedBy)}</span>${d.data().usedAt ? " · " + fmtDate(d.data().usedAt.toMillis()) : ""}</div>`).join("")}</details>` : "");
      $("vc-rows").querySelectorAll("[data-cp]").forEach(b => b.onclick = () => { navigator.clipboard.writeText(b.dataset.cp).then(() => { b.innerHTML = "✅"; }); });
      $("vc-rows").querySelectorAll("[data-vd]").forEach(b => b.onclick = async () => { if (!confirm(ar() ? "حذف هذا الكود؟" : "Delete this code?")) return; await fs.collection("vouchers").doc(b.dataset.vd).delete(); draw(); });
    } catch (e) { $("vc-rows").innerHTML = esc(e.code || String(e)); }
  };
  $("vc-gen").onclick = async () => {
    const n = Math.min(50, Math.max(1, +$("vc-n").value || 1)), months = +$("vc-m").value || 1, b = fs.batch();
    for (let i = 0; i < n; i++) b.set(fs.collection("vouchers").doc(mk()), {months, usedBy: null, by: lowE(T.user.email), at: firebase.firestore.FieldValue.serverTimestamp()});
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
    if (uid) { const d = await T.db.collection("profiles").doc(uid).get(); p = d.exists ? d.data() : null; }
    if (!p && em) { const q = await T.db.collection("profiles").where("email", "==", lowE(em)).limit(1).get(); p = q.empty ? null : q.docs[0].data(); }
    if (p && p.handle) { if (w) w.location.href = "/account.html?u=" + encodeURIComponent(p.handle); else location.href = "/account.html?u=" + encodeURIComponent(p.handle); return; }
    if (w) w.close(); basicCard(em);
  } catch (e) { if (w) w.close(); alert(e.code || String(e)); }
}
// no profile yet (made the next time they open any page signed in): show what the app account already knows
function basicCard(em) {
  em = lowE(em || ""); const r = (T.urows || []).find(x => x.em === em) || {em, name: "", seen: 0, use: 0, role: "sub"};
  const RL = {own: bi("المطور", "Developer"), tch: bi("أستاذ", "Teacher"), stu: bi("طالب", "Student"), sub: bi("مستخدم", "User"), ban: bi("محظور", "Banned")};
  const sub = (T.subs || {})[em], lv = (r.role === "stu" || r.role === "tch") && SN() ? SN().levelBadge(r.role, r.use) : "";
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
  const ROLE = {sub: ["مستخدم", "User"], stu: ["طالب", "Student"], tch: ["أستاذ", "Teacher"], ban: ["محظور", "Banned"]};
  const load = async () => {
    const su = await X.siteUser;
    if (!su || !X.isAdmin(su)) { $("us-rows").innerHTML = `<tr><td colspan="4">${bi("سجّل الدخول في التطبيق بحساب المطور ليظهر المستخدمون.", "Sign in to the app with the developer account to list subscribers.")}</td></tr>`; return; }
    try {
      const subs = {}; try { (await firebase.firestore().collection("subs").get()).forEach(d => { const u = d.data().until; if (u) subs[d.id] = u.toMillis(); }); } catch (e) {}
      T.subs = subs;
      const [us, ap, tc, bl, sbl] = await Promise.all([firebase.firestore().collection("users").get(), T.db.collection("approved").get(), T.db.collection("teachers").get(), T.db.collection("blocked").get(), firebase.firestore().collection("blocked").get().catch(() => ({docs: []}))]);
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
      rows = us.docs.map(d => { const x = d.data(), em = lowE(x.email); return {em, name: PN.em[em] || x.name || "", uid: (PN.uid || {})[em] || "", seen: x.lastSeen ? x.lastSeen.toMillis() : 0, use: x.usageMin || 0,
        role: X.ADMINS.includes(em) ? "own" : Bl.has(em) ? "ban" : Tc.has(em) ? "tch" : A.has(em) ? "stu" : "sub"}; }).filter(r => r.em).sort((a, b) => b.seen - a.seen); T.urows = rows;
      $("us-n").textContent = rows.length; const on = rows.filter(r => Date.now() - r.seen < ONLINE_MS).length;
      $("us-on").innerHTML = `🟢 ${bi("متصل الآن", "online now")}: <b>${on}</b>`; draw();
    } catch (e) { $("us-rows").innerHTML = `<tr><td colspan="4">${esc(e.code || String(e))}</td></tr>`; }
  };
  const draw = () => {
    const q = lowE($("us-q").value), f = $("us-f").value, now = Date.now(), v = id => ($(id) || {}).value || "";
    const fn = lowE(v("uf-name")), fe = lowE(v("uf-em")), fs = v("uf-seen"), fr = v("uf-role"), fu = v("uf-use"), fb = v("uf-sub");
    const subOf = r => { const t = (T.subs || {})[r.em]; return t > now ? "act" : t ? "end" : "none"; };
    const lvOf = r => r.use >= 2400 ? "4" : r.use >= 600 ? "3" : r.use >= 60 ? "2" : "1";
    const seenOk = r => !fs || (fs === "on" ? now - r.seen < ONLINE_MS : fs === "never" ? !r.seen : fs === "day" ? r.seen && now - r.seen < 864e5 : fs === "week" ? r.seen && now - r.seen < 7 * 864e5 : r.seen && now - r.seen >= 7 * 864e5);
    const useOk = r => !fu || (fu === "most" ? r.use > 0 : fu === "h1" ? r.use >= 60 : fu === "zero" ? !r.use : lvOf(r) === fu);
    let list = rows.filter(r => (!f || r.role === f || (f === "on" && now - r.seen < ONLINE_MS) || (f === "lv" && r.role === "stu" && r.use >= 60))
      && (!q || r.em.includes(q) || r.name.toLowerCase().includes(q)) && (!fn || r.name.toLowerCase().includes(fn)) && (!fe || r.em.includes(fe))
      && seenOk(r) && (!fr || r.role === fr) && useOk(r) && (!fb || subOf(r) === fb));
    const S = fu === "most" ? {k: "use", d: -1} : (usersUI.sort || {k: "seen", d: -1}), key = {name: r => r.name.toLowerCase(), em: r => r.em, seen: r => r.seen, role: r => r.role, use: r => r.use, sub: r => (T.subs || {})[r.em] || 0}[S.k];
    list.sort((a, b) => { const x = key(a), y = key(b); return (x > y ? 1 : x < y ? -1 : 0) * S.d; });
    document.querySelectorAll("#c-users th[data-sort] .srt").forEach(e => e.textContent = e.parentElement.dataset.sort === S.k ? (S.d > 0 ? "▲" : "▼") : "");
    $("us-shown").textContent = (ar() ? "المعروض: " : "Shown: ") + list.length;
    list = list.slice(0, 400);
    $("us-rows").innerHTML = list.map(r => `<tr><td class="nm" title="${esc(r.name)}"><a href="#" data-prof="${esc(r.em)}" style="color:inherit">${esc(r.name || r.em.split("@")[0])}</a></td>
      <td class="qr">${r.uid ? `<button type="button" data-qr="${esc(r.em)}" title="${ar() ? "باركود الملف الشخصي: اضغط للتكبير والتنزيل" : "Profile QR: tap to enlarge and download"}">${X.qr(personLink(r.uid), 1)}</button>` : `<span title="${ar() ? "لا توجد صفحة شخصية بعد" : "No profile yet"}" style="opacity:.45">—</span>`}</td><td class="em" title="${esc(r.em)}">${esc(r.em)}</td><td>${seenCell(r.seen)}</td><td>${r.role === "own" ? bi("المطور", "Developer")
      : `<select data-em="${esc(r.em)}">${Object.keys(ROLE).map(k => `<option value="${k}"${k === r.role ? " selected" : ""}>${ROLE[k][ar() ? 0 : 1]}</option>`).join("")}</select>`}</td>
      <td style="white-space:nowrap">${SN() ? SN().usageText(r.use) : r.use + " min"}${(r.role === "stu" || r.role === "tch") && SN() ? "<br>" + SN().levelBadge(r.role, r.use) : ""}</td>
      <td>${(T.subs || {})[r.em] > Date.now() ? `✅ ${bi("حتى", "until")} ${fmtDate((T.subs || {})[r.em])}` : (T.subs || {})[r.em] ? `<span style="opacity:.7">${bi("منتهٍ", "ended")}</span>` : "—"}
        <button class="btn ghost" type="button" data-sub="${esc(r.em)}|1" style="min-height:26px;padding:0 8px">+1 ${bi("شهر", "mo")}</button>${(T.subs || {})[r.em] > Date.now() ? ` <button class="btn ghost" type="button" data-sub="${esc(r.em)}|0" style="min-height:26px;padding:0 8px">${bi("إلغاء", "End")}</button>` : ""}</td></tr>`).join("")
      || `<tr><td colspan="7">${bi("لا نتائج.", "No results.")}</td></tr>`;
    $("us-rows").querySelectorAll("select[data-em]").forEach(s => s.onchange = () => setRole(s.dataset.em, s.value, s));
    $("us-rows").querySelectorAll("[data-qr]").forEach(b => b.onclick = () => { const r = rows.find(x => x.em === b.dataset.qr); if (r && r.uid) bigQR(personLink(r.uid), r.name || r.em, r.em); });
    $("us-rows").querySelectorAll("[data-prof]").forEach(a => a.onclick = e => { e.preventDefault(); openProfile("", a.dataset.prof); });
    $("us-rows").querySelectorAll("[data-sub]").forEach(b => b.onclick = async () => {
      const [em, n] = b.dataset.sub.split("|"), cur = (T.subs || {})[em] || 0, base = Math.max(cur, Date.now());
      const until = +n ? new Date(base + 30 * 864e5) : new Date(Date.now() - 1000);
      if (!+n && !confirm((ar() ? "إنهاء اشتراك " : "End the subscription of ") + em + "?")) return;
      try { await firebase.firestore().collection("subs").doc(em).set({until: firebase.firestore.Timestamp.fromDate(until), by: lowE(T.user.email), at: firebase.firestore.FieldValue.serverTimestamp()});
        T.subs[em] = until.getTime(); draw(); say(+n ? bi(`فُعّل اشتراك ${esc(em)} حتى ${fmtDate(until.getTime())}.`, `${esc(em)} subscribed until ${fmtDate(until.getTime())}.`) : bi(`أُنهي اشتراك ${esc(em)}.`, `Ended for ${esc(em)}.`), true);
      } catch (e) { say(esc(e.code || String(e))); } });
  };
  const setRole = async (em, role, sel) => {
    const r = rows.find(x => x.em === em), prev = r.role;
    if (role === "ban" && !confirm((ar() ? "حظر الحساب " : "Ban ") + em + (ar() ? "؟ لن يستطيع الكتابة في التطبيق ولا دخول الامتحانات." : "?"))) { sel.value = prev; return; }
    const db = T.db, TSv = firebase.firestore.FieldValue.serverTimestamp(), by = lowE(T.user.email);
    try {
      if (role !== "stu") await db.collection("approved").doc(em).delete().catch(() => {});
      if (role !== "tch") { await db.collection("teachers").doc(em).delete().catch(() => {}); await db.collection("teacherDir").doc(em).delete().catch(() => {}); }
      if (role !== "ban") { await db.collection("blocked").doc(em).delete().catch(() => {}); await firebase.firestore().collection("blocked").doc(em).delete().catch(() => {}); }
      if (role === "stu") { const old = await db.collection("approved").doc(em).get(); if (!old.exists) await db.collection("approved").doc(em).set({name: r.name, by, at: TSv}); }
      if (role === "tch") { const old = await db.collection("teachers").doc(em).get(); const t = old.exists ? old.data() : {name: r.name, banks: [], by, at: TSv};
        if (!old.exists) await db.collection("teachers").doc(em).set(t); await db.collection("teacherDir").doc(em).set(dirOf(em, t)); }
      if (role === "ban") { await db.collection("blocked").doc(em).set({by, at: TSv}); await firebase.firestore().collection("blocked").doc(em).set({by, at: TSv}); }
      X.roleCard(db, em, role === "ban" ? "sub" : role);
      // the person's profile card shows the new role at once (on their page and in every list)
      if (role !== "ban") { const ps = await db.collection("profiles").where("email", "==", em).get().catch(() => null);
        if (ps) await Promise.all(ps.docs.map(d => d.ref.update({role}).catch(e => console.warn("profile role", e.code || e)))); }
      r.role = role; say(bi(`صار ${esc(em)}: ${ROLE[role][0]}.`, `${esc(em)} is now: ${ROLE[role][1]}.`) + (role === "tch" ? bi(" اختر بنوك مواده من «الأساتذة وصلاحياتهم».", " Choose their banks under Teachers.") : ""), true);
    } catch (e) { sel.value = prev; say(esc(e.code || String(e))); }
  };
  $("us-q").oninput = draw; $("us-f").onchange = draw; $("us-load").onclick = load;
  ["uf-name", "uf-em"].forEach(id => $(id).oninput = draw); ["uf-seen", "uf-role", "uf-use", "uf-sub"].forEach(id => $(id).onchange = draw);
  $("us-clr").onclick = () => { ["us-q", "uf-name", "uf-em", "uf-seen", "uf-role", "uf-use", "uf-sub", "us-f"].forEach(id => $(id).value = ""); draw(); };
  document.querySelectorAll("#c-users th[data-sort]").forEach(th => th.onclick = () => { const k = th.dataset.sort, S = usersUI.sort || {k: "seen", d: -1};
    usersUI.sort = {k, d: S.k === k ? -S.d : (k === "name" || k === "em" || k === "role" ? 1 : -1)}; draw(); });
  load();
  // keep the online dots current while the list is on screen
  setInterval(() => { const c = $("c-users"); if (document.visibilityState === "visible" && c && !c.hidden && !c.classList.contains("tab-off") && !document.querySelector("#us-rows select:focus")) load(); }, 60e3);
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
      $("sj-name").value = ""; say(bi("سُجّل المقرر.", "Course registered."), true); drawSubjects(); } catch (e) { say(esc(e.code || String(e))); }
  };
  // classes and their members
  const drawClasses = async () => {
    try { const q = await mineQ("classes").get(); const cls = q.docs.map(d => ({id: d.id, ...d.data()}));
      const gp = GRP();
      $("f-class").innerHTML = (gp ? `<option value="@group" selected>👥 ${esc((ar() ? "مجموعة: " : "Group: ") + gp.name)}</option>` : "") + `<option value="">${T.role === "owner" ? bi("كل الطلاب الموثّقين", "All approved students") : bi("اختر الشعبة (إلزامي)", "Choose a class (required)")}</option>` + cls.map(c => `<option value="${esc(c.id)}">${bi("شعبة: ", "Section: ")}${esc(c.name)} · ${esc(c.subjectName || "")}</option>`).join("")
        + `<option value="@pick">🎯 ${ar() ? "طلبة محددون (حسب المرحلة والشعبة والدراسة، أو باليوزر والباركود)" : "Chosen students (by year, section, morning/evening, username or QR)"}</option>`;
      $("f-class").onchange = () => { const v = $("f-class").value, w = $("f-subj-w"); if (w) w.hidden = v !== "@group"; pickPanel(v === "@pick"); };
      if (!cls.length) { $("cl-rows").innerHTML = `<p style="opacity:.7">${bi("لا توجد شُعب دراسية بعد.", "No class sections yet.")}</p>`; return; }
      $("cl-rows").innerHTML = cls.map(c => `<div class="card" style="margin:8px 0;padding:10px"><b>${esc(c.name)}</b> · ${esc(c.subjectName || "")} · ${bi("رمز الانضمام:", "Join code:")} <b dir="ltr" style="font-size:1.2em;letter-spacing:2px">${esc(c.code)}</b>
        <button class="btn ghost" type="button" data-cld="${esc(c.id)}" style="min-height:28px;padding:2px 8px">🗑️</button><div data-mem="${esc(c.id)}">…</div></div>`).join("");
      $("cl-rows").querySelectorAll("[data-cld]").forEach(b => b.onclick = async () => { if (!confirm(ar() ? "حذف هذه الشعبة وأعضائها؟" : "Delete this class and its members?")) return;
        const ref = T.db.collection("classes").doc(b.dataset.cld); const m = await ref.collection("members").get(); for (const d of m.docs) await d.ref.delete(); await ref.delete(); drawClasses(); });
      for (const c of cls) {
        const box = $("cl-rows").querySelector(`[data-mem="${c.id}"]`), m = await T.db.collection("classes").doc(c.id).collection("members").get();
        const pend = m.docs.filter(d => d.data().status === "pending"), ok = m.docs.filter(d => d.data().status === "approved"), PN = await profNames();
        const mn = d => PN.id[d.id] || d.data().name || "";
        box.innerHTML = `<button class="btn ghost" type="button" data-roster="${esc(c.id)}">${bi("تصدير قائمة الشعبة", "Export class roster")}</button><small>${bi(`${ok.length} طالباً في الشعبة`, `${ok.length} students`)}${pend.length ? bi(` · ${pend.length} طلب انضمام:`, ` · ${pend.length} requests:`) : ""}</small>`
          + pend.map(d => `<div><a href="#" data-mprof="${esc(d.id)}" style="color:inherit;font-weight:600">${esc(mn(d))}</a> <span dir="ltr">${esc(d.data().email || "")}</span> <button class="btn" type="button" data-macc="${esc(c.id)}|${esc(d.id)}" style="min-height:28px;padding:2px 8px">${bi("قبول", "Accept")}</button> <button class="btn ghost" type="button" data-mrej="${esc(c.id)}|${esc(d.id)}" style="min-height:28px;padding:2px 8px">${bi("رفض", "Reject")}</button></div>`).join("")
          + (ok.length ? `<details><summary>${bi("الأعضاء", "Members")}</summary>${ok.map(d => `<div><a href="#" data-mprof="${esc(d.id)}" style="color:inherit;font-weight:600">${esc(mn(d))}</a> <span dir="ltr">${esc(d.data().email || "")}</span> <button class="btn ghost" type="button" data-msheet="${esc(c.id)}|${esc(d.id)}" style="min-height:28px;padding:2px 8px">📊 ${bi("كشف الدرجات", "Mark sheet")}</button> <button class="btn ghost" type="button" data-mrej="${esc(c.id)}|${esc(d.id)}" style="min-height:28px;padding:2px 8px">${bi("إخراج", "Remove")}</button></div>`).join("")}</details>` : "");
        box.querySelectorAll("[data-mprof]").forEach(a => a.onclick = e => { e.preventDefault(); const md = m.docs.find(d => d.id === a.dataset.mprof); openProfile(a.dataset.mprof, md && md.data().email); });
        box.querySelector("[data-roster]").onclick = () => X.csv([["Name","Email","Status"],...m.docs.map(d=>[d.data().name||"",d.data().email||"",d.data().status||""])], "class-roster.csv");
        // accepting a member also verifies the account as a student of this teacher (if it isn't verified yet)
        box.querySelectorAll("[data-macc]").forEach(b => b.onclick = async () => { const [ci, mi] = b.dataset.macc.split("|"), md = m.docs.find(d => d.id === mi), x = md ? md.data() : {};
          await T.db.collection("classes").doc(ci).collection("members").doc(mi).update({status: "approved"});
          // create only: if the student is already verified the write is refused (an update), which is fine
          if (x.email) await T.db.collection("approved").doc(x.email).set({name: x.name || "", email: x.email, stage: c.stage || "", by: lowE(T.user.email), via: "class", classId: ci, memberUid: mi, at: firebase.firestore.FieldValue.serverTimestamp()}).then(() => X.roleCard(T.db, x.email, "stu")).catch(() => {});
          drawClasses(); });
        // the student's mark sheet for this class (the class teacher and the owner may read it)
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
        box.querySelectorAll("[data-mrej]").forEach(b => b.onclick = async () => { const [ci, mi] = b.dataset.mrej.split("|"); await T.db.collection("classes").doc(ci).collection("members").doc(mi).delete(); drawClasses(); });
      }
    } catch (e) { $("cl-rows").innerHTML = esc(e.code || String(e)); }
  };
  $("cl-add").onclick = async () => {
    const name = $("cl-name").value.trim(), sj = subjects.find(s => s.id === $("cl-subj").value);
    if (!name || !sj) return say(bi("اكتب اسم الشعبة واختر مقررها (سجّل المقرر أولاً إن لم يوجد).", "Type a class name and choose its subject."));
    const code = Array.from(crypto.getRandomValues(new Uint8Array(6)), v => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[v % 32]).join("");
    try { const ref = await T.db.collection("classes").add({name: name.slice(0, 60), subjectId: sj.id, subjectName: sj.name, code, ownerEmail: em, teacher: T.tname || em, at: firebase.firestore.FieldValue.serverTimestamp()});
      // announce the new class to every verified student (bell notification "join?"); the teacher still accepts each request
      await T.db.collection("classFeed").doc(ref.id).set({name: name.slice(0, 60), subjectName: sj.name, teacher: T.tname || em, ownerEmail: em, code, at: firebase.firestore.FieldValue.serverTimestamp()}).catch(e => console.warn("feed", e.code || e));
      $("cl-name").value = ""; say(bi(`أُنشئت الشعبة. رمز الانضمام: <b dir="ltr">${code}</b>`, `Class created. Join code: <b dir="ltr">${code}</b>`), true); drawClasses(); } catch (e) { say(esc(e.code || String(e))); }
  };
  drawSubjects().then(drawClasses);
  bankEditor(em);
}

// build a question bank in the browser; saved as examBanks (with answers, teacher only) + examPacks (encrypted, for students)
function bankEditor(em) {
  const say = (h, ok) => { const m = $("be-msg"); m.hidden = false; m.className = ok ? "msg ok" : "msg err"; m.innerHTML = h; };
  let B = null;
  const mineIds = () => Object.keys(T.banks).filter(id => T.banks[id].ownerEmail === em);
  const pick = () => { $("be-pick").innerHTML = `<option value="">${bi("➕ بنك جديد", "➕ New bank")}</option>` + mineIds().map(id => `<option value="${esc(id)}">${esc(T.banks[id].title.ar)} (${T.banks[id].questions.length})</option>`).join(""); };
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
      T.banks[B.id] = JSON.parse(JSON.stringify(B)); if (T.allowed && !T.allowed.includes(B.id)) T.allowed.push(B.id); LS.set("exam-banks:" + T.user.uid, T.banks);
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
    delete T.banks[id]; LS.set("exam-banks:" + T.user.uid, T.banks); if (T.db && T.user) T.db.collection("examBanks").doc(id).delete().catch(() => {}); drawBanks(); });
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
  $("f-pool").innerHTML = on.length ? bi(`${on.length} تجارب · ${n} سؤالاً متاحاً`, `${on.length} experiments · ${n} questions available`) : bi("لم تحدد أي تجربة بعد", "No experiment chosen yet");
  const want = +$("f-n").value || 0; if (on.length && want > n) $("f-pool").innerHTML += " · " + bi(`⚠️ طلبت ${want} سؤالاً والمتاح ${n} فقط`, `⚠️ you asked for ${want} but only ${n} exist`);
}
$("f-n").oninput = poolInfo;
$("p-r").innerHTML = X.RES.map(r => `<option value="${r}"${r === 2 ? " selected" : ""}>${X.fmtR(r)}</option>`).join("");
$("p-r2").innerHTML = X.RES.map(r => `<option value="${r}"${r === 3.3 ? " selected" : ""}>${X.fmtR(r)}</option>`).join("");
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
    T.banks[b.id] = b; LS.set("exam-banks:" + T.user.uid, T.banks); drawBanks();
    if (T.db && T.user) await T.db.collection("examBanks").doc(b.id).set({json: JSON.stringify(b), title: b.title, count: b.questions.length, updated: firebase.firestore.FieldValue.serverTimestamp()});
    m.className = "msg ok"; m.innerHTML = bi(`تم استيراد ${b.questions.length} سؤالاً.`, `Imported ${b.questions.length} questions.`);
  } catch (err) { m.className = "msg err"; m.innerHTML = bi("الملف ليس بنك أسئلة صالحاً (يجب أن يكون ملف teacher.json فيه الإجابات).", "Not a valid bank file (it must be the teacher.json file with answers)."); }
};

// ---------- entering the exam: board codes and the changing screen code (both optional) ----------
const entryUI = () => { const on = $("f-bd").checked, live = EMBED || document.querySelector("input[name=mode]:checked").value === "on";
  $("f-bdnw").hidden = $("f-bdp").hidden = !on; $("f-bdp").href = "/exam/boards.html?n=" + (+$("f-bdn").value || 10);
  $("f-rot").disabled = !live; if (!live) $("f-rot").checked = false; $("f-rotw").style.opacity = live ? 1 : .5; };
["f-bd", "f-bdn"].forEach(id => $(id).addEventListener("input", entryUI));
document.querySelectorAll("input[name=mode]").forEach(r => r.addEventListener("change", entryUI)); entryUI();
const newTok = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1e6).padStart(6, "0");

// ---------- new exam ----------
// an exam for a work group: the subject written here is the one shown in each student's record
function groupFields(subjects) {
  const gp = GRP(); if (!gp || $("f-subj-w")) return;
  const l = document.createElement("label"); l.id = "f-subj-w";
  l.innerHTML = `<span>${bi("المقرر الدراسي (يُسجَّل في كشف درجات الطالب)", "Course (kept in the student's record)")}</span><input type="text" id="f-subj" list="f-subj-l" maxlength="100"><datalist id="f-subj-l">${subjects.map(s => `<option value="${esc(s.name)}">`).join("")}</datalist>`;
  $("f-class").closest("label").after(l);
  const b = T.banks[$("f-bank").value]; $("f-subj").value = (subjects[0] && subjects[0].name) || (b && b.title && b.title.ar) || "";
}
// ---------- chosen students: an exam only these students may enter ----------
// Filters (year, section, morning/evening) add the matching approved students from their profiles; a @username or a
// profile QR adds one student. The exam then lists their emails (as group exams do), and only they can open it.
const PICK = new Map();   // email -> {name, handle}
const STG = {"1": ["الأولى", "1", "1st", "first"], "2": ["الثانية", "2", "2nd", "second"], "3": ["الثالثة", "3", "3rd", "third"], "4": ["الرابعة", "4", "4th", "fourth"], "5": ["الخامسة", "5", "5th", "fifth"]};
const stageNo = s => { s = String(s || "").trim().toLowerCase(); return Object.keys(STG).find(k => STG[k].some(x => s === x.toLowerCase() || s.includes(x.toLowerCase()))) || ""; };
// a section written as A/B/C, "شعبة أ" or "ا" counts as the same Arabic letter
const secOf = s => { s = String(s || "").replace(/[\s.\-_]/g, "").replace(/^(شعبة|section)/i, "").toUpperCase();
  return {A: "أ", B: "ب", C: "ج", D: "د", E: "هـ", F: "و", "ا": "أ", "إ": "أ", "ه": "هـ"}[s] || s; };
let PICKERS = null;   // the students this teacher may choose from: email -> profile
async function pickPool() {
  if (PICKERS) return PICKERS;
  const me = lowE(T.user.email), out = new Map(), [pq, aq] = await Promise.all([T.db.collection("profiles").get(),
    (T.role === "owner" ? T.db.collection("approved") : T.db.collection("approved").where("by", "==", me)).get().catch(() => ({docs: []}))]);
  const ok = new Set(aq.docs.map(d => d.id));
  if (T.role !== "owner") { try { const cq = await T.db.collection("classes").where("ownerEmail", "==", me).get();
    for (const c of cq.docs) (await c.ref.collection("members").where("status", "==", "approved").get()).forEach(m => m.data().email && ok.add(lowE(m.data().email))); } catch (e) {} }
  const A = {}; aq.docs.forEach(d => A[d.id] = d.data());
  pq.forEach(d => { const x = d.data(), em = lowE(x.email); if (em && ok.has(em)) out.set(em, {...(A[em] || {}), ...x, uid: d.id}); });
  ok.forEach(em => { if (!out.has(em) && A[em]) out.set(em, {...A[em], email: em}); });   // approved but no profile yet: name and year from the approval
  return PICKERS = out;
}
function drawPick() {
  const box = $("pk-list"); if (!box) return;
  box.innerHTML = PICK.size ? [...PICK].map(([em, x]) => `<span class="chip" style="display:inline-flex;gap:6px;align-items:center;margin:3px">${esc(x.name || em)}${x.handle ? ` <small dir="ltr" style="opacity:.7">@${esc(x.handle)}</small>` : ""}<button type="button" data-pkx="${esc(em)}" style="border:0;background:none;cursor:pointer;font-size:15px" aria-label="remove">✕</button></span>`).join("")
    : `<small style="opacity:.7">${bi("لم يُضف أي طالب بعد.", "No students added yet.")}</small>`;
  $("pk-n").textContent = PICK.size ? (ar() ? `${PICK.size} طالباً` : `${PICK.size} students`) : "";
  box.querySelectorAll("[data-pkx]").forEach(b => b.onclick = () => { PICK.delete(b.dataset.pkx); drawPick(); });
}
const pkSay = (h, ok) => { const m = $("pk-msg"); m.hidden = !h; m.className = "msg " + (ok ? "ok" : "err"); m.innerHTML = h || ""; };
async function addOne(raw) {
  raw = String(raw || "").trim(); if (!raw) return;
  const mu = raw.match(/[?&]u=([a-z0-9_.]{3,20})/i), em0 = raw.match(/[\w.+-]+@[\w-]+\.[\w.]+/);
  let em = em0 ? lowE(em0[0]) : "", h = mu ? mu[1].toLowerCase() : raw.replace(/^@/, "").toLowerCase(), x = null;
  try {
    if (!em) { if (!/^[a-z0-9_.]{3,20}$/.test(h)) return pkSay(bi("اكتب اسم المستخدم مثل @ali_k، أو البريد، أو امسح باركود صفحة الطالب.", "Type a username like @ali_k or an email, or scan the student's page QR."));
      const hd = await T.db.collection("handles").doc(h).get(); if (!hd.exists) return pkSay(bi(`لا يوجد مستخدم باسم @${esc(h)}.`, `No user @${esc(h)}.`));
      const pd = await T.db.collection("profiles").doc(hd.data().uid).get(); x = pd.data() || {}; em = lowE(x.email); }
    else { const pq = await T.db.collection("profiles").where("email", "==", em).limit(1).get().catch(() => null); x = pq && !pq.empty ? pq.docs[0].data() : {email: em}; }
    if (!em) return pkSay(bi("لم أجد بريد هذا المستخدم.", "Could not find this user's email."));
    const pool = await pickPool();
    if (!pool.has(em)) return pkSay(T.role === "owner" ? bi(`${esc(x.name || em)} ليس طالباً موثّقاً بعد، فلا يستطيع دخول الامتحانات.`, `${esc(x.name || em)} is not an approved student yet.`)
      : bi(`${esc(x.name || em)} ليس من طلابك (لم تعتمده أنت ولا هو عضو في إحدى شُعبك).`, `${esc(x.name || em)} is not one of your students.`));
    PICK.set(em, {name: x.name || pool.get(em).name || em, handle: x.handle || ""}); drawPick(); pkSay(bi(`أُضيف ${esc(x.name || em)}.`, `Added ${esc(x.name || em)}.`), true);
  } catch (e) { pkSay(esc(e.code || String(e))); }
}
let pkStop = null;
function pickPanel(on) {
  let pn = $("f-pick");
  if (!on) { if (pn) pn.hidden = true; if (pkStop) { pkStop(); pkStop = null; } return; }
  if (!pn) {
    pn = document.createElement("div"); pn.id = "f-pick"; pn.className = "card"; pn.style.cssText = "flex:1 1 100%;margin:4px 0 0;padding:12px;border-color:#2e6db4";
    const opt = (id, a, e, list) => `<label style="flex:1 1 130px"><span>${bi(a, e)}</span><select id="${id}"><option value="">${bi("الكل", "All")}</option>${list.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join("")}</select></label>`;
    pn.innerHTML = `<b>🎯 ${bi("الطلبة الذين يحق لهم دخول هذا الامتحان", "Students allowed into this exam")}</b> <small id="pk-n" style="opacity:.8"></small>
      <p class="lead" style="margin:4px 0 8px">${bi("اختر المرحلة والشعبة والدراسة ثم «إضافة المطابقين»، أو أضف طالباً باسم المستخدم أو بمسح باركود صفحته. لا يدخل الامتحان إلا من في القائمة.", "Pick year, section and study, then “Add matching”, or add a student by username or by scanning their page QR. Only listed students can enter.")}</p>
      <div class="row" style="flex-wrap:wrap;align-items:flex-end">
        ${opt("pk-st", "المرحلة", "Year", [["1", "الأولى"], ["2", "الثانية"], ["3", "الثالثة"], ["4", "الرابعة"], ["5", "الخامسة"]])}
        ${opt("pk-sec", "الشعبة", "Section", ["أ", "ب", "ج", "د", "هـ", "و"].map(x => [x, x]))}
        ${opt("pk-sh", "الدراسة", "Study", [["صباحي", "صباحي"], ["مسائي", "مسائي"]])}
        <button class="btn" type="button" id="pk-add" style="flex:none">➕ ${bi("إضافة المطابقين", "Add matching")}</button></div>
      <div class="row" style="flex-wrap:wrap;align-items:flex-end;margin-top:6px">
        <label style="flex:1 1 200px"><span>${bi("اسم المستخدم أو البريد", "Username or email")}</span><input id="pk-u" dir="ltr" placeholder="@username" autocomplete="off"></label>
        <button class="btn ghost" type="button" id="pk-ua" style="flex:none">${bi("إضافة", "Add")}</button>
        <button class="btn ghost" type="button" id="pk-cam" style="flex:none">📷 ${bi("مسح باركود الطالب", "Scan student QR")}</button>
        <span id="pk-pic"></span>
        <button class="btn ghost" type="button" id="pk-clr" style="flex:none">${bi("مسح القائمة", "Clear list")}</button></div>
      <video id="pk-vid" hidden playsinline muted style="width:100%;max-width:360px;border-radius:10px;margin-top:8px"></video>
      <p class="msg" id="pk-msg" hidden></p>
      <div id="pk-list" style="margin-top:6px"></div>`;
    $("f-class").closest("label").after(pn);
    $("pk-st").value = stageNo($("f-stage").value) || "";
    $("pk-add").onclick = async () => {
      const b = $("pk-add"); b.disabled = true;
      try { const pool = await pickPool(), st = $("pk-st").value, sec = $("pk-sec").value, sh = $("pk-sh").value; let n = 0, noShift = 0;
        pool.forEach((x, em) => {
          if (st && stageNo(x.stage) !== st) return;
          if (sec && secOf(x.section) !== sec) return;
          const shf = x.shift || (/مسائي/.test(x.section || "") ? "مسائي" : /صباحي/.test(x.section || "") ? "صباحي" : "");
          if (sh && shf !== sh) { if (!shf) noShift++; return; }
          if (!PICK.has(em)) { PICK.set(em, {name: x.name || em, handle: x.handle || ""}); n++; } });
        drawPick();
        pkSay(n ? bi(`أُضيف ${n} طالباً مطابقاً.`, `${n} matching students added.`) + (noShift ? "<br>" + bi(`${noShift} طالباً لم يحددوا في صفحتهم «صباحي أو مسائي» فلم يُضافوا؛ أضفهم باليوزر.`, `${noShift} students have not set morning/evening on their page, so they were left out; add them by username.`) : "")
          : bi("لا يوجد طلاب مطابقون. تأكد أن الطلاب أكملوا المرحلة والشعبة والدراسة في صفحتهم.", "No matching students. Check that students filled in year, section and study on their page."), !!n);
      } catch (e) { pkSay(esc(e.code || String(e))); }
      b.disabled = false;
    };
    $("pk-ua").onclick = () => { addOne($("pk-u").value); $("pk-u").value = ""; };
    $("pk-u").onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); $("pk-ua").click(); } };
    $("pk-clr").onclick = () => { PICK.clear(); drawPick(); pkSay(""); };
    $("pk-pic").appendChild(X.picBtn(t => addOne(t), () => pkSay(bi("لم أجد باركوداً في الصورة.", "No QR found in the picture.")), "btn ghost"));
    $("pk-cam").onclick = async () => {
      const v = $("pk-vid");
      if (pkStop) { pkStop(); pkStop = null; v.hidden = true; $("pk-cam").innerHTML = `📷 ${bi("مسح باركود الطالب", "Scan student QR")}`; return; }
      try { v.hidden = false; $("pk-cam").innerHTML = `⏹ ${bi("إيقاف الكاميرا", "Stop camera")}`; pkStop = await X.scanner(v, t => addOne(t)); }
      catch (e) { v.hidden = true; pkSay(bi("تعذّر فتح الكاميرا. استعمل «باركود من صورة».", "Could not open the camera. Use “QR from a picture”.")); $("pk-cam").innerHTML = `📷 ${bi("مسح باركود الطالب", "Scan student QR")}`; }
    };
  }
  pn.hidden = false; drawPick();
}
$("f-new").onsubmit = async e => {
  e.preventDefault(); $("f-err").hidden = true;
  const b = T.banks[$("f-bank").value]; if (!b) return;
  const all = [...$("f-exps").querySelectorAll("input")], on = all.filter(i => i.checked).map(i => +i.value);
  if (all.length && !on.length) { $("f-err").hidden = false; $("f-err").innerHTML = bi("حدّد التجارب الداخلة في الامتحان أولاً.", "Choose the experiments in the exam first."); $("f-exps").scrollIntoView({behavior: "smooth", block: "center"}); return; }
  const filter = on.length ? on : null;
  const pool = b.questions.filter(q => !filter || filter.includes(q.x)).length;
  const n = Math.min(+$("f-n").value || 10, pool);
  const cfg = {bank: b.id, lab: b.lab, title: b.title, type: $("f-type").value, weight: +$("f-weight").value || 0, n, dur: Math.max(1, Math.round(+$("f-dur").value || 10)), maxExits: +$("f-x").value, classId: $("f-class").value || "", nb: $("f-nb").checked ? 1 : 0, stage: $("f-stage").value, prac: pCfg(), pr: +$("f-pr").value, filter, exps: (filter || []).map(k => ({k: String(k), ar: ((b.experiments || {})[k] || [""])[0], en: ((b.experiments || {})[k] || ["", ""])[1]}))};
  const mode = EMBED ? "on" : document.querySelector("input[name=mode]:checked").value, gp = GRP();
  if ($("f-bd").checked) cfg.bd = Math.min(40, Math.max(1, Math.round(+$("f-bdn").value || 10)));
  if (mode === "on" && $("f-rot").checked) cfg.rot = 1;
  if (EMBED) cfg.review = 1;   // the teacher checks each paper before its mark goes to the student
  if (cfg.classId === "@group") {
    const emails = gp ? gp.emails() : [];
    if (!emails.length) { $("f-err").hidden = false; $("f-err").innerHTML = bi("لا يوجد طلاب في المجموعة بعد. أضف الطلاب من قسم «الطلاب» أولاً.", "The group has no students yet. Add them under Students first."); return; }
    Object.assign(cfg, {classId: "", groupId: gp.id, groupName: gp.name, emails, subject: ($("f-subj").value || "").trim().slice(0, 100)});
  }
  if (cfg.classId === "@pick") {
    const emails = [...PICK.keys()];
    if (!emails.length) { $("f-err").hidden = false; $("f-err").innerHTML = bi("أضف الطلبة المشمولين بالامتحان أولاً (حسب المرحلة والشعبة والدراسة، أو باليوزر والباركود).", "Add the students who sit the exam first (by year, section, study, username or QR)."); $("f-pick").scrollIntoView({behavior: "smooth", block: "center"}); return; }
    if (emails.length > 300) { $("f-err").hidden = false; $("f-err").innerHTML = bi("الحد الأعلى 300 طالب في الامتحان الواحد.", "At most 300 students per exam."); return; }
    const f = [["pk-st", v => bi("المرحلة ", "Year ") + ({1: "الأولى", 2: "الثانية", 3: "الثالثة", 4: "الرابعة", 5: "الخامسة"}[v] || v)], ["pk-sec", v => bi("شعبة ", "Section ") + v], ["pk-sh", v => v]]
      .map(([id, fm]) => $(id) && $(id).value ? fm($(id).value).replace(/<[^>]+>/g, "") : "").filter(Boolean);
    Object.assign(cfg, {classId: "", groupId: "pick-" + Math.random().toString(36).slice(2, 10), groupName: (f.length ? f.join(" · ") : (ar() ? "طلبة محددون" : "Chosen students")) + ` (${emails.length})`, emails});
  }
  if (T.role !== "owner" && !cfg.classId && !cfg.groupId) {
    $("f-err").hidden = false; $("f-err").textContent = bi("اختر إحدى شعبك أولاً؛ لا يمكن إجراء امتحان عام بصلاحية التدريسي.", "Choose one of your classes; only the developer can create a portal-wide exam."); return;
  }
  if (mode === "on") {
    if (!T.db || !T.user || !navigator.onLine) { $("f-err").hidden = false; $("f-err").innerHTML = bi("لا يوجد إنترنت. اختر «بدون إنترنت».", "No internet. Choose offline."); return; }
    const ref = T.db.collection("exams").doc(Math.random().toString(36).slice(2, 8).toUpperCase());
    try {
      await ref.set({...cfg, status: "open", owner: T.user.uid, ownerEmail: lowE(T.user.email), created: firebase.firestore.FieldValue.serverTimestamp()});
      await ref.collection("key").doc("k").set({k: b.key});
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
    location.hash = "s=" + ref.id; openOnline(ref.id);
  } else {
    const hyb = mode === "both", sid = (hyb ? "HYB" : "OFF") + Math.random().toString(36).slice(2, 7).toUpperCase();
    if (hyb) {
      cfg.hyb = true;
      // the online channel: students who have internet drop their result code into exams/{sid}/sub/{uid}
      try {
        if (!T.db || !T.user || !navigator.onLine) throw {code: "offline"};
        await T.db.collection("exams").doc(sid).set({title: cfg.title, type: cfg.type, n: cfg.n, dur: cfg.dur, weight: cfg.weight, status: "hybrid", bank: cfg.bank, classId: cfg.classId || "", ...(cfg.groupId ? {groupId: cfg.groupId, groupName: cfg.groupName || "", emails: cfg.emails} : {}), owner: T.user.uid, ownerEmail: lowE(T.user.email), created: firebase.firestore.FieldValue.serverTimestamp()});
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
    q.forEach(d => { if (seen.has(d.id)) return; const e = d.data(); rows.push({sid: d.id, t: e.created ? e.created.toMillis() : Date.now(), title: e.title, local: false, online: true}); }); } catch (e) {} }
  return rows.sort((a, b) => b.t - a.t);
}
// Keep historical exams and marks; never delete records when creating an exam.
async function drawHistory() {
  const rows = [];
  (localSessions()).forEach(sid => { const s = LS.get("exam-offsess-" + sid); if (s) rows.push({t: s.created, title: s.cfg.title, type: s.cfg.type, mode: "off", st: Object.keys(s.results).length + " " + (ar() ? "نتيجة" : "results"), href: "#off=" + sid}); });
  if (T.db && T.user) { try { const q = await (T.role === "owner" ? T.db.collection("exams") : T.db.collection("exams").where("ownerEmail", "==", lowE(T.user.email))).limit(60).get();
    q.forEach(d => { const e = d.data(); rows.push({t: e.created ? e.created.toMillis() : 0, title: e.title, type: e.type, mode: "on", st: e.status, href: "#s=" + d.id}); }); } catch (e) {} }
  rows.sort((a, b) => b.t - a.t);
  const seenH = new Set(); for (let i = rows.length - 1; i >= 0; i--) { const id = new URLSearchParams(rows[i].href.slice(1)); const k = id.get("s") || id.get("off"); if (rows[i].mode === "on" && (localSessions()).includes(k)) rows.splice(i, 1); }

  const stName = s => ({open: bi("مفتوح للتسجيل", "Open"), running: bi("جارٍ", "Running"), ended: bi("انتهى", "Ended")}[s] || esc(s));
  $("h-rows").innerHTML = rows.length ? rows.map(r => `<tr><td>${r.t ? fmtDate(r.t) : ""}</td><td>${bi(esc(r.title.ar), esc(r.title.en))}</td><td>${bi(...X.typeName(r.type))}</td><td>${r.mode === "on" ? "🌐" : "📴"}</td><td>${stName(r.st)}</td><td><a class="btn ghost" style="min-height:36px;padding:6px 12px" href="${r.href}">${bi("فتح", "Open")}</a></td></tr>`).join("")
    : `<tr><td colspan="6">${bi("لا توجد امتحانات بعد.", "No exams yet.")}</td></tr>`;
  $("h-rows").querySelectorAll("a").forEach(a => a.onclick = e => { e.preventDefault(); location.hash = a.getAttribute("href").slice(1); const h = new URLSearchParams(location.hash.slice(1)); h.get("s") ? openOnline(h.get("s")) : openOffline(h.get("off")); });
}
$("s-close").onclick = () => { T.unsub.forEach(f => f()); T.unsub = []; stopScan(); T.sess = null; history.replaceState(null, "", location.pathname); $("v-sess").hidden = true; $("v-home").hidden = false; drawHistory(); };

// ---------- session (shared) ----------
function sessHeader(cfg, code, joinUrl, sub) {
  $("v-home").hidden = true; $("v-sess").hidden = false; if (!T.sess.shown) { T.sess.shown = true; scrollTo(0, 0); }
  $("s-title").innerHTML = bi(esc(cfg.title.ar) + " · " + X.typeName(cfg.type)[0], esc(cfg.title.en) + " · " + X.typeName(cfg.type)[1]);
  $("s-sub").innerHTML = sub;
  joinQR(cfg, joinUrl, code);
  $("s-meta").innerHTML = `<div><span>${bi("الأسئلة", "Questions")}</span><b>${cfg.n}${cfg.pr != null ? ` <small style="font-weight:500">(${Math.round(cfg.pr * 100)}% ${bi("عملي", "practical")})</small>` : ""}</b></div><div><span>${bi("الوقت", "Time")}</span><b id="m-dur">${bi(cfg.dur + " د", cfg.dur + " min")}</b></div><div><span>${bi("الخروج المسموح", "Exits allowed")}</span><b>${cfg.maxExits}</b></div><div><span>${bi("الدرجة", "Marks")}</span><b>${cfg.weight}</b></div><div><span>${bi("الوقت المتبقي", "Time left")}</span><b id="m-left">—</b></div>${expsHTML(cfg)}${cfg.prac ? `<div style="grid-column:1/-1"><span>${bi("السؤال العملي الأول", "Practical first question")}</span><b style="font-size:14.5px;font-weight:500">${bi(...X.PK[cfg.prac.k || "I"])} · ${cfg.prac.rand ? bi("قيم مختلفة لكل طالب", "values per student") : `${cfg.prac.v} V · ${X.fmtR(cfg.prac.r1)}${cfg.prac.k !== "I" ? " · " + X.fmtR(cfg.prac.r2) : ""}`} · ±${cfg.prac.tol}%${cfg.prac.photo ? " · 📷" : ""}</b></div>` : ""}`;
  const gp = GRP(); let sb = $("s-grp"); if (sb) sb.remove();
  if (gp && T.sess.mode === "on" && cfg.status !== "ended" && (!cfg.groupId || cfg.groupId === gp.id)) {
    $("s-screen").insertAdjacentHTML("afterend", `<div id="s-grp" style="margin-top:8px"><button class="btn" type="button">📤 ${bi("إرسال الباركود إلى المحادثة", "Send the code to the chat")}</button><p class="msg ok" style="margin:8px 0 0" hidden></p></div>`);
    sb = $("s-grp"); const b = sb.querySelector("button"), m = sb.querySelector("p"), done = () => { m.hidden = false; m.innerHTML = bi("وصل الباركود إلى محادثة المجموعة.", "The code is in the group chat."); b.innerHTML = "📤 " + bi("إرسال مرة أخرى", "Send again"); };
    if (T.sess.sent) done();
    b.onclick = async () => { b.disabled = true; try {
        await gp.send(`📝 ${cfg.title.ar} · ${X.typeName(cfg.type)[0]}\n${cfg.n} سؤال · ${cfg.dur} دقيقة · الدرجة ${cfg.weight}\n${X.BASE}/exam/#j=${code}&g=${gp.id}`);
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
  const markCell = r => !rev || r.mark == null ? `<b>${r.mark != null ? r.mark : "—"}</b>` : `<span style="display:flex;gap:6px;align-items:center"><input type="number" data-mk="${esc(r.uid)}" value="${ed[r.uid] ?? r.mark}" min="0" max="${weight}" step="0.25" aria-label="${ar() ? "الدرجة" : "Mark"}" style="width:84px;min-height:40px;padding:4px 8px"><button class="btn${r.sentMark != null ? " ghost" : " green"}" type="button" data-app="${esc(r.uid)}" style="min-height:40px;padding:4px 12px;white-space:nowrap">${r.sentMark != null ? bi("إعادة الإرسال", "Send again") : bi("اعتماد وإرسال", "Approve and send")}</button></span>${r.sentMark != null ? `<small>✅ ${bi(`وصلت الطالب: ${r.sentMark}`, `Sent: ${r.sentMark}`)}</small>` : ""}`;
  const seeBtn = r => T.banks[(T.sess.cfg || {}).bank] && r.ids && r.done ? `<br><button class="btn ghost" type="button" data-see="${esc(r.uid || r.rkey)}" style="min-height:34px;padding:3px 10px;margin-top:4px">👁️ ${bi("الأجوبة", "Answers")}</button>` : "";
  const seats = {}; list.forEach(r => { if (r.board) seats[r.board] = (seats[r.board] || 0) + 1; });
  const seat = r => !r.board ? "" : `<br><span class="tag${seats[r.board] > 1 ? " bad" : ""}">📍 ${bi("لوحة", "Board")} ${esc(r.board)}${seats[r.board] > 1 ? " · " + bi("مكررة", "repeated") : ""}</span>`;
  const more = r => { const s = T.sess; if (s.mode !== "on") return ""; const cap = s.newRules ? 30 : 5, x = r.extra || 0;
    return (x ? `<br><small>⏱️ +${x} ${bi("د", "min")}</small>` : "") + (s.cfg && s.cfg.status === "running" && r.ids && !r.done && x + 5 <= cap ? `<br><button class="btn ghost" type="button" data-more="${esc(r.uid)}" style="min-height:34px;padding:3px 10px;margin-top:4px">⏱️ ${bi("+5 دقائق له", "+5 min")}</button>` : ""); };
  $("s-rows").innerHTML = list.map((r, i) => `<tr data-u="${esc(r.uid || "")}"><td>${i + 1}</td><td><b>${esc(r.name)}</b>${seat(r)}</td><td>${esc(r.stage)}</td><td>${st(r)}${more(r)}</td><td>${r.answered}/${r.n || "—"}</td><td>${r.exits ? `<span class="tag ${r.exits > 0 ? "bad" : ""}">${r.exits}</span>` : 0}</td><td>${r.score != null ? r.score + "/" + r.total : "—"}${r.nP != null ? `<br><small>${bi("ع", "P")} ${r.sP}/${r.nP} · ${bi("ن", "T")} ${r.sT}/${r.nT}</small>` : ""}${seeBtn(r)}</td><td>${markCell(r)}</td><td>${pracCell(r)}</td></tr>`).join("")
    || `<tr><td colspan="9">${bi("لم يدخل أي طالب بعد.", "No students yet.")}</td></tr>`;
  $("s-rows").querySelectorAll("[data-mk]").forEach(i => { i.oninput = () => { ed[i.dataset.mk] = i.value; }; i.onblur = () => setTimeout(() => { if (T.redraw) T.redraw(); }, 400); });
  $("s-rows").querySelectorAll("[data-app]").forEach(b => b.onclick = async () => { b.disabled = true; await T.sess.approve([b.dataset.app]); });
  $("s-rows").querySelectorAll("[data-more]").forEach(b => b.onclick = () => { b.disabled = true;
    T.db.collection("exams").doc(T.sess.code).collection("att").doc(b.dataset.more).update({extra: firebase.firestore.FieldValue.increment(5)}).catch(e => alert(e.code || e)); });
  $("s-rows").querySelectorAll("[data-see]").forEach(b => b.onclick = () => seeAnswers(list.find(r => (r.uid || r.rkey) === b.dataset.see)));
  let all = $("s-appall"); if (all) all.remove();
  const wait = rev ? list.filter(r => r.mark != null && r.sentMark == null) : [];
  if (wait.length) { $("s-csv").insertAdjacentHTML("beforebegin", `<button class="btn green" id="s-appall" type="button">✅ ${bi(`اعتماد الكل وإرسال الدرجات (${wait.length})`, `Approve all and send (${wait.length})`)}</button>`);
    $("s-appall").onclick = async e => { e.currentTarget.disabled = true; await T.sess.approve(wait.map(r => r.uid)); }; }
  focusRow();
  $("s-rows").querySelectorAll("[data-ph]").forEach(b => b.onclick = async () => {
    const d = await T.db.collection("exams").doc(T.sess.code).collection("photo").doc(b.dataset.ph).get().catch(() => null);
    const img = d && d.exists && d.data().img; if (!img) return alert(ar() ? "لا توجد صورة." : "No photo.");
    $("screen").hidden = false; $("sc-title").textContent = (list.find(x => x.uid === b.dataset.ph) || {}).name || ""; $("sc-qr").innerHTML = `<img src="${img}" alt="" style="width:100%;border-radius:10px">`; $("sc-sub").textContent = ""; });
  $("s-rows").querySelectorAll("[data-pok]").forEach(b => b.onclick = () => { const ok = b.dataset.v === "1" ? null : false;
    if (T.sess.mode === "on") T.db.collection("exams").doc(T.sess.code).collection("att").doc(b.dataset.pok).update({photoOk: ok === null ? firebase.firestore.FieldValue.delete() : false});
    else T.sess.regradeOff(b.dataset.pok, ok === null ? undefined : false); });
  $("s-csv").onclick = () => X.csv([[ar() ? "الاسم" : "Name", ar() ? "المرحلة" : "Stage", ar() ? "الصحيح" : "Correct", ar() ? "من" : "Of", ar() ? "الدرجة" : "Mark", ar() ? "من" : "Out of", ar() ? "العملي" : "Practical", ar() ? "من" : "Of", ar() ? "النظري" : "Theory", ar() ? "من" : "Of", ar() ? "مرات الخروج" : "Exits", ar() ? "اللوحة" : "Board", ar() ? "ملاحظة" : "Note"],
    ...list.map(r => [r.name, r.stage, r.score ?? "", r.total ?? "", r.mark ?? "", weight, r.sP ?? "", r.nP ?? "", r.sT ?? "", r.nT ?? "", r.exits || 0, r.board || "", r.forced === "exits" ? (ar() ? "سُلّم تلقائياً بسبب الخروج" : "auto-submitted: exits") : r.forced === "time" ? (ar() ? "انتهى الوقت" : "time up") : ""])], `exam-${T.sess.code}.csv`);
}
// one student's paper: each question, the answer given and the right one
function seeAnswers(r) {
  if (!r) return; const c = T.sess.cfg, b = T.banks[c.bank], km = {...keyMap(b), ...X.pracKey(c.prac, r.seed || "", r.photoOk)}, a = r.ans || {};
  const val = (q, v) => v === undefined || v === null || v === "" ? "—" : q.ty === "tf" ? (v === true || v === "true" ? bi("صح", "True") : bi("خطأ", "False")) : q.ty === "mcq" || (!q.ty && q.o) ? X.rtlHTML((q.o || [])[+v] ?? String(v)) : `<bdi dir="ltr">${esc(v)}${q.u ? " " + esc(q.u) : ""}</bdi>`;
  const d = document.createElement("dialog"); d.style.cssText = "width:min(720px,94vw);max-height:88vh;overflow:auto;border:0;border-radius:16px;padding:18px;background:var(--bg,#fff);color:inherit";
  d.innerHTML = `<div style="display:flex;align-items:center;gap:8px"><h3 style="margin:0;flex:1">${esc(r.name || "")} · ${r.score}/${r.total}</h3><button class="btn ghost" type="button" data-x>✕</button></div>` + (r.ids || []).map((id, i) => { const q = km[id] || {}, ok = km[id] && X.gradeOne(q, a[id]);
    const t = q.t || (id === "prac-R" ? (ar() ? "العملي: قياس المقاومة" : "Practical: resistance") : id === "prac-X" ? (ar() ? "العملي: القياس الثاني" : "Practical: second reading") : id);
    return `<div style="padding:10px 0;border-bottom:1px solid rgba(127,127,127,.25)"><b>${ok ? "✅" : "❌"} ${i + 1}.</b> ${X.rtlHTML(t)}<div>${bi("جواب الطالب:", "Answer:")} <b>${val(q, a[id])}</b></div>${ok ? "" : `<div>${bi("الصحيح:", "Correct:")} <b>${val(q, typeof q.a === "number" ? +(+q.a).toFixed(3) : q.a)}</b></div>`}</div>`; }).join("");
  document.body.appendChild(d); d.showModal(); d.querySelector("[data-x]").onclick = () => d.close(); d.onclick = e => { if (e.target === d) d.close(); }; d.onclose = () => d.remove();
}
function expsHTML(cfg) {
  const b = T.banks[cfg.bank], ex = (b && b.experiments) || {};
  if (!cfg.filter || !cfg.filter.length) return "";
  return `<div style="grid-column:1/-1"><span>${bi("التجارب الداخلة", "Experiments included")}</span><b style="font-size:14.5px;font-weight:500">${cfg.filter.map(k => esc(k) + ". " + (ex[k] ? bi(esc(ex[k][0]), esc(ex[k][1])) : "")).join("<br>")}</b></div>`;
}
function pracCell(r) {
  const c = T.sess && T.sess.cfg && T.sess.cfg.prac; if (!c) return "—";
  const sp = X.pracSpec(c, r.seed || ""), key = X.pracKey(c, r.seed || "", r.photoOk), a = r.ans || {};
  const ok = id => a[id] !== undefined && a[id] !== null && a[id] !== "" ? (X.gradeOne(key[id], a[id]) ? "✅" : "❌") : "";
  let h = `<small dir="ltr" style="display:block;line-height:1.5">${c.rand ? `${sp.v} V · ${X.fmtR(sp.r1)}${sp.r2 ? " · " + X.fmtR(sp.r2) : ""}<br>` : ""}R: ${a["prac-R"] ?? "—"} kΩ ${ok("prac-R")} <span style="opacity:.6">(${X.fmtR(sp.rm)})</span><br>${sp.k === "V" ? "V" : "I"}: ${a["prac-X"] ?? "—"} ${sp.unit} ${ok("prac-X")} <span style="opacity:.6">(${sp.target.toFixed(2)})</span></small>`;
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
  const joinUrl = () => X.BASE + "/exam/#j=" + sid + (ex && ex.rot && toks.length ? "&k=" + toks[toks.length - 1] : "");
  const rotate = () => { if (!ex || !ex.rot || !T.sess.newRules || ex.status === "ended" || Date.now() - tokAt < 30000) return; tokAt = Date.now(); gate.set({t: [...toks.slice(-3), newTok()]}).catch(() => {}); };
  const sess = T.sess;
  T.unsub.push(gate.onSnapshot(d => { const first = !sess.newRules; sess.newRules = true; toks = (d.exists && d.data().t) || []; if (!first) tokAt = Date.now(); if (ex && ex.rot && toks.length) joinQR(ex, joinUrl(), sid); if (ex) regrade(); }, () => {}));
  const regrade = () => {
    if (!ex) return; const b = T.banks[ex.bank];
    const ended = ex.status === "ended" || (ex.startAt && Date.now() > ex.startAt.toMillis() + ex.dur * 60000 + 20000);
    const over = a => ended && (!a.extra || !ex.startAt || Date.now() > ex.startAt.toMillis() + (ex.dur + a.extra) * 60000 + 20000);
    const list = atts.map(a => { const r = {...a, answered: Object.values(a.ans || {}).filter(v => v !== "" && v !== null).length, n: (a.ids || []).length || ex.n};
      if (b && a.ids && (a.done || over(a))) { const km = {...keyMap(b), ...X.pracKey(ex.prac, sid + ":" + a.uid, a.photoOk)}, g = X.grade(km, a.ids, a.ans || {}), sp = X.gradeSplit(km, a.ids, a.ans || {}); Object.assign(r, sp); r.score = g.ok; r.total = g.n; r.mark = markOf(g.ok, g.n, ex.weight); r.sentMark = ex.review && a.mark != null ? a.mark : null; if (r.sentMark != null && a.score === g.ok) r.mark = a.mark;
        if (!ex.review && (a.score !== g.ok || a.total !== g.n || a.mark !== r.mark) && !T.gradeQ.has(a.uid + g.ok + ":" + a.photoOk)) { T.gradeQ.add(a.uid + g.ok + ":" + a.photoOk); ref.collection("att").doc(a.uid).update({score: g.ok, total: g.n, mark: r.mark, ...sp}).then(() => sendResult(a.uid, sid, ex, {...r, ...sp}).catch(() => {})).catch(() => T.gradeQ.delete(a.uid + g.ok + ":" + a.photoOk)); } }
      r.split = r.nP != null ? {sP: r.sP, nP: r.nP, sT: r.sT, nT: r.nT} : {}; r.ans = a.ans; r.seed = sid + ":" + a.uid; return r; }).sort((a, b2) => (a.name || "").localeCompare(b2.name || "", "ar"));
    drawRows(list, ex.weight);
    if (!b) { $("s-msg").hidden = false; $("s-msg").className = "msg err"; $("s-msg").innerHTML = bi("بنك الأسئلة غير موجود على هذا الجهاز، فلا يمكن التصحيح. استورده أولاً.", "The question bank is not on this device, so marking is not possible. Import it first."); }
  };
  // the teacher's approval: the mark (as counted, or as changed by hand) goes to the student's record and notifies them
  T.sess.approve = async uids => { const bad = [];
    for (const uid of uids) { const r = T.rows.find(x => x.uid === uid); if (!r) continue; const typed = (T.sess.edit || {})[uid], mark = Math.min(ex.weight, Math.max(0, typed === undefined || typed === "" || !isFinite(+typed) ? r.mark : +typed));
      try { await sendResult(uid, sid, ex, {...r, mark}); await ref.collection("att").doc(uid).update({score: r.score, total: r.total, mark, ...r.split}); if (T.sess.edit) delete T.sess.edit[uid]; } catch (e) { bad.push(`${r.name}: ${e.code || e.message || e}`); } }
    regrade(); if (bad.length) alert((ar() ? "لم تُرسل: " : "Not sent: ") + bad.join("\n")); };
  // students who joined the group after the exam was made may sit it too
  const syncGroup = () => { const gp = GRP(); if (!gp || !ex || ex.groupId !== gp.id || ex.status === "ended") return; const now = gp.emails(), miss = now.filter(e => !(ex.emails || []).includes(e)); if (miss.length) ref.update({emails: [...new Set((ex.emails || []).concat(miss))]}).catch(() => {}); };
  if (GRP()) { const gt = setInterval(syncGroup, 5000); T.unsub.push(() => clearInterval(gt)); }
  T.unsub.push(ref.onSnapshot(d => {
    ex = d.data(); if (!ex) return;
    T.sess.cfg = ex; syncGroup();
    sessHeader(ex, sid, joinUrl(), bi("🌐 بالإنترنت · افتح هذه اللوحة على هاتفك من الباركود الصغير", "🌐 Online · open this dashboard on your phone from the small code") + `<span style="display:inline-block;width:64px;vertical-align:middle;margin-inline-start:8px;background:#fff;border-radius:6px">${X.qr(X.BASE + "/exam/teacher.html#s=" + sid, 2)}</span>`);
    ctlOnline(ref, ex); regrade();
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
  if (ex.status === "open") c.innerHTML = `<button class="btn big green" id="c-start" type="button">▶️ ${bi("ابدأ الامتحان للجميع", "Start the exam for everyone")}</button><p class="lead">${bi("اطلب من الطلاب مسح الباركود والتسجيل، ثم اضغط ابدأ.", "Ask students to scan and register, then press start.")}${GRP() ? " " + bi("أو أرسل الباركود إلى المحادثة ليدخلوا منها.", "Or send the code to the chat.") : ""}</p>`;
  else if (ex.status === "running") c.innerHTML = `<button class="btn blue" id="c-more" type="button">⏱️ ${bi("+5 دقائق", "+5 min")}</button><button class="btn red" id="c-end" type="button">⏹️ ${bi("إنهاء الامتحان الآن", "End the exam now")}</button>`;
  else c.innerHTML = `<p class="msg ok">${bi("انتهى الامتحان. الدرجات في الجدول ويمكن تصديرها.", "The exam has ended. Marks are in the table and can be exported.")}</p>`;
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
    if (!existing || !existing.exists) await ref.set({title:cfg.title,type:cfg.type,n:cfg.n,dur:cfg.dur,weight:cfg.weight,status:"ended",bank:cfg.bank,classId:cfg.classId,...(cfg.groupId?{groupId:cfg.groupId,groupName:cfg.groupName||"",emails:cfg.emails}:{}),owner:T.user.uid,ownerEmail:lowE(T.user.email),created:firebase.firestore.FieldValue.serverTimestamp()});
  }
  const p = T.db.collection("examResults").doc(uid).collection("r").doc(sid).set({sid, from: T.tname || "", title: cfg.title || null, type: cfg.type, weight: cfg.weight, name: r.name || "", score: r.score, total: r.total, mark: r.mark, sP: r.sP ?? null, nP: r.nP ?? null, sT: r.sT ?? null, nT: r.nT ?? null, classId: cfg.classId || "", ...(cfg.groupId ? {groupId: cfg.groupId, groupName: cfg.groupName || "", subject: cfg.subject || "", stage: cfg.stage || ""} : {}), at: firebase.firestore.FieldValue.serverTimestamp()});
  return p;
};
function openOffline(sid) {
  T.unsub.forEach(f => f()); T.unsub = []; stopScan();
  const s = localSessions().includes(sid) && LS.get("exam-offsess-" + sid); if (!s) return;
  const b = T.banks[s.cfg.bank];
  T.sess = {mode: "off", code: sid, cfg: s.cfg};
  const hyb = !!(s.cfg.hyb && !s.cfg.hybOff);
  const cfgQR = {v: 1, h: hyb ? 1 : 0, s: sid, b: s.cfg.bank, k: b ? b.key : "", n: s.cfg.n, m: s.cfg.dur, ty: s.cfg.type, w: s.cfg.weight, x: s.cfg.maxExits, nb: s.cfg.nb ? 1 : 0, ...(s.cfg.bd ? {bd: s.cfg.bd} : {}), r: s.cfg.pr, f: s.cfg.filter, p: s.cfg.prac ? [s.cfg.prac.k, s.cfg.prac.v, s.cfg.prac.r1, s.cfg.prac.r2, s.cfg.prac.tol, s.cfg.prac.photo ? 1 : 0, s.cfg.prac.rand ? 1 : 0] : null};
  const joinUrl = X.BASE + "/exam/#o=" + X.packObj(cfgQR);
  sessHeader(s.cfg, sid, joinUrl, hyb ? bi("🔀 كلاهما · من عنده إنترنت تصل نتيجته إلى الجدول تلقائياً، ومن ليس عنده يعرض لك باركود نتيجته فتمسحه هنا.", "🔀 Both · results from students with internet arrive in the table by themselves; the others show you a code to scan here.") : bi("📴 بدون إنترنت · كل طالب يبدأ وقته حين يضغط «ادخل الامتحان»، وبعد التسليم يعرض لك باركود نتيجته.", "📴 Offline · each student's time starts when they press Enter, and after submitting they show you a result code."));
  $("s-ctl").innerHTML = ""; $("s-scan-card").hidden = false; $("m-left").textContent = "—";
  const cur0 = () => LS.get("exam-offsess-" + sid);
  T.sess.regradeOff = (rkey, ok) => { const cur = cur0(), r = cur.results[rkey]; if (!r) return; r.photoOk = ok; const bank = T.banks[s.cfg.bank]; const ans = r.ans || {};
    const km2 = {...keyMap(bank), ...X.pracKey(s.cfg.prac, r.seed, ok)}, g = X.grade(km2, r.ids || [], ans); Object.assign(r, X.gradeSplit(km2, r.ids || [], ans)); r.score = g.ok; r.total = g.n; r.mark = markOf(g.ok, g.n, s.cfg.weight); LS.set("exam-offsess-" + sid, cur); draw(); autoSend(rkey); };
  const autoSend = rkey => { const cur = cur0(), r = cur.results[rkey]; if (!r || !r.uid || r.score == null || !T.db || !T.user) return;
    sendResult(r.uid, sid, cur.cfg, r).then(() => { const c2 = cur0(); if (c2.results[rkey]) { c2.results[rkey].sent = true; LS.set("exam-offsess-" + sid, c2); } }).catch(() => {}); };
  const draw = () => { const cur = cur0(); drawRows(Object.values(cur.results).sort((a, c) => (a.name || "").localeCompare(c.name || "", "ar")), cur.cfg.weight); };
  draw();
  // one result code, from the camera or from the online channel
  const ingest = (txt, quiet) => {
        const m = $("r-last"); if (!quiet) m.hidden = false;
        if (!txt.startsWith("EXR1:")) { m.className = "msg err"; m.innerHTML = bi("هذا ليس باركود نتيجة.", "That is not a result code."); return; }
        let r; try { r = X.unpackObj(txt.slice(5)); } catch (e) { return; }
        if (r.s !== sid) { m.className = "msg err"; m.innerHTML = bi("هذه النتيجة من امتحان آخر.", "This result belongs to another exam."); return; }
        const bank = T.banks[s.cfg.bank]; const ans = {}; (r.i || []).forEach((id, k) => ans[id] = r.a[k]);
        const seed = sid + ":" + r.nm + ":" + r.d, key0 = cur0().results[r.nm + "|" + r.d], pOk = key0 ? key0.photoOk : undefined;
        const kmo = bank ? {...keyMap(bank), ...X.pracKey(s.cfg.prac, seed, pOk)} : null, spo = kmo ? X.gradeSplit(kmo, r.i || [], ans) : {};
        const g = bank ? X.grade(kmo, r.i || [], ans) : {ok: null, n: (r.i || []).length};
        const cur = cur0();
        cur.results[r.nm + "|" + r.d] = {...spo, ans, seed, photoOk: pOk, rkey: r.nm + "|" + r.d, uid: r.u || "", name: r.nm, stage: r.st, board: /^[1-9]\d?$/.test(r.b || "") ? r.b : "", exits: r.x, forced: r.f, done: true, ids: r.i, answered: Object.values(ans).filter(v => v !== null && v !== "").length, n: (r.i || []).length, score: g.ok, total: g.n, mark: g.ok == null ? null : markOf(g.ok, g.n, s.cfg.weight)};
        LS.set("exam-offsess-" + sid, cur); draw(); autoSend(r.nm + "|" + r.d);
        m.className = "msg ok"; m.innerHTML = bi(`✅ ${esc(r.nm)}: ${g.ok}/${g.n}`, `✅ ${esc(r.nm)}: ${g.ok}/${g.n}`); try { navigator.vibrate && (!quiet && navigator.vibrate(80)); } catch (e) {}
  };
  if (hyb && T.db) {
    T.unsub.push(T.db.collection("exams").doc(sid).collection("sub").onSnapshot(q => q.docChanges().forEach(ch => {
      const d = ch.doc.data(); if (!d || !d.p) return;
      const seen = (cur0().seenSub || {}); if (seen[ch.doc.id] === d.p.length) return;
      ingest(d.p, true); const c = cur0(); c.seenSub = {...(c.seenSub || {}), [ch.doc.id]: d.p.length}; LS.set("exam-offsess-" + sid, c);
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
    const cur = cur0(), all = Object.values(cur.results), withU = all.filter(r => r.uid && r.score != null);
    let ok = 0, fail = "";
    for (const r of withU) { try { await sendResult(r.uid, sid, cur.cfg, r); r.sent = true; ok++; } catch (e) { fail = (e && e.code) || String(e); } }
    LS.set("exam-offsess-" + sid, cur); draw();
    const noAcc = all.length - withU.length;
    m.className = fail ? "msg err" : "msg ok";
    m.innerHTML = bi(`أُرسلت ${ok} نتيجة.` + (noAcc ? ` ${noAcc} طالب بلا حساب في التطبيق لم تُرسل لهم.` : "") + (fail === "permission-denied" ? " بعض الإرسال رُفض: تحقق من عضوية الشعبة وصلاحيات التدريسي." : fail ? " خطأ: " + esc(fail) : "") + (navigator.onLine ? "" : " لا يوجد إنترنت الآن: ستُرسل تلقائياً عند الاتصال."),
      `Sent ${ok}.` + (noAcc ? ` ${noAcc} without an app account.` : "") + (fail ? " Error: " + esc(fail) : ""));
  };
  T.unsub.push(() => { stopScan(); $("r-box").hidden = true; $("r-stop").hidden = true; $("r-scan").hidden = false; });
}

boot();
})();
