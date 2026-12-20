// Firebase for the lab exams: its own project (exam-test2026), separate from the portal's accounts.
// Loaded on /exam/ pages instead of /assets/account.js, so firebase.auth() and firebase.firestore() here
// always mean the exam project.
(() => {
  const CFG = {apiKey: "AIzaSyC3b99ygVIeJUlly9amj1MCodZhj5eA4iA", authDomain: "exam-test2026.firebaseapp.com", projectId: "exam-test2026", storageBucket: "exam-test2026.firebasestorage.app", messagingSenderId: "150655928165", appId: "1:150655928165:web:cfb84e17d973b42aac038c"};
  if (typeof firebase === "undefined") return;
  try { firebase.app(); } catch (e) { firebase.initializeApp(CFG); }
  try { firebase.firestore().enablePersistence({synchronizeTabs: true}).catch(() => {}); } catch (e) {}
  const X = window.EXAM, bi = X.bi, esc = X.esc, ar = () => document.documentElement.dataset.lang !== "en";
  const auth = firebase.auth();

  const errMsg = e => {
    const c = (e && e.code) || "";
    const m = {
      "auth/invalid-email": ["البريد غير صحيح.", "Invalid email."],
      "auth/invalid-credential": ["البريد أو كلمة السر غير صحيحة.", "Wrong email or password."],
      "auth/wrong-password": ["كلمة السر غير صحيحة.", "Wrong password."],
      "auth/user-not-found": ["لا يوجد حساب بهذا البريد. اضغط «حساب جديد».", "No account with this email. Press New account."],
      "auth/email-already-in-use": ["هذا البريد مسجّل مسبقاً. اضغط «دخول».", "This email already has an account. Press Sign in."],
      "auth/weak-password": ["كلمة السر قصيرة: 6 أحرف على الأقل.", "Password too short: at least 6 characters."],
      "auth/network-request-failed": ["لا يوجد اتصال بالإنترنت.", "No internet connection."],
      "auth/popup-closed-by-user": ["أُغلقت نافذة Google قبل الإكمال.", "The Google window was closed."],
      "auth/too-many-requests": ["محاولات كثيرة. انتظر قليلاً.", "Too many attempts. Wait a little."]
    }[c];
    return m ? bi(m[0], m[1]) : bi("تعذّر تسجيل الدخول: ", "Sign-in failed: ") + esc(c || String(e));
  };

  // a sign-in box (Google, or email + password) for the exam account
  X.authBox = (el, note) => {
    if (!el) return;
    el.innerHTML = `<div class="card" style="text-align:start">
      ${note ? `<p class="lead" style="margin-top:0">${note}</p>` : ""}
      <button class="btn blue" type="button" data-a="g" style="width:100%">G&nbsp; ${bi("الدخول بحساب Google", "Sign in with Google")}</button>
      <p style="text-align:center;opacity:.7;margin:10px 0">${bi("أو بالبريد وكلمة السر", "or with email and password")}</p>
      <div class="row"><label>${bi("البريد", "Email")}<input type="email" data-a="em" dir="ltr" autocomplete="email"></label>
      <label>${bi("كلمة السر", "Password")}<input type="password" data-a="pw" dir="ltr" autocomplete="current-password"></label></div>
      <div class="row" style="margin-top:8px"><button class="btn" type="button" data-a="in">${bi("دخول", "Sign in")}</button>
      <button class="btn ghost" type="button" data-a="up">${bi("حساب جديد", "New account")}</button>
      <button class="btn ghost" type="button" data-a="fp">${bi("نسيت كلمة السر", "Forgot password")}</button></div>
      <p class="msg err" data-a="m" hidden></p></div>`;
    const q = a => el.querySelector(`[data-a="${a}"]`), say = (h, ok) => { const m = q("m"); m.hidden = false; m.className = ok ? "msg ok" : "msg err"; m.innerHTML = h; };
    const creds = () => [q("em").value.trim(), q("pw").value];
    q("g").onclick = async () => { const p = new firebase.auth.GoogleAuthProvider();
      try { await auth.signInWithPopup(p); }
      catch (e) { if (e && (e.code === "auth/popup-blocked" || e.code === "auth/operation-not-supported-in-this-environment")) { try { await auth.signInWithRedirect(p); } catch (y) { say(errMsg(y)); } } else say(errMsg(e)); } };
    q("in").onclick = async () => { const [em, pw] = creds(); try { await auth.signInWithEmailAndPassword(em, pw); } catch (e) { say(errMsg(e)); } };
    q("up").onclick = async () => { const [em, pw] = creds(); try { await auth.createUserWithEmailAndPassword(em, pw); } catch (e) { say(errMsg(e)); } };
    q("fp").onclick = async () => { const [em] = creds(); if (!em) return say(bi("اكتب بريدك أولاً.", "Type your email first."));
      try { await auth.sendPasswordResetEmail(em); say(bi("أُرسل رابط تغيير كلمة السر إلى بريدك.", "A reset link was sent to your email."), true); } catch (e) { say(errMsg(e)); } };
  };

  // small "signed in as … · sign out" line at the top of the page
  const bar = document.createElement("div");
  bar.id = "ex-acct"; bar.style.cssText = "max-width:900px;margin:6px auto 0;padding:0 16px;font-size:.85rem;opacity:.85;text-align:end";
  const host = document.querySelector("main") || document.body; host.prepend(bar);
  auth.onAuthStateChanged(u => {
    bar.innerHTML = u ? `${bi("حساب الامتحانات:", "Exam account:")} <b dir="ltr">${esc(u.email || u.uid.slice(0, 8))}</b> · <a href="#" id="ex-out">${bi("خروج", "Sign out")}</a>` : "";
    const o = document.getElementById("ex-out"); if (o) o.onclick = e => { e.preventDefault(); auth.signOut().then(() => location.reload()); };
  });
})();
