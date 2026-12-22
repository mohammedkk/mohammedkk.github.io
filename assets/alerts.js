/* Owner alerts (window.MHKA).
   Any visitor's page reports an event worth the owner's attention: a new student or teacher request, a capture or print
   attempt, developer tools, a refused write (someone trying what their account may not do), a banned account at work,
   an exam student leaving the exam window, or a non-owner opening an owner page.
   Each report goes three ways:
     1. the private "alerts" list in Firestore (project ee-hub; only the developer reads it), shown live in the developer dashboard;
     2. ONLY for a serious danger (someone trying to enter the developer's pages, a banned account at work, repeated refused
        actions): an email, and a WhatsApp message when it is set up in the script, through his own Google Apps Script mailer (assets/alerts-mailer.gs; its web-app URL is
        saved in the dashboard as config/alerts.hook). Everything ordinary (requests, phone checks,
        captures, exam exits) stays inside the site;
     3. the owner's open dashboard or profile rings and shows a notification on that device (exam/owner-live.js).
   The owner's own actions never raise alerts (owners are recognised by a hash of their email, so no address sits here).
   Repeats of one kind from one page are held back for a while. */
(function () {
  "use strict";
  if (window.MHKA) return;
  const OWNER_H = ["0914ccba8b14847d89959aca", "ff7fc5cb33b97221bd9e26d6"];   // sha-256 of the owner emails, first 24 hex
  const DASH = "https://mohammedkk.github.io/exam/teacher.html?admin#tab=alerts";
  // kind: [Arabic title, English title, priority 1..5, tag, minutes between repeats from one page,
  //        outside the site (email and WhatsApp): 0 never, 1 always, 2 only when repeated (DENY_N times in DENY_MIN minutes)]
  const KINDS = {
    req:      ["📥 طلب انضمام طالب جديد", "New student request", 4, "inbox_tray", 0, 0],
    treq:     ["👨‍🏫 طلب أستاذ جديد", "New teacher request", 4, "inbox_tray", 0, 0],
    capture:  ["📸 محاولة تصوير أو طباعة", "Capture or print attempt", 4, "camera", 3, 0],
    devtools: ["🛠️ فتح أدوات المطوّر", "Developer tools opened", 3, "wrench", 10, 0],
    deny:     ["⛔ محاولة إجراء غير مسموح", "Refused action", 5, "no_entry", 5, 2],
    intrude:  ["🚨 محاولة دخول صفحة المطور", "Developer page opened by someone else", 5, "rotating_light", 5, 1],
    banned:   ["🚫 حساب محظور يحاول الدخول", "Banned account active", 4, "no_entry_sign", 60, 1],
    phone:    ["📱 طلب توثيق رقم عبر واتساب", "WhatsApp number check", 3, "iphone", 0, 0],
    auto:     ["✅ توثيق آلي", "Verified automatically", 2, "white_check_mark", 0, 0],
    exam:     ["⚠️ خروج من نافذة الامتحان", "Left the exam window", 3, "warning", 2, 0],
    test:     ["🔔 تنبيه تجريبي", "Test alert", 3, "bell", 0, 1]
  };
  const hex = async s => { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(s || "").toLowerCase()));
    return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("").slice(0, 24); };
  const isOwner = async em => { try { return !!em && OWNER_H.includes(await hex(em)); } catch (e) { return false; } };
  const fb = () => window.firebase && window.firebase.apps && window.firebase.apps.length ? window.firebase : null;
  const who = () => {
    try { const f = fb(); if (!f) return null; let u = f.app().auth().currentUser;
      if (!u) try { u = f.app("exam").auth().currentUser; } catch (e) {}
      return u ? {uid: u.uid, email: (u.email || "").toLowerCase(), name: u.displayName || ""} : null; } catch (e) { return null; }
  };
  const held = kind => {   // one report of a kind per page during its quiet time
    const k = KINDS[kind], key = "mhka:" + kind + ":" + location.pathname, now = Date.now();
    try { const t = +sessionStorage.getItem(key) || 0; if (now - t < Math.max(1500, (k[4] || 0) * 60000)) return true; sessionStorage.setItem(key, now); } catch (e) {}
    return false;
  };
  // one refused write may be a slip or a fault of ours; many in a row are someone trying
  const DENY_N = 5, DENY_MIN = 10;
  const burst = () => { const key = "mhka:burst", now = Date.now();
    try { const a = JSON.parse(sessionStorage.getItem(key) || "[]").filter(t => now - t < DENY_MIN * 60000); a.push(now);
      const hit = a.length >= DENY_N; sessionStorage.setItem(key, JSON.stringify(hit ? [] : a)); return hit; } catch (e) { return false; } };
  const clip = (s, n) => String(s == null ? "" : s).replace(/\s+/g, " ").trim().slice(0, n);
  let hookP = null;   // the owner's mailer URL, read once per page from config/alerts
  const hook = () => hookP || (hookP = (async () => { try { const f = fb(); if (!f || !f.firestore) return "";
    const d = await f.app().firestore().collection("config").doc("alerts").get(); const h = d.exists ? String(d.data().hook || "") : "";
    return /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(h) ? h : ""; } catch (e) { return ""; } })());

  async function send(kind, detail, opt) {
    opt = opt || {};
    const k = KINDS[kind]; if (!k) return;
    const u = who();
    if (u && kind !== "test" && await isOwner(u.email)) return;
    if (!u && !/^(req|treq|test)$/.test(kind)) return;   // anonymous visitors on public pages do not page the owner
    const out = k[5] === 1 || (k[5] === 2 && burst());   // leaves the site only for a danger
    if (!opt.force && held(kind) && !(out && k[5] === 2)) return;
    const name = clip(opt.name || (u && u.name) || (u ? u.email.split("@")[0] : "زائر / visitor"), 60);
    const page = clip(location.pathname + location.search, 120), d = clip(detail, 300);
    const when = new Date().toLocaleString("en-GB", {timeZone: "Asia/Baghdad", hour12: false});
    // 1. the private list (only for a signed-in visitor; the rules accept only these fields)
    try { const f = fb();
      if (u && f && f.firestore) f.app().firestore().collection("alerts").add({
        kind, detail: d, page, name, email: clip(u.email, 120), uid: u.uid, ua: clip(navigator.userAgent, 160), seen: false,
        at: f.firestore.FieldValue.serverTimestamp()}).catch(() => {});
    } catch (e) {}
    // 2. email and WhatsApp through the owner's mailer (text/plain + no-cors: a simple request, no CORS preflight; the reply is not read)
    if (out) try { const to = await hook();
      if (to) fetch(to, {method: "POST", mode: "no-cors", keepalive: true, headers: {"Content-Type": "text/plain;charset=utf-8"},
        body: JSON.stringify({level: kind === "test" ? "test" : "danger", kind: `${k[0]}`, subject: `${k[0]} | ${name} — بوابة الهندسة الكهربائية`, fields: {
          "النوع / Kind": `${k[0]} (${k[1]})`, "الشخص / Who": name + (u ? ` <${u.email}>` : ""), "التفاصيل / Detail": d || "—",
          "الصفحة / Page": location.origin + page, "الوقت (بغداد) / Time": when, "لوحة التنبيهات / Dashboard": DASH}})}).catch(() => {});
    } catch (e) {}
  }

  window.MHKA = {send, KINDS, isOwner};

  /* ---- watchers on every page that loads this file ---- */
  addEventListener("keydown", e => {
    const k = (e.key || "").toLowerCase();
    if (k === "printscreen" || (e.metaKey && e.shiftKey && /^[345s]$/.test(k)) || ((e.ctrlKey || e.metaKey) && k === "p"))
      send("capture", k === "printscreen" ? "Print Screen" : (k === "p" ? "Ctrl/Cmd + P" : "Win/Cmd + Shift + " + k.toUpperCase()));
    else if (k === "f12" || ((e.ctrlKey || e.metaKey) && e.shiftKey && /^[ijc]$/.test(k)) || (e.metaKey && e.altKey && /^[ij]$/.test(k)))
      send("devtools", (e.ctrlKey ? "Ctrl+" : e.metaKey ? "Cmd+" : "") + (e.shiftKey ? "Shift+" : "") + (e.key || ""));
  }, true);
  addEventListener("keyup", e => { if ((e.key || "").toLowerCase() === "printscreen") send("capture", "Print Screen"); }, true);
  addEventListener("beforeprint", () => send("capture", "print dialog"));
  // a Firestore write the rules refused: someone tried something their account may not do
  addEventListener("unhandledrejection", e => { const r = e.reason, c = r && (r.code || "");
    if (/permission-denied/.test(c)) send("deny", clip(r.message || c, 200)); });
})();
