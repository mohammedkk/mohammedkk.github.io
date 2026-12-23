/* Securing the student's phone in an exam.
   Student: GUARD.student(C) — the "secure your phone" step before the start (exam.lk: 1 guidance, 2 the teacher approves each
   phone), split-screen detection, the student's name across the paper, and a log of what the device did (att.ev).
   Teacher: GUARD.teacher — the phone's state, approval and log in the live table.
   att.ph "ios:<device>" is sent by the student when the phone is ready; att.lk "<device>" is written by the teacher only and,
   with lk 2, opens the questions (firestore.exam.rules). A page cannot see whether a phone is really locked: hence the teacher.
   att.ev: ["<epoch s>|<kind>|<value>", …], only ever added to. The log is evidence; only exits count toward the limit. */
(() => {
const X = window.EXAM, bi = X.bi, esc = X.esc, ar = () => document.documentElement.dataset.lang !== "en", tx = (a, e) => ar() ? a : e;
const OS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.platform || "") && navigator.maxTouchPoints > 1) ? "ios" : /Android/i.test(navigator.userAgent) ? "android" : "pc";
const OSN = {ios: ["آيفون أو آيباد", "iPhone or iPad"], android: ["أندرويد", "Android"], pc: ["حاسبة", "Computer"]};
const li = a => `<ol style="text-align:start;line-height:1.9;margin:8px 0;padding-inline-start:22px">${a.map(x => `<li>${bi(x[0], x[1])}</li>`).join("")}</ol>`;
const steps = (os, two) => li(os === "ios" ? [
    ["افتح الإعدادات ← تسهيلات الاستخدام (أو إمكانية الوصول) ← الوصول الموجّه، وفعّله.", "Open Settings → Accessibility → Guided Access and turn it on."],
    ["ارجع إلى هذه الصفحة، واضغط الزر الجانبي ثلاث مرات متتالية (زر الشاشة الرئيسية في الأجهزة القديمة).", "Come back to this page and triple-click the side button (the Home button on older phones)."],
    two ? ["سلّم الهاتف للأستاذ ليضع الرمز بنفسه ويضغط «ابدأ». لا تضع الرمز أنت.", "Hand the phone to the teacher, who sets the passcode and taps Start. Do not set it yourself."] : ["اضغط «ابدأ»، وضع رمزاً إن طُلب منك.", "Tap Start and set a passcode if asked."]]
  : os === "android" ? [
    ["فعّل وضع «عدم الإزعاج» حتى لا تظهر المكالمات والإشعارات فوق الامتحان.", "Turn on Do Not Disturb so calls and notifications do not cover the exam."],
    ["ابحث في الإعدادات عن «تثبيت» (تثبيت التطبيق أو الشاشة أو النوافذ)، وفعّله مع خيار طلب الرمز قبل إلغاء التثبيت.", "Search Settings for “pin” (app, screen or window pinning); turn it on, with the option to ask for the PIN before unpinning."],
    ["افتح قائمة التطبيقات الأخيرة، واضغط أيقونة المتصفح أو التطبيق أعلى هذه الصفحة، ثم اختر «تثبيت».", "Open recent apps, tap the browser's or app's icon above this page, then choose Pin."]]
  : [["أغلق كل البرامج والنوافذ الأخرى.", "Close every other program and window."], ["كبّر المتصفح إلى كامل الشاشة، وافصل أي شاشة ثانية.", "Maximise the browser and unplug any second screen."]]);

// ---------- student ----------
function student(C) {
  const {S} = C, $ = id => document.getElementById(id), dev = C.dev, os = OS();
  let att = null, evOff = false, base = 0, mark = null, cover = null, watch = 0, since = 0, outAt = 0, blurAt = 0, on = false, sentPh = false, told = "";
  const level = () => S.mode === "on" ? +(S.ex && S.ex.lk) || 0 : Math.min(1, +(S.ex && S.ex.lk) || 0), ref = () => S.db.collection("exams").doc(S.sid).collection("att").doc(S.user.uid);
  const approved = () => level() < 2 || !!(att && att.lk && (att.lk === "any" || att.lk === dev));
  // the log never stands in the way: if the database refuses it once (rules not published yet), it stops trying
  const ev = (k, v) => { if (S.mode !== "on" || evOff || S.done) return; const s = `${Math.round(Date.now() / 1000)}|${k}|${String(v ?? "").slice(0, 24)}`; ref().update({ev: firebase.firestore.FieldValue.arrayUnion(s)}).catch(e => { if (e && e.code === "permission-denied") evOff = true; }); };

  // the window against the device's screen; while a keyboard is open the window may shrink, so that moment is not judged
  const area = () => (window.outerWidth || innerWidth) * (window.outerHeight || innerHeight);
  const typing = () => { try { let e = document.activeElement; if (e && e.tagName === "IFRAME") e = e.contentDocument && e.contentDocument.activeElement; return !!e && /^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName) && !/^(radio|checkbox|button|range)$/.test(e.type || ""); } catch (x) { return false; } };
  const halved = full => os !== "pc" && full > 0 && area() / full < .72;

  // before the start
  function room(cb) {
    const draw = () => { const el = $("w-lock"), n = level(); if (!n) { el.hidden = true; return; } el.hidden = false;
      const ok = n === 2 && approved(), wait = n === 2 && !ok && sentPh, sig = [n, ok, sentPh, ar()].join(); if (sig === told) return; told = sig;
      el.innerHTML = ok ? `<p class="msg ok" style="margin:0">🔒 ${bi("اعتمد الأستاذ هاتفك. لا تخرج من هذه الصفحة.", "The teacher approved your phone. Do not leave this page.")}</p>`
        : `<h3>🔒 ${bi("تأمين الهاتف قبل الامتحان", "Secure your phone before the exam")}</h3><p style="margin:0">${n === 2 ? bi("لا يبدأ امتحانك قبل أن يعتمد الأستاذ هاتفك.", "Your exam does not start until the teacher approves your phone.") : bi("يقلل هذا الإجراء احتمال تسجيل خروج عليك بالخطأ.", "This makes an accidental exit less likely.")}</p>${steps(os, n === 2)}${wait ? `<p class="msg" role="status"><span class="pulse"></span>${bi("أُبلغ الأستاذ. أبقِ الهاتف على هذه الصفحة حتى يعتمده.", "The teacher has been told. Keep the phone on this page until it is approved.")}</p>` : sentPh ? `<p class="msg ok">✅ ${bi("هاتفك جاهز.", "Your phone is ready.")}</p>` : `<button class="btn" type="button" id="w-lkb">${bi("أكملت التأمين", "My phone is secured")}</button>`}`;
      const b = $("w-lkb"); if (b) b.onclick = () => { sentPh = true; if (S.mode === "on") ref().update({ph: os + ":" + dev}).catch(() => {}); draw(); }; };
    draw(); $("lng").addEventListener("click", () => setTimeout(draw));
    if (S.mode === "on") S.unsub.push(ref().onSnapshot(d => { att = d.data() || null; if (att && att.ph === os + ":" + dev) sentPh = true; draw(); cb(); }, () => {}));
  }
  // may the paper open now? A split screen is refused, but never for good: a phone that reports its screen wrongly may go on
  function mayStart() {
    if (!approved()) return false; if (S.splitOk || !halved(screen.width * screen.height) || typing()) return true;
    const el = $("w-split"); el.hidden = false; el.innerHTML = `<p class="msg err">${bi("تبدو الشاشة مقسومة أو الصفحة في نافذة صغيرة. أغلق التطبيق الآخر، واجعل الصفحة بملء الشاشة، ثم اضغط زر الدخول من جديد.", "The screen looks split, or the page is in a small window. Close the other app, make the page fill the screen, then press Enter again.")}</p><button class="btn ghost" type="button" id="w-splitno">${bi("شاشتي غير مقسومة، متابعة", "My screen is not split, continue")}</button>`;
    $("w-splitno").onclick = () => { S.splitOk = 1; el.hidden = true; }; return false;
  }

  // during the exam
  function start() {
    if (on) return; on = true; ev("start", dev + (S.splitOk ? ":w" : "")); base = 0; setTimeout(() => { base = area(); }, 2500);
    mark = document.createElement("div"); mark.className = "xmark"; mark.setAttribute("aria-hidden", "true"); const d = new Date(), t = esc(`${S.name} · ${d.getDate()}/${d.getMonth() + 1} · ${dev.slice(-4)}`);
    mark.style.backgroundImage = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="340" height="190"><text x="170" y="100" text-anchor="middle" transform="rotate(-24 170 95)" font-family="sans-serif" font-size="17" fill="#7f7f7f">${t}</text></svg>`)}")`; document.body.appendChild(mark);
    watch = setInterval(look, 700);
    document.addEventListener("visibilitychange", vis); addEventListener("blur", bl); addEventListener("focus", fo); addEventListener("offline", off);
  }
  const off = () => { const t = Date.now(); addEventListener("online", () => ev("net", Math.round((Date.now() - t) / 1000)), {once: true}); };
  const vis = () => { if (S.done) return; if (document.hidden) { outAt = Date.now(); ev("out"); } else if (outAt) { ev("back", Math.round((Date.now() - outAt) / 1000)); outAt = 0; } };
  const bl = () => { if (!C.quiet()) blurAt = Date.now(); }, fo = () => { const s = blurAt ? (Date.now() - blurAt) / 1000 : 0; blurAt = 0; if (s >= .8 && !outAt && !document.hidden) ev("blur", Math.round(s)); };
  function look() {
    if (S.done || document.hidden || !base) return; const h = halved(base) && !typing();
    if (!h) { if (area() > base) base = area(); if (since && cover) { ev("full", Math.round((Date.now() - since) / 1000)); cover.remove(); cover = null; } since = 0; return; }
    if (!since) { since = Date.now(); return; }
    const s = Date.now() - since; if (s < 1400) return;
    if (!cover) { ev("split"); cover = document.createElement("div"); cover.className = "warn solid"; cover.setAttribute("role", "alert"); cover.innerHTML = `<h2>⚠️ ${bi("الشاشة مقسومة", "The screen is split")}</h2><p>${bi("أغلق التطبيق الآخر وأعد الامتحان إلى ملء الشاشة. الأسئلة محجوبة حتى ذلك، والوقت مستمر.", "Close the other app and let the exam fill the screen. The questions stay covered until then; the clock is running.")}</p><button class="btn big" type="button" hidden>${bi("شاشتي غير مقسومة، متابعة", "My screen is not split, continue")}</button>`;
      document.body.appendChild(cover); cover.querySelector("button").onclick = () => { ev("splitno"); base = area(); since = 0; cover.remove(); cover = null; }; }
    if (s > 4000 && !cover.dataset.n) { cover.dataset.n = 1; C.exit(); } if (s > 12000) cover.querySelector("button").hidden = false;
  }
  function stop() { if (!on) return; on = false; clearInterval(watch); if (mark) mark.remove(); if (cover) cover.remove(); mark = cover = null; document.removeEventListener("visibilitychange", vis); removeEventListener("blur", bl); removeEventListener("focus", fo); removeEventListener("offline", off); }
  const doneNote = () => { if (!level() || os === "pc" || $("d-lock")) return; const p = document.createElement("p"); p.id = "d-lock"; p.className = "msg"; p.innerHTML = "🔓 " + (os === "ios" ? (level() === 2 ? bi("راجع الأستاذ ليدخل الرمز وينهي الوصول الموجّه قبل مغادرة القاعة.", "See the teacher to enter the passcode and end Guided Access before you leave.") : bi("لإنهاء الوصول الموجّه: اضغط الزر الجانبي ثلاث مرات وأدخل الرمز.", "To end Guided Access: triple-click the side button and enter the passcode.")) : bi("يمكنك الآن إلغاء تثبيت الشاشة وإيقاف وضع عدم الإزعاج.", "You can now unpin the screen and turn Do Not Disturb off.")); $("d-why").after(p); };
  return {room, approved, mayStart, start, stop, ev, doneNote};
}

// ---------- teacher ----------
const parse = a => (Array.isArray(a) ? a : []).map(s => { const [t, k, v] = String(s).split("|"); return {t: +t * 1000, k, v: v || ""}; }).filter(e => e.t).sort((a, b) => a.t - b.t);
const hm = t => new Intl.DateTimeFormat(ar() ? "ar-IQ" : "en-GB", {hour: "numeric", minute: "2-digit", second: "2-digit"}).format(new Date(t)), secs = v => +v >= 60 ? tx(`${Math.floor(v / 60)} د ${v % 60} ث`, `${Math.floor(v / 60)} min ${v % 60} s`) : tx(`${v} ث`, `${v} s`);
const say = e => ({start: [`بدأ الامتحان أو أعاد فتحه، والجهاز ${e.v.slice(0, 4)}`, `Started or reopened the exam on device ${e.v.slice(0, 4)}`], out: ["غادر صفحة الامتحان", "Left the exam page"], back: [`عاد بعد ${secs(e.v)}`, `Came back after ${secs(e.v)}`],
  split: ["قسّم الشاشة أو صغّر النافذة", "Split the screen or shrank the window"], full: [`أعاد ملء الشاشة بعد ${secs(e.v)}`, `Filled the screen again after ${secs(e.v)}`], splitno: ["أفاد بأن شاشته غير مقسومة وتابع", "Said the screen is not split and continued"],
  blur: [`انتقل التركيز إلى نافذة أخرى ${secs(e.v)} (قد يكون إشعاراً)`, `Another window had the focus for ${secs(e.v)} (may be a notification)`], net: [`انقطع الإنترنت ${secs(e.v)}`, `No internet for ${secs(e.v)}`]}[e.k] || [e.k, e.k]);
const devs = r => [...new Set(parse(r.ev).filter(e => e.k === "start").map(e => e.v.split(":")[0]).concat(r.ph ? [r.ph.split(":")[1]] : []))].filter(Boolean);
const teacher = {
  // under the name: the phone waiting for approval, out of the exam now, or a device shared with another student
  tags(r, list, lk) {
    const E = parse(r.ev), last = E.filter(e => e.k === "out" || e.k === "back" || e.k === "start").pop(), D = devs(r), other = list.filter(x => x !== r && devs(x).some(d => D.includes(d))), [o, d] = (r.ph || "").split(":"), ok = r.lk && (r.lk === "any" || !d || r.lk === d);
    let h = ""; if (r.done) h = ""; else {
      if (lk === 2) h += ok ? `<br><span class="tag done">🔒 ${bi("هاتف معتمد", "Phone approved")}</span>` : `<br><span class="tag wait">${r.ph ? bi(`جاهز للاعتماد: ${(OSN[o] || OSN.pc)[0]}`, `Ready to approve: ${(OSN[o] || OSN.pc)[1]}`) : bi("لم يؤمّن هاتفه بعد", "Phone not secured yet")}</span><br><button class="btn green" type="button" data-lk="${esc(r.uid)}" data-dv="${esc(d || "any")}" style="min-height:40px;padding:4px 12px;margin-top:4px">🔒 ${bi("اعتماد الهاتف", "Approve the phone")}</button>`;
      else if (lk === 1 && r.ph) h += `<br><small>🔒 ${bi("أكّد تأمين هاتفه", "Says the phone is secured")}</small>`;
      if (last && last.k === "out") h += `<br><span class="tag bad">${bi(`خارج الامتحان منذ ${hm(last.t)}`, `Out of the exam since ${hm(last.t)}`)}</span>`; }
    if (D.length > 1) h += `<br><span class="tag bad">${bi(`فُتح من ${D.length === 2 ? "جهازين" : D.length + " أجهزة"}`, `Opened on ${D.length} devices`)}</span>`;
    if (other.length) h += `<br><span class="tag bad">${bi("الجهاز نفسه مع: ", "Same device as: ")}${esc(other.map(x => x.name).join(tx("، ", ", ")))}</span>`;
    return h; },
  logBtn: r => { const n = parse(r.ev).length; return n ? `<br><button class="btn ghost" type="button" data-ev="${esc(r.uid)}" style="min-height:34px;padding:3px 10px;margin-top:4px">📋 ${bi("سجل الجهاز", "Device log")} (${n})</button>` : ""; },
  text: r => parse(r.ev).filter(e => e.k !== "start").map(e => `${hm(e.t)} ${say(e)[ar() ? 0 : 1]}`).join(" | "),
  bind(box, list, ref) {
    box.querySelectorAll("[data-lk]").forEach(b => b.onclick = () => { b.disabled = true; ref.collection("att").doc(b.dataset.lk).update({lk: b.dataset.dv}).catch(e => { alert(e.code || e); b.disabled = false; }); });
    box.querySelectorAll("[data-ev]").forEach(b => b.onclick = () => { const r = list.find(x => x.uid === b.dataset.ev); if (!r) return; const d = document.createElement("dialog"); d.className = "evd";
      d.innerHTML = `<h3 style="margin-top:0">📋 ${bi("سجل الجهاز", "Device log")}: ${esc(r.name)}</h3><p>${bi("يساعدك السجل على التحقق، ولا يكفي وحده لإثبات الغش. التوقيت من ساعة جهاز الطالب.", "The log helps you check; on its own it does not prove cheating. Times come from the student's device.")}</p><div class="tblw"><table class="tbl"><tbody>${parse(r.ev).map(e => `<tr><td style="white-space:nowrap">${hm(e.t)}</td><td>${bi(...say(e).map(esc))}</td></tr>`).join("")}</tbody></table></div><button class="btn" type="button" style="margin-top:12px">${bi("إغلاق", "Close")}</button>`;
      document.body.appendChild(d); d.querySelector("button").onclick = () => d.close(); d.onclose = () => d.remove(); d.showModal(); }); },
  // how many phones still wait, above the table
  note(list, lk) { const W = list.filter(r => !r.done && !r.ids && !(r.lk && (r.lk === "any" || !r.ph || r.lk === r.ph.split(":")[1]))); return lk !== 2 || !W.length ? "" : `🔒 ${bi(`هواتف لم تُعتمد بعد: ${W.length}، منها جاهزة للاعتماد: ${W.filter(r => r.ph).length}. في الآيفون ضع رمز الوصول الموجّه بنفسك، ثم اضغط «اعتماد الهاتف».`, `Phones not approved yet: ${W.length}, ready: ${W.filter(r => r.ph).length}. On an iPhone set the Guided Access passcode yourself, then press Approve.`)}`; }
};
window.GUARD = {student, teacher, LV: [["بلا تأمين", "None"], ["إرشادات للطالب", "Guidance for the student"], ["باعتماد الأستاذ لكل هاتف", "Teacher approves each phone"]]};
})();
