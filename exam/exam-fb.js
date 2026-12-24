// Firebase for the lab exams.
// Two projects are open side by side on /exam/ pages:
//   [DEFAULT] = the portal (ee-hub-59690): the account the student already uses in the app, read only for who they are;
//   "exam"    = the exam project (exam-test2026): exams, answers and marks, reached through window.EXA.
// The student signs in to the exam project with the SAME email as the app, and that email must be on the
// teacher's approved list (approved/{email}); the security rules check both.
(() => {
  const SITE = {apiKey: "AIzaSyDAB8jvnaWjUvURoD-__YdEizhzx_jVDSU", authDomain: "ee-hub-59690.firebaseapp.com", projectId: "ee-hub-59690", storageBucket: "ee-hub-59690.firebasestorage.app", messagingSenderId: "363977167979", appId: "1:363977167979:web:00cfb423c93b0efcdd8d2e"};
  const EXAMCFG = {apiKey: "AIzaSyC3b99ygVIeJUlly9amj1MCodZhj5eA4iA", authDomain: "exam-test2026.firebaseapp.com", projectId: "exam-test2026", storageBucket: "exam-test2026.firebasestorage.app", messagingSenderId: "150655928165", appId: "1:150655928165:web:cfb84e17d973b42aac038c"};
  if (typeof firebase === "undefined") return;
  try { firebase.app(); } catch (e) { firebase.initializeApp(SITE); }
  let ea; try { ea = firebase.app("exam"); } catch (e) { ea = firebase.initializeApp(EXAMCFG, "exam"); }
  window.EXA = ea;
  // Whole lists (people, approvals…) that the dashboards ask for again and again: kept for this tab for some minutes, because every
  // document read counts against the free daily quota. Any write to a list, a batch, a transaction or «تحديث» drops the copy.
  (() => { const F = firebase.firestore, C = F && F.CollectionReference && F.CollectionReference.prototype; if (!C || C.__kept) return; C.__kept = 1;
    const MIN = {profiles: 10, approved: 10, teachers: 10, teacherDir: 10, blocked: 10, coordinators: 10, heads: 10, subjects: 10, staff: 10, subs: 10, users: 9, labtime: 9, phones: 9}, raw = C.get, mem = {};
    const K = c => { let u = ""; try { u = (c.firestore.app.auth().currentUser || {}).uid || ""; } catch (e) {} return u && `mhk-list:${c.firestore.app.name}:${u}:${c.path}`; };
    const drop = m => { Object.keys(mem).forEach(k => m(k) && delete mem[k]); try { Object.keys(sessionStorage).forEach(k => k.startsWith("mhk-list:") && m(k) && sessionStorage.removeItem(k)); } catch (e) {} };
    const enc = v => v && v.toMillis ? {__ts: [v.seconds, v.nanoseconds]} : Array.isArray(v) ? v.map(enc) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([a, b]) => [a, enc(b)])) : v;
    const dec = v => v && v.__ts ? new F.Timestamp(v.__ts[0], v.__ts[1]) : Array.isArray(v) ? v.map(dec) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([a, b]) => [a, dec(b)])) : v;
    const snap = (c, L) => { const docs = L.map(([id, x]) => ({id, exists: true, ref: c.doc(id), data: () => dec(x), get: f => dec(x)[f]})); return {docs, size: docs.length, empty: !docs.length, forEach: f => docs.forEach(f), metadata: {fromCache: true}}; };
    C.get = function (o) { const m = MIN[this.path], k = m && !(o && o.source) && K(this); if (!k) return raw.apply(this, arguments);
      if (mem[k] && Date.now() - mem[k].t < m * 6e4) return mem[k].p;
      try { const s = JSON.parse(sessionStorage.getItem(k) || "null"); if (s && Date.now() - s.t < m * 6e4) { const p = Promise.resolve(snap(this, s.L)); mem[k] = {t: s.t, p}; return p; } } catch (e) {}
      const t = Date.now(), p = (window.MHKDB && MHKDB.sync ? MHKDB.sync(this, raw) : raw.call(this)).then(q => { if (q.metadata && q.metadata.fromCache) { delete mem[k]; return q; }
        const L = q.docs.map(d => [d.id, enc(d.data())]), put = l => sessionStorage.setItem(k, JSON.stringify({t, L: l}));
        if (mem[k] && mem[k].p === p) try { put(L); } catch (e) { try { put(L.map(([i, x]) => [i, {...x, photo: ""}])); } catch (x) {} }
        return q; });
      mem[k] = {t, p}; p.catch(() => { delete mem[k]; }); return p; };
    const col = r => { const n = r.parent && r.parent.path; if (MIN[n]) drop(k => k.endsWith(":" + n)); };
    ["set", "update", "delete"].forEach(n => { const D = F.DocumentReference.prototype, f = D[n]; D[n] = function () { col(this); const p = f.apply(this, arguments); p.then(() => col(this), () => {}); return p; }; });
    const add = C.add; C.add = function () { const n = this.path; return add.apply(this, arguments).then(x => { if (MIN[n]) drop(k => k.endsWith(":" + n)); return x; }); };
    const W = F.WriteBatch && F.WriteBatch.prototype; if (W) { const f = W.commit; W.commit = function () { return f.apply(this, arguments).then(x => { drop(() => true); return x; }); }; }
    const T = F.Firestore && F.Firestore.prototype; if (T && T.runTransaction) { const f = T.runTransaction; T.runTransaction = function () { return f.apply(this, arguments).then(x => { drop(() => true); return x; }); }; }
    document.addEventListener("click", e => { if (e.target.closest && e.target.closest("#us-load,[data-refresh]")) drop(() => true); }, true);
    ea.auth().onAuthStateChanged(u => { if (!u) drop(() => true); });
  })();
  // Sensitive exam documents use the session cache; student submission drafts are explicitly scoped to UID.
  const X = window.EXAM, bi = X.bi, esc = X.esc;
  const auth = ea.auth(), siteAuth = firebase.app().auth();
  const usePersistence = () => { let trusted=false; try{trusted=localStorage.getItem("mhk-trusted-device")==="1"}catch(_){} return auth.setPersistence(trusted?firebase.auth.Auth.Persistence.LOCAL:firebase.auth.Auth.Persistence.SESSION); };
  const low = s => (s || "").trim().toLowerCase();
  (() => { if (window.MHKHelp || document.querySelector('script[src^="/assets/helper.js"]')) return; const s = document.createElement("script"); s.src = "/assets/helper.js?v=9fc2dc11"; s.async = true; document.head.appendChild(s); })();
  const HELP = c => { (window.MHKHQ = window.MHKHQ || []).push([c]); };
  // the portal's sign-in opens and confirms this one by itself (assets/link.js)
  const LINK = new Promise(res => { if (window.MHKLink) return res(window.MHKLink); const s = document.createElement("script"); s.src = "/assets/link.js?v=5d444c13"; s.onload = () => res(window.MHKLink || null); s.onerror = () => res(null); setTimeout(() => res(window.MHKLink || null), 5000); document.head.appendChild(s); });
  X.linked = async () => { const L = await LINK; return !!L && await L.ensure(); };
  const isGoogle = u => (u.providerData || []).some(p => p.providerId === "google.com");

  // the app account (portal), once Firebase has read it from this device
  X.siteUser = new Promise(res => { const off = siteAuth.onAuthStateChanged(u => { off(); res(u); }, () => res(null)); });
  const loginHref = () => "/login.html?next=" + encodeURIComponent(location.pathname + location.hash);

  // the exam sign-in must always be the same person as the app account on this device: when someone else
  // signs in to the app (or signs out of it), an exam sign-in left over from before is signed out, so the
  // new account never sees the previous one's role, dashboard or marks
  let siteNow, siteKnown = false, examNow, examKnown = false;
  const sync = () => { if (!siteKnown || !examKnown || !examNow) return;
    if (!siteNow || low(siteNow.email) !== low(examNow.email)) auth.signOut().catch(() => {}); };
  siteAuth.onAuthStateChanged(u => { siteNow = u; siteKnown = true; sync(); });
  auth.onAuthStateChanged(u => { examNow = u; examKnown = true; sync(); });

  // is this exam account allowed to sit exams? same email as the app, verified, and on the teacher's list
  X.examGate = async u => {
    if (!u) return {ok: false, why: "out"};
    const su = await X.siteUser;
    if (!su || low(su.email) !== low(u.email)) return su ? {ok: false, why: "mismatch", site: su.email} : {ok: false, why: "nosite"};
    if (X.isAdmin(u)) return {ok: true};
    try { const bl = await ea.firestore().collection("blocked").doc(low(u.email)).get(); if (bl.exists) return {ok: false, why: "blocked"}; } catch (e) {}
    if (!su) return {ok: false, why: "nosite"};
    if (low(su.email) !== low(u.email)) return {ok: false, why: "mismatch", site: su.email};
    if (!u.emailVerified && !isGoogle(u) && !(await X.linked())) return {ok: false, why: "verify"};
    try { const d = await ea.firestore().collection("approved").doc(low(u.email)).get(); if (!d.exists) return {ok: false, why: "notapproved"}; }
    catch (e) { return {ok: false, why: "notapproved"}; }
    HELP("ok:exam"); return {ok: true};
  };
  X.gateMsg = g => (HELP("gate:" + g.why), {
    blocked: bi("هذا الحساب محظور من قِبل مطور الموقع.", "This account has been banned by the site developer."),
    nosite: bi(`سجّل الدخول في التطبيق أولاً، ثم ارجع إلى هنا. <a class="btn" href="${loginHref()}">دخول التطبيق</a>`, `Sign in to the app first, then come back. <a class="btn" href="${loginHref()}">App sign-in</a>`),
    mismatch: bi(`يجب الدخول إلى الامتحانات بنفس بريدك في التطبيق: <b dir="ltr">${esc(g.site || "")}</b>`, `Use the same email as in the app: <b dir="ltr">${esc(g.site || "")}</b>`),
    verify: bi("بقي تأكيد بريدك مرة واحدة فقط، للبوابة والامتحانات معاً. افتح أحدث رسالة تأكيد في بريدك (وانظر في غير المرغوب) واضغط الرابط، ثم أعد تحميل هذه الصفحة. <button class=\"btn ghost\" type=\"button\" data-resend>أعد الإرسال</button>", "Confirm your email once, for both the portal and the exams. Tap the link in the newest confirmation email (check Spam), then reload this page. <button class=\"btn ghost\" type=\"button\" data-resend>Send again</button>"),
    notapproved: bi(`حسابك ليس حساب طالب موثّق بعد. اطلب التوثيق من صفحة ملفي (الجامعة والقسم والمرحلة)، ثم انتظر الموافقة. <a class="btn" href="/exam/me.html">👤 ملفي</a>`, `You are not an approved student yet. Request it from your profile page. <a class="btn" href="/exam/me.html">👤 My profile</a>`)
  })[g.why] || "";

  const errMsg = e => {
    const c = (e && e.code) || ""; if (c) HELP("err:" + c);
    const m = {
      "auth/invalid-email": ["البريد غير صحيح.", "Invalid email."],
      "auth/invalid-credential": ["البريد أو كلمة السر غير صحيحة.", "Wrong email or password."],
      "auth/wrong-password": ["كلمة السر غير صحيحة.", "Wrong password."],
      "auth/user-not-found": ["لا يوجد حساب امتحانات بهذا البريد. اضغط «أول مرة».", "No exam account with this email. Press First time."],
      "auth/email-already-in-use": ["لديك حساب امتحانات بهذا البريد. اضغط «دخول».", "You already have an exam account. Press Sign in."],
      "auth/weak-password": ["كلمة السر قصيرة: 6 أحرف على الأقل.", "Password too short: at least 6 characters."],
      "auth/network-request-failed": ["لا يوجد اتصال بالإنترنت.", "No internet connection."],
      "auth/popup-closed-by-user": ["أُغلقت نافذة Google قبل الإكمال.", "The Google window was closed."],
      "auth/too-many-requests": ["محاولات كثيرة. انتظر قليلاً.", "Too many attempts. Wait a little."]
    }[c];
    return m ? bi(m[0], m[1]) : bi("تعذّر تسجيل الدخول: ", "Sign-in failed: ") + esc(c || String(e));
  };

  // sign-in box for the exam account, locked to the app's email
  X.authBox = async (el, note) => {
    if (!el) return;
    const su = await X.siteUser;
    if (!su) { el.innerHTML = `<div class="card"><p class="msg err" style="margin:0">${X.gateMsg({why: "nosite"})}</p></div>`; return; }
    // already signed in to the portal: no second password. The form below shows only when the accounts could not be joined
    el.innerHTML = `<div class="card"><p class="msg" style="margin:0">⏳ ${bi("جارٍ فتح حسابك في نظام الامتحانات تلقائياً…", "Opening your exam account automatically…")}</p></div>`;
    if (await X.linked() || auth.currentUser) { if (el.querySelector(".msg") && !el.querySelector("input")) el.innerHTML = ""; return; }
    if (!su.emailVerified && !isGoogle(su) && (await LINK) && await (await LINK).on()) { el.innerHTML = `<div class="card"><p class="msg err" style="margin:0">${X.gateMsg({why: "verify"})}</p></div>`; return; }
    const em = su.email || "", g = isGoogle(su);
    el.innerHTML = `<div class="card" style="text-align:start">
      ${note ? `<p class="lead" style="margin-top:0">${note}</p>` : ""}
      <p>${bi("حسابك في التطبيق:", "Your app account:")} <b dir="ltr">${esc(em)}</b></p>
      ${g ? `<button class="btn blue" type="button" data-a="g" style="width:100%">G&nbsp; ${bi("الدخول بحساب Google نفسه", "Sign in with the same Google account")}</button>`
          : `<p class="lead" style="margin:6px 0">${bi("اكتب كلمة السر نفسها التي سجّلت بها في التطبيق.", "Type the same password you use in the app.")}</p>
      <div class="row"><label>${bi("كلمة السر", "Password")}<input type="password" data-a="pw" dir="ltr" autocomplete="current-password"></label></div>
      <div class="row" style="margin-top:8px"><button class="btn" type="button" data-a="in">${bi("دخول", "Sign in")}</button>
      <button class="btn ghost" type="button" data-a="fp">${bi("نسيت كلمة السر", "Forgot password")}</button></div>`}
      <p class="msg err" data-a="m" hidden></p></div>`;
    const q = a => el.querySelector(`[data-a="${a}"]`), say = (h, ok) => { const m = q("m"); m.hidden = false; m.className = ok ? "msg ok" : "msg err"; m.innerHTML = h; };
    const back = location.origin + location.pathname + location.hash;
    if (g) q("g").onclick = async () => { const p = new firebase.auth.GoogleAuthProvider(); p.setCustomParameters({login_hint: em});
      try { await usePersistence(); const r = await auth.signInWithPopup(p); if (low(r.user.email) !== low(em)) { await auth.signOut(); say(X.gateMsg({why: "mismatch", site: em})); } }
      catch (e) { if (e && (e.code === "auth/popup-blocked" || e.code === "auth/operation-not-supported-in-this-environment")) { try { await auth.signInWithRedirect(p); } catch (y) { say(errMsg(y)); } } else say(errMsg(e)); } };
    if (!g) {
      // one button: sign in, or make the exam account the first time (same email, same password as the app)
      q("in").onclick = async () => { const pw = q("pw").value;
        try { await usePersistence(); await auth.signInWithEmailAndPassword(em, pw); }
        catch (e) { if (!/invalid-credential|user-not-found|invalid-login/.test((e && e.code) || "")) return say(errMsg(e));
          try { const c = await auth.createUserWithEmailAndPassword(em, pw); await c.user.sendEmailVerification({url: back}); }
          catch (x) { say(x && x.code === "auth/email-already-in-use" ? bi("كلمة السر غير صحيحة. اكتب كلمة سر حسابك في التطبيق، أو اضغط «نسيت كلمة السر».", "Wrong password. Use your app password, or press “Forgot password”.") : errMsg(x)); } } };
      q("fp").onclick = async () => { try { await auth.sendPasswordResetEmail(em); say(bi("أُرسل رابط تغيير كلمة السر إلى بريدك.", "A reset link was sent to your email."), true); } catch (e) { say(errMsg(e)); } };
    }
  };
  // after sign-in: a wrong email is signed straight out; unverified gets the resend button
  auth.onAuthStateChanged(async u => {
    if (!u || X.isAdmin(u)) return;
    const su = await X.siteUser;
    if (su && low(su.email) !== low(u.email)) { await auth.signOut(); alert((document.documentElement.dataset.lang === "en" ? "Use the same email as in the app: " : "ادخل بنفس بريدك في التطبيق: ") + su.email); }
  });
  // the link is the portal's when the accounts are joined; the exam project's own only while that service is not set up
  document.addEventListener("click", async e => { if (!e.target.closest("[data-resend]")) return;
    const L = await LINK, su = siteAuth.currentUser, u = L && await L.on() && su && !su.emailVerified ? su : auth.currentUser || su; if (!u) return;
    u.sendEmailVerification({url: location.href}).then(() => alert("✓")).catch(x => alert(x.code || x)); });

  // "signed in as … · sign out" line at the top of the page
  const bar = document.createElement("div");
  bar.id = "ex-acct"; bar.style.cssText = "max-width:900px;margin:6px auto 0;padding:0 16px;font-size:.85rem;opacity:.85;text-align:end";
  (document.querySelector("main") || document.body).prepend(bar);
  const ROLES = {own: ["المطور", "Developer", "#7a2fb8"], crd: ["مقرر القسم", "Coordinator", "#9a5b00"], head: ["رئيس القسم", "Head of department", "#7a3b12"], tch: ["أستاذ موثّق", "Verified teacher", "#1f57c8"], stu: ["طالب موثّق", "Verified student", "#1f7a5a"], pst: ["طالب · قيد الموافقة", "Student · pending", "#8a6d1f"],
    ptc: ["تدريسي · قيد الموافقة", "Staff · pending", "#8a6d1f"], ban: ["محظور", "Banned", "#b3261e"], sub: ["مستخدم", "User", "#5f6b73"]};
  const VCHECK = '<svg viewBox="0 0 24 24" width="1.05em" height="1.05em" aria-label="verified" style="vertical-align:-.16em;margin-inline-end:3px"><path fill="#1d9bf0" d="M22.25 12c0-1.43-.88-2.67-2.19-3.34.46-1.39.2-2.9-.81-3.91s-2.52-1.27-3.91-.81c-.66-1.31-1.91-2.19-3.34-2.19s-2.67.88-3.33 2.19c-1.4-.46-2.91-.2-3.92.81s-1.26 2.52-.8 3.91C2.63 9.33 1.75 10.57 1.75 12s.88 2.67 2.19 3.34c-.46 1.39-.2 2.9.81 3.91s2.52 1.26 3.91.81c.66 1.31 1.91 2.19 3.34 2.19s2.68-.88 3.34-2.19c1.39.46 2.9.2 3.91-.81s1.27-2.52.81-3.91c1.31-.67 2.19-1.91 2.19-3.34z"/><path fill="#fff" d="M10.54 16.2 6.8 12.46l1.41-1.41 2.26 2.26 4.83-5.3 1.48 1.35z"/></svg>';
  const crdLv = em => { try { return +localStorage.getItem("mhk-crd:" + String(em || "").toLowerCase()) || 0; } catch (e) { return 0; } };   // the coordinator's level, kept by assets/bell.js
  const badge = (r, em) => { if (r === "tch" && crdLv(em)) r = "crd"; else if (r === "tch") try { if (JSON.parse(localStorage.getItem("mhk-post:" + String(em || "").toLowerCase()) || "{}").k === "head") r = "head"; } catch (e) {} if (!r || r === "sub") return ""; const x = ROLES[r]; return (/^(own|head|crd|tch|stu)$/.test(r) ? VCHECK : "") + `<span class="rbadge" style="display:inline-block;padding:1px 8px;border-radius:999px;font-size:.85em;font-weight:700;color:#fff;background:${x[2]}">${bi(x[0], x[1])}</span>`; };
  X.roleOf = async u => {
    const em = low(u.email); if (X.ADMINS.includes(em)) return "own";
    const d = ea.firestore(), g = c => d.collection(c).doc(em).get().then(x => x.exists ? x.data() : null);   // no connection: throws, the saved role stays
    const [bl, tc, ap, sr, tr] = await Promise.all([g("blocked"), g("teachers"), g("approved"), g("studentRequests"), g("teacherRequests")]);
    return bl ? "ban" : tc ? "tch" : ap ? "stu" : (tr && tr.status === "pending") ? "ptc" : (sr && sr.status === "pending") ? "pst" : "sub";
  };
  auth.onAuthStateChanged(u => {
    let cached = "sub"; try { if (u) cached = localStorage.getItem("mhk-role:" + low(u.email)) || "sub"; } catch (e) {}
    bar.innerHTML = u ? `<a href="/account.html">👤 ${bi("صفحتي", "My page")}</a> <span id="ex-role">${badge(cached, u.email)}</span> · ${bi("حساب الامتحانات:", "Exam account:")} <b dir="ltr">${esc(u.email || u.uid.slice(0, 8))}</b> · <a href="#" id="ex-out">${bi("خروج", "Sign out")}</a>` : "";
    if (u) X.roleOf(u).then(r => { try { localStorage.setItem("mhk-role:" + low(u.email), r); } catch (e) {} const s = document.getElementById("ex-role"); if (s) s.innerHTML = badge(r, u.email); }).catch(() => {});
    const o = document.getElementById("ex-out"); if (o) o.onclick = e => { e.preventDefault(); auth.signOut().then(() => location.reload()); };
  });
})();
