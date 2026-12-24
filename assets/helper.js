/* The engineering assistant steps in by itself: when the same obstacle meets a person again and again (a locked simulator, a refused
   sign-in, an exam that will not open, a button that does nothing), it says what the obstacle is, why, and what to do, asks what
   they need, and tells the developer inside the site (bell and Alerts tab; never email) with the problem and the way out offered.
   Pages report an obstacle with window.MHKHQ.push([code, detail]); the count stays on the device. Only the name of the obstacle and
   the number of tries are sent, never what the person typed. */
(function (root) {
  "use strict";
  // code: {n: tries before it speaks, t: title, why, do: [steps], go: [[label, address]], fix: what the developer can do}
  const L = (a, e) => [a, e], MAIL = L("حسابي وتأكيد البريد", "My account and email"), ME = "/account.html", LOGIN = "/login.html";
  const TOPICS = {
    "sim-mail": {n: 2, t: L("تحاول فتح محاكٍ، وبريدك غير مؤكَّد", "You are trying to open a simulator, but your email is not confirmed"), why: L("المحاكي مجاني للطالب الموثّق، ولا ينقصك إلا تأكيد البريد مرة واحدة.", "It is free for verified students; only the one-time email confirmation is missing."),
      do: [L("اضغط «أرسل رسالة التأكيد».", "Press “Send confirmation email”."), L("افتح أحدث رسالة في بريدك، وانظر في «غير المرغوب» أيضاً.", "Open the newest message; check Spam too."), L("اضغط الرابط، ثم ارجع واضغط «أكّدتُ بريدي».", "Tap the link, come back and press “I confirmed it”.")], go: [[MAIL, ME]], fix: "ينتظر تأكيد بريده. اطلب منه فتح أحدث رسالة تأكيد (وSpam)"},
    "sim-sub": {n: 2, t: L("تحاول فتح محاكٍ، وحسابك غير موثّق بعد", "You are trying to open a simulator, but your account is not verified yet"), why: L("المحاكيات المجانية للطلبة الموثّقين. حسابك الآن «مستخدم» فقط.", "Free simulators are for verified students. Your account is only a “user” now."),
      do: [L("افتح «صفحتي» واختر «انضم كطالب».", "Open My page and choose to join as a student."), L("املأ الجامعة والقسم والمرحلة والشعبة، ثم أرسل الطلب.", "Fill in university, department, year and section, then send it."), L("تصلك إشعارات عند الموافقة، فيفتح المحاكي.", "You are notified once approved, and the simulator opens.")], go: [[L("طلب التوثيق", "Ask for verification"), ME]], fix: "حسابه غير موثّق. راجع طلبه، أو أضفه طالباً إن كان من طلبتك"},
    "sim-pst": {n: 3, t: L("طلب توثيقك قيد المراجعة", "Your verification request is being reviewed"), why: L("وصل طلبك، والمحاكي يفتح بعد الموافقة. لا حاجة إلى إرساله مرة أخرى.", "It has arrived; the simulator opens once approved. No need to send it again."), do: [L("تأكد أن بياناتك في «صفحتي» كاملة وصحيحة.", "Check that your details on My page are complete and correct."), L("أبلغنا المطور أنك تنتظر.", "We told the developer that you are waiting.")], go: [[L("صفحتي", "My page"), ME]], fix: "طلب توثيقه ينتظر موافقتك"},
    "sim-tgrp": {n: 2, t: L("هذا المحاكي مقفل على حسابك", "This simulator is locked for your account"), why: L("يُفتح عبر مجموعة عمل أُضيف إليها هذا المحاكي بموافقة المطور. المفتوح مجاناً للطلبة الموثّقين: مختبر الأسس والقياسات، ومختبر التقنيات الرقمية.", "It opens through a work group it was added to with the developer's approval. Free for verified students: the fundamentals/measurements lab and the digital techniques lab."),
      do: [L("إذا كنت تقصد مختبر الأسس أو التقنيات فافتحه من الأزرار أدناه.", "If you meant the fundamentals or digital lab, use the buttons below."), L("وإلا فاطلب من أستاذك إضافة هذا المحاكي إلى مجموعتكم.", "Otherwise ask your teacher to add this one to your group.")], go: [[L("مختبر الأسس", "Fundamentals lab"), "/vlab/fund/"], [L("مختبر التقنيات", "Digital lab"), "/vlab/del003/"], [L("مجاميع العمل", "Work groups"), "/team/"]], fix: "يريد محاكياً مقفلاً. يمكنك فتحه لمجموعته من إعدادات المحاكيات"},
    "sim-paid": {n: 2, t: L("هذا المحاكي غير مجاني", "This simulator is not free"), why: L("يُفتح بالرصيد بعد موافقة المطور، ورصيدك الحالي لا يكفي.", "It opens with credit after the developer approves, and your credit is not enough."), do: [L("اشحن رصيدك وأرسل طلب استخدام المحاكي.", "Top up and send a request for the simulator."), L("المجاني لك: مختبر الأسس والقياسات، ومختبر التقنيات الرقمية.", "Free for you: the fundamentals/measurements lab and the digital lab.")], go: [[L("شحن الرصيد", "Top up"), "/credit/#pay"], [L("مختبر الأسس", "Fundamentals lab"), "/vlab/fund/"], [L("مختبر التقنيات", "Digital lab"), "/vlab/del003/"]], fix: "يريد محاكياً غير مجاني. إذا أرسل طلباً تجده في «طلبات الرصيد والموافقات»"},
    "net": {n: 3, t: L("الاتصال بالإنترنت ضعيف أو مقطوع", "The internet connection is weak or down"), why: L("تعذّر الوصول إلى الخادم أكثر من مرة. المشكلة في الاتصال، وليست في حسابك.", "The server could not be reached several times. It is the connection, not your account."), do: [L("بدّل بين الواي فاي وبيانات الهاتف.", "Switch between Wi-Fi and mobile data."), L("أوقف VPN إن كان يعمل، ثم أعد تحميل الصفحة.", "Turn off any VPN, then reload.")], go: [], fix: "اتصاله ضعيف. لا خلل في حسابه"},
    "login": {n: 2, t: L("تحاول الدخول، والبريد أو كلمة السر لا يتطابقان", "You are trying to sign in, but the email or password does not match"), why: L("الأسباب المعتادة: سجّلت أول مرة بزر Google (فلا كلمة سر لحسابك)، أو البريد مكتوب بخطأ، أو ليس لك حساب بعد.", "Usual causes: you first joined with the Google button (so there is no password), a typo in the email, or no account yet."),
      do: [L("جرّب زر «Google» إذا كان بريدك Gmail.", "Try the Google button if you use Gmail."), L("أو اكتب بريدك واضغط «نسيت كلمة السر».", "Or type your email and press “Forgot password”."), L("أول مرة؟ اضغط «حساب جديد».", "First time? Choose “New account”.")], go: [[L("صفحة الدخول", "Sign-in page"), LOGIN]], fix: "كلمة السر أو البريد غير مطابق. وجّهه إلى زر Google أو «نسيت كلمة السر»"},
    "exists": {n: 2, t: L("لديك حساب بهذا البريد", "You already have an account with this email"), why: L("تحاول إنشاء حساب جديد ببريد مسجّل سابقاً.", "You are creating a new account with an email already in use."), do: [L("اختر «دخول» بدل «حساب جديد».", "Choose “Sign in” instead of “New account”."), L("نسيت كلمة السر؟ اضغط «نسيت كلمة السر».", "Forgot it? Press “Forgot password”.")], go: [[L("صفحة الدخول", "Sign-in page"), LOGIN]], fix: "له حساب سابق بالبريد نفسه"},
    "many": {n: 1, t: L("أوقفت Google المحاولات مؤقتاً", "Google has paused the attempts"), why: L("المحاولات المتتالية كثيرة، فتُرفض لدقائق حتى لو كانت البيانات صحيحة.", "Too many tries in a row are refused for some minutes, even with the right details."), do: [L("انتظر 15 دقيقة دون محاولة.", "Wait 15 minutes without trying."), L("ثم ادخل بزر Google أو بعد «نسيت كلمة السر».", "Then use Google, or “Forgot password”.")], go: [], fix: "محاولات كثيرة؛ يُفتح له بعد دقائق دون تدخل"},
    "popup": {n: 2, t: L("نافذة Google لا تكمل الدخول", "The Google window does not finish"), why: L("يحدث هذا غالباً حين تُفتح البوابة من داخل تيليغرام أو إنستغرام: متصفحها الداخلي يمنع دخول Google.", "This usually happens inside Telegram or Instagram: their built-in browser blocks Google sign-in."), do: [L("اضغط قائمة النقاط ⋯ واختر «فتح في المتصفح» (Safari أو Chrome).", "Tap the ⋯ menu and choose “Open in browser” (Safari or Chrome)."), L("ثم سجّل الدخول من هناك.", "Then sign in there.")], go: [], fix: "يفتح الموقع من داخل تيليغرام أو تطبيق مشابه. وجّهه إلى Safari أو Chrome"},
    "exam-mail": {n: 2, t: L("تحاول دخول الامتحان، وبريدك غير مؤكَّد", "You are trying to enter an exam, but your email is not confirmed"), why: L("التأكيد مرة واحدة فقط، للبوابة والامتحانات معاً.", "It is confirmed once, for the portal and the exams together."), do: [L("اضغط «أعد الإرسال».", "Press “Send again”."), L("افتح أحدث رسالة (وانظر في غير المرغوب) واضغط الرابط.", "Open the newest message (check Spam) and tap the link."), L("ارجع وأعد تحميل الصفحة. وإن بدأ الامتحان فأخبر أستاذك الآن.", "Come back and reload. If the exam has started, tell your teacher now.")], go: [[MAIL, ME]], fix: "يريد دخول الامتحان وبريده غير مؤكَّد"},
    "exam-role": {n: 2, t: L("تحاول دخول الامتحان، وحسابك غير موثّق", "You are trying to enter an exam, but you are not a verified student"), why: L("الامتحان للطلبة الموثّقين فقط.", "Exams are for verified students only."), do: [L("أرسل طلب التوثيق من «صفحتي».", "Send a verification request from My page."), L("وأخبر أستاذك ليقبلك في الشعبة.", "And tell your teacher so they accept you into the section.")], go: [[L("طلب التوثيق", "Ask for verification"), ME]], fix: "يريد دخول الامتحان وهو غير موثّق"},
    "exam-list": {n: 2, t: L("هذا الامتحان لا يشمل حسابك", "This exam does not include your account"), why: L("حدّد الأستاذ شعبة أو قائمة طلبة، وحسابك الحالي ليس منها.", "The teacher chose a section or a list, and this account is not in it."), do: [L("تأكد أنك دخلت بالبريد الذي أضافك به الأستاذ.", "Check that you used the email the teacher added."), L("اطلب من الأستاذ إضافتك إلى الشعبة أو الامتحان.", "Ask the teacher to add you to the section or exam.")], go: [[L("صفحتي", "My page"), ME]], fix: "ليس ضمن شعبة الامتحان أو قائمته. يضيفه أستاذ المقرر"},
    "exam-same": {n: 2, t: L("سجّل الدخول في البوابة أولاً", "Sign in to the portal first"), why: L("نظام الامتحانات يعتمد على حسابك في البوابة، ولا يحتاج إلى حساب ثانٍ.", "The exam system uses your portal account; there is no second one."), do: [L("سجّل الدخول في البوابة ثم افتح الامتحان مرة أخرى.", "Sign in to the portal, then open the exam again.")], go: [[L("تسجيل الدخول", "Sign in"), LOGIN]], fix: "يفتح الامتحان دون دخول البوابة"},
    "deny": {n: 3, t: L("هذا الإجراء غير متاح لحسابك الآن", "Your account cannot do this yet"), why: L("رفض الخادم العملية: إما أن البريد غير مؤكَّد، أو أن الإجراء يحتاج إلى صفة أو مستوى أعلى.", "The server refused it: the email is not confirmed, or it needs another role or level."), do: [L("افتح «صفحتي» وتأكد أن البريد مؤكَّد وبياناتك كاملة.", "Open My page: check the email is confirmed and your details are complete."), L("ثم أعد المحاولة.", "Then try again.")], go: [[L("صفحتي", "My page"), ME]], fix: "عملية رفضها الخادم. افحص حسابه من «فحص حساب مستخدم»"},
    "stuck": {n: 1, t: L("يبدو أن هذا الزر لا يستجيب", "This button does not seem to respond"), why: L("ضغطته عدة مرات ولم يتغيّر شيء في الصفحة.", "You pressed it several times and nothing changed."), do: [L("أعد تحميل الصفحة لتصلك آخر نسخة.", "Reload to get the latest version."), L("إذا استمرت المشكلة فاكتب لنا أدناه ما تحتاجه.", "If it continues, tell us below what you need.")], go: [], fix: "زر لا يستجيب؛ قد يكون خللاً في الصفحة"}
  };
  const NEEDS = [[L("فتح محاكٍ", "Open a simulator"), "/vlab/"], [L("توثيق حسابي", "Get verified"), ME], [L("الانضمام إلى شعبة", "Join a section"), ME], [L("دخول امتحان", "Enter an exam"), "/exam/me.html"], [L("الملازم والكتب", "Manuals and books"), "/library.html"]];
  // the error or refusal a page met → the obstacle it means
  function codeOf(c) {
    c = String(c || ""); if (TOPICS[c]) return c;
    const g = {"gate:verify": "exam-mail", "gate:notapproved": "exam-role", "gate:nosite": "exam-same", "gate:mismatch": "exam-same", "sim-ptc": "sim-pst", "sim-offline": "net", "sim-": "sim-paid"}[c]; if (g) return g;
    if (/^err:/.test(c)) return /invalid-credential|wrong-password|user-not-found|invalid-login/.test(c) ? "login" : /email-already-in-use/.test(c) ? "exists" : /too-many-requests/.test(c) ? "many" : /popup|operation-not-supported/.test(c) ? "popup" : /network|unavailable/.test(c) ? "net" : /permission-denied/.test(c) ? "deny" : "";
    return "";
  }
  const WINDOW = 30 * 60e3, QUIET = 30 * 60e3, GAP = 1500;
  // adds one try; true when it is time to speak. S = {code: {t: [times], shown}}
  function count(S, code, now) {
    const x = S[code] = S[code] || {t: [], shown: 0}; x.t = x.t.filter(t => now - t < WINDOW);
    if (x.t.length && now - x.t[x.t.length - 1] < GAP) return false;   // one attempt reported twice
    x.t = x.t.concat(now).slice(-20);
    if (x.t.length < TOPICS[code].n || now - x.shown < QUIET) return false;
    x.shown = now; return true;
  }
  if (typeof module !== "undefined" && module.exports) { module.exports = {TOPICS, NEEDS, codeOf, count}; return; }
  if (root.MHKHelp || root.MHKV) return;

  const KEY = "mhk-help", get = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || localStorage.getItem(KEY) || "{}") || {}; } catch (e) { return {}; } };
  const put = S => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
  const bi = p => `<span lang="ar">${p[0]}</span><span lang="en">${p[1]}</span>`, en = () => document.documentElement.dataset.lang === "en";
  const tell = (kind, d) => { let n = 0; const go = () => root.MHKA ? root.MHKA.send(kind, d) : n++ < 8 && setTimeout(go, 1000); go(); };
  const EXAM = /^\/exam\/(index\.html)?$/.test(location.pathname);
  // a running exam is never interrupted
  const examOn = () => EXAM && !(document.getElementById("j-signin") && document.getElementById("j-signin").offsetParent) && !(document.getElementById("j-err") && document.getElementById("j-err").offsetParent);
  let box = null;
  const close = () => { if (box) { box.remove(); box = null; } };
  function show(code, tries) {
    const T = TOPICS[code]; if (!T || examOn()) return; close();
    if (!document.getElementById("mhk-help-css")) { const s = document.createElement("style"); s.id = "mhk-help-css";
      s.textContent = `#mhk-help{position:fixed;inset-inline:0;bottom:max(10px,env(safe-area-inset-bottom));margin:0 auto;width:min(470px,calc(100vw - 20px));max-height:min(78vh,620px);overflow:auto;z-index:2147482600;background:#fff;color:#16232b;border:2px solid #0b4f6c;border-radius:18px;box-shadow:0 14px 44px #0007;padding:14px 16px;font:400 15.5px/1.75 'IBM Plex Sans Arabic','IBM Plex Sans',system-ui,sans-serif;text-align:start;box-sizing:border-box}
#mhk-help h2{font-size:17px;line-height:1.55;margin:2px 0 6px;color:#0b4f6c;border:0;padding:0}#mhk-help p{margin:0 0 6px}#mhk-help ol{margin:4px 0 8px;padding-inline-start:22px}#mhk-help .w{font-size:13px;font-weight:700;color:#9a4513;padding-left:38px}
#mhk-help .b{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}#mhk-help a.k,#mhk-help button.k{font:inherit;font-weight:700;font-size:14.5px;min-height:42px;padding:6px 14px;border-radius:12px;border:2px solid #b45a28;background:#fff;color:#94451a;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center}
#mhk-help .k.p{background:#a94f20;border-color:#a94f20;color:#fff}#mhk-help .x{position:absolute;top:8px;left:8px;width:36px;height:36px;border:0;border-radius:50%;background:#e8f0f3;color:#16232b;font-size:18px;cursor:pointer}
#mhk-help textarea{width:100%;box-sizing:border-box;font:inherit;font-size:16px;border:1.5px solid #8fa6b1;border-radius:10px;padding:8px;color:#16232b;background:#fff}
html:not([data-lang=en]) #mhk-help [lang=en],html[data-lang=en] #mhk-help [lang=ar]{display:none!important}@media print{#mhk-help{display:none}}`; document.head.appendChild(s); }
    box = document.createElement("section"); box.id = "mhk-help"; box.setAttribute("role", "status"); box.setAttribute("aria-label", en() ? "Engineering assistant" : "المساعد الهندسي");
    box.style.cssText = "pointer-events:auto!important;filter:none!important";   // usable over a locked page too
    const go = T.go.filter(g => g[1] !== location.pathname);
    box.innerHTML = `<button class="x" type="button" aria-label="${en() ? "Close" : "إغلاق"}">✕</button><p class="w">🤖 ${bi(L("المساعد الهندسي · لاحظنا تكرار المحاولة", "Engineering assistant · we noticed repeated tries"))}</p>
      <h2>${bi(T.t)}</h2><p>${bi(T.why)}</p><ol>${T.do.map(s => `<li>${bi(s)}</li>`).join("")}</ol>
      <div class="b">${go.map((g, i) => `<a class="k${i ? "" : " p"}" href="${g[1]}">${bi(g[0])}</a>`).join("")}<button class="k" type="button" data-r>${bi(L("إعادة تحميل الصفحة", "Reload the page"))}</button><button class="k" type="button" data-n>${bi(L("أحتاج شيئاً آخر", "I need something else"))}</button></div><div data-m></div>`;
    // over a locked page the note joins the lock's own card, so it never covers its buttons
    const card = document.querySelector(".mhk-ov .mhk-card"); if (card) box.style.cssText += ";position:relative;bottom:auto;width:auto;max-height:none;margin:14px 0 0;box-shadow:none";
    (card || document.body).appendChild(box);
    box.querySelector(".x").onclick = close; box.querySelector("[data-r]").onclick = () => location.reload();
    box.querySelector("[data-n]").onclick = () => { const m = box.querySelector("[data-m]");
      m.innerHTML = `<p style="margin-top:10px"><b>${bi(L("ما الذي تريد الوصول إليه؟", "What are you trying to reach?"))}</b></p><div class="b">${NEEDS.map(g => `<a class="k" href="${g[1]}">${bi(g[0])}</a>`).join("")}<a class="k" href="/hub/#assistant?mode=support">${bi(L("الدعم التقني", "Technical support"))}</a></div>
        <p style="margin:10px 0 4px"><label for="mhk-help-t">${bi(L("أو اكتبه للمطور (دون كلمات سر):", "Or write it to the developer (no passwords):"))}</label></p><textarea id="mhk-help-t" rows="2" maxlength="160"></textarea><div class="b"><button class="k p" type="button" data-s>${bi(L("إرسال إلى المطور", "Send to the developer"))}</button></div><p data-o role="status"></p>`;
      m.querySelector("[data-s]").onclick = async e => { const t = m.querySelector("textarea").value.trim(), o = m.querySelector("[data-o]"); if (!t) return;
        let ok = false; try { ok = !!firebase.app().auth().currentUser && !!root.MHKA && await root.MHKA.send("helpask", t + " | " + T.t[0], {force: 1}); } catch (x) {}
        if (ok) { e.target.closest("button").disabled = true; o.innerHTML = bi(L("✅ وصلت رسالتك إلى المطور.", "✅ Your message reached the developer.")); }
        else o.innerHTML = bi(L("تعذّر الإرسال. سجّل الدخول أولاً، أو انتظر دقيقة ثم أعد المحاولة.", "Could not send. Sign in first, or wait a minute and try again.")); };
      m.scrollIntoView({block: "nearest"}); };
    tell("help", `${T.t[0]} | المحاولات: ${tries} | الحل المعروض عليه: ${T.do[0][0]} | ما يمكنك فعله: ${T.fix}`);
    const S = get(); S.open = {code, at: Date.now()}; put(S);
  }
  function note(raw) {
    if (Array.isArray(raw)) raw = raw[0];
    if (raw === "ok:sim" || raw === "ok:login" || raw === "ok:exam") return solved(raw.slice(3));
    const code = codeOf(raw); if (!code) return; const S = get();
    if (count(S, code, Date.now())) { put(S); const n = S[code].t.length; setTimeout(() => show(code, n), 700); } else put(S);
  }
  // the person got through after we stepped in: the developer sees that it is settled
  function solved(what) {
    const S = get(), o = S.open; if (!o || Date.now() - o.at > 864e5) return;
    const m = {sim: /^sim-/, login: /^(login|exists|many|popup)$/, exam: /^exam-/}[what]; if (!m || !m.test(o.code)) return;
    delete S.open; delete S[o.code]; put(S); if (TOPICS[o.code]) tell("helpok", TOPICS[o.code].t[0]);
  }
  const Q = root.MHKHQ = root.MHKHQ || []; const old = Q.splice(0); Q.push = function (x) { try { note(x); } catch (e) {} return 0; };
  root.MHKHelp = {note, show, TOPICS}; const begin = () => old.forEach(x => note(x)); if (document.body) begin(); else document.addEventListener("DOMContentLoaded", begin);

  // a button pressed 4 times within 8 seconds while nothing on the page changes. Not in simulators (switches are pressed often) or exams
  if (!/^\/(vlab|sim)\//.test(location.pathname) && !EXAM) {
    let el = null, n = 0, t0 = 0, mo = null; const reset = () => { if (mo) mo.disconnect(); mo = null; el = null; n = 0; };
    addEventListener("click", e => { const b = e.target.closest && e.target.closest("button,a.btn,a.tbtn,[role=button]"); if (!b || b.closest("#mhk-help") || b.disabled) return reset();
      const now = Date.now(); if (b !== el || now - t0 > 8000) { reset(); el = b; t0 = now; n = 1; const url = location.href; mo = new MutationObserver(() => reset()); mo.observe(document.body, {childList: true, subtree: true, attributes: true, characterData: true}); addEventListener("hashchange", reset, {once: true}); addEventListener("scroll", reset, {once: true}); return; }
      if (++n >= 4) { reset(); note("stuck"); } }, true);
  }
})(typeof window !== "undefined" ? window : globalThis);
