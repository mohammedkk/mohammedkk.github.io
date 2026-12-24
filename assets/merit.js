/* Evaluation points (Plus) and promotion, opened from a class section's student list (exam/teacher.js, exam/section.js).
   Site project: merits/{student email} {uid, plus, boost, lv, last, gone, at}: the number of Plus points and the minutes added by a
     promotion; labScore (assets/account.js) adds plus × PLUS_MIN + boost to the student's total, and the rules check that sum;
   plus/{id} {em, uid, name, cls, reason, by, byEmail, byName, at}: one record per point. A teacher gives as many as needed and may
     take back their own; each record is written together with the count, never alone;
   promoReqs/{student email} {em, uid, name, cls, lv 2|3, reason, by, byEmail, byName, status new|ok|no, at, done}: a teacher asks,
     the developer decides (from the bell or here). A promotion adds the minutes missing up to that level, so progress goes on from there. */
(() => {
  const DEV = ["mhmdhmazahkut@gmail.com"], bi = (a, e) => `<span lang="ar">${a}</span><span lang="en">${e}</span>`, ar = () => document.documentElement.dataset.lang !== "en", tx = (a, e) => ar() ? a : e;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c])), low = s => String(s || "").trim().toLowerCase();
  const db = () => firebase.firestore(), FV = () => firebase.firestore.FieldValue, me = () => firebase.auth().currentUser, SN = () => window.SiteNav, isDev = () => !window.MHKV && DEV.includes(low((me() || {}).email));
  const W = () => (SN() && SN().PLUS_MIN) || 60, ms = t => t && t.toMillis ? t.toMillis() : 0;
  const tlv = () => { const l = SN() && SN().myLevel ? SN().myLevel() : null; return l && l.role === "tch" ? l.n : 1; };   // the teacher's own level
  const ME0 = {plus: 0, boost: 0, lv: 0, last: "", gone: ""};
  const why = e => navigator.onLine === false || (e && e.offline) ? bi("لا يوجد اتصال بالإنترنت، فلم يُحفظ شيء.", "No internet connection, nothing was saved.") : e && e.code === "permission-denied" ? bi("رفضت قاعدة البيانات العملية. هذه الصلاحية للأستاذ الموثّق، أو لم تُنشر قواعد النقاط والترقية بعد.", "The database refused this. It is for verified teachers, or the rules for points and promotion are not published yet.") : esc((e && (e.code || e.message)) || e);
  const online = () => { if (navigator.onLine === false) throw {offline: true}; };
  // the student's live total: the score card (written by the student's own device) without its old extras, plus the present ones
  async function state(em) {
    const [c, m] = await Promise.all([db().collection("labtime").doc(em).get().then(d => d.data() || {}).catch(() => ({})), db().collection("merits").doc(em).get().then(d => d.data() || {})]);
    const M = {...ME0, ...m}, base = Math.max(0, (c.points || 0) - (c.plus || 0) * 60 - (c.boost || 0)); return {M, base, pts: base + M.plus * W() + M.boost, card: c};
  }
  async function give(o, reason) {
    online(); const u = me(), em = low(o.email), id = db().collection("plus").doc().id, ref = db().collection("merits").doc(em), pr = db().collection("plus").doc(id);
    await db().runTransaction(async t => { const d = await t.get(ref), M = {...ME0, ...(d.exists ? d.data() : {})};
      t.set(ref, {uid: o.uid, plus: M.plus + 1, boost: M.boost, lv: M.lv, last: id, gone: M.gone, at: FV().serverTimestamp()});
      t.set(pr, {em, uid: o.uid, name: String(o.name || "").slice(0, 80), cls: String(o.cls || "").slice(0, 120), reason: String(reason || "").trim().slice(0, 200), by: u.uid, byEmail: low(u.email), byName: String(o.by || u.displayName || u.email).slice(0, 80), at: FV().serverTimestamp()}); });
  }
  async function takeBack(em, id) {
    online(); const ref = db().collection("merits").doc(em), pr = db().collection("plus").doc(id);
    await db().runTransaction(async t => { const M = {...ME0, ...((await t.get(ref)).data() || {})};
      t.set(ref, {uid: M.uid, plus: M.plus - 1, boost: M.boost, lv: M.lv, last: M.last, gone: id, at: FV().serverTimestamp()}); t.delete(pr); });
  }
  async function ask(o, lv, reason) {
    online(); const u = me(), em = low(o.email);
    await db().collection("promoReqs").doc(em).set({em, uid: o.uid, name: String(o.name || "").slice(0, 80), cls: String(o.cls || "").slice(0, 120), lv, reason: String(reason || "").trim().slice(0, 300), by: u.uid, byEmail: low(u.email), byName: String(o.by || u.displayName || u.email).slice(0, 80), status: "new", at: FV().serverTimestamp()});
  }
  // the developer: raise to a level now; the minutes missing up to that level are added once
  async function promote(o, lv, req) {
    online(); const em = low(o.email), ref = db().collection("merits").doc(em), s = await state(em); let pts = s.pts;
    if (window.MHKLab) { const f = await window.MHKLab.score(o.uid, em).catch(() => null); if (f && f.points) pts = f.points; }   // counted afresh: the card may be out of date
    const other = pts - s.M.plus * W() - s.M.boost;
    await db().runTransaction(async t => { const d = await t.get(ref), M = {...ME0, ...(d.exists ? d.data() : {})}, now = other + M.plus * W() + M.boost, add = Math.max(0, SN().LEVEL_MIN[lv - 1] - now);
      t.set(ref, {uid: o.uid, plus: M.plus, boost: M.boost + add, lv: Math.max(M.lv, lv), last: M.last, gone: M.gone, at: FV().serverTimestamp()});
      if (req) t.update(db().collection("promoReqs").doc(em), {status: "ok", done: FV().serverTimestamp()}); });
  }
  async function decide(em, yes) {
    const ref = db().collection("promoReqs").doc(em), r = (await ref.get()).data(); if (!r || r.status !== "new") return;
    if (yes) await promote({email: em, uid: r.uid, name: r.name}, r.lv, true); else { online(); await ref.update({status: "no", done: FV().serverTimestamp()}); }
  }

  const st = document.createElement("style");
  st.textContent = `.mr-ov{position:fixed;inset:0;z-index:99990;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:12px}.mr-d{background:var(--bg,#fff);color:var(--ink,#10202a);max-width:560px;width:100%;max-height:90vh;overflow:auto;border-radius:16px;padding:16px;box-shadow:0 12px 40px rgba(0,0,0,.4);line-height:1.7}.mr-d h3{margin:0;font-size:1.15em}.mr-s{border:1px solid var(--line,#ccd6dd);border-radius:12px;padding:12px;margin-top:12px}.mr-d input,.mr-d select{font:inherit;font-size:16px;color:inherit;background:var(--bg,#fff);border:1px solid var(--line,#ccd6dd);border-radius:10px;padding:8px 10px;min-height:44px;width:100%;box-sizing:border-box;margin:6px 0}.mr-c{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}.mr-c button{font:inherit;font-size:.88em;color:inherit;background:transparent;border:1px solid var(--line,#ccd6dd);border-radius:999px;padding:5px 12px;min-height:36px;cursor:pointer}.mr-l{display:flex;gap:8px;align-items:center;border-top:1px solid var(--line,#ccd6dd);padding:8px 0}.mr-l>div{flex:1;overflow-wrap:anywhere}`;
  document.head.appendChild(st);
  const REASONS = [["مشاركة فعّالة في المحاضرة", "Active in the lecture"], ["أداء عملي متميّز في المختبر", "Excellent lab work"], ["تقرير متميّز", "Excellent report"], ["حلّ سؤال إضافي", "Solved an extra question"], ["مساعدة زملائه", "Helped classmates"]];

  // o: {email, uid, name, cls, by}
  async function open(o, after) {
    const em = low(o.email); if (!em || !o.uid) return alert(tx("لا يوجد بريد مسجّل لهذا الطالب.", "This student has no email on record."));
    const ov = document.createElement("div"); ov.className = "mr-ov"; ov.innerHTML = `<div class="mr-d" role="dialog" aria-modal="true" aria-label="${tx("نقاط التقييم والترقية", "Points and promotion")}"><p>⏳</p></div>`; document.body.appendChild(ov);
    const D = ov.firstChild, was = document.activeElement; let changed = false;
    const close = () => { ov.remove(); removeEventListener("keydown", key); if (was && was.focus) was.focus(); if (changed && after) after(); }, key = e => { if (e.key === "Escape") close(); }; addEventListener("keydown", key);
    ov.addEventListener("click", e => { if (e.target === ov) close(); });
    async function draw(note) {
      let S, log = [], rq = null;
      try { if (!me()) throw {code: "permission-denied"}; [S, log, rq] = await Promise.all([state(em), db().collection("plus").where("em", "==", em).get().then(q => q.docs.map(d => ({id: d.id, ...d.data({serverTimestamps: "estimate"})})).sort((a, b) => ms(b.at) - ms(a.at))), db().collection("promoReqs").doc(em).get().then(d => d.exists ? d.data() : null)]); }
      catch (e) { D.innerHTML = `<h3>${esc(o.name || em)}</h3><p class="msg err">${why(e)}</p><button class="btn" type="button" data-x>${bi("إغلاق", "Close")}</button>`; D.querySelector("[data-x]").onclick = close; return; }
      const L = SN().LEVELS.stu, lv = SN().level("stu", S.pts), nx = L[lv.n], left = nx ? SN().LEVEL_MIN[lv.n] - S.pts : 0, ups = [2, 3].filter(n => n > lv.n), wait = rq && rq.status === "new", dev = isDev();
      const opt = ups.map(n => `<option value="${n}">${tx(`المستوى ${n}: ${L[n - 1][1]}`, `Level ${n}: ${L[n - 1][2]}`)}</option>`).join("");
      D.innerHTML = `<div style="display:flex;gap:8px;align-items:flex-start"><div style="flex:1"><h3>⭐ ${bi("نقاط التقييم والترقية", "Points and promotion")}</h3><b>${esc(o.name || em)}</b>${o.cls ? `<br><small style="opacity:.75">${esc(o.cls)}</small>` : ""}</div><button class="btn ghost" type="button" data-x aria-label="${tx("إغلاق", "Close")}">✕</button></div>
        <p style="margin:10px 0 0">${SN().levelBadge("stu", S.pts)} ${bi("المستوى", "Level")} <b>${lv.n}</b> · ${bi("الرصيد:", "Total:")} <b>${SN().usageText(S.pts)}</b> · ⭐ <b>${S.M.plus}</b>${nx ? `<br><small>${bi(`يحتاج ${SN().usageText(Math.max(1, left))} للمستوى ${lv.n + 1}`, `${SN().usageText(Math.max(1, left))} to level ${lv.n + 1}`)} (${bi(`تعادل ${Math.ceil(left / W())} من نقاط التقييم`, `${Math.ceil(left / W())} points`)})</small>` : ""}</p><div data-m role="status">${note || ""}</div>
        <div class="mr-s"><b>➕ ${bi("منح نقطة تقييم (Plus)", "Give a Plus")}</b><br><small>${bi(`كل نقطة تضيف إلى رصيد الطالب ما يعادل ${W() / 60 === 1 ? "ساعة" : SN().usageText(W())}. تُمنح مباشرة دون موافقة، وعددها مفتوح.`, `Each adds ${W()} minutes to the student's total. Given at once, with no limit.`)}</small>
          <div class="mr-c">${REASONS.map(r => `<button type="button" data-r>${bi(r[0], r[1])}</button>`).join("")}</div><input data-why maxlength="200" placeholder="${tx("سبب النقطة (يظهر للطالب)", "Reason (the student sees it)")}" aria-label="${tx("سبب النقطة", "Reason")}"><button class="btn" type="button" data-give>➕ ${bi("منح نقطة", "Give a point")}</button></div>
        <div class="mr-s"><b>⬆️ ${dev ? bi("ترقية مباشرة", "Promote now") : bi("طلب ترقية من المطوّر", "Ask the developer to promote")}</b><br>${wait && !dev ? `<small>⏳ ${bi(`أُرسل طلب ترقية إلى المستوى ${rq.lv} من ${esc(rq.byName)}، وينتظر موافقة المطوّر.`, `A request for level ${rq.lv} from ${esc(rq.byName)} is waiting for the developer.`)}</small>`
          : !ups.length ? `<small>${bi("الطالب في المستوى 3 أو أعلى. ما بعده يصل إليه برصيده ونقاط التقييم.", "The student is at level 3 or above; higher levels are reached with the total and points.")}</small>`
          : !dev && tlv() < 2 ? `<small>🔒 ${bi("طلب ترقية الطالب يُفتح للأستاذ من المستوى 2 (5 ساعات في التطبيق).", "Asking for a promotion opens to teachers at level 2 (5 hours in the app).")}</small>`
          : `<small>${dev ? bi("يرتقي الطالب فوراً، ويكمل تقدّمه من بداية المستوى الجديد.", "The student rises at once and goes on from the start of the new level.") : bi("عند موافقة المطوّر يرتقي الطالب مباشرة إلى المستوى الذي تختاره.", "Once the developer agrees, the student rises straight to the level you choose.")}${wait ? `<br>📨 ${bi(`طلب منتظر من ${esc(rq.byName)}: المستوى ${rq.lv}`, `Waiting request from ${esc(rq.byName)}: level ${rq.lv}`)}${rq.reason ? " · " + esc(rq.reason) : ""}` : rq && rq.status === "no" ? `<br>❌ ${bi("لم يُوافَق على الطلب السابق.", "The last request was declined.")}` : ""}</small>
          <select data-lv aria-label="${tx("المستوى", "Level")}">${opt}</select>${dev ? "" : `<input data-pw maxlength="300" placeholder="${tx("سبب الترقية (يقرؤه المطوّر)", "Reason (the developer reads it)")}" aria-label="${tx("سبب الترقية", "Reason")}">`}<button class="btn" type="button" data-up>${dev ? "⬆️ " + bi("ترقية الآن", "Promote now") : "📨 " + bi("إرسال الطلب", "Send the request")}</button>`}</div>
        ${log.length ? `<div class="mr-s"><b>${bi("النقاط الممنوحة", "Points given")} (${log.length})</b>${log.slice(0, 30).map(p => `<div class="mr-l"><div>⭐ ${esc(p.reason) || bi("بلا سبب مكتوب", "No reason given")}<br><small style="opacity:.75">${esc(p.byName)} · ${p.at ? new Date(ms(p.at)).toLocaleDateString(ar() ? "ar-IQ" : "en-GB") : ""}</small></div>${p.by === me().uid || dev ? `<button class="btn ghost" type="button" data-un="${esc(p.id)}">${bi("سحب", "Take back")}</button>` : ""}</div>`).join("")}</div>` : ""}`;
      const q = s => D.querySelector(s), run = async (b, f, ok) => { b.disabled = true; try { await f(); changed = true; await draw(`<p class="msg ok" style="margin:8px 0">${ok}</p>`); D.scrollTop = 0; } catch (e) { b.disabled = false; q("[data-m]").innerHTML = `<p class="msg err" style="margin:8px 0">${why(e)}</p>`; D.scrollTop = 0; } };
      q("[data-x]").onclick = close; D.querySelectorAll("[data-r]").forEach((b, i) => b.onclick = () => { q("[data-why]").value = tx(...REASONS[i]); });
      q("[data-give]").onclick = e => { const w = q("[data-why]"); if (!w.value.trim()) { w.focus(); q("[data-m]").innerHTML = `<p class="msg err" style="margin:8px 0">${bi("اكتب سبب النقطة أو اختره.", "Write or choose the reason.")}</p>`; return; } run(e.currentTarget, () => give(o, w.value), bi("مُنحت النقطة، وسيصل الطالب إشعار بها.", "Point given; the student is told.")); };
      const up = q("[data-up]"); if (up) up.onclick = () => { const n = +q("[data-lv]").value, w = q("[data-pw]"); if (w && !w.value.trim()) { w.focus(); q("[data-m]").innerHTML = `<p class="msg err" style="margin:8px 0">${bi("اكتب سبب الترقية ليراجعه المطوّر.", "Write the reason for the developer.")}</p>`; return; }
        if (dev && !confirm(tx(`ترقية ${o.name || em} إلى المستوى ${n} الآن؟`, `Promote ${o.name || em} to level ${n} now?`))) return;
        run(up, () => dev ? promote(o, n, wait) : ask(o, n, w.value), dev ? bi(`رُقّي الطالب إلى المستوى ${n}.`, `Promoted to level ${n}.`) : bi("أُرسل الطلب إلى المطوّر، وسيصلك إشعار بقراره.", "Sent to the developer; you will be told the decision.")); };
      D.querySelectorAll("[data-un]").forEach(b => b.onclick = () => { if (confirm(tx("سحب هذه النقطة من الطالب؟", "Take this point back?"))) run(b, () => takeBack(em, b.dataset.un), bi("سُحبت النقطة.", "Point taken back.")); });
    }
    await draw();
  }
  window.MHKMerit = {open, decide};
})();
