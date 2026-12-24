/* The department coordinator (المقرر / المنسق): what the pages share. window.CRD
   - four levels, what each one opens, and what the next one needs (the security rules enforce the permissions themselves);
   - the department's key (did), its default lecture days and times, the students' statuses and the kinds of request;
   - the seating plan: students of different sections side by side.
   Data (exam project): coordinators/{email}, coordDir/{email}, crdProps/{email} and depts/{did}/… (firestore.exam.rules).
   Used by exam/coordinator.html, exam/dept.html and the developer's dashboard (exam/roles-admin.js). */
(() => {
"use strict";
const C = window.CRD = {};
C.LEVELS = [
  {n: 1, ar: "مقرر جديد", en: "New coordinator", icon: "◽", color: "#64748b", perks: [
    ["استقبال الطلبة الجدد وتوثيقهم وتسجيلهم في القوائم الرسمية", "Receive, verify and register new students on the official lists"],
    ["إعداد الجدول الأسبوعي وتوزيعه على القاعات وإرساله إلى الأساتذة والطلبة", "Build the weekly timetable, assign halls, send it to teachers and students"],
    ["منح الإجازات الزمنية (ضمن يوم واحد)", "Grant hourly leave (within one day)"],
    ["متابعة طلبات الطلبة ومشكلاتهم والرد عليها، والتبليغات والإنذارات", "Answer students' requests and problems, announcements and warnings"],
    ["كشف غيابات الطلبة في كل المقررات من سجلات الأساتذة", "See every student's absences, from the teachers' registers"],
    ["إدارة القاعات وسعتها وأوقات المحاضرات", "Manage halls, their capacity and lecture times"],
    ["تسجيل محاضر اجتماعات القسم وطباعة التقرير الدوري", "Keep the minutes and print the periodic report"],
    ["تكليف وكيل ينوب عنه حتى 31 يوماً", "Name a deputy for up to 31 days"],
    ["ترشيح أستاذ جديد (يعتمده المطور)", "Propose a new teacher (the developer approves)"]]},
  {n: 2, ar: "مقرر نشِط", en: "Active coordinator", icon: "🌱", color: "#16a34a", perks: [
    ["إعداد الجداول الامتحانية وتوقيتاتها وتوزيع المراقبين", "Build exam timetables and assign invigilators"],
    ["توزيع مقاعد الطلبة على القاعات الامتحانية، مع باركود لكل مقعد", "Seat students in the exam halls, with a code for each seat"],
    ["متابعة حضور الطلبة في القاعات الامتحانية", "Follow attendance in the exam halls"],
    ["نقل الطالب من شعبة إلى شعبة، ورفعه من القوائم", "Move a student between sections, or take them off the lists"],
    ["منح الإجازات المرضية والحالات الطارئة حتى 3 أيام", "Grant sick and emergency leave up to 3 days"]]},
  {n: 3, ar: "مقرر متقدّم", en: "Advanced coordinator", icon: "⚡", color: "#2563eb", perks: [
    ["نقل الطالب بين الدراسة الصباحية والمسائية", "Move a student between morning and evening study"],
    ["إضافة أساتذة القسم مباشرة", "Add the department's teachers directly"],
    ["استلام درجات الأساتذة النهائية وإعداد كشوف النتائج", "Collect the teachers' final marks and prepare the result sheets"],
    ["الرد على اعتراضات الطلبة على الدرجات", "Answer students' objections to marks"],
    ["منح الإجازات حتى 14 يوماً", "Grant leave up to 14 days"]]},
  {n: 4, ar: "مقرر مميّز", en: "Distinguished coordinator", icon: "👑", color: "#c58a00", perks: [
    ["إعلان النتائج وإرسالها إلى الطلبة", "Release the results to the students"],
    ["ترحيل الناجحين إلى المرحلة التالية", "Promote passing students to the next year"],
    ["منح الإجازات حتى 30 يوماً", "Grant leave up to 30 days"],
    ["حذف قوائم الشُّعب والكشوف القديمة", "Delete old section lists and result sheets"]]}];
C.LEAVE_DAYS = [0, 0, 3, 14, 30];
// what the next level needs, measured from the coordinator's own work: s = stats (C.stats)
C.NEED = {
  2: [["days", 30, "يوماً في المهمة", "days in the post"], ["students", 40, "طالباً مسجّلاً في القوائم", "students on the lists"], ["tt", 2, "جدولان أسبوعيان منشوران", "weekly timetables published"], ["cases", 5, "طلبات طلبة مُجابة", "student requests answered"]],
  3: [["days", 90, "يوماً في المهمة", "days in the post"], ["exams", 1, "جدول امتحاني منشور", "exam timetable published"], ["seats", 1, "توزيع مقاعد مكتمل", "seating plan made"], ["cases", 25, "طلباً مُجاباً", "student requests answered"]],
  4: [["days", 180, "يوماً في المهمة", "days in the post"], ["exams", 3, "جداول امتحانية منشورة", "exam timetables published"], ["results", 2, "كشفا نتائج مُعدّان", "result sheets prepared"], ["cases", 60, "طلباً مُجاباً", "student requests answered"]]};
C.level = n => C.LEVELS[Math.min(4, Math.max(1, +n || 1)) - 1];
C.badge = n => { const l = C.level(n); return `<span class="rbadge" title="${l.ar}" style="display:inline-block;padding:1px 9px;border-radius:999px;font-size:.8em;font-weight:700;color:#fff;background:${l.color};white-space:nowrap">${l.icon} <span lang="ar">${l.ar}</span><span lang="en">${l.en}</span></span>`; };
C.next = (n, s) => (C.NEED[n + 1] || []).map(([k, want, ar, en]) => ({k, want, have: s[k] || 0, ok: (s[k] || 0) >= want, ar, en}));

// one key per department: "جامعة واسط" + "قسم الهندسة الكهربائية" and small spelling differences give the same key
const norm = s => String(s || "").replace(/[\u064B-\u0652\u0640]/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/[^\p{L}\p{N}]+/gu, " ").trim().toLowerCase();
C.norm = norm;
C.did = (univ, dept) => { const u = norm(univ).replace(/^(ال)?جامعه /, ""), d = norm(dept).replace(/^قسم /, ""); return u && d ? (u + "~" + d).replace(/ /g, "-").slice(0, 200) : ""; };

C.STAGES = ["الأولى", "الثانية", "الثالثة", "الرابعة", "الخامسة", "ماجستير", "دكتوراه"];
C.SECTIONS = ["أ", "ب", "ج", "د", "هـ", "و", "بدون شعبة"];
C.SHIFTS = ["صباحي", "مسائي"];
C.rid = o => `${o.stage}_${o.section}_${o.shift}`;
C.rname = (o, en) => [en ? "Year " + o.stage : "المرحلة " + o.stage, o.section === "بدون شعبة" ? "" : (en ? "Section " : "شعبة ") + o.section, o.shift].filter(Boolean).join(" · ");
C.byRoll = (a, b) => C.STAGES.indexOf(a.stage) - C.STAGES.indexOf(b.stage) || C.SHIFTS.indexOf(a.shift) - C.SHIFTS.indexOf(b.shift) || C.SECTIONS.indexOf(a.section) - C.SECTIONS.indexOf(b.section);
C.DAYS = ["السبت", "الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس"];
C.DAYS_EN = ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu"];
C.dept0 = {halls: [], days: [1, 2, 3, 4, 5], slots: {"صباحي": ["8:30–10:30", "10:30–12:30", "12:30–2:30"], "مسائي": ["2:30–4:30", "4:30–6:30", "6:30–8:30"]}};
C.STATUS = {on: ["مستمر", "Enrolled"], defer: ["مؤجَّل", "Deferred"], off: ["مرقَّن قيده", "Struck off"], out: ["منقول إلى جهة أخرى", "Transferred out"], grad: ["متخرّج", "Graduated"]};
C.KINDS = {hour: ["إجازة زمنية", "Hourly leave", "⏱️"], sick: ["إجازة مرضية", "Sick leave", "🩺"], case: ["حالة طارئة (وفاة، زواج، ظرف خاص)", "Emergency", "🕊️"],
  sec: ["طلب نقل إلى شعبة أخرى", "Section change", "🔁"], shift: ["طلب نقل بين الصباحي والمسائي", "Morning/evening change", "🌗"], doc: ["طلب تأييد أو وثيقة", "Certificate or document", "📄"],
  appeal: ["اعتراض على درجة", "Objection to a mark", "⚖️"], prob: ["مشكلة أو شكوى", "Problem or complaint", "💬"], other: ["طلب آخر", "Other request", "📌"]};
C.ASK = Object.keys(C.KINDS).filter(k => k !== "appeal");   // an objection is sent from the result itself
C.leave = k => k === "hour" || k === "sick" || k === "case";
C.EXTYPE = {m1: ["امتحانات الشهر الأول", "First monthly exams"], m2: ["امتحانات الشهر الثاني", "Second monthly exams"], c1: ["امتحانات نهاية الكورس الأول", "First-semester finals"], c2: ["امتحانات نهاية الكورس الثاني", "Second-semester finals"], r2: ["امتحانات الدور الثاني", "Second-attempt exams"], x: ["امتحانات أخرى", "Other exams"]};
// may a coordinator of this level grant a leave of this kind and length (days)?
C.mayLeave = (lv, kind, from, to) => { const d = (to - from) / 864e5; if (!(d >= 0)) return false; return kind === "hour" ? d <= 1 : d <= C.LEAVE_DAYS[lv]; };

// "2:30–4:30" → ["14:30", "16:30"]: an hour before 7 is in the afternoon
C.times = t => { const m = String(t || "").match(/(\d{1,2}):(\d{2})\D+(\d{1,2}):(\d{2})/); if (!m) return null; const f = (h, i) => String(+h < 7 ? +h + 12 : +h).padStart(2, "0") + ":" + i, a = f(m[1], m[2]); let b = f(m[3], m[4]); if (b <= a) b = String(+m[3] + 12).padStart(2, "0") + ":" + m[4]; return [a, b]; };
// clashes in the weekly timetables: the same teacher, hall or section at the same time of the same study
C.clashes = (cells, all) => { const out = [];
  cells.forEach((c, i) => { all.concat(cells.map((x, j) => ({...x, _j: j}))).forEach(o => { if (o._j === i || (o._j !== undefined && o._j < i)) return;
    if (o.d !== c.d || o.s !== c.s || o.shift !== c.shift) return;
    if (c.h && o.h && norm(c.h) === norm(o.h)) out.push({k: "hall", c, o}); if ((c.te && c.te === o.te) || (!c.te && !o.te && c.t && norm(c.t) === norm(o.t))) out.push({k: "tch", c, o}); if (o.rid === c.rid) out.push({k: "sec", c, o}); }); });
  return out; };

// The seating plan: rolls = [{rid, list: [{sid, n, e}]}], halls = [{n, cap, cols}]. Each seat takes a student whose section is
// not the one beside them or in front of them where that is possible, always drawing first on the section with most left.
C.seat = (rolls, halls, rnd = Math.random) => {
  const q = rolls.map(r => ({rid: r.rid, l: r.list.map(x => [rnd(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1])})), out = [];
  for (const h of halls) { const cols = Math.max(1, +h.cols || 5), S = [];
    for (let i = 0; i < h.cap; i++) { const left = q.filter(x => x.l.length); if (!left.length) break;
      const beside = i % cols ? S[i - 1].rid : "", front = i >= cols ? S[i - cols].rid : "", most = L => L.reduce((a, b) => (b.l.length > a.l.length ? b : a));
      const best = left.filter(x => x.rid !== beside && x.rid !== front), ok = left.filter(x => x.rid !== beside), p = most(best.length ? best : ok.length ? ok : left);
      S.push({...p.l.pop(), rid: p.rid, seat: i + 1, r: Math.floor(i / cols) + 1, c: i % cols + 1}); }
    if (S.length) out.push({h: h.n, cols, list: S}); }
  return {halls: out, left: q.reduce((a, x) => a + x.l.length, 0)}; };

// a table pasted from Excel: first line = headings, first column = the name
C.paste = t => { const rows = String(t || "").replace(/\r/g, "").split("\n").filter(l => l.trim()).map(l => l.split(l.includes("\t") ? "\t" : /[,،;]/).map(x => x.trim())); return {head: rows[0] || [], rows: rows.slice(1)}; };
C.num = v => { const s = String(v ?? "").replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace("٫", ".").trim(); return s === "" || isNaN(+s) ? null : +s; };
// a suggestion only, for the coordinator to correct: 50 passes; failing up to half of the courses = second attempt
C.verdict = v => { const m = v.map(C.num); if (m.some(x => x === null)) return ""; const f = m.filter(x => x < 50).length; return !f ? "ناجح" : f <= m.length / 2 ? "مكمِل" : "راسب"; };
// ---------- between the department and the teachers' own registers ----------
// The department of the signed-in person: {did, dept, univ}, from their profile or their teacher's record. Kept for the page's life.
let DID = null;
C.mine = (db, u) => DID || (DID = (async () => { const em = String(u.email || "").toLowerCase(), g = r => r.get().then(d => (d.exists ? d.data() : {})).catch(() => ({})), p = await g(db.collection("profiles").doc(u.uid)), t = p.univ && p.dept ? {} : await g(db.collection("teachers").doc(em)), univ = p.univ || t.inst || "", dept = p.dept || t.dept || ""; return {univ, dept, did: C.did(univ, dept)}; })());
const T0 = t => (t && t.toMillis ? t.toMillis() : 0), iq = m => new Date(m + 3 * 36e5).toISOString().slice(0, 10);
// does this granted leave cover this lecture? A leave of days covers every lecture dated in it; an hourly one only a lecture opened in it.
C.covers = (x, l) => { const a = T0(x.from), z = T0(x.to), s = T0(l.startAt); return z - a >= 20 * 36e5 ? l.date >= iq(a) && l.date <= iq(z) : !!s && iq(s) === l.date && s < z && (T0(l.closedAt) || s + 36e5) > a; };
C.isFor = (x, m) => (x.em ? x.em === String(m.email || "").toLowerCase() : norm(x.n) === norm(m.name));
// A class section's own teacher opened its register: mark «excused» whoever was on granted leave and has no record, then keep the
// section's count of absences for the coordinator. cls = the class, M = [{uid, email, name, at}], L = lectures with l.in = {uid: record}.
C.syncClass = async (db, u, cls, M, L) => {
  const {did} = await C.mine(db, u), em = String(u.email || "").toLowerCase(); if (!did || String(cls.ownerEmail || "").toLowerCase() !== em || window.MHKV) return 0;
  const D = db.collection("depts").doc(did), F = firebase.firestore, done = L.filter(l => l.status === "closed"); if (!done.length || !M.length) return 0; let n = 0;
  const first = done.map(l => l.date).sort()[0], E = await D.collection("excused").where("to", ">=", F.Timestamp.fromMillis(Date.parse(first + "T00:00:00+03:00"))).get().then(q => q.docs.map(d => d.data())).catch(() => []), b = db.batch();
  done.forEach(l => M.forEach(m => { if (l.in[m.uid] || !E.some(x => C.isFor(x, m) && C.covers(x, l))) return; const r = {uid: m.uid, email: String(m.email || "").toLowerCase(), name: String(m.name || "").slice(0, 80), by: "leave", st: "x"}; b.set(db.collection("classes").doc(cls.id).collection("lectures").doc(l.id).collection("in").doc(m.uid), {...r, at: F.FieldValue.serverTimestamp()}); l.in[m.uid] = {...r, at: F.Timestamp.now()}; n++; }));
  if (n) await b.commit();
  const rows = {}; M.forEach(m => { const o = {n: String(m.name || "").slice(0, 80), e: String(m.email || "").toLowerCase(), a: 0, x: 0, l: 0, t: 0}; done.forEach(l => { const r = l.in[m.uid]; if (!r && T0(m.at) > (T0(l.closedAt) || T0(l.startAt) || Date.parse(l.date))) return; o.t++; if (!r) o.a++; else if (r.st === "a") o.a++; else if (r.st === "x") o.x++; else if (r.st === "l") o.l++; }); rows[m.uid] = o; });
  const ref = D.collection("abs").doc(cls.id), rec = {subject: cls.subjectName || cls.name || "", teacher: cls.teacher || "", te: em, stage: cls.stage || "", section: cls.section || "", shift: cls.shift || "", n: done.length, rows}, sig = o => JSON.stringify([o.n, Object.keys(o.rows || {}).sort().map(k => { const r = o.rows[k]; return [k, r.n, r.a, r.x, r.l, r.t]; })]);
  const old = await ref.get().then(d => d.data()).catch(() => null); if (!old || sig(old) !== sig(rec)) await ref.set({...rec, at: F.FieldValue.serverTimestamp()}).catch(() => {});
  return n; };
C.seatURL = (xid, sid) => `${location.origin}/exam/invigilator.html#x=${encodeURIComponent(xid)}&k=${encodeURIComponent(sid)}`;
C.sid = () => "s" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
})();
