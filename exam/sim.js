/* The simulator inside an exam (exam/sim.html, opened only by exam/student.js, or by exam/teacher.js to look at a wiring).
   It defines window.MHKXM before the lab script loads. The lab script then leaves out every aid: auto-wiring, the step by
   step mode, the wiring list, hints, "right cord" sounds and the theory column. The host page is window.parent.MHKSIM:
   {q, state, view, saved(json, localOnly), away()}. */
(() => {
const $ = id => document.getElementById(id), bi = (a, e) => `<span lang="ar">${a}</span><span lang="en">${e}</span>`;
let H = null; try { H = window.parent !== window ? window.parent.MHKSIM : null; } catch (e) {}
if (!H || !H.q) {
  document.addEventListener("DOMContentLoaded", () => { ["fl", "dl", "xm-top"].forEach(k => $(k) && $(k).remove()); $("xm-none").hidden = false; });
  window.MHKXM = {off: 1, state: {}, q: {}}; return;
}
const q = H.q, st = H.state || null;
const XM = window.MHKXM = {
  q, view: !!H.view, state: st || {},
  // the lab hands over its state here after every change; a recorded reading also goes to the exam page at once
  save() { clearTimeout(XM.t); XM.t = setTimeout(() => XM.push(1), 400); },
  push(local) { clearTimeout(XM.t); if (!XM.view && XM.api && H.saved) H.saved(JSON.stringify(XM.api.answer()), !!local); },
  finish() { return XM.api ? JSON.stringify(XM.api.answer()) : null; },
  rows: () => (XM.api ? XM.api.rows() : 0),
  // a value typed on the supply's display: a box in the page, because a browser prompt would leave the full screen
  ask(label, val, cb) {
    const d = $("xm-ask"); d.innerHTML = `<form><label>${label}<input type="text" inputmode="decimal" dir="ltr" autocomplete="off" value="${val}"></label><button type="submit">${bi("تثبيت", "Set")}</button><button type="button" data-x>${bi("إلغاء", "Cancel")}</button></form>`;
    d.hidden = false; const i = d.querySelector("input"), close = () => { d.hidden = true; d.innerHTML = ""; }; i.focus(); i.select();
    d.querySelector("form").onsubmit = e => { e.preventDefault(); const v = i.value.replace(/[\u0660-\u0669]/g, c => c.charCodeAt(0) - 0x660).replace(/[,\u066B]/g, "."); close(); if (v.trim() !== "" && isFinite(+v)) cb(+v); };
    d.querySelector("[data-x]").onclick = close; }
};
// removing every cord asks for a second press on the same button instead of a browser dialog
window.confirm = () => true;
document.addEventListener("click", e => { const b = e.target.closest("#fclear,#dclear,#frst,#drst"); if (!b || b.dataset.sure) return;
  e.preventDefault(); e.stopImmediatePropagation(); const h = b.innerHTML; b.dataset.sure = 1; b.innerHTML = "⚠️ " + bi("اضغط مرة ثانية للتأكيد", "Press again to confirm"); setTimeout(() => { delete b.dataset.sure; b.innerHTML = h; }, 2500); }, true);
["contextmenu", "copy", "cut", "paste", "selectstart"].forEach(t => document.addEventListener(t, e => { if (!e.target.closest || !e.target.closest("input")) e.preventDefault(); }));
addEventListener("blur", () => { if (!XM.view && H.away) setTimeout(H.away, 2500); });
document.addEventListener("DOMContentLoaded", () => {
  const f = q.lab === "fund"; $(f ? "dl" : "fl").remove(); document.body.classList.add("xm-" + q.lab); if (XM.view) document.body.classList.add("xm-view");
  $("xm-task").innerHTML = `<b>🧪 ${bi("المطلوب تنفيذه", "Your task")}</b><p dir="auto"><span lang="ar" dir="rtl">${window.EXAM.rtlHTML(q.t)}</span><span lang="en">${window.EXAM.esc(q.te)}</span></p>`;
});
// after the lab script has started: the circuit diagram of a bench task (the trainer's tasks ask the student to work it out);
// drawn as a picture, so that its styles do not reach the bench
addEventListener("load", () => { try { const g = q.lab === "fund" && window.SCHEM && XM.api && window.SCHEM.draw(XM.api.circuit()); if (g) { const im = new Image(); im.alt = "circuit"; im.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(g.svg || g.s); $("xm-sch").appendChild(im); $("xm-schw").hidden = false; } } catch (e) { console.warn(e); } });
})();
