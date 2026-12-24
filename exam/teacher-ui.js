// Layout of the exam dashboard: a menu instead of one long page, a step-by-step "new exam" wizard,
// and a separate owner view (?admin) for subscribers, students, teachers, simulators and codes.
// It only rearranges the cards teacher.js already fills; the logic stays in teacher.js.
(() => {
  const $ = id => document.getElementById(id), X = window.EXAM, bi = X.bi;
  const card = el => el ? el.closest(".card") : null;
  const ADMIN = new URLSearchParams(location.search).has("admin");
  const st = document.createElement("style");
  st.textContent = `.tab-off{display:none!important}
.tnav{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 14px}
.tnav button,.tnav a{font:inherit;font-weight:700;border-radius:999px;padding:8px 16px;border:2px solid var(--cu,#d9692e);background:transparent;color:inherit;cursor:pointer;text-decoration:none}
.tnav button.on{background:var(--cu,#d9692e);color:#fff}
.tnav .sp{flex:1}
.wz-steps{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 12px}
.wz-steps button{font:inherit;font-size:14px;border-radius:10px;padding:6px 12px;border:1px solid rgba(127,127,127,.45);background:transparent;color:inherit;cursor:pointer}
.wz-steps button.on{border-color:var(--cu,#d9692e);background:rgba(217,105,46,.15);font-weight:700}
.wz-steps button.ok::after{content:" ✓";color:#1f7a5a;font-weight:700}
.wz-nav{display:flex;gap:10px;justify-content:space-between;margin-top:14px}
.wz-h{font-size:17px;margin:0 0 10px}`;
  document.head.appendChild(st);
  // shown inside a work group: only the exam tools, no page header or menus
  const EMBED = /[?&]embed=1/.test(location.search) && window.parent !== window;
  if (EMBED) st.textContent += `header.top,footer,.snav,#sitenav,nav.crumb,main>h1,main>p.lead,#ex-acct,.mhk-nag,#s-sub{display:none!important}main.ex{padding:10px 10px 30px}body{padding:0;margin:0}`;

  // ----- the new-exam wizard -----
  function wizard() {
    const f = $("f-new"); if (!f || f.dataset.wz) return; f.dataset.wz = 1;
    const lab = id => $(id) ? $(id).closest("label") : null;
    const steps = [
      {t: ["لمن الامتحان؟", "Who is it for?"], h: ["👥 لمن هذا الامتحان؟", "👥 Who is this exam for?"],
        note: EMBED ? ["الامتحان لأعضاء هذه المجموعة: كلهم، أو شعبة أو دراسة منهم، أو طالب واحد تختاره من القائمة.", "For this group's members: all of them, one section or study, or a single student from the list."] : ["اختر إحدى شُعبك الدراسية، أو «طلبة محددون» من كل طلابك، ثم المقرر. وتستطيع حصر الامتحان بمرحلة أو شعبة أو صباحي/مسائي أو طالب واحد.", "Choose one of your classes, or chosen students from all of yours, then the course. You can narrow it to a year, a section, morning/evening or one student."],
        nodes: [lab("f-class"), lab("f-subj"), lab("f-stage"), $("f-lob"), $("f-who")]},
      {t: ["البنك والتجارب", "Bank and experiments"], h: ["🗂️ بنك الأسئلة والتجارب", "🗂️ Question bank and experiments"], nodes: [lab("f-bank"), card($("f-exps"))]},
      {t: ["الجزء العملي", "Practical part"], h: ["🧪 الجزء العملي: في المختبر أو على المحاكي", "🧪 The practical part: in the lab or on the simulator"], nodes: [card($("p-on")), $("sx-card")]},
      {t: ["الإعدادات", "Settings"], h: ["⚙️ نوع الامتحان ووقته وطريقة الاتصال", "⚙️ Type, time and connection"],
        nodes: [lab("f-type"), lab("f-weight"), lab("f-n"), lab("f-tm"), lab("f-dur"), lab("f-qtw"), lab("f-pr"), lab("f-x"), lab("f-nb"), f.querySelector('input[name=mode]') && f.querySelector('input[name=mode]').closest("div").parentElement, $("f-entry")]},
      {t: ["المراجعة والإنشاء", "Review and create"], h: ["✅ راجع ثم أنشئ الامتحان", "✅ Check, then create"], nodes: [$("f-sum"), f.querySelector("button[type=submit]")]}
    ];
    const bar = document.createElement("div"); bar.className = "wz-steps";
    const boxes = steps.map((s, i) => {
      const d = document.createElement("div"); d.className = "wz";
      d.innerHTML = `<p class="wz-h"><b>${i + 1}. ${bi(...s.h)}</b></p>${s.note ? `<p class="lead" style="margin:-4px 0 10px">${bi(...s.note)}</p>` : ""}`;
      const row = document.createElement("div"); row.className = "row"; row.style.flexWrap = "wrap";
      s.nodes.filter(Boolean).forEach(n => (n.tagName === "LABEL" ? row : d).appendChild(n));
      if (row.children.length) d.insertBefore(row, d.children[s.note ? 2 : 1] || null);
      const nav = document.createElement("div"); nav.className = "wz-nav";
      nav.innerHTML = (i ? `<button type="button" class="btn ghost" data-go="${i - 1}">→ ${bi("السابق", "Back")}</button>` : "<span></span>") + (i < steps.length - 1 ? `<button type="button" class="btn" data-go="${i + 1}">${bi("التالي", "Next")} ←</button>` : "");
      d.appendChild(nav); return d;
    });
    bar.innerHTML = steps.map((s, i) => `<button type="button" data-go="${i}">${i + 1}. ${bi(...s.t)}</button>`).join("");
    f.querySelectorAll(".row").forEach(r => { if (!r.children.length) r.remove(); });   // rows emptied by the move
    f.prepend(bar); boxes.forEach(b => f.insertBefore(b, null));
    const er = $("f-err"); f.insertBefore(er, null);
    // a step opens only when the ones before it are complete; the last one shows everything chosen
    let cur = 0;
    const go = (i, still) => { cur = i; er.hidden = true; boxes.forEach((b, k) => b.classList.toggle("tab-off", k !== i)); bar.querySelectorAll("button").forEach((b, k) => { b.classList.toggle("on", k === i); b.classList.toggle("ok", k < i); });
      if (i === steps.length - 1 && window.MHKExam) $("f-sum").innerHTML = MHKExam.summary(); if (!still) f.scrollIntoView({block: "start", behavior: "smooth"}); };
    f.addEventListener("click", e => { const b = e.target.closest("[data-go]"); if (!b) return; e.preventDefault(); const to = +b.dataset.go;
      for (let k = 0; k < to; k++) { const m = window.MHKExam ? MHKExam.missing(k) : ""; if (m) { if (k !== cur) go(k); er.hidden = false; er.innerHTML = m; er.scrollIntoView({block: "center", behavior: "smooth"}); return; } }
      go(to); });
    f.addEventListener("invalid", () => go(3), true);
    go(0, true); window.MHKWizard = go;
    if (EMBED) { const md = f.querySelector("input[name=mode]"); if (md) md.closest("div").parentElement.outerHTML = `<p class="msg">🌐 ${bi("امتحان المجموعة يعمل بالإنترنت: ترسل الباركود إلى المحادثة، ويدخل الطلاب، ثم تضغط «ابدأ». وبعد التسليم تدقّق الأجوبة وتعتمد الدرجة.", "A group exam runs online: send the code to the chat, students enter, then you press Start. After they submit you check the answers and approve the marks.")}</p>`; }
    const fl = lab("f-class"); if (fl) { const sp = fl.querySelector("span[lang=ar]"), se = fl.querySelector("span[lang=en]"); if (sp) sp.textContent = "لمن الامتحان؟"; if (se) se.textContent = "Who is it for?"; }
  }

  // ----- owner only: open any page as a user, a student or a teacher (assets/viewas.js) -----
  function viewCard(home) {
    if (!window.MHKVIEWAS) return null;
    const d = document.createElement("div"); d.className = "card"; d.id = "c-view";
    d.innerHTML = `<h2 style="margin-top:0">👁️ ${bi("معاينة الصفحات كما يراها غيرك", "Preview pages as others see them")}</h2>${MHKVIEWAS.card()}`;
    home.appendChild(d); return d;
  }

  // ----- menus -----
  function menus() {
    const home = $("v-home"); if (!home || home.dataset.nav) return; home.dataset.nav = 1;
    const u = typeof EXA !== "undefined" ? EXA.auth().currentUser : null, owner = u && X.isAdmin(u);
    if (ADMIN && !owner) { if (window.MHKA) MHKA.send("intrude", "/exam/teacher.html?admin"); setTimeout(() => location.replace(location.pathname), 400); return; }
    const C = {new: card($("f-new")), past: card($("h-rows")), banks: card($("b-rows")), bed: $("c-bed"), mine: $("c-mine"), inbox: $("c-inbox"),
      users: $("c-users"), sys: $("c-sys"), match: $("c-match"), alerts: $("c-alerts"), sims: $("c-sims"), credit: $("c-credit"), view: ADMIN ? viewCard(home) : null, stu: $("c-stu"), staff: $("c-staff"), qr: $("c-qr"), crd: $("c-crd"), head: $("c-head"), roles: $("c-roles"), tchs: $("c-tchs"), crs: $("c-crs"), insp: $("c-insp")};
    if (ADMIN) home.prepend(C.roles);   // «people» and «permissions» of a role stand above its own settings
    const tabs = ADMIN ? [
      ["req", ["📥 الطلبات", "📥 Requests"], [C.inbox]],
      ["alerts", ["🚨 التنبيهات", "🚨 Alerts"], [C.alerts]],
      ["users", ["👤 المستخدمون وصلاحياتهم", "👤 Users and permissions"], [C.roles, C.match, C.users]],
      ["insp", ["🔎 فحص حساب مستخدم", "🔎 Inspect an account"], [C.insp]],
      ["sys", ["📨 رسائل نظام المعلومات", "📨 Information system messages"], [C.sys]],
      ["stu", ["🎓 الطلاب وصلاحياتهم", "🎓 Students and permissions"], [C.roles, C.stu]],
      ["staff", ["👨‍🏫 الأساتذة وصلاحياتهم", "👨‍🏫 Teachers and permissions"], [C.roles, C.tchs, C.staff]],
      ["crd", ["🗂️ المقررون وصلاحياتهم", "🗂️ Coordinators and permissions"], [C.roles, C.crd]],
      ["head", ["🏛️ رؤساء الأقسام وصلاحياتهم", "🏛️ Heads and permissions"], [C.roles, C.head]],
      ["own", ["🛡️ المطور وصلاحياته", "🛡️ Developer and permissions"], [C.roles]],
      ["crs", ["🏫 المقررات والشُّعب", "🏫 Courses and sections"], [C.crs]],
      ["qr", ["📷 باركود التسجيل", "📷 Sign-up QR"], [C.qr]],
      ["credit", ["💳 طلبات الرصيد والموافقات", "💳 Credit requests"], [C.credit]],
      ["sims", ["🎮 المحاكيات وأكواد الرصيد", "🎮 Simulators and credit codes"], [C.sims]],
      ["view", ["👁️ معاينة الصفحات", "👁️ Preview pages"], [C.view]]
    ] : [
      ["new", ["📝 امتحان جديد", "📝 New exam"], [C.new]],
      ["past", ["📚 الامتحانات السابقة", "📚 Past exams"], [C.past]],
      ["banks", ["🗂️ بنوك الأسئلة", "🗂️ Question banks"], [C.banks, C.bed]],
      ["mine", ["🏫 المقررات الدراسية والشُّعب", "🏫 Courses and sections"], [C.mine]],
      ["qr", ["📷 باركود التسجيل", "📷 Sign-up QR"], [C.qr]]
    ].filter(t => !EMBED || /^(new|past|banks)$/.test(t[0])).concat(owner || EMBED ? [] : [["req", ["🎓 طلبات الطلاب", "🎓 Student requests"], [C.inbox]]]);
    const all = Object.values(C).filter(Boolean);
    const nav = document.createElement("nav"); nav.className = "tnav";
    nav.innerHTML = tabs.map(([id, t]) => `<button type="button" data-tab="${id}">${bi(...t)}</button>`).join("") + `<span class="sp"></span>`
      + (owner && !EMBED ? (ADMIN ? `<a href="/team/#all">🗂️ ${bi("كل المجاميع", "All groups")}</a><a href="${location.pathname}">📝 ${bi("لوحة الامتحانات الذكية", "Smart Exams dashboard")}</a>` : `<a href="${location.pathname}?admin">🛡️ ${bi("لوحة المطور", "Developer dashboard")}</a>`) : "");
    home.prepend(nav);
    const show = id => { id = {tchs: "staff", roles: "stu"}[id] || id;   // names of earlier tabs in saved links
      const t = tabs.find(x => x[0] === id) || tabs[0];
      all.forEach(c => c.classList.toggle("tab-off", !t[2].includes(c)));
      nav.querySelectorAll("[data-tab]").forEach(b => b.classList.toggle("on", b.dataset.tab === t[0]));
      window.MHKTab = t[0]; dispatchEvent(new Event("mhk-tab"));
      try { sessionStorage.setItem("exam-tab" + (ADMIN ? "-a" : ""), t[0]); } catch (e) {}
    };
    nav.addEventListener("click", e => { const b = e.target.closest("[data-tab]"); if (b) show(b.dataset.tab); });
    let first = (location.hash.match(/tab=(\w+)/) || [])[1] || (/requests/.test(location.hash) && "req") || (() => { try { return sessionStorage.getItem("exam-tab" + (ADMIN ? "-a" : "")); } catch (e) { return null; } })();
    show(first || tabs[0][0]);
    // headings that still say "classes" in the old way
    const h = C.mine && C.mine.querySelector("h2"); if (h) h.innerHTML = `🏫 ${bi("المقررات الدراسية والشُّعب", "Courses and class sections")}`;
    if (ADMIN) { const t1 = document.querySelector("h1"); if (t1) t1.innerHTML = `🛡️ ${bi("لوحة المطور", "Developer dashboard")}`; }
  }

  // run once the dashboard is visible (teacher.js shows #t-app after the role check)
  const tick = () => { const app = $("t-app"); if (app && !app.hidden) { wizard(); menus(); return; } setTimeout(tick, 300); };
  tick();
})();

// the developer's inbox: ⚙️ beside each kind of verification request: by hand, automatic, or automatic for a while (assets/bell.js MHKVerify)
(() => {
  const $ = id => document.getElementById(id), B = [...document.querySelectorAll(".vfy-g")]; if (!B.length) return;
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
  const bi = (a, e) => `<span lang="ar">${a}</span><span lang="en">${e}</span>`, en = () => document.documentElement.dataset.lang === "en";
  B.forEach(b => b.hidden = true);
  const go = () => { if (!window.firebase || !firebase.apps.length || !firebase.auth || !window.MHKVerify) return setTimeout(go, 500);
    firebase.auth().onAuthStateChanged(u => { if (!u || String(u.email || "").toLowerCase() !== "mhmdhmazahkut@gmail.com") return;
      const V = window.MHKVerify, ref = firebase.firestore().collection("config").doc("verify"), day = t => new Date(+t).toLocaleString(en() ? "en-GB" : "ar-IQ", {dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Baghdad"});
      let cfg = {};
      const label = k => { const c = cfg[k] || {}; return V.on(k) ? (c.mode === "temp" ? bi("آلي مؤقت", "Automatic for now") : bi("آلي", "Automatic")) : bi("يدوي", "By hand"); };
      const heads = () => B.forEach(b => { const k = b.dataset.vfy, s = b.querySelector(".vfy-s"); b.hidden = false; s.innerHTML = label(k); s.style.color = V.on(k) ? "#1f8a4c" : ""; });
      const opt = (k, v, cur, t, d) => `<label style="display:flex;flex-direction:row;gap:10px;align-items:flex-start;margin:8px 0;cursor:pointer"><input type="radio" name="vm-${k}" value="${v}"${cur === v ? " checked" : ""} style="width:20px;min-width:0;height:20px;min-height:0;flex:none;margin:3px 0 0"><span><b>${t}</b><br><small style="opacity:.8">${d}</small></span></label>`;
      const draw = k => { const c = cfg[k] || {}, cur = V.on(k) ? c.mode : "man", stu = k === "stu", box = $("vfy-" + k);
        box.innerHTML = `<div class="card" style="margin:6px 0 12px;padding:12px">
          ${opt(k, "man", cur, bi("تدقيق المطور", "Checked by the developer"), bi("كل طلب ينتظر قرارك بالقبول أو الرفض.", "Every request waits for you to accept or refuse."))}
          ${stu ? opt(k, "auto", cur, bi("قبول آلي بعد التحقق", "Automatic after a check"), stu ? bi("يُقبل فوراً من كتب اسماً ثلاثياً صحيحاً وأكمل كل الخانات ببريد مؤكَّد. الناقص ينتظر تدقيقك.", "Accepted at once with a proper three-part name, every field filled and a confirmed email. Incomplete ones wait for you.")
            : bi("يُقبل فوراً من أكمل كل الخانات وكان بريده جامعياً (edu). غيره ينتظر تدقيقك. لا تُعطى أي بنوك أسئلة آلياً.", "Accepted at once with every field filled and a university (edu) email. Others wait for you. No question banks are given automatically.")) : ""}
          ${stu ? opt(k, "temp", cur, bi("قبول آلي مؤقت أثناء انشغالي", "Automatic while I am busy"), bi("بالشروط نفسها، ثم يعود إلى تدقيق المطور وحده عند انتهاء المدة.", "Same check, then back to the developer by itself when the time ends.")) : ""}
          ${stu ? `<label style="display:block;margin:4px 0 10px">${bi("المدة", "For")} <select id="vd-${k}"><option value="1">${en() ? "1 day" : "يوم واحد"}</option><option value="3">${en() ? "3 days" : "3 أيام"}</option><option value="7">${en() ? "1 week" : "أسبوع"}</option><option value="14">${en() ? "2 weeks" : "أسبوعان"}</option></select>
            ${cur === "temp" ? `<small>${bi("ينتهي:", "Ends:")} ${esc(day(c.until))}</small>` : ""}</label>` : ""}
          <p class="note" style="margin:0 0 8px">⚠️ ${stu ? bi("التحقق الآلي يفحص اكتمال البيانات، ولا يستطيع أن يتأكد أن الشخص طالب فعلاً.", "The check looks at completeness; it cannot prove the person really is a student.")
            : bi("البريد الجامعي قد يكون لطالب أيضاً، والأستاذ الموثّق يستطيع قبول الطلاب وإنشاء الشُّعب. لذلك أصبح التدقيق اليدوي إلزامياً.", "A university email may also belong to a student, and a verified teacher can accept students and open classes. Manual approval is now required.")}</p>
          <button class="btn" type="button" data-save="${k}">${bi("حفظ الإعداد", "Save")}</button> <span id="vs-${k}" role="status"></span><div id="vl-${k}" style="margin-top:10px"></div></div>`;
        box.querySelector("[data-save]").onclick = async () => { const mode = stu ? box.querySelector("input:checked").value : "man", until = mode === "temp" ? Date.now() + $("vd-" + k).value * 864e5 : 0, st = $("vs-" + k);
          try { const at = firebase.firestore.FieldValue.serverTimestamp(); await ref.set({[k]: {mode, until}, at}, {merge: true});
            let copy = true; try { await firebase.app("exam").firestore().collection("settings").doc("verify").set({[k]: {on: mode !== "man", until: firebase.firestore.Timestamp.fromMillis(mode === "temp" ? until : 4102444800000)}, at}, {merge: true}); } catch (e) { copy = false; }
            $("vs-" + k).innerHTML = "✅ " + bi("حُفظ.", "Saved.") + (copy || mode === "man" ? "" : " ⚠️ " + bi("القبول يعمل الآن فقط حين يكون الموقع مفتوحاً عندك. ليعمل وأنت خارج الموقع انشر قواعد firestore.exam.rules في Firebase.", "For now it works only while the site is open on your device. Publish firestore.exam.rules in Firebase for it to work without you."));
          } catch (e) { st.textContent = e.code || String(e); } };
        // the last ones accepted automatically, to look over later
        firebase.app("exam").firestore().collection(stu ? "approved" : "teachers").where("via", "==", "auto").limit(100).get().then(q => { const L = q.docs.map(d => ({id: d.id, ...d.data()})).sort((a, b) => (b.at ? b.at.toMillis() : 0) - (a.at ? a.at.toMillis() : 0));
          const el = $("vl-" + k); if (el && L.length) el.innerHTML = `<details><summary>${bi("المقبولون آلياً", "Accepted automatically")} (${L.length})</summary>${L.map(x => `<div style="margin:6px 0"><b>${esc(x.name)}</b> · ${esc([x.univ || x.inst, x.dept, x.stage].filter(Boolean).join(" · "))} <small dir="ltr">${esc(x.id)}</small></div>`).join("")}<small>${bi("لإلغاء توثيق أحدهم غيّر صفته من تبويب «المستخدمون».", "To undo one, change their status in the Users tab.")}</small></details>`; }).catch(() => {}); };
      ref.onSnapshot(d => { cfg = d.exists ? d.data() : {}; V.cfg = cfg; heads(); const r = $("ib-ref"); if (r) r.click();
        B.forEach(b => { const k = b.dataset.vfy, x = $("vfy-" + k), msg = $("vs-" + k); if (!x.hidden) { const h = msg ? msg.innerHTML : ""; draw(k); if (h) $("vs-" + k).innerHTML = h; } }); }, heads);
      B.forEach(b => b.onclick = () => { const x = $("vfy-" + b.dataset.vfy); x.hidden = !x.hidden; b.setAttribute("aria-expanded", !x.hidden); if (!x.hidden) draw(b.dataset.vfy); });
    });
  };
  go();
})();

// the developer's inbox: WhatsApp number checks (site project phones/{uid}, status pending): accept or refuse here
(() => {
  const $ = id => document.getElementById(id), box = $("ib-ph"); if (!box) return;
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
  const bi = (a, e) => `<span lang="ar">${a}</span><span lang="en">${e}</span>`;
  const go = () => { if (!window.firebase || !firebase.apps.length || !firebase.auth) return setTimeout(go, 500);
    firebase.auth().onAuthStateChanged(u => { if (!u || String(u.email || "").toLowerCase() !== "mhmdhmazahkut@gmail.com") return;
      firebase.firestore().collection("phones").where("status", "==", "pending").onSnapshot(q => {
        box.hidden = false; $("ib-pn").textContent = q.size; window.MHKPhN = q.size; dispatchEvent(new Event("mhk-phn"));
        $("ph-rows").innerHTML = q.empty ? `<p style="opacity:.7">${bi("لا توجد طلبات.", "None.")}</p>` : q.docs.map(d => { const x = d.data();
          return `<div class="row" style="align-items:center;gap:8px;margin:6px 0;flex-wrap:wrap"><span style="flex:1;min-width:180px"><b>${esc(x.name)}</b> <small dir="ltr">${esc(x.email)}</small><br>
            <span dir="ltr">${esc(x.phone)}</span> · ${bi("الرمز", "code")} <b dir="ltr">${esc(x.code || "")}</b>${/^9/.test(x.code || "") ? `<br><small>📞 ${bi("طلب مكالمة: اتصل بالرقم واسأله عن الرمز.", "Asked for a call: ring the number and ask for the code.")}</small>` : ""}</span>
            <button class="btn" type="button" data-ph="ok" data-id="${esc(d.id)}" style="min-height:32px;padding:3px 12px">${bi("توثيق", "Verify")}</button>
            <button class="btn ghost" type="button" data-ph="no" data-id="${esc(d.id)}" style="min-height:32px;padding:3px 12px">${bi("رفض", "Refuse")}</button></div>`; }).join("");
        $("ph-rows").querySelectorAll("[data-ph]").forEach(b => b.onclick = async () => { b.disabled = true;
          try { await firebase.firestore().collection("phones").doc(b.dataset.id).update({status: b.dataset.ph, okAt: firebase.firestore.FieldValue.serverTimestamp()}); }
          catch (e) { b.disabled = false; alert(e.code || e); } });
      }, () => {});
    });
  };
  go();
})();
