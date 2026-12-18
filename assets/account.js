/* Student accounts for the lab pages: sign-in state in the top bar, login page,
   account page, per-experiment progress, private notes and public comments.
   Data lives in Cloud Firestore (project ee-hub-59690); see firestore.rules. */
(() => {
const CFG = {apiKey:"AIzaSyDAB8jvnaWjUvURoD-__YdEizhzx_jVDSU",authDomain:"ee-hub-59690.firebaseapp.com",projectId:"ee-hub-59690",storageBucket:"ee-hub-59690.firebasestorage.app",messagingSenderId:"363977167979",appId:"1:363977167979:web:00cfb423c93b0efcdd8d2e"};
const ADMINS = ["mhmdhmazahkut@gmail.com", "mohammad.hamzah@uowasit.edu.iq"];
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const bi = (a, e) => `<span lang="ar">${a}</span><span lang="en">${e}</span>`;
const ar = () => document.documentElement.dataset.lang !== "en";
const isAdmin = u => !!u && ADMINS.includes((u.email || "").toLowerCase());
const canWrite = u => !!u && (u.emailVerified || (u.providerData || []).some(p => p.providerId === "google.com"));
const nameOf = u => u.displayName || (u.email || "").split("@")[0];

if (!window.firebase) return;
try { firebase.app(); } catch (e) { firebase.initializeApp(CFG); }
const auth = firebase.auth(); auth.useDeviceLanguage();
const db = firebase.firestore ? firebase.firestore() : null;
const TS = () => firebase.firestore.FieldValue.serverTimestamp();

const ERR = {
  "auth/invalid-email": ["البريد الإلكتروني غير صحيح.", "That email address is not valid."],
  "auth/missing-password": ["اكتب كلمة السر.", "Type your password."],
  "auth/weak-password": ["كلمة السر قصيرة: 6 أحرف على الأقل.", "Password must be at least 6 characters."],
  "auth/email-already-in-use": ["هذا البريد مسجّل مسبقاً. استخدم «تسجيل الدخول».", "This email already has an account. Use Sign in."],
  "auth/invalid-credential": ["البريد أو كلمة السر غير صحيحة.", "Wrong email or password."],
  "auth/wrong-password": ["كلمة السر غير صحيحة.", "Wrong password."],
  "auth/user-not-found": ["لا يوجد حساب بهذا البريد.", "No account with this email."],
  "auth/too-many-requests": ["محاولات كثيرة. انتظر قليلاً ثم حاول.", "Too many attempts. Wait a little and try again."],
  "auth/popup-closed-by-user": ["أُغلقت نافذة Google قبل الإكمال.", "The Google window was closed."],
  "auth/network-request-failed": ["تحقق من اتصال الإنترنت.", "Check your internet connection."],
  "permission-denied": ["لا تملك صلاحية لهذا الإجراء. تأكد من تأكيد بريدك.", "You don't have permission. Make sure your email is verified."],
  "unavailable": ["الخدمة غير متاحة الآن. حاول بعد قليل.", "The service is unavailable right now. Try again shortly."],
};
const errMsg = x => { const m = ERR[x && x.code]; return m ? bi(m[0], m[1]) : bi("حدث خطأ: ", "Error: ") + esc(x && (x.code || x.message)); };
const nextUrl = () => { const n = new URLSearchParams(location.search).get("next"); return n && n.startsWith("/") && !n.startsWith("//") ? n : "/account.html"; };
const loginHref = () => "/login.html?next=" + encodeURIComponent(location.pathname + location.hash);

/* ---------- top bar ---------- */
const acc = $("acc");
const drawBar = u => {
  if (!acc) return;
  acc.innerHTML = u
    ? `<a href="/account.html" class="accb">👤 ${esc(nameOf(u))}</a>`
    : `<a href="${loginHref()}" class="accb">${bi("دخول / اشتراك", "Sign in / Join")}</a>`;
};

/* ---------- login page ---------- */
function loginPage() {
  const r = $("login-root"); if (!r) return;
  let mode = new URLSearchParams(location.search).get("mode") === "up" ? "up" : "in";
  const say = (h, ok) => { const m = $("lmsg"); m.innerHTML = h || ""; m.style.color = ok ? "var(--pet)" : "var(--cu)"; };
  const setMode = m => { mode = m; $("lt-in").className = "tbtn" + (m === "in" ? "" : " ghost"); $("lt-up").className = "tbtn" + (m === "up" ? "" : " ghost");
    $("lnmw").hidden = m !== "up"; $("lfg").hidden = m !== "in"; $("lpw").autocomplete = m === "up" ? "new-password" : "current-password";
    $("lsub").innerHTML = m === "up" ? bi("إنشاء الحساب", "Create account") : bi("دخول", "Sign in"); say(""); };
  $("lt-in").onclick = () => setMode("in"); $("lt-up").onclick = () => setMode("up"); setMode(mode);
  $("lf").addEventListener("submit", async e => {
    e.preventDefault(); const em = $("lem").value.trim(), pw = $("lpw").value; say(bi("جارٍ التنفيذ…", "Working…"), true);
    try {
      if (mode === "up") {
        const c = await auth.createUserWithEmailAndPassword(em, pw); const nm = $("lnm").value.trim();
        if (nm) await c.user.updateProfile({displayName: nm});
        await c.user.sendEmailVerification({url: location.origin + "/account.html"});
        say(bi("تم إنشاء حسابك. أرسلنا رسالة تأكيد إلى بريدك؛ افتحها واضغط الرابط لتتمكن من التعليق.", "Account created. We sent a confirmation email; open it and tap the link so you can comment."), true);
        setTimeout(() => location.href = nextUrl(), 2500);
      } else { await auth.signInWithEmailAndPassword(em, pw); location.href = nextUrl(); }
    } catch (x) { say(errMsg(x)); }
  });
  $("lfg").onclick = async () => { const em = $("lem").value.trim();
    if (!em) { say(bi("اكتب بريدك أولاً ثم اضغط «نسيت كلمة السر».", "Type your email first.")); return; }
    try { await auth.sendPasswordResetEmail(em); say(bi("أرسلنا رابط إعادة تعيين كلمة السر إلى بريدك.", "We sent a password reset link."), true); } catch (x) { say(errMsg(x)); } };
  $("lgg").onclick = async () => { const p = new firebase.auth.GoogleAuthProvider();
    try { await auth.signInWithPopup(p); location.href = nextUrl(); }
    catch (x) { if (x && x.code === "auth/popup-blocked") { try { await auth.signInWithRedirect(p); } catch (y) { say(errMsg(y)); } } else say(errMsg(x)); } };
  auth.onAuthStateChanged(u => { $("lsigned").hidden = !u; $("lform").hidden = !!u; if (u) $("lwho").textContent = nameOf(u) + " · " + (u.email || ""); });
  $("lout").onclick = () => auth.signOut();
}

/* ---------- lab page: progress, notes, comments ---------- */
function labPage() {
  const box = $("me-lab"); if (!box) return;
  const lab = box.dataset.lab, items = [...document.querySelectorAll(".ex li[data-k]")];
  let user = null, done = {}, saveT = null, unsub = null;
  const progRef = () => db.collection("users").doc(user.uid).collection("progress").doc(lab);
  const noteRef = () => db.collection("users").doc(user.uid).collection("notes").doc(lab);

  items.forEach(li => { const c = document.createElement("label"); c.className = "dn";
    c.innerHTML = `<input type="checkbox"> ${bi("أنجزت", "Done")}`; li.appendChild(c);
    c.querySelector("input").addEventListener("change", async e => {
      if (!user) { e.target.checked = false; location.href = loginHref(); return; }
      done[li.dataset.k] = e.target.checked; if (!e.target.checked) delete done[li.dataset.k]; bar();
      try { await progRef().set({done, total: items.length, updated: TS()}, {mergeFields: ["done", "total", "updated"]}); } catch (x) { $("pmsg").innerHTML = errMsg(x); } }); });
  const bar = () => { const n = Object.keys(done).length, t = items.length; if (!t) return;
    $("pbar").style.width = (100 * n / t) + "%"; $("ptxt").innerHTML = bi(`أنجزت ${n} من ${t} تجربة`, `${n} of ${t} experiments done`);
    items.forEach(li => { const i = li.querySelector(".dn input"); i.checked = !!done[li.dataset.k]; li.classList.toggle("isdone", i.checked); }); };

  const note = $("note");
  note.addEventListener("input", () => { if (!user) return; $("nst").innerHTML = bi("جارٍ الحفظ…", "Saving…"); clearTimeout(saveT);
    saveT = setTimeout(async () => { try { await noteRef().set({text: note.value.slice(0, 5000), lab, title: document.querySelector("h1 [lang=ar]").textContent, updated: TS()});
      $("nst").innerHTML = bi("حُفظت ✓", "Saved ✓"); } catch (x) { $("nst").innerHTML = errMsg(x); } }, 800); });

  // comments
  const list = $("cmlist"), form = $("cmf");
  const fmtT = t => t ? new Intl.DateTimeFormat(ar() ? "ar-IQ" : "en-GB", {dateStyle: "medium", timeStyle: "short"}).format(t.toDate()) : "…";
  const render = docs => {
    if (!docs.length) { list.innerHTML = `<p class="note">${bi("لا توجد تعليقات بعد. كن أول من يسأل أو يعلّق.", "No comments yet. Be the first to ask or comment.")}</p>`; return; }
    list.innerHTML = docs.map(d => { const c = d.data(), mine = user && (c.uid === user.uid || isAdmin(user));
      return `<article class="cm"><div class="cmh"><span class="cav">${esc((c.name || "?")[0].toUpperCase())}</span><b>${esc(c.name)}</b>${c.admin ? `<span class="chip" style="font-size:12px">${bi("المُعِدّ", "Author")}</span>` : ""}<time>${fmtT(c.created)}</time>${mine ? `<button type="button" class="cmdel" data-id="${d.id}">${bi("حذف", "Delete")}</button>` : ""}</div><p>${esc(c.text).replace(/\n/g, "<br>")}</p></article>`; }).join("");
  };
  const listen = () => { if (unsub) unsub();
    unsub = db.collection("comments").where("lab", "==", lab).limit(200).onSnapshot(s => {
      const docs = s.docs.slice().sort((a, b) => ((a.data().created?.toMillis?.() ?? 9e15) - (b.data().created?.toMillis?.() ?? 9e15)));
      render(docs); $("cmn").textContent = docs.length; }, x => { list.innerHTML = `<p class="note">${errMsg(x)}</p>`; }); };
  list.addEventListener("click", async e => { const b = e.target.closest(".cmdel"); if (!b) return;
    if (!confirm(ar() ? "حذف هذا التعليق؟" : "Delete this comment?")) return;
    try { await db.collection("comments").doc(b.dataset.id).delete(); } catch (x) { alert(x.code || x.message); } });
  form.addEventListener("submit", async e => { e.preventDefault(); const t = $("cmt").value.trim(); if (!t || !user) return;
    $("cmsend").disabled = true;
    try { await db.collection("comments").add({lab, uid: user.uid, name: nameOf(user).slice(0, 60), text: t.slice(0, 2000), admin: isAdmin(user), created: TS()});
      $("cmt").value = ""; $("cmmsg").innerHTML = ""; } catch (x) { $("cmmsg").innerHTML = errMsg(x); }
    $("cmsend").disabled = false; });
  $("cmverify").onclick = async () => { try { await user.sendEmailVerification({url: location.href}); $("cmmsg").innerHTML = bi("أرسلنا رسالة التأكيد. بعد الضغط على الرابط حدّث هذه الصفحة.", "Confirmation email sent. After tapping the link, reload this page."); } catch (x) { $("cmmsg").innerHTML = errMsg(x); } };

  if (db) listen();
  auth.onAuthStateChanged(async u => {
    user = u; $("me-out").hidden = !!u; $("me-in").hidden = !u; done = {}; note.value = "";
    form.hidden = !canWrite(u); $("cmlogin").hidden = !!u; $("cmunv").hidden = !u || canWrite(u);
    document.querySelectorAll(".dn").forEach(d => d.hidden = !u);
    if (db) listen();
    if (!u || !db) { bar(); return; }
    try { const [p, n] = await Promise.all([progRef().get(), noteRef().get()]);
      done = (p.exists && p.data().done) || {}; note.value = (n.exists && n.data().text) || ""; } catch (x) { $("pmsg").innerHTML = errMsg(x); }
    bar(); });
  document.querySelectorAll("a.tologin").forEach(a => a.href = loginHref());
  let best = null;
  document.addEventListener("quizdone", async e => {
    const {ok, n} = e.detail, m = $("qzsave"); if (!m) return;
    if (!user) { m.innerHTML = bi("سجّل دخولك لتُحفظ نتيجتك. ", "Sign in to save your score. ") + `<a href="${loginHref()}" style="color:var(--cu)">${bi("دخول", "Sign in")}</a>`; return; }
    try { const p = await progRef().get(); best = (p.exists && p.data().quiz && p.data().quiz.best) || 0;
      const q = {best: Math.max(best, ok), last: ok, n, at: TS()};
      await progRef().set({quiz: q}, {mergeFields: ["quiz"]});
      m.innerHTML = ok > best ? bi(`أحسنت! أفضل نتيجة جديدة لك: ${ok} من ${n} ✓ حُفظت`, `New best: ${ok} of ${n} ✓ saved`) : bi(`حُفظت. أفضل نتيجة لك: ${best} من ${n}`, `Saved. Your best: ${best} of ${n}`);
    } catch (x) { m.innerHTML = errMsg(x); } });
}

/* ---------- account page ---------- */
function accountPage() {
  const r = $("acct-root"); if (!r) return;
  const LABS = window.LABS || [];
  auth.onAuthStateChanged(async u => {
    $("a-out").hidden = !!u; $("a-in").hidden = !u; if (!u) return;
    $("a-name").textContent = nameOf(u); $("a-mail").textContent = u.email || "";
    $("a-ver").innerHTML = canWrite(u) ? `<span class="chip">${bi("البريد مؤكَّد ✓", "Email verified ✓")}</span>`
      : `<span class="chip" style="color:var(--mute);border-color:var(--line)">${bi("البريد غير مؤكَّد", "Email not verified")}</span> <button class="tbtn ghost" type="button" id="a-send">${bi("أرسل رسالة التأكيد", "Send confirmation email")}</button>`;
    const s = $("a-send"); if (s) s.onclick = async () => { try { await u.sendEmailVerification({url: location.href}); s.outerHTML = `<span class="note">${bi("أُرسلت. افتح بريدك.", "Sent. Check your inbox.")}</span>`; } catch (x) { s.insertAdjacentHTML("afterend", errMsg(x)); } };
    if (!db) return;
    try {
      const [ps, ns] = await Promise.all([db.collection("users").doc(u.uid).collection("progress").get(), db.collection("users").doc(u.uid).collection("notes").get()]);
      const P = {}, QZ = {}; ps.forEach(d => { P[d.id] = Object.keys(d.data().done || {}).length; if (d.data().quiz) QZ[d.id] = d.data().quiz; });
      const withX = LABS.filter(l => l.n > 0);
      const tot = withX.reduce((a, l) => a + l.n, 0), got = withX.reduce((a, l) => a + Math.min(P[l.id] || 0, l.n), 0);
      $("a-sum").innerHTML = bi(`أنجزت ${got} من ${tot} تجربة في كل المختبرات`, `${got} of ${tot} experiments done across all labs`);
      $("a-prog").innerHTML = withX.map(l => { const n = Math.min(P[l.id] || 0, l.n), pc = Math.round(100 * n / l.n);
        const qz = QZ[l.id] ? ` <span class="chip" style="font-size:12px">${bi("الاختبار", "Quiz")} ${QZ[l.id].best}/${QZ[l.id].n}</span>` : "";
        return `<a class="pr" href="/labs/${l.id}.html"><span>${bi(esc(l.ar), esc(l.en))}${qz}</span><span class="prb"><i style="width:${pc}%"></i></span><b>${n}/${l.n}</b></a>`; }).join("");
      const notes = []; ns.forEach(d => { const t = (d.data().text || "").trim(); if (t) notes.push([d.id, t]); });
      $("a-notes").innerHTML = notes.length ? notes.map(([id, t]) => { const l = LABS.find(x => x.id === id) || {ar: id, en: id};
        return `<div class="card" style="margin-bottom:10px"><a href="/labs/${id}.html#mynotes" style="font-weight:700;color:var(--cu);text-decoration:none">${bi(esc(l.ar), esc(l.en))}</a><p style="margin:6px 0 0;white-space:pre-wrap">${esc(t.slice(0, 600))}${t.length > 600 ? "…" : ""}</p></div>`; }).join("")
        : `<p class="note">${bi("لم تكتب ملاحظات بعد. افتح أي مختبر واكتب ملاحظاتك في قسم «ملاحظاتي».", "No notes yet. Open any lab and write in “My notes”.")}</p>`;
    } catch (x) { $("a-sum").innerHTML = errMsg(x); }
  });
  $("a-signout").onclick = async () => { await auth.signOut(); location.href = "/"; };
}

/* ---------- quiz hub: best score per lab ---------- */
function hubPage() {
  const tags = [...document.querySelectorAll(".qzb[data-qz]")]; if (!tags.length || !db) return;
  auth.onAuthStateChanged(async u => {
    tags.forEach(t => t.hidden = true); if (!u) return;
    try { const ps = await db.collection("users").doc(u.uid).collection("progress").get();
      ps.forEach(d => { const q = d.data().quiz, t = document.querySelector(`.qzb[data-qz="${d.id}"]`);
        if (q && t) { t.innerHTML = bi(`أفضل نتيجة ${q.best}/${q.n}`, `Best ${q.best}/${q.n}`); t.hidden = false; } }); } catch (x) {}
  });
}

auth.onAuthStateChanged(drawBar); drawBar(null);
loginPage(); labPage(); accountPage(); hubPage();
})();
