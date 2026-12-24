/* Request a staff role: teacher, department coordinator or head of department (ROLE_ASK in exam/role-perms.js, go: "want").
   A page of its own. Requests are kept in their own collection, teacherRequests/{email}, which the developer's inbox reads.
   The person chooses rather than types (assets/combo.js), and what is already known is filled in: the previous request, the
   profile, the name on the account, the university of an official email. The study years follow from the subjects chosen. */
(() => {
"use strict";
const X = window.EXAM, $ = id => document.getElementById(id), bi = X.bi, esc = X.esc, root = $("rr-root"), low = s => String(s || "").toLowerCase();
const en = () => document.documentElement.dataset.lang === "en", tx = (a, e) => en() ? e : a;
const ROLES = (window.ROLE_ASK || []).filter(x => x.go === "want"), LISTS = window.PROFILE_LISTS || {};
// key, Arabic, English, list, required, several, teacher only
const F = [["title", "اللقب العلمي", "Academic title", "title", 1], ["inst", "الجامعة أو المؤسسة", "University or institution", "univ", 1], ["college", "الكلية", "College", "college", 1], ["dept", "القسم", "Department", "dept", 1],
  ["gen", "التخصص العام", "General specialisation", "gen", 0], ["spec", "التخصص الدقيق", "Specific specialisation", "spec", 1],
  ["subjects", "المقررات الدراسية التي تدرّسها", "Courses you teach", "course", 1, 1, 1], ["stage", "المراحل الدراسية", "Study years", "stage", 1, 1, 1]];
const CONTACT = `<p class="note">${bi("للاستفسار تواصل مع المطور:", "Questions? Contact the developer:")} <a href="mailto:mhmdhmazahkut@gmail.com" dir="ltr">mhmdhmazahkut@gmail.com</a> · <a href="https://wa.me/9647809908166" target="_blank" rel="noopener">WhatsApp</a></p>`;
const card = h => `<section class="card">${h}</section>`, NEED = `<span aria-hidden="true"> *</span>`;
const day = t => { try { return new Intl.DateTimeFormat(en() ? "en-GB" : "ar-IQ", {dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Baghdad"}).format(t.toDate()); } catch (e) { return ""; } };
// the general specialisation a department's name points to
const genOf = d => [["كهربائية|الكهرباء", "هندسة كهربائية"], ["إلكترونيك|اتصالات", "هندسة إلكترونيك واتصالات"], ["السيطرة", "هندسة سيطرة ونظم"], ["الميكاترونكس", "هندسة ميكاترونكس"], ["الطب الحياتي", "هندسة طبية حياتية"], ["هندسة الحاسوب", "هندسة حاسوب"], ["علوم الحاسوب", "علوم حاسوب"], ["الميكانيكية", "هندسة ميكانيكية"], ["المدنية", "هندسة مدنية"], ["الفيزياء", "فيزياء"], ["الرياضيات", "رياضيات"], ["الكيمياء", "كيمياء"]].filter(x => new RegExp(x[0]).test(d)).map(x => x[1])[0] || "";
const mailUniv = em => { const h = low(em).split("@")[1] || "", M = LISTS.mail || {}; return M[Object.keys(M).find(k => h === k || h.endsWith("." + k))] || ""; };
const lines = v => String(v || "").split(/\n|،/).map(x => x.trim()).filter(Boolean);

async function start(u) {
  const db = EXA.firestore(), em = low(u.email), ver = u.emailVerified || (u.providerData || []).some(p => p.providerId === "google.com");
  if (!ver) { root.innerHTML = card(`<p class="msg err" style="margin:0">${bi("أكّد بريدك أولاً من الرابط الذي وصلك، ثم أعد تحميل الصفحة.", "Confirm your email first, then reload.")}</p>`); return; }
  if (X.isAdmin(u)) { root.innerHTML = card(`<p style="margin-top:0">${bi("حساب المطور يملك كل الصلاحيات ولا يحتاج إلى طلب. الطلبات الواردة في لوحتك.", "The developer has every permission. Incoming requests are on your dashboard.")}</p><a class="btn" href="/exam/teacher.html?admin">${bi("لوحة المطور", "Developer dashboard")}</a>`); return; }
  const done = async () => { const r = await X.verifiedRole(db, em); if (r) root.innerHTML = card(`${X.verifiedMsg(r)}<a class="btn" href="/account.html">${bi("صفحتي", "My page")}</a>${CONTACT}`); return !!r; };
  if (await done()) return;
  const get = (c, id) => db.collection(c).doc(id).get().then(d => d.exists ? d.data() : null).catch(() => null);
  const [old, p] = await Promise.all([get("teacherRequests", em), get("profiles", u.uid)]);
  draw(db, u, em, old, p || {}, done);
}
function draw(db, u, em, old, p, done) {
  const o = old || {}, as = (location.hash.match(/as=(\w+)/) || [])[1];
  const v = {name: o.name || p.name || u.displayName || "", title: o.title || p.title, inst: o.inst || p.univ || mailUniv(em), college: o.college || p.college, dept: o.dept || p.dept, gen: o.gen || genOf(o.dept || p.dept || ""), spec: o.spec || p.spec, subjects: o.subjects || o.examSubj, stage: lines(o.stage).join("\n"), phone: o.phone, note: o.note};
  let want = (ROLES.find(x => x.k === as) || ROLES.find(x => x.k === o.want) || ROLES[0]).k;
  const known = !old && [v.name, v.inst, v.college, v.dept, v.title, v.spec].filter(Boolean).length, role = k => ROLES.find(x => x.k === k) || ROLES[0], was = role(o.want);
  const status = !old ? "" : o.status === "pending" ? `<p class="msg ok">⏳ ${bi(`طلبك بصفة «${was.ar}» قيد المراجعة عند المطور${o.at ? `، أُرسل ${day(o.at)}` : ""}. تستطيع تعديله وتحديثه.`, `Your request as “${was.en}” is under review${o.at ? `, sent ${day(o.at)}` : ""}. You can edit it.`)}</p>`
    : o.status === "rejected" ? `<p class="msg err">${bi(`لم تتم الموافقة على طلبك بصفة «${was.ar}». راجع بياناتك وأرسله من جديد.`, `Your request as “${was.en}” was not approved. Check your details and send it again.`)}</p>` : "";
  root.innerHTML = `${status}<form id="rr-f" novalidate>${card(`<h2 style="margin-top:0">${bi("1. الصفة المطلوبة", "1. The role")}</h2><div class="rr-r" role="radiogroup" aria-label="${tx("الصفة المطلوبة", "The role")}">${ROLES.map(x => `<label><input type="radio" name="want" value="${x.k}"${x.k === want ? " checked" : ""}><span><b>${x.icon} ${bi(x.ar, x.en)}</b><small>${bi(x.dar, x.den)}</small></span></label>`).join("")}</div>`)}
    ${card(`<h2 style="margin-top:0">${bi("2. بياناتك", "2. Your details")}</h2><p class="note">${known ? bi("ملأنا ما نعرفه من حسابك. راجعه وأكمل الباقي.", "We filled in what your account already has. Check it and complete the rest.") + " " : ""}${bi("اكتب أول حرف فتظهر المقترحات. إن لم تجد ما تريد فاختر «غير ذلك» في آخر القائمة.", "Type the first letter for suggestions. If it is not there, choose “Other” at the end of the list.")}</p>
    <div class="rr-g"><label class="rr-w"><span>${bi("الاسم الثلاثي", "Full name, three parts")}${NEED}</span><input type="text" data-k="name" maxlength="80" autocomplete="name" value="${esc(v.name)}"></label>
    ${F.map(([k, a, e, l, , m, t]) => `<label${m ? ' class="rr-w"' : ""} data-f="${k}"${t ? ' data-t="1"' : ""}><span>${bi(a, e)}${F.find(x => x[0] === k)[4] ? NEED : ""}</span>${m ? `<textarea data-k="${k}" data-combo="${l}" data-multi="1">${esc(v[k] || "")}</textarea>` : `<input type="text" data-k="${k}" data-combo="${l}" maxlength="120" value="${esc(v[k] || "")}">`}</label>`).join("")}
    <label><span>${bi("رقم الهاتف أو واتساب", "Phone or WhatsApp")}${NEED}</span><input type="tel" data-k="phone" dir="ltr" inputmode="tel" autocomplete="tel" maxlength="20" placeholder="07XXXXXXXXX" value="${esc(v.phone || "")}"></label>
    <label class="rr-w"><span>${bi("ملاحظات (اختياري)", "Notes (optional)")}</span><textarea data-k="note" rows="2" maxlength="1000">${esc(v.note || "")}</textarea></label></div>
    <p>${bi("البريد:", "Email:")} <b dir="ltr">${esc(em)}</b></p><p class="msg err" id="rr-m" role="alert" hidden></p><button class="btn" type="submit">${old ? bi("تحديث الطلب", "Update the request") : bi("إرسال الطلب", "Send the request")}</button>${CONTACT}`)}</form>`;
  const f = $("rr-f"), q = k => f.querySelector(`[data-k="${k}"]`); MHKCombo.wire(f);
  const fit = () => { want = f.want.value; f.querySelectorAll("[data-t]").forEach(l => { l.hidden = want !== "tch"; }); };
  f.querySelectorAll("[name=want]").forEach(i => { i.onchange = fit; }); fit();
  let mine = !!v.stage, auto = !!v.gen; q("stage").addEventListener("change", e => { if (e.isTrusted || !q("stage")._auto) mine = true; });
  q("subjects").addEventListener("change", () => { if (mine) return; q("stage")._auto = 1; q("stage").value = MHKCombo.yearsOf(lines(q("subjects").value)).join("\n"); q("stage")._draw(); q("stage")._auto = 0; });
  q("dept").addEventListener("change", () => { const g = genOf(q("dept").value); if (g && (!q("gen").value || auto)) { q("gen").value = g; auto = true; } }); q("gen").addEventListener("change", () => { auto = false; });
  const bad = (k, h) => { const m = $("rr-m"); m.hidden = false; m.className = "msg err"; m.innerHTML = h; const i = q(k), t = i.dataset.multi ? i.parentElement.querySelector(".cb-m input") : i; t.scrollIntoView({block: "center"}); t.focus(); };
  f.addEventListener("input", () => { $("rr-m").hidden = true; });
  f.onsubmit = async e => { e.preventDefault(); if (document.activeElement) document.activeElement.blur();
    const r = {email: em, status: "pending", at: firebase.firestore.FieldValue.serverTimestamp(), want}; f.querySelectorAll("[data-k]").forEach(i => { r[i.dataset.k] = i.value.trim().slice(0, i.tagName === "TEXTAREA" ? 1000 : 120); });
    if (r.name.split(/\s+/).length < 3) return bad("name", bi("اكتب اسمك الثلاثي كاملاً.", "Write your full three-part name."));
    for (const [k, a, x, , need, , t] of F) { if (t && want !== "tch") { delete r[k]; continue; } if (need && !r[k]) return bad(k, bi(`اختر ${a} من القائمة.`, `Choose: ${x}.`)); const i = q(k); if (i.validationMessage) return bad(k, bi(`${a}: غير موجود في القائمة. اختر اقتراحاً، أو «غير ذلك» لكتابة الاسم.`, `${x}: not on the list. Choose a suggestion, or “Other”.`)); }
    r.phone = r.phone.replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d)); if (r.phone.replace(/\D/g, "").length < 10) return bad("phone", bi("اكتب رقم هاتف صحيحاً.", "Enter a valid phone number."));
    if (want === "tch") { r.examSubj = lines(r.subjects)[0].slice(0, 120); r.stage = lines(r.stage).join("، ").slice(0, 120); }   // the course shown beside the teacher's name
    const b = f.querySelector("[type=submit]"); b.disabled = true;
    try { if (await done()) return; if (want === "tch" && window.MHKVerify && await MHKVerify.self("tch", db, em, r)) { await done(); return; }
      await db.collection("teacherRequests").doc(em).set(r); const w = role(want); window.MHKA && MHKA.send("treq", ["الصفة المطلوبة: " + w.ar, r.title, r.name, r.inst, r.dept, r.examSubj].filter(Boolean).join(" · "), {name: r.name, force: 1});
      root.innerHTML = card(`<h2 style="margin-top:0">✅ ${bi("أُرسل طلبك", "Request sent")}</h2><p>${bi(`طلبك بصفة «${w.ar}» وصل إلى المطور. تتغيّر صفتك وتُفتح صلاحياتها بعد الموافقة.`, `Your request as “${w.en}” has reached the developer. The role and its permissions open once approved.`)}</p><a class="btn" href="/account.html">${bi("صفحتي", "My page")}</a> <button class="btn ghost" type="button" id="rr-e">${bi("مراجعة الطلب أو تعديله", "Review or edit it")}</button>`); $("rr-e").onclick = () => start(u); root.scrollIntoView({block: "start"}); }
    catch (x) { b.disabled = false; const m = $("rr-m"); m.hidden = false; m.innerHTML = x.code === "unavailable" ? bi("تعذّر الإرسال بدون اتصال. أعد المحاولة حين يعود الإنترنت.", "Can't send without a connection. Try again when online.") : esc(x.code || String(x)); } };
}
const css = document.createElement("style"); css.textContent = `#ex-acct{display:none}.rr-r{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px}.ex .rr-r label{flex-direction:row;align-items:flex-start;gap:10px;border:1.5px solid rgba(127,127,127,.4);border-radius:12px;padding:12px;cursor:pointer}.rr-r label:has(:checked){border-color:var(--cu,#d9692e);background:rgba(217,105,46,.1)}.rr-r input{margin:5px 0 0;width:18px;height:18px;flex:none;accent-color:var(--cu,#d9692e)}.rr-r small{display:block;font-weight:400;font-size:13.5px;margin-top:4px;line-height:1.6}.rr-g{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:14px;align-items:start;margin-top:12px}.rr-w{grid-column:1/-1}`; document.head.append(css);
function boot() {
  if (typeof firebase === "undefined" || typeof EXA === "undefined") { root.innerHTML = card(`<p class="msg err" style="margin:0">${bi("تحتاج هذه الصفحة إلى اتصال بالإنترنت.", "This page needs an internet connection.")}</p>`); return; }
  EXA.auth().onAuthStateChanged(async u => { const su = await X.siteUser; if (u && su && low(su.email) === low(u.email)) { $("rr-auth").innerHTML = ""; return start(u); } root.innerHTML = ""; X.authBox($("rr-auth")); });
}
boot();
})();
