/* The smart assistant: Gemini through Firebase AI Logic (no-cost Gemini Developer API, project ee-hub),
   protected by App Check (reCAPTCHA Enterprise). A question leaves the page only when a signed-in person
   asks it; the portal guide below keeps answers about the site true to the real pages and buttons. */
(function (root) {
  "use strict";
  const V = "13.5.1", BASE = "https://www.gstatic.com/firebasejs/" + V + "/";
  const CFG = {apiKey: "AIzaSyDAB8jvnaWjUvURoD-__YdEizhzx_jVDSU", authDomain: "ee-hub-59690.firebaseapp.com", projectId: "ee-hub-59690",
    storageBucket: "ee-hub-59690.firebasestorage.app", messagingSenderId: "363977167979", appId: "1:363977167979:web:00cfb423c93b0efcdd8d2e"};
  const SITE_KEY = "6Lfey04uAAAAACU0aT-YsXnNDorLRRINlH2iUuBY";
  const MODELS = ["gemini-3.5-flash-lite", "gemini-2.5-flash-lite"];   // the first that answers is kept
  const DAY_CAP = 15, MAX_Q = 1200;
  // Adult owner pilot only. Client-side guard; provider-side authorization is still required before rollout.
  const OWNER = 'mhmdhmazahkut@gmail.com';
  const privatePattern = /[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:\+?\d[\s().-]*){8,}|(?:[٠-٩][\s().-]*){8,}|(?:password|passcode|api[_ -]?key|otp|كلمة المرور|رمز التحقق|رقم الطالب|رقم الهوية|جواز السفر)\s*[:=]/i;
  const safeInput = value => !privatePattern.test(String(value || ''));
  const isPilot = u => !!u && u.emailVerified === true && !u.isAnonymous && String(u.email || '').toLowerCase() === OWNER;
  let boot = null, modelIx = 0;
  // the daily allowance grows with the student level (SiteNav.aiCap: 40, 80 from level 3, 120 from level 4)
  const capNow = () => { try { const SN = root.SiteNav, l = SN && SN.myLevel(); return SN && SN.aiCap && l && l.role === "stu" ? SN.aiCap(l.n) : DAY_CAP; } catch (e) { return DAY_CAP; } };

  function guide() {
    const S = root.HubSupport, faq = S && S.faq ? S.faq : [];
    return faq.map(f => "### " + f.q + "\n" + f.a.map((s, i) => (i + 1) + ". " + s).join("\n") + "\nالروابط: " + f.links.map(([l, u]) => l + " (" + u + ")").join("، ")).join("\n\n");
  }
  function system(mode) {
    return [
      "أنت «المساعد الذكي» في بوابة الهندسة الكهربائية (https://mohammedkk.github.io)، التي أعدّها المدرّس محمد حمزة خضر في قسم الهندسة الكهربائية بكلية الهندسة، جامعة واسط، العراق.",
      "جمهورك طلبة الهندسة الكهربائية وأساتذتها. أجب بلغة السائل: إن كتب بالعامية العراقية فأجب بعربية فصيحة سهلة قريبة منه، وإن كتب بالإنجليزية فبالإنجليزية.",
      "كن مباشراً ومحدداً: ابدأ بالجواب، ثم خطوات مرقّمة قصيرة إن احتاج الأمر. لا تُطل بلا داعٍ.",
      "أسئلة استخدام البوابة (الحساب، التوثيق، الشُّعب، الامتحانات، المحاكيات، الدرجات، المجاميع، الهاتف…): أجب فقط مما في «دليل البوابة» أدناه، بأسماء الأزرار والأقسام كما وردت، واذكر الرابط النسبي للصفحة. إن لم يغطِّ الدليل السؤال فقل ذلك بوضوح، واقترح «التواصل مع المطور» من صفحة الدعم، ولا تخترع أزراراً أو صفحات.",
      "الأسئلة الهندسية والعلمية: أجب بدقة، مع المعادلات والوحدات والقيم النموذجية، وأضف تنبيه سلامة قصيراً فقط حين يكون السؤال عن جهد الشبكة أو أجهزة خطرة فعلاً. إن لم تكن متأكداً فقل ذلك.",
      "اكتب المعادلات نصاً عادياً بالرموز (مثل τ = R × C = 10 kΩ × 100 µF = 1 s)، ولا تستخدم LaTeX أو علامات $ أبداً.",
      "لا تطلب كلمات المرور أو رموز التحقق أو أرقام الحسابات، ولا تدّعِ أنك نفّذت شيئاً في حساب المستخدم؛ أنت تشرح فقط. لا تحلّ امتحاناً جارياً نيابة عن الطالب: اشرح المفهوم وطريقة الحل.",
      mode === "titles" ? "السياق: اقتراح مسودات عناوين هندسية أكاديمية. اكتب عناوين بالعربية والإنجليزية مع الهدف والمنهج ومؤشر التحقق والمتطلبات. لا تدّع الجِدّة أو تذكر مراجع غير متحققة." : mode === "support" ? "السياق: صفحة الدعم التقني؛ ركّز على حل مشكلة المستخدم داخل البوابة." : "السياق: المساعد الهندسي المعرفي؛ الأسئلة غالباً هندسية، وقد تكون عن البوابة.",
      "دليل البوابة:\n" + guide()
    ].join("\n\n");
  }

  async function start() {
    const [A, H, C, G] = await Promise.all(["firebase-app.js", "firebase-auth.js", "firebase-app-check.js", "firebase-ai.js"].map(f => import(BASE + f)));
    const app = A.getApps().find(a => a.name === "[DEFAULT]") || A.initializeApp(CFG);
    C.initializeAppCheck(app, {provider: new C.ReCaptchaEnterpriseProvider(SITE_KEY), isTokenAutoRefreshEnabled: true});
    const auth = H.getAuth(app); await auth.authStateReady();
    const ai = G.getAI(app, {backend: new G.GoogleAIBackend()});
    return {auth, ai, G};
  }
  const ready = () => boot || (boot = start().catch(e => { boot = null; throw e; }));

  function used(uid) { try { const k = "mhk-ai:" + uid + ":" + new Date().toISOString().slice(0, 10); return [k, +(localStorage.getItem(k) || 0)]; } catch (e) { return ["", 0]; } }

  /* history: [{role:"user"|"model", text}] (earlier turns, oldest first); onText(sofar) is called while it streams.
     Resolves {text} or rejects with Error(code) where code is signin | limit | offline | busy | fail. */
  async function ask(question, history, onText, mode) {
    question = String(question || "").trim().slice(0, MAX_Q);
    if (!question) throw new Error("empty");
    if (root.navigator && navigator.onLine === false) throw new Error("offline");
    const {auth, ai, G} = await ready();
    const u = auth.currentUser; if (!u) throw new Error("signin");
    if (!isPilot(u)) throw new Error("pilot");
    const previous = (history || []).slice(-6).filter(h => h && h.text);
    if (!safeInput(question) || previous.some(h => !safeInput(h.text))) throw new Error("private");
    if (!root.confirm || !root.confirm("تجربة للمالك البالغ فقط: سيُرسل سؤالك وسياق المحادثة إلى Google Gemini؛ قد تُستخدم المدخلات المجانية لتحسين الخدمة. لا ترسل أي بيانات شخصية أو سرية. هل توافق على الإرسال؟")) throw new Error("consent");
    const cap = capNow(), [k, n] = used(u.uid); if (n >= cap) throw new Error("limit");
    const contents = previous.map(h => ({role: h.role === "model" ? "model" : "user", parts: [{text: String(h.text).slice(0, 1200)}]}));
    for (let tries = 0; tries < MODELS.length; tries++) {
      const model = G.getGenerativeModel(ai, {model: MODELS[modelIx], systemInstruction: system(mode), generationConfig: {temperature: 0.3, maxOutputTokens: 1400}});
      try {
        const chat = model.startChat({history: contents});
        const res = await chat.sendMessageStream(question);
        let text = "";
        for await (const ch of res.stream) { text += ch.text(); onText && onText(text); }
        try { k && localStorage.setItem(k, String(n + 1)); } catch (e) {}
        return {text, left: cap - n - 1};
      } catch (e) {
        const msg = String(e && (e.message || e.code) || e);
        if (/not.?found|404|unsupported|deprecat|retired/i.test(msg) && modelIx < MODELS.length - 1) { modelIx++; continue; }
        if (/429|quota|exhaust|rate/i.test(msg)) throw new Error("busy");
        console.warn("HubAI", e); throw new Error("fail");
      }
    }
    throw new Error("fail");
  }

  const esc = x => String(x ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
  // a small, safe Markdown: escaped first, then **bold**, `code`, lists, headings, and site-relative links
  const TEX = {tau: "τ", times: "×", cdot: "·", Omega: "Ω", omega: "ω", mu: "µ", pi: "π", phi: "φ", theta: "θ", alpha: "α", beta: "β", Delta: "Δ", delta: "δ", lambda: "λ", sqrt: "√", approx: "≈", le: "≤", ge: "≥", neq: "≠", pm: "±", infty: "∞", degree: "°", circ: "°", rightarrow: "→", to: "→"};
  const untex = t => String(t || "").replace(/\$\$?([^$]+)\$\$?/g, (m, x) => x)
    .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, "($1)/($2)")
    .replace(new RegExp("\\\\(" + Object.keys(TEX).sort((a, b) => b.length - a.length).join("|") + ")", "g"), (m, w) => TEX[w]).replace(/\\(?:text|mathrm|mathbf|operatorname)\{([^}]*)\}/g, "$1").replace(/\\([A-Za-z]+)/g, "$1").replace(/\\[,;! ]/g, " ").replace(/\^\{([^}]*)\}/g, "^$1").replace(/_\{([^}]*)\}/g, "_$1").replace(/[{}]/g, "");
  function md(t) { t = untex(t);
    const inline = s => esc(s).replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\((\/(?!\/)[\w\-./#?=&%]*)\)/g, '(<a href="$1">$1</a>)');
    const out = []; let list = null;
    String(t || "").split(/\n/).forEach(line => {
      const m = /^\s*(?:[-*•]|(\d+)[.)])\s+(.*)$/.exec(line), h = /^\s*#{1,4}\s+(.*)$/.exec(line);
      if (m) { const tag = m[1] ? "ol" : "ul"; if (!list || list !== tag) { if (list) out.push("</" + list + ">"); out.push("<" + tag + ">"); list = tag; } out.push("<li>" + inline(m[2]) + "</li>"); return; }
      if (list) { out.push("</" + list + ">"); list = null; }
      if (h) out.push("<h4>" + inline(h[1]) + "</h4>"); else if (line.trim()) out.push("<p>" + inline(line) + "</p>");
    });
    if (list) out.push("</" + list + ">");
    return out.join("");
  }
  const why = code => ({
    pilot: "التوليد المباشر تجربة للمالك البالغ فقط حالياً؛ استخدم المولد المحلي أو التصدير دون بيانات شخصية.",
    private: "أزل البريد وأرقام الهواتف والمعرّفات والمعلومات السرية قبل الإرسال، أو ابدأ محادثة جديدة.",
    consent: "لم يتم إرسال أي سؤال؛ لم تُمنح الموافقة.",
    signin: 'المساعد الذكي متاح للمستخدمين المسجّلين. <a href="/account.html">سجّل الدخول</a> ثم ارجع إلى هذه الصفحة.',
    limit: "وصلت إلى حدّ أسئلتك اليومي (" + capNow() + " سؤالاً). يعود المساعد غداً، وتبقى الإجابات المحلية متاحة. يرتفع الحد إلى 80 في المستوى الثالث و120 في الرابع.",
    offline: "لا يوجد اتصال بالإنترنت؛ المساعد الذكي يحتاج الاتصال.",
    busy: "المساعد الذكي مشغول الآن (انتهت الحصة المجانية المؤقتة). جرّب بعد دقائق، وتبقى الإجابات المحلية متاحة.",
    empty: "اكتب سؤالك أولاً."
  }[code] || "تعذّر الحصول على إجابة الآن. جرّب مرة أخرى بعد قليل.");
  const notice = "Gemini متاح في تجربة مقيّدة للمالك البالغ فقط. الإرسال إلى Google بعد موافقة صريحة، وقد تُستخدم بيانات الخدمة المجانية لتحسينها. لا ترسل معلومات شخصية أو سرية. النتائج غير مضمونة.";

  root.HubAI = {ask, md, why, notice, DAY_CAP, safeInput, isPilot};
})(typeof window !== "undefined" ? window : globalThis);
