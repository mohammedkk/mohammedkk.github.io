/* Teacher side of the exam system: question banks, creating exams, the lab-screen QR,
   live tracking (online) or scanning result codes (offline), marking and export. */
(() => {
const X = window.EXAM, $ = id => document.getElementById(id), bi = X.bi, esc = X.esc;
const ar = () => document.documentElement.dataset.lang !== "en";
const LS = {get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { alert("Storage full"); } }};
const T = {user: null, db: null, banks: LS.get("exam-banks") || {}, sess: null, unsub: [], rows: [], gradeQ: new Set()};
const keyMap = b => { const m = {}; (b.questions || []).forEach(q => m[q.id] = q); return m; };
const fmtDate = ms => new Date(ms).toLocaleString(ar() ? "ar-IQ" : "en-GB", {dateStyle: "short", timeStyle: "short"});

// ---------- access ----------
function boot() {
  const offlineTeacher = LS.get("exam-teacher");
  if (typeof firebase === "undefined") { if (offlineTeacher) return ready(); $("no-admin").hidden = false; return; }
  try { firebase.app(); } catch (e) { return setTimeout(boot, 300); }
  T.db = firebase.firestore();
  firebase.auth().onAuthStateChanged(async u => {
    T.user = u;
    if (!X.isAdmin(u)) { if (!u && offlineTeacher && !navigator.onLine) return ready(); $("no-admin").hidden = false; $("t-app").hidden = true;
      if (u) $("t-auth").innerHTML = `<p class="msg err">${bi("هذا الحساب ليس حساب الأستاذ. اضغط «خروج» في أعلى الصفحة وادخل بحساب الأستاذ.", "This is not the teacher account. Sign out at the top and use the teacher account.")}</p>`; else X.authBox($("t-auth")); return; }
    LS.set("exam-teacher", 1); $("no-admin").hidden = true; $("t-auth").innerHTML = "";
    try { const s = await T.db.collection("examBanks").get(); s.forEach(d => { try { const b = JSON.parse(d.data().json); if (!T.banks[b.id] || (T.banks[b.id].questions || []).length !== b.questions.length || T.banks[b.id].key !== b.key) T.banks[b.id] = b; } catch (e) {} }); LS.set("exam-banks", T.banks); } catch (e) {}
    ready();
  });
}
function ready() {
  $("t-app").hidden = false; drawBanks(); drawHistory();
  const h = new URLSearchParams(location.hash.slice(1));
  if (h.get("s")) openOnline(h.get("s")); else if (h.get("off")) openOffline(h.get("off"));
}

// ---------- banks ----------
function drawBanks() {
  const ids = Object.keys(T.banks);
  $("b-rows").innerHTML = ids.length ? ids.map(id => { const b = T.banks[id]; return `<tr><td><b>${bi(esc(b.title.ar), esc(b.title.en))}</b><br><small dir="ltr">${esc(id)}</small></td><td>${b.questions.length}</td><td><button class="btn ghost" data-del="${esc(id)}" type="button" style="min-height:36px;padding:6px 12px">🗑️</button></td></tr>`; }).join("")
    : `<tr><td colspan="3">${bi("لا توجد بنوك بعد. استورد ملف البنك.", "No banks yet. Import a bank file.")}</td></tr>`;
  $("b-rows").querySelectorAll("[data-del]").forEach(b => b.onclick = async () => { const id = b.dataset.del; if (!confirm(ar() ? "حذف هذا البنك من هذا الجهاز وحسابك؟" : "Delete this bank from this device and your account?")) return;
    delete T.banks[id]; LS.set("exam-banks", T.banks); if (T.db && T.user) T.db.collection("examBanks").doc(id).delete().catch(() => {}); drawBanks(); });
  $("f-bank").innerHTML = ids.map(id => `<option value="${esc(id)}">${esc(ar() ? T.banks[id].title.ar : T.banks[id].title.en)} (${T.banks[id].questions.length})</option>`).join("");
  drawExps();
}
function drawExps() {
  const b = T.banks[$("f-bank").value]; const ex = (b && b.experiments) || {};
  const cnt = {}, cp = {}; ((b && b.questions) || []).forEach(q => { cnt[q.x] = (cnt[q.x] || 0) + 1; if ((q.c || "p") === "p") cp[q.x] = (cp[q.x] || 0) + 1; });
  $("f-exps").innerHTML = Object.keys(ex).map(k => `<label><input type="checkbox" value="${esc(k)}"> <b>${esc(k)}.</b> ${bi(esc(ex[k][0]), esc(ex[k][1]))} <span class="tag" title="عملي / نظري">${cp[k] || 0} ع · ${(cnt[k] || 0) - (cp[k] || 0)} ن</span></label>`).join("") || `<small>${bi("هذا البنك غير مقسّم على تجارب: ستشمل كل أسئلته.", "This bank is not split by experiment: all its questions are used.")}</small>`;
  $("f-exps").querySelectorAll("input").forEach(i => i.onchange = poolInfo); poolInfo();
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
    T.banks[b.id] = b; LS.set("exam-banks", T.banks); drawBanks();
    if (T.db && T.user) await T.db.collection("examBanks").doc(b.id).set({json: JSON.stringify(b), title: b.title, count: b.questions.length, updated: firebase.firestore.FieldValue.serverTimestamp()});
    m.className = "msg ok"; m.innerHTML = bi(`تم استيراد ${b.questions.length} سؤالاً.`, `Imported ${b.questions.length} questions.`);
  } catch (err) { m.className = "msg err"; m.innerHTML = bi("الملف ليس بنك أسئلة صالحاً (يجب أن يكون ملف teacher.json فيه الإجابات).", "Not a valid bank file (it must be the teacher.json file with answers)."); }
};

// ---------- new exam ----------
$("f-new").onsubmit = async e => {
  e.preventDefault(); $("f-err").hidden = true;
  const b = T.banks[$("f-bank").value]; if (!b) return;
  const all = [...$("f-exps").querySelectorAll("input")], on = all.filter(i => i.checked).map(i => +i.value);
  if (all.length && !on.length) { $("f-err").hidden = false; $("f-err").innerHTML = bi("حدّد التجارب الداخلة في الامتحان أولاً.", "Choose the experiments in the exam first."); $("f-exps").scrollIntoView({behavior: "smooth", block: "center"}); return; }
  const filter = on.length ? on : null;
  const pool = b.questions.filter(q => !filter || filter.includes(q.x)).length;
  const n = Math.min(+$("f-n").value || 10, pool);
  const cfg = {bank: b.id, lab: b.lab, title: b.title, type: $("f-type").value, weight: +$("f-weight").value || 0, n, dur: Math.max(1, Math.round(+$("f-dur").value || 10)), maxExits: +$("f-x").value, nb: $("f-nb").checked ? 1 : 0, stage: $("f-stage").value, prac: pCfg(), pr: +$("f-pr").value, filter, exps: (filter || []).map(k => ({k: String(k), ar: ((b.experiments || {})[k] || [""])[0], en: ((b.experiments || {})[k] || ["", ""])[1]}))};
  const mode = document.querySelector("input[name=mode]:checked").value;
  if (mode === "on") {
    if (!T.db || !T.user || !navigator.onLine) { $("f-err").hidden = false; $("f-err").innerHTML = bi("لا يوجد إنترنت. اختر «بدون إنترنت».", "No internet. Choose offline."); return; }
    const ref = T.db.collection("exams").doc(Math.random().toString(36).slice(2, 8).toUpperCase());
    try {
      await ref.set({...cfg, status: "open", owner: T.user.uid, created: firebase.firestore.FieldValue.serverTimestamp()});
      await ref.collection("key").doc("k").set({k: b.key});
    } catch (err) {
      $("f-err").hidden = false;
      $("f-err").innerHTML = (err && err.code) === "permission-denied"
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
        await T.db.collection("exams").doc(sid).set({title: cfg.title, type: cfg.type, n: cfg.n, dur: cfg.dur, weight: cfg.weight, status: "hybrid", owner: T.user.uid, created: firebase.firestore.FieldValue.serverTimestamp()});
      } catch (err) { cfg.hybOff = true; alert(ar() ? "لا يوجد إنترنت عندك الآن، لذلك سيعمل هذا الامتحان بالباركود فقط." : "No internet right now, so this exam will use result codes only."); }
    }
    const s = {sid, cfg, created: Date.now(), results: {}};
    LS.set("exam-offsess-" + sid, s); const list = LS.get("exam-offlist") || []; list.unshift(sid); LS.set("exam-offlist", list.slice(0, 60));
    location.hash = "off=" + sid; openOffline(sid);
  }
};

// ---------- history ----------
async function drawHistory() {
  const rows = [];
  (LS.get("exam-offlist") || []).forEach(sid => { const s = LS.get("exam-offsess-" + sid); if (s) rows.push({t: s.created, title: s.cfg.title, type: s.cfg.type, mode: "off", st: Object.keys(s.results).length + " " + (ar() ? "نتيجة" : "results"), href: "#off=" + sid}); });
  if (T.db && T.user) { try { const q = await T.db.collection("exams").where("owner", "==", T.user.uid).limit(60).get();
    q.forEach(d => { const e = d.data(); rows.push({t: e.created ? e.created.toMillis() : 0, title: e.title, type: e.type, mode: "on", st: e.status, href: "#s=" + d.id}); }); } catch (e) {} }
  rows.sort((a, b) => b.t - a.t);
  const stName = s => ({open: bi("مفتوح للتسجيل", "Open"), running: bi("جارٍ", "Running"), ended: bi("انتهى", "Ended")}[s] || esc(s));
  $("h-rows").innerHTML = rows.length ? rows.map(r => `<tr><td>${r.t ? fmtDate(r.t) : ""}</td><td>${bi(esc(r.title.ar), esc(r.title.en))}</td><td>${bi(...X.typeName(r.type))}</td><td>${r.mode === "on" ? "🌐" : "📴"}</td><td>${stName(r.st)}</td><td><a class="btn ghost" style="min-height:36px;padding:6px 12px" href="${r.href}">${bi("فتح", "Open")}</a></td></tr>`).join("")
    : `<tr><td colspan="6">${bi("لا توجد امتحانات بعد.", "No exams yet.")}</td></tr>`;
  $("h-rows").querySelectorAll("a").forEach(a => a.onclick = e => { e.preventDefault(); location.hash = a.getAttribute("href").slice(1); const h = new URLSearchParams(location.hash.slice(1)); h.get("s") ? openOnline(h.get("s")) : openOffline(h.get("off")); });
}
$("s-close").onclick = () => { T.unsub.forEach(f => f()); T.unsub = []; stopScan(); T.sess = null; history.replaceState(null, "", location.pathname); $("v-sess").hidden = true; $("v-home").hidden = false; drawHistory(); };

// ---------- session (shared) ----------
function sessHeader(cfg, code, joinUrl, sub) {
  $("v-home").hidden = true; $("v-sess").hidden = false; scrollTo(0, 0);
  $("s-title").innerHTML = bi(esc(cfg.title.ar) + " · " + X.typeName(cfg.type)[0], esc(cfg.title.en) + " · " + X.typeName(cfg.type)[1]);
  $("s-sub").innerHTML = sub;
  $("s-qr").innerHTML = X.qr(joinUrl, 5); $("s-code").textContent = code;
  $("s-meta").innerHTML = `<div><span>${bi("الأسئلة", "Questions")}</span><b>${cfg.n}${cfg.pr != null ? ` <small style="font-weight:500">(${Math.round(cfg.pr * 100)}% ${bi("عملي", "practical")})</small>` : ""}</b></div><div><span>${bi("الوقت", "Time")}</span><b id="m-dur">${bi(cfg.dur + " د", cfg.dur + " min")}</b></div><div><span>${bi("الخروج المسموح", "Exits allowed")}</span><b>${cfg.maxExits}</b></div><div><span>${bi("الدرجة", "Marks")}</span><b>${cfg.weight}</b></div><div><span>${bi("الوقت المتبقي", "Time left")}</span><b id="m-left">—</b></div>${expsHTML(cfg)}${cfg.prac ? `<div style="grid-column:1/-1"><span>${bi("السؤال العملي الأول", "Practical first question")}</span><b style="font-size:14.5px;font-weight:500">${bi(...X.PK[cfg.prac.k || "I"])} · ${cfg.prac.rand ? bi("قيم مختلفة لكل طالب", "values per student") : `${cfg.prac.v} V · ${X.fmtR(cfg.prac.r1)}${cfg.prac.k !== "I" ? " · " + X.fmtR(cfg.prac.r2) : ""}`} · ±${cfg.prac.tol}%${cfg.prac.photo ? " · 📷" : ""}</b></div>` : ""}`;
  $("s-screen").onclick = () => { $("screen").hidden = false; $("sc-title").innerHTML = $("s-title").innerHTML; $("sc-qr").innerHTML = X.qr(joinUrl, 8);
    $("sc-sub").innerHTML = bi(`امسح الباركود من تطبيق البوابة ← الامتحان · الرمز ${code}`, `Scan with the portal app → Exam · code ${code}`); try { $("screen").requestFullscreen(); } catch (e) {} };
}
$("sc-x").onclick = () => { $("screen").hidden = true; try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) {} };
function drawRows(list, weight) {
  T.rows = list; $("s-count").textContent = list.length;
  const st = r => r.done ? (r.forced === "exits" ? `<span class="tag bad">${bi("سُلّم بسبب الخروج", "Auto: exits")}</span>` : r.forced === "time" ? `<span class="tag done">${bi("سُلّم بانتهاء الوقت", "Auto: time")}</span>` : `<span class="tag done">${bi("سلّم", "Submitted")}</span>`)
    : r.ids ? `<span class="tag run">${bi("يمتحن", "Writing")}</span>` : `<span class="tag wait">${bi("بانتظار البدء", "Waiting")}</span>`;
  $("s-rows").innerHTML = list.map((r, i) => `<tr><td>${i + 1}</td><td><b>${esc(r.name)}</b></td><td>${esc(r.stage)}</td><td>${st(r)}</td><td>${r.answered}/${r.n || "—"}</td><td>${r.exits ? `<span class="tag ${r.exits > 0 ? "bad" : ""}">${r.exits}</span>` : 0}</td><td>${r.score != null ? r.score + "/" + r.total : "—"}${r.nP != null ? `<br><small>${bi("ع", "P")} ${r.sP}/${r.nP} · ${bi("ن", "T")} ${r.sT}/${r.nT}</small>` : ""}</td><td><b>${r.mark != null ? r.mark : "—"}</b></td><td>${pracCell(r)}</td></tr>`).join("")
    || `<tr><td colspan="9">${bi("لم يدخل أي طالب بعد.", "No students yet.")}</td></tr>`;
  $("s-rows").querySelectorAll("[data-ph]").forEach(b => b.onclick = async () => {
    const d = await T.db.collection("exams").doc(T.sess.code).collection("photo").doc(b.dataset.ph).get().catch(() => null);
    const img = d && d.exists && d.data().img; if (!img) return alert(ar() ? "لا توجد صورة." : "No photo.");
    $("screen").hidden = false; $("sc-title").textContent = (list.find(x => x.uid === b.dataset.ph) || {}).name || ""; $("sc-qr").innerHTML = `<img src="${img}" alt="" style="width:100%;border-radius:10px">`; $("sc-sub").textContent = ""; });
  $("s-rows").querySelectorAll("[data-pok]").forEach(b => b.onclick = () => { const ok = b.dataset.v === "1" ? null : false;
    if (T.sess.mode === "on") T.db.collection("exams").doc(T.sess.code).collection("att").doc(b.dataset.pok).update({photoOk: ok === null ? firebase.firestore.FieldValue.delete() : false});
    else T.sess.regradeOff(b.dataset.pok, ok === null ? undefined : false); });
  $("s-csv").onclick = () => X.csv([[ar() ? "الاسم" : "Name", ar() ? "المرحلة" : "Stage", ar() ? "الصحيح" : "Correct", ar() ? "من" : "Of", ar() ? "الدرجة" : "Mark", ar() ? "من" : "Out of", ar() ? "العملي" : "Practical", ar() ? "من" : "Of", ar() ? "النظري" : "Theory", ar() ? "من" : "Of", ar() ? "مرات الخروج" : "Exits", ar() ? "ملاحظة" : "Note"],
    ...list.map(r => [r.name, r.stage, r.score ?? "", r.total ?? "", r.mark ?? "", weight, r.sP ?? "", r.nP ?? "", r.sT ?? "", r.nT ?? "", r.exits || 0, r.forced === "exits" ? (ar() ? "سُلّم تلقائياً بسبب الخروج" : "auto-submitted: exits") : r.forced === "time" ? (ar() ? "انتهى الوقت" : "time up") : ""])], `exam-${T.sess.code}.csv`);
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
  const joinUrl = X.BASE + "/exam/#j=" + sid;
  const regrade = () => {
    if (!ex) return; const b = T.banks[ex.bank];
    const ended = ex.status === "ended" || (ex.startAt && Date.now() > ex.startAt.toMillis() + ex.dur * 60000 + 20000);
    const list = atts.map(a => { const r = {...a, answered: Object.values(a.ans || {}).filter(v => v !== "" && v !== null).length, n: (a.ids || []).length || ex.n};
      if (b && a.ids && (a.done || ended)) { const km = {...keyMap(b), ...X.pracKey(ex.prac, sid + ":" + a.uid, a.photoOk)}, g = X.grade(km, a.ids, a.ans || {}), sp = X.gradeSplit(km, a.ids, a.ans || {}); Object.assign(r, sp); r.score = g.ok; r.total = g.n; r.mark = markOf(g.ok, g.n, ex.weight);
        if ((a.score !== g.ok || a.total !== g.n || a.mark !== r.mark) && !T.gradeQ.has(a.uid + g.ok + ":" + a.photoOk)) { T.gradeQ.add(a.uid + g.ok + ":" + a.photoOk); ref.collection("att").doc(a.uid).update({score: g.ok, total: g.n, mark: r.mark, ...sp}).then(() => sendResult(a.uid, sid, ex, {...r, ...sp}).catch(() => {})).catch(() => T.gradeQ.delete(a.uid + g.ok + ":" + a.photoOk)); } }
      r.ans = a.ans; r.seed = sid + ":" + a.uid; return r; }).sort((a, b2) => (a.name || "").localeCompare(b2.name || "", "ar"));
    drawRows(list, ex.weight);
    if (!b) { $("s-msg").hidden = false; $("s-msg").className = "msg err"; $("s-msg").innerHTML = bi("بنك الأسئلة غير موجود على هذا الجهاز، فلا يمكن التصحيح. استورده أولاً.", "The question bank is not on this device, so marking is not possible. Import it first."); }
  };
  T.unsub.push(ref.onSnapshot(d => {
    ex = d.data(); if (!ex) return;
    T.sess.cfg = ex;
    sessHeader(ex, sid, joinUrl, bi("🌐 بالإنترنت · افتح هذه اللوحة على هاتفك من الباركود الصغير", "🌐 Online · open this dashboard on your phone from the small code") + `<span style="display:inline-block;width:64px;vertical-align:middle;margin-inline-start:8px;background:#fff;border-radius:6px">${X.qr(X.BASE + "/exam/teacher.html#s=" + sid, 2)}</span>`);
    ctlOnline(ref, ex); regrade();
  }));
  T.unsub.push(ref.collection("att").onSnapshot(s => { atts = s.docs.map(d => d.data()); regrade(); }));
  const t = setInterval(() => {
    if (!ex || T.sess.code !== sid) return clearInterval(t);
    if (ex.status === "running" && ex.startAt) { const left = (ex.startAt.toMillis() + ex.dur * 60000 - Date.now()) / 1000; $("m-left").textContent = X.fmtTime(left);
      if (left < -20) { ref.update({status: "ended"}).catch(() => {}); } }
    else $("m-left").textContent = ex.status === "ended" ? (ar() ? "انتهى" : "Ended") : "—";
  }, 1000);
  T.unsub.push(() => clearInterval(t));
}
function ctlOnline(ref, ex) {
  const c = $("s-ctl"); $("s-scan-card").hidden = true;
  if (ex.status === "open") c.innerHTML = `<button class="btn big green" id="c-start" type="button">▶️ ${bi("ابدأ الامتحان للجميع", "Start the exam for everyone")}</button><p class="lead">${bi("اطلب من الطلاب مسح الباركود والتسجيل، ثم اضغط ابدأ.", "Ask students to scan and register, then press start.")}</p>`;
  else if (ex.status === "running") c.innerHTML = `<button class="btn blue" id="c-more" type="button">⏱️ ${bi("+5 دقائق", "+5 min")}</button><button class="btn red" id="c-end" type="button">⏹️ ${bi("إنهاء الامتحان الآن", "End the exam now")}</button>`;
  else c.innerHTML = `<p class="msg ok">${bi("انتهى الامتحان. الدرجات في الجدول ويمكن تصديرها.", "The exam has ended. Marks are in the table and can be exported.")}</p>`;
  const s = $("c-start"); if (s) s.onclick = () => ref.update({status: "running", startAt: firebase.firestore.FieldValue.serverTimestamp()});
  const m = $("c-more"); if (m) m.onclick = () => ref.update({dur: firebase.firestore.FieldValue.increment(5)});
  const e = $("c-end"); if (e) e.onclick = () => { if (confirm(ar() ? "إنهاء الامتحان لجميع الطلاب؟" : "End the exam for all students?")) ref.update({status: "ended"}); };
}

// ---------- offline session ----------
let stopScan = () => {};
// a copy of the mark in the student's own results list (examResults/{uid}/r/{sid}); writes wait in the queue while offline
const sendResult = (uid, sid, cfg, r) => {
  const p = T.db.collection("examResults").doc(uid).collection("r").doc(sid).set({sid, title: cfg.title || null, type: cfg.type, weight: cfg.weight, name: r.name || "", score: r.score, total: r.total, mark: r.mark, sP: r.sP ?? null, nP: r.nP ?? null, sT: r.sT ?? null, nT: r.nT ?? null, at: firebase.firestore.FieldValue.serverTimestamp()});
  return navigator.onLine ? p : Promise.resolve();
};
function openOffline(sid) {
  T.unsub.forEach(f => f()); T.unsub = []; stopScan();
  const s = LS.get("exam-offsess-" + sid); if (!s) return;
  const b = T.banks[s.cfg.bank];
  T.sess = {mode: "off", code: sid, cfg: s.cfg};
  const hyb = !!(s.cfg.hyb && !s.cfg.hybOff);
  const cfgQR = {v: 1, h: hyb ? 1 : 0, s: sid, b: s.cfg.bank, k: b ? b.key : "", n: s.cfg.n, m: s.cfg.dur, ty: s.cfg.type, w: s.cfg.weight, x: s.cfg.maxExits, nb: s.cfg.nb ? 1 : 0, r: s.cfg.pr, f: s.cfg.filter, p: s.cfg.prac ? [s.cfg.prac.k, s.cfg.prac.v, s.cfg.prac.r1, s.cfg.prac.r2, s.cfg.prac.tol, s.cfg.prac.photo ? 1 : 0, s.cfg.prac.rand ? 1 : 0] : null};
  const joinUrl = X.BASE + "/exam/#o=" + X.packObj(cfgQR);
  sessHeader(s.cfg, sid, joinUrl, hyb ? bi("🔀 كلاهما · من عنده إنترنت تصل نتيجته إلى الجدول تلقائياً، ومن ليس عنده يعرض لك باركود نتيجته فتمسحه هنا.", "🔀 Both · results from students with internet arrive in the table by themselves; the others show you a code to scan here.") : bi("📴 بدون إنترنت · كل طالب يبدأ وقته حين يضغط «ادخل الامتحان»، وبعد التسليم يعرض لك باركود نتيجته.", "📴 Offline · each student's time starts when they press Enter, and after submitting they show you a result code."));
  $("s-ctl").innerHTML = ""; $("s-scan-card").hidden = false; $("m-left").textContent = "—";
  const cur0 = () => LS.get("exam-offsess-" + sid);
  T.sess.regradeOff = (rkey, ok) => { const cur = cur0(), r = cur.results[rkey]; if (!r) return; r.photoOk = ok; const bank = T.banks[s.cfg.bank]; const ans = r.ans || {};
    const km2 = {...keyMap(bank), ...X.pracKey(s.cfg.prac, r.seed, ok)}, g = X.grade(km2, r.ids || [], ans); Object.assign(r, X.gradeSplit(km2, r.ids || [], ans)); r.score = g.ok; r.total = g.n; r.mark = markOf(g.ok, g.n, s.cfg.weight); LS.set("exam-offsess-" + sid, cur); draw(); };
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
        cur.results[r.nm + "|" + r.d] = {...spo, ans, seed, photoOk: pOk, rkey: r.nm + "|" + r.d, uid: r.u || "", name: r.nm, stage: r.st, exits: r.x, forced: r.f, done: true, ids: r.i, answered: Object.values(ans).filter(v => v !== null && v !== "").length, n: (r.i || []).length, score: g.ok, total: g.n, mark: g.ok == null ? null : markOf(g.ok, g.n, s.cfg.weight)};
        LS.set("exam-offsess-" + sid, cur); draw();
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
    m.innerHTML = bi(`أُرسلت ${ok} نتيجة.` + (noAcc ? ` ${noAcc} طالب بلا حساب في التطبيق لم تُرسل لهم.` : "") + (fail === "permission-denied" ? " بعض الإرسال رُفض: انشر قواعد firestore.rules الجديدة." : fail ? " خطأ: " + esc(fail) : "") + (navigator.onLine ? "" : " لا يوجد إنترنت الآن: ستُرسل تلقائياً عند الاتصال."),
      `Sent ${ok}.` + (noAcc ? ` ${noAcc} without an app account.` : "") + (fail ? " Error: " + esc(fail) : ""));
  };
  T.unsub.push(() => { stopScan(); $("r-box").hidden = true; $("r-stop").hidden = true; $("r-scan").hidden = false; });
}

boot();
})();
