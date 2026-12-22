/* Work groups (مجاميع العمل المشتركة): students from level 2 (one hour in the app), teachers and the owner open a group,
   invite classmates with a link or QR, chat, and see who is online now or when each member was last seen.
   Firestore (site project ee-hub-59690): groups/{gid} {name, by, byName, code, at}
     groups/{gid}/members/{uid} {name, email, code, lastSeen, at}   groups/{gid}/msgs/{id} {uid, name, text, at}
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
  const stopAll = () => { unsub.forEach(f => f()); unsub = []; };

  auth.onAuthStateChanged(async u => {
    stopAll(); U = u;
    if (!u) { root.innerHTML = `<div class="card"><p>${bi("سجّل الدخول لتفتح مجاميع العمل.", "Sign in to open work groups.")}</p><a class="tbtn" href="/login.html?next=${encodeURIComponent(location.pathname + location.search)}">${bi("دخول", "Sign in")}</a></div>`; return; }
    try { const d = await db.collection("users").doc(u.uid).get(); me = d.data() || {}; } catch (e) { me = {}; }
    STAFF = await db.collection("staff").doc(low(u.email)).get().then(d => d.exists).catch(() => false);
    EX = null; ROLE = OWNERS.includes(low(u.email)) ? "own" : STAFF ? "tch" : "sub";
    try { const ea = examApp(); const eu = ea && await new Promise(r => { const off = ea.auth().onAuthStateChanged(x => { off(); r(x); }, () => r(null)); });
      if (eu && low(eu.email) === low(u.email)) { EX = ea.firestore();
        if (ROLE === "sub") { if (await EX.collection("teachers").doc(low(u.email)).get().then(d => d.exists).catch(() => false)) ROLE = "tch";
          else if (await EX.collection("approved").doc(low(u.email)).get().then(d => d.exists).catch(() => false)) ROLE = "stu"; } } } catch (e) {}
    const inv = qs.get("g") && qs.get("c") ? {g: qs.get("g"), c: qs.get("c")} : null;
    if (inv) { await join(inv.g, inv.c); history.replaceState(null, "", location.pathname); }
    await loadGroups(); home();
  });

  addEventListener("hashchange", () => { if (U && location.hash === "#new") home(); });
  async function loadGroups() {
    const ids = (me.groups || []).slice(0, 20);
    const got = await Promise.all(ids.map(id => db.collection("groups").doc(id).get().then(d => d.exists ? {id, ...d.data()} : null).catch(() => null)));
    groups = got.filter(Boolean); saveIds();
  }
  // teachers and the owner from the start; students from level 2 (one hour in the app)
  const canCreate = () => ROLE === "own" || ROLE === "tch" || STAFF || ((me.usageMin || 0) >= 60 && (ROLE === "stu" || !EX));
  const invitesRef = () => db.collection("invites").doc(low(U.email)).collection("g");

  function home() {
    stopAll(); cur = null;
    const min = me.usageMin || 0, lb = SN() ? SN().levelBadge("stu", min) : "";
    root.innerHTML = `<div class="card"><h1 style="margin-top:0">👥 ${bi("مجاميع العمل المشتركة", "Work groups")}</h1>
      <p class="lead">${bi("مجموعة صغيرة من الزملاء تتحاور فيها على مشروع أو تجربة، وترى من المتصل الآن ومتى اتصل كل عضو آخر مرة. يفتحها الأستاذ (أو الطالب من المستوى الثاني)، ويضيف الطلاب باليوزر أو الإيميل أو بباركود المجموعة، ويطلب من المطوّر إضافة المحاكيات التي تحتاجها المجموعة.", "A group to discuss a project or experiment, seeing who is online. A teacher (or a level-2 student) opens one, adds students by username, email or the group QR, and asks the developer for the simulators the group needs.")}</p>
      <p>${ROLE === "tch" || ROLE === "own" ? (SN() ? SN().levelBadge("tch", min) : "") : lb} · ${bi("وقتك في التطبيق:", "Your time in the app:")} <b>${SN() ? SN().usageText(min) : min}</b></p>
      <div id="t-inv"></div>
      <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:10px 0;padding:10px 12px;border:1px dashed rgba(127,127,127,.5);border-radius:12px">
        <span style="flex:1;min-width:200px">📷 ${bi("امسح باركود مجموعة لتنضم فوراً، أو باركود شخص لتضيفه إلى مجموعتك.", "Scan a group's QR to join at once, or a person's QR to add them to your group.")}</span>
        <button class="tbtn" type="button" id="t-scan">📷 ${bi("مسح باركود", "Scan QR")}</button></div>
      <h2 id="new" style="margin:14px 0 6px">➕ ${bi("إنشاء مجموعة", "Create a group")}</h2>
      ${canCreate() ? `<form id="t-new" class="row" style="flex-wrap:wrap;align-items:flex-end"><label style="flex:1 1 260px"><span>${bi("اسم المجموعة", "Group name")}</span><input id="t-name" required maxlength="60" placeholder="${ar() ? "مشروع منظومة الإنارة الذكية" : "Smart lighting project"}"></label><button class="tbtn" type="submit">➕ ${bi("فتح مجموعة", "Open a group")}</button></form>`
        : `<p class="note">🔒 ${ROLE === "stu" || !EX ? bi(`تستطيع إنشاء مجموعة حين تصل المستوى الثاني (ساعة في التطبيق). باقي لك ${Math.max(0, 60 - min)} دقيقة. وتستطيع الآن الانضمام إلى مجموعة بدعوة من زميلك.`, `You can create a group at level 2 (one hour in the app): ${Math.max(0, 60 - min)} min to go. You can still join with a classmate's invite.`)
          : bi("إنشاء المجاميع متاح للطلاب الموثّقين من المستوى الثاني وللأساتذة. وتستطيع الانضمام إلى مجموعة بدعوة من زميلك.", "Creating groups is for approved students from level 2 and for teachers. You can still join with an invite.")}</p>`}
      <div id="t-m"></div></div>
      ${ROLE === "own" ? `<div class="card" style="margin-top:14px" id="sims"><h2 style="margin-top:0">🔐 ${bi("المحاكيات: الطلبات والقفل", "Simulators: requests and locks")}</h2><div id="t-dev">…</div></div>` : ""}
      <div class="card" style="margin-top:14px"><h2 style="margin-top:0">${bi("مجموعاتي", "My groups")} (${groups.length})</h2>
      ${groups.length ? groups.map(g => `<a href="#" data-open="${esc(g.id)}" style="display:flex;justify-content:space-between;gap:8px;padding:10px 12px;border:1px solid rgba(127,127,127,.3);border-radius:12px;margin:6px 0;text-decoration:none;color:inherit"><b>👥 ${esc(g.name)}</b><small style="opacity:.75">${bi("أنشأها", "by")} ${esc(g.byName || "")}</small></a>`).join("")
        : `<p class="note">${bi("لست عضواً في أي مجموعة بعد.", "You are not in any group yet.")}</p>`}</div>`;
    root.querySelectorAll("[data-open]").forEach(a => a.onclick = e => { e.preventDefault(); open(a.dataset.open); });
    if (location.hash === "#new") setTimeout(() => { $("new").scrollIntoView({block: "center"}); if ($("t-name")) $("t-name").focus(); }, 100);
    drawInvites(); $("t-scan").onclick = scan;
    if (ROLE === "own") devPanel();
    const f = $("t-new"); if (f) f.onsubmit = async e => { e.preventDefault();
      const name = $("t-name").value.trim().slice(0, 60); if (!name) return;
      const id = rid(16), code = rid(10), nm = (me.name || U.displayName || U.email || "").slice(0, 60);
      try {
        const b = db.batch(), g = db.collection("groups").doc(id);
        b.set(g, {name, by: U.uid, byName: nm, code, at: FV.serverTimestamp()});
        b.set(g.collection("members").doc(U.uid), {name: nm, email: U.email || "", code, lastSeen: FV.serverTimestamp(), at: FV.serverTimestamp()});
        await b.commit();
        await db.collection("users").doc(U.uid).set({groups: FV.arrayUnion(id)}, {merge: true});
        me.groups = (me.groups || []).concat(id);
        if (ROLE === "tch" || ROLE === "own") await offerToStudents(id, name, nm);
        await loadGroups(); open(id);
      } catch (er) { $("t-m").innerHTML = msg(er.code === "permission-denied" ? bi("تعذّر فتح المجموعة (المستوى الثاني مطلوب، أو لم تُنشر القواعد بعد).", "Could not open the group (level 2 needed, or rules not published).") : esc(er.code || String(er))); }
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
  // inside a group: one student after another without closing the camera
  function scanInto(g) {
    const S = window.MHKScan, done = new Set(); let n = 0;
    S.open({many: true, title: `📷 ${bi("إضافة بالباركود", "Add by QR")} · ${esc(g.name)}`, hint: bi("امسح باركود كل شخص من صفحته، واحداً بعد الآخر، ثم اضغط «تم».", "Scan each person's QR from their page, one after another, then press “Done”."), onHit: async (hit, ui) => {
      if (hit.k !== "person") return ui.say(bi("هذا ليس باركود شخص. اطلب منه فتح «صفحتي» وعرض باركوده.", "This is not a person's QR. Ask them to open “My page” and show theirs."));
      if (!EX) return ui.say(needEX());
      const p = await S.person(EX, hit); if (!p) return ui.say(bi("لا يوجد حساب بهذا الباركود.", "No account for this QR."));
      if (low(p.email) === low(U.email)) return ui.say(bi("هذا باركودك أنت 🙂", "This is your own QR 🙂"));
      if (done.has(p.uid)) return ui.say(bi("مسحته قبل قليل.", "Already scanned."), true);
      const r = await S.invite(g, p, me.name); done.add(p.uid); if (r !== "in") n++;
      ui.say(`✅ ${bi(`العدد: ${n}`, `Count: ${n}`)}`, true); ui.log(S.row(p, `<small class="sc-ok">${bi(...S.SAID[r])}</small>`)); }});
  }
  // ---------- the developer: simulator requests from teachers, and which simulators are locked ----------
  const SIMS = () => (SN() && SN().SIMS) || [];
  const simName = id => { const x = SIMS().find(s => s[0] === id); return x ? x[2] : id; };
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
    for (let i = 0; i < list.length; i += 400) { const b = db.batch();
      list.slice(i, i + 400).forEach(e => b.set(db.collection("invites").doc(e).collection("g").doc(gid), {name: gname, code: "", byName, maker: U.uid, offer: true, at: FV.serverTimestamp()}));
      await b.commit().catch(er => console.warn("offers", er.code || er)); }
    return list.length;
  }

  // requests to join this group (students answering the teacher's announcement): accept adds them, refuse closes the request
  function drawReqs(g) {
    const box = $("t-reqs"); if (!box) return;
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

  function open(gid) {
    stopAll(); const g = groups.find(x => x.id === gid); if (!g) return home(); cur = g;
    const mine = g.by === U.uid || OWNERS.includes((U.email || "").toLowerCase());
    const link = `${location.origin}/team/?g=${g.id}&c=${g.code}`;
    root.innerHTML = `<div class="card"><div class="row" style="align-items:center;justify-content:space-between;flex-wrap:wrap">
        <h1 style="margin:0">👥 ${esc(g.name)}</h1><a href="#" id="t-back" class="tbtn ghost">→ ${bi("مجموعاتي", "My groups")}</a></div>
      <div style="display:grid;grid-template-columns:minmax(0,2fr) minmax(220px,1fr);gap:14px;margin-top:12px" class="t-grid">
        <div><div id="t-msgs" style="height:min(60vh,520px);overflow:auto;border:1px solid rgba(127,127,127,.3);border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:6px">…</div>
          <form id="t-send" class="row" style="margin-top:8px"><input id="t-text" maxlength="1000" autocomplete="off" placeholder="${ar() ? "اكتب رسالة…" : "Write a message…"}" style="flex:1"><button class="tbtn" type="submit">${bi("إرسال", "Send")}</button></form></div>
        <div><h3 style="margin:0 0 6px">${bi("الأعضاء", "Members")} <small id="t-on" style="font-weight:400"></small></h3><div id="t-mem">…</div>
          ${mine ? `<div id="t-reqs"></div>` : ""}
          <h3 style="margin:14px 0 6px">🧪 ${bi("محاكيات المجموعة", "Group simulators")}</h3><div id="t-sims"></div>
          <h3 style="margin:14px 0 6px">${mine ? bi("إضافة طلاب", "Add students") : bi("دعوة زميل", "Invite a classmate")}</h3>
          <div class="row" style="gap:6px"><input id="t-q" placeholder="${ar() ? "@اليوزر أو الإيميل أو الاسم" : "@username, email or name"}" style="flex:1;min-width:0"><button class="tbtn" type="button" id="t-qb">🔍</button></div>
          <button class="tbtn" type="button" id="t-scan2" style="margin-top:6px;width:100%;justify-content:center">📷 ${mine ? bi("إضافة بمسح الباركود", "Add by scanning QR") : bi("دعوة بمسح الباركود", "Invite by scanning QR")}</button>
          <div id="t-qr2" style="margin:6px 0 10px"></div>
          <p class="note" style="margin:0 0 6px">${bi("أو أرسل الرابط أو اعرض الباركود؛ من يفتحه وهو مسجّل الدخول ينضم.", "Or send the link or show the QR; whoever opens it signed in joins.")}</p>
          <div id="t-qr" style="background:#fff;border-radius:10px;padding:6px;width:150px"></div>
          <button class="tbtn ghost" type="button" id="t-copy" style="margin-top:6px">📋 ${bi("نسخ رابط الدعوة", "Copy invite link")}</button>
          <div style="margin-top:14px">${mine ? `<button class="tbtn ghost" type="button" id="t-del">🗑️ ${bi("حذف المجموعة", "Delete group")}</button>` : `<button class="tbtn ghost" type="button" id="t-leave">${bi("مغادرة المجموعة", "Leave group")}</button>`}</div></div>
      </div></div>
      <style>@media(max-width:760px){.t-grid{grid-template-columns:1fr!important}}</style>`;
    if (mine) drawReqs(g);
    $("t-back").onclick = e => { e.preventDefault(); home(); };
    const search = async () => { const box = $("t-qr2"); box.innerHTML = "…"; const r = await findPeople($("t-q").value);
      box.innerHTML = r.length ? r.map((x, i) => `<div style="display:flex;gap:6px;align-items:center;padding:5px 0;border-bottom:1px solid rgba(127,127,127,.18)"><div style="flex:1;min-width:0"><b>${esc(x.name || x.email)}</b>${x.handle ? ` <small dir="ltr">@${esc(x.handle)}</small>` : ""}${x.role && ROLE_T[x.role] ? ` <small style="opacity:.75">· ${bi(...ROLE_T[x.role])}</small>` : ""}</div>
        ${mine ? `<button class="tbtn" type="button" data-add="${i}" style="min-height:28px;padding:0 10px">➕ ${bi("إضافة", "Add")}</button>` : ""}<button class="tbtn ${mine ? "ghost" : ""}" type="button" data-inv="${i}" style="min-height:28px;padding:0 10px">${bi("دعوة", "Invite")}</button></div>`).join("")
        : `<small class="note">${EX ? bi("لم يُعثر على أحد. جرّب الإيميل كاملاً.", "No one found. Try the full email.") : bi("اكتب إيميل زميلك كاملاً (البحث بالاسم واليوزر يحتاج دخولك في الامتحانات بنفس الحساب).", "Type the full email (name/username search needs the same account signed in to exams).")}</small>`;
      // invite: the person chooses to join; add (the group's maker): they are in the group the next time they open any page
      const send = async (b, add) => { const x = r[+b.dataset[add ? "add" : "inv"]];
        try { await db.collection("invites").doc(low(x.email)).collection("g").doc(g.id).set(Object.assign({name: g.name, code: g.code, byName: (me.name || U.displayName || U.email || "").slice(0, 60), at: FV.serverTimestamp()}, add ? {add: true} : {}));
          b.parentElement.querySelectorAll("button").forEach(z => z.remove());
          b.parentElement.insertAdjacentHTML("beforeend", `<small style="color:#16a34a">✅ ${add ? bi("أُضيف (يظهر في المجموعة أول ما يفتح التطبيق)", "Added (shows up when they next open the app)") : bi("أُرسلت الدعوة", "Invited")}</small>`); }
        catch (e) { b.outerHTML = `<small style="color:#b3261e">${esc(e.code || e)}</small>`; } };
      box.querySelectorAll("[data-inv]").forEach(b => b.onclick = () => send(b, false));
      box.querySelectorAll("[data-add]").forEach(b => b.onclick = () => send(b, true)); };
    $("t-scan2").onclick = () => scanInto(g);
    $("t-qb").onclick = search; $("t-q").onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); search(); } };
    $("t-copy").onclick = () => navigator.clipboard.writeText(link).then(() => $("t-copy").innerHTML = "✅");
    try { if (window.qrcode) { const q = qrcode(0, "M"); q.addData(link); q.make(); $("t-qr").innerHTML = q.createSvgTag({scalable: true}); } else $("t-qr").innerHTML = `<small style="color:#000;word-break:break-all">${esc(link)}</small>`; } catch (e) {}
    const G = db.collection("groups").doc(g.id);
    drawSims(g, G, mine);
    let members = [];
    const drawMem = () => { const now = Date.now(), on = members.filter(m => now - tms(m.lastSeen) < ONLINE).length;
      $("t-on").textContent = `· 🟢 ${on}/${members.length}`;
      $("t-mem").innerHTML = members.sort((a, b) => tms(b.lastSeen) - tms(a.lastSeen)).map(m => `<div style="display:flex;gap:8px;align-items:center;padding:6px 0;border-bottom:1px solid rgba(127,127,127,.18)">${dot(tms(m.lastSeen))}
        <div style="flex:1;min-width:0"><b>${esc(m.name || m.email)}</b>${m.id === g.by ? ` <small>👑</small>` : ""}<br><small style="opacity:.8">${ago(tms(m.lastSeen))}</small></div>
        ${mine && m.id !== U.uid ? `<button class="tbtn ghost" type="button" data-kick="${esc(m.id)}" title="${ar() ? "إخراج" : "Remove"}" style="min-height:26px;padding:0 8px">✖</button>` : ""}</div>`).join("");
      $("t-mem").querySelectorAll("[data-kick]").forEach(b => b.onclick = () => { if (confirm(ar() ? "إخراج هذا العضو؟" : "Remove this member?")) G.collection("members").doc(b.dataset.kick).delete().catch(() => {}); }); };
    unsub.push(G.collection("members").onSnapshot(q => { members = q.docs.map(d => ({id: d.id, ...d.data()})); drawMem(); }, () => {}));
    const t = setInterval(drawMem, 60e3); unsub.push(() => clearInterval(t));
    unsub.push(G.collection("msgs").orderBy("at", "desc").limit(150).onSnapshot(q => {
      const box = $("t-msgs"); if (!box) return; const atEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
      box.innerHTML = q.docs.slice().reverse().map(d => { const m = d.data(), mineM = m.uid === U.uid, ts = tms(m.at);
        return `<div style="align-self:${mineM ? "flex-start" : "flex-end"};max-width:85%;background:${mineM ? "rgba(11,79,108,.16)" : "rgba(184,87,31,.14)"};border-radius:12px;padding:6px 10px">
          ${mineM ? "" : `<b style="font-size:.85em">${esc(m.name)}</b><br>`}<span style="white-space:pre-wrap;word-break:break-word">${esc(m.text)}</span>
          <div style="font-size:.72em;opacity:.65;text-align:end">${ts ? new Date(ts).toLocaleString(ar() ? "ar-IQ" : "en-GB", {dateStyle: "short", timeStyle: "short"}) : "…"}</div></div>`; }).join("")
        || `<p class="note" style="margin:auto">${bi("ابدأ النقاش بأول رسالة.", "Start with the first message.")}</p>`;
      if (atEnd || box.dataset.first !== "1") { box.scrollTop = box.scrollHeight; box.dataset.first = "1"; }
    }, () => { $("t-msgs").innerHTML = `<p class="msg err">${bi("تعذّرت قراءة المحادثة.", "Could not read the chat.")}</p>`; }));
    $("t-send").onsubmit = async e => { e.preventDefault(); const i = $("t-text"), text = i.value.trim().slice(0, 1000); if (!text) return; i.value = "";
      try { await G.collection("msgs").add({uid: U.uid, name: (me.name || U.displayName || U.email || "").slice(0, 60), text, at: FV.serverTimestamp()}); } catch (er) { i.value = text; alert(er.code || er); } };
    const leaveIds = async () => { await db.collection("users").doc(U.uid).set({groups: FV.arrayRemove(g.id)}, {merge: true}).catch(() => {}); me.groups = (me.groups || []).filter(x => x !== g.id); await loadGroups(); home(); };
    if ($("t-leave")) $("t-leave").onclick = async () => { if (!confirm(ar() ? "مغادرة المجموعة؟" : "Leave the group?")) return; await G.collection("members").doc(U.uid).delete().catch(() => {}); leaveIds(); };
    if ($("t-del")) $("t-del").onclick = async () => { if (!confirm(ar() ? "حذف المجموعة ومحادثتها نهائياً؟" : "Delete the group and its chat for good?")) return;
      try { const ms = await G.collection("msgs").get(); for (const d of ms.docs) await d.ref.delete(); const mm = await G.collection("members").get(); for (const d of mm.docs) if (d.id !== U.uid) await d.ref.delete();
        await G.collection("members").doc(U.uid).delete(); await G.delete(); } catch (e) {} leaveIds(); };
  }
  // the group's simulators: open for every member; the maker asks the developer for more, or takes one off
  async function drawSims(g, G, mine) {
    const box = $("t-sims"); if (!box) return;
    let cfg = {}; try { cfg = (await db.collection("config").doc("sims").get()).data() || {}; } catch (e) {}
    const lockedSet = new Set(cfg.all ? SIMS().map(x => x[0]).filter(id => !(cfg.open || []).includes(id)) : (cfg.locked || [])), have = g.sims || [];
    let pend = []; if (mine) { try { pend = (await db.collection("simReqs").where("by", "==", U.uid).get()).docs.map(d => ({id: d.id, ...d.data()})).filter(x => x.gid === g.id); } catch (e) {} }
    const wait = pend.filter(x => x.status === "new").map(x => x.sim), no = pend.filter(x => x.status === "no").map(x => x.sim);
    const all = SIMS(), can = all.filter(x => !have.includes(x[0]) && !wait.includes(x[0]));
    box.innerHTML = (have.length ? have.map(id => { const x = all.find(s => s[0] === id); return x ? `<div style="display:flex;gap:6px;align-items:center;padding:5px 0;border-bottom:1px solid rgba(127,127,127,.18)">
        <a href="${x[1]}" style="flex:1;font-weight:700">${esc(x[2])}</a>${mine ? `<button class="tbtn ghost" type="button" data-rm="${id}" title="${ar() ? "إزالة" : "Remove"}" style="min-height:26px;padding:0 8px">✖</button>` : ""}</div>` : ""; }).join("")
        : `<p class="note" style="margin:0">${bi("لا توجد محاكيات مضافة بعد.", "No simulators added yet.")}</p>`)
      + (wait.length ? `<p class="note" style="margin:6px 0 0">⏳ ${bi("بانتظار موافقة المطوّر:", "Waiting for the developer:")} ${wait.map(id => esc(simName(id))).join("، ")}</p>` : "")
      + (no.length ? `<p class="note" style="margin:6px 0 0;color:#b3261e">✖ ${bi("رُفض:", "Declined:")} ${[...new Set(no)].filter(id => !have.includes(id) && !wait.includes(id)).map(id => esc(simName(id))).join("، ")}</p>` : "")
      + (mine ? `<div style="margin-top:8px;padding:8px;border:1px solid rgba(127,127,127,.3);border-radius:10px"><b style="font-size:.92em">➕ ${bi("طلب محاكي من المطوّر", "Ask the developer for a simulator")}</b>
          <select id="t-sim" style="width:100%;margin-top:6px">${can.map(x => `<option value="${x[0]}">${esc(x[2])}${lockedSet.has(x[0]) ? " 🔒" : ""}</option>`).join("")}</select>
          <input id="t-simn" maxlength="300" placeholder="${ar() ? "ملاحظة (اختياري): التجربة أو المرحلة" : "Note (optional)"}" style="width:100%;margin-top:6px">
          <button class="tbtn" type="button" id="t-simb" style="margin-top:6px"${can.length ? "" : " disabled"}>📨 ${bi("إرسال الطلب", "Send request")}</button> <span id="t-simm"></span></div>` : "");
    box.querySelectorAll("[data-rm]").forEach(b => b.onclick = async () => { if (!confirm(ar() ? "إزالة هذا المحاكي من المجموعة؟" : "Remove this simulator?")) return;
      try { await G.update({sims: FV.arrayRemove(b.dataset.rm)}); g.sims = have.filter(x => x !== b.dataset.rm); drawSims(g, G, mine); } catch (e) { alert(e.code || e); } });
    const sb = $("t-simb"); if (sb) sb.onclick = async () => { const sim = $("t-sim").value, note = $("t-simn").value.trim().slice(0, 300);
      if (OWNERS.includes(low(U.email))) { try { await G.update({sims: FV.arrayUnion(sim)}); g.sims = have.concat(sim); return drawSims(g, G, mine); } catch (e) { return alert(e.code || e); } }
      try { await db.collection("simReqs").add(Object.assign({gid: g.id, gname: g.name, sim, simName: simName(sim).slice(0, 80), by: U.uid, byName: (me.name || U.displayName || U.email || "").slice(0, 60), email: low(U.email), status: "new", at: FV.serverTimestamp()}, note ? {note} : {}));
        drawSims(g, G, mine); } catch (e) { $("t-simm").innerHTML = `<small style="color:#b3261e">${esc(e.code || e)}</small>`; } };
    // refresh the group's list from the server (an approval may have come in)
    G.get().then(d => { const n = (d.data() || {}).sims || []; if (n.join() !== have.join()) { g.sims = n; drawSims(g, G, mine); } }).catch(() => {});
  }
})();
