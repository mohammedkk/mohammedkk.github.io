// "ملفي": the profile of an approved student or teacher, and the request to become one.
// A normal app user (subscriber) has no profile; a student asks for student status (university, college,
// department, year) and stays pending until the owner approves. Verified students get their exams and
// the mark messages their teachers send.
(() => {
  const X = window.EXAM, $ = id => document.getElementById(id), bi = X.bi, esc = X.esc;
  const low = s => (s || "").trim().toLowerCase();
  const ar = () => document.documentElement.dataset.lang !== "en";
  const STAGES = [["الأولى", "1st"], ["الثانية", "2nd"], ["الثالثة", "3rd"], ["الرابعة", "4th"], ["الخامسة", "5th"], ["ماجستير", "MSc"], ["دكتوراه", "PhD"]];
  const SR = [["name", "الاسم الرباعي", "Full name", "text", 1], ["univ", "الجامعة", "University", "text", 1], ["college", "الكلية", "College", "text", 1],
    ["dept", "القسم", "Department", "text", 1], ["spec", "التخصص / الفرع", "Specialisation / branch", "text", 1], ["stage", "المرحلة", "Year", "sel", 1], ["section", "الشعبة", "Section", "sel", 1], ["shift", "الدراسة", "Study", "sel", 1], ["sno", "الرقم الجامعي (إن وُجد)", "Student number (if any)", "text", 0], ["phone", "رقم الهاتف (اختياري)", "Phone (optional)", "tel", 0]];
  // the choices of each list field of the student request
  const SECTIONS = [["أ", "A"], ["ب", "B"], ["ج", "C"], ["د", "D"], ["هـ", "E"], ["و", "F"], ["بدون شعبة", "No sections"]], SHIFTS = [["صباحي", "Morning"], ["مسائي", "Evening"]];
  const OPTS = {stage: STAGES, section: SECTIONS, shift: SHIFTS};
  const card = h => `<div class="card">${h}</div>`;
  const fmt = ts => { try { return new Intl.DateTimeFormat(document.documentElement.dataset.lang === "en" ? "en-GB" : "ar-IQ", {dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Baghdad"}).format(ts.toDate ? ts.toDate() : new Date(ts)); } catch (e) { return ""; } };

  if (typeof EXA === "undefined") { $("me-body").innerHTML = card(`<p class="msg err" style="margin:0">${bi("يحتاج ملفك إلى اتصال بالإنترنت.", "Your profile needs an internet connection.")}</p>`); return; }
  const db = EXA.firestore();

  // ---------- sign-up QR (joinCodes/{code}): scan it and become an approved student at once ----------
  const JK = "exam-join";
  const codeOf = t => { t = String(t || "").trim(); try { const u = new URL(t); t = u.searchParams.get("join") || ""; } catch (e) {} t = t.toUpperCase().replace(/[^A-Z0-9]/g, ""); return /^[A-Z0-9]{10}$/.test(t) ? t : ""; };
  const pend = { get: () => { try { return sessionStorage.getItem(JK) || ""; } catch (e) { return ""; } }, set: c => { try { c ? sessionStorage.setItem(JK, c) : sessionStorage.removeItem(JK); } catch (e) {} } };
  { const c = codeOf(new URLSearchParams(location.search).get("join") || ""); if (c) { pend.set(c); history.replaceState(null, "", location.pathname + location.hash); } }
  // a class section's QR: /account.html?class=CODE; kept until the person has signed in
  const clsOf = t => { let c = ""; try { c = new URL(String(t || "").trim()).searchParams.get("class") || ""; } catch (e) {} c = c.toUpperCase(); return /^[A-Z0-9]{4,8}$/.test(c) ? c : ""; };
  const clsPend = { get: () => { try { return sessionStorage.getItem("exam-class") || ""; } catch (e) { return ""; } }, set: c => { try { c ? sessionStorage.setItem("exam-class", c) : sessionStorage.removeItem("exam-class"); } catch (e) {} } };
  { const c = clsOf(location.href); if (c) { clsPend.set(c); history.replaceState(null, "", location.pathname + location.hash); } }
  let JOIN = {u: null, em: "", state: ""};   // state: "" | "free" (can join) | "has" (already a student/teacher)
  const scanBox = () => {
    if (JOIN.state === "has") { $("me-qrjoin").innerHTML = ""; return; }
    const c = pend.get();
    $("me-qrjoin").innerHTML = card(c && !JOIN.u
      ? `<p class="msg ok" style="margin:0">📷 ${bi("قرأنا باركود التسجيل. سجّل الدخول الآن بحسابك فتصير طالباً موثّقاً مباشرة.", "Sign-up QR read. Sign in now and you become an approved student at once.")}</p>`
      : `<div class="row" style="align-items:center;flex-wrap:wrap"><div style="flex:1 1 240px"><b>📷 ${bi("عندك باركود تسجيل من أستاذك؟", "Got a sign-up QR from your teacher?")}</b><div style="opacity:.8;font-size:.92em">${bi("امسحه وتصير طالباً موثّقاً فوراً، دون انتظار الموافقة.", "Scan it and you are an approved student at once, with no waiting.")}</div></div>
         <button class="btn" type="button" id="me-scan">📷 ${bi("مسح الباركود", "Scan QR")}</button></div>
         <div id="me-scanbox" hidden style="margin-top:10px"><video id="me-vid" muted playsinline style="width:100%;max-width:420px;border-radius:12px;background:#000"></video>
         <div class="row" style="margin-top:6px"><input id="me-jc" dir="ltr" maxlength="10" placeholder="${bi("أو اكتب الرمز", "or type the code")}" style="text-transform:uppercase;letter-spacing:2px;max-width:200px"><button class="btn ghost" type="button" id="me-jcb">${bi("متابعة", "Go")}</button><button class="btn ghost" type="button" id="me-scx">✖</button></div></div>
         <p class="msg" id="me-jm" hidden></p>`);
    const b = $("me-scan"); if (!b) return;
    if (/[?&]scan=1/.test(location.search)) { history.replaceState(null, "", location.pathname + location.hash); setTimeout(() => b.click(), 50); }
    let stop = null;
    const end = () => { if (stop) { stop(); stop = null; } $("me-scanbox").hidden = true; };
    const got = t => { const c2 = codeOf(t); if (!c2) { const m = $("me-jm"); m.hidden = false; m.className = "msg err"; m.innerHTML = bi("هذا ليس باركود تسجيل.", "This is not a sign-up QR."); return; } end(); pend.set(c2); joinFlow(); };
    b.onclick = async () => { $("me-scanbox").hidden = false; const m = $("me-jm"); m.hidden = true;
      try { stop = await X.scanner($("me-vid"), got); } catch (e) { m.hidden = false; m.className = "msg err"; m.innerHTML = bi("تعذّر فتح الكاميرا. اسمح للموقع باستخدامها، أو اكتب الرمز المكتوب تحت الباركود.", "Could not open the camera. Allow it, or type the code printed under the QR."); } };
    $("me-scx").onclick = end; $("me-jcb").onclick = () => got($("me-jc").value);
    // a QR saved as a picture (a screenshot or a photo sent on WhatsApp)
    const pic = X.picBtn(t => got(t), () => { const m = $("me-jm"); m.hidden = false; m.className = "msg err"; m.innerHTML = bi("لم أجد باركوداً في الصورة. جرّب صورة أوضح.", "No QR found in the picture."); });
    b.insertAdjacentElement("afterend", pic);
  };
  const joinErr = (h) => { $("me-qrjoin").innerHTML = card(`<p class="msg err" style="margin:0">${h}</p>`); pend.set(""); setTimeout(scanBox, 6000); };
  async function joinFlow() {
    const c = pend.get(); if (!c) return scanBox();
    if (!JOIN.u) return scanBox();                       // asks to sign in first; we come back here after sign-in
    if (JOIN.state === "has") { pend.set(""); $("me-qrjoin").innerHTML = card(`<p class="msg ok" style="margin:0">${bi("حسابك موثّق مسبقاً، لا حاجة للباركود.", "Your account is already approved; no need for the QR.")}</p>`); return; }
    if (JOIN.state !== "free") return;
    let x;
    try { const d = await db.collection("joinCodes").doc(c).get(); x = d.exists ? d.data() : null; } catch (e) { x = null; }
    if (!x) return joinErr(bi("هذا الباركود غير موجود أو حُذف.", "This QR does not exist or was deleted."));
    if (!x.active) return joinErr(bi("أوقف الأستاذ هذا الباركود.", "The teacher stopped this QR."));
    if (!x.until || x.until.toMillis() < Date.now()) return joinErr(bi("انتهت صلاحية هذا الباركود. اطلب من أستاذك باركوداً جديداً.", "This QR has expired. Ask your teacher for a new one."));
    if ((x.used || 0) >= x.max) return joinErr(bi("اكتمل عدد الطلاب المسموح لهذا الباركود.", "This QR is full."));
    const old = await db.collection("studentRequests").doc(JOIN.em).get().then(d => d.exists ? d.data() : {}).catch(() => ({}));
    const F = [["name", "الاسم الرباعي", "Full name", 1], ["univ", "الجامعة", "University", 1], ["college", "الكلية", "College", 0], ["dept", "القسم", "Department", 1], ["sno", "الرقم الجامعي (إن وُجد)", "Student number (if any)", 0]];
    const v = k => esc(old[k] || (k === "name" ? (JOIN.u.displayName || "") : ""));
    $("me-qrjoin").innerHTML = card(`<h2 style="margin-top:0">🎓 ${bi("التسجيل طالباً موثّقاً", "Sign up as an approved student")}</h2>
      <p class="lead">${bi("باركود", "QR")}: <b>${esc(x.label || "")}</b>${x.byName ? ` · ${bi("من", "from")} ${esc(x.byName)}` : ""}</p>
      <form id="jf"><div class="row" style="flex-wrap:wrap">${F.map(([k, a, e, r]) => `<label style="flex:1 1 220px"><span>${bi(a, e)}${r ? " *" : ""}</span><input data-k="${k}" value="${v(k)}"${r ? " required" : ""} maxlength="120"></label>`).join("")}
      <label style="flex:1 1 160px"><span>${bi("المرحلة *", "Year *")}</span><select data-k="stage">${STAGES.map(([a, e]) => `<option value="${esc(a)}"${(x.stage || old.stage) === a ? " selected" : ""}>${bi(a, e)}</option>`).join("")}</select></label>
      <label style="flex:1 1 140px"><span>${bi("الشعبة *", "Section *")}</span><select data-k="section" required><option value="">${bi("— اختر —", "— choose —")}</option>${SECTIONS.map(([a, e]) => `<option value="${esc(a)}"${(x.section || old.section) === a ? " selected" : ""}>${bi(a, e)}</option>`).join("")}</select></label>
      <label style="flex:1 1 140px"><span>${bi("الدراسة *", "Study *")}</span><select data-k="shift" required><option value="">${bi("— اختر —", "— choose —")}</option>${SHIFTS.map(([a, e]) => `<option value="${esc(a)}"${(x.shift || old.shift) === a ? " selected" : ""}>${bi(a, e)}</option>`).join("")}</select></label></div>
      <button class="btn" type="submit">✅ ${bi("تسجيلي طالباً الآن", "Make me a student now")}</button> <button class="btn ghost" type="button" id="jf-x">${bi("إلغاء", "Cancel")}</button><p class="msg" id="jf-m" hidden></p></form>`);
    $("jf-x").onclick = () => { pend.set(""); scanBox(); };
    $("jf").onsubmit = async e => { e.preventDefault();
      const o = {by: x.by, code: c, via: "qr", at: firebase.firestore.FieldValue.serverTimestamp(), ay: X.acadYear()};
      $("jf").querySelectorAll("[data-k]").forEach(i => o[i.dataset.k] = i.value.trim().slice(0, 120));
      const m = $("jf-m"); m.hidden = false; m.className = "msg"; m.innerHTML = "…";
      try { const b = db.batch(); b.set(db.collection("approved").doc(JOIN.em), o); b.update(db.collection("joinCodes").doc(c), {used: firebase.firestore.FieldValue.increment(1)}); await b.commit(); X.roleCard(db, JOIN.em, "stu");
        db.collection("studentRequests").doc(JOIN.em).delete().catch(() => {});
        pend.set(""); JOIN.state = "has"; $("me-qrjoin").innerHTML = card(`<p class="msg ok" style="margin:0">🎉 ${bi("صرت طالباً موثّقاً. هذا ملفك.", "You are now an approved student. Here is your profile.")}</p>`);
        studentView(JOIN.u, o);
      } catch (er) { m.className = "msg err"; m.innerHTML = er.code === "permission-denied" ? bi("تعذّر التسجيل بهذا الباركود (ربما انتهى أو اكتمل). اطلب من أستاذك باركوداً جديداً.", "Could not sign up with this QR (it may have ended or filled). Ask your teacher for a new one.") : esc(er.code || String(er)); }
    };
  }

  // an activation code, redeemed in the portal project with the app account (same as on simulator pages)
  const redeem = async code => {
    const su = await X.siteUser; if (!su || !su.email) throw new Error("signin");
    code = String(code || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, ""); if (code.length < 10) throw new Error("bad");
    const fs = firebase.firestore(), em = su.email.toLowerCase(), vref = fs.collection("vouchers").doc(code), sref = fs.collection("subs").doc(em);
    let until = 0;
    await fs.runTransaction(async tx => {
      const v = await tx.get(vref); if (!v.exists) throw new Error("bad"); if (v.data().usedBy) throw new Error("used");
      const s = await tx.get(sref), cur = s.exists && s.data().until ? s.data().until.toMillis() : 0;
      until = Math.max(cur, Date.now()) + (v.data().months || 1) * 30 * 864e5;
      tx.set(sref, {until: firebase.firestore.Timestamp.fromMillis(until), code, by: "code", at: firebase.firestore.FieldValue.serverTimestamp()});
      tx.update(vref, {usedBy: em, usedAt: firebase.firestore.FieldValue.serverTimestamp()});
    });
    try { localStorage.setItem("mhk-sub:" + em, JSON.stringify(until)); } catch (e) {}
    return until;
  };
  const redeemErr = e => ({signin: bi("سجّل الدخول في التطبيق أولاً.", "Sign in to the app first."), bad: bi("الكود غير صحيح.", "Wrong code."), used: bi("هذا الكود مستعمل من قبل.", "This code was already used.")}[e && e.message] || bi("تعذّر التفعيل: ", "Could not activate: ") + esc((e && (e.code || e.message)) || ""));
  // simulator subscription (portal project) shown on every profile
  const subLine = async () => {
    try { const su = await X.siteUser; if (!su || !su.email) return "";
      const s = await firebase.firestore().collection("subs").doc(su.email.toLowerCase()).get(), until = s.exists && s.data().until ? s.data().until.toMillis() : 0;
      return card(`<h2 style="margin-top:0">🎮 ${bi("اشتراك المحاكيات", "Simulator subscription")}</h2>` + (until > Date.now()
        ? `<p class="msg ok" style="margin:0">${bi("فعّال حتى", "Active until")} <b>${new Date(until).toLocaleDateString(document.documentElement.dataset.lang === "en" ? "en-GB" : "ar-IQ")}</b></p>`
        : `<p style="margin:0">${bi("غير مشترك. المحاكيات المجانية متاحة لك، والمدفوعة بـ 1$ شهرياً.", "Not subscribed. Free simulators are open to you; the paid ones are $1 a month.")} <a class="btn" target="_blank" rel="noopener" href="https://wa.me/9647809908166?text=${encodeURIComponent("أرغب بالاشتراك في محاكيات بوابة الهندسة الكهربائية (1$ شهرياً). بريدي: " + su.email)}">${bi("اشترك عبر واتساب", "Subscribe on WhatsApp")}</a></p>`)
        + `<p style="margin:12px 0 4px">${bi("عندك كود تفعيل؟ (بعد الدفع عبر كي كارد يصلك على واتساب)", "Have an activation code? (sent on WhatsApp after a Qi Card payment)")}</p>
          <div class="row"><input id="me-vc" dir="ltr" maxlength="14" placeholder="XXXXXXXXXX" style="text-transform:uppercase;letter-spacing:2px"><button class="btn" type="button" id="me-vcb">${bi("تفعيل", "Activate")}</button></div><p class="msg" id="me-vcm" hidden></p>`);
    } catch (e) { return ""; }
  };
  let OFF = false;   // showing what this device kept, with no connection
  const offNote = () => OFF ? `<p class="msg" style="margin:0 0 8px">📴 ${bi("بدون اتصال: هذه آخر نسخة محفوظة على جهازك، وتتحدث حين يعود النت.", "Offline: this is the last copy kept on your device; it updates when the connection is back.")}</p>` : "";
  const keep = (k, h) => { try { localStorage.setItem(k, h); } catch (e) {} }, kept = k => { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } };
  EXA.auth().onAuthStateChanged(async u => {
    JOIN = {u: null, em: "", state: ""};
    if (!u) { scanBox(); $("me-body").innerHTML = ""; X.authBox($("me-auth"), bi("سجّل الدخول بنفس بريدك في التطبيق لترى ملفك.", "Sign in with the same email as in the app to see your profile.")); return; }
    $("me-auth").innerHTML = ""; $("me-qrjoin").innerHTML = "";
    const em = low(u.email), ver = u.emailVerified || (u.providerData || []).some(p => p.providerId === "google.com");
    if (!ver) { $("me-body").innerHTML = card(`<p class="msg err" style="margin:0">${X.gateMsg({why: "verify"})}</p>`); return; }
    const bl = await db.collection("blocked").doc(em).get().catch(() => null);
    if (bl && bl.exists) { $("me-body").innerHTML = card(`<p class="msg err" style="margin:0">${X.gateMsg({why: "blocked"})}</p>`); return; }
    if (X.isAdmin(u)) {   // the owner: every place he manages from, with the count of requests waiting
      const A = "/exam/teacher.html?admin#tab=", L = [
        [A + "req", "📥", "الطلبات الجديدة", "New requests", "req"], [A + "alerts", "🚨", "التنبيهات", "Alerts", "al"], [A + "qr", "📷", "باركود تسجيل الطلاب", "Student sign-up QR", ""],
<<<<<<< ours
        [A + "stu", "🎓", "الطلاب الموثّقون", "Verified students", ""], [A + "staff", "👨‍🏫", "الأساتذة والصلاحيات", "Teachers and permissions", ""],
        [A + "crd", "🗂️", "المقررون", "Coordinators", ""], ["/exam/coordinator.html", "🏛️", "لوحات الأقسام", "Department dashboards", ""], [A + "users", "👥", "المستخدمون", "Users", ""], [A + "sims", "🎮", "المحاكيات والاشتراك والأكواد", "Simulators, subscriptions, codes", ""],
        ["/exam/teacher.html", "📝", "لوحة الامتحانات الذكية", "Smart Exams dashboard", ""], ["/team/#all", "🗂️", "كل المجاميع", "All groups", ""], ["/admin.html", "📊", "لوحة الموقع", "Site dashboard", ""], [A + "roles", "🗃️", "سجل الصفات: كل الطلاب والأساتذة والمقررين", "Everyone by role", ""]];
=======
        [A + "stu", "🎓", "الطلاب الموثّقون", "Verified students", ""], [A + "tchs", "👨‍🏫", "كل الأساتذة", "All teachers", ""], [A + "crs", "🏫", "كل المقررات والشُّعب", "All courses and sections", ""], [A + "staff", "🔑", "الأساتذة والصلاحيات", "Teachers and permissions", ""],
        [A + "users", "👥", "المستخدمون", "Users", ""], [A + "sims", "🎮", "المحاكيات والاشتراك والأكواد", "Simulators, subscriptions, codes", ""],
        ["/exam/teacher.html", "📝", "لوحة الامتحانات الذكية", "Smart Exams dashboard", ""], ["/team/#all", "🗂️", "كل المجاميع", "All groups", ""], ["/admin.html", "📊", "لوحة الموقع", "Site dashboard", ""]];
>>>>>>> theirs
      $("me-body").innerHTML = card(`<h2 style="margin-top:0">🛡️ ${bi("المطور", "Developer")}</h2><p>${bi("لديك كل الصلاحيات: توثيق الطلاب والأساتذة، والبنوك، والامتحانات. اختر ما تريد إدارته:", "You have every permission. Choose what to manage:")}</p>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px">${L.map(([h, ic, a, e, k]) => `<a class="btn${k ? "" : " ghost"}" href="${h}" style="justify-content:flex-start;text-align:start">${ic} ${bi(a, e)}${k ? ` <b id="me-${k}" style="margin-inline-start:auto;background:#fff;color:#b3261e;border-radius:999px;padding:0 9px">…</b>` : ""}</a>`).join("")}</div>`)
        + (window.MHKVIEWAS ? card(`<h2 style="margin-top:0" id="view">👁️ ${bi("معاينة الصفحات كما يراها غيرك", "Preview pages as others see them")}</h2>${MHKVIEWAS.card()}`) : "");
      Promise.all(["studentRequests", "teacherRequests"].map(c => db.collection(c).where("status", "==", "pending").get().then(q => q.size)))
        .then(([a, b]) => { const n = a + b, el = $("me-req"); if (el) { el.textContent = n; if (!n) el.style.color = "#1f7a5a"; } }).catch(() => { const el = $("me-req"); if (el) el.remove(); });
      return; }
    subLine().then(h => { $("me-sub").innerHTML = h; const b = $("me-vcb"); if (!b) return;
      b.onclick = async () => { const m = $("me-vcm"); m.hidden = false;
        try { const t = await redeem($("me-vc").value); m.className = "msg ok"; m.innerHTML = bi(`✅ فُعّل اشتراكك حتى ${new Date(t).toLocaleDateString("ar-IQ")}.`, `✅ Subscribed until ${new Date(t).toLocaleDateString("en-GB")}.`); }
        catch (e) { m.className = "msg err"; m.innerHTML = redeemErr(e); } }; });
    // the approval records, kept on this device: with no connection a student or teacher still sees their own page, never the request forms
    const KR = "mhk-appr:" + em, doc = x => ({exists: !!x, data: () => x});
    let t, a;
    try { const g = c => db.collection(c).doc(em).get().then(x => x.exists ? x.data() : null);
      const [tx, ax] = await Promise.all([g("teachers"), g("approved")]); t = doc(tx); a = doc(ax);
      try { localStorage.setItem(KR, JSON.stringify({t: tx, a: ax})); } catch (e) {}
    } catch (e) {
      let c = null; try { c = JSON.parse(localStorage.getItem(KR) || "null"); } catch (x) {}
      if (!c) { $("me-body").innerHTML = card(`<p class="msg err" style="margin:0">📴 ${bi("لا يوجد اتصال بالإنترنت. افتح هذه الصفحة مرة والنت شغّال لتُحفظ على جهازك وتعمل بعدها بدون نت.", "No internet connection. Open this page once while online so it is saved on your device and works offline afterwards.")}</p>`); return; }
      t = doc(c.t); a = doc(c.a); OFF = true;
    }
    JOIN = {u, em, state: (t && t.exists) || (a && a.exists) ? "has" : "free"};
    joinFlow();
    if (t && t.exists) return teacherView(t.data());
    if (a && a.exists) return studentView(u, a.data());
    return chooseView(u, em);
  });

  function teacherView(p) {
    // the profile card above (exam/profile.js) already shows the name, the badge, the details and the dashboard button; this one
    // stays only when that card could not be drawn (no connection)
    window.MHKSubj = p.examSubj || ""; const sj = $("pf-subj"); if (sj && p.examSubj) sj.innerHTML = `${bi("المادة:", "Subject:")} <b>${esc(p.examSubj)}</b>`;
    $("me-body").innerHTML = `<div class="me-tch">` + card(`<h2 style="margin-top:0">👨‍🏫 ${esc(p.title || "")} ${esc(p.name || "")} <span class="tag">${bi("أستاذ موثّق", "Verified teacher")}</span></h2>${X.verifiedMsg("tch")}
      <p>${esc([p.inst, p.college, p.dept].filter(Boolean).join(" · "))}</p><p>${esc([p.gen, p.spec].filter(Boolean).join(" · "))}</p>
      ${p.examSubj ? `<p>${bi("المادة:", "Subject:")} <b>${esc(p.examSubj)}</b></p>` : ""}
      <a class="btn" href="/exam/teacher.html">${bi("لوحة الأستاذ", "Teacher dashboard")}</a>`) + `</div>`;
  }

  function studentView(u, p) {
    $("me-body").innerHTML = card(`<h2 style="margin-top:0">🎓 ${esc(p.name || "")} <span class="tag">${bi("طالب موثّق", "Verified student")}</span></h2>${X.verifiedMsg("stu")}
        <p>${esc([p.univ, p.college, p.dept].filter(Boolean).join(" · "))}</p>
        <p>${bi("المرحلة:", "Year:")} <b>${esc(p.stage || "")}</b>${p.sno ? ` · ${bi("الرقم الجامعي:", "No.:")} <b dir="ltr">${esc(p.sno)}</b>` : ""}</p>
        <p style="opacity:.75" dir="ltr">${esc(u.email || "")}</p>`)
      + card(`<h2 style="margin-top:0">📝 ${bi("الامتحانات المفتوحة الآن", "Exams open now")}</h2><div id="me-ex"></div>`)
      + card(`<h2 style="margin-top:0">📚 ${bi("المقررات الدراسية المسجَّلة", "Registered courses")}</h2><p class="lead" style="margin-top:0">${bi("المقررات التي انضممت إليها أو أضافك إليها أساتذتك، مع الشعبة واسم الأستاذ.", "The courses you joined or your teachers added you to, with the section and the teacher.")}</p><div id="me-cls">…</div>
        <div class="row" style="margin-top:8px"><label>${bi("رمز الانضمام من أستاذك", "Join code from your teacher")}<input type="text" id="me-code" dir="ltr" maxlength="8" style="text-transform:uppercase"></label><button class="btn" type="button" id="me-join">${bi("طلب الانضمام", "Ask to join")}</button></div><p class="msg" id="me-cm" hidden></p>`)
      + card(`<h2 style="margin-top:0">📊 ${bi("كشف درجاتي", "My mark sheet")}</h2><p class="lead" style="margin-top:0">${bi("كل امتحان وكويز موثّق هنا: المقرر، المرحلة، الشعبة، النوع، التاريخ والدرجة. يراه أنت وأستاذ الشعبة والمطوّر فقط.", "Every exam and quiz on record: subject, year, class, type, date and mark. Seen by you, the class teacher and the developer only.")}</p>
        <div id="me-sheet" style="overflow-x:auto">…</div>`)
      + card(`<h2 style="margin-top:0">📬 ${bi("رسائل الدرجات من أساتذتك", "Mark messages from your teachers")}</h2><button class="btn ghost" type="button" id="me-export" disabled>${bi("تصدير درجاتي", "Export my marks")}</button><div id="me-sum"></div><div id="me-msgs">${bi("جارٍ التحميل…", "Loading…")}</div>`)
      ;
    // every course the student is in: by its join code, its QR, or added by the teacher; follows the changes by itself
    // My part of the section dashboard: my lab board and its members, my classmates (names only, from the roster the
    // teacher keeps on the section), my attendance and my graded reports. Nothing about a classmate but the name.
    const sectionMine = async (ref, x) => {
      const R = Array.isArray(x.roster) ? x.roster : [], me = R.find(r => r.u === u.uid), g = me ? me.g : 0, SNv = window.SiteNav;
      const nm = r => SNv && SNv.nameHTML && r.lv >= 2 ? SNv.nameHTML(r.n, "stu", Math.min(+r.lv, 5), esc(r.n)) : esc(r.n);
      const mates = g ? R.filter(r => r.g === g && r.u !== u.uid) : [];
      const [L, rep] = await Promise.all([ref.collection("lectures").get().then(q => q.docs.map(d => ({id: d.id, ...d.data()}))).catch(() => []), ref.collection("reports").doc(u.uid).get().then(d => (d.data() || {}).exps || {}).catch(() => ({}))]);
      const done = L.filter(l => l.status === "closed"), ins = await Promise.all(done.map(l => ref.collection("lectures").doc(l.id).collection("in").doc(u.uid).get().then(d => (d.exists ? d.data().st || "p" : "a")).catch(() => "")));
      const pres = ins.filter(v => v && v !== "a").length, abs = ins.filter(v => v === "a").length;
      const LX = window.LAB_EXPS || [], en = n => { const [lab, i] = n.split(":"), L2 = LX.find(l => l[0] === lab), e = L2 && L2[3] && L2[3][i - 1]; return e ? bi(esc(e[0]), esc(e[1] || e[0])) : esc(n); };
      const graded = Object.entries(rep).filter(([, v]) => v && v.s === "g" && v.m != null);
      return `<details style="margin-top:8px"><summary style="cursor:pointer;font-weight:700">👥 ${bi("شعبتي وزملائي", "My section and classmates")}</summary>
        <p style="margin:6px 0">${bi(`أنت في ${esc([x.name, x.section && "شعبة " + x.section, x.shift].filter(Boolean).join(" · "))}، بإشراف الأستاذ ${esc(String(x.teacher || "").replace(/^\s*(ال)?[اأ]ستاذ\s*:?\s*/, ""))}.`, `You are in ${esc([x.name, x.section && "section " + x.section].filter(Boolean).join(" · "))}, supervised by ${esc(x.teacher || "")}.`)}</p>
        ${g ? `<div style="border:1.5px solid #0b4f6c;border-radius:12px;padding:8px 12px;margin:6px 0"><b>🔧 ${bi(`مجموعتك: لوحة المختبر رقم ${g}`, `Your group: lab board ${g}`)}</b><div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px"><span style="border-radius:999px;padding:2px 10px;background:#0b4f6c;color:#fff">${bi("أنت", "You")}</span>${mates.map(r => `<span style="border:1px solid rgba(127,127,127,.4);border-radius:999px;padding:2px 10px">${nm(r)}</span>`).join("")}</div></div>` : `<p style="opacity:.75;margin:6px 0">${bi("لم يوزّعك أستاذك على لوحة مختبر بعد.", "Your teacher has not placed you on a lab board yet.")}</p>`}
        ${R.length ? `<p style="margin:8px 0 4px"><b>${bi(`زملاء الشعبة (${R.length})`, `Classmates (${R.length})`)}</b></p><div style="display:flex;flex-wrap:wrap;gap:6px">${R.map(r => `<span style="border:1px solid rgba(127,127,127,.3);border-radius:999px;padding:2px 10px;${r.u === u.uid ? "font-weight:800" : ""}">${nm(r)}${r.g ? ` <small style="opacity:.65">· ${r.g}</small>` : ""}</span>`).join("")}</div>` : ""}
        ${done.length ? `<p style="margin:8px 0 0">🗓️ ${bi(`حضورك: ${pres} من ${done.length} محاضرة${abs ? `، وغبت ${abs}` : ""}.`, `Attendance: ${pres} of ${done.length} lectures${abs ? `, absent ${abs}` : ""}.`)}${abs >= 3 ? ` ⚠️ ${bi("انتبه لغيابك.", "Mind your absences.")}` : ""}</p>` : ""}
        ${graded.length ? `<p style="margin:8px 0 4px"><b>📝 ${bi("درجات تقاريرك", "Your report marks")}</b></p>${graded.map(([k, v]) => `<div>${en(k)}: <b>${v.m}/${v.w || 10}</b></div>`).join("")}` : ""}
      </details>`;
    };
    const drawCls = async q => {
      try { if (q.empty) { keep("mhk-cls-html:" + u.uid, ""); $("me-cls").innerHTML = `<p style="opacity:.75;margin:0">${bi("لا توجد مقررات مسجَّلة بعد. امسح باركود الشعبة من أستاذك أو اكتب رمز الانضمام.", "No courses yet. Scan your teacher's section QR or type the join code.")}</p>`; return; }
        const rows = await Promise.all(q.docs.map(async d => { const c = await d.ref.parent.parent.get().catch(() => null); if (c && !c.exists) return "";
          const x = c ? c.data() : {}, st = d.data().status, more = st === "approved" && c ? await sectionMine(c.ref, x).catch(() => "") : "", T = {approved: ["#1f7a5a", "✅ مسجَّل", "✅ Registered"], rejected: ["#b3261e", "✖ لم يُقبل الطلب", "✖ Not accepted"]}[st] || ["#8a5a00", "⏳ بانتظار موافقة الأستاذ", "⏳ Waiting for the teacher"];
          return `<div style="margin:8px 0;padding:10px 12px;border:1px solid rgba(127,127,127,.3);border-inline-start:4px solid ${T[0]};border-radius:12px"><b>${esc(x.subjectName || x.name || "")}</b>
            <div style="opacity:.8;font-size:.92em">${esc([x.subjectName ? x.name : "", x.stage && (document.documentElement.dataset.lang === "en" ? "Year " : "المرحلة ") + x.stage, String(x.name || "").includes(x.shift) ? "" : x.shift, x.teacher].filter(Boolean).join(" · "))}</div><small style="font-weight:700">${bi(T[1], T[2])}</small>${d.data().asst ? ` <small style="background:#c58a00;color:#fff;border-radius:999px;padding:0 8px">🎖️ ${bi("رشّحك أستاذك «طالباً مساعداً» في هذه الشعبة", "Your teacher named you this section's student assistant")}</small>` : ""}${more}</div>`; }));
        $("me-cls").innerHTML = (rows.join("") || `<p style="opacity:.75;margin:0">${bi("لا توجد مقررات مسجَّلة بعد.", "No courses yet.")}</p>`) + `<p style="margin:10px 0 0"><a class="btn ghost" href="/exam/attendance.html">📋 ${bi("سجل حضور المختبر", "Lab attendance")}</a> <a class="btn ghost" href="/exam/safety.html">🛡️ ${bi("اختبار السلامة المختبرية", "Lab safety test")}</a> <a class="btn ghost" href="/exam/booking.html">🗓️ ${bi("حجز لوحات المختبر", "Lab board booking")}</a></p>`; keep("mhk-cls-html:" + u.uid, $("me-cls").innerHTML);
      } catch (e) { clsErr(e); } };
    const clsErr = e => { const h = kept("mhk-cls-html:" + u.uid); if ($("me-cls")) $("me-cls").innerHTML = h ? (offNote() || `<p class="msg" style="margin:0 0 8px">📴 ${bi("بدون اتصال: آخر نسخة محفوظة.", "Offline: last saved copy.")}</p>`) + h : esc(e.code || String(e)); };
    const live = openExams(u);
    db.collectionGroup("members").where("uid", "==", u.uid).onSnapshot(q => { drawCls(q); live(q.docs.filter(d => d.data().status === "approved").map(d => d.ref.parent.parent)); }, clsErr);
    classJoin(u, () => p.name || u.displayName || "", $("me-code"), $("me-join"), $("me-cm"), 1);
    const CLS_OF = {}, yearName = v => ar() && ["", "الأولى", "الثانية", "الثالثة", "الرابعة", "الخامسة"][+v] || String(v);
    const seen = (() => { try { return JSON.parse(localStorage.getItem("exam-seen-msgs") || "{}"); } catch (e) { return {}; } })();
    const KM = "mhk-marks:" + u.uid;
    { const h = kept(KM); if (h) { try { const o = JSON.parse(h); $("me-msgs").innerHTML = `<p class="msg" style="margin:0 0 8px">📴 ${bi("آخر نسخة محفوظة على جهازك؛ تتحدث حين يتصل الجهاز بالنت.", "Last copy kept on your device; it updates once online.")}</p>` + o.m; $("me-sheet").innerHTML = o.s; $("me-sum").innerHTML = o.u; } catch (e) {} } }
    db.collection("examResults").doc(u.uid).collection("r").orderBy("at", "desc").limit(100).onSnapshot(q => {
      $("me-export").disabled = q.empty;
      $("me-export").onclick = () => X.csv([["Exam","Score","Total","Mark","Weight"],...q.docs.map(d=>{const r=d.data();return [r.title?.ar||r.title?.en||"",r.score,r.total,r.mark,r.weight];})], "my-marks.csv");
      if (q.empty) { keep(KM, ""); $("me-msgs").innerHTML = `<p style="opacity:.75">${bi("لا توجد درجات بعد. ستصلك هنا رسالة بعد كل امتحان يصحّحه أستاذك.", "No marks yet. A message arrives here after each exam your teacher marks.")}</p>`; $("me-sum").innerHTML = ""; return; }
      let sumPct = 0, n = 0;
      // marks grouped by class: each result carries classId (older ones: read it from the exam)
      const one = d => { const r = d.data(), ty = X.typeName(r.type), t = r.title || {}, isNew = !seen[d.id];
        if (r.total) { sumPct += r.score / r.total; n++; }
        return `<div style="margin:10px 0;padding:12px;border:1px solid rgba(127,127,127,.3);border-radius:12px${isNew ? ";border-color:#d9692e" : ""}">
          ${isNew ? `<span class="tag" style="background:#d9692e;color:#fff">${bi("جديد", "New")}</span> ` : ""}<b>${bi(esc(t.ar || ""), esc(t.en || ""))}</b> · ${bi(esc(ty[0]), esc(ty[1]))}
          <div style="opacity:.75;font-size:.9em">${bi("من:", "From:")} ${esc(r.from || bi("أستاذ المادة", "Your teacher"))}${r.at ? " · " + fmt(r.at) : ""}</div>
          <div style="margin-top:6px">${bi("الدرجة", "Mark")}: <b>${r.mark ?? "—"}</b> ${bi("من", "of")} ${r.weight ?? "—"} · ${r.score}/${r.total}
          ${r.nP != null ? ` · ${bi("العملي", "Practical")} ${r.sP}/${r.nP} · ${bi("النظري", "Theory")} ${r.sT}/${r.nT}` : ""}</div></div>`; };
      const rows = q.docs.map(d => ({d, html: one(d)}));
      (async () => {
        const groups = {}, GN = {};   // GN: exams given inside a work group, listed under the group with their subject
        for (const {d, html} of rows) { let c = d.data().classId;
          if (c === undefined) { c = CLS_OF[d.id]; if (c === undefined) { const e = await db.collection("exams").doc(d.id).get().catch(() => null); c = CLS_OF[d.id] = (e && e.exists && e.data().classId) || ""; } }
          const r0 = d.data(); if (!c && r0.groupId) { c = "g:" + r0.groupId; GN[c] = {name: r0.groupName, subjectName: r0.subject, teacher: r0.from, grp: 1}; }
          (groups[c || ""] = groups[c || ""] || []).push(html); }
        const names = {}; await Promise.all(Object.keys(groups).filter(Boolean).map(async c => { if (GN[c]) { names[c] = GN[c]; return; } const x = await db.collection("classes").doc(c).get().catch(() => null); names[c] = x && x.exists ? x.data() : x ? {} : {unk: 1}; }));   // unk: could not be read (not the same as deleted)
        // a class deleted since: its name comes from the copy kept in the mark itself
        q.docs.forEach(d => { const r = d.data(), c = r.classId; if (c && names[c] && !names[c].name && r.cls) names[c] = {name: r.cls.name, stage: r.cls.stage, subjectName: r.cls.subject, teacher: r.from}; });
        // the sheet: one row per exam, oldest first, like the teacher's grade sheet
        const R = [...q.docs].reverse().map(d => { const r = d.data(), c = CLS_OF[d.id] || r.classId || (r.groupId ? "g:" + r.groupId : ""), k0 = names[c] || (r.groupId ? {name: r.groupName, subjectName: r.subject} : {}), k = k0.name ? k0 : {...(r.cls || {}), ...k0}, ty = X.typeName(r.type), t = r.title || {};
          const dt = r.at && r.at.toDate ? r.at.toDate() : null;
          return {sub: r.subject || k.subjectName || "", stage: yearName(k.stage || r.stage || p.stage || ""), cls: k.name || "", ex: (ar() ? t.ar : t.en) || t.ar || t.en || "", ty: ar() ? ty[0] : ty[1],
            date: dt ? dt.toLocaleDateString(ar() ? "ar-IQ" : "en-GB", {timeZone: "Asia/Baghdad"}) : "", mark: r.mark ?? "", w: r.weight ?? "", sc: `${r.score}/${r.total}`, pct: r.total ? Math.round(r.score / r.total * 100) + "%" : "", from: r.from || ""}; });
        const H = [["المقرر", "Course"], ["المرحلة", "Year"], ["الشعبة", "Section"], ["الامتحان", "Exam"], ["النوع", "Type"], ["التاريخ", "Date"], ["الدرجة", "Mark"], ["من", "Out of"], ["الإجابات", "Answers"], ["النسبة", "%"], ["الأستاذ", "Teacher"]];
        const K = ["sub", "stage", "cls", "ex", "ty", "date", "mark", "w", "sc", "pct", "from"];
        $("me-sheet").innerHTML = R.length ? `<table style="width:100%;border-collapse:collapse;font-size:.92em;min-width:820px"><thead><tr>${H.map(h => `<th style="text-align:start;padding:6px 10px;border-bottom:2px solid rgba(127,127,127,.4);white-space:nowrap">${bi(h[0], h[1])}</th>`).join("")}</tr></thead>
          <tbody>${R.map(x => `<tr>${K.map(k => `<td style="padding:6px 10px;border-bottom:1px solid rgba(127,127,127,.2)${/^(date|mark|w|sc|pct)$/.test(k) ? ";white-space:nowrap" : ""}${k === "mark" ? ";font-weight:700" : ""}"><bdi${/^(date|sc|pct)$/.test(k) ? ' dir="ltr"' : ""}>${esc(x[k])}</bdi></td>`).join("")}</tr>`).join("")}</tbody></table>
          <p style="margin:10px 0 0"><button class="btn ghost" type="button" id="me-sheetx">📥 ${bi("تنزيل الكشف (Excel)", "Download sheet (Excel)")}</button></p>` : `<p style="opacity:.75;margin:0">${bi("لا توجد درجات بعد.", "No marks yet.")}</p>`;
        if (R.length) $("me-sheetx").onclick = () => X.csv([H.map(h => ar() ? h[0] : h[1]), ...R.map(x => K.map(k => x[k]))], "mark-sheet.csv");
        $("me-msgs").innerHTML = Object.keys(groups).sort((x, y) => (x ? 0 : 1) - (y ? 0 : 1)).map(c => `<div style="margin:14px 0 4px;font-weight:700">${c
          ? `${names[c].grp ? "👥" : "🏫"} ${names[c].name || names[c].grp ? esc(names[c].name || "") : (names[c].unk ? bi("شعبة تعذّرت قراءة بياناتها", "Class details unavailable") : bi("شعبة محذوفة", "Deleted class"))}${names[c].subjectName ? " · " + esc(names[c].subjectName) : ""}${names[c].teacher ? ` <small style="opacity:.7">(${esc(names[c].teacher)})</small>` : ""}`
          : `📄 ${bi("امتحانات خارج الشُّعب", "Exams outside class sections")}`}</div>${groups[c].join("")}`).join("");
        keep(KM, JSON.stringify({m: $("me-msgs").innerHTML, s: $("me-sheet").innerHTML.replace(/<p style="margin:10px 0 0"><button[^]*?<\/p>/, ""), u: $("me-sum").innerHTML}));
      })();
      $("me-sum").innerHTML = `<p>${bi(`عدد الامتحانات: <b>${q.size}</b> · معدّل الإجابات الصحيحة: <b>${n ? Math.round(sumPct / n * 100) : 0}%</b>`, `Exams: <b>${q.size}</b> · average correct: <b>${n ? Math.round(sumPct / n * 100) : 0}%</b>`)}</p>`;
      q.docs.forEach(d => seen[d.id] = 1); try { localStorage.setItem("exam-seen-msgs", JSON.stringify(seen)); } catch (e) {}
    }, e => { if (!kept(KM)) $("me-msgs").innerHTML = esc(e.code || String(e)); });
  }

  async function chooseView(u, em) {
    const r = await db.collection("studentRequests").doc(em).get().catch(() => null), old = r && r.exists ? r.data() : null;
    if (old && old.status === "pending") {
      $("me-body").innerHTML = card(`<p class="msg ok" style="margin-top:0">⏳ ${bi("طلب توثيق حسابك طالباً قيد المراجعة. سيصبح لك ملف كامل حين يوافق المطور.", "Your student request is under review.")}</p>${reqForm(old)}`);
      return bindForm(em);
    }
    $("me-body").innerHTML = card(`<h2 style="margin-top:0">${bi("من أنت؟", "Who are you?")}</h2>
      ${old && old.status === "rejected" ? `<p class="msg err">${bi("لم تتم الموافقة على طلبك السابق. تستطيع تعديله وإرساله من جديد.", "Your previous request was not approved. You can edit and send it again.")}</p>` : ""}
      <p class="lead">${bi("كل مستخدم للتطبيق يستفيد من محتواه. أما الملف الكامل (الامتحانات، والدرجات، والصفوف) فهو للطالب أو الأستاذ الموثّق فقط.", "Every app user can use its content. The full profile (exams, marks, classes) is for approved students and teachers only.")}</p>
      <div class="row" style="flex-wrap:wrap">
        <button class="btn" type="button" id="me-stu">🎓 ${bi("أنا طالب", "I am a student")}</button>
        <a class="btn ghost" href="/exam/teacher.html">👨‍🏫 ${bi("أنا أستاذ", "I am a teacher")}</a>
        <a class="btn ghost" href="/">👤 ${bi("مستخدم عادي", "Regular user")}</a></div><div id="me-form"></div>`);
    $("me-stu").onclick = () => { $("me-form").innerHTML = reqForm(old); bindForm(em); };
    if (location.hash === "#student") $("me-stu").click();
    classJoinCard(u, em);
  }
  // a registered user joins a teacher's class with its join code; when the class teacher accepts, the account
  // becomes a verified student (blue mark), with no separate request to the owner
  async function classJoinCard(u, em) {
    const mine = await db.collectionGroup("members").where("uid", "==", u.uid).get().catch(() => null);
    const pend = mine ? mine.docs.filter(d => d.data().status === "pending") : [];
    const names = await Promise.all(pend.map(d => d.ref.parent.parent.get().then(c => c.exists ? c.data() : {}).catch(() => ({}))));
    const had = Object.assign({}, ...await Promise.all([db.collection("studentRequests").doc(em), db.collection("profiles").doc(u.uid)].map(r => r.get().then(d => Object.fromEntries(Object.entries(d.data() || {}).filter(([k, v]) => /^(stage|section|shift)$/.test(k) && v))).catch(() => ({})))));
    $("me-body").insertAdjacentHTML("beforeend", card(`<h2 style="margin-top:0">🏫 ${bi("الانضمام إلى شعبة دراسية", "Join a class section")}</h2>
      <p class="lead" style="margin-top:0">${bi("اكتب رمز الانضمام الذي أعطاك إياه أستاذ المادة. حين يقبلك يصير حسابك <b>طالباً موثّقاً</b> بالعلامة الزرقاء تلقائياً.", "Type the join code from your teacher. Once accepted, your account becomes a <b>verified student</b> with the blue mark.")}</p>
      ${pend.length ? `<p class="msg">${pend.map((d, i) => `⏳ ${esc(names[i].name || "")}${names[i].teacher ? " · " + esc(names[i].teacher) : ""}`).join("<br>")}<br>${bi("بانتظار موافقة الأستاذ.", "Waiting for the teacher.")}</p>` : ""}
      <div class="row"><label>${bi("رمز الانضمام", "Join code")}<input type="text" id="cj-code" dir="ltr" maxlength="8" style="text-transform:uppercase"></label>
      <label>${bi("اسمك الرباعي", "Full name")}<input type="text" id="cj-name" maxlength="80" value="${esc(u.displayName || "")}"></label>
      ${[["stage", "المرحلة", "Year"], ["section", "الشعبة", "Section"], ["shift", "الدراسة", "Study"]].map(([k, a, e]) => `<label>${bi(a, e)}<select id="cj-${k}"><option value="">${bi("— اختر —", "— choose —")}</option>${OPTS[k].map(([x, y]) => `<option value="${esc(x)}"${had[k] === x ? " selected" : ""}>${bi(x, y)}</option>`).join("")}</select></label>`).join("")}
      <button class="btn" type="button" id="cj-go">${bi("طلب الانضمام", "Ask to join")}</button></div><p class="msg" id="cj-m" hidden></p>`));
    classJoin(u, () => $("cj-name").value, $("cj-code"), $("cj-go"), $("cj-m"), 0, () => ({stage: $("cj-stage").value, section: $("cj-section").value, shift: $("cj-shift").value}));
  }
  // The exams this student can enter now. A teacher's new exam leaves its code in the section's record (classes/{cid}.live);
  // the exam itself says the rest: course, type, date, time and state. Once it ends, is handed in or its time is over, there is no way in.
  // An exam meant for other students is refused by the database and never shown.
  function openExams(u) {
    const CS = {}, EX = {}, ms = t => t && t.toMillis ? t.toMillis() : 0, L = document.documentElement;
    const hm = t => new Intl.DateTimeFormat(L.dataset.lang === "en" ? "en-GB" : "ar-IQ", {hour: "numeric", minute: "2-digit", timeZone: "Asia/Baghdad"}).format(new Date(t));
    const day = t => new Intl.DateTimeFormat(L.dataset.lang === "en" ? "en-GB" : "ar-IQ", {weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Baghdad"}).format(new Date(t));
    const isOpen = o => { const x = o.x, n = Date.now(), dur = (+x.dur || 0) * 6e4; if (!x || x.lobby) return false;
      if (x.status === "open") return n - ms(x.created) < 864e5;
      if (x.status === "hybrid") return n - ms(x.created) < dur + 72e5;
      return x.status === "running" && (!ms(x.startAt) || n < ms(x.startAt) + dur + (+((o.a || {}).extra) || 0) * 6e4 + (+x.qtx || 0) * 1e3 + 2e4); };
    const draw = () => { const el = $("me-ex"); if (!el) return;
      const A = Object.entries(EX).filter(([, o]) => o.x && isOpen(o)).sort((a, b) => ms(b[1].x.created) - ms(a[1].x.created));
      el.innerHTML = A.map(([sid, o]) => { const x = o.x, c = o.c || {}, run = x.status === "running", done = o.a && o.a.done, t = x.title || {}, ty = X.typeName(x.type), hyb = x.status === "hybrid", scan = hyb || (x.rot && !o.a), at = ms(run ? x.startAt : x.created) || Date.now(), sub = x.subject || c.subjectName;
        const row = (a, e, v) => v ? `<div style="flex:1 1 200px"><small style="opacity:.75;display:block">${bi(a, e)}</small><b>${v}</b></div>` : "";
        return `<div data-ex="${esc(sid)}" style="margin:8px 0;padding:14px;border:1px solid rgba(127,127,127,.3);border-inline-start:5px solid ${done ? "#6b7280" : "#1f7a5a"};border-radius:12px">
          <div style="display:flex;flex-wrap:wrap;gap:10px">${row("المقرر", "Course", esc(sub || t.ar || ""))}${row("الأستاذ", "Teacher", esc(c.teacher || ""))}${row("نوع الامتحان", "Exam type", bi(esc(ty[0]), esc(ty[1])))}${row("محتوى الأسئلة", "Questions from", sub && t.ar && t.ar !== sub ? bi(esc(t.ar), esc(t.en || t.ar)) : "")}
          ${row("التاريخ", "Date", esc(day(at)))}${row("مدة الامتحان", "Duration", bi(`${+x.dur || 0} دقيقة`, `${+x.dur || 0} min`))}${row("الحالة", "State", run ? bi(`🟢 جارٍ منذ ${hm(at)}، وينتهي ${hm(at + ((+x.dur || 0) + (+((o.a || {}).extra) || 0)) * 6e4 + (+x.qtx || 0) * 1e3)}`, `🟢 Running since ${hm(at)}, ends ${hm(at + ((+x.dur || 0) + (+((o.a || {}).extra) || 0)) * 6e4 + (+x.qtx || 0) * 1e3)}`) : hyb ? bi(`🟢 مفتوح منذ ${hm(at)}`, `🟢 Open since ${hm(at)}`) : bi(`🟡 التسجيل مفتوح منذ ${hm(at)}، ولم يبدأ الأستاذ الامتحان بعد`, `🟡 Registration open since ${hm(at)}; not started yet`))}</div>
          <p style="margin:12px 0 0">${done ? `✅ ${bi("سُلّمت إجاباتك. تصلك الدرجة بعد اعتماد الأستاذ.", "Your answers are in. The mark arrives after the teacher approves it.")}` : scan ? `<a class="btn blue" href="/exam/">📷 ${bi("مسح باركود الامتحان من شاشة المختبر", "Scan the exam code on the lab screen")}</a>`
            : `<a class="btn blue" href="/exam/#j=${encodeURIComponent(sid)}">${o.a ? bi("متابعة الامتحان", "Continue the exam") : bi(`دخول امتحان: ${esc(sub || t.ar || "")}`, `Enter exam: ${esc(sub || t.en || "")}`)}</a>`}</p></div>`; }).join("")
        || `<p style="opacity:.75;margin:0">${bi("لا يوجد امتحان مفتوح لك الآن. حين يفتح أستاذك امتحاناً لشعبتك تظهر تفاصيله هنا، ويختفي عند انتهائه.", "No exam is open for you now. When your teacher opens one for your section its details appear here, and it goes away when it ends.")}</p><p style="margin:10px 0 0"><a class="btn ghost" href="/exam/">📷 ${bi("مسح باركود الامتحان من شاشة المختبر", "Scan the exam code on the lab screen")}</a></p>`; };
    const add = (sid, c) => { if (EX[sid]) { if (c) EX[sid].c = c; return; } const o = EX[sid] = {c}, r = db.collection("exams").doc(sid);
      r.onSnapshot(d => { o.x = d.exists ? d.data() : null; draw(); }, () => { delete EX[sid]; draw(); });   // not for this student, or deleted
      r.collection("att").doc(u.uid).onSnapshot(d => { o.a = d.exists ? d.data() : null; draw(); }, () => {}); };
    // an exam entered on this device by its QR (chosen students, a work group)
    try { const k = JSON.parse(localStorage.getItem("exam-last") || "null"); if (k && k.u === u.uid && Date.now() - k.t < 864e5) add(k.s, null); } catch (e) {}
    draw(); setInterval(draw, 2e4);
    return refs => refs.forEach(r => { if (CS[r.id]) return; CS[r.id] = 1;
      r.onSnapshot(d => { const c = d.exists ? d.data() : {}; Object.entries(c.live || {}).forEach(([sid, t]) => { if (Date.now() - t < 864e5) add(sid, c); }); draw(); }, () => { delete CS[r.id]; }); });
  }
  // asking to join a section: its code typed, its QR scanned here, or the QR opened with the phone's camera (/account.html?class=CODE)
  // The section is checked against the student's profile first: another year, section or study is refused with the reason;
  // a verified student whose details match is in at once; an account not verified yet waits for the teacher.
  function classJoin(u, nameOf, inp, btn, m, ver, ownOf) {   // ver: verified already, the name and details come from the profile; ownOf: details chosen on the card
    const say = (h, ok) => { m.hidden = false; m.className = "msg " + (ok ? "ok" : "err"); m.innerHTML = h; };
    const editBtn = ` <button class="btn ghost" type="button" data-pfe style="min-height:34px;padding:4px 14px;margin-top:8px">✏️ ${bi("مراجعة معلومات ملفي", "Check my details")}</button>`;
    const wait = () => { m.hidden = false; m.className = "msg"; m.innerHTML = `<b>⏳ ${bi("انتظر لحظات، نتأكد من مطابقة معلومات ملفك مع الشعبة…", "One moment: checking your details against the section…")}</b>`; return new Promise(o => setTimeout(o, 2500)); };
    const no = h => { say(h); const b = m.querySelector("[data-pfe]"); if (b) b.onclick = () => { const x = $("pf-edit"); if (x) { x.click(); setTimeout(() => $("pf-dlg") && $("pf-dlg").scrollIntoView({block: "start", behavior: "smooth"}), 200); } else { location.hash = "edit"; location.reload(); } }; };
    const go = async () => {
      const code = inp.value.trim().toUpperCase(), name = String(nameOf() || "").trim().replace(/\s+/g, " ").slice(0, 80);
      if (code.length < 4) return say(bi("اكتب رمز الانضمام أو امسح باركود الشعبة.", "Type the join code or scan the section's QR."));
      if (!ver && name.split(" ").length < 3) return say(bi("اكتب اسمك الثلاثي على الأقل.", "Your full name (three names) is needed."));
      btn.disabled = true; const shown = wait();
      try { const q = await db.collection("classes").where("code", "==", code).limit(1).get();
        if (q.empty) return say(bi("لا توجد شعبة بهذا الرمز.", "No class section with this code."));
        const cid = q.docs[0].id, x = q.docs[0].data(), ref = q.docs[0].ref.collection("members").doc(u.uid), old = await ref.get(), st = old.exists ? old.data().status : "", nm = esc([x.subjectName, x.name].filter(Boolean).join(" · "));
        const own = ownOf ? ownOf() : null, j = await window.MHKJoin.judge(db, u.uid, x, cid, own); await shown;
        if (st === "approved") return say(bi(`أنت مسجَّل في ${nm}.`, `You are already in ${nm}.`), true);
        if (j.miss.length) return no(`⚠️ ${bi(`لا يمكن إتمام الانضمام: لم تحدد ${j.miss.map(k => k[1]).join(" و")} في ${own ? "الخانات أعلاه" : "ملفك"}. أكملها ثم أعد المحاولة.`, `Can't join yet: ${j.miss.map(k => k[2]).join(", ")} not set. Fill it in and try again.`)}${own ? "" : "<br>" + editBtn}`);
        if (j.bad.length) return no(`<b>⛔ ${bi(`لا يمكنك الانضمام إلى ${nm}`, `You can't join ${nm}`)}</b><br>${bi("معلومات ملفك تختلف عن معلومات هذه الشعبة:", "Your details differ from this section's:")}
          <table style="border-collapse:collapse;margin:8px 0">${[["", bi("الشعبة المطلوبة", "This section"), bi("ملفك", "You")], ...j.bad.map(b => [bi(esc(b[1]), esc(b[2])), `<b>${esc(b[3])}</b>`, `<b>${esc(b[4])}</b>`])].map(r => `<tr>${r.map(c => `<td style="padding:4px 12px;border-bottom:1px solid rgba(127,127,127,.35)">${c}</td>`).join("")}</tr>`).join("")}</table>
          ${bi(`تأكد من ${j.bad.map(b => b[1]).join(" ومن ")}، واطلب من أستاذك رمز شعبتك أنت. إن كان الخطأ في ملفك فصحّحه ثم أعد المحاولة.`, `Check your ${j.bad.map(b => b[2]).join(", ")} and ask your teacher for your own section's code. If your profile is wrong, correct it and try again.`)}${own ? "" : "<br>" + editBtn}`);
        if (j.other) return say(bi(`⛔ أنت مسجَّل في شعبة أخرى من المقرر نفسه (${esc(window.MHKJoin.label(j.other))}). لا ينتسب الطالب إلى شعبتين في مقرر واحد؛ إن نُقلت شعبتك فاطلب من أستاذك إخراجك من الأولى.`, `⛔ You are already in another section of this course (${esc(window.MHKJoin.label(j.other, 1))}). If you were moved, ask your teacher to remove you from it first.`));
        const rec = {uid: u.uid, email: low(u.email), name, at: firebase.firestore.FieldValue.serverTimestamp()}; let inNow = false;
        if (ver && j.full && st !== "rejected") try { if (st) await ref.delete(); await ref.set({...rec, status: "approved", auto: true}); inNow = true; } catch (e) { if (e.code !== "permission-denied") throw e; }
        if (!inNow) { if (st === "rejected") await ref.update({status: "pending"}).catch(async () => { await ref.delete(); await ref.set({...rec, status: "pending"}); });   // refused or removed by the teacher: only the teacher lets back in
          else if (st !== "pending" || !(await ref.get()).exists) await ref.set({...rec, status: "pending"}); }
        await Promise.all(j.old.map(o => o.ref.delete().catch(() => {})));   // requests sent earlier to other sections of this course
        inp.value = ""; const gone = j.old.length ? "<br>" + bi("أُلغيت طلباتك السابقة إلى الشعب الأخرى من المقرر نفسه.", "Your earlier requests to other sections of this course were withdrawn.") : "";
        say((inNow ? bi(`✅ <b>تم الانضمام</b> إلى ${nm}. معلومات ملفك مطابقة.`, `✅ <b>You're in</b> ${nm}. Your details match.`)
          : bi(`✅ معلوماتك مطابقة، وأُرسل طلب الانضمام إلى ${nm}. انتظر موافقة الأستاذ.`, `✅ Your details match and the request to ${nm} was sent. Wait for the teacher.`)) + gone, true);
      } catch (e) { say(e.code === "unavailable" ? bi("تعذّر التحقق بدون اتصال. أعد المحاولة حين يعود الإنترنت.", "Can't check without a connection. Try again when you are online.") : esc(e.code || String(e))); } finally { btn.disabled = false; }
    };
    btn.onclick = go;
    const box = document.createElement("div"); box.style.marginTop = "10px";
    box.innerHTML = `<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center"><button class="btn blue" type="button">📷 ${bi("مسح باركود الشعبة", "Scan the section's QR")}</button></div><video muted playsinline hidden style="display:block;width:100%;max-width:420px;border-radius:12px;background:#000;margin-top:8px"></video>`;
    btn.closest(".row").after(box);
    const b = box.querySelector("button"), v = box.querySelector("video"), lbl = b.innerHTML; let stop = null; v.style.display = "none";
    const end = () => { if (stop) stop(); stop = null; v.style.display = "none"; b.innerHTML = lbl; };
    const got = t => { const c = clsOf(t); if (!c) return say(bi("هذا ليس باركود شعبة دراسية.", "This is not a class section QR.")); end(); inp.value = c; go(); };
    b.onclick = async () => { if (stop) return end(); m.hidden = true; v.hidden = false; v.style.display = "block"; b.innerHTML = `⏹ ${bi("إيقاف الكاميرا", "Stop camera")}`;
      try { stop = await X.scanner(v, got); } catch (e) { end(); say(bi("تعذّر فتح الكاميرا. اسمح للموقع باستخدامها، أو اكتب رمز الانضمام.", "Could not open the camera. Allow it, or type the join code.")); } };
    const pb = X.picBtn(got, () => say(bi("لم أجد باركوداً في الصورة. جرّب صورة أوضح.", "No QR found in the picture."))); pb.style.cssText += ";display:inline-flex;flex-direction:row;width:auto;margin:0"; b.after(pb);
    const w = clsPend.get(); if (w) { clsPend.set(""); inp.value = w; say(bi("قرأنا باركود الشعبة. اضغط «طلب الانضمام» للتأكيد.", "Section QR read. Press “Ask to join” to confirm."), true); setTimeout(() => btn.scrollIntoView({block: "center"}), 600);
      try { if (sessionStorage.getItem("exam-class-go") === w) { sessionStorage.removeItem("exam-class-go"); go(); } } catch (e) {} }   // pressed «الانضمام» on the notice already
  }

  // the developer or a teacher verified this account while the page was open: the request form gives way to the full profile
  addEventListener("mhk-role", e => { if (/^(stu|tch)$/.test(e.detail) && JOIN.state === "free" && !OFF) location.reload(); });

  let TEACHERS = null;
  const loadTeachers = async () => { if (TEACHERS) return TEACHERS; try { const q = await db.collection("teacherDir").get(); TEACHERS = q.docs.map(d => ({em: d.id, ...d.data()})); } catch (e) { TEACHERS = []; } return TEACHERS; };
  function reqForm(old) {
    return `<form id="sr-f" style="margin-top:12px" data-to="${esc((old && old.to) || "owner")}"><h3>${bi("طلب توثيق طالب", "Student status request")}</h3>
      <label style="display:block;margin-bottom:8px"><span>${bi("أرسل الطلب إلى *", "Send the request to *")}</span><select data-k="to" id="sr-to"><option value="owner">${bi("مطور البرنامج", "The app developer")}</option></select></label>
      <div class="row" style="flex-wrap:wrap">${SR.map(([k, a, e, t, req]) => `<label style="min-width:220px;flex:1 1 220px"><span>${bi(a, e)}${req ? " *" : ""}</span>${
      t === "sel" ? `<select data-k="${k}"${req ? " required" : ""}>${k === "stage" ? "" : `<option value="">${bi("— اختر —", "— choose —")}</option>`}${OPTS[k].map(([x, y]) => `<option value="${esc(x)}"${old && old[k] === x ? " selected" : ""}>${bi(x, y)}</option>`).join("")}</select>`
      : `<input type="${t}" data-k="${k}" value="${esc((old && old[k]) || "")}"${req ? " required" : ""}${t === "tel" ? ' dir="ltr"' : ""}>`}</label>`).join("")}</div>
      <button class="btn" type="submit">${bi(old ? "تحديث الطلب" : "إرسال الطلب", old ? "Update request" : "Send request")}</button><p class="msg" id="sr-m" hidden></p></form>`;
  }
  function bindForm(em) {
    const f = $("sr-f"); if (!f) return;
    loadTeachers().then(T => { const s = $("sr-to"); if (!s) return;
      s.insertAdjacentHTML("beforeend", T.map(t => `<option value="${esc(t.em)}">${esc([t.title, t.name].filter(Boolean).join(" "))} · ${esc([t.examSubj, t.inst].filter(Boolean).join(" · "))}</option>`).join(""));
      const old = f.dataset.to; if (old) s.value = old; });
    f.onsubmit = async e => { e.preventDefault();
      const o = {email: em, status: "pending", at: firebase.firestore.FieldValue.serverTimestamp(), ay: X.acadYear()};   // ay: the academic year he registers in
      f.querySelectorAll("[data-k]").forEach(i => o[i.dataset.k] = i.value.trim().slice(0, 120));
      if (o.to === "owner") o.to = "";   // empty = the owner
      const m = $("sr-m"); m.hidden = false;
      const vr = await X.verifiedRole(db, em); if (vr) { $("me-body").innerHTML = card(X.verifiedMsg(vr) + `<a class="btn" href="/account.html" onclick="location.reload();return false">${bi("عرض ملفي", "Show my profile")}</a>`); return; }
      if (window.MHKVerify && await MHKVerify.self("stu", db, em, o)) { $("me-body").innerHTML = card(X.verifiedMsg("stu") + `<a class="btn" href="/account.html" onclick="location.reload();return false">${bi("عرض ملفي", "Show my profile")}</a>`); return; }
      try { await db.collection("studentRequests").doc(em).set(o); window.MHKA && MHKA.send("req", [o.name, o.univ, o.college, o.dept, o.stage, o.to ? "→ " + o.to : "→ المطور"].filter(Boolean).join(" · "), {name: o.name, force: 1}); m.className = "msg ok"; m.innerHTML = o.to ? bi("✅ أُرسل طلبك إلى الأستاذ. يبقى معلّقاً حتى يوافق.", "✅ Sent to the teacher. It stays pending until approved.") : bi("✅ أُرسل طلبك إلى المطور. يبقى معلّقاً حتى يوافق.", "✅ Sent to the developer. It stays pending until approved."); }
      catch (x) { m.className = "msg err"; m.innerHTML = esc(x.code || String(x)); } };
  }
})();
