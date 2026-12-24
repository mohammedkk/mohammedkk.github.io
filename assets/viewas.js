/* Owner preview (window.MHKV): the owner looks at any page exactly as a user, a student or a teacher sees it.
   Started from the developer dashboard ("Preview pages") or his page, with ?viewas=sub|stu|tch|crd|head; lasts in this tab only
   (sessionStorage) until "Back to the developer dashboard".
   - It only ever lowers what the page shows: it works for the owner's account alone, and the security rules on the
     server are untouched. Anyone else who opens such a link gets their own ordinary page.
   - While it is on, nothing is written to the database and what the pages keep on the device goes to a throw-away
     copy, so his real profile, role and saved lists stay as they are.
   Loaded right after the Firebase SDK (scripts/build_pages.py adds the tag); pages without it load it from sitenav.js. */
(() => {
  "use strict";
  if (window.MHKVIEWAS) { if (window.MHKVIEWAS.patch) window.MHKVIEWAS.patch(); return; }   // already here (sitenav.js): only the SDK is new
  const OWN = ["mhmdhmazahkut@gmail.com"], KEY = "mhk-viewas";
  const ROLES = {sub: ["👤", "مستخدم", "User"], stu: ["🎓", "طالب", "Student"], tch: ["👨‍🏫", "أستاذ", "Teacher"], crd: ["🗂️", "مقرر القسم", "Coordinator"], head: ["🏛️", "رئيس القسم", "Head of department"]};
  // every page each kind of person reaches, grouped as in the site menu; the first one of each role opens first
  const GROUPS = {
    dept: ["🗂️ إدارة القسم", "🗂️ Department administration"],
    acc: ["👤 الحساب والرسائل", "👤 Account and messages"], course: ["🏫 المقررات والشُّعب والمختبر", "🏫 Courses, sections and the lab"],
    exam: ["📝 الامتحانات", "📝 Exams"], learn: ["📚 التعلّم والمحاكيات", "📚 Learning and simulators"], more: ["🧭 بقية الصفحات والقوائم", "🧭 Other pages and menus"]
  };
  const COMMON_LEARN = [["/vlab/", "المختبرات الافتراضية", "Virtual labs"], ["/vlab/fund/", "داخل محاكاة", "Inside a simulator"], ["/hub/#labs", "كل المختبرات", "All labs"],
    ["/library.html", "المكتبة ومكتبتي", "Library"], ["/curriculum.html", "المناهج", "Curriculum"], ["/quiz.html", "الاختبارات القصيرة", "Quizzes"], ["/course/guide.html", "دليل التوصيل العملي", "Wiring guide"], ["/writing/", "كتابة البحث والتقرير", "Writing papers and reports"]];
  const COMMON_MORE = [["/", "الرئيسية", "Home"], ["/hub/", "مركز البوابة", "Hub"], ["/challenges/", "التحديات والجوائز", "Challenges and prizes"], ["/articles/", "المقالات", "Articles"], ["/timetable/", "الجدول", "Timetable"], ["/app.html", "تطبيق البوابة", "The app"]];
  const PAGES = {
    sub: [["acc", [["/account.html", "صفحة المستخدم", "User's page"], ["/account.html#me-chat", "الرسائل", "Messages"], ["/team/", "مجاميع العمل", "Work groups"]]],
      ["learn", COMMON_LEARN], ["more", COMMON_MORE]],
    stu: [["acc", [["/account.html", "صفحة الطالب", "Student's page"], ["/account.html#me-chat", "الرسائل", "Messages"], ["/team/", "مجاميع العمل", "Work groups"]]],
      ["course", [["/exam/dept.html", "خدمات القسم: الجداول والامتحانات والطلبات", "Department services"], ["/exam/attendance.html", "سجل حضور المختبر والمهام التحضيرية", "Lab attendance and preparation tasks"], ["/exam/booking.html", "حجز لوحات المختبر", "Lab board booking"],
        ["/exam/safety.html", "اختبار السلامة المختبرية", "Lab safety test"], ["/exam/manual.html", "الملازم", "Lab manuals"], ["/exam/devices.html", "سجل أجهزة المختبر", "Lab equipment register"]]],
      ["exam", [["/exam/me.html", "امتحانات المختبر (صفحتي)", "Lab exams (my page)"], ["/exam/", "دخول الامتحان", "Exam entry"]]],
      ["learn", COMMON_LEARN], ["more", COMMON_MORE]],
    tch: [["acc", [["/account.html", "صفحة الأستاذ", "Teacher's page"], ["/account.html#me-chat", "الرسائل", "Messages"], ["/team/", "مجاميع العمل", "Work groups"]]],
      ["course", [["/exam/dept.html", "خدمات القسم: الجداول والامتحانات والطلبات", "Department services"], ["/exam/teacher.html#tab=mine", "المقررات الدراسية والشُّعب (ومنها لوحة كل شعبة)", "Courses and sections (each section's dashboard)"], ["/exam/attendance.html", "سجل حضور المختبر والمهام التحضيرية", "Lab attendance and preparation tasks"],
        ["/exam/booking.html", "حجز لوحات المختبر", "Lab board booking"], ["/exam/boards.html", "باركودات لوحات المختبر", "Lab board codes"], ["/exam/devices.html", "سجل أجهزة المختبر", "Lab equipment register"], ["/exam/safety.html", "اختبار السلامة المختبرية", "Lab safety test"], ["/exam/manual.html", "الملازم", "Lab manuals"]]],
      ["exam", [["/exam/teacher.html#tab=new", "امتحان جديد", "New exam"], ["/exam/teacher.html#tab=past", "الامتحانات السابقة", "Past exams"], ["/exam/teacher.html#tab=banks", "بنوك الأسئلة", "Question banks"], ["/exam/teacher.html#tab=qr", "باركود التسجيل", "Sign-up QR"], ["/exam/teacher.html#tab=req", "طلبات الطلاب", "Student requests"]]],
      ["learn", COMMON_LEARN], ["more", COMMON_MORE]],
    crd: [["dept", [["/exam/coordinator.html", "لوحة مقرر القسم", "Coordinator dashboard"], ["/exam/coordinator.html#tab=rolls", "قوائم الطلبة", "Student lists"], ["/exam/coordinator.html#tab=tt", "الجدول الأسبوعي", "Weekly timetable"], ["/exam/coordinator.html#tab=cases", "الطلبات والإجازات", "Requests and leave"], ["/exam/dept.html", "خدمات القسم", "Department services"]]],
      ["acc", [["/account.html", "صفحة المقرر", "Coordinator's page"], ["/account.html#me-chat", "الرسائل", "Messages"], ["/team/", "مجاميع العمل", "Work groups"]]],
      ["exam", [["/exam/teacher.html", "لوحة الأستاذ للامتحانات", "Teacher's exam dashboard"]]], ["learn", COMMON_LEARN], ["more", COMMON_MORE]],
    head: [["dept", [["/exam/coordinator.html", "لوحة رئيس القسم", "Head's dashboard"], ["/exam/coordinator.html#tab=abs", "غيابات الطلبة", "Absences"], ["/exam/dept.html", "خدمات القسم", "Department services"]]], ["acc", [["/account.html", "صفحة رئيس القسم", "Head's page"]]], ["more", COMMON_MORE]]
  };
  const bi = (a, e) => `<span lang="ar">${a}</span><span lang="en">${e}</span>`;
  const low = s => String(s || "").trim().toLowerCase();
  const link = (r, p) => { const h = p.indexOf("#"); return h < 0 ? p + "?viewas=" + r : p.slice(0, h) + "?viewas=" + r + p.slice(h); };
  // the card shown in the owner dashboard and on the owner's page
  const card = () => `<p class="lead" style="margin:0 0 10px">${bi("افتح أي صفحة كما يراها غيرك، لتتأكد من التحديثات. يبقى حسابك كما هو، ولا يُحفظ أي شيء تفعله أثناء المعاينة. للعودة اضغط «رجوع إلى لوحة المطور» في الشريط أسفل الشاشة.", "Open any page as others see it, to check updates. Your account stays as it is and nothing you do in the preview is saved. To return, press “Back to developer” in the bar at the bottom.")}</p>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:12px">${Object.keys(ROLES).map(r => `<div style="border:1px solid rgba(127,127,127,.35);border-radius:14px;padding:14px;display:flex;flex-direction:column;gap:8px">
      <b style="font-size:1.1em">${ROLES[r][0]} ${bi("كما يراها " + {sub: "المستخدم", stu: "الطالب", tch: "الأستاذ", crd: "المقرر", head: "رئيس القسم"}[r], "As a " + ROLES[r][2].toLowerCase())}</b>
      ${PAGES[r].map(([g, L], gi) => `<details${gi ? "" : " open"} style="border-top:1px solid rgba(127,127,127,.25);padding-top:6px"><summary style="cursor:pointer;font-weight:700;padding:4px 0">${bi(...GROUPS[g])} (${L.length})</summary>
        <div style="display:flex;flex-direction:column;gap:6px;margin-top:6px">${L.map(([p, a, e], i) => `<a class="btn${gi || i ? " ghost" : ""}" href="${link(r, p)}" style="justify-content:flex-start;text-align:start">${gi || i ? "" : "👁️ "}${bi(a, e)}</a>`).join("")}</div></details>`).join("")}</div>`).join("")}</div>`;
  window.MHKVIEWAS = {card, ROLES};

  // ---------- is a preview on? ----------
  const ss = {get: () => { try { return sessionStorage.getItem(KEY) || ""; } catch (e) { return ""; } }, set: v => { try { v ? sessionStorage.setItem(KEY, v) : sessionStorage.removeItem(KEY); } catch (e) {} }};
  const qs = new URLSearchParams(location.search);
  if (qs.has("viewas")) { ss.set(ROLES[qs.get("viewas")] ? qs.get("viewas") : ""); qs.delete("viewas");
    const q = qs.toString(); history.replaceState(null, "", location.pathname + (q ? "?" + q : "") + location.hash); }
  const role = ss.get(); if (!role) return;
  // only on a device where the owner has signed in; the signed-in account itself is checked below
  let known = false; try { known = OWN.some(e => localStorage.getItem("mhk-role:" + e) === "own"); } catch (e) {}
  if (!ROLES[role] || !known) { ss.set(""); return; }
  window.MHKV = role;
  if (window.EXAM) window.EXAM.ADMINS = [];

  // ---------- what pages keep on the device goes to a throw-away copy ----------
  const mem = new Map(), mine = k => /^(mhk|exam)-/.test(k) && !/^mhk-(lang|mode|signed)$/.test(k);
  const T0 = role === "crd" || role === "head";
  OWN.forEach(e => { mem.set("mhk-role:" + e, T0 ? "tch" : role); mem.set("mhk-crd:" + e, role === "crd" ? "1" : null); ["mhk-rank:", "mhk-rank-new:", "mhk-sub:", "mhk-appr:"].forEach(k => mem.set(k + e, null)); });
  const P = Storage.prototype, G = P.getItem, S = P.setItem, D = P.removeItem, L = window.localStorage;
  P.getItem = function (k) { return this === L && mem.has(String(k)) ? mem.get(String(k)) : G.call(this, k); };
  P.setItem = function (k, v) { if (this === L && mine(String(k))) mem.set(String(k), String(v)); else S.call(this, k, v); };
  P.removeItem = function (k) { if (this === L && mine(String(k))) mem.set(String(k), null); else D.call(this, k); };

  // ---------- the owner's role records read as the chosen role's; every write is refused ----------
  const NAME = {stu: "طالب (معاينة)", tch: "أستاذ (معاينة)"}, T = role === "tch" || T0;
  const REC = {
    approved: () => role === "stu" ? {name: NAME.stu, univ: "جامعة واسط", college: "كلية الهندسة", dept: "الهندسة الكهربائية", spec: "كهرباء", stage: "الأولى", by: OWN[0]} : null,
    coordinators: () => role === "crd" ? {name: "مقرر (معاينة)", title: "", univ: "جامعة واسط", college: "كلية الهندسة", dept: "قسم الهندسة الكهربائية", did: "واسط~الهندسه-الكهربائيه", level: 1, at: null} : null,
    heads: () => role === "head" ? {name: "رئيس قسم (معاينة)", title: "", univ: "جامعة واسط", dept: "قسم الهندسة الكهربائية", did: "واسط~الهندسه-الكهربائيه"} : null, deputies: () => null,
    teachers: () => T ? {name: NAME.tch, title: "", inst: "جامعة واسط", college: "كلية الهندسة", dept: "الهندسة الكهربائية", gen: "هندسة كهربائية", spec: "", examSubj: "مختبر الأسس", banks: ["fund-v1", "dig-v1"]} : null,
    staff: () => T ? {} : null, blocked: () => null, subs: () => null, studentRequests: () => null, teacherRequests: () => null
  };
  const fake = ref => { const [c, id, more] = ref.path.split("/"); if (more !== undefined || !REC[c] || !OWN.includes(low(id))) return null;
    const x = REC[c](); return {exists: !!x, id, ref, data: () => x ? {...x} : undefined, get: k => x ? x[k] : undefined, metadata: {fromCache: false, hasPendingWrites: false}}; };
  let toastT = null;
  const refuse = () => {
    if (!navigator.userActivation || navigator.userActivation.isActive) { const t = document.getElementById("mhkv-t"); if (t) { t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 3500); } }
    return Promise.reject(Object.assign(new Error("preview"), {code: document.documentElement.dataset.lang === "en" ? "Preview: nothing is saved" : "وضع المعاينة: لا يُحفظ شيء"}));
  };
  addEventListener("unhandledrejection", e => { if (e.reason && e.reason.message === "preview") e.preventDefault(); });
  function patch() {
    const F = window.firebase && firebase.firestore; if (!F || !F.DocumentReference) return false;
    if (F.__mhkv) return true; F.__mhkv = 1;
    const R = F.DocumentReference.prototype, get = R.get, snap = R.onSnapshot;
    R.get = function (...a) { const f = fake(this); if (f) return Promise.resolve(f);
      // an ordinary user may not read manuals; the owner's own access must not hide that
      if (role === "sub" && /^manualKeys\//.test(this.path)) return Promise.reject(Object.assign(new Error("preview"), {code: "permission-denied"}));
      return get.apply(this, a); };
    R.onSnapshot = function (...a) { const f = fake(this); if (!f) return snap.apply(this, a);
      const o = a.find(x => typeof x === "function") || (a.find(x => x && typeof x.next === "function") || {}).next; let on = true;
      if (o) setTimeout(() => on && o(f)); return () => { on = false; }; };
    R.set = R.update = R.delete = refuse;
    F.CollectionReference.prototype.add = refuse;
    F.WriteBatch.prototype.commit = refuse;
    F.Firestore.prototype.runTransaction = refuse;
    return true;
  }
  // the signed-in account must be the owner's; anyone else (or nobody) leaves the preview at once
  function watch() {
    if (!window.firebase || !firebase.auth || !firebase.apps.some(a => a.name === "[DEFAULT]")) return false;
    firebase.auth().onAuthStateChanged(u => { if (u && OWN.includes(low(u.email))) return; ss.set(""); location.reload(); }); return true;
  }
  window.MHKVIEWAS.patch = patch;
  let p = patch(), w = false; const iv = setInterval(() => { p = p || patch(); w = w || watch(); if (p && w) clearInterval(iv); }, 100);

  // ---------- the bar: which view this is, switch, back ----------
  // it hangs on <html>, not <body>: the sign-in and simulator gates blur everything inside <body>
  const leave = () => { ss.set(""); location.href = "/exam/teacher.html?admin&r=" + Date.now().toString(36) + "#tab=view"; };
  function bar() {
    const st = document.createElement("style");
    st.textContent = `#mhkv{position:fixed;inset-inline:0;bottom:0;z-index:2147483640;display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;justify-content:center;padding:8px 12px;background:#7a2fb8;color:#fff;font:700 14px/1.5 "IBM Plex Sans Arabic","IBM Plex Sans",system-ui,sans-serif;box-shadow:0 -4px 18px rgba(0,0,0,.3)}
#mhkv button{font:inherit;color:#fff;background:transparent;border:1.5px solid rgba(255,255,255,.6);border-radius:999px;padding:4px 13px;min-height:34px;cursor:pointer}
#mhkv button[aria-pressed=true],#mhkv #mhkv-x{background:#fff;color:#5a1f8c;border-color:#fff}
#mhkv small{font-weight:500;opacity:.9}#mhkv-t{position:absolute;bottom:calc(100% + 8px);background:#10202a;color:#fff;padding:8px 16px;border-radius:12px;box-shadow:0 6px 20px rgba(0,0,0,.35)}#mhkv-t[hidden]{display:none}
html:not([data-lang=en]) #mhkv [lang=en],html[data-lang=en] #mhkv [lang=ar]{display:none}
body{padding-bottom:var(--mhkv-h,60px)!important}@media print{#mhkv{display:none}}@media(max-width:600px){#mhkv small{display:none}#mhkv{font-size:13px}#mhkv button{padding:4px 10px}}`;
    document.head.appendChild(st);
    const b = document.createElement("div"); b.id = "mhkv"; b.setAttribute("role", "region"); b.setAttribute("aria-label", "معاينة المطور · Developer preview");
    b.innerHTML = `<span>👁️ ${bi("تشاهد الموقع كـ", "Viewing as")}</span>${Object.keys(ROLES).map(r => `<button type="button" data-r="${r}" aria-pressed="${r === role}">${ROLES[r][0]} ${bi(ROLES[r][1], ROLES[r][2])}</button>`).join("")}
      <small>${bi("لا يُحفظ شيء", "Nothing is saved")}</small><button type="button" id="mhkv-x">🛡️ ${bi("رجوع إلى لوحة المطور", "Back to developer")}</button>
      <div id="mhkv-t" role="status" hidden>${bi("وضع المعاينة: لم يُحفظ شيء.", "Preview: nothing was saved.")}</div>`;
    b.onclick = e => { const x = e.target.closest("button"); if (!x) return; if (x.id === "mhkv-x") return leave(); if (x.dataset.r !== role) { ss.set(x.dataset.r); location.reload(); } };
    document.documentElement.appendChild(b);
    const fit = () => document.documentElement.style.setProperty("--mhkv-h", b.offsetHeight + "px"); fit(); addEventListener("resize", fit);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bar); else bar();
})();
