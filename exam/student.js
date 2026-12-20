/* Student side of the exam system. Two modes:
   online  (#j=<examId>): Firestore; the teacher starts the exam and marks it live.
   offline (#o=<config>): no internet; the join QR carries everything, the result goes back to the teacher as a QR. */
(() => {
const X = window.EXAM, $ = id => document.getElementById(id), bi = X.bi, esc = X.esc;
const ar = () => document.documentElement.dataset.lang !== "en";
const show = v => ["scan", "join", "wait", "done"].forEach(k => { $("v-" + k).hidden = k !== v; });
const err = (id, a, e) => { const el = $(id); el.innerHTML = bi(a, e); el.hidden = false; };
const LS = {get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }};
let devId = LS.get("exam-dev"); if (!devId) { devId = Math.random().toString(36).slice(2, 10); LS.set("exam-dev", devId); }

const S = {mode: null, sid: null, cfg: null, user: null, db: null, ex: null, paper: null, ans: {}, cur: 0, exits: 0, end: 0, done: false, unsub: []};

// ---------- entry ----------
function route() {
  const h = new URLSearchParams(location.hash.slice(1));
  if (h.get("j")) return startOnline(h.get("j"));
  if (h.get("o")) { try { return startOffline(X.unpackObj(h.get("o"))); } catch (e) { show("scan"); return err("scan-err", "الباركود غير صالح.", "This code is not valid."); } }
  show("scan");
}
function handleText(t) {
  try { const u = new URL(t, location.origin); if (u.origin === location.origin && u.pathname.startsWith("/exam")) { stopScan(); location.hash = u.hash; return; } } catch (e) {}
  err("scan-err", "هذا ليس باركود امتحان من البوابة.", "That is not an exam code from the portal.");
}
let stopScan = () => {};
$("b-scan").onclick = async () => {
  $("scan-err").hidden = true;
  try { $("scanbox").hidden = false; stopScan = await X.scanner($("cam"), handleText); $("b-scan").hidden = true; }
  catch (e) { $("scanbox").hidden = true; err("scan-err", "تعذّر فتح الكاميرا. اسمح للموقع باستعمالها، أو اكتب رمز الامتحان.", "Could not open the camera. Allow camera access, or type the exam code."); }
};
$("b-code").onclick = () => { const c = $("code").value.trim(); if (c) location.hash = "j=" + encodeURIComponent(c); };
addEventListener("hashchange", () => { if (!S.paper) location.reload(); });

const metaHTML = (title, type, n, dur, maxX, weight) => `
<div><span>${bi("المختبر", "Lab")}</span><b>${bi(esc(title.ar), esc(title.en))}</b></div>
<div><span>${bi("النوع", "Type")}</span><b>${bi(...X.typeName(type))}</b></div>
<div><span>${bi("عدد الأسئلة", "Questions")}</span><b>${n}${S.prac ? " + " + bi("عملي", "practical") : ""}</b></div>
<div><span>${bi("الوقت", "Time")}</span><b>${bi(dur + " دقيقة", dur + " min")}</b></div>
<div><span>${bi("الخروج المسموح", "Exits allowed")}</span><b>${maxX}</b></div>
${weight ? `<div><span>${bi("الدرجة", "Marks")}</span><b>${weight}</b></div>` : ""}${S.expNames && S.expNames.length ? `<div style="grid-column:1/-1"><span>${bi("التجارب الداخلة في الامتحان", "Experiments in this exam")}</span><b style="font-size:14.5px;font-weight:500">${S.expNames.map(e => bi(esc(e[0]) + ". " + esc(e[1]), esc(e[0]) + ". " + esc(e[2]))).join("<br>")}</b></div>` : ""}`;

// ---------- online ----------
function startOnline(sid) {
  S.mode = "on"; S.sid = sid; show("join");
  if (typeof firebase === "undefined") return err("j-err", "لا يوجد اتصال بالإنترنت. اطلب من الأستاذ تشغيل الامتحان بوضع «بدون إنترنت».", "No internet connection. Ask the teacher to run the exam in offline mode.");
  try { firebase.app(); } catch (e) { return setTimeout(() => startOnline(sid), 300); }
  S.db = firebase.firestore();
  firebase.auth().onAuthStateChanged(async u => {
    S.user = u;
    $("j-login").href = "/login.html?next=" + encodeURIComponent("/exam/#j=" + sid);
    let ex;
    try { ex = await S.db.collection("exams").doc(sid).get(); } catch (e) { if (!u) { $("j-signin").hidden = false; return; } return err("j-err", "تعذّر قراءة الامتحان. تأكد من الإنترنت.", "Could not load the exam. Check the connection."); }
    if (!ex.exists) return err("j-err", "لا يوجد امتحان بهذا الرمز.", "No exam with this code.");
    S.ex = ex.data();
    S.expNames = (S.ex.exps || []).map(e => [e.k, e.ar, e.en]); S.prac = S.ex.prac || null;
    $("j-title").innerHTML = bi(esc(S.ex.title.ar) + " · " + X.typeName(S.ex.type)[0], esc(S.ex.title.en) + " · " + X.typeName(S.ex.type)[1]);
    $("j-meta").innerHTML = metaHTML(S.ex.title, S.ex.type, S.ex.n, S.ex.dur, S.ex.maxExits, S.ex.weight);
    if (!u) { $("j-signin").hidden = false; return; }
    $("j-signin").hidden = true;
    const att = await S.db.collection("exams").doc(sid).collection("att").doc(u.uid).get().catch(() => null);
    if (att && att.exists) { const a = att.data(); if (a.done) return finishedView(a); S.name = a.name; S.stage = a.stage; S.ans = a.ans || {}; S.exits = a.exits || 0; return waitRoom(); }
    if (S.ex.status === "ended") return err("j-err", "انتهى هذا الامتحان.", "This exam has ended.");
    const saved = LS.get("exam-me") || {};
    $("j-name").value = saved.name || u.displayName || ""; $("j-stage").value = saved.stage || S.ex.stage || "";
    $("j-form").hidden = false;
  });
}
$("j-form").onsubmit = async e => {
  e.preventDefault();
  const name = $("j-name").value.trim().replace(/\s+/g, " "), stage = $("j-stage").value;
  if (name.split(" ").length < 2) return err("j-err", "اكتب اسمك الثلاثي.", "Write your full name.");
  LS.set("exam-me", {name, stage}); S.name = name; S.stage = stage;
  if (S.mode === "off") return waitRoomOffline();
  try {
    await S.db.collection("exams").doc(S.sid).collection("att").doc(S.user.uid).set({uid: S.user.uid, name, stage, joined: firebase.firestore.FieldValue.serverTimestamp(), ans: {}, exits: 0, done: false});
    waitRoom();
  } catch (e2) { err("j-err", "تعذّر التسجيل: قد يكون الامتحان أُغلق.", "Could not register: the exam may be closed."); }
};
function waitRoom() {
  show("wait");
  $("w-title").innerHTML = bi(esc(S.ex.title.ar), esc(S.ex.title.en));
  $("w-who").textContent = S.name + " · " + S.stage;
  S.unsub.push(S.db.collection("exams").doc(S.sid).onSnapshot(d => {
    S.ex = d.data();
    if (S.paper) { setEnd(); return; }
    if (S.ex.status === "running") { $("w-wait").hidden = true; $("w-go").hidden = false; }
    else if (S.ex.status === "ended") { $("w-wait").hidden = true; err("w-err", "انتهى الامتحان.", "The exam has ended."); }
  }));
}
const setEnd = () => { if (S.mode === "on" && S.ex.startAt) S.end = S.ex.startAt.toMillis() + S.ex.dur * 60000; };

// ---------- offline ----------
async function startOffline(cfg) {
  S.mode = "off"; S.cfg = cfg; S.sid = cfg.s;
  try { const pk = await X.loadPack(cfg.b); cfg.t = cfg.t || pk.title; S.expNames = (cfg.f || []).map(k => [k, ...((pk.experiments || {})[k] || ["", ""])]); } catch (e) { cfg.t = cfg.t || {ar: "الامتحان", en: "Exam"}; }
  S.ex = {title: cfg.t, type: cfg.ty, n: cfg.n, dur: cfg.m, maxExits: cfg.x, weight: cfg.w};
  S.prac = cfg.p ? {v: cfg.p[0], r: cfg.p[1], photo: !!cfg.p[2], tol: cfg.p[3] || 5} : null;
  const prev = LS.get("exam-off-" + cfg.s);
  if (prev && prev.done) return offlineResult(prev);
  show("join");
  $("j-title").innerHTML = bi(esc(cfg.t.ar) + " · " + X.typeName(cfg.ty)[0], esc(cfg.t.en) + " · " + X.typeName(cfg.ty)[1]);
  $("j-meta").innerHTML = metaHTML(cfg.t, cfg.ty, cfg.n, cfg.m, cfg.x, cfg.w);
  const saved = LS.get("exam-me") || {};
  $("j-name").value = (prev && prev.name) || saved.name || ""; $("j-stage").value = (prev && prev.stage) || saved.stage || "";
  $("j-form").hidden = false;
}
function waitRoomOffline() {
  show("wait"); $("w-title").innerHTML = bi(esc(S.ex.title.ar), esc(S.ex.title.en)); $("w-who").textContent = S.name + " · " + S.stage;
  $("w-wait").hidden = true; $("w-go").hidden = false;
  $("w-go").querySelector(".big-n").innerHTML = bi("اضغط حين يطلب الأستاذ البدء", "Press when the teacher says start");
}

// ---------- the exam ----------
$("b-start").onclick = async () => {
  $("b-start").disabled = true; $("w-err").hidden = true;
  try {
    let key, bank, filter, seed;
    if (S.mode === "on") {
      key = (await S.db.collection("exams").doc(S.sid).collection("key").doc("k").get()).data().k;
      bank = S.ex.bank; filter = S.ex.filter; seed = S.sid + ":" + S.user.uid;
    } else { key = S.cfg.k; bank = S.cfg.b; filter = S.cfg.f; seed = S.cfg.s + ":" + S.name + ":" + devId; }
    const pack = await X.loadPack(bank);
    const qs = await X.decryptPack(pack, key);
    S.paper = [...X.pracItems(S.prac), ...X.makePaper(qs, S.ex.n, seed, filter)];
    if (S.mode === "on") {
      setEnd();
      const ref = S.db.collection("exams").doc(S.sid).collection("att").doc(S.user.uid);
      ref.update({ids: S.paper.map(q => q.id), started: firebase.firestore.FieldValue.serverTimestamp()}).catch(() => {});
      S.ref = ref;
      S.unsub.push(ref.onSnapshot(d => { const a = d.data(); if (a && a.done && !S.done) { S.done = true; leaveExam(); finishedView(a); } }));
    } else {
      const prev = LS.get("exam-off-" + S.sid);
      if (prev && prev.started && prev.name === S.name) { S.ans = prev.ans || {}; S.photo = prev.photo || null; S.exits = (prev.exits || 0) + 1; S.end = prev.end; }
      else S.end = Date.now() + S.ex.dur * 60000;
      saveLocal({started: Date.now()});
    }
    enterExam();
  } catch (e) {
    $("b-start").disabled = false;
    err("w-err", "تعذّر تحميل الأسئلة. افتح التطبيق مرة واحدة وأنت متصل بالإنترنت قبل الامتحان ثم أعد المحاولة.", "Could not load the questions. Open the app once while online before the exam, then try again.");
  }
};
const saveLocal = extra => { const k = "exam-off-" + S.sid, o = LS.get(k) || {}; LS.set(k, {...o, name: S.name, stage: S.stage, ans: S.ans, exits: S.exits, end: S.end, ids: S.paper && S.paper.map(q => q.id), ...extra}); };

function enterExam() {
  document.body.classList.add("inexam"); $("exam").hidden = false;
  $("x-who").textContent = S.name + " · " + (ar() ? S.ex.title.ar : S.ex.title.en);
  goFull(); history.pushState({x: 1}, ""); armGuards();
  render(); tick();
}
const goFull = () => { const d = document.documentElement; try { (d.requestFullscreen || d.webkitRequestFullscreen || (() => {})).call(d, {navigationUI: "hide"}); } catch (e) {} };
const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
const fsSupported = !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen) && !/iPhone|iPod/.test(navigator.userAgent);

const tdir = t => /[\u0600-\u06FF]/.test(t || "") ? "rtl" : "ltr";
function pracBody(q, v, n) {
  const p = S.prac, idx = S.paper.indexOf(q) + 1;
  let h = `<div class="qn">${bi(`السؤال ${idx} من ${n} · عملي`, `Question ${idx} of ${n} · practical`)}</div>${X.circuitSVG(p.v, p.r)}`;
  if (q.ty === "pracR") h += `<p class="qt">${bi(`الجزء الأول: قبل توصيل المصدر، قِس المقاومة R المؤشَّرة بـ ${X.fmtR(p.r)} بالأوميتر واكتب القراءة.`, `Part 1: before connecting the supply, measure the resistor marked ${X.fmtR(p.r)} with the ohmmeter and type the reading.`)}</p>
    <p class="lead">${bi("الغرض: التأكد أن المقاومة سليمة ومطابقة لقيمتها المكتوبة.", "Purpose: to check the resistor is sound and matches its marking.")}</p>
    <div class="numin"><input type="text" inputmode="decimal" id="numv" value="${v ?? ""}" autocomplete="off" placeholder="0.000"><span>kΩ</span></div>`;
  else { h += `<p class="qt">${bi(`الجزء الثاني: ابنِ الدائرة، واضبط المصدر على ${p.v} V، وصِل الأميتر على التوالي، ثم اكتب قراءة التيار.`, `Part 2: build the circuit, set the supply to ${p.v} V, connect the ammeter in series and type the current reading.`)}</p>
    <div class="numin"><input type="text" inputmode="decimal" id="numv" value="${v ?? ""}" autocomplete="off" placeholder="0.00"><span>mA</span></div>`;
    if (p.photo) h += `<p style="margin-top:14px"><b>${bi("📷 صوّر شاشة الأميتر وهي تعرض القراءة:", "📷 Photograph the ammeter display showing the reading:")}</b></p>
    <input type="file" id="ph-file" accept="image/*" capture="environment" hidden><button class="btn blue" id="ph-btn" type="button">📷 ${S.photo ? bi("أعد التصوير", "Retake") : bi("التقط الصورة", "Take the photo")}</button>
    ${S.photo ? `<p><img src="${S.photo}" alt="" style="max-width:240px;border-radius:10px;display:block;margin-top:10px"></p>` : ""}`; }
  return h;
}
function render() {
  const q = S.paper[S.cur], n = S.paper.length, v = S.ans[q.id];
  let body = `<div class="qn">${bi(`السؤال ${S.cur + 1} من ${n}`, `Question ${S.cur + 1} of ${n}`)}</div><p class="qt" dir="${tdir(q.t)}">${X.rtlHTML(q.t)}</p>${q.te ? `<p class="qte">${esc(q.te)}</p>` : ""}`;
  if (q.img) body += `<p><img src="${esc(q.img)}" alt="" style="max-width:100%;border-radius:10px"></p>`;
  if (q.ty === "pracR" || q.ty === "pracI") body = pracBody(q, v, n);
  if (q.ty === "mcq") body += `<div class="opts">${q.ord.map(i => `<label class="opt${+v === i && v !== undefined ? " sel" : ""}"><input type="radio" name="o" value="${i}"${+v === i && v !== undefined ? " checked" : ""}><span dir="${tdir(q.o[i])}">${X.rtlHTML(q.o[i])}${q.oe && q.oe[i] && q.oe[i] !== q.o[i] ? `<small>${esc(q.oe[i])}</small>` : ""}</span></label>`).join("")}</div>`;
  else if (q.ty === "tf") body += `<div class="opts">${[[true, "صح", "True"], [false, "خطأ", "False"]].map(([val, a, e]) => `<label class="opt${v === val ? " sel" : ""}"><input type="radio" name="o" value="${val}"${v === val ? " checked" : ""}><span>${bi(a, e)}</span></label>`).join("")}</div>`;
  else if (q.ty === "num") body += `<div class="numin"><input type="text" inputmode="decimal" id="numv" value="${v ?? ""}" autocomplete="off" placeholder="0.0">${q.u ? `<span>${esc(q.u)}</span>` : ""}</div><p class="lead" style="margin-top:8px">${bi("اكتب الرقم فقط.", "Type the number only.")}</p>`;
  $("x-body").innerHTML = body; $("x-body").scrollTop = 0;
  $("x-body").querySelectorAll("input[type=radio]").forEach(r => r.onchange = () => { setAns(q, q.ty === "tf" ? r.value === "true" : +r.value); render(); });
  const nv = $("numv"); if (nv) nv.oninput = () => setAns(q, nv.value.trim());
  const pb = $("ph-btn"), pf = $("ph-file");
  if (pb) { pb.onclick = () => { S.capturing = true; ignoreUntil = Date.now() + 180000; pf.click(); };
    pf.onchange = async () => { S.capturing = false; ignoreUntil = Date.now() + 2000; const f = pf.files[0]; if (!f) return;
      try { const d = await X.photoToData(f); S.photo = d; if (S.mode === "on") { S.db.collection("exams").doc(S.sid).collection("photo").doc(S.user.uid).set({img: d, at: firebase.firestore.FieldValue.serverTimestamp()}).then(() => push({photo: true})).catch(() => {}); } else saveLocal({photo: d}); render(); } catch (e) {} };
}
  $("x-prev").disabled = S.cur === 0; $("x-next").hidden = S.cur === n - 1;
  $("x-dots").innerHTML = S.paper.map((p, i) => `<button type="button" class="${S.ans[p.id] !== undefined && S.ans[p.id] !== "" ? "ans" : ""}${i === S.cur ? " cur" : ""}" data-i="${i}">${i + 1}</button>`).join("");
  $("x-dots").querySelectorAll("button").forEach(b => b.onclick = () => { S.cur = +b.dataset.i; render(); });
}
let pushT = null;
function setAns(q, v) {
  S.ans[q.id] = v;
  if (S.mode === "off") return saveLocal({});
  LS.set("exam-on-" + S.sid, S.ans);
  clearTimeout(pushT); pushT = setTimeout(() => S.ref.update({["ans." + q.id]: v}).catch(() => {}), q.ty === "num" ? 700 : 0);
}
$("x-prev").onclick = () => { if (S.cur > 0) { S.cur--; render(); } };
$("x-next").onclick = () => { if (S.cur < S.paper.length - 1) { S.cur++; render(); } };
$("x-submit").onclick = () => {
  const left = S.paper.filter(q => S.ans[q.id] === undefined || S.ans[q.id] === "").length;
  if (S.prac && S.prac.photo && !S.photo) { alert(ar() ? "صورة الأميتر مطلوبة. ارجع إلى السؤال العملي والتقطها قبل التسليم." : "The ammeter photo is required. Go back to the practical question and take it first."); S.cur = 1; render(); return; }
  const m = left ? (ar() ? `بقيت ${left} أسئلة بلا إجابة. هل تريد التسليم؟` : `${left} questions are unanswered. Submit anyway?`) : (ar() ? "تسليم الامتحان الآن؟" : "Submit the exam now?");
  ignoreUntil = Date.now() + 60000; const ok = confirm(m); ignoreUntil = Date.now() + 800; if (ok) submit("");
};

function tick() {
  if (S.done) return;
  const left = (S.end - Date.now()) / 1000;
  $("x-timer").textContent = S.end ? X.fmtTime(left) : "--:--"; $("x-timer").classList.toggle("low", left < 60);
  if (S.end && left <= 0) return submit("time");
  setTimeout(tick, 500);
}

// ---------- leaving the screen ----------
let ignoreUntil = 0, away = 0;
function armGuards() {
  document.addEventListener("visibilitychange", () => { if (document.hidden) { away = Date.now(); } else { if (S.capturing) { S.capturing = false; away = 0; ignoreUntil = Date.now() + 1500; return; } if (away) { exitEvent(); away = 0; } } });
  addEventListener("pagehide", () => { if (!S.done) { S.exits++; push({exits: S.exits}); } });
  const onFs = () => { if (!S.done && fsSupported && !isFull()) exitEvent(); };
  document.addEventListener("fullscreenchange", onFs); document.addEventListener("webkitfullscreenchange", onFs);
  let blurT = null;
  addEventListener("blur", () => { if (S.done) return; blurT = setTimeout(() => { if (!document.hidden && !S.done) exitEvent(); }, 2500); });
  addEventListener("focus", () => clearTimeout(blurT));
  addEventListener("popstate", () => { if (!S.done) { history.pushState({x: 1}, ""); exitEvent(); } });
  addEventListener("beforeunload", e => { if (!S.done) { e.preventDefault(); e.returnValue = ""; } });
  ["contextmenu", "copy", "cut", "paste", "selectstart"].forEach(t => document.addEventListener(t, e => { if (!e.target.closest || !e.target.closest("#numv")) e.preventDefault(); }));
}
let lastExit = 0;
function exitEvent() {
  if (S.done || Date.now() < ignoreUntil || Date.now() - lastExit < 1500) return;
  lastExit = Date.now(); S.exits++;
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
  if (S.done) return; S.done = true; clearTimeout(pushT);
  leaveExam();
  if (S.mode === "on") {
    const o = {done: true, doneAt: firebase.firestore.FieldValue.serverTimestamp(), ans: S.ans, exits: S.exits, ids: S.paper.map(q => q.id)};
    if (why) o.forced = why;
    S.ref.update(o).catch(() => {});
    finishedView({...o, forced: why});
  } else {
    saveLocal({done: true, forced: why, t1: Date.now()});
    offlineResult(LS.get("exam-off-" + S.sid));
  }
}
function leaveExam() { document.body.classList.remove("inexam"); $("exam").hidden = true; $("warn").hidden = true; try { if (isFull()) (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (e) {} }
function whyMsg(f) { if (!f) return; $("d-why").hidden = false; $("d-why").innerHTML = f === "time" ? bi("انتهى الوقت فسُلّم الامتحان تلقائياً.", "Time ran out, so the exam was submitted.") : bi("سُلّم الامتحان تلقائياً لأنك تجاوزت عدد مرات الخروج المسموح.", "The exam was submitted because you left the screen too many times."); }
function finishedView(a) {
  show("done"); whyMsg(a.forced);
  const paint = a2 => { if (a2 && a2.score != null) $("d-score").innerHTML = `<p class="big-n">${a2.score} / ${a2.total}</p>${a2.mark != null ? `<p class="lead">${bi("الدرجة", "Mark")}: <b>${a2.mark}</b> ${bi("من", "of")} ${S.ex.weight}</p>` : ""}`; };
  paint(a);
  if (S.mode === "on" && S.db) S.unsub.push(S.db.collection("exams").doc(S.sid).collection("att").doc(S.user.uid).onSnapshot(d => paint(d.data())));
}
function offlineResult(r) {
  show("done"); whyMsg(r.forced); $("d-score").hidden = true; $("d-qr").hidden = false;
  const payload = "EXR1:" + X.packObj({s: S.sid || (S.cfg && S.cfg.s), nm: r.name, st: r.stage, d: devId, i: r.ids, a: (r.ids || []).map(id => r.ans[id] ?? null), x: r.exits || 0, f: r.forced || ""});
  $("d-qrimg").innerHTML = X.qr(payload, 5);
  $("d-qrinfo").textContent = r.name + " · " + r.stage;
  if (r.photo) $("d-qrinfo").insertAdjacentHTML("afterend", `<p><b>${bi("صورة الأميتر:", "Ammeter photo:")}</b></p><img src="${r.photo}" alt="" style="max-width:260px;border-radius:10px">`);
}

route();
})();
