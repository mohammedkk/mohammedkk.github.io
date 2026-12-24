/* Student side of the exam system. Two modes:
   online  (#j=<examId>): Firestore; the teacher starts the exam and marks it live.
   offline (#o=<config>): no internet; the join QR carries everything, the result goes back to the teacher as a QR. */
(() => {
const X = window.EXAM, $ = id => document.getElementById(id), bi = X.bi, esc = X.esc;
const ar = () => document.documentElement.dataset.lang !== "en";
const show = v => ["scan", "join", "wait", "done"].forEach(k => { $("v-" + k).hidden = k !== v; });
const err = (id, a, e) => { const el = $(id); el.innerHTML = bi(a, e); el.hidden = false; };
const LS = {get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }};
const draftKey = (uid,sid) => "exam-draft:" + uid + ":" + sid;
const draft = () => S.user && LS.get(draftKey(S.user.uid,S.sid));
const saveDraft = extra => {
  if (!S.user) return;
  LS.set(draftKey(S.user.uid,S.sid), {ans:S.ans,exits:S.exits,...(draft()||{}),ans:S.ans,exits:S.exits,...extra});
};
let devId = LS.get("exam-dev"); if (!devId) { devId = Math.random().toString(36).slice(2, 10); LS.set("exam-dev", devId); }

const S = {mode: null, sid: null, cfg: null, user: null, db: null, ex: null, paper: null, ans: {}, cur: 0, exits: 0, end: 0, done: false, unsub: []};
// without guard.js (an old copy of the app) the exam runs as before
const G = !window.GUARD ? {room: (f) => f(), approved: () => true, mayStart: () => true, start() {}, stop() {}, ev() {}, doneNote() {}} : GUARD.student({S, dev: devId, exit: () => exitEvent(), quiet: () => Date.now() < ignoreUntil || camAsk});

// ---------- entry ----------
// a verified student's name and year come from the profile (approved/{email}); the fields are filled and locked
const STAGE_NO = {"الأولى": "1", "الثانية": "2", "الثالثة": "3", "الرابعة": "4", "الخامسة": "5", "1st": "1", "2nd": "2", "3rd": "3", "4th": "4", "5th": "5"};
async function fromProfile(u) {
  try {
    const d = await EXA.firestore().collection("approved").doc((u.email || "").toLowerCase()).get();
    if (!d.exists) return;
    const p = d.data(), nm = (p.name || "").trim(), st = STAGE_NO[(p.stage || "").trim()] || (/^[1-5]$/.test(p.stage || "") ? p.stage : "");
    if (nm) { $("j-name").value = nm; $("j-name").readOnly = true; }
    if (st && [...$("j-stage").options].some(o => o.value === st)) { $("j-stage").value = st; $("j-stage").disabled = true; }
    if (nm && !$("j-prof")) $("j-name").closest("label").insertAdjacentHTML("beforebegin", `<p class="msg ok" id="j-prof" style="margin:0 0 8px">✔ ${bi("الاسم والمرحلة من ملفك الموثّق.", "Name and year come from your verified profile.")}</p>`);
  } catch (e) {}
}

// ---------- the lab board (optional: only when the teacher turned it on for the exam) ----------
// the sticker on a board holds /exam/#b=<number>; a scan is remembered for 10 minutes, then the exam form fills itself
const boardOf = t => { try { const u = new URL(t, location.origin), b = new URLSearchParams(u.hash.slice(1)).get("b"); return u.origin === location.origin && u.pathname.startsWith("/exam") && /^[1-9]\d?$/.test(b || "") ? b : ""; } catch (e) { return ""; } };
function readMe(){try{return JSON.parse(sessionStorage.getItem("exam-me:"+(S.user?.uid||"guest"))||"null");}catch(_){return null;}}
function saveMe(v){try{sessionStorage.setItem("exam-me:"+(S.user?.uid||"guest"),JSON.stringify(v));}catch(_){}}
const boardSaved = () => { const o = LS.get("exam-board"); return o && Date.now() - o.t < 600000 ? o.b : ""; };
function boardNote(b) { LS.set("exam-board", {b, t: Date.now()}); const el = $("scan-err"); el.className = "msg ok"; el.innerHTML = bi(`📍 حُفظت لوحتك: ${b}. امسح الآن باركود الامتحان من شاشة المختبر.`, `📍 Your board is saved: ${b}. Now scan the exam code on the lab screen.`); el.hidden = false; }
let stopBoard = () => {};
function boardField() {
  const n = +(S.ex && S.ex.bd) || 0; $("j-board").hidden = !n; if (!n) return;
  const sel = $("j-bd"); sel.innerHTML = `<option value="">—</option>` + Array.from({length: n}, (_, i) => `<option value="${i + 1}">${i + 1}</option>`).join("");
  const b = S.board || boardSaved(); if (+b <= n) sel.value = b;
  const end = () => { stopBoard(); stopBoard = () => {}; $("j-bdbox").hidden = true; $("j-bdscan").hidden = false; };
  $("j-bdscan").onclick = async () => { $("j-bderr").hidden = true; $("j-bdbox").hidden = false; $("j-bdscan").hidden = true;
    try { stopBoard = await X.scanner($("j-bdcam"), t => { const v = boardOf(t); if (v && +v <= n) { sel.value = v; end(); } else err("j-bderr", "هذا ليس باركود لوحة من لوحات هذا المختبر.", "That is not the code of a board in this lab."); }); }
    catch (e) { end(); err("j-bderr", "تعذّر فتح الكاميرا. اختر رقم اللوحة من القائمة.", "Could not open the camera. Choose the board number from the list."); } };
  $("j-bdstop").onclick = end;
}

function route() {
  const h = new URLSearchParams(location.hash.slice(1));
  if (!h.get("j") && !h.get("o") && boardOf(location.href)) { show("scan"); boardNote(h.get("b")); return myResults(); }
  S.tk = /^\d{6}$/.test(h.get("k") || "") ? h.get("k") : "";
  // opened from a work group's chat: remember the group, so the student's code goes back there as a reply
  if (h.get("j") && /^[a-z0-9]{8,40}$/i.test(h.get("g") || "")) LS.set("exam-grp:" + h.get("j"), h.get("g"));
  // the exam's QR on the teacher's screen may carry an admission code: scanning it adds this student to the exam
  if (h.get("j") && /^[a-z0-9]{8,20}$/.test(h.get("a") || "")) { try { sessionStorage.setItem("exam-adm:" + h.get("j"), JSON.stringify(h.get("a"))); } catch (_) {} }
  if (h.get("j")) return startOnline(h.get("j"));
  if (h.get("o")) { try { return startOffline(X.unpackObj(h.get("o"))); } catch (e) { show("scan"); return err("scan-err", "الباركود غير صالح.", "This code is not valid."); } }
  show("scan"); myResults();
}
// results the teacher sent to this student's account (online and offline exams)
function myResults() {
  if (typeof firebase === "undefined") return;
  try { firebase.app(); } catch (e) { return setTimeout(myResults, 300); }
  EXA.auth().onAuthStateChanged(u => {
    if (!u) { $("my-res").hidden = false; X.authBox($("my-rows"), bi("سجّل الدخول ليصلك كل امتحان تقدّمه ونتيجته هنا.", "Sign in so every exam you take and its result reach you here.")); return; }
    $("my-rows").innerHTML = "";
    EXA.firestore().collection("examResults").doc(u.uid).collection("r").orderBy("at", "desc").limit(30).onSnapshot(q => {
      if (q.empty) { $("my-res").hidden = true; return; } $("my-res").hidden = false;
      $("my-rows").innerHTML = q.docs.map(d => { const r = d.data(), ty = X.typeName(r.type), t = r.title || {};
        return `<div class="meta" style="margin:8px 0;padding:10px;border:1px solid rgba(255,255,255,.12);border-radius:10px;display:block">
          <b>${bi(esc(t.ar || ""), esc(t.en || ""))}</b> · ${bi(esc(ty[0]), esc(ty[1]))}<br>
          <small>${[r.at && r.at.toMillis ? "📅 " + new Date(r.at.toMillis()).toLocaleDateString(ar() ? "ar-IQ" : "en-GB", {dateStyle: "medium"}) : "", r.from ? "👨‍🏫 " + esc(r.from) : ""].filter(Boolean).join(" · ")}</small><br>
          ${bi("الدرجة", "Mark")}: <b>${r.mark ?? "—"}</b> ${bi("من", "of")} ${r.weight ?? "—"} · ${bi("الأجوبة الصحيحة", "Correct answers")}: ${r.score} ${bi("من", "of")} ${r.total}
          ${r.nP != null ? `<br><small>${bi("العملي", "Practical")} ${r.sP}/${r.nP} · ${bi("النظري", "Theory")} ${r.sT}/${r.nT}</small>` : ""}</div>`; }).join("");
    }, () => {});
  });
}
function handleText(t) {
  const bd = boardOf(t); if (bd) return boardNote(bd);
  $("scan-err").className = "msg err";
  try { const u = new URL(t, location.origin); if (u.origin === location.origin && ["/exam/attendance.html", "/exam/devices.html"].includes(u.pathname)) { stopScan(); location.href = u.pathname + u.hash; return; }
    if (u.origin === location.origin && u.pathname.startsWith("/exam")) { stopScan(); location.hash = u.hash; return; } } catch (e) {}
  err("scan-err", "هذا ليس باركود امتحان من البوابة.", "That is not an exam code from the portal.");
}
let stopScan = () => {};
$("b-scan").onclick = async () => {
  $("scan-err").hidden = true;
  try { $("scanbox").hidden = false; stopScan = await X.scanner($("cam"), handleText); $("b-scan").hidden = true; $("b-stop").hidden = false; }
  catch (e) { $("scanbox").hidden = true; err("scan-err", "تعذّر فتح الكاميرا. اسمح للموقع باستعمالها، أو اكتب رمز الامتحان.", "Could not open the camera. Allow camera access, or type the exam code."); }
};
$("b-scan").insertAdjacentElement("afterend", X.picBtn(handleText, () => err("scan-err", "لم أجد باركوداً في الصورة. جرّب صورة أوضح.", "No QR found in the picture.")));
$("b-stop").onclick = () => { stopScan(); stopScan = () => {}; $("scanbox").hidden = true; $("b-stop").hidden = true; $("b-scan").hidden = false; };
$("b-code").onclick = () => { const c = $("code").value.trim(); if (!c) return;
  const m = c.match(/^(\w+)\s*-\s*(\d{6})$/); location.hash = m ? "j=" + m[1].toUpperCase() + "&k=" + m[2] : "j=" + encodeURIComponent(c); };
addEventListener("hashchange", () => { if (!S.paper) location.reload(); });

const metaHTML = (title, type, n, dur, maxX, weight) => `${S.ex && S.ex.subject ? `<div><span>${bi("المقرر", "Course")}</span><b>${esc(S.ex.subject)}</b></div>` : ""}
<div><span>${bi("المختبر", "Lab")}</span><b>${bi(esc(title.ar), esc(title.en))}</b></div>
<div><span>${bi("النوع", "Type")}</span><b>${bi(...X.typeName(type))}</b></div>
<div><span>${bi("عدد الأسئلة", "Questions")}</span><b>${n}${S.prac && !S.prac.none ? " + " + bi("عملي", "practical") : ""}${S.prac && S.prac.sim && S.prac.sim.k ? " + " + bi(`${S.prac.sim.k} على المحاكي`, `${S.prac.sim.k} on the simulator`) : ""}</b></div>
<div><span>${bi("الوقت", "Time")}</span><b>${bi(dur + " دقيقة", dur + " min")}</b></div>
<div><span>${bi("الخروج المسموح", "Exits allowed")}</span><b>${maxX}</b></div>
${weight ? `<div><span>${bi("الدرجة", "Marks")}</span><b>${weight}</b></div>` : ""}${S.expNames && S.expNames.length ? `<div style="grid-column:1/-1"><span>${bi("التجارب الداخلة في الامتحان", "Experiments in this exam")}</span><b style="font-size:14.5px;font-weight:500">${S.expNames.map(e => bi(esc(e[0]) + ". " + esc(e[1]), esc(e[0]) + ". " + esc(e[2]))).join("<br>")}</b></div>` : ""}`;

// ---------- online ----------
function showSignin() { $("j-signin").hidden = false; X.authBox($("j-signin"), bi("سجّل الدخول بحساب الامتحانات قبل الدخول. أول مرة؟ اكتب بريدك وكلمة سر واضغط «حساب جديد».", "Sign in to your exam account first. First time? Type your email and a password and press New account.")); }
function startOnline(sid) {
  S.mode = "on"; S.sid = sid; show("join");
  if (typeof firebase === "undefined") return err("j-err", "لا يوجد اتصال بالإنترنت. اطلب من الأستاذ تشغيل الامتحان بوضع «بدون إنترنت».", "No internet connection. Ask the teacher to run the exam in offline mode.");
  try { firebase.app(); } catch (e) { return setTimeout(() => startOnline(sid), 300); }
  S.db = EXA.firestore();
  EXA.auth().onAuthStateChanged(async u => {
    S.user = u;
    if (!u) { showSignin(); return; }
    const gate = await X.examGate(u);
    if (!gate.ok) { $("j-signin").hidden = false; $("j-signin").innerHTML = `<div class="card"><p class="msg err">${X.gateMsg(gate)}</p></div>`; return; }
    let adm = null; try { adm = JSON.parse(sessionStorage.getItem("exam-adm:" + sid) || "null"); } catch (_) {}
    if (adm) { try { await S.db.collection("exams").doc(sid).collection("in").doc(u.uid).set({email: String(u.email || "").toLowerCase(), name: String(u.displayName || "").slice(0, 80), code: adm, at: firebase.firestore.FieldValue.serverTimestamp()}); S.admitted = true; }
      catch (e) { S.admitted = await S.db.collection("exams").doc(sid).collection("in").doc(u.uid).get().then(d => d.exists).catch(() => false); } }
    let ex;
    try { ex = await S.db.collection("exams").doc(sid).get(); } catch (e) { if (!u) { showSignin(); return; } if (e.code === "permission-denied") (window.MHKHQ = window.MHKHQ || []).push(["exam-list"]); return err("j-err", e.code === "permission-denied" ? "هذا الامتحان مخصّص لطلبة محددين (شعبة دراسية أو مجموعة أو قائمة يحددها الأستاذ) ولست منهم. تأكد أنك دخلت بالحساب نفسه الذي أضافك به الأستاذ، أو راجع أستاذك." : "تعذّر قراءة الامتحان. تأكد من الإنترنت.", e.code === "permission-denied" ? "You are not authorized for this exam or class." : "Could not load the exam. Check the connection."); }
    if (!ex.exists) return err("j-err", "لا يوجد امتحان بهذا الرمز.", "No exam with this code.");
    S.ex = ex.data(); try { localStorage.setItem("exam-last", JSON.stringify({s: sid, u: u.uid, t: Date.now()})); } catch (_) {}   // listed under "Exams open now" on My page
    if (S.ex.lobby) return lobbyWait(sid);
    S.expNames = (S.ex.exps || []).map(e => [e.k, e.ar, e.en]); S.prac = S.ex.prac || null;
    $("j-title").innerHTML = bi(esc(S.ex.title.ar) + " · " + X.typeName(S.ex.type)[0], esc(S.ex.title.en) + " · " + X.typeName(S.ex.type)[1]);
    $("j-meta").innerHTML = metaHTML(S.ex.title, S.ex.type, S.ex.n, S.ex.dur, S.ex.maxExits, S.ex.weight);
    if (!u) { showSignin(); return; }
    const g = await X.examGate(u);
    if (!g.ok) { $("j-signin").hidden = false; $("j-signin").innerHTML = `<div class="card"><p class="msg err" style="margin:0">${X.gateMsg(g)}</p></div>`; $("j-form").hidden = true; return; }
    if (S.ex.classId && !X.isAdmin(u) && !S.admitted) { const mem = await S.db.collection("classes").doc(S.ex.classId).collection("members").doc(u.uid).get().catch(() => null);
      if (!mem || !mem.exists || mem.data().status !== "approved") { $("j-signin").hidden = false; $("j-signin").innerHTML = `<div class="card"><p class="msg err" style="margin:0">${bi("هذا الامتحان لطلبة شعبة دراسية معيّنة، ولست عضواً موثّقاً فيها. انضم إليه من «صفحتي» برمز الانضمام من أستاذك.", "This exam is for one class and you are not an approved member. Join it from your profile with the code from your teacher.")} <a class="btn" href="/exam/me.html">👤 ${bi("ملفي", "My profile")}</a></p></div>`; $("j-form").hidden = true; return; } }
    $("j-signin").hidden = true; $("j-form").hidden = false;
    const att = await S.db.collection("exams").doc(sid).collection("att").doc(u.uid).get().catch(() => null);
    if (att && att.exists) { const a = att.data(); if (a.done) { LS.set(draftKey(u.uid,S.sid),null); return finishedView(a); } S.name = a.name; S.stage = a.stage; S.extra = a.extra || 0; S.board = a.board || ""; const d=draft(); S.ans = {...(a.ans||{}),...(d?.ans||{})}; S.exits = Math.max(a.exits||0,d?.exits||0);
      if(d?.pending){ S.ref=S.db.collection("exams").doc(S.sid).collection("att").doc(u.uid); S.done=true; return deliverPending(d); }
      return waitRoom(); }
    if (S.ex.status === "ended") return err("j-err", "انتهى هذا الامتحان.", "This exam has ended.");
    if (S.ex.rot && !S.tk) { $("j-form").hidden = true; return err("j-err", "باركود هذا الامتحان يتجدد كل نصف دقيقة. امسحه مباشرة من شاشة المختبر." + rescan(), "The code of this exam changes every half minute. Scan it from the lab screen." + rescan()); }
    boardField();
    const saved = readMe() || {};
    $("j-name").value = saved.name || u.displayName || ""; $("j-stage").value = saved.stage || S.ex.stage || "";
    await fromProfile(u);
    $("j-form").hidden = false;
  });
}
// joined by the QR of an exam the teacher is still preparing: wait here, then the page opens the real exam by itself
function lobbyWait(sid) {
  $("j-form").hidden = true; $("j-meta").innerHTML = ""; $("j-title").innerHTML = "✅ " + bi("انضممت إلى الامتحان", "You joined the exam");
  $("j-signin").hidden = false; $("j-signin").innerHTML = `<div class="card"><p class="msg ok" style="margin:0">⏳ ${bi("أستاذك يجهّز الامتحان الآن. اترك هذه الشاشة مفتوحة، وستنتقل إلى التسجيل تلقائياً حين ينشئه.", "Your teacher is preparing the exam. Leave this screen open; it moves on by itself once the exam is ready.")}</p></div>`;
  // the placeholder is replaced by the exam: for a moment there is nothing to read, so a refused listener simply asks again
  const watch = () => S.db.collection("exams").doc(sid).onSnapshot(d => { if (d.exists && !d.data().lobby) location.reload(); }, () => setTimeout(watch, 3000)); watch();
}
const rescan = () => ` <a class="btn" href="/exam/">📷 ${bi("مسح الباركود", "Scan the code")}</a>`;
$("j-form").onsubmit = async e => {
  e.preventDefault();
  const name = $("j-name").value.trim().replace(/\s+/g, " "), stage = $("j-stage").value;
  if (name.split(" ").length < 2) return err("j-err", "اكتب اسمك الثلاثي.", "Write your full name.");
  saveMe({name, stage}); S.name = name; S.stage = stage;
  stopBoard(); S.board = S.ex.bd ? $("j-bd").value : "";
  if (S.mode === "off") return waitRoomOffline();
  try {
    const ref = S.db.collection("exams").doc(S.sid).collection("att").doc(S.user.uid);
    const rec = {uid: S.user.uid, name, stage, joined: firebase.firestore.FieldValue.serverTimestamp(), ans: {}, exits: 0, done: false, ...(S.ex.rot ? {tk: S.tk} : {})};
    // the board is extra information: if the database does not accept it yet, the student still gets in
    try { await ref.set(S.board ? {...rec, board: S.board} : rec); }
    catch (e1) { if (!S.board || e1.code !== "permission-denied") throw e1; await ref.set(rec); }
    LS.set("exam-board", null);
    waitRoom();
  } catch (e2) { if (S.ex.rot && e2.code === "permission-denied") return err("j-err", "انتهت صلاحية الباركود قبل التسجيل. امسح الباركود الظاهر الآن على شاشة المختبر." + rescan(), "The code expired before you registered. Scan the one on the lab screen now." + rescan());
    err("j-err", "تعذّر التسجيل: قد يكون الامتحان أُغلق.", "Could not register: the exam may be closed."); }
};
function waitRoom() {
  show("wait");
  $("w-title").innerHTML = bi(esc(S.ex.title.ar), esc(S.ex.title.en));
  $("w-who").textContent = S.name + " · " + S.stage;
  readiness();
  const gate = () => { if (S.paper) return; const run = S.ex.status === "running" && G.approved(); $("w-go").hidden = !run; if (run) $("w-wait").hidden = true; };
  G.room(gate);
  S.unsub.push(S.db.collection("exams").doc(S.sid).onSnapshot(d => {
    S.ex = d.data();
    if (S.paper) { setEnd(); return; }
    if (S.ex.status === "running") gate();
    else if (S.ex.status === "ended") { $("w-wait").hidden = true; err("w-err", "انتهى الامتحان.", "The exam has ended."); }
  }));
}
const setEnd = () => { if (S.mode === "on" && S.ex.startAt) S.end = S.ex.startAt.toMillis() + (S.ex.dur + (S.extra || 0)) * 60000;
  if (S.ex && S.ex.qt && S.paper) { const own = (S.t0 || Date.now()) + (S.paper.reduce((t, q) => t + qSec(q), 0) + 120 + (S.extra || 0) * 60) * 1000; S.end = Math.max(S.end || 0, own); } };

// ---------- offline ----------
async function startOffline(cfg) {
  S.mode = "off"; S.cfg = cfg; S.sid = cfg.s;
  try { const pk = await X.loadPack(cfg.b); cfg.t = cfg.t || pk.title; S.expNames = (cfg.f || []).map(k => [k, ...((pk.experiments || {})[k] || ["", ""])]); } catch (e) { cfg.t = cfg.t || {ar: "الامتحان", en: "Exam"}; }
  S.ex = {title: cfg.t, type: cfg.ty, n: cfg.n, dur: cfg.m, maxExits: cfg.x, weight: cfg.w, nb: cfg.nb || cfg.qt ? 1 : 0, qt: cfg.qt || 0, bd: cfg.bd || 0, lk: cfg.lk || 0};
  S.prac = cfg.p ? {k: cfg.p[0], v: cfg.p[1], r1: cfg.p[2], r2: cfg.p[3], tol: cfg.p[4] || 5, photo: !!cfg.p[5], rand: !!cfg.p[6]} : null;
  const prev = LS.get("exam-off-" + cfg.s);
  if (prev && prev.done) return offlineResult(prev);
  show("join");
  if (cfg.h && typeof EXA !== "undefined") EXA.auth().onAuthStateChanged(async u => { if (u) { const g = await X.examGate(u); S.gateOk = g.ok; if (g.ok) { $("j-signin").hidden = true; fromProfile(u); return; }
      $("j-signin").hidden = false; $("j-signin").innerHTML = `<div class="card"><p class="msg err" style="margin:0">${X.gateMsg(g)}<br>${bi("تستطيع دخول الامتحان، لكن نتيجتك ستُنقل بالباركود فقط.", "You can still sit the exam; your result will go by result code only.")}</p></div>`; return; }
    $("j-signin").hidden = false; X.authBox($("j-signin"), bi("اختياري: سجّل الدخول لتصل إجاباتك إلى الأستاذ تلقائياً عبر الإنترنت. بدونه تعرض له باركود النتيجة.", "Optional: sign in so your answers reach the teacher automatically. Without it, you show a result code.")); });
  $("j-title").innerHTML = bi(esc(cfg.t.ar) + " · " + X.typeName(cfg.ty)[0], esc(cfg.t.en) + " · " + X.typeName(cfg.ty)[1]);
  $("j-meta").innerHTML = metaHTML(cfg.t, cfg.ty, cfg.n, cfg.m, cfg.x, cfg.w);
  const saved = readMe() || {};
  $("j-name").value = (prev && prev.name) || saved.name || ""; $("j-stage").value = (prev && prev.stage) || saved.stage || "";
  if (prev && prev.board) S.board = prev.board;
  boardField();
  $("j-form").hidden = false;
}
function waitRoomOffline() {
  show("wait"); $("w-title").innerHTML = bi(esc(S.ex.title.ar), esc(S.ex.title.en)); $("w-who").textContent = S.name + " · " + S.stage;
  $("w-wait").hidden = true; $("w-go").hidden = false;
  $("w-go").querySelector(".big-n").innerHTML = bi("اضغط حين يطلب الأستاذ البدء", "Press when the teacher says start");
  readiness(); G.room(() => {});
}

// ---------- the screen must not go dark during the exam (a dark screen would be counted as an exit) ----------
let wl = null, wlWant = false;
async function wake(on) {
  wlWant = on;
  if (!on) { const w = wl; wl = null; if (w) w.release().catch(() => {}); return false; }
  if (!("wakeLock" in navigator) || document.hidden) return false;
  if (wl && !wl.released) return true;
  try { const w = await navigator.wakeLock.request("screen"); if (!wlWant) { w.release().catch(() => {}); return false; } wl = w; return true; } catch (e) { return false; }
}
document.addEventListener("visibilitychange", () => { if (!document.hidden && wlWant) wake(true); });

// ---------- readiness check while waiting: tells the student what to fix, never stops them from entering ----------
const RD = {cam: null};
async function readiness() {
  const el = $("w-ready"); el.hidden = false;
  const row = (st, a, e, btn) => `<li class="rd-${st}"><span aria-hidden="true">${{ok: "✅", bad: "⚠️", ask: "👉"}[st]}</span><span>${bi(a, e)}</span>${btn || ""}</li>`;
  const awake = await wake(true); let bat = null; try { if (navigator.getBattery) bat = await navigator.getBattery(); } catch (e) {}
  let store = false; try { localStorage.setItem("exam-t", "1"); store = localStorage.getItem("exam-t") === "1"; localStorage.removeItem("exam-t"); } catch (e) {}
  const draw = () => { const r = [], net = S.mode === "on" || (S.cfg && S.cfg.h);
    if (net) r.push(navigator.onLine ? row("ok", "الإنترنت متصل.", "Internet is connected.") : S.mode === "on" ? row("bad", "لا يوجد إنترنت. اتصل بالشبكة قبل البدء.", "No internet. Connect before the start.") : row("ok", "لا يوجد إنترنت: ستعرض باركود نتيجتك على الأستاذ.", "No internet: you will show your result code to the teacher."));
    r.push(awake ? row("ok", "الشاشة لن تنطفئ أثناء الامتحان.", "The screen will stay on during the exam.") : row("bad", "هاتفك قد يطفئ الشاشة. أطل مدة انطفاء الشاشة من الإعدادات قبل البدء، لأن انطفاءها يُحسب خروجاً.", "Your phone may turn the screen off, which counts as an exit. Set a longer screen timeout first."));
    if (bat) { const p = Math.round(bat.level * 100); r.push(bat.charging || p >= 20 ? row("ok", `البطارية ${p}%.`, `Battery ${p}%.`) : row("bad", `البطارية ${p}% فقط. اشحن هاتفك أو أخبر الأستاذ.`, `Battery only ${p}%. Charge the phone or tell the teacher.`)); }
    r.push(store ? row("ok", "إجاباتك تُحفظ على هاتفك أولاً بأول.", "Your answers are saved on your phone as you go.") : row("bad", "المتصفح يمنع الحفظ. أغلق وضع التصفح الخفي وافتح الصفحة من جديد.", "This browser blocks saving. Leave private browsing and open the page again."));
    if (S.prac && S.prac.photo) r.push(RD.cam === true ? row("ok", "الكاميرا تعمل.", "The camera works.") : row(RD.cam === false ? "bad" : "ask", RD.cam === false ? "الكاميرا لا تعمل. اسمح للموقع باستعمالها، ثم أعد الفحص." : "هذا الامتحان يحتاج الكاميرا. افحصها واسمح بها الآن.", RD.cam === false ? "The camera is blocked. Allow it, then check again." : "This exam needs the camera. Check it and allow it now.", `<button class="btn ghost" type="button" id="rd-cam">📷 ${bi("فحص الكاميرا", "Check the camera")}</button>`));
    el.innerHTML = `<h3>${bi("فحص الجاهزية", "Readiness check")}</h3><ul>${r.join("")}</ul>`;
    const c = $("rd-cam"); if (c) c.onclick = async () => { c.disabled = true; try { const s = await navigator.mediaDevices.getUserMedia({video: {facingMode: {ideal: "environment"}}, audio: false}); s.getTracks().forEach(t => t.stop()); RD.cam = true; } catch (e) { RD.cam = false; } draw(); }; };
  draw(); addEventListener("online", draw); addEventListener("offline", draw); if (bat) { bat.onlevelchange = draw; bat.onchargingchange = draw; }
}

// ---------- the exam ----------
$("b-start").onclick = async () => {
  if (!G.mayStart()) return; $("w-split").hidden = true;
  $("b-start").disabled = true; $("w-err").hidden = true;
  try {
    let key, bank, filter, seed;
    if (S.mode === "on") {
      key = (await S.db.collection("exams").doc(S.sid).collection("key").doc("k").get()).data().k;
      bank = S.ex.bank; filter = S.ex.filter; seed = S.sid + ":" + S.user.uid; S.pr = S.ex.pr;
    } else { key = S.cfg.k; bank = S.cfg.b; filter = S.cfg.f; seed = S.cfg.s + ":" + S.name + ":" + devId; S.pr = S.cfg.r; }
    S.seed = seed; S.sp = X.pracSpec(S.prac, seed);
    const pack = await X.loadPack(bank);
    const qs = await X.decryptPack(pack, key);
    S.paper = [...X.pracItems(S.prac, seed), ...X.makePaper(qs, S.ex.n, seed, filter, S.pr)];
    S.t0 = (LS.get("exam-t0-" + S.sid) || (LS.set("exam-t0-" + S.sid, Date.now()), Date.now()));
    if (S.mode === "on") {
      setEnd();
      const ref = S.db.collection("exams").doc(S.sid).collection("att").doc(S.user.uid);
      // first start: the paper, the start time and the first question's clock are stamped once on the server;
      // a later start (reload, another device) keeps them, so it gives no fresh clock
      const stamp = (tries) => ref.get().then(d => { const a = d.data() || {}, ST = firebase.firestore.FieldValue.serverTimestamp();
        if (!a.started) return ref.update(Object.assign({ids: S.paper.map(q => q.id), started: ST}, S.ex.qt || S.ex.nb ? {cur: 0, qAt: ST} : {}));
        if (!a.ids) return ref.update({ids: S.paper.map(q => q.id)}); }).catch(() => { if (tries < 8 && !S.done) setTimeout(() => stamp(tries + 1), 3000); });
      stamp(0);
      S.ref = ref;
      S.unsub.push(ref.onSnapshot(d => { const a = d.data(); if (a && S.ex.qt && typeof a.cur === "number") { if (a.cur > S.cur) { S.cur = a.cur; LS.set("exam-cur-" + S.sid, S.cur); if (!S.done) render(); } if (a.cur === S.cur && a.qAt && a.qAt.toMillis) { S.qAt = a.qAt.toMillis(); S.qAtCur = a.cur; } } if (a && (a.extra || 0) !== (S.extra || 0)) { const more = (a.extra || 0) - (S.extra || 0); S.extra = a.extra || 0; setEnd(); if (more > 0 && !S.done) moreTime(more); } if (a && a.done && !S.done) { S.done = true; leaveExam(); finishedView(a); } }));
    } else {
      const prev = LS.get("exam-off-" + S.sid);
      if (prev && prev.started && prev.name === S.name) { S.ans = prev.ans || {}; S.photo = prev.photo || null; S.exits = (prev.exits || 0) + 1; S.end = prev.end; }
      else { S.end = Date.now() + S.ex.dur * 60000; setEnd(); }
      saveLocal({started: Date.now()});
    }
    enterExam();
  } catch (e) {
    $("b-start").disabled = false;
    err("w-err", "تعذّر تحميل الأسئلة. افتح التطبيق مرة واحدة وأنت متصل بالإنترنت قبل الامتحان ثم أعد المحاولة.", "Could not load the questions. Open the app once while online before the exam, then try again.");
  }
};
// the teacher gave this student more time
function moreTime(m) { const t = document.createElement("p"); t.className = "msg ok xmore"; t.setAttribute("role", "status"); t.innerHTML = bi(`⏱️ أضاف لك الأستاذ ${m} دقائق.`, `⏱️ The teacher gave you ${m} more minutes.`); $("exam").appendChild(t); setTimeout(() => t.remove(), 7000); }
const saveLocal = extra => { const k = "exam-off-" + S.sid, o = LS.get(k) || {}; LS.set(k, {...o, name: S.name, stage: S.stage, board: S.board || "", ans: S.ans, exits: S.exits, end: S.end, ids: S.paper && S.paper.map(q => q.id), ...extra}); };

function enterExam() {
  document.body.classList.add("inexam"); $("exam").hidden = false;
  $("x-who").textContent = S.name + " · " + (ar() ? S.ex.title.ar : S.ex.title.en);
  wake(true); goFull(); history.pushState({x: 1}, ""); G.start(); armGuards();   // the log first: the last exit submits the paper
  render(); tick();
}
const goFull = () => { const d = document.documentElement; try { (d.requestFullscreen || d.webkitRequestFullscreen || (() => {})).call(d, {navigationUI: "hide"}); } catch (e) {} };
const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
const fsSupported = !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen) && !/iPhone|iPod/.test(navigator.userAgent);

const tdir = t => /[\u0600-\u06FF]/.test(t || "") ? "rtl" : "ltr";
function pracBody(q, v, n) {
  const p = S.sp, idx = S.paper.indexOf(q) + 1;
  const rName = p.k === "I" ? "R" : "R2";
  let h = `<div class="qn">${bi(`السؤال ${idx} من ${n} · عملي`, `Question ${idx} of ${n} · practical`)}</div>${X.circuitSVG(p)}`;
  const intro = p.k === "I" ? `الدائرة المرسومة: مصدر جهد مستمر ${p.v} V يغذي المقاومة R = ${X.fmtR(p.r1)}، وأميتر موصول على التوالي.`
    : p.k === "V" ? `الدائرة المرسومة: مصدر جهد مستمر ${p.v} V يغذي المقاومتين R1 = ${X.fmtR(p.r1)} وR2 = ${X.fmtR(p.r2)} الموصولتين على التوالي، وفولتميتر موصول على طرفي R2.`
    : `الدائرة المرسومة: مصدر جهد مستمر ${p.v} V يغذي المقاومتين R1 = ${X.fmtR(p.r1)} وR2 = ${X.fmtR(p.r2)} الموصولتين على التوازي، وأميتر موصول على التوالي مع فرع R2.`;
  h += `<p class="lead" dir="rtl">${X.rtlHTML(intro)}</p>`;
  if (q.ty === "pracR") h += `<p class="qt" dir="rtl">${X.rtlHTML(`الجزء الأول: قبل توصيل المصدر، قِس مقاومة ${rName} المؤشَّرة بالقيمة ${X.fmtR(p.rm)} باستعمال الأوميتر، واكتب القراءة بالكيلو أوم.`)}</p>
    <p class="lead">${bi("الغرض: التحقق من سلامة المقاومة ومطابقتها لقيمتها الاسمية، والتأكد من عمل جهاز القياس.", "Purpose: check that the resistor is sound and matches its marked value, and that the meter works.")}</p>
    <div class="numin"><input type="text" inputmode="decimal" id="numv" value="${esc(v ?? "")}" autocomplete="off" placeholder="0.000"><span>kΩ</span></div>`;
  else {
    const task = p.k === "I" ? `الجزء الثاني: ابنِ الدائرة، واضبط جهد المصدر على ${p.v} V، وصِل الأميتر على التوالي مع المقاومة، ثم اكتب قراءة التيار بالملي أمبير.`
      : p.k === "V" ? `الجزء الثاني: ابنِ دائرة مقسِّم الجهد، واضبط جهد المصدر على ${p.v} V، وصِل الفولتميتر على طرفي R2، ثم اكتب قراءة الجهد بالفولت.`
      : `الجزء الثاني: ابنِ دائرة التوازي، واضبط جهد المصدر على ${p.v} V، وصِل الأميتر على التوالي مع فرع R2، ثم اكتب قراءة تيار الفرع بالملي أمبير.`;
    h += `<p class="qt" dir="rtl">${X.rtlHTML(task)}</p><div class="numin"><input type="text" inputmode="decimal" id="numv" value="${esc(v ?? "")}" autocomplete="off" placeholder="0.00"><span>${p.unit}</span></div>`;
    if (p.photo) h += `<div class="card" style="margin-top:14px"><b>${bi("📷 التوثيق بالصورة (إلزامي)", "📷 Photo record (required)")}</b>
      <p class="lead" style="margin:6px 0 10px">${bi("صوِّر الدائرة كاملةً: مصدر الجهد والمقاومات والأسلاك وجهاز القياس، على أن تكون قراءة الجهاز واضحة ومقروءة في الصورة. التصوير يتم بكاميرا الجهاز من داخل الامتحان فقط.", "Photograph the whole circuit: the supply, resistors, leads and meter, with the meter reading clear. The photo is taken with the device camera from inside the exam only.")}</p>
      <button class="btn blue" id="ph-btn" type="button">📷 ${S.photo ? bi("إعادة التصوير", "Retake") : bi("فتح الكاميرا", "Open the camera")}</button>
      ${X.safeRaster(S.photo) ? `<p class="msg ok" style="margin-top:10px">${bi("✓ قُبلت الصورة.", "✓ Photo accepted.")}</p><img src="${X.safeRaster(S.photo)}" alt="" style="max-width:260px;border-radius:10px;display:block">` : ""}</div>`;
  }
  return h;
}
// in-exam camera: live view, capture, quality check; no gallery and no leaving the exam
async function openCam() {
  const box = document.createElement("div"); box.className = "camx";
  box.innerHTML = `<div class="camtop">${bi("اجعل الدائرة كاملةً داخل الإطار، وقراءة الجهاز واضحة", "Keep the whole circuit inside the frame and the meter reading clear")}</div>
    <div class="camv"><video playsinline muted></video><div class="camframe"></div><img alt="" hidden></div>
    <p class="msg err" hidden></p>
    <div class="camb"><button class="btn ghost" data-a="x" type="button">${bi("إلغاء", "Cancel")}</button><button class="btn big" data-a="snap" type="button" style="width:auto">📸 ${bi("التقاط", "Capture")}</button>
    <button class="btn ghost" data-a="again" type="button" hidden>${bi("إعادة", "Retake")}</button><button class="btn green" data-a="use" type="button" hidden>${bi("اعتماد الصورة", "Use this photo")}</button></div>`;
  document.body.appendChild(box);
  const vid = box.querySelector("video"), img = box.querySelector("img"), msg = box.querySelector(".msg"), bt = a => box.querySelector(`[data-a=${a}]`);
  let st = null, data = null;
  const stop = () => { if (st) st.getTracks().forEach(t => t.stop()); st = null; };
  const close = () => { stop(); box.remove(); };
  const start = async () => { msg.hidden = true; img.hidden = true; vid.hidden = false; bt("snap").hidden = false; bt("again").hidden = true; bt("use").hidden = true;
    camAsk = true;   // the phone's own permission window is not an exit
    try { st = await navigator.mediaDevices.getUserMedia({video: {facingMode: {ideal: "environment"}, width: {ideal: 1920}, height: {ideal: 1080}}, audio: false}); vid.srcObject = st; await vid.play(); }
    catch (e) { msg.hidden = false; msg.innerHTML = bi("تعذّر تشغيل الكاميرا. اسمح للموقع باستعمالها من إعدادات المتصفح ثم أعد المحاولة.", "Could not start the camera. Allow camera access in the browser settings and try again."); } finally { camAsk = false; } };
  bt("x").onclick = close;
  bt("again").onclick = start;
  bt("snap").onclick = () => {
    if (!vid.videoWidth) return;
    const c = document.createElement("canvas"), w = Math.min(1280, vid.videoWidth); c.width = w; c.height = Math.round(vid.videoHeight * w / vid.videoWidth);
    c.getContext("2d").drawImage(vid, 0, 0, c.width, c.height); stop();
    const qy = X.photoQuality(c);
    const small = document.createElement("canvas"), sw = Math.min(960, c.width); small.width = sw; small.height = Math.round(c.height * sw / c.width); small.getContext("2d").drawImage(c, 0, 0, sw, small.height);
    data = small.toDataURL("image/jpeg", .62); img.src = data; img.hidden = false; vid.hidden = true; bt("snap").hidden = true; bt("again").hidden = false;
    if (!qy.ok) { msg.hidden = false; msg.className = "msg err"; msg.innerHTML = qy.mean <= 45 ? bi("✗ خطأ: الصورة معتمة. صوِّر في مكان أكثر إضاءة.", "✗ Wrong: the photo is too dark.") : qy.mean >= 235 ? bi("✗ خطأ: الصورة شديدة السطوع. غيّر الزاوية.", "✗ Wrong: the photo is too bright.") : bi("✗ خطأ: الصورة غير واضحة (مهتزة). ثبّت الهاتف وأعد التصوير.", "✗ Wrong: the photo is blurred. Hold still and retake."); bt("use").hidden = true; }
    else { msg.hidden = false; msg.className = "msg ok"; msg.innerHTML = bi("الصورة واضحة. تأكد أن الدائرة كاملة وقراءة الجهاز مقروءة، ثم اعتمدها.", "The photo is clear. Check that the whole circuit and the reading are visible, then use it."); bt("use").hidden = false; }
  };
  bt("use").onclick = () => { S.photo = data; close();
    if (S.mode === "on") S.db.collection("exams").doc(S.sid).collection("photo").doc(S.user.uid).set({img: data, at: firebase.firestore.FieldValue.serverTimestamp()}).then(() => push({photo: true})).catch(() => {});
    else saveLocal({photo: data});
    render(); };
  start();
}
// a task done inside the simulator: the simulator opens in exam mode (no auto-wiring, no steps), and when the student
// presses "Submit the answer" it sends back its meter reading; the task then locks and the exam moves on
function simBody(q, v, n) {
  const t = q.task, lab = X.SIMLABS[t.lab] || {}, idx = S.paper.indexOf(q) + 1, done = v !== undefined && v !== null && v !== "";
  let h = `<div class="qn">${bi(`السؤال ${idx} من ${n} · عملي على المحاكي`, `Question ${idx} of ${n} · on the simulator`)}</div><p class="qt" dir="rtl">${X.rtlHTML(t.ar)}</p>`;
  if (done) return h + `<p class="msg ok">🔒 ${bi("سُلِّم جواب هذه المهمة وقُفل المحاكي.", "This task was submitted and the simulator is locked.")} ${String(v) === "x" ? bi("لم تُقرأ قيمة صالحة من الجهاز.", "No valid meter reading was read.") : t.m === "dig" ? bi("فُحصت دائرتك لكل تراكيب المداخل.", "Your circuit was checked for every input combination.") : `<b dir="ltr">${esc(String(v))} ${esc(t.u)}</b>`}</p>`;
  const src = `${lab.url}?exam=1&task=${encodeURIComponent(btoa(unescape(encodeURIComponent(JSON.stringify(t)))))}`;
  return h + `<p class="lead">${bi(`ابنِ الدائرة في ${lab.ar || "المحاكي"} واضبط الأجهزة بنفسك، ثم اضغط «تسليم الجواب» داخل المحاكي. تُقرأ النتيجة من الجهاز مباشرة، ولا يمكن تعديلها بعد التسليم.`, `Build the circuit in the ${lab.en || "simulator"} and set the instruments yourself, then press "Submit the answer" inside it. The result is read from the meter and cannot be changed afterwards.`)}</p>
    <iframe class="simx" src="${esc(src)}" title="simulator" allow="fullscreen" style="width:100%;height:72vh;border:1px solid var(--line);border-radius:12px;background:#0e1d27"></iframe>`;
}
addEventListener("message", e => {
  if (e.origin !== location.origin || !e.data || !S.paper || S.done) return;
  const fr = document.querySelector("iframe.simx"); if (!fr || e.source !== fr.contentWindow) return;
  const d = e.data, q = S.paper[S.cur];
  // the simulator lost focus: if nothing in the exam has it 2.5 s later, the student left the exam screen
  if (d.t === "mhk-sim-blur") { setTimeout(() => { if (!document.hasFocus() && !document.hidden && !S.done && !camAsk) exitEvent(); }, 2500); return; }
  if (d.t !== "mhk-sim" || !q || q.ty !== "sim" || q.v2 || q.id !== d.id) return;
  if (S.ans[q.id] !== undefined && S.ans[q.id] !== "") return;
  setAns(q, q.task.m === "dig" ? (typeof d.v === "string" && /^[01-]+$/.test(d.v) ? d.v : "x") : d.v == null || !isFinite(d.v) ? "x" : String(+(+d.v).toPrecision(4)));
  if (S.subWait) { const w = S.subWait; S.subWait = null; return submit(w); }   // the paper was waiting for this answer
  if (S.cur < S.paper.length - 1) { advance(); render(); return; }
  if (S.cur >= S.paper.length - 1 && (S.ex.qt || S.ex.nb) && !(S.prac && S.prac.photo && !S.photo))
    return submit(S.collect ? "time" : "");               // the last question was a simulator task: hand the paper in
  render();
});
// moving to the next question: kept on the device and, online, in the attendance record with the server's time,
// so a reload, cleared storage or another device cannot give a fresh clock or an earlier question
function advance() {
  S.collect = 0; S.cur++; LS.set("exam-cur-" + S.sid, S.cur);
  if (S.mode === "on" && S.ref && S.ex && (S.ex.qt || S.ex.nb)) { S.qAt = null; S.qAtCur = S.cur; S.ref.update({cur: S.cur, qAt: firebase.firestore.FieldValue.serverTimestamp()}).catch(() => {}); }
}
function render() {
  const nb = !!(S.ex && (S.ex.nb || S.ex.qt)), curKey = "exam-cur-" + S.sid;
  if (nb) { S.cur = Math.max(S.cur, LS.get(curKey) || 0); LS.set(curKey, S.cur); }
  const q = S.paper[S.cur], n = S.paper.length, v = S.ans[q.id];
  let body = `<div class="qn">${bi(`السؤال ${S.cur + 1} من ${n}`, `Question ${S.cur + 1} of ${n}`)}</div><p class="qt" dir="${tdir(q.t)}">${X.rtlHTML(q.t)}</p>${q.te ? `<p class="qte">${esc(q.te)}</p>` : ""}`;
  if (q.rc) body += X.resistorSVG(q.rc);
  if (q.img) body += `<p><img src="${esc(q.img)}" alt="" style="max-width:100%;border-radius:10px"></p>`;
  if (q.ty === "pracR" || q.ty === "pracX") body = pracBody(q, v, n);
  if (q.ty === "sim") { simSettle(); body = q.v2 ? simTaskBody(q, S.ans[q.id], n) : simBody(q, v, n); }
  if (q.ty === "mcq") body += `<div class="opts">${q.ord.map(i => `<label class="opt${+v === i && v !== undefined ? " sel" : ""}"><input type="radio" name="o" value="${i}"${+v === i && v !== undefined ? " checked" : ""}><span dir="${tdir(q.o[i])}"${q.orc ? ' style="flex:1"' : ""}>${q.orc ? X.resistorSVG(q.orc[i]).replace("max-width:440px", "max-width:260px").replace("margin:8px auto", "margin:0") : X.rtlHTML(q.o[i])}${q.oe && q.oe[i] && q.oe[i] !== q.o[i] ? `<small>${esc(q.oe[i])}</small>` : ""}</span></label>`).join("")}</div>`;
  else if (q.ty === "tf") body += `<div class="opts">${[[true, "صح", "True"], [false, "خطأ", "False"]].map(([val, a, e]) => `<label class="opt${v === val ? " sel" : ""}"><input type="radio" name="o" value="${val}"${v === val ? " checked" : ""}><span>${bi(a, e)}</span></label>`).join("")}</div>`;
  else if (q.ty === "txt") body += `<div class="numin"><input type="text" dir="ltr" ${q.k === "bits" ? 'inputmode="numeric"' : 'autocapitalize="off"'} id="numv" value="${esc(v ?? "")}" autocomplete="off" spellcheck="false" placeholder="${q.k === "bits" ? "0110" : q.k === "seg" ? "abcdg" : ""}"></div><p class="lead" style="margin-top:8px">${q.k === "bits" ? bi("اكتب البتات متجاورة بالترتيب المطلوب، مثل 0110.", "Type the bits next to each other in the order asked, e.g. 0110.") : q.k === "seg" ? bi("اكتب أحرف القطع فقط، بأيّ ترتيب.", "Type the segment letters only, in any order.") : bi("اكتب الجواب فقط.", "Type the answer only.")}</p>`;
  else if (q.ty === "num") body += `<div class="numin"><input type="text" inputmode="decimal" id="numv" value="${esc(v ?? "")}" autocomplete="off" placeholder="0.0">${q.u ? `<span>${esc(q.u)}</span>` : ""}</div><p class="lead" style="margin-top:8px">${bi("اكتب الرقم فقط.", "Type the number only.")}</p>`;
  if (nb) body = `<p class="msg" style="margin-top:0">${bi("⚠️ في هذا الامتحان لا يمكنك الرجوع إلى سؤال سابق. إذا لم تعرف الجواب اضغط «تجاوز» وانتقل إلى السؤال التالي.", "⚠️ In this exam you cannot go back. If you do not know an answer, press Skip.")}</p>` + body;
  $("x-body").innerHTML = body; $("x-body").scrollTop = 0;
  $("x-body").querySelectorAll("input[type=radio]").forEach(r => r.onchange = () => { setAns(q, q.ty === "tf" ? r.value === "true" : +r.value); render(); });
  const nv = $("numv"); if (nv) nv.oninput = () => setAns(q, nv.value.trim());
  const pb = $("ph-btn"); if (pb) pb.onclick = openCam;
  const so = $("sim-open"); if (so) so.onclick = () => openSim(q);
  $("x-prev").disabled = S.cur === 0; $("x-next").hidden = S.cur === n - 1; $("x-prev").hidden = nb;
  const answered = v !== undefined && v !== null && v !== "";
  $("x-next").innerHTML = nb && !answered ? bi("تجاوز ←", "Skip →") : bi("التالي ←", "Next →");
  $("x-dots").innerHTML = S.paper.map((p, i) => `<button type="button" class="${S.ans[p.id] !== undefined && S.ans[p.id] !== "" ? "ans" : ""}${i === S.cur ? " cur" : ""}" data-i="${i}">${i + 1}</button>`).join("");
  $("x-dots").querySelectorAll("button").forEach(b => { if (nb) b.disabled = +b.dataset.i !== S.cur; else b.onclick = () => { S.cur = +b.dataset.i; render(); }; });
}
let pushT = null;
function setAns(q, v) {
  S.ans[q.id] = v;
  if (S.mode === "off") return saveLocal({});
  saveDraft({pending:false});
  clearTimeout(pushT); pushT = setTimeout(() => S.ref.update({ans:S.ans}).catch(() => {}), (q.ty === "num" || q.ty === "txt") ? 700 : 0);
}
$("x-prev").onclick = () => { if (S.ex && (S.ex.nb || S.ex.qt)) return; if (S.cur > 0) { S.cur--; render(); } };
$("x-next").onclick = () => {
  if (S.cur >= S.paper.length - 1) return;
  if (S.ex && (S.ex.nb || S.ex.qt)) {
    const q = S.paper[S.cur], v = S.ans[q.id];
    if ($("ph-btn") && S.prac && S.prac.photo && !S.photo) { quiet(() => alert(ar() ? "التقط صورة الدائرة أولاً: لن تستطيع الرجوع إلى هذا السؤال." : "Take the circuit photo first: you cannot come back to this question.")); return; }
    if ((v === undefined || v === null || v === "") && !quiet(() => confirm(ar() ? "تتجاوز هذا السؤال؟ لن تستطيع الرجوع إليه." : "Skip this question? You cannot come back to it."))) return;
  }
  advance(); render();
};
$("x-submit").onclick = () => {
  const left = S.paper.filter(q => S.ans[q.id] === undefined || S.ans[q.id] === "").length;
  if (S.prac && S.prac.photo && !S.photo) { quiet(() => alert(ar() ? "صورة الأميتر مطلوبة. ارجع إلى السؤال العملي والتقطها قبل التسليم." : "The ammeter photo is required. Go back to the practical question and take it first.")); S.cur = 1; render(); return; }
  const m = left ? (ar() ? `بقيت ${left} أسئلة بلا إجابة. هل تريد التسليم؟` : `${left} questions are unanswered. Submit anyway?`) : (ar() ? "تسليم الامتحان الآن؟" : "Submit the exam now?");
  if (quiet(() => confirm(m))) submit("");
};

// ---------- a practical question done on the simulator (online exams at home) ----------
// The bench opens over the exam page (the student never leaves it), with every aid off (exam/sim.html). What is done is kept on the
// device; "finish" or the end of its time sends it, locks the question and moves on (the server takes one answer only).
let SIM = {q: null, end: null};
const simEndKey = q => "exam-qend-" + S.sid + "-" + S.paper.indexOf(q), simDraftKey = q => `exam-simd-${S.user.uid}-${S.sid}-${q.id}`;
const simDraft = q => X.simAns(LS.get(simDraftKey(q)));
const simSend = (q, a, by) => { a = a || {k: [0, 0, 0], rows: []}; a.done = 1; if (by) a.by = by; LS.set(simDraftKey(q), null); setAns(q, JSON.stringify(a)); };
// work left on the simulator when its time ended, or when the paper is handed in, still counts
const simSettle = all => (S.paper || []).forEach((q, i) => { if (!q.v2 || S.ans[q.id] || SIM.q === q) return; const d = simDraft(q), e = LS.get(simEndKey(q)); if (d && (all || (e && Date.now() >= e) || ((S.ex.nb || S.ex.qt) && i < S.cur))) simSend(q, d, "time"); });
function simTaskBody(q, v, n) {
  const a = X.simAns(v), d = simDraft(q), S0 = X.SIM[S.prac.sim.lab], end = LS.get(simEndKey(q)), out = end && !S.ex.qt && Date.now() >= end, idx = S.paper.indexOf(q) + 1;
  return `<div class="qn">${bi(`السؤال ${idx} من ${n} · عملي على المحاكي · يُحسب بـ ${q.pt} درجات`, `Question ${idx} of ${n} · practical on the simulator · counts as ${q.pt}`)}</div>
    <p class="qt" dir="${ar() ? "rtl" : "ltr"}">${ar() ? X.rtlHTML(q.t) : esc(q.te)}</p>
    ${a || out ? `<p class="msg ok">🔒 ${bi("أُرسلت نتائجك وقُفل المحاكي لهذا السؤال. انتقل إلى السؤال التالي.", "Your results are sent and the simulator is locked for this question. Go on to the next one.")}</p>` : `
    <div class="card"><b>🖥️ ${bi("هذا السؤال يُنفَّذ على المحاكي", "This question is done on the simulator")}</b>
      <p class="lead" style="margin:6px 0 10px">${bi(`${S0.name[0]}. الوقت ${X.mins(q.m)}${end || S.ex.qt ? "، وقد بدأ" : " ويبدأ عند فتح المحاكي"}. وصّل الدائرة بنفسك واضبط الأجهزة وسجّل القراءات، ثم اضغط «إكمال وإرسال النتائج». التوصيل التلقائي والخطوات الإرشادية متوقفة في الامتحان.`, `${S0.name[1]}. ${q.m} minutes${end || S.ex.qt ? ", already running" : ", starting when you open it"}. Wire the circuit yourself, set the instruments, record the readings, then press “Finish and send”. Auto-wiring and guided steps are off in an exam.`)}</p>
      <button class="btn blue big" id="sim-open" type="button">🧪 ${d || (end && !S.ex.qt) ? bi("متابعة التنفيذ على المحاكي", "Continue on the simulator") : bi("الانتقال إلى المحاكي وبدء التنفيذ", "Go to the simulator and start")}</button></div>`}`;
}
function openSim(q) {
  if (SIM.q || S.done || S.ans[q.id]) return;
  const k = simEndKey(q); if (!S.ex.qt && !LS.get(k)) LS.set(k, Date.now() + q.m * 60000);
  SIM = {q, end: S.ex.qt ? qEnd : () => LS.get(k)};   // with a clock per question the server's stamp counts
  window.MHKSIM = {q, state: simDraft(q), saved: j => { if (SIM.q === q) LS.set(simDraftKey(q), j); }, away: () => { if (SIM.q && !document.hasFocus() && !document.hidden) exitEvent(); }};
  const d = document.createElement("div"); d.className = "simfull"; d.id = "simx";
  d.innerHTML = `<div class="xbar"><div class="who">🧪 ${bi("السؤال العملي على المحاكي", "Practical question on the simulator")}</div><div class="timer" id="sim-t">--:--</div><button class="btn green" type="button" id="sim-fin">✅ ${bi("إكمال وإرسال النتائج", "Finish and send")}</button></div>
    <div class="simq" id="sim-q" hidden role="alertdialog"></div><iframe src="/exam/sim.html" title="simulator"></iframe>`;
  $("exam").appendChild(d);
  $("sim-fin").onclick = () => { const b = $("sim-q"), api = simApi(), n = api ? api.rows() : 0; if (!api) return;
    b.innerHTML = `<b>${n ? bi(`سجّلت ${n} قراءة. بعد الإرسال يُقفل المحاكي ولا تستطيع تعديل هذا السؤال.`, `${n} readings recorded. After sending, the simulator locks and this question cannot be changed.`) : bi("⚠️ لم تسجّل أي قراءة بعد. إذا أرسلت الآن تخسر درجة القراءات.", "⚠️ You have not recorded any reading. Sending now loses the readings mark.")}</b><div class="row"><button class="btn green" type="button" data-y>${bi("إرسال", "Send")}</button><button class="btn ghost" type="button" data-n>${bi("العودة إلى المحاكي", "Back to the simulator")}</button></div>`;
    b.hidden = false; b.querySelector("[data-y]").onclick = () => finishSim(""); b.querySelector("[data-n]").onclick = () => { b.hidden = true; }; };
}
const simApi = () => { try { const w = $("simx").querySelector("iframe").contentWindow.MHKXM; return w && w.api ? w : null; } catch (e) { return null; } };
// take the results, lock the question and close the bench
function closeSim(by) {
  const q = SIM.q; if (!q) return; const api = simApi(), a = X.simAns(api && api.finish()) || simDraft(q);
  SIM = {q: null, end: null}; window.MHKSIM = null; $("simx").remove(); simSend(q, a, by);
}
function finishSim(by) {
  const q = SIM.q; closeSim(by); const i = S.paper.indexOf(q), last = i >= S.paper.length - 1; if (!last && S.cur === i) advance(); render();
  const t = document.createElement("p"); t.className = "msg ok xmore"; t.setAttribute("role", "status");
  t.innerHTML = by === "time" ? bi("⏱️ انتهى وقت المحاكي، فأُرسل ما نفّذته تلقائياً.", "⏱️ The simulator's time is up; what you did was sent.") : bi("✅ أُضيفت نتائج المحاكي إلى إجاباتك.", "✅ The simulator's results are in your answers.") ; $("x-body").prepend(t);
}

// per-question time (S.ex.qt seconds for theory, four times that for practical); the deadline of each question
// is kept on the device so leaving and coming back does not give a fresh clock
const qSec = q => q.v2 ? q.m * 60 : (S.ex.qt || 0) * (((q.c || "p") === "p" || /^prac|^sim/.test(q.ty || "")) ? 4 : 1);
const qEnd = () => { if (S.qAt && S.qAtCur === S.cur) return S.qAt + qSec(S.paper[S.cur]) * 1000;
  const k = "exam-qend-" + S.sid + "-" + S.cur; let e = LS.get(k); if (!e) { e = Date.now() + qSec(S.paper[S.cur]) * 1000; LS.set(k, e); } return e; };
function tick() {
  if (S.done) return;
  const left = (S.end - Date.now()) / 1000;
  if (SIM.q) { const sl = Math.min(SIM.end(), S.end || Infinity) - Date.now(); if (sl <= 0) finishSim("time"); else { const t = $("sim-t"); t.textContent = X.fmtTime(sl / 1000); t.classList.toggle("low", sl < 60000); } }
  if (S.ex && S.ex.qt && S.paper) {
    const ql = (qEnd() - Date.now()) / 1000;
    $("x-timer").textContent = (ar() ? "هذا السؤال " : "This question ") + X.fmtTime(Math.max(0, ql)); $("x-timer").classList.toggle("low", ql < 10);
    if (ql <= 0) {
      // a simulator task whose time ran out: ask the simulator for what the circuit reads now, then move on
      const q = S.paper[S.cur], fr = document.querySelector("iframe.simx");
      if (q && q.ty === "sim" && (S.ans[q.id] === undefined || S.ans[q.id] === "") && fr) {
        if (!S.collect) { S.collect = Date.now(); try { fr.contentWindow.postMessage({t: "mhk-sim-collect"}, location.origin); } catch (e) {} }
        if (Date.now() - S.collect < 3000) return setTimeout(tick, 200);   // the answer moves on by itself when it arrives
      }
      S.collect = 0;
      if (S.cur >= S.paper.length - 1) return submit("time");
      advance(); render();
      const t = document.createElement("p"); t.className = "msg xmore"; t.setAttribute("role", "status"); t.innerHTML = bi("⏱️ انتهى وقت السؤال السابق، فانتقلت إلى هذا السؤال.", "⏱️ Time for the last question ran out; you moved on."); $("x-body").prepend(t);
    }
    if (S.end && left <= 0) return submit("time");
    return setTimeout(tick, 400);
  }
  $("x-timer").textContent = S.end ? X.fmtTime(left) : "--:--"; $("x-timer").classList.toggle("low", left < 60);
  if (S.end && left <= 0) return submit("time");
  setTimeout(tick, 500);
}

// ---------- leaving the screen ----------
let ignoreUntil = 0, away = 0, camAsk = false;
// the exam's own questions: a browser dialog closes the full screen, which must not be counted as leaving the exam
const quiet = f => { ignoreUntil = Date.now() + 600000; const r = f(); ignoreUntil = Date.now() + 1500; if (!isFull()) goFull(); return r; };
function armGuards() {
  document.addEventListener("visibilitychange", () => { if (document.hidden) { away = Date.now(); } else if (away) { exitEvent(); away = 0; } });
  addEventListener("pagehide", () => { if (!S.done) { S.exits++; push({exits: S.exits}); } });
  const onFs = () => { if (!S.done && fsSupported && !isFull()) exitEvent(); };
  document.addEventListener("fullscreenchange", onFs); document.addEventListener("webkitfullscreenchange", onFs);
  let blurT = null;
  addEventListener("blur", () => { if (S.done) return; blurT = setTimeout(() => { if (document.hasFocus()) return; if (!document.hidden && !S.done && !camAsk) exitEvent(); }, 2500); });
  addEventListener("focus", () => clearTimeout(blurT));
  addEventListener("popstate", () => { if (!S.done) { history.pushState({x: 1}, ""); exitEvent(); } });
  addEventListener("beforeunload", e => { if (!S.done) { e.preventDefault(); e.returnValue = ""; } });
  ["contextmenu", "copy", "cut", "paste", "selectstart"].forEach(t => document.addEventListener(t, e => { if (!e.target.closest || !e.target.closest("#numv")) e.preventDefault(); }));
}
let lastExit = 0;
function exitEvent() {
  if (S.done || Date.now() < ignoreUntil || Date.now() - lastExit < 1500) return;
  lastExit = Date.now(); S.exits++;
  if (window.MHKA) MHKA.send("exam", `${S.exits}/${S.ex && S.ex.maxExits} · ${(S.ex && (S.ex.title || S.ex.name)) || ""}`);
  push({exits: S.exits, lastExit: firebaseTS()}); if (S.mode === "off") saveLocal({});
  if (S.exits > S.ex.maxExits) return submit("exits");
  const left = S.ex.maxExits - S.exits + 1;
  $("warn-t").innerHTML = bi(`سُجّل خروجك (${S.exits} من ${S.ex.maxExits} مسموح). الخروج ${S.exits === S.ex.maxExits ? "القادم" : `بعد ${left} مرات`} يسلّم امتحانك تلقائياً.`,
    `Your exit was recorded (${S.exits} of ${S.ex.maxExits} allowed). ${S.exits === S.ex.maxExits ? "The next exit" : `After ${left} more exits, leaving`} submits your exam automatically.`);
  $("warn").hidden = false;
}
$("b-back").onclick = () => { $("warn").hidden = true; ignoreUntil = Date.now() + 1200; goFull(); };
const firebaseTS = () => (typeof firebase !== "undefined" && firebase.firestore) ? firebase.firestore.FieldValue.serverTimestamp() : Date.now();
const push = o => { if (S.mode === "on" && S.ref) S.ref.update(o).catch(() => {}); };

// ---------- submit ----------
function submit(why) {
  if (S.done) return;
  // the whole exam ends (time, exits) while a simulator task is open: ask the simulator for its reading first (up to 3 s)
  if (why && S.subWait !== null) {
    if (S.subWait) return;
    const q = S.paper && S.paper[S.cur], fr = document.querySelector("iframe.simx");
    if (q && q.ty === "sim" && (S.ans[q.id] === undefined || S.ans[q.id] === "") && fr) {
      S.subWait = why; try { fr.contentWindow.postMessage({t: "mhk-sim-collect"}, location.origin); } catch (e) {}
      return setTimeout(() => { const w = S.subWait; S.subWait = null; if (w) submit(w); }, 3000);
    }
  } if (SIM.q) closeSim(why === "exits" ? "exits" : "time"); simSettle(true); S.done = true; clearTimeout(pushT);
  leaveExam();
  if (S.mode === "on") {
    const o = {done: true, doneAt: firebase.firestore.FieldValue.serverTimestamp(), ans: S.ans, exits: S.exits, ids: S.paper.map(q => q.id)};
    if (why) o.forced = why;
    const d={pending:true,ans:S.ans,exits:S.exits,ids:o.ids,forced:why||null};
    saveDraft(d); deliverPending(d);
  } else {
    saveLocal({done: true, forced: why, t1: Date.now()});
    offlineResult(LS.get("exam-off-" + S.sid));
  }
}
// Do not show "submitted" until Firestore acknowledges. A UID-scoped draft survives a reload.
let sending=false;
function deliverPending(d){
  show("done");
  $("d-score").hidden=false;
  $("d-score").innerHTML=`<p class="msg">${bi("حُفظت الإجابات على الجهاز؛ بانتظار تأكيد الاستلام من الخادم.", "Answers saved on this device; waiting for server acknowledgement.")}</p><button class="btn" id="d-retry" type="button">${bi("إعادة محاولة الإرسال", "Retry submission")}</button>`;
  $("d-retry").onclick=()=>deliverPending(d);
  if(sending||!navigator.onLine)return;
  sending=true;
  const out={done:true,doneAt:firebase.firestore.FieldValue.serverTimestamp(),ans:d.ans,exits:d.exits,ids:d.ids};
  if(d.forced)out.forced=d.forced;
  S.ref.update(out).then(()=>{
    LS.set(draftKey(S.user.uid,S.sid),null); $("d-score").innerHTML=`<p class="msg ok">${bi("تم استلام إجاباتك من الخادم.", "Your submission was received by the server.")}</p>`; finishedView(out);
  }).catch(err=>{
    $("d-score").innerHTML=`<p class="msg err">${bi("لم يؤكد الخادم الاستلام. الإجابات ما زالت محفوظة محلياً. تواصل مع التدريسي إذا انتهى الوقت.", "The server did not confirm receipt. Answers remain saved locally. Contact your teacher if time expired.")}</p><button class="btn" id="d-retry" type="button">${bi("إعادة محاولة الإرسال", "Retry submission")}</button>`;
    $("d-retry").onclick=()=>deliverPending(d);
  }).finally(()=>sending=false);
}
addEventListener("online",()=>{const d=draft();if(S.mode==="on"&&d?.pending&&S.ref)deliverPending(d);});
function leaveExam() { wake(false); G.stop(); document.body.classList.remove("inexam"); $("exam").hidden = true; $("warn").hidden = true; try { if (isFull()) (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (e) {} }
function whyMsg(f) { if (!f) return; $("d-why").hidden = false; $("d-why").innerHTML = f === "time" ? bi("انتهى الوقت فسُلّم الامتحان تلقائياً.", "Time ran out, so the exam was submitted.") : bi("سُلّم الامتحان تلقائياً لأنك تجاوزت عدد مرات الخروج المسموح.", "The exam was submitted because you left the screen too many times."); }
function finishedView(a) {
  show("done"); whyMsg(a.forced); G.doneNote();
  const paint = a2 => { if (a2 && a2.score != null) $("d-score").innerHTML = `<p class="big-n">${a2.score} / ${a2.total}</p>
    ${a2.nP != null ? `<div class="meta"><div><span>${bi("الأسئلة العملية", "Practical")}</span><b>${a2.sP} / ${a2.nP}</b></div><div><span>${bi("الأسئلة النظرية", "Theory")}</span><b>${a2.sT} / ${a2.nT}</b></div></div>` : ""}
    ${a2.mark != null ? `<p class="lead">${bi("الدرجة", "Mark")}: <b>${a2.mark}</b> ${bi("من", "of")} ${S.ex.weight}</p>` : ""}`; };
  paint(a);
  if (S.ex && S.ex.review && a.mark == null) $("d-score").insertAdjacentHTML("beforeend", `<p class="msg">⏳ ${bi("أستاذك يدقّق إجاباتك، ثم تصلك الدرجة بإشعار وتُسجَّل في كشف درجاتك.", "Your teacher is checking your answers; the mark then arrives as a notification and is kept in your record.")}</p>`);
  replyToGroup();
  if (S.mode === "on" && S.db) S.unsub.push(S.db.collection("exams").doc(S.sid).collection("att").doc(S.user.uid).onSnapshot(d => paint(d.data())));
}
// ---------- the reply in the work group's chat ----------
// It carries a code that opens this student's paper in the teacher's dashboard only; the answers themselves never go to the chat.
async function replyToGroup() {
  const gid = LS.get("exam-grp:" + S.sid) || (S.ex && S.ex.groupId); if (!gid || S.mode !== "on" || $("d-grp")) return;
  const el = document.createElement("div"); el.className = "card"; el.id = "d-grp"; $("v-done").appendChild(el);
  const code = X.BASE + "/exam/teacher.html#s=" + S.sid + "&u=" + S.user.uid, back = `<a class="btn ghost" href="/team/?open=${encodeURIComponent(gid)}">👥 ${bi("العودة إلى محادثة المجموعة", "Back to the group chat")}</a>`;
  const draw = (h, again) => { el.innerHTML = `<div style="display:flex;gap:14px;flex-wrap:wrap;align-items:center"><div style="width:130px;background:#fff;border-radius:10px;flex:none">${typeof qrcode === "undefined" ? "" : X.qr(code, 3)}</div><div style="flex:1 1 220px">${h}<div class="row">${again ? `<button class="btn" type="button" data-again>📤 ${bi("إرسال باركودي إلى المحادثة", "Send my code to the chat")}</button>` : ""}${back}</div></div></div>`;
    const b = el.querySelector("[data-again]"); if (b) b.onclick = send; };
  const send = async () => { draw(`<p>⏳ ${bi("جارٍ إرسال باركودك إلى الأستاذ في المحادثة…", "Sending your code to the teacher in the chat…")}</p>`);
    try { const su = await X.siteUser, sdb = firebase.firestore(), ref = sdb.collection("groups").doc(gid).collection("msgs").doc("x_" + S.sid + "_" + su.uid);
      const had = await ref.get().catch(() => null);
      if (!had || !had.exists) await ref.set({uid: su.uid, name: String(S.name || su.displayName || su.email).slice(0, 60), text: `✅ سلّمت الامتحان: ${S.ex.title.ar}\n${code}`, at: firebase.firestore.FieldValue.serverTimestamp()});
      draw(`<p class="msg ok">${bi("وصل باركودك إلى الأستاذ رداً على امتحانه في المحادثة. تصلك درجتك بإشعار بعد أن يدقّقها.", "Your code reached the teacher as a reply in the chat. You get a notification with your mark once it is checked.")}</p>`);
    } catch (e) { draw(`<p class="msg err">${bi("استلم الأستاذ إجاباتك، لكن تعذّر إرسال الباركود إلى المحادثة.", "The teacher has your answers, but the code could not be sent to the chat.")} <small>${esc(e.code || "")}</small></p>`, true); } };
  send();
}
function uidNow() { try { const u = EXA.auth().currentUser; return u ? u.uid : ""; } catch (e) { return ""; } }
// "both" mode: also drop the result code into the exam's online channel; Firestore keeps it and sends it when the connection returns
function hybSend(payload) {
  const box = document.createElement("p"); box.className = "msg"; $("d-qr").prepend(box);
  const uid = uidNow();
  if (!uid) { box.className = "msg err"; box.innerHTML = bi("لم تسجّل الدخول، لذلك لم تُرسل إجاباتك عبر الإنترنت. اعرض الباركود على الأستاذ.", "You are not signed in, so your answers were not sent online. Show the code to the teacher."); return; }
  box.innerHTML = bi("⏳ جارٍ إرسال إجاباتك إلى الأستاذ… إن لم يكن عندك إنترنت فستُرسل حين يعود، أو اعرض الباركود على الأستاذ.", "⏳ Sending your answers to the teacher… without internet they are sent when it returns, or show the code to the teacher.");
  EXA.firestore().collection("exams").doc(S.sid).collection("sub").doc(uid).set({p: payload, at: firebase.firestore.FieldValue.serverTimestamp()})
    .then(() => { box.className = "msg ok"; box.innerHTML = bi("✅ وصلت إجاباتك إلى الأستاذ. لا حاجة لمسح الباركود.", "✅ Your answers reached the teacher. No need to scan the code."); })
    .catch(e => { box.className = "msg err"; box.innerHTML = bi("تعذّر الإرسال عبر الإنترنت (", "Could not send online (") + esc((e && e.code) || "") + bi("). اعرض الباركود على الأستاذ.", "). Show the code to the teacher."); });
}
function offlineResult(r) {
  show("done"); whyMsg(r.forced); G.doneNote(); $("d-score").hidden = true; $("d-qr").hidden = false;
  const payload = "EXR1:" + X.packObj({s: S.sid || (S.cfg && S.cfg.s), nm: r.name, st: r.stage, d: devId, i: r.ids, a: (r.ids || []).map(id => r.ans[id] ?? null), x: r.exits || 0, f: r.forced || "", u: uidNow(), ...(r.board ? {b: r.board} : {})});
  $("d-qrimg").innerHTML = X.qr(payload, 5) + `<div style="text-align:center;margin-top:8px">${X.dlBtn()}</div>`;
  $("d-qrimg").querySelector("[data-qrdl]").onclick = () => X.qrPng(payload, r.name || "", (document.documentElement.dataset.lang === "en" ? "Exam answers" : "إجابات الامتحان"), "exam-answers-" + (r.name || ""));
  if (S.cfg && S.cfg.h) hybSend(payload);
  const uid0 = uidNow();
  if (uid0 && typeof EXA !== "undefined") EXA.firestore().collection("examResults").doc(uid0).collection("r").doc(S.sid).onSnapshot(d => { if (!d.exists) return; const a = d.data();
    $("d-score").hidden = false; $("d-score").innerHTML = `<p class="msg ok">${bi("📥 وصلت درجتك من الأستاذ", "📥 Your mark arrived from the teacher")}</p><p class="big-n">${a.score} / ${a.total}</p>
      ${a.nP != null ? `<div class="meta"><div><span>${bi("الأسئلة العملية", "Practical")}</span><b>${a.sP} / ${a.nP}</b></div><div><span>${bi("الأسئلة النظرية", "Theory")}</span><b>${a.sT} / ${a.nT}</b></div></div>` : ""}
      ${a.mark != null ? `<p class="lead">${bi("الدرجة", "Mark")}: <b>${a.mark}</b> ${bi("من", "of")} ${a.weight}</p>` : ""}`; }, () => {});
  $("d-qrinfo").textContent = r.name + " · " + r.stage;
  $("d-qrinfo").insertAdjacentHTML("afterend", uidNow() ? `<p class="msg ok">${bi("📲 ستصلك نتيجتك في التطبيق (صفحة الامتحان ← نتائجي) بعد أن يصحّحها الأستاذ.", "📲 Your result will reach you in the app (Exam → My results) after the teacher marks it.")}</p>` : `<p class="msg err">${bi("لم تسجّل الدخول في التطبيق، لذلك لن تصلك النتيجة فيه. اطلبها من الأستاذ.", "You are not signed in, so the result cannot reach you in the app. Ask the teacher.")}</p>`);
  if (X.safeRaster(r.photo)) $("d-qrinfo").insertAdjacentHTML("afterend", `<p><b>${bi("صورة الأميتر:", "Ammeter photo:")}</b></p><img src="${X.safeRaster(r.photo)}" alt="" style="max-width:260px;border-radius:10px">`);
}

route();
})();
