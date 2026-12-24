/* Work groups (مجاميع العمل المشتركة): students from level 2 (one hour in the app), teachers and the owner open a group,
   invite classmates with a link or QR, chat, and see who is online now or when each member was last seen.
   Firestore (site project ee-hub-59690): groups/{gid} {name, by, byName, code, at}
     groups/{gid}/members/{uid} {name, email, code, lastSeen, at}   groups/{gid}/msgs/{id} {uid, name, text, at}
     groups/{gid}/sched/{c1|c2} the lecture timetable, and halls/{id} (assets/schedule.js)
   Each member's users/{uid} keeps "groups" (ids) so the app updates the online dot in every group they are in. */
(() => {
  const $ = id => document.getElementById(id), root = $("team-root"); if (!root || !window.firebase) return;
  const bi = (a, e) => `<span lang="ar">${a}</span><span lang="en">${e}</span>`;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
  const ar = () => document.documentElement.dataset.lang !== "en";
  const OWNERS = window.MHKV ? [] : ["mhmdhmazahkut@gmail.com"];
  try { firebase.app(); } catch (e) { return; }
  const auth = firebase.auth(), db = firebase.firestore(), FV = firebase.firestore.FieldValue;
  const SN = () => window.SiteNav, ONLINE = 5 * 60e3;
  const EXAMCFG = {apiKey: "AIzaSyC3b99ygVIeJUlly9amj1MCodZhj5eA4iA", authDomain: "exam-test2026.firebaseapp.com", projectId: "exam-test2026", storageBucket: "exam-test2026.firebasestorage.app", messagingSenderId: "150655928165", appId: "1:150655928165:web:cfb84e17d973b42aac038c"};
  const examApp = () => { try { return firebase.app("exam"); } catch (e) { try { return firebase.initializeApp(EXAMCFG, "exam"); } catch (x) { return null; } } };
  let EX = null, ROLE = "sub", STAFF = false;   // EX: the exam project's db when its sign-in is this same person
  const low = x => String(x || "").trim().toLowerCase();
  const qs = new URLSearchParams(location.search);
  let U = null, me = {}, groups = [], cur = null, unsub = [];
  const rid = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), v => "abcdefghjkmnpqrstuvwxyz23456789"[v % 31]).join("");
  const dot = ms => ms && Date.now() - ms < ONLINE
    ? `<span title="${ar() ? "متصل الآن" : "Online"}" style="display:inline-block;width:10px;height:10px;border-radius:50%;background:#22c55e;box-shadow:0 0 0 3px rgba(34,197,94,.25)"></span>`
    : `<span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:#9aa5ab"></span>`;
  const ago = ms => { if (!ms) return bi("لم يتصل بعد", "Never"); if (Date.now() - ms < ONLINE) return `<b style="color:#16a34a">${bi("متصل الآن", "Online now")}</b>`;
    const m = Math.max(1, Math.round((Date.now() - ms) / 60e3)), h = Math.round(m / 60), d = Math.round(m / 1440);
    return bi("آخر اتصال ", "Last seen ") + (m < 60 ? bi(`منذ ${m} د`, `${m} min ago`) : h < 24 ? bi(`منذ ${h} س`, `${h} h ago`) : bi(`منذ ${d} يوم`, `${d} days ago`)); };
  const tms = t => t && t.toMillis ? t.toMillis() : 0;
  const saveIds = () => { try { localStorage.setItem("mhk-groups:" + U.uid, JSON.stringify(groups.map(g => g.id))); } catch (e) {} };
  const msg = (h, ok) => `<p class="msg ${ok ? "ok" : "err"}" style="margin:8px 0">${h}</p>`;
  const stopAll = () => { unsub.forEach(f => f()); unsub = []; window.MHKGroup = null; window.MHKChatOpen = ""; };

  auth.onAuthStateChanged(async u => {
    stopAll(); U = u;
    if (!u) { root.innerHTML = `<div class="card"><p>${bi("سجّل الدخول لتفتح مجاميع العمل.", "Sign in to open work groups.")}</p><a class="tbtn" href="/login.html?next=${encodeURIComponent(location.pathname + location.search)}">${bi("دخول", "Sign in")}</a></div>`; return; }
    try { const d = await db.collection("users").doc(u.uid).get(); me = d.data() || {}; } catch (e) { me = {}; }
    try { if (window.MHKLab) me.score = (await window.MHKLab.score(u.uid, u.email)).points; } catch (e) {}
    STAFF = await db.collection("staff").doc(low(u.email)).get().then(d => d.exists).catch(() => false);
    EX = null; ROLE = OWNERS.includes(low(u.email)) ? "own" : STAFF ? "tch" : "sub";
    try { const ea = examApp(); const eu = ea && await new Promise(r => { const off = ea.auth().onAuthStateChanged(x => { off(); r(x); }, () => r(null)); });
      if (eu && low(eu.email) === low(u.email)) { EX = ea.firestore();
        if (ROLE === "sub") { if (await EX.collection("teachers").doc(low(u.email)).get().then(d => d.exists).catch(() => false)) ROLE = "tch";
          else if (await EX.collection("approved").doc(low(u.email)).get().then(d => d.exists).catch(() => false)) ROLE = "stu"; } } } catch (e) {}
    const inv = qs.get("g") && qs.get("c") ? {g: qs.get("g"), c: qs.get("c")} : null;
    if (inv) { await join(inv.g, inv.c); history.replaceState(null, "", location.pathname); }
    await loadGroups();
    const og = qs.get("open"), ot = qs.get("tab") === "sched" ? "sched" : undefined; if (og && groups.some(g => g.id === og)) { history.replaceState(null, "", location.pathname); return open(og, ot); }
    home();
  });

  addEventListener("hashchange", () => { if (U && location.hash === "#new") home(); });
  async function loadGroups() {
    const ids = (me.groups || []).slice(0, 20);
    const got = await Promise.all(ids.map(id => db.collection("groups").doc(id).get().then(d => d.exists ? {id, ...d.data()} : null).catch(() => null)));
    groups = got.filter(Boolean); saveIds();
  }
  // teachers and the owner from the start; students from level 2 (5 hours): one group at level 2, three from level 3
  const myMin = () => (me.score != null ? me.score : me.usageMin || 0), myLv = () => (SN() ? SN().level("stu", myMin()).n : 1);
  const madeByMe = () => groups.filter(g => g.by === U.uid).length, cap = () => (SN() ? SN().groupCap(SN().perkN(myLv())) : 1);
  const staffLike = () => ROLE === "own" || ROLE === "tch" || STAFF;
  const canCreate = () => staffLike() || (myMin() >= 300 && (ROLE === "stu" || !EX) && madeByMe() < cap());
  const invitesRef = () => db.collection("invites").doc(low(U.email)).collection("g");

  const css = document.createElement("style");
  css.textContent = `.tg-in,.tg select{font:inherit;font-size:16px;color:var(--ink);background:var(--pet2);border:1px solid var(--line);border-radius:10px;padding:8px 12px;min-height:44px;width:100%;box-sizing:border-box}
.tg-step{border:1px solid var(--line);border-radius:14px;padding:14px;margin:12px 0}.tg-step h3{margin:0 0 4px;display:flex;align-items:center;gap:10px}.tg-n{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:50%;background:var(--cu);color:#fff;font-size:16px;flex:none}
.tg-step .note{margin:0 0 10px}.tg-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.tg-row .tg-in{flex:1 1 200px;width:auto;min-width:0}.tg-row .tbtn{min-height:44px}
.tg-p{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:8px 0;border-bottom:1px solid var(--line)}.tg-p>div{flex:1;min-width:150px;overflow-wrap:anywhere}.tg-p .tbtn{min-height:36px;padding:0 12px}
.tg-chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}.tg-chips span{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);border-radius:20px;padding:2px 12px;background:var(--pet2)}.tg-chips button{border:0;background:transparent;color:inherit;font:inherit;cursor:pointer;min-width:32px;min-height:32px}
.tg-sims{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:6px}.tg-sims label,.tg-my label{display:flex;gap:8px;align-items:center;font-weight:400;border:1px solid var(--line);border-radius:10px;padding:6px 10px;min-height:44px;box-sizing:border-box;cursor:pointer}.tg-sims label:has(:checked),.tg-my label:has(:checked){border-color:var(--cu);background:var(--pet2);font-weight:700}.tg input[type=checkbox]{width:18px;height:18px;accent-color:var(--cu);flex:none}
.tg-my{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:6px;max-height:300px;overflow:auto;margin:8px 0}
.tg-tabs{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0}.tg-tabs button{flex:1 1 100px;font:inherit;font-weight:700;min-height:48px;border-radius:12px;border:1.5px solid var(--line);background:transparent;color:inherit;cursor:pointer}.tg-tabs button[aria-selected=true]{background:var(--cu);border-color:var(--cu);color:#fff}.tg [hidden]{display:none!important}
.ag-w{overflow-x:auto}.ag{width:100%;border-collapse:collapse;font-size:.92em}.ag th,.ag td{text-align:start;padding:8px 6px;border-bottom:1px solid var(--line);vertical-align:middle}.ag th{font-size:.86em;border-bottom-width:2px}.ag td small{opacity:.75}.ag td:nth-child(n+6){white-space:nowrap}.ag-l{display:none}.ag-hot{background:#b3261e;color:#fff;border-radius:999px;padding:1px 9px}.ag .tbtn{min-height:36px;padding:0 12px}
@media(max-width:760px){.ag thead{display:none}.ag tr{display:block;border:1px solid var(--line);border-radius:14px;padding:8px 12px;margin:10px 0}.ag td{display:flex;justify-content:space-between;gap:12px;border-bottom:1px dashed var(--line);padding:6px 0}.ag td:last-child{border:0}.ag td:last-child .tbtn{width:100%;justify-content:center}.ag-l{display:inline;opacity:.75;flex:none}.ag td>span:last-child{text-align:end}}`;
  document.head.appendChild(css);
  const myName = () => (me.name || U.displayName || U.email || "").slice(0, 60);
  const isDev = () => OWNERS.includes(low(U.email));

  // ---------- choosing people: search, scan, or (a teacher) from their own students ----------
  // o.buttons(p) → [[label, fn(p, btn)], …] beside each person found; o.scan() opens the camera; o.many(list) adds a ticked list
  function people(el, o) {
    el.innerHTML = `<div class="tg-row"><input class="tg-in" data-q placeholder="${ar() ? "اسم الطالب أو @اليوزر أو الإيميل" : "Name, @username or email"}" aria-label="${ar() ? "بحث عن طالب" : "Find a student"}"><button class="tbtn" type="button" data-go>🔍 ${bi("بحث", "Search")}</button>
      <button class="tbtn ghost" type="button" data-scan>📷 ${bi("مسح باركود", "Scan QR")}</button>${EX && (ROLE === "tch" || ROLE === "own") && o.many ? `<button class="tbtn ghost" type="button" data-my>🎓 ${bi("من طلابي", "From my students")}</button>` : ""}</div><div data-out></div>`;
    const q = el.querySelector("[data-q]"), out = el.querySelector("[data-out]");
    const go = async () => { if (q.value.trim().length < 2) return q.focus(); out.innerHTML = "⏳"; const l = await findPeople(q.value);
      if (!l.length) { out.innerHTML = `<p class="note">${EX ? bi("لم يُعثر على أحد. جرّب الإيميل كاملاً.", "No one found. Try the full email.") : bi("اكتب الإيميل كاملاً (البحث بالاسم واليوزر يحتاج دخولك في الامتحانات بنفس الحساب).", "Type the full email (name/username search needs the same account signed in to exams).")}</p>`; return; }
      out.innerHTML = l.map((x, i) => `<div class="tg-p"><div><b>${esc(x.name || x.email)}</b>${x.handle ? ` <small><bdi dir="ltr">@${esc(x.handle)}</bdi></small>` : ""}${x.role && ROLE_T[x.role] ? ` <small>· ${bi(...ROLE_T[x.role])}</small>` : ""}</div>${o.buttons(x).map((b, k) => `<button class="tbtn${k ? " ghost" : ""}" type="button" data-b="${i},${k}">${b[0]}</button>`).join("")}</div>`).join("");
      out.querySelectorAll("[data-b]").forEach(b => b.onclick = () => { const [i, k] = b.dataset.b.split(","); o.buttons(l[i])[k][1](l[i], b); }); };
    el.querySelector("[data-go]").onclick = go; q.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); go(); } };
    el.querySelector("[data-scan]").onclick = () => o.scan();
    const my = el.querySelector("[data-my]"); if (my) my.onclick = async () => { out.innerHTML = "⏳"; const l = await myStudents();
      if (!l.length) { out.innerHTML = `<p class="note">${bi("لا يوجد طلاب مسجّلون عندك بعد. يظهر هنا طلاب صفوفك ومن وثّقتهم.", "No students yet. Your classes' students and those you verified show here.")}</p>`; return; }
      out.innerHTML = `<div class="tg-my">${l.map((x, i) => `<label><input type="checkbox" value="${i}"><span>${esc(x.name)}${x.info ? `<br><small>${esc(x.info)}</small>` : ""}</span></label>`).join("")}</div><div class="tg-row"><button class="tbtn" type="button" data-add>➕ ${bi("إضافة المحددين", "Add the ticked")}</button><button class="tbtn ghost" type="button" data-all>${bi("تحديد الكل", "Tick all")}</button></div>`;
      const cb = [...out.querySelectorAll("input")]; out.querySelector("[data-all]").onclick = () => { const v = !cb.every(c => c.checked); cb.forEach(c => c.checked = v); };
      out.querySelector("[data-add]").onclick = async e => { const s = cb.filter(c => c.checked).map(c => l[+c.value]); if (!s.length) return; e.currentTarget.disabled = true; await o.many(s); out.innerHTML = ""; }; };
  }
  async function myStudents() {
    const em = low(U.email), m = new Map(), put = (e, name, info) => { e = low(e); if (e && e !== em && !m.has(e)) m.set(e, {email: e, name: name || e, info: info || ""}); };
    try { const c = await EX.collection("classes").where("ownerEmail", "==", em).get();
      await Promise.all(c.docs.map(async d => { const q = await d.ref.collection("members").where("status", "==", "approved").get(); q.docs.forEach(x => put(x.data().email, x.data().name, d.data().name)); })); } catch (e) {}
    try { (await EX.collection("approved").where("by", "==", em).get()).docs.forEach(d => put(d.id, d.data().name, d.data().stage)); } catch (e) {}
    return [...m.values()].sort((a, b) => a.name.localeCompare(b.name, "ar"));
  }
  const simBoxes = list => `<div class="tg-sims">${list.map(x => `<label><input type="checkbox" data-sim="${x[0]}"><span>${bi(esc(x[2]), esc(x[3]))}</span></label>`).join("")}</div>`;
  const ticked = el => [...el.querySelectorAll("[data-sim]:checked")].map(c => c.dataset.sim);
  // the developer adds simulators at once; a teacher's choice goes to the developer as requests
  async function wantSims(g, ids, note) {
    if (!ids.length) return;
    if (isDev()) { await db.collection("groups").doc(g.id).update({sims: FV.arrayUnion(...ids)}); g.sims = [...new Set((g.sims || []).concat(ids))]; return; }
    await Promise.all(ids.map(sim => db.collection("simReqs").add(Object.assign({gid: g.id, gname: g.name, sim, simName: simName(sim).slice(0, 80), by: U.uid, byName: myName(), email: low(U.email), status: "new", at: FV.serverTimestamp()}, note ? {note} : {}))));
  }
  const simNote = () => isDev() ? bi("تُفتح لأعضاء المجموعة مباشرة.", "They open for the members at once.") : bi("حدّد ما تحتاجه، فيصل طلبك إلى المطوّر، ويُفتح المحاكي لكل أعضاء المجموعة بعد موافقته.", "Tick what you need. The request goes to the developer, and each simulator opens for all members once approved.");

  function home() {
    stopAll(); cur = null;
    const min = me.score != null ? me.score : me.usageMin || 0, lb = SN() ? SN().levelBadge("stu", min) : "", picked = [];
    root.innerHTML = `<div class="tg"><div class="card"><h1 style="margin-top:0">👥 ${bi("مجاميع العمل المشتركة", "Work groups")}</h1>
      <p>${ROLE === "tch" || ROLE === "own" ? (SN() ? SN().levelBadge("tch", min) : "") : lb} · ${bi("وقتك في التطبيق:", "Your time in the app:")} <b>${SN() ? SN().usageText(min) : min}</b></p>
      <div id="t-inv"></div>
      <div class="tg-row" style="margin-top:10px"><span style="flex:1;min-width:200px">${bi("امسح باركود مجموعة لتنضم فوراً، أو باركود شخص لتضيفه إلى مجموعتك.", "Scan a group's QR to join at once, or a person's QR to add them to your group.")}</span>
        <button class="tbtn ghost" type="button" id="t-scan">📷 ${bi("مسح باركود", "Scan QR")}</button></div></div>
      ${ROLE === "own" ? `<div class="card" style="margin-top:14px" id="all"><h2 style="margin-top:0">🗂️ ${bi("كل المجاميع", "All groups")} <small id="ag-n"></small></h2><div id="t-all">⏳</div></div>` : ""}
      ${groups.length ? `<div class="card" style="margin-top:14px"><h2 style="margin-top:0">${bi("مجموعاتي", "My groups")} (${groups.length})</h2>
      ${groups.map(g => `<div class="tg-p"><div><b>👥 ${esc(g.name)}</b><br><small>${g.by === U.uid ? bi("أنت منشئها", "You made it") : bi("أنشأها", "by") + " " + esc(g.byName || "")} · 🧪 ${(g.sims || []).length}</small></div>
        <button class="tbtn" type="button" data-open="${esc(g.id)}">${bi("دخول", "Open")}</button><button class="tbtn ghost" type="button" data-open="${esc(g.id)}" data-tab="sched">🗓️ ${bi("جدول المحاضرات", "Timetable")}</button>${g.by === U.uid ? `<button class="tbtn ghost" type="button" data-open="${esc(g.id)}" data-tab="stu">🎓 ${bi("إضافة طلاب", "Add students")}</button><button class="tbtn ghost" type="button" data-open="${esc(g.id)}" data-tab="sim">🧪 ${bi("إضافة محاكيات", "Add simulators")}</button>` : ""}</div>`).join("")}</div>` : ""}
      <div class="card" style="margin-top:14px"><h2 id="new" style="margin-top:0">➕ ${bi("إنشاء مجموعة جديدة", "Create a new group")}</h2>
      ${canCreate() ? `<form id="t-new">
        <div class="tg-step"><h3><span class="tg-n">1</span>${bi("اسم المجموعة", "Group name")}</h3><input class="tg-in" id="t-name" required maxlength="60" aria-label="${ar() ? "اسم المجموعة" : "Group name"}" placeholder="${ar() ? "مثال: مشروع منظومة الإنارة الذكية" : "e.g. Smart lighting project"}"></div>
        <div class="tg-step"><h3><span class="tg-n">2</span>${bi("الطلاب", "Students")} <small id="t-pn"></small></h3><p class="note">${bi("ابحث عن الطالب أو امسح باركوده. تستطيع إضافة غيرهم لاحقاً من داخل المجموعة.", "Search for a student or scan their QR. You can add more later inside the group.")}${ROLE === "tch" || ROLE === "own" ? " " + bi("ويصل إشعار بالمجموعة إلى بقية طلابك، فيطلبون الانضمام وأنت تقبل أو ترفض.", "Your other students are notified and can ask to join; you accept or refuse.") : ""}</p><div id="t-ppl"></div><div class="tg-chips" id="t-chips"></div></div>
        <div class="tg-step"><h3><span class="tg-n">3</span>${bi("المحاكيات", "Simulators")} <small id="t-sn"></small></h3><p class="note">${simNote()}</p><div id="t-sb">${simBoxes(SIMS())}</div></div>
        <button class="tbtn" type="submit" id="t-make" style="width:100%;justify-content:center;min-height:52px;font-size:17px">✅ ${bi("إنشاء المجموعة", "Create the group")}</button></form>`
        : `<p class="note">🔒 ${(ROLE === "stu" || !EX) && myMin() >= 300 ? bi(`أنشأت ${madeByMe()} من ${cap()} ${cap() > 1 ? "مجاميع" : "مجموعة"} يسمح بها مستواك. ${myLv() < 3 ? "في المستوى الثالث «متقدّم» (15 ساعة) تستطيع إنشاء 3 مجاميع." : "احذف مجموعة انتهى عملها لتنشئ غيرها."}`, `You made ${madeByMe()} of the ${cap()} group(s) your level allows. ${myLv() < 3 ? "At level 3, Advanced (15 h), you may make 3 groups." : "Delete a group that is done to make another."}`)
          : ROLE === "stu" || !EX ? bi(`تستطيع إنشاء مجموعة حين تصل المستوى الثاني «نشِط» (5 ساعات). باقي لك ${SN() ? SN().usageText(Math.max(0, 300 - min)) : Math.max(0, 300 - min) + " دقيقة"}. وتستطيع الآن الانضمام إلى مجموعة بدعوة من زميلك.`, `You can create a group at level 2, Active (5 h): ${Math.max(0, 300 - min)} min to go. You can still join with a classmate's invite.`)
          : bi("إنشاء المجاميع متاح للطلاب الموثّقين من المستوى الثاني وللأساتذة. وتستطيع الانضمام إلى مجموعة بدعوة من زميلك.", "Creating groups is for approved students from level 2 and for teachers. You can still join with an invite.")}</p>`}
      <div id="t-m" role="status"></div></div>
      ${ROLE === "own" ? `<div class="card" style="margin-top:14px" id="sims"><h2 style="margin-top:0">🔐 ${bi("المحاكيات: الطلبات والقفل", "Simulators: requests and locks")}</h2><div id="t-dev">…</div></div>` : ""}</div>`;
    root.querySelectorAll("[data-open]").forEach(a => a.onclick = () => open(a.dataset.open, a.dataset.tab));
    if (location.hash === "#new") setTimeout(() => { $("new").scrollIntoView({block: "start"}); if ($("t-name")) $("t-name").focus({preventScroll: true}); }, 100);
    drawInvites(); $("t-scan").onclick = scan;
    if (ROLE === "own") { devPanel(); allGroups(); }
    if (location.hash === "#all" && $("all")) setTimeout(() => $("all").scrollIntoView({block: "start"}), 100);
    const f = $("t-new"); if (!f) return;
    const chips = () => { $("t-pn").textContent = picked.length ? `(${picked.length})` : "";
      $("t-chips").innerHTML = picked.map((p, i) => `<span>${esc(p.name || p.email)}<button type="button" data-x="${i}" aria-label="${ar() ? "إزالة" : "Remove"}">✕</button></span>`).join("");
      $("t-chips").querySelectorAll("[data-x]").forEach(b => b.onclick = () => { picked.splice(+b.dataset.x, 1); chips(); }); };
    const pick = p => { if (low(p.email) === low(U.email) || picked.some(x => low(x.email) === low(p.email))) return false; picked.push(p); chips(); return true; };
    people($("t-ppl"), {buttons: () => [[`➕ ${bi("إضافة", "Add")}`, (p, b) => { pick(p); b.disabled = true; b.innerHTML = "✅"; }]], many: async l => l.forEach(pick),
      scan: () => scanPeople(bi("المجموعة الجديدة", "New group"), async p => pick(p) ? bi("اختير للمجموعة", "Chosen for the group") : bi("مختار مسبقاً", "Already chosen"))});
    $("t-sb").onchange = () => { const n = ticked($("t-sb")).length; $("t-sn").textContent = n ? `(${n})` : ""; };
    f.onsubmit = async e => { e.preventDefault();
      const name = $("t-name").value.trim().slice(0, 60); if (!name) return $("t-name").focus();
      const id = rid(16), code = rid(10), nm = myName(), sims = ticked($("t-sb")), btn = $("t-make"); btn.disabled = true; $("t-m").innerHTML = "⏳";
      try {
        const b = db.batch(), G = db.collection("groups").doc(id);
        b.set(G, {name, by: U.uid, byName: nm, code, at: FV.serverTimestamp()});
        b.set(G.collection("members").doc(U.uid), {name: nm, email: U.email || "", code, lastSeen: FV.serverTimestamp(), at: FV.serverTimestamp()});
        await b.commit();
        await db.collection("users").doc(U.uid).set({groups: FV.arrayUnion(id)}, {merge: true});
      } catch (er) { btn.disabled = false; $("t-m").innerHTML = msg(er.code === "permission-denied" ? bi("تعذّر فتح المجموعة (المستوى الثاني مطلوب، أو لم تُنشر القواعد بعد).", "Could not open the group (level 2 needed, or rules not published).") : esc(er.code || String(er))); return; }
      me.groups = (me.groups || []).concat(id); await loadGroups();
      const g = groups.find(x => x.id === id); if (!g) return home();
      // the announcement first: whoever was picked by name then gets a direct add in its place
      const told = ROLE === "tch" || ROLE === "own" ? await offerToStudents(id, name, nm).catch(() => 0) : 0;
      const bad = []; for (const p of picked) { try { await window.MHKScan.invite(g, p, nm); } catch (er) { bad.push(p.name || p.email); } }
      let simBad = false; try { await wantSims(g, sims); } catch (er) { simBad = true; }
      const ok = picked.length - bad.length;
      open(id, "stu", msg(`✅ ${bi("أُنشئت المجموعة.", "Group created.")}${ok ? " " + bi(`أُضيف ${ok} من الطلاب.`, `${ok} students added.`) : ""}${told ? " " + bi(`ووصل إشعار بالمجموعة إلى ${told} من طلابك ليطلبوا الانضمام.`, `${told} of your students were notified and can ask to join.`) : ""}${sims.length && !simBad ? " " + (isDev() ? bi(`أُضيف ${sims.length} من المحاكيات.`, `${sims.length} simulators added.`) : bi(`أُرسل طلب ${sims.length} من المحاكيات إلى المطوّر.`, `${sims.length} simulators requested from the developer.`)) : ""}`, true)
        + (bad.length ? msg(bi("لم تتم إضافة: ", "Not added: ") + bad.map(esc).join("، ")) : "") + (simBad ? msg(bi("لم يُرسل طلب المحاكيات. أعد المحاولة من قسم المحاكيات.", "The simulator request was not sent. Try again under Simulators.")) : ""));
    };
  }

  // ---------- scanning (assets/scan.js) ----------
  const needEX = () => bi("لقراءة باركود الأشخاص افتح «صفحتي» مرة واحدة وسجّل فيها بنفس الحساب.", "To read people's QR codes, open “My page” once and sign in there with the same account.");
  // home: a group's QR joins it; a person's QR offers my groups
  function scan() {
    const S = window.MHKScan;
    S.open({title: `📷 ${bi("مسح باركود", "Scan a QR")}`, hint: bi("وجّه الكاميرا إلى باركود المجموعة لتنضم، أو باركود شخص لتضيفه إلى إحدى مجاميعك.", "Point the camera at a group's QR to join, or a person's QR to add them to one of your groups."), onHit: async (hit, ui) => {
      if (hit.k === "group") { ui.close(); await join(hit.g, hit.c); await loadGroups(); return (me.groups || []).includes(hit.g) ? open(hit.g) : home(); }
      if (hit.k !== "person") return ui.say(bi("هذا ليس باركود مجموعة أو شخص.", "This is not a group's or a person's QR."));
      if (!EX) return ui.say(needEX());
      const p = await S.person(EX, hit); if (!p) return ui.say(bi("لا يوجد حساب بهذا الباركود.", "No account for this QR."));
      if (low(p.email) === low(U.email)) return ui.say(bi("هذا باركودك أنت 🙂", "This is your own QR 🙂"));
      const el = ui.show(S.row(p) + `<div class="sc-m"></div><div class="sc-a"><button type="button" data-again>📷 ${bi("مسح آخر", "Scan another")}</button></div>`);
      el.querySelector("[data-again]").onclick = ui.again; S.pickGroup(el.querySelector(".sc-m"), p, me.name); }});
  }
  // one student after another without closing the camera; take(p) does the adding and answers with a line of text
  function scanPeople(title, take) {
    const S = window.MHKScan, done = new Set();
    S.open({many: true, title: `📷 ${bi("إضافة بالباركود", "Add by QR")} · ${title}`, hint: bi("امسح باركود كل شخص من صفحته، واحداً بعد الآخر، ثم اضغط «تم».", "Scan each person's QR from their page, one after another, then press “Done”."), onHit: async (hit, ui) => {
      if (hit.k !== "person") return ui.say(bi("هذا ليس باركود شخص. اطلب منه فتح «صفحتي» وعرض باركوده.", "This is not a person's QR. Ask them to open “My page” and show theirs."));
      if (!EX) return ui.say(needEX());
      const p = await S.person(EX, hit); if (!p) return ui.say(bi("لا يوجد حساب بهذا الباركود.", "No account for this QR."));
      if (low(p.email) === low(U.email)) return ui.say(bi("هذا باركودك أنت 🙂", "This is your own QR 🙂"));
      if (done.has(p.uid)) return ui.say(bi("مسحته قبل قليل.", "Already scanned."), true);
      const t = await take(p); done.add(p.uid);
      ui.say(`✅ ${bi(`العدد: ${done.size}`, `Count: ${done.size}`)}`, true); ui.log(S.row(p, `<small class="sc-ok">${t}</small>`)); }});
  }
  // ---------- the developer: simulator requests from teachers, and which simulators are locked ----------
  const SIMS = () => (SN() && SN().SIMS) || [];
  const simName = id => { const x = SIMS().find(s => s[0] === id); return x ? x[2] : id; };
  // every group on the site, for the developer only (the rules let nobody else list them)
  let ALL = [], agN = 0;
  async function allGroups() {
    if (!$("t-all")) return; const run = ++agN;
    const size = q => q.get().then(x => x.docs).catch(() => []);
    let gs; try { gs = (await db.collection("groups").get()).docs.map(d => ({id: d.id, ...d.data()})); }
    catch (e) { if ($("t-all")) $("t-all").innerHTML = msg(esc(e.code || String(e))); return; }
    const [jr, sr, staff, exs] = await Promise.all([size(db.collection("joinReqs").where("status", "==", "pending")), size(db.collection("simReqs").where("status", "==", "new")), size(db.collection("staff")), EX ? EX.collection("exams").get().then(x => x.docs).catch(() => null) : null]);
    const teachers = new Set(staff.map(d => low(d.id)));
    await Promise.all(gs.map(async g => {
      const [mm, last] = await Promise.all([db.collection("groups").doc(g.id).collection("members").get().then(q => q.docs).catch(() => null), size(db.collection("groups").doc(g.id).collection("msgs").orderBy("at", "desc").limit(1))]);
      const boss = mm && mm.find(d => d.id === g.by), st = mm && mm.filter(d => d.id !== g.by);
      g.x = {mail: boss ? low(boss.data().email) : "", n: st ? st.length : null, on: (mm || []).filter(d => Date.now() - tms(d.data().lastSeen) < ONLINE).length,
        jr: jr.filter(d => d.data().gid === g.id).length, sr: sr.filter(d => d.data().gid === g.id).length, ex: exs ? exs.filter(d => d.data().groupId === g.id).length : null, last: last.length ? tms(last[0].data().at) : 0};
      g.x.tch = teachers.has(g.x.mail); g.x.own = OWNERS.includes(g.x.mail); }));
    if (run !== agN || !$("t-all")) return;
    ALL = gs.sort((a, b) => tms(b.at) - tms(a.at));
    const day = ms => ms ? new Date(ms).toLocaleDateString(ar() ? "ar-IQ" : "en-GB", {day: "numeric", month: "short", timeZone: "Asia/Baghdad"}) : "—", sum = k => ALL.reduce((a, g) => a + (g.x[k] || 0), 0);
    const H = [["المجموعة", "Group"], ["الأستاذ", "Teacher"], ["الطلبة المنضمون", "Students joined"], ["المحاكيات", "Simulators"], ["الامتحانات", "Exams"], ["آخر رسالة", "Last message"]];
    $("ag-n").textContent = `(${ALL.length})`;
    $("t-all").innerHTML = `<p class="note" style="margin:0 0 10px">🛡️ ${bi("تظهر لك وحدك.", "Only you see this.")} ${bi("مجموع الطلبة المنضمين:", "Students joined in total:")} <b>${sum("n")}</b></p>
      <div class="tg-row" style="margin-bottom:10px"><input class="tg-in" id="ag-q" type="search" placeholder="${ar() ? "ابحث باسم المجموعة أو الأستاذ" : "Search by group or teacher"}" aria-label="${ar() ? "بحث في المجاميع" : "Search groups"}"><button class="tbtn ghost" type="button" id="ag-r">🔄 ${bi("تحديث", "Refresh")}</button></div>
      <div class="ag-w"><table class="ag"><thead><tr>${H.map(h => `<th>${bi(...h)}</th>`).join("")}<th></th></tr></thead><tbody id="ag-b"></tbody></table></div>`;
    const num = (n, hot) => n === null ? "؟" : hot && n ? `<b class="ag-hot">${n}</b>` : `<b>${n}</b>`;
    const sub = (n, a, e, hot) => n ? `<br><small>${hot ? `<b class="ag-hot">${n}</b>` : n} ${bi(a, e)}</small>` : "";   // shown only when there is any
    const draw = () => { const q = low($("ag-q").value), L = ALL.filter(g => !q || low([g.name, g.byName, g.x.mail].join(" ")).includes(q));
      $("ag-b").innerHTML = L.map(g => { const c = [`<b>👥 ${esc(g.name)}</b><br><small>${bi("أُنشئت", "Created")} ${day(tms(g.at))}</small>`,
          `${esc(g.byName || "—")}${g.x.own || g.x.tch ? "" : ` <small>(${bi("طالب", "student")})</small>`}<br><small dir="ltr">${esc(g.x.mail).replace("@", "<wbr>@")}</small>`,
          num(g.x.n) + sub(g.x.on, "متصل الآن", "online now") + sub(g.x.jr, "طلب انضمام", "join requests", true), num((g.sims || []).length) + sub(g.x.sr, "طلب معلّق", "pending requests", true), num(g.x.ex), day(g.x.last)];
        return `<tr>${c.map((v, i) => `<td><span class="ag-l">${bi(...H[i])}</span><span>${v}</span></td>`).join("")}<td><button class="tbtn" type="button" data-ag="${esc(g.id)}">${bi("دخول", "Open")}</button></td></tr>`; }).join("")
        || `<tr><td colspan="7">${ALL.length ? bi("لا توجد نتيجة.", "No match.") : bi("لا توجد مجاميع بعد.", "No groups yet.")}</td></tr>`;
      $("ag-b").querySelectorAll("[data-ag]").forEach(b => b.onclick = () => open(b.dataset.ag, "stu")); };
    draw(); $("ag-q").oninput = draw; $("ag-r").onclick = () => { $("ag-r").disabled = true; allGroups(); };
  }
  async function devPanel() {
    const box = $("t-dev"); if (!box) return;
    let reqs = [], cfg = {};
    try { reqs = (await db.collection("simReqs").where("status", "==", "new").get()).docs; } catch (e) {}
    try { cfg = (await db.collection("config").doc("sims").get()).data() || {}; } catch (e) {}
    const locked = new Set(cfg.all ? SIMS().map(x => x[0]).filter(id => !(cfg.open || []).includes(id)) : (cfg.locked || []));
    box.innerHTML = `<h3 style="margin:0 0 6px">📨 ${bi("طلبات الأساتذة", "Teachers' requests")} (${reqs.length})</h3>
      ${reqs.length ? reqs.map(d => { const x = d.data(); return `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:8px 0;border-bottom:1px solid rgba(127,127,127,.2)">
        <div style="flex:1;min-width:220px"><b>${esc(simName(x.sim))}</b><br><small>👤 ${esc(x.byName || x.email)} · 👥 ${esc(x.gname)}${x.note ? ` · 📝 ${esc(x.note)}` : ""}</small></div>
        <button class="tbtn" type="button" data-ok="${esc(d.id)}">✅ ${bi("موافقة", "Approve")}</button><button class="tbtn ghost" type="button" data-no="${esc(d.id)}">${bi("رفض", "Decline")}</button></div>`; }).join("")
        : `<p class="note">${bi("لا توجد طلبات جديدة.", "No new requests.")}</p>`}
      <h3 style="margin:16px 0 6px">🔒 ${bi("قفل المحاكيات", "Locked simulators")} <small id="t-lk-n" style="font-weight:400">(${locked.size}/${SIMS().length})</small></h3>
      <p class="note" style="margin:0 0 6px">${bi("المحاكي المقفل لا يفتح إلا لك وللمشتركين ولأعضاء المجاميع التي وافقت على إضافته إليها. (الأستاذ لا يفتح له أي محاكي إلا عن طريق مجموعته.)", "A locked simulator opens only for you, subscribers, and members of groups you approved it for. (Teachers get simulators only through their groups.)")}</p>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:4px 12px">${SIMS().map(x => `<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-lk="${x[0]}"${locked.has(x[0]) ? " checked" : ""}> <a href="${x[1]}" target="_blank" style="color:inherit">${esc(x[2])}</a></label>`).join("")}</div>
      <p style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><button class="tbtn ghost" type="button" id="t-lk-all">🔒 ${bi("تحديد الكل", "Select all")}</button><button class="tbtn ghost" type="button" id="t-lk-none">🔓 ${bi("إلغاء التحديد", "Clear")}</button><button class="tbtn" type="button" id="t-lk-save">💾 ${bi("حفظ القفل", "Save locks")}</button> <span id="t-lk-m"></span></p>`;
    box.querySelectorAll("[data-ok]").forEach(b => b.onclick = async () => { const d = reqs.find(r => r.id === b.dataset.ok), x = d.data();
      try { await db.collection("groups").doc(x.gid).update({sims: FV.arrayUnion(x.sim)}); await d.ref.update({status: "ok", done: FV.serverTimestamp()}); devPanel(); }
      catch (e) { alert(e.code === "not-found" ? (ar() ? "المجموعة حُذفت." : "The group was deleted.") : (e.code || e)); } });
    box.querySelectorAll("[data-no]").forEach(b => b.onclick = async () => { const d = reqs.find(r => r.id === b.dataset.no); await d.ref.update({status: "no", done: FV.serverTimestamp()}).catch(() => {}); devPanel(); });
    const boxes = () => [...box.querySelectorAll("[data-lk]")];
    $("t-lk-all").onclick = () => boxes().forEach(c => c.checked = true); $("t-lk-none").onclick = () => boxes().forEach(c => c.checked = false);
    $("t-lk-save").onclick = async () => { const l = boxes().filter(c => c.checked).map(c => c.dataset.lk);
      try { await db.collection("config").doc("sims").set({locked: l, all: FV.delete(), open: FV.delete(), at: FV.serverTimestamp()}, {merge: true}); $("t-lk-m").innerHTML = `<b style="color:#16a34a">✅ ${bi("حُفظ", "Saved")}</b>`; $("t-lk-n").textContent = `(${l.length}/${SIMS().length})`; }
      catch (e) { $("t-lk-m").textContent = e.code || e; } };
  }

  // invitations sent to my email: accept (join with the group's code) or decline
  async function drawInvites() {
    const box = $("t-inv"); if (!box) return;
    let q; try { q = await invitesRef().get(); } catch (e) { return; }
    const list = q.docs.filter(d => !(me.groups || []).includes(d.id));
    box.innerHTML = list.length ? `<div style="border:2px solid #16a34a;border-radius:12px;padding:10px;margin:8px 0"><b>📨 ${bi("دعوات للانضمام", "Invitations")} (${list.length})</b>
      ${list.map(d => { const x = d.data(); return `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px"><span style="flex:1">👥 <b>${esc(x.name)}</b> · ${bi("من", "from")} ${esc(x.byName || "")}</span>
        ${x.offer ? `<button class="tbtn" type="button" data-ask="${esc(d.id)}">${bi("طلب الانضمام", "Ask to join")}</button>` : `<button class="tbtn" type="button" data-acc="${esc(d.id)}">${bi("انضمام", "Join")}</button>`}<button class="tbtn ghost" type="button" data-dec="${esc(d.id)}">${bi("رفض", "Decline")}</button></div>`; }).join("")}</div>` : "";
    box.querySelectorAll("[data-acc]").forEach(b => b.onclick = async () => { const d = list.find(x => x.id === b.dataset.acc); await join(d.id, d.data().code); await d.ref.delete().catch(() => {}); await loadGroups(); open(d.id); });
    box.querySelectorAll("[data-dec]").forEach(b => b.onclick = async () => { await invitesRef().doc(b.dataset.dec).delete().catch(() => {}); drawInvites(); });
    box.querySelectorAll("[data-ask]").forEach(b => b.onclick = async () => { const d = list.find(x => x.id === b.dataset.ask), x = d.data(); b.disabled = true;
      try { await db.collection("joinReqs").doc(d.id + "_" + U.uid).set({gid: d.id, gname: x.name || "", maker: x.maker || "", makerName: x.byName || "", uid: U.uid,
          email: low(U.email), name: (me.name || U.displayName || U.email || "").slice(0, 60), status: "pending", at: FV.serverTimestamp()});
        await d.ref.delete().catch(() => {}); b.outerHTML = `<span class="note">⏳ ${bi("أُرسل طلبك إلى الأستاذ.", "Request sent to the teacher.")}</span>`;
      } catch (e) { b.disabled = false; alert(e.code || e); } });
  }
  // find people by @username, email or name (public profiles in the exam project), then invite by email
  async function findPeople(q) {
    q = String(q || "").trim(); if (q.length < 2) return [];
    const em = low(q), out = [];
    if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) {
      if (EX) { try { (await EX.collection("profiles").where("email", "==", em).limit(1).get()).forEach(d => out.push(d.data())); } catch (e) {} }
      return out.length ? out : [{email: em, name: em}];
    }
    if (!EX) return [];
    const h = low(q.replace(/^@/, ""));
    if (/^[a-z0-9_.]{3,20}$/.test(h)) { try { const d = await EX.collection("handles").doc(h).get(); if (d.exists) { const p = await EX.collection("profiles").doc(d.data().uid).get(); if (p.exists) out.push(p.data()); } } catch (e) {} }
    try { const n = q.replace(/^@/, ""); (await EX.collection("profiles").orderBy("name").startAt(n).endAt(n + "\uf8ff").limit(8).get()).forEach(d => { const x = d.data(); if (!out.some(o => o.email === x.email)) out.push(x); }); } catch (e) {}
    return out.filter(x => x.email && low(x.email) !== low(U.email));
  }
  const ROLE_T = {stu: ["طالب", "Student"], tch: ["أستاذ", "Teacher"], own: ["المطور", "Developer"], sub: ["مستخدم", "User"]};

  // a teacher's new group is announced to the students they teach (members of their classes and students they verified):
  // each gets a notification "your teacher opened the group … — join?"; their request comes back to the teacher to accept or refuse
  async function offerToStudents(gid, gname, byName) {
    if (!EX) return 0;
    const me = low(U.email), ems = new Set();
    try { const cs = await EX.collection("classes").where("ownerEmail", "==", me).get();
      await Promise.all(cs.docs.map(async c => { const m = await c.ref.collection("members").where("status", "==", "approved").get().catch(() => null);
        if (m) m.forEach(x => { const e = low(x.data().email); if (e) ems.add(e); }); })); } catch (e) {}
    try { (await EX.collection("approved").where("by", "==", me).get()).forEach(x => ems.add(low(x.id))); } catch (e) {}
    ems.delete(me);
    const list = [...ems].filter(e => /^[^@\s]+@[^@\s]+$/.test(e));
    let n = 0; for (let i = 0; i < list.length; i += 400) { const b = db.batch();
      list.slice(i, i + 400).forEach(e => b.set(db.collection("invites").doc(e).collection("g").doc(gid), {name: gname, code: "", byName, maker: U.uid, offer: true, at: FV.serverTimestamp()}));
      await b.commit().then(() => { n += Math.min(400, list.length - i); }, er => console.warn("offers", er.code || er)); }
    return n;
  }

  // requests to join this group (students answering the teacher's announcement): accept adds them, refuse closes the request
  function drawReqs(g) {
    const box = $("t-reqs"); if (!box) return;
    if (g.by !== U.uid) return;   // answered by the group's maker
    const un = db.collection("joinReqs").where("maker", "==", U.uid).where("gid", "==", g.id).where("status", "==", "pending").onSnapshot(q => {
      if (!$("t-reqs")) return un();
      box.innerHTML = q.empty ? "" : `<h3 style="margin:14px 0 6px">🙋 ${bi("طلبات الانضمام", "Join requests")} (${q.size})</h3>` + q.docs.map(d => { const r = d.data();
        return `<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:6px 0"><span style="flex:1;min-width:120px"><b>${esc(r.name)}</b><br><small dir="ltr">${esc(r.email)}</small></span>
          <button class="tbtn" type="button" data-jok="${esc(d.id)}">${bi("قبول", "Accept")}</button><button class="tbtn ghost" type="button" data-jno="${esc(d.id)}">${bi("رفض", "Refuse")}</button></div>`; }).join("");
      box.querySelectorAll("[data-jok],[data-jno]").forEach(b => b.onclick = async () => { const id = b.dataset.jok || b.dataset.jno, ok = !!b.dataset.jok, r = q.docs.find(d => d.id === id).data(); b.disabled = true;
        try { if (ok) await db.collection("invites").doc(low(r.email)).collection("g").doc(g.id).set({name: g.name, code: g.code, byName: (me.name || U.displayName || U.email || "").slice(0, 60), at: FV.serverTimestamp(), add: true});
          await db.collection("joinReqs").doc(id).update({status: ok ? "ok" : "no", done: FV.serverTimestamp()}); } catch (e) { b.disabled = false; alert(e.code || e); } });
    }, () => {});
  }

  async function join(gid, code) {
    if ((me.groups || []).includes(gid)) return;
    const nm = (me.name || U.displayName || U.email || "").slice(0, 60);
    try {
      await db.collection("groups").doc(gid).collection("members").doc(U.uid).set({name: nm, email: U.email || "", code, lastSeen: FV.serverTimestamp(), at: FV.serverTimestamp()});
      await db.collection("users").doc(U.uid).set({groups: FV.arrayUnion(gid)}, {merge: true});
      me.groups = (me.groups || []).concat(gid);
    } catch (e) { alert(ar() ? "رابط الدعوة غير صالح أو أُلغي." : "This invite link is not valid."); }
  }

  function open(gid, tab, note) {
    stopAll(); const g = groups.find(x => x.id === gid) || (isDev() && ALL.find(x => x.id === gid)); if (!g) return home(); cur = g;
    const mine = g.by === U.uid || isDev(), maker = g.by === U.uid, S = window.MHKScan, exams = maker && (ROLE === "tch" || ROLE === "own"), looking = isDev() && !(me.groups || []).includes(g.id);   // looking: the developer in a group he is not a member of
    const link = `${location.origin}/team/?g=${g.id}&c=${g.code}`;
    root.innerHTML = `<div class="card tg"><button type="button" id="t-x" title="${ar() ? "إغلاق المجموعة" : "Close the group"}" aria-label="${ar() ? "إغلاق المجموعة" : "Close the group"}" style="position:sticky;top:8px;float:inline-end;z-index:30;width:42px;height:42px;padding:0;margin-inline-start:8px;border-radius:50%;border:2px solid #fff;background:#b3261e;color:#fff;font:700 20px/1 system-ui,sans-serif;cursor:pointer;box-shadow:0 3px 12px rgba(0,0,0,.35)">✕</button><div class="row" style="align-items:center;justify-content:space-between;flex-wrap:wrap">
        <h1 style="margin:0">👥 ${esc(g.name)}</h1><a href="#" id="t-back" class="tbtn ghost">→ ${bi("مجموعاتي", "My groups")}</a></div>
      <div role="status">${note || ""}</div>${mine ? `<div id="t-reqs"></div>` : ""}
      <div class="tg-tabs" role="tablist"><button type="button" role="tab" data-t="chat">💬 ${bi("المحادثة", "Chat")}</button><button type="button" role="tab" data-t="stu">🎓 ${bi("الطلاب", "Students")} <small id="t-on"></small></button><button type="button" role="tab" data-t="sim">🧪 ${bi("المحاكيات", "Simulators")} <small id="t-sc"></small></button><button type="button" role="tab" data-t="sched">🗓️ ${bi("جدول المحاضرات", "Lecture timetable")}</button>${exams ? `<button type="button" role="tab" data-t="exam">📝 ${bi("الامتحانات", "Exams")}</button>` : ""}</div>
      <section data-p="chat"><div id="t-msgs" style="height:min(60vh,520px);overflow:auto;border:1px solid var(--line);border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:6px">…</div>
        <form id="t-send" class="tg-row" style="margin-top:8px"><input class="tg-in" id="t-text" maxlength="1000" autocomplete="off" placeholder="${ar() ? "اكتب رسالة…" : "Write a message…"}"><button class="tbtn" type="submit">${bi("إرسال", "Send")}</button></form><p class="note" style="margin:8px 0 0;font-size:.85em">🛡️ ${bi("للعلم: يستطيع أعضاء المجموعة ومطور التطبيق قراءة هذه المحادثة.", "Please note: the group's members and the app's developer can read this chat.")}</p></section>
      <section data-p="stu"><div class="tg-step"${looking ? " hidden" : ""}><h3>➕ ${maker ? bi("إضافة طلاب جدد", "Add new students") : bi("دعوة زميل", "Invite a classmate")}</h3>
          <p class="note">${maker ? bi("«إضافة» تُدخل الطالب مباشرة أول ما يفتح التطبيق، و«دعوة» تترك له القبول أو الرفض.", "“Add” puts the student in when they next open the app; “Invite” lets them accept or decline.") : bi("تصل زميلك دعوة يقبلها أو يرفضها.", "Your classmate gets an invitation to accept or decline.")}</p>
          <div id="t-ppl"></div><div id="t-pm" role="status"></div></div>
        <div class="tg-step"><h3>▦ ${bi("باركود المجموعة", "Group QR")}</h3><p class="note">${bi("اعرضه على الشاشة أو أرسل الرابط؛ من يفتحه وهو مسجّل الدخول ينضم مباشرة.", "Show it on the screen or send the link; whoever opens it signed in joins at once.")}</p>
          <div class="tg-row"><div id="t-qr" style="background:#fff;border-radius:10px;width:170px"></div><button class="tbtn ghost" type="button" id="t-copy">📋 ${bi("نسخ رابط الدعوة", "Copy invite link")}</button><button class="tbtn ghost" type="button" id="t-qrdl">⬇️ ${bi("تنزيل الباركود", "Download QR")}</button></div></div>
        <h3 style="margin:14px 0 6px">${bi("الأعضاء", "Members")}</h3><div id="t-mem">…</div><div id="t-wait"></div>
        <div style="margin-top:18px">${mine ? `<button class="tbtn ghost" type="button" id="t-del">🗑️ ${bi("حذف المجموعة", "Delete group")}</button>` : `<button class="tbtn ghost" type="button" id="t-leave">${bi("مغادرة المجموعة", "Leave group")}</button>`}</div></section>
      <section data-p="sim"><div id="t-sims">…</div></section>
      <section data-p="sched"><div id="t-sched"></div></section>
      ${exams ? `<section data-p="exam"><div class="tg-row" style="margin-bottom:8px"><span style="flex:1 1 240px">${bi("أنشئ امتحاناً للمجموعة، وأرسل باركوده إلى المحادثة، ثم دقّق الأجوبة واعتمد الدرجات.", "Make an exam for the group, send its code to the chat, then check the answers and approve the marks.")}</span><button class="tbtn ghost" type="button" id="t-exfs">⛶ ${bi("ملء الشاشة", "Full screen")}</button></div><div id="t-exam"></div></section>` : ""}</div>`;
    let sched = null;   // the lecture timetable (assets/schedule.js), read when its tab is first opened
    const show = t => { root.querySelectorAll("[data-t]").forEach(b => b.setAttribute("aria-selected", b.dataset.t === t)); root.querySelectorAll("[data-p]").forEach(x => x.hidden = x.dataset.p !== t);
      if (t === "exam") examFrame();
      if (t === "sched" && !sched && window.MHKSched) { sched = MHKSched.mount($("t-sched"), {db, FV, gid: g.id, uid: U.uid, name: myName(), title: g.name, teacher: g.byName || "", dev: isDev(), edit: isDev() || (maker && STAFF)}); unsub.push(sched.off); }
      window.MHKChatOpen = t === "chat" ? g.id : ""; if (t === "chat") { const b = $("t-msgs"); b.scrollTop = b.scrollHeight; } };
    // the exam dashboard (/exam/teacher.html) inside the group; it reads window.MHKGroup for the students and the chat
    const examFrame = (sid, uid) => { const el = $("t-exam"); if (!el) return; let fr = el.querySelector("iframe");
      if (fr) { if (sid && fr.contentWindow.MHKOpenExam) fr.contentWindow.MHKOpenExam(sid, uid); return; }
      fr = document.createElement("iframe"); fr.title = ar() ? "لوحة الامتحانات الذكية" : "Smart Exams"; fr.allow = "camera; fullscreen; clipboard-write"; fr.allowFullscreen = true;
      fr.style.cssText = "width:100%;height:max(560px,82vh);border:1px solid var(--line);border-radius:12px;background:var(--bg)";
      fr.src = "/exam/teacher.html?embed=1" + (sid ? `#s=${sid}&u=${uid || ""}` : "#tab=new"); el.appendChild(fr);
      $("t-exfs").onclick = () => { try { (fr.requestFullscreen || fr.webkitRequestFullscreen).call(fr); } catch (e) {} }; };
    if (exams) window.MHKGroup = {id: g.id, name: g.name, people: () => (members || []).filter(m => m.email && low(m.email) !== low(U.email)).map(m => ({email: low(m.email), name: m.name || ""})), emails: () => [...new Set((members || []).map(m => low(m.email)).filter(e => e && e !== low(U.email)))],
      send: text => db.collection("groups").doc(g.id).collection("msgs").add({uid: U.uid, name: myName(), text: String(text).slice(0, 1000), at: FV.serverTimestamp()})};
    root.querySelectorAll("[data-t]").forEach(b => b.onclick = () => show(b.dataset.t)); show(tab || "chat");
    if (looking) { $("t-send").hidden = true; $("t-send").insertAdjacentHTML("afterend", `<p class="note">🛡️ ${bi("تتصفح هذه المجموعة بصفتك المطور ولست عضواً فيها، لذلك لا تستطيع الكتابة أو الدعوة. للانضمام امسح باركود المجموعة أو افتح رابطها.", "You are viewing this group as the developer, not as a member, so you cannot write or invite. To join, open the group's link.")}</p>`); }
    if (mine) drawReqs(g);
    $("t-x").onclick = () => $("t-back").click();
    $("t-back").onclick = e => { e.preventDefault(); if (sched && sched.dirty() && !confirm(ar() ? "في جدول المحاضرات تعديلات غير محفوظة. هل تريد تركها؟" : "The timetable has unsaved changes. Leave them?")) return; home(); };
    // people on their way in: added or invited, not a member yet
    const drawWait = () => { const el = $("t-wait"); if (!el) return; const inn = new Set(members.map(m => low(m.email))), w = S.waiting(g.id, l => members.length ? l.filter(x => !inn.has(x.email)) : l);
      el.innerHTML = w.length ? `<h3 style="margin:14px 0 6px">⏳ ${bi("بانتظار الدخول", "On their way")} (${w.length})</h3>${w.map(x => `<div class="tg-p"><div>${esc(x.name)}<br><small>${x.add ? bi("أُضيف، ويظهر عضواً أول ما يفتح التطبيق", "Added; becomes a member when they next open the app") : bi("أُرسلت له دعوة", "Invited")}</small></div></div>`).join("")}` : ""; };
    const put = async (p, askOnly) => { const r = await S.invite(g, p, myName(), askOnly); drawWait(); return bi(...S.SAID[r]); };
    const press = askOnly => async (p, b) => { b.disabled = true; try { const t = await put(p, askOnly); const row = b.parentElement; row.querySelectorAll("button").forEach(z => z.remove()); row.insertAdjacentHTML("beforeend", `<small style="color:#16a34a">✅ ${t}</small>`); } catch (e) { b.disabled = false; $("t-pm").innerHTML = msg(S.errText(e)); } };
    const invB = [bi("دعوة", "Invite"), press(true)];
    people($("t-ppl"), {buttons: () => maker ? [[`➕ ${bi("إضافة", "Add")}`, press(false)], invB] : [invB], scan: () => scanPeople(esc(g.name), p => put(p)),
      many: !maker ? null : async l => { let n = 0, bad = []; for (const p of l) { try { await put(p); n++; } catch (e) { bad.push(p.name); } }
        $("t-pm").innerHTML = (n ? msg(`✅ ${bi(`تمت إضافة ${n}.`, `${n} added.`)}`, true) : "") + (bad.length ? msg(bi("لم تتم إضافة: ", "Not added: ") + bad.map(esc).join("، ")) : ""); }});
    $("t-copy").onclick = () => navigator.clipboard.writeText(link).then(() => { $("t-copy").innerHTML = "✅ " + bi("نُسخ الرابط", "Link copied"); }).catch(() => prompt("", link));
    S.svg(link).then(h => { const q = $("t-qr"); if (q) q.innerHTML = h; }).catch(() => {});
    $("t-qrdl").onclick = () => S.png(link, g.name, ar() ? "امسح لتنضم إلى المجموعة" : "Scan to join the group", "group-" + g.name);
    const G = db.collection("groups").doc(g.id);
    drawSims(g, G, mine);
    var members = [];
    const drawMem = () => { const now = Date.now(), on = members.filter(m => now - tms(m.lastSeen) < ONLINE).length;
      $("t-on").textContent = `(${members.length}) 🟢 ${on}`; drawWait();
      $("t-mem").innerHTML = members.sort((a, b) => tms(b.lastSeen) - tms(a.lastSeen)).map(m => `<div style="display:flex;gap:8px;align-items:center;padding:6px 0;border-bottom:1px solid rgba(127,127,127,.18)">${dot(tms(m.lastSeen))}
        <div style="flex:1;min-width:0"><b>${m.lv >= 2 && SN() && SN().nameHTML ? SN().nameHTML(m.name || m.email, "stu", Math.min(+m.lv, 5), esc(m.name || m.email)) : esc(m.name || m.email)}</b>${m.id === g.by ? ` <small>👑</small>` : ""}${m.lv >= 4 ? ` <small style="background:#7c3aed;color:#fff;border-radius:999px;padding:0 7px">🧪 ${bi("مساعد مختبر", "Lab assistant")}</small>` : ""}<br><small style="opacity:.8">${ago(tms(m.lastSeen))}</small></div>
        ${mine && m.id !== U.uid ? `<button class="tbtn ghost" type="button" data-kick="${esc(m.id)}" title="${ar() ? "إخراج" : "Remove"}" style="min-height:26px;padding:0 8px">✖</button>` : ""}</div>`).join("");
      $("t-mem").querySelectorAll("[data-kick]").forEach(b => b.onclick = () => { if (confirm(ar() ? "إخراج هذا العضو؟" : "Remove this member?")) G.collection("members").doc(b.dataset.kick).delete().catch(() => {}); }); };
    // ---------- message status: how many members received each message and how many saw it, with names and times ----------
    const fmtG = t => t ? new Date(t).toLocaleString(ar() ? "ar-IQ" : "en-GB", {dateStyle: "short", timeStyle: "short"}) : "";
    const stampG = () => { const box = $("t-msgs"); if (!box) return;
      box.querySelectorAll("[data-gat]").forEach(b => { const at = +b.dataset.gat, from = b.dataset.gu, e = b.querySelector(".gst"); if (!e) return;
        if (!at) { e.textContent = "🕓"; return; }
        const others = members.filter(x => x.id !== from && tms(x.at) <= at + 60e3);   // members who were in the group when it was sent
        const seen = others.filter(x => tms(x.seen) >= at), got = others.filter(x => tms(x.dlv) >= at || tms(x.seen) >= at);
        if (from === U.uid) { e.textContent = (seen.length && seen.length === others.length ? "✓✓" : got.length ? "✓✓" : "✓") + ` 👁️ ${seen.length}/${others.length}`;
          e.style.color = seen.length && seen.length === others.length ? "#0284c7" : "";
          e.title = (ar() ? (a, b) => a : (a, b) => b)(`استلمها ${got.length}، وشاهدها ${seen.length} من ${others.length}`, `Delivered to ${got.length}, seen by ${seen.length} of ${others.length}`); }
        else { const me = members.find(x => x.id === U.uid) || {}; e.textContent = "ⓘ"; e.title = ar() ? "حالة الرسالة" : "Message status"; }
        e.onclick = () => { let x = b.querySelector(".gdt"); if (x) { x.remove(); return; }
          x = document.createElement("div"); x.className = "gdt"; x.style.cssText = "font-size:.78em;margin-top:5px;border-top:1px dashed rgba(127,127,127,.5);padding-top:4px;text-align:start";
          if (from === U.uid) {
            const row = y => `${tms(y.seen) >= at ? "👁️" : tms(y.dlv) >= at ? "📥" : "📤"} ${esc(y.name || y.email || "")}: ${tms(y.seen) >= at ? bi("شاهدها ", "seen ") + fmtG(tms(y.seen)) : tms(y.dlv) >= at ? bi("استلمها ", "delivered ") + fmtG(tms(y.dlv)) : bi("أُرسلت ولم تُستلم بعد", "sent, not delivered yet")}`;
            x.innerHTML = `<b>📤 ${bi("أُرسلت", "Sent")}: ${fmtG(at)}</b><br>` + others.sort((p, q2) => tms(q2.seen) - tms(p.seen)).map(row).join("<br>"); }
          else { const me = members.find(y => y.id === U.uid) || {};
            x.innerHTML = `📤 ${bi("أُرسلت", "Sent")}: ${fmtG(at)}<br>📥 ${bi("استلمتها", "You received it")}: ${tms(me.dlv) >= at ? fmtG(tms(me.dlv)) : tms(me.seen) >= at ? fmtG(tms(me.seen)) : "…"}<br>👁️ ${bi("شاهدتها", "You saw it")}: ${tms(me.seen) >= at ? fmtG(tms(me.seen)) : "…"}`; }
          b.append(x); }; }); };
    // the chat is on my screen: record delivered and seen for the newest message from someone else
    let lastQ = null, seenG = 0, nextG = 0;   // nextG: never more than one write in 3 s, and a refused one waits a minute
    const markG = q => { if (q) lastQ = q; if (!lastQ || window.MHKChatOpen !== g.id || document.hidden) return;
      const top = lastQ.docs.find(d => d.data().uid !== U.uid), at = top && tms(top.data().at);
      const me = members.find(x => x.id === U.uid); if (!at || at <= seenG || Date.now() < nextG || (me && tms(me.seen) >= at)) return;
      seenG = at; nextG = Date.now() + 3000; G.collection("members").doc(U.uid).update({seen: FV.serverTimestamp(), dlv: FV.serverTimestamp()}).catch(() => { seenG = 0; nextG = Date.now() + 60000; }); };
    const vis = () => markG(); document.addEventListener("visibilitychange", vis); unsub.push(() => document.removeEventListener("visibilitychange", vis));
    const tick = setInterval(() => markG(), 4000); unsub.push(() => clearInterval(tick));
    unsub.push(G.collection("members").onSnapshot(q => { members = q.docs.map(d => ({id: d.id, ...d.data()})); drawMem(); stampG(); }, () => {}));
    const t = setInterval(drawMem, 60e3); unsub.push(() => clearInterval(t));
    unsub.push(G.collection("msgs").orderBy("at", "desc").limit(150).onSnapshot(q => {
      const box = $("t-msgs"); if (!box) return; const atEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
      if (window.MHKChatOpen === g.id && !document.hidden) { try { const k = "mhk-gmsg:" + U.uid, o = JSON.parse(localStorage.getItem(k) || "{}"); o[g.id] = Date.now(); localStorage.setItem(k, JSON.stringify(o)); } catch (e) {} }
      const HOST = "(?:https://mohammedkk\\.github\\.io|" + location.origin.replace(/[.]/g, "\\.") + ")", RX = new RegExp(HOST + "/exam/#j=([A-Za-z0-9]{4,20})(?:&g=([a-z0-9]+))?"), RR = new RegExp(HOST + "/exam/teacher\\.html#s=([A-Za-z0-9]{4,20})&u=([A-Za-z0-9]{10,128})");
      const TT = {}; q.docs.forEach(d => { const t = String(d.data().text || ""), x = t.match(RX); if (x && !TT[x[1]]) TT[x[1]] = t.split("\n")[0]; });
      // an exam sent by the teacher, or a student's reply to it, is drawn as a card with its code
      const body = m => m.att && window.MHKMedia ? MHKMedia.view(m.att) + (m.text ? `<span style="white-space:pre-wrap;word-break:break-word">${esc(m.text)}</span>` : "") : body0(m);
      const body0 = m => { const t = String(m.text || ""), x = t.match(RX), r = !x && t.match(RR);
        if (!x && !r) return `<span style="white-space:pre-wrap;word-break:break-word">${esc(t)}</span>`;
        const head = `<span style="white-space:pre-wrap;word-break:break-word;font-weight:700">${esc(t.replace(x ? x[0] : r[0], "").trim())}</span>`, qr = l => `<div data-qr="${esc(l)}" style="width:140px;height:140px;background:#fff;border-radius:10px;margin:8px 0;overflow:hidden"></div>`;
        if (x) return `<div data-exam="${x[1]}">${head}${qr(location.origin + "/exam/#j=" + x[1] + "&g=" + g.id)}<div class="tg-row">${m.uid === U.uid && exams ? `<button class="tbtn" type="button" data-grade="${x[1]}">📊 ${bi("متابعة وتصحيح", "Follow and mark")}</button>` : `<a class="tbtn" href="/exam/#j=${x[1]}&g=${g.id}">▶️ ${bi("دخول الامتحان", "Enter the exam")}</a>`}</div></div>`;
        return `<button type="button" data-goto="${r[1]}" style="display:block;width:100%;text-align:start;font:inherit;font-size:.85em;border:0;border-inline-start:3px solid var(--cu);background:rgba(127,127,127,.14);color:inherit;border-radius:6px;padding:6px 8px;margin-bottom:6px;cursor:pointer">↩️ ${bi("رد على:", "Reply to:")} ${esc(TT[r[1]] || (ar() ? "الامتحان" : "the exam"))}</button>${head}${exams || m.uid === U.uid ? qr(location.origin + "/exam/teacher.html#s=" + r[1] + "&u=" + r[2]) : ""}${exams ? `<button class="tbtn" type="button" data-grade="${r[1]}" data-u="${r[2]}">📊 ${bi("تدقيق الأجوبة والدرجة", "Check answers and mark")}</button>` : ""}`; };
      box.innerHTML = q.docs.slice().reverse().map(d => { const m = d.data(), mineM = m.uid === U.uid, ts = tms(m.at);
        return `<div data-gat="${ts}" data-gu="${esc(m.uid)}" data-mid="${esc(d.id)}" data-myrx="${esc((m.r || {})[U.uid] || "")}" style="align-self:${mineM ? "flex-start" : "flex-end"};max-width:85%;background:${mineM ? "rgba(11,79,108,.16)" : "rgba(184,87,31,.14)"};border-radius:12px;padding:6px 10px">
          ${mineM ? "" : `<b style="font-size:.85em">${esc(m.name)}</b><br>`}${m.rp && window.MHKMedia && MHKMedia.quote ? MHKMedia.quote(m.rp) : ""}${body(m)}${window.MHKMedia && MHKMedia.rxHTML ? MHKMedia.rxHTML(m.r, U.uid) : ""}
          <div style="font-size:.72em;opacity:.65;text-align:end">${ts ? new Date(ts).toLocaleString(ar() ? "ar-IQ" : "en-GB", {dateStyle: "short", timeStyle: "short"}) : "…"} <span class="gst" style="cursor:pointer;font-weight:700"></span></div></div>`; }).join("")
        || `<p class="note" style="margin:auto">${bi("ابدأ النقاش بأول رسالة.", "Start with the first message.")}</p>`;
      if (window.MHKMedia) MHKMedia.hydrate(box, G.collection("files"));
      box.querySelectorAll("[data-qr]").forEach(e => S.svg(e.dataset.qr).then(h => { e.innerHTML = h; }).catch(() => {}));
      box.querySelectorAll("[data-grade]").forEach(b => b.onclick = () => { examFrame(b.dataset.grade, b.dataset.u); show("exam"); });
      box.querySelectorAll("[data-goto]").forEach(b => b.onclick = () => { const e = box.querySelector(`[data-exam="${b.dataset.goto}"]`); if (e) e.scrollIntoView({block: "center", behavior: "smooth"}); });
      if (atEnd || box.dataset.first !== "1") { box.scrollTop = box.scrollHeight; box.dataset.first = "1"; }
      stampG(); markG(q); if (window.MHKMedia && MHKMedia.rxWire) MHKMedia.rxWire(box, mid => G.collection("msgs").doc(mid), U.uid, {
        msg: mid => { const x = q.docs.find(d => d.id === mid), m = x && x.data(); return m ? {text: m.text || "", att: m.att && MHKMedia.label ? MHKMedia.label(m.att) : "", name: m.name || ""} : null; },
        reply: rp => { const i = $("t-text"); if (i && MHKMedia.replyTo) MHKMedia.replyTo($("t-send"), i, rp); }});
    }, () => { $("t-msgs").innerHTML = `<p class="msg err">${bi("تعذّرت قراءة المحادثة.", "Could not read the chat.")}</p>`; }));
    // 📎 picture or file, 🎤 voice note
    if (window.MHKMedia && MHKMedia.emoji && !$("t-send").querySelector(".mm-emo")) $("t-text").before(MHKMedia.emoji($("t-text")));
    if (window.MHKMedia && !$("t-send").querySelector(".mm-t")) $("t-send").prepend(MHKMedia.tools({files: G.collection("files"), uid: U.uid,
      send: att => G.collection("msgs").add({uid: U.uid, name: (me.name || U.displayName || U.email || "").slice(0, 60), text: "", att, at: FV.serverTimestamp()})}));
    $("t-send").onsubmit = async e => { e.preventDefault(); const i = $("t-text"), text = i.value.trim().slice(0, 1000); if (!text) return; i.value = "";
      const rp = window.MHKMedia && MHKMedia.takeReply ? MHKMedia.takeReply() : null;
      try { await G.collection("msgs").add(Object.assign({uid: U.uid, name: (me.name || U.displayName || U.email || "").slice(0, 60), text, at: FV.serverTimestamp()}, rp ? {rp} : {})); } catch (er) { i.value = text; alert(er.code || er); } };
    const leaveIds = async () => { await db.collection("users").doc(U.uid).set({groups: FV.arrayRemove(g.id)}, {merge: true}).catch(() => {}); me.groups = (me.groups || []).filter(x => x !== g.id); await loadGroups(); home(); };
    if ($("t-leave")) $("t-leave").onclick = async () => { if (!confirm(ar() ? "مغادرة المجموعة؟" : "Leave the group?")) return; await G.collection("members").doc(U.uid).delete().catch(() => {}); leaveIds(); };
    if ($("t-del")) $("t-del").onclick = async () => { if (!confirm(ar() ? "حذف المجموعة ومحادثتها نهائياً؟" : "Delete the group and its chat for good?")) return;
      try { const ms = await G.collection("msgs").get(); for (const d of ms.docs) await d.ref.delete(); const fs = await G.collection("files").get().catch(() => ({docs: []})); for (const d of fs.docs) await d.ref.delete().catch(() => {}); for (const k of ["c1", "c2"]) await G.collection("sched").doc(k).delete().catch(() => {}); await db.collection("schedPub").doc(g.id).delete().catch(() => {}); const mm = await G.collection("members").get(); for (const d of mm.docs) if (d.id !== U.uid) await d.ref.delete();
        await G.collection("members").doc(U.uid).delete(); await G.delete(); } catch (e) {} leaveIds(); };
  }
  // the group's simulators: open for every member; the maker asks the developer for more, or takes one off
  async function drawSims(g, G, mine) {
    const box = $("t-sims"); if (!box) return;
    const have = g.sims || [];
    let pend = []; if (mine) { try { pend = (await db.collection("simReqs").where("by", "==", U.uid).get()).docs.map(d => ({id: d.id, ...d.data()})).filter(x => x.gid === g.id); } catch (e) {} }
    const wait = [...new Set(pend.filter(x => x.status === "new").map(x => x.sim))], no = [...new Set(pend.filter(x => x.status === "no").map(x => x.sim))].filter(id => !have.includes(id) && !wait.includes(id));
    const all = SIMS(), can = all.filter(x => !have.includes(x[0]) && !wait.includes(x[0])), maker = g.by === U.uid || isDev();
    $("t-sc").textContent = `(${have.length})`;
    box.innerHTML = `<h3 style="margin:0 0 6px">${bi("محاكيات المجموعة", "Group simulators")}</h3>`
      + (have.length ? have.map(id => { const x = all.find(s => s[0] === id); return x ? `<div class="tg-p"><div><b>${bi(esc(x[2]), esc(x[3]))}</b></div><a class="tbtn" href="${x[1]}">${bi("فتح", "Open")}</a>${mine ? `<button class="tbtn ghost" type="button" data-rm="${id}">✖ ${bi("إزالة", "Remove")}</button>` : ""}</div>` : ""; }).join("")
        : `<p class="note" style="margin:0">${bi("لا توجد محاكيات مضافة بعد.", "No simulators added yet.")}</p>`)
      + (wait.length ? `<p class="note" style="margin:10px 0 0">⏳ ${bi("بانتظار موافقة المطوّر:", "Waiting for the developer:")} ${wait.map(id => esc(simName(id))).join("، ")}</p>` : "")
      + (no.length ? `<p class="note" style="margin:6px 0 0;color:#b3261e">✖ ${bi("رُفض:", "Declined:")} ${no.map(id => esc(simName(id))).join("، ")}</p>` : "")
      + (maker && can.length ? `<div class="tg-step" style="margin-top:16px"><h3>➕ ${bi("إضافة محاكيات", "Add simulators")}</h3><p class="note">${simNote()}</p>${simBoxes(can)}
          ${isDev() ? "" : `<input class="tg-in" id="t-simn" maxlength="300" placeholder="${ar() ? "ملاحظة للمطوّر (اختياري): التجربة أو المرحلة" : "Note to the developer (optional)"}" style="margin-top:10px">`}
          <button class="tbtn" type="button" id="t-simb" style="margin-top:10px;min-height:46px">${isDev() ? `➕ ${bi("إضافة المحدد", "Add the ticked")}` : `📨 ${bi("إرسال الطلب", "Send request")}`}</button> <span id="t-simm" role="status"></span></div>` : "");
    box.querySelectorAll("[data-rm]").forEach(b => b.onclick = async () => { if (!confirm(ar() ? "إزالة هذا المحاكي من المجموعة؟" : "Remove this simulator?")) return;
      try { await G.update({sims: FV.arrayRemove(b.dataset.rm)}); g.sims = have.filter(x => x !== b.dataset.rm); drawSims(g, G, mine); } catch (e) { alert(e.code || e); } });
    const sb = $("t-simb"); if (sb) sb.onclick = async () => { const ids = ticked(box), n = $("t-simn"), say = h => { $("t-simm").innerHTML = `<small style="color:#b3261e">${h}</small>`; };
      if (!ids.length) return say(bi("حدّد محاكياً واحداً على الأقل.", "Tick at least one simulator."));
      sb.disabled = true; try { await wantSims(g, ids, n ? n.value.trim().slice(0, 300) : ""); drawSims(g, G, mine); } catch (e) { sb.disabled = false; say(window.MHKScan.errText(e)); } };
    // refresh the group's list from the server (an approval may have come in)
    G.get().then(d => { const n = (d.data() || {}).sims || []; if (n.join() !== have.join()) { g.sims = n; drawSims(g, G, mine); } }).catch(() => {});
  }
})();
