/* Booking a lab board. The teacher opens a round for a class: classes/{cid}/rounds/{rid} {title, boards, open,
   slots: {"0": {s, e}, …}}. A student takes one board in one slot of the round: seats/{slot}_{board} {uid} and
   by/{uid} {k, b}, written in one batch, so neither a board nor a student is ever booked twice (firestore.exam.rules). */
(() => {
const X = window.EXAM, $ = id => document.getElementById(id), bi = X.bi, esc = X.esc, root = $("bk-root");
const ar = () => document.documentElement.dataset.lang !== "en", tx = (a, e) => ar() ? a : e, low = s => String(s || "").trim().toLowerCase();
const card = (h, id) => `<div class="card"${id ? ` id="${id}"` : ""}>${h}</div>`;
if (typeof EXA === "undefined") { root.innerHTML = `<p class="msg err">${bi("تعذّر الاتصال بالخادم. تأكد من الإنترنت ثم أعد فتح الصفحة.", "Could not reach the server. Check the internet, then open the page again.")}</p>`; return; }
const db = EXA.firestore(), FV = firebase.firestore.FieldValue, TS = firebase.firestore.Timestamp, ms = t => t && t.toMillis ? t.toMillis() : 0;
const F = (t, o) => new Intl.DateTimeFormat(ar() ? "ar-IQ" : "en-GB", o).format(new Date(t)), dayT = t => F(t, {weekday: "long", day: "numeric", month: "long"}), hm = t => F(t, {hour: "numeric", minute: "2-digit"});
const span = s => `${hm(s.s)} – ${hm(s.e)}`, when = s => `${dayT(s.s)} · ${span(s)}`;
const slotsOf = r => Object.entries(r.slots || {}).map(([k, v]) => ({k, s: ms(v.s), e: ms(v.e)})).sort((a, b) => a.s - b.s);
const why = e => e && e.code === "permission-denied" ? bi("رفضت قاعدة البيانات العملية. قد تكون قواعد الحجز لم تُنشر بعد.", "The database refused this. The booking rules may not be published yet.") : e && e.code === "unavailable" ? bi("لا يوجد اتصال بالإنترنت.", "No internet connection.") : esc((e && (e.code || e.message)) || e);
let un = []; const stopAll = () => { un.forEach(f => f()); un = []; };

EXA.auth().onAuthStateChanged(async u => {
  stopAll(); $("bk-auth").innerHTML = ""; root.innerHTML = "";
  const su = await X.siteUser;
  if (!u || (su && low(su.email) !== low(u.email))) return X.authBox($("bk-auth"), bi("سجّل الدخول بحسابك في التطبيق لحجز لوحة في المختبر.", "Sign in with your app account to book a lab board."));
  if (!(u.emailVerified || (u.providerData || []).some(p => p.providerId === "google.com"))) { root.innerHTML = card(`<p class="msg err" style="margin:0">${X.gateMsg({why: "verify"})}</p>`); return; }
  const em = low(u.email), own = X.isAdmin(u), staff = own || await db.collection("teachers").doc(em).get().then(d => d.exists).catch(() => false);
  staff ? teacher(em, own) : student(u);
});

// ---------- student ----------
async function student(u) {
  root.innerHTML = card(`<p style="margin:0">${bi("جارٍ التحميل…", "Loading…")}</p>`);
  const R = {}, sel = {}, note = {}; let loaded = 0, need = 0, bad = "", none = false, t = 0;
  const draw = () => { clearTimeout(t); t = setTimeout(paint, 30); };
  try {
    const q = await db.collectionGroup("members").where("uid", "==", u.uid).get(), M = q.docs.filter(d => d.data().status === "approved"); need = M.length; none = !need;
    for (const m of M) { const cr = m.ref.parent.parent, C = (await cr.get()).data() || {};
      un.push(cr.collection("rounds").onSnapshot(s => { let first = !(cr.id in R); const old = R[cr.id] || {}; R[cr.id] = {};
        s.docs.forEach(d => { const o = old[d.id] || {seats: null, by: undefined}; Object.assign(o, {r: d.data(), C, ref: d.ref, cid: cr.id, id: d.id}); R[cr.id][d.id] = o;
          if (!o.on) { o.on = 1; un.push(d.ref.collection("seats").onSnapshot(x => { o.seats = Object.fromEntries(x.docs.map(y => [y.id, y.data().uid])); draw(); }, () => {})); un.push(d.ref.collection("by").doc(u.uid).onSnapshot(x => { o.by = x.exists ? x.data() : null; draw(); }, () => {})); } });
        if (first) loaded++; draw(); }, e => { loaded++; bad = why(e); draw(); })); }
  } catch (e) { bad = why(e); }
  draw(); const iv = setInterval(draw, 60000); un.push(() => clearInterval(iv)); $("lng").addEventListener("click", () => setTimeout(draw));

  function paint() {
    const now = Date.now(), A = Object.values(R).flatMap(o => Object.values(o)).filter(o => o.by !== undefined && o.seats), live = A.filter(o => slotsOf(o.r).some(s => (o.by && o.by.k === s.k ? s.e : s.s) > now) && (o.r.open || o.by)).sort((a, b) => slotsOf(a.r)[0].s - slotsOf(b.r)[0].s);
    if (loaded < need && !bad) return;
    root.innerHTML = (bad ? `<p class="msg err">${bad}</p>` : "") + (live.map(one).join("") || card(`<p style="margin:0">${none ? bi("لست عضواً معتمداً في أي شعبة دراسية بعد. اطلب الانضمام من «صفحتي» برمز الشعبة.", "You are not an approved member of any class yet. Ask to join from My page with the class code.") + ` <a class="btn" href="/exam/me.html">👤 ${bi("صفحتي", "My page")}</a>` : bi("لا يوجد حجز مفتوح لشُعبك الآن. يصلك إشعار عند فتح حجز جديد.", "No booking is open for your classes now. You get a notice when one opens.")}</p>`));
    live.forEach(o => { const c = $("r-" + o.id); if (!c) return;
      c.querySelectorAll("[data-k]").forEach(b => b.onclick = () => { sel[o.id] = b.dataset.k; note[o.id] = ""; paint(); });
      c.querySelectorAll("[data-b]").forEach(b => b.onclick = () => book(o, sel[o.id], +b.dataset.b)); const x = c.querySelector("[data-no]"); if (x) x.onclick = () => cancel(o); });
  }
  function one(o) {
    const now = Date.now(), S = slotsOf(o.r), head = `<h2 style="margin-top:0">🗓️ ${esc(o.r.title)}</h2><p class="lead">${esc([o.C.subjectName, o.C.name, o.C.teacher].filter(Boolean).join(" · "))}</p>`, msg = note[o.id] ? `<p class="msg err">${note[o.id]}</p>` : "";
    if (o.by) { const s = S.find(x => x.k === o.by.k), can = o.r.open && s && s.s > now;
      return card(`${head}<div class="bk-mine"><span style="font-size:40px" aria-hidden="true">✅</span><b>${bi("حُجزت لك اللوحة رقم", "You booked board")} ${esc(o.by.b)}</b>${s ? when(s) : ""}</div>${msg}<div style="text-align:center;margin-top:10px">${can ? `<button class="btn ghost" type="button" data-no>${bi("إلغاء الحجز", "Cancel the booking")}</button>` : `<small>${bi("لا يمكن إلغاء الحجز الآن. راجع أستاذك عند الحاجة.", "It can no longer be cancelled. See your teacher if needed.")}</small>`}</div>`, "r-" + o.id); }
    // level 3 and up book during the first day of a new round; the others from the second day
    const LV = window.SiteNav ? window.SiteNav.myLevel() : {n: 0}, opened = ms(o.r.at), early = opened && now < opened + 864e5 && !(LV.role === "stu" && LV.n >= 3);
    if (early) return card(`${head}<p class="msg" style="margin:0">⏳ ${bi(`الحجز في يومه الأول لطلبة المستوى الثالث «متقدّم» فما فوق، ويُفتح لك ${dayT(opened + 864e5)} الساعة ${hm(opened + 864e5)}. ارفع مستواك لتحجز مبكراً في المرات القادمة.`, `For its first day this booking is open to level 3 (Advanced) and up; it opens for you on ${dayT(opened + 864e5)} at ${hm(opened + 864e5)}. Raise your level to book early next time.`)}</p>`);
    const free = s => o.r.boards - Array.from({length: o.r.boards}, (_, i) => o.seats[s.k + "_" + (i + 1)]).filter(Boolean).length, P = S.filter(s => s.s > now), k = P.some(s => s.k === sel[o.id]) ? sel[o.id] : "", c = P.find(s => s.k === k);
    return card(`${head}<p><b>1. ${bi("اختر الموعد", "Choose the time")}</b></p><div class="bk-s">${P.map(s => { const n = free(s); return `<button type="button" data-k="${esc(s.k)}" aria-pressed="${s.k === k}"${n ? "" : " disabled"}><b>${dayT(s.s)}</b>${span(s)}<br><small>${n ? bi(`اللوحات المتاحة: ${n}`, `Boards free: ${n}`) : bi("اكتمل الحجز", "Full")}</small></button>`; }).join("")}</div>
      ${c ? `<p><b>2. ${bi("اختر رقم اللوحة لتأكيد الحجز", "Choose a board number to confirm")}</b><br><small>${when(c)}</small></p><div class="bk-b">${Array.from({length: o.r.boards}, (_, i) => `<button type="button" data-b="${i + 1}"${o.seats[k + "_" + (i + 1)] ? ` disabled aria-label="${tx("محجوزة", "Taken")} ${i + 1}"` : ` aria-label="${tx("حجز اللوحة", "Book board")} ${i + 1}"`}>${i + 1}</button>`).join("")}</div>` : ""}${msg}`, "r-" + o.id);
  }
  async function book(o, k, b) {
    const w = db.batch(), at = FV.serverTimestamp(); document.querySelectorAll(`#r-${o.id} button`).forEach(x => x.disabled = true);
    w.set(o.ref.collection("seats").doc(k + "_" + b), {uid: u.uid, k, b, at}); w.set(o.ref.collection("by").doc(u.uid), {k, b, at});
    try { await w.commit(); note[o.id] = ""; }
    catch (e) { const [s, r] = await Promise.all([o.ref.collection("seats").doc(k + "_" + b).get().catch(() => null), o.ref.get().catch(() => null)]);
      note[o.id] = s && s.exists && s.data().uid !== u.uid ? bi("حُجزت هذه اللوحة قبل لحظات. اختر لوحة أخرى.", "This board was taken a moment ago. Choose another.") : r && r.exists && !r.data().open ? bi("أغلق الأستاذ هذا الحجز.", "The teacher has closed this booking.") : why(e); }
    draw();
  }
  async function cancel(o) {
    if (!confirm(tx("إلغاء حجزك؟ قد يحجز طالب آخر هذه اللوحة.", "Cancel your booking? Another student may take this board."))) return;
    const w = db.batch(); w.delete(o.ref.collection("seats").doc(o.by.k + "_" + o.by.b)); w.delete(o.ref.collection("by").doc(u.uid));
    try { await w.commit(); note[o.id] = ""; sel[o.id] = ""; } catch (e) { note[o.id] = why(e); } draw();
  }
}

// ---------- teacher ----------
async function teacher(em, own) {
  const T = {cls: [], cid: "", mem: [], R: {}, open: "", names: {}}; let add = [];
  root.innerHTML = card(`<div class="row"><label>${bi("🏫 الشعبة الدراسية", "🏫 Class section")}<select id="bk-cls"></select></label><button class="btn" id="bk-new" type="button">➕ ${bi("فتح حجز جديد", "Open a new booking")}</button></div><p class="msg err" id="bk-err" hidden></p>`, "bk-top") + `<div class="card noprint" id="bk-form" hidden></div><div id="bk-list"></div>`;
  const fail = e => { $("bk-err").hidden = false; $("bk-err").innerHTML = why(e); };
  try { T.cls = (await (own ? db.collection("classes") : db.collection("classes").where("ownerEmail", "==", em)).get()).docs.map(d => ({id: d.id, ...d.data()})); } catch (e) { return fail(e); }
  if (!T.cls.length) { root.innerHTML = card(`<p style="margin-top:0">${bi("لا توجد شُعب دراسية لديك بعد. أنشئ الشعبة أولاً، ثم اقبل طلبتها.", "You have no class sections yet. Create one first, then accept its students.")}</p><a class="btn" href="/exam/teacher.html#tab=mine">🏫 ${bi("المقررات الدراسية والشُّعب", "Courses and class sections")}</a>`); return; }
  $("bk-cls").innerHTML = T.cls.map(c => `<option value="${esc(c.id)}">${esc([c.subjectName, c.name, c.ownerEmail === em ? "" : c.teacher].filter(Boolean).join(" · "))}</option>`).join("");
  let was = new URLSearchParams(location.hash.slice(1)).get("class") || ""; try { was = was || localStorage.getItem("at-cls") || ""; } catch (e) {} if (T.cls.some(c => c.id === was)) $("bk-cls").value = was;
  const cr = () => db.collection("classes").doc(T.cid); let t = 0; const draw = () => { clearTimeout(t); t = setTimeout(paint, 40); };
  $("bk-cls").onchange = () => pick($("bk-cls").value); $("bk-new").onclick = form; $("lng").addEventListener("click", () => setTimeout(draw)); pick($("bk-cls").value);

  function pick(cid) {
    stopAll(); Object.assign(T, {cid, mem: [], R: {}, open: "", ready: false}); $("bk-form").hidden = $("bk-err").hidden = true; $("bk-list").innerHTML = card(bi("جارٍ التحميل…", "Loading…")); try { localStorage.setItem("at-cls", cid); } catch (e) {}
    un.push(cr().collection("members").where("status", "==", "approved").onSnapshot(async q => { const M = q.docs.map(d => ({uid: d.id, ...d.data()}));
      await Promise.all(M.map(async m => { if (!(m.uid in T.names)) T.names[m.uid] = await db.collection("profiles").doc(m.uid).get().then(d => (d.exists && d.data().name) || "").catch(() => ""); }));
      if (T.cid !== cid) return; T.mem = M.map(m => ({...m, name: T.names[m.uid] || m.name || m.email})).sort((a, b) => a.name.localeCompare(b.name, "ar")); draw(); }, fail));
    un.push(cr().collection("rounds").onSnapshot(q => { if (T.cid !== cid) return; T.ready = true; const old = T.R; T.R = {};
      q.docs.forEach(d => { const o = old[d.id] || {seats: {}}; o.r = d.data(); o.ref = d.ref; o.id = d.id; T.R[d.id] = o; if (!o.on) { o.on = 1; un.push(d.ref.collection("seats").onSnapshot(s => { o.seats = Object.fromEntries(s.docs.map(x => [x.id, x.data().uid])); draw(); }, fail)); } }); draw(); }, e => { $("bk-list").innerHTML = ""; fail(e); }));
  }
  function form() {
    const f = $("bk-form"), d = new Date(Date.now() + 864e5), iso = new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); add = []; f.hidden = false;
    f.innerHTML = `<h2 style="margin-top:0">➕ ${bi("فتح حجز جديد", "Open a new booking")}</h2><div class="row"><label>${bi("عنوان الحجز", "Title")}<input type="text" id="bf-t" maxlength="120" placeholder="${esc(tx("مثال: تعويض التجربة 3", "e.g. Make-up of experiment 3"))}"></label><label>${bi("عدد اللوحات في كل موعد", "Boards in each time slot")}<input type="number" id="bf-b" min="1" max="30" value="10"></label></div>
      <p style="margin:14px 0 4px"><b>${bi("المواعيد", "Time slots")}</b></p><div class="row"><label>${bi("التاريخ", "Date")}<input type="date" id="bf-d" value="${iso}"></label><label>${bi("بداية أول موعد", "First slot starts")}<input type="time" id="bf-s" value="09:00"></label><label>${bi("مدة الموعد (دقيقة)", "Slot length (minutes)")}<input type="number" id="bf-m" min="10" max="300" step="5" value="60"></label><label>${bi("عدد المواعيد المتتالية", "Consecutive slots")}<input type="number" id="bf-n" min="1" max="12" value="3"></label></div>
      <button class="btn ghost" id="bf-a" type="button" style="margin-top:10px">🗓️ ${bi("إضافة هذه المواعيد إلى القائمة", "Add these slots to the list")}</button><div class="bk-l" id="bf-l"></div><p id="bf-c"></p>
      <div class="row"><button class="btn green" id="bf-go" type="button">${bi("فتح الحجز للطلبة", "Open for the students")}</button><button class="btn ghost" id="bf-no" type="button">${bi("إلغاء", "Cancel")}</button></div><p class="msg err" id="bf-e" hidden></p>`;
    const er = h => { $("bf-e").hidden = !h; $("bf-e").innerHTML = h || ""; }, nb = () => { const v = +$("bf-b").value; return Number.isInteger(v) && v >= 1 && v <= 30 ? v : 0; };
    const list = () => { add.sort((a, b) => a.s - b.s); $("bf-l").innerHTML = add.map((s, i) => `<span>${when(s)}<button class="bk-x" type="button" data-i="${i}" aria-label="${esc(tx("حذف الموعد", "Remove the slot"))}">✕</button></span>`).join(""); $("bf-l").querySelectorAll("[data-i]").forEach(b => b.onclick = () => { add.splice(+b.dataset.i, 1); list(); });
      const n = add.length * nb(); $("bf-c").innerHTML = add.length ? bi(`المجموع: ${n} مكاناً، وعدد طلبة الشعبة ${T.mem.length}.`, `Total: ${n} places for ${T.mem.length} students.`) + (n < T.mem.length ? ` <b>⚠️ ${bi("الأماكن أقل من عدد الطلبة.", "Fewer places than students.")}</b>` : "") : ""; };
    const put = () => { er(); const s0 = new Date(`${$("bf-d").value}T${$("bf-s").value}:00`).getTime(), m = +$("bf-m").value, n = +$("bf-n").value; if (!s0) return er(bi("حدّد التاريخ ووقت البداية.", "Set the date and the start time.")), false; if (!(m >= 10 && m <= 300) || !(n >= 1 && n <= 12)) return er(bi("مدة الموعد من 10 إلى 300 دقيقة، وعدد المواعيد من 1 إلى 12.", "Slots last 10 to 300 minutes, 1 to 12 of them.")), false;
      if (s0 <= Date.now()) return er(bi("هذا الوقت مضى. اختر وقتاً قادماً.", "This time has passed. Choose a coming one.")), false;
      const N = Array.from({length: n}, (_, i) => ({s: s0 + i * m * 60000, e: s0 + (i + 1) * m * 60000})); if (N.some(a => add.some(b => a.s < b.e && b.s < a.e))) return er(bi("يتداخل أحد هذه المواعيد مع موعد في القائمة.", "One of these overlaps a slot already in the list.")), false; if (add.length + n > 40) return er(bi("الحد الأعلى 40 موعداً.", "At most 40 slots.")), false; add.push(...N); list(); return true; };
    $("bf-a").onclick = put; $("bf-b").oninput = list; $("bf-no").onclick = () => f.hidden = true; f.scrollIntoView({behavior: "smooth", block: "start"});
    $("bf-go").onclick = async () => { er(); const title = $("bf-t").value.trim(), boards = nb(); if (!title) return er(bi("اكتب عنوان الحجز.", "Write a title.")); if (!boards) return er(bi("عدد اللوحات من 1 إلى 30.", "Boards: 1 to 30.")); if (!add.length && !put()) return;
      $("bf-go").disabled = true; try { const r = cr().collection("rounds").doc(); await r.set({title, boards, open: true, ownerEmail: em, at: FV.serverTimestamp(), slots: Object.fromEntries(add.map((s, i) => [String(i), {s: TS.fromMillis(s.s), e: TS.fromMillis(s.e)}]))}); T.open = r.id; f.hidden = true; draw(); } catch (e) { er(why(e)); $("bf-go").disabled = false; } };
  }
  const nameOf = uid => (T.mem.find(m => m.uid === uid) || {}).name || tx("طالب خارج الشعبة", "No longer in the class");
  function paint() {
    if (!T.ready) return; const now = Date.now(), A = Object.values(T.R).sort((a, b) => ms(b.r.at) - ms(a.r.at));
    $("bk-list").innerHTML = A.map(o => { const S = slotsOf(o.r), past = S.every(s => s.e < now), n = Object.keys(o.seats).length, all = S.length * o.r.boards, op = T.open === o.id;
      const got = new Set(Object.values(o.seats)), rest = T.mem.filter(m => !got.has(m.uid));
      return card(`<div class="row" style="align-items:center;justify-content:space-between"><h2 style="margin:0;border:0">${past ? "🏁" : o.r.open ? "🟢" : "🔒"} ${esc(o.r.title)}</h2><button class="btn ghost noprint" type="button" data-op="${esc(o.id)}" aria-expanded="${op}">${op ? bi("إخفاء التفاصيل", "Hide details") : bi("عرض التفاصيل", "Show details")}</button></div>
        <p>${past ? bi("انتهت المواعيد", "Finished") : o.r.open ? bi("الحجز مفتوح", "Open") : bi("الحجز مغلق", "Closed")} · ${bi(`المحجوز ${n} من ${all}`, `${n} of ${all} booked`)} · ${bi(`لم يحجز ${rest.length} من ${T.mem.length}`, `${rest.length} of ${T.mem.length} have not booked`)}</p>
        ${op ? `<div class="row noprint">${past ? "" : `<button class="btn ${o.r.open ? "red" : "blue"}" type="button" data-tg="${esc(o.id)}">${o.r.open ? "🔒 " + bi("إغلاق الحجز", "Close the booking") : "🔓 " + bi("إعادة فتح الحجز", "Reopen")}</button>`}<button class="btn ghost" type="button" data-pr>🖨️ ${bi("طباعة الجدول", "Print")}</button><button class="btn ghost" type="button" data-csv="${esc(o.id)}">⬇️ ${bi("تصدير إلى Excel", "Export to Excel")}</button><button class="btn ghost" type="button" data-del="${esc(o.id)}">🗑️ ${bi("حذف الحجز", "Delete")}</button></div>
        ${S.map(s => { const B = Array.from({length: o.r.boards}, (_, i) => [i + 1, o.seats[s.k + "_" + (i + 1)]]).filter(b => b[1]); return `<h3>${when(s)} <small>(${B.length}/${o.r.boards})</small></h3>${B.length ? `<div class="bk-w"><table class="bk-t"><tr><th>${bi("اللوحة", "Board")}</th><th>${bi("الطالب", "Student")}</th><th class="noprint"></th></tr>${B.map(([b, id]) => `<tr><td><b>${b}</b></td><td>${esc(nameOf(id))}</td><td class="noprint"><button class="bk-x" type="button" data-rm="${esc(o.id)}|${esc(s.k)}|${b}|${esc(id)}" aria-label="${esc(tx("إلغاء حجز", "Cancel booking of"))} ${esc(nameOf(id))}">✕</button></td></tr>`).join("")}</table></div>` : `<p style="opacity:.75">${bi("لا حجوزات في هذا الموعد.", "No bookings in this slot.")}</p>`}`; }).join("")}
        ${rest.length && !past ? `<details class="noprint"><summary>${bi("الطلبة الذين لم يحجزوا", "Students who have not booked")} (${rest.length})</summary><p>${rest.map(m => esc(m.name)).join("<br>")}</p></details>` : ""}` : ""}`); }).join("") || card(`<p style="margin:0">${bi("لا توجد حجوزات لهذه الشعبة بعد. اضغط «فتح حجز جديد» وحدّد المواعيد وعدد اللوحات.", "No bookings for this class yet. Press Open a new booking and set the slots and boards.")}</p>`);
    const L = $("bk-list"), on = (q, f) => L.querySelectorAll(q).forEach(b => b.onclick = () => f(b));
    on("[data-op]", b => { T.open = T.open === b.dataset.op ? "" : b.dataset.op; paint(); }); on("[data-pr]", () => print()); on("[data-tg]", b => { const o = T.R[b.dataset.tg]; o.ref.update({open: !o.r.open}).catch(fail); });
    on("[data-rm]", b => { const [r, k, n, id] = b.dataset.rm.split("|"); if (!confirm(tx(`إلغاء حجز ${nameOf(id)}؟`, `Cancel the booking of ${nameOf(id)}?`))) return; const w = db.batch(), ref = T.R[r].ref; w.delete(ref.collection("seats").doc(k + "_" + n)); w.delete(ref.collection("by").doc(id)); w.commit().catch(fail); });
    on("[data-csv]", b => { const o = T.R[b.dataset.csv]; X.csv([[tx("التاريخ", "Date"), tx("الوقت", "Time"), tx("اللوحة", "Board"), tx("الطالب", "Student"), tx("البريد", "Email")], ...slotsOf(o.r).flatMap(s => Array.from({length: o.r.boards}, (_, i) => o.seats[s.k + "_" + (i + 1)] ? [dayT(s.s), span(s), i + 1, nameOf(o.seats[s.k + "_" + (i + 1)]), (T.mem.find(m => m.uid === o.seats[s.k + "_" + (i + 1)]) || {}).email || ""] : null).filter(Boolean))], "lab-booking.csv"); });
    on("[data-del]", async b => { const o = T.R[b.dataset.del], n = Object.keys(o.seats).length; if (!confirm(tx(`حذف «${o.r.title}» وحجوزاته (${n}) نهائياً؟ لا يمكن التراجع.`, `Delete "${o.r.title}" and its ${n} bookings for good? This cannot be undone.`))) return;
      try { if (o.r.open) await o.ref.update({open: false}); for (const c of ["seats", "by"]) { const q = await o.ref.collection(c).get(); for (const d of q.docs) await d.ref.delete(); } await o.ref.delete(); } catch (e) { fail(e); } });
  }
}
})();
