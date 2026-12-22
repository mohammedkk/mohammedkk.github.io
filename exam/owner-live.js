/* Owner live view (owner only).
   - Alerts tab of the developer dashboard: the private alerts list (ee-hub "alerts"), live; mark read, delete, filter by kind;
     setup for email and phone (the owner's Apps Script mailer, config/alerts.hook) and notifications on this device; a test alert.
   - The owner lists refresh themselves: requests (student and teacher) and subscribers redraw the moment their data
     changes (Firestore listeners), checked again every 5 seconds; nothing redraws while the owner is typing in that list.
   - New alerts and new requests ring and show a notification on this device while a dashboard page is open.
   - "My profile" (owner card): the waiting-requests and unread-alerts counts stay live. */
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
  const bi = (a, e) => `<span lang="ar">${a}</span><span lang="en">${e}</span>`;
  const ar = () => document.documentElement.dataset.lang !== "en";
  const ADMIN = /[?&]admin\b/.test(location.search), ME = !ADMIN && /\/(exam\/me|account)(\.html)?$/.test(location.pathname);
  const KINDS = () => (window.MHKA && MHKA.KINDS) || {};
  const fmt = t => t ? new Date(t).toLocaleString(ar() ? "ar-IQ" : "en-GB", {hour12: false, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit"}) : "…";
  const busy = el => { const a = document.activeElement; return !!(el && a && el.contains(a) && /INPUT|SELECT|TEXTAREA/.test(a.tagName)); };

  /* ---- this device: sound and system notification ---- */
  let actx = null;
  const ding = () => { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); const t = actx.currentTime;
    [880, 1320].forEach((f, i) => { const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = f; o.connect(g); g.connect(actx.destination);
      g.gain.setValueAtTime(0.0001, t + i * 0.18); g.gain.exponentialRampToValueAtTime(0.25, t + i * 0.18 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.18 + 0.16);
      o.start(t + i * 0.18); o.stop(t + i * 0.18 + 0.17); }); } catch (e) {} };
  const notify = (title, body, tag) => {
    ding();
    try { if (!("Notification" in window) || Notification.permission !== "granted") return;
      const opt = {body, tag, icon: "/icons/icon-192.png", badge: "/icons/icon-192.png", data: {url: "/exam/teacher.html?admin#tab=alerts"}};
      if (navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.ready.then(r => r.showNotification(title, opt)).catch(() => new Notification(title, opt));
      else new Notification(title, opt);
    } catch (e) {}
  };
  let unreadA = 0, waitR = 0;
  const baseTitle = document.title;
  const retitle = () => { const n = unreadA + waitR; document.title = (n ? `(${n}) ` : "") + baseTitle; };

  /* ---- wait for the owner ---- */
  const start = async () => {
    if (window.MHKV) return;   // the owner is previewing as someone else (assets/viewas.js)
    if (typeof firebase === "undefined" || !firebase.apps || !firebase.apps.length) return;
    const site = firebase.app(), sdb = site.firestore();
    let edb = null; try { edb = firebase.app("exam").firestore(); } catch (e) {}
    const su = await new Promise(res => { const off = site.auth().onAuthStateChanged(u => { off(); res(u); }, () => res(null)); });
    if (!su || !window.MHKA || !(await MHKA.isOwner(su.email))) return;
    if (ME) return meCounts(sdb, edb);
    if (ADMIN) { alertsUI(sdb); liveLists(sdb, edb); }
  };
  // MHKA (assets/alerts.js) and the dashboard's own scripts load first; then wait for the owner's view to open
  const boot = () => { if (!window.MHKA) return setTimeout(boot, 300);
    if (ADMIN && !$("c-alerts")) return; if (ME && !$("me-body")) return; setTimeout(start, 600); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();

  /* ---- "My profile": live counts on the owner's buttons ---- */
  function meCounts(sdb, edb) {
    const last = {};
    const put = (id, n) => { last[id] = n; const el = $(id); if (!el) return; el.textContent = n; el.style.color = n ? "#b3261e" : "#1f7a5a"; };
    setInterval(() => Object.keys(last).forEach(id => { const el = $(id); if (el && el.textContent !== String(last[id])) put(id, last[id]); }), 1000);   // the card is drawn after the first counts arrive
    let s = 0, t = 0, ph = 0, first = {s: 1, t: 1, a: 1};
    const ring = (k, n, old) => { if (!first[k] && n > old) notify(k === "a" ? "🚨 تنبيه جديد" : "📥 طلب جديد", k === "a" ? "افتح التنبيهات" : "طلب انضمام بانتظار المراجعة", "mhk-" + k); first[k] = 0; };
    if (edb) {
      edb.collection("studentRequests").where("status", "==", "pending").onSnapshot(q => { ring("s", q.size, s); s = q.size; waitR = s + t + ph; put("me-req", waitR); retitle(); }, () => {});
      edb.collection("teacherRequests").where("status", "==", "pending").onSnapshot(q => { ring("t", q.size, t); t = q.size; waitR = s + t + ph; put("me-req", waitR); retitle(); }, () => {});
    }
    sdb.collection("phones").where("status", "==", "pending").onSnapshot(q => { ph = q.size; waitR = s + t + ph; put("me-req", waitR); retitle(); }, () => {});
    sdb.collection("alerts").where("seen", "==", false).onSnapshot(q => { ring("a", q.size, unreadA); unreadA = q.size; put("me-al", q.size); retitle(); }, () => { const el = $("me-al"); if (el) el.textContent = "?"; });
  }

  /* ---- owner dashboard: requests and subscribers redraw themselves ---- */
  function liveLists(sdb, edb) {
    const stamp = {req: 0, users: 0};
    const live = () => { const el = $("al-live"); if (el) el.innerHTML = `🟢 ${bi("مباشر", "Live")} · ${bi("آخر تحديث", "updated")} ${fmt(Math.max(stamp.req, stamp.users, stamp.al || 0))}`; };
    const later = (fn, ms) => { let t = null; return () => { clearTimeout(t); t = setTimeout(fn, ms); }; };
    // requests: redraw the inbox (its own Refresh button runs drawSR + drawReq) on any change
    const inbox = $("c-inbox"), redrawReq = later(() => { if (busy(inbox)) return redrawReq(); const b = $("ib-ref"); if (b) b.click(); stamp.req = Date.now(); live(); }, 400);
    let pend = {s: null, t: null};
    const tabBadge = () => { const b = document.querySelector('.tnav [data-tab="req"]'); if (!b) return; let x = b.querySelector(".lv-n");
      if (!x) { x = document.createElement("b"); x.className = "lv-n"; x.style.cssText = "margin-inline-start:6px;background:#b3261e;color:#fff;border-radius:999px;padding:0 7px;font-size:.8em"; b.appendChild(x); }
      const n = (pend.s || 0) + (pend.t || 0) + (window.MHKPhN || 0); x.textContent = n; x.hidden = !n; waitR = n; retitle(); };
    addEventListener("mhk-phn", tabBadge);
    if (edb) {
      [["s", edb.collection("studentRequests").where("status", "==", "pending")], ["t", edb.collection("teacherRequests").where("status", "==", "pending")]].forEach(([k, q]) =>
        q.onSnapshot(snap => { const old = pend[k]; pend[k] = snap.size; tabBadge();
          if (old !== null) { redrawReq(); snap.docChanges().filter(c => c.type === "added").forEach(c => { const r = c.doc.data();
            notify(k === "s" ? "📥 طلب طالب جديد" : "👨‍🏫 طلب أستاذ جديد", [r.title, r.name, r.univ || r.inst, r.dept].filter(Boolean).join(" · "), "mhk-req-" + c.doc.id); }); }
          stamp.req = Date.now(); live(); }, () => {}));
    }
    // subscribers: any change in the lists behind the table reloads it
    const users = $("c-users"), redrawUsers = later(() => { if (busy(users)) return redrawUsers(); const b = $("us-load"); if (b) b.click(); stamp.users = Date.now(); live(); }, 1200);
    const watch = (q) => { let first = true; q.onSnapshot(() => { if (first) { first = false; return; } redrawUsers(); }, () => {}); };
    watch(sdb.collection("users")); watch(sdb.collection("subs")); watch(sdb.collection("blocked"));
    if (edb) { watch(edb.collection("approved")); watch(edb.collection("teachers")); watch(edb.collection("blocked")); }
    // every 5 seconds: keep the clock and the counts honest even if a listener dropped (no reads unless something changed)
    setInterval(() => { tabBadge(); live(); }, 5000);
    live();
  }

  /* ---- owner dashboard: the alerts tab ---- */
  function alertsUI(sdb) {
    const card = $("c-alerts"); card.hidden = false;
    const K = KINDS(), sel = $("al-f");
    sel.innerHTML = `<option value="">${ar() ? "الكل" : "All"}</option>` + Object.keys(K).map(k => `<option value="${k}">${esc(ar() ? K[k][0] : K[k][1])}</option>`).join("");
    let rows = [], first = true;
    const draw = () => {
      const f = sel.value, list = rows.filter(r => !f || r.kind === f);
      const n = rows.filter(r => !r.seen).length; unreadA = n; retitle();
      $("al-n").textContent = n; $("al-n").style.background = n ? "#b3261e" : "#1f7a5a";
      const b = document.querySelector('.tnav [data-tab="alerts"]');
      if (b) { let x = b.querySelector(".lv-n"); if (!x) { x = document.createElement("b"); x.className = "lv-n"; x.style.cssText = "margin-inline-start:6px;background:#b3261e;color:#fff;border-radius:999px;padding:0 7px;font-size:.8em"; b.appendChild(x); } x.textContent = n; x.hidden = !n; }
      $("al-rows").innerHTML = list.length ? list.map(r => { const k = K[r.kind] || [r.kind, r.kind];
        return `<div class="card" style="margin:6px 0;padding:8px 10px;${r.seen ? "opacity:.62" : "border-inline-start:4px solid #b3261e"}">
          <div class="row" style="align-items:center;gap:8px;flex-wrap:wrap"><b style="flex:1">${esc(ar() ? k[0] : k[1])}</b><small style="opacity:.75">${fmt(r.at)}</small>
          ${r.seen ? "" : `<button class="btn ghost" type="button" data-al-seen="${esc(r.id)}" style="min-height:26px;padding:0 8px">✓</button>`}<button class="btn ghost" type="button" data-al-del="${esc(r.id)}" style="min-height:26px;padding:0 8px">🗑️</button></div>
          <div>${esc(r.name)} <span dir="ltr" style="opacity:.8">${esc(r.email)}</span></div>
          ${r.detail ? `<div style="opacity:.85">${esc(r.detail)}</div>` : ""}<small style="opacity:.6" dir="ltr">${esc(r.page)} · ${esc((r.ua || "").slice(0, 90))}</small></div>`; }).join("")
        : `<p style="opacity:.7">${bi("لا توجد تنبيهات.", "No alerts.")}</p>`;
    };
    sel.onchange = draw;
    const ref = sdb.collection("alerts");
    ref.orderBy("at", "desc").limit(150).onSnapshot(q => {
      const fresh = first ? [] : q.docChanges().filter(c => c.type === "added").map(c => c.doc.data());
      rows = q.docs.map(d => { const x = d.data(); return {id: d.id, ...x, at: x.at && x.at.toMillis ? x.at.toMillis() : Date.now()}; });
      draw(); first = false;
      const el = $("al-live"); if (el) el.innerHTML = `🟢 ${bi("مباشر", "Live")} · ${bi("آخر تحديث", "updated")} ${fmt(Date.now())}`;
      fresh.forEach(x => { const k = K[x.kind] || [x.kind]; notify(k[0], `${x.name || ""} · ${x.detail || x.page || ""}`, "mhk-al"); });
    }, e => { $("al-rows").innerHTML = `<p class="msg err">${esc(e.code || String(e))} — ${bi("قواعد Firestore للتنبيهات لم تُنشر بعد.", "The alerts Firestore rules are not published yet.")}</p>`; });
    card.addEventListener("click", async e => {
      const s = e.target.closest("[data-al-seen]"), d = e.target.closest("[data-al-del]");
      try { if (s) await ref.doc(s.dataset.alSeen).update({seen: true}); if (d) await ref.doc(d.dataset.alDel).delete(); } catch (x) { alert(x.code || x); }
    });
    $("al-read").onclick = async () => { const b = sdb.batch(); rows.filter(r => !r.seen).slice(0, 450).forEach(r => b.update(ref.doc(r.id), {seen: true})); try { await b.commit(); } catch (x) { alert(x.code || x); } };
    $("al-clear").onclick = async () => { const old = rows.filter(r => r.seen); if (!old.length) return;
      if (!confirm(ar() ? `حذف ${old.length} تنبيهاً مقروءاً؟` : `Delete ${old.length} read alerts?`)) return;
      const b = sdb.batch(); old.slice(0, 450).forEach(r => b.delete(ref.doc(r.id))); try { await b.commit(); } catch (x) { alert(x.code || x); } };
    $("al-test").onclick = () => { MHKA.send("test", ar() ? "تجربة من لوحة المطور" : "Test from the developer dashboard", {force: 1});
      const m = $("al-test"); m.disabled = true; setTimeout(() => m.disabled = false, 4000); };
    setupBox(sdb);
  }

  /* ---- setup: email and phone (Gmail through the owner's Apps Script mailer), this device ---- */
  function setupBox(sdb) {
    const box = $("al-setup-b");
    box.innerHTML = `
      <h3 style="margin:4px 0">✉️📱 ${bi("البريد الإلكتروني وواتساب: للأخطار فقط", "Email and WhatsApp: dangers only")}</h3>
      <p style="margin:2px 0 6px">${bi("يصل إلى بريدك وواتساب الخطر فقط: محاولة دخول صفحات المطور، أو نشاط حساب محظور، أو تكرار محاولات غير مسموحة. أما الطلبات وبقية التنبيهات فتظهر داخل الموقع فقط. الإرسال يتم من سكربت صغير في حسابك على Google، فلا يُخزَّن بريدك في الموقع.", "Only dangers reach your email and WhatsApp: someone trying to open the developer pages, a banned account at work, or repeated refused actions. Requests and all other alerts stay inside the site. A small script in your own Google account sends it, so your address is not stored on the site.")}</p>
      <div class="row" style="flex-wrap:wrap;gap:6px;align-items:end"><label>${bi("رابط سكربت الإرسال (Web app URL)", "Mailer web app URL")} <input type="url" id="al-hook" dir="ltr" style="min-width:320px" placeholder="https://script.google.com/macros/s/…/exec"></label>
        <button class="btn" type="button" id="al-hsave">${bi("حفظ", "Save")}</button><span id="al-hst"></span></div>
      <details style="margin:6px 0"><summary>${bi("طريقة إنشاء السكربت (مرة واحدة، دقيقتان)", "How to make the script (once, two minutes)")}</summary>
        <ol style="margin:6px 0;padding-inline-start:20px">
          <li>${bi("افتح <a href=\"https://script.google.com/home/projects/create\" target=\"_blank\" rel=\"noopener\">script.google.com ← مشروع جديد</a> بحسابك.", "Open <a href=\"https://script.google.com/home/projects/create\" target=\"_blank\" rel=\"noopener\">script.google.com → New project</a> with your account.")}</li>
          <li>${bi("امسح ما فيه والصق الكود (زر «نسخ الكود»).", "Replace its content with the code (Copy code button).")}</li>
          <li>${bi("Deploy ← New deployment ← Web app. ‏Execute as: <b>Me</b>، ‏Who has access: <b>Anyone</b> ← Deploy ← اسمح بالصلاحيات.", "Deploy → New deployment → Web app. Execute as: <b>Me</b>, Who has access: <b>Anyone</b> → Deploy → allow.")}</li>
          <li>${bi("انسخ Web app URL والصقه في الخانة أعلاه واضغط حفظ، ثم «إرسال تنبيه تجريبي».", "Copy the Web app URL into the box above, Save, then Send a test alert.")}</li>
          <li>${bi("إن كان السكربت منشأً من قبل: الصق الكود الجديد فوق القديم، ثم Deploy ← Manage deployments ← ✏️ ← Version: <b>New version</b> ← Deploy. الرابط لا يتغير.", "If the script already exists: paste the new code over the old, then Deploy → Manage deployments → ✏️ → Version: <b>New version</b> → Deploy. The URL stays the same.")}</li>
          <li>${bi("واتساب (اختياري، عبر خدمة CallMeBot المجانية): خذ مفتاحك من <a href=\"https://www.callmebot.com/blog/free-api-whatsapp-messages/\" target=\"_blank\" rel=\"noopener\">صفحة الخدمة</a>، ثم في السكربت: Project Settings ← Script properties، وأضف <b dir=\"ltr\">WA_PHONE</b> (رقمك بصيغة <bdi dir=\"ltr\">+964…</bdi>) و<b dir=\"ltr\">WA_KEY</b> (المفتاح)، ثم شغّل الدالة <b dir=\"ltr\">testAlert</b> مرة واحدة ووافق على الصلاحيات.", "WhatsApp (optional, through the free CallMeBot service): get your key from <a href=\"https://www.callmebot.com/blog/free-api-whatsapp-messages/\" target=\"_blank\" rel=\"noopener\">the service page</a>, then in the script: Project Settings → Script properties, add <b>WA_PHONE</b> (your number as +964…) and <b>WA_KEY</b> (the key), then run <b>testAlert</b> once and allow the permissions.")}</li></ol>
        <button class="btn ghost" type="button" id="al-code" style="min-height:30px;padding:0 10px">📋 ${bi("نسخ الكود", "Copy code")}</button></details>
      <p class="note" style="margin:2px 0 10px">${bi("على الموبايل: فعّل إشعارات تطبيق Gmail لهذا الحساب.", "On the phone: turn on Gmail notifications for this account.")}</p>
      <h3 style="margin:4px 0">💻 ${bi("هذا الجهاز", "This device")}</h3>
      <button class="btn ghost" type="button" id="al-perm">🔔 ${bi("تفعيل إشعارات هذا الجهاز", "Turn on notifications on this device")}</button>
      <span id="al-pst" style="margin-inline-start:8px;font-size:.9em"></span>
      <p class="note" style="margin:4px 0 0">${bi("تعمل ما دامت لوحة المطور أو ملفك مفتوحاً (حتى في الخلفية، وفي تطبيق الموقع على الموبايل)، ومعها نغمة تنبيه.", "Works while the developer dashboard or your profile is open, even in the background and in the site app on the phone, with a chime.")}</p>`;
    const cfg = sdb.collection("config").doc("alerts"), ok = h => /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(h);
    const hst = (h) => { $("al-hst").innerHTML = h ? (ok(h) ? "✅ " + bi("مُعَدّ", "Set") : "⚠️") : "⚪ " + bi("غير مُعَدّ بعد", "not set yet"); };
    cfg.get().then(d => { const h = d.exists ? d.data().hook || "" : ""; $("al-hook").value = h; hst(h); }).catch(() => hst(""));
    $("al-hsave").onclick = async () => { const v = $("al-hook").value.trim();
      if (v && !ok(v)) { $("al-hst").innerHTML = "⚠️ " + bi("الرابط يجب أن يبدأ بـ https://script.google.com/macros/s/ وينتهي بـ /exec", "Must start with https://script.google.com/macros/s/ and end with /exec"); return; }
      try { await cfg.set({hook: v, at: firebase.firestore.FieldValue.serverTimestamp()}, {merge: true}); hst(v); } catch (x) { $("al-hst").innerHTML = esc(x.code || String(x)); } };
    $("al-code").onclick = async () => { try { const t = await fetch("/assets/alerts-mailer.gs").then(r => r.text()); await navigator.clipboard.writeText(t); $("al-code").innerHTML = "✓ " + bi("نُسخ", "Copied"); } catch (e) { window.open("/assets/alerts-mailer.gs", "_blank"); } };
    const pst = () => { const p = "Notification" in window ? Notification.permission : "unsupported";
      $("al-pst").innerHTML = p === "granted" ? "✅ " + bi("مفعّلة", "On") : p === "denied" ? "⛔ " + bi("مرفوضة من المتصفح؛ فعّلها من إعدادات الموقع (رمز القفل).", "Blocked by the browser; allow it in site settings (padlock).") : p === "unsupported" ? bi("المتصفح لا يدعمها", "Not supported") : ""; };
    pst();
    $("al-perm").onclick = async () => { try { await Notification.requestPermission(); } catch (e) {} pst(); if (Notification.permission === "granted") notify("🔔 تم التفعيل", "ستصلك التنبيهات على هذا الجهاز", "mhk-on"); };
  }
})();
