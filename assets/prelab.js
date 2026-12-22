/* Preparation task before a lab lecture: /vlab/fund/ or /vlab/del003/ ?e=e05&task=<class>.<lecture>.<lab>.<experiment>
   The simulators announce every recorded reading ("lab-rec": is the wiring complete, does it match theory) and every use
   of auto-wiring or the guide ("lab-help"). A part counts once the student has wired it alone and recorded a right
   reading (a whole truth table for the digital trainer); all parts done → classes/{c}/lectures/{l}/prep/{uid}. */
(() => {
"use strict";
const m = (new URLSearchParams(location.search).get("task") || "").match(/^([\w-]{4,40})\.([\w-]{4,40})\.(fund|dig)\.(\d{1,2})$/); if (!m) return;
const [, cid, lid, lab, no] = m, bi = (a, e) => `<span lang="ar">${a}</span><span lang="en">${e}</span>`, esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));
const K = `mhk-prep:${cid}.${lid}.${lab}_${no}`, ls = {get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }};
let parts = [], done = {}, helped = false, combos = {}, box, note = "", sent = "", who = "";
const mail = () => { try { const u = firebase.auth().currentUser; return u ? String(u.email || "").toLowerCase() : ""; } catch (e) { return ""; } };
const save = () => ls.set(K, {done, by: who, all: parts.length > 0 && parts.every(p => done[p.id])});
const LAB = () => lab === "fund" ? window.FLAB : window.DLAB, sel = () => document.getElementById(lab === "fund" ? "fexp" : "dexp");
function start() {
  const L = LAB(), s = sel(), h = document.querySelector("h1"); if (!L || !s || !h || !s.options.length) return setTimeout(start, 200);
  const pre = "e" + String(no).padStart(2, "0"); parts = L.EXPS.filter(x => x.id.startsWith(pre)); if (!parts.length) return;
  const st = document.createElement("style"); st.textContent = `#prelab{border:2px solid #b8571f;border-radius:14px;padding:14px 16px;margin:12px 0;line-height:1.8}#prelab h2{margin:0 0 4px;font-size:20px;border:0;padding:0}#prelab ul{list-style:none;margin:8px 0;padding:0}#prelab li{margin:4px 0}#prelab button{font:inherit;min-height:44px;padding:6px 14px;border-radius:10px;border:1.5px solid rgba(127,127,127,.5);background:transparent;color:inherit;cursor:pointer;text-align:start}#prelab button[aria-current=true]{border-color:#b8571f;font-weight:700}#prelab .n{font-weight:700}`;
  document.head.appendChild(st); box = document.createElement("section"); box.id = "prelab"; box.setAttribute("aria-live", "polite"); h.after(box);
  // begin from an empty bench: cords left from an earlier visit may have been placed by auto-wiring
  L.cords = []; if (!parts.some(p => p.id === s.value)) go(parts[0].id); s.addEventListener("change", () => { helped = false; note = ""; L.cords = []; draw(); });
  addEventListener("lab-rec", rec);
  addEventListener("lab-help", () => { helped = true; note = bi("استعملت التوصيل التلقائي أو الدليل، فلا تُحتسب هذه المحاولة. اضغط «إزالة الأسلاك» ثم وصّل الدائرة بنفسك.", "You used auto-wiring or the guide, so this attempt does not count. Remove all the cords, then wire it yourself."); draw(); });
  addEventListener("lab-clear", () => { if (helped) { helped = false; note = bi("بدأت محاولة جديدة.", "A new attempt has started."); draw(); } });
  draw(); try { firebase.auth().onAuthStateChanged(() => { who = mail(); const o = ls.get(K); done = o && o.by === who ? o.done || {} : {}; draw(); if (parts.every(p => done[p.id])) send(); }); } catch (e) {}
}
function go(id) { const s = sel(); s.value = id; s.dispatchEvent(new Event("change")); }
function rec(e) {
  const d = e.detail, p = parts.find(x => x.id === d.e); if (!p || done[p.id]) return;
  if (helped) return draw();
  if (!d.wired) note = lab === "fund" ? bi("سُجّلت القراءة، لكن التوصيل أو ضبط الأجهزة غير مكتمل. راجع قائمة الخطوات.", "Recorded, but the wiring or settings are not complete. Check the list.") : bi("سُجّل الجدول، لكن التوصيل غير مكتمل (تأكد من تغذية كل شريحة). راجع قائمة الخطوات.", "Recorded, but the wiring is incomplete (check every chip's supply). Check the list.");
  else if (!d.ok) note = bi("القراءة لا تطابق القيمة النظرية. راجع التوصيل ومدى القياس ثم سجّل من جديد.", "The reading does not match theory. Check the wiring and the range, then record again.");
  else if (d.need > 1) { const c = combos[p.id] = combos[p.id] || new Set(); c.add(d.key); if (c.size >= d.need) finish(p); else note = bi(`صحيح: ${c.size} من ${d.need} حالات. سجّل باقي الحالات.`, `Right: ${c.size} of ${d.need} states. Record the rest.`); }
  else finish(p);
  draw();
}
function finish(p) { done[p.id] = 1; save(); const nx = parts.find(x => !done[x.id]); note = nx ? bi("✅ أُنجز هذا الجزء. اختر الجزء التالي من القائمة.", "✅ Part done. Choose the next one from the list.") : ""; if (!nx) send(); }
async function send() {
  sent = "wait"; draw();
  try {
    let ea = null; for (let i = 0; i < 40 && !ea; i++) { try { ea = firebase.app("exam"); } catch (e) { await new Promise(r => setTimeout(r, 250)); } }
    const u = ea && await new Promise(r => { const off = ea.auth().onAuthStateChanged(x => { setTimeout(() => off()); r(x); }, () => r(null)); });
    if (!u || String(u.email || "").toLowerCase() !== mail()) { sent = "sign"; return draw(); }
    await put(ea.firestore(), u, `${lab}_${no}`); sent = "ok"; ls.set(K, {done, by: who, all: true, sent: 1});
  } catch (e) { sent = e && e.code === "permission-denied" ? "no" : "net"; } draw();
}
// exam/attendance.js sends a task finished here before signing in to the exam section
const put = async (db, u, k) => { const r = db.collection("classes").doc(cid).collection("lectures").doc(lid).collection("prep").doc(u.uid), o = await r.get(), was = (o.exists && o.data().done) || {}; if (was[k]) return;
  await r.set({uid: u.uid, email: String(u.email).toLowerCase(), done: {...was, [k]: true}, at: firebase.firestore.FieldValue.serverTimestamp()}); };
function draw() {
  if (!box) return; const cur = sel().value, all = parts.every(p => done[p.id]), back = `<a class="tbtn" href="/exam/attendance.html">📋 ${bi("العودة إلى سجل الحضور", "Back to the attendance page")}</a>`;
  box.innerHTML = `<h2>📝 ${bi("المهمة التحضيرية للتجربة", "Preparation task for experiment")} ${esc(no)}</h2>${all ? `<p class="n">${sent === "ok" ? "✅ " + bi("أُنجزت المهمة، ووصل الإنجاز إلى أستاذك.", "Done. Your teacher can see it.") : sent === "sign" ? "⚠️ " + bi("أُنجزت المهمة، ولم تُرسل بعد. افتح سجل الحضور وسجّل الدخول فيه لإرسالها.", "Done but not sent yet. Open the attendance page and sign in there to send it.") : sent === "no" ? "⚠️ " + bi("أُنجزت المهمة، لكن الخادم لم يقبلها: قد تكون المحاضرة أُغلقت أو لست عضواً في الشعبة. راجع أستاذك.", "Done, but not accepted: the lecture may be closed, or you are not in this class. See your teacher.") : sent === "net" ? "⚠️ " + bi("أُنجزت المهمة، ولم تُرسل لعدم وجود اتصال. أعد فتح هذه الصفحة عند توفر الإنترنت.", "Done but not sent: no connection. Open this page again when online.") : "⏳ " + bi("جارٍ الإرسال…", "Sending…")}</p><p>${back}</p>`
    : `<p style="margin:0">${bi(lab === "fund" ? "وصّل الدائرة بنفسك، واضبط الأجهزة، ثم سجّل قراءة مطابقة للقيمة النظرية." : "وصّل الدائرة بنفسك، ومنها VCC وGND لكل شريحة، ثم سجّل كل حالات جدول الصدق.", lab === "fund" ? "Wire the circuit yourself, set the instruments, then record a reading that matches theory." : "Wire the circuit yourself, including VCC and GND for every chip, then record every row of the truth table.")}</p>
    <ul>${parts.map(p => `<li><button type="button" data-p="${esc(p.id)}" aria-current="${p.id === cur}">${done[p.id] ? "✅" : "⬜"} ${bi(esc(p.t[0]), esc(p.t[1]))}</button></li>`).join("")}</ul>${note ? `<p class="n" style="margin:0">${note}</p>` : ""}`}`;
  box.querySelectorAll("[data-p]").forEach(b => b.onclick = () => go(b.dataset.p));
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
