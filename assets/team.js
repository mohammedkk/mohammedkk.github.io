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
  const OWNERS = ["mhmdhmazahkut@gmail.com", "mohammad.hamzah@uowasit.edu.iq"];
  try { firebase.app(); } catch (e) { return; }
  const auth = firebase.auth(), db = firebase.firestore(), FV = firebase.firestore.FieldValue;
  const SN = () => window.SiteNav, ONLINE = 5 * 60e3;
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
    const inv = qs.get("g") && qs.get("c") ? {g: qs.get("g"), c: qs.get("c")} : null;
    if (inv) { await join(inv.g, inv.c); history.replaceState(null, "", location.pathname); }
    await loadGroups(); home();
  });

  async function loadGroups() {
    const ids = (me.groups || []).slice(0, 20);
    const got = await Promise.all(ids.map(id => db.collection("groups").doc(id).get().then(d => d.exists ? {id, ...d.data()} : null).catch(() => null)));
    groups = got.filter(Boolean); saveIds();
  }
  const canCreate = () => OWNERS.includes((U.email || "").toLowerCase()) || (me.usageMin || 0) >= 60;

  function home() {
    stopAll(); cur = null;
    const min = me.usageMin || 0, lb = SN() ? SN().levelBadge("stu", min) : "";
    root.innerHTML = `<div class="card"><h1 style="margin-top:0">👥 ${bi("مجاميع العمل المشتركة", "Work groups")}</h1>
      <p class="lead">${bi("مجموعة صغيرة من الزملاء تتحاور فيها على مشروع أو تجربة، وترى من المتصل الآن ومتى اتصل كل عضو آخر مرة. يفتحها الطالب من المستوى الثاني (ساعة استخدام فأكثر) ويدعو زملاءه برابط أو باركود.", "A small group of classmates to discuss a project or experiment, seeing who is online now and when each member was last seen. A student from level 2 (one hour in the app) opens one and invites classmates with a link or QR.")}</p>
      <p>${lb} · ${bi("وقتك في التطبيق:", "Your time in the app:")} <b>${SN() ? SN().usageText(min) : min}</b></p>
      ${canCreate() ? `<form id="t-new" class="row" style="flex-wrap:wrap;align-items:flex-end"><label style="flex:1 1 260px"><span>${bi("اسم المجموعة", "Group name")}</span><input id="t-name" required maxlength="60" placeholder="${ar() ? "مشروع منظومة الإنارة الذكية" : "Smart lighting project"}"></label><button class="tbtn" type="submit">➕ ${bi("فتح مجموعة", "Open a group")}</button></form>`
        : `<p class="note">🔒 ${bi(`تستطيع فتح مجموعة حين تصل المستوى الثاني (ساعة في التطبيق). باقي لك ${60 - min} دقيقة. وتستطيع الآن الانضمام إلى مجموعة برابط دعوة من زميلك.`, `You can open a group at level 2 (one hour in the app): ${60 - min} min to go. You can still join a group with a classmate's invite link.`)}</p>`}
      <div id="t-m"></div></div>
      <div class="card" style="margin-top:14px"><h2 style="margin-top:0">${bi("مجموعاتي", "My groups")} (${groups.length})</h2>
      ${groups.length ? groups.map(g => `<a href="#" data-open="${esc(g.id)}" style="display:flex;justify-content:space-between;gap:8px;padding:10px 12px;border:1px solid rgba(127,127,127,.3);border-radius:12px;margin:6px 0;text-decoration:none;color:inherit"><b>👥 ${esc(g.name)}</b><small style="opacity:.75">${bi("أنشأها", "by")} ${esc(g.byName || "")}</small></a>`).join("")
        : `<p class="note">${bi("لست عضواً في أي مجموعة بعد.", "You are not in any group yet.")}</p>`}</div>`;
    root.querySelectorAll("[data-open]").forEach(a => a.onclick = e => { e.preventDefault(); open(a.dataset.open); });
    const f = $("t-new"); if (f) f.onsubmit = async e => { e.preventDefault();
      const name = $("t-name").value.trim().slice(0, 60); if (!name) return;
      const id = rid(16), code = rid(10), nm = (me.name || U.displayName || U.email || "").slice(0, 60);
      try {
        const b = db.batch(), g = db.collection("groups").doc(id);
        b.set(g, {name, by: U.uid, byName: nm, code, at: FV.serverTimestamp()});
        b.set(g.collection("members").doc(U.uid), {name: nm, email: U.email || "", code, lastSeen: FV.serverTimestamp(), at: FV.serverTimestamp()});
        await b.commit();
        await db.collection("users").doc(U.uid).set({groups: FV.arrayUnion(id)}, {merge: true});
        me.groups = (me.groups || []).concat(id); await loadGroups(); open(id);
      } catch (er) { $("t-m").innerHTML = msg(er.code === "permission-denied" ? bi("تعذّر فتح المجموعة (المستوى الثاني مطلوب، أو لم تُنشر القواعد بعد).", "Could not open the group (level 2 needed, or rules not published).") : esc(er.code || String(er))); }
    };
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
          <h3 style="margin:14px 0 6px">${bi("دعوة زميل", "Invite a classmate")}</h3>
          <p class="note" style="margin:0 0 6px">${bi("أرسل الرابط أو اعرض الباركود؛ من يفتحه وهو مسجّل الدخول ينضم.", "Send the link or show the QR; whoever opens it signed in joins.")}</p>
          <div id="t-qr" style="background:#fff;border-radius:10px;padding:6px;width:150px"></div>
          <button class="tbtn ghost" type="button" id="t-copy" style="margin-top:6px">📋 ${bi("نسخ رابط الدعوة", "Copy invite link")}</button>
          <div style="margin-top:14px">${mine ? `<button class="tbtn ghost" type="button" id="t-del">🗑️ ${bi("حذف المجموعة", "Delete group")}</button>` : `<button class="tbtn ghost" type="button" id="t-leave">${bi("مغادرة المجموعة", "Leave group")}</button>`}</div></div>
      </div></div>
      <style>@media(max-width:760px){.t-grid{grid-template-columns:1fr!important}}</style>`;
    $("t-back").onclick = e => { e.preventDefault(); home(); };
    $("t-copy").onclick = () => navigator.clipboard.writeText(link).then(() => $("t-copy").innerHTML = "✅");
    try { if (window.qrcode) { const q = qrcode(0, "M"); q.addData(link); q.make(); $("t-qr").innerHTML = q.createSvgTag({scalable: true}); } else $("t-qr").innerHTML = `<small style="color:#000;word-break:break-all">${esc(link)}</small>`; } catch (e) {}
    const G = db.collection("groups").doc(g.id);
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
})();
