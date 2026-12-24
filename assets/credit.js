/* Payment and credit (/credit/): #pay = how to pay and top up, #balance = what is left.
   The credit itself (reading, codes, counting) is in assets/account.js; the receiving number is config/pay, set by the developer. */
(() => {
const $ = id => document.getElementById(id), bi = (a, e) => `<span lang="ar">${a}</span><span lang="en">${e}</span>`;
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const WA = "9647809908166", per = () => (window.SiteNav && window.SiteNav.CREDIT) || 60, ar = () => document.documentElement.dataset.lang !== "en";
const card = h => `<div class="card">${h}</div>`, day = t => new Date(t).toLocaleDateString(ar() ? "ar-IQ" : "en-GB");
// the simulator that sent the person here (a page of this site only)
const from = (() => { const f = new URLSearchParams(location.search).get("from") || ""; return /^\/(vlab|sim)\/[\w\-./?=&]*$/.test(f) ? f : ""; })();
const wantSim = (() => { const s = new URLSearchParams(location.search).get("sim") || ""; return /^[\w-]{1,30}$/.test(s) ? s : ""; })();
let user, usd = 1, pay = {}, cfg = null, C = null, pick = new Set(wantSim ? [wantSim] : []), ref = "", offReq = null;
const names = () => (window.SiteNav && window.SiteNav.simNames()) || [], simN = id => { const s = names().find(x => x[0] === id); return s ? bi(s[2], s[3]) : esc(id); }, simH = id => (names().find(x => x[0] === id) || [])[1];
const qi = () => pay.qi || (window.SiteNav && window.SiteNav.PAY_QI) || "";
const login = () => `<p>${bi("سجّل الدخول أولاً ليُضاف الرصيد إلى حسابك.", "Sign in first so the credit goes to your account.")}</p><a class="btn" href="/login.html?next=${encodeURIComponent(location.pathname + location.search + location.hash)}">${bi("دخول / اشتراك", "Sign in / Join")}</a>`;
const waLink = () => `https://wa.me/${WA}?text=${encodeURIComponent(`إيصال شحن رصيد المحاكيات في بوابة الهندسة الكهربائية.\nالمبلغ: ${usd}$ (${usd * per()} وحدة)\nبريدي في التطبيق: ${user ? user.email : ""}`)}`;
// the state of the last request, on both views
function reqCard() {
  const r = C && C.req; if (!r) return "";
  const what = `<p>${r.usd ? bi(`المبلغ: <b>${r.usd}$</b> مقابل <b>${r.usd * per()}</b> وحدة`, `Amount: <b>$${r.usd}</b> for <b>${r.usd * per()}</b> units`) : bi("استخدام الرصيد الحالي", "Using the current credit")}<br>${bi("المحاكاة:", "Simulator:")} <b>${r.sims.map(simN).join("، ")}</b></p>`;
  if (r.status === "new") return card(`<h2>⏳ ${bi("انتظر موافقة المطور", "Waiting for the developer's approval")}</h2>${what}<p>${bi("يتأكد المطور من وصول المبلغ ثم يوافق على استخدامك للمحاكاة. لا تنفتح المحاكاة قبل الموافقة، ويصلك إشعار بالنتيجة.", "The developer checks the payment, then approves. The simulator stays closed until then, and you are notified of the answer.")}</p>${r.usd ? `<a class="btn ghost" target="_blank" rel="noopener" href="${esc(waLink())}">🧾 ${bi("إرسال صورة الإيصال (اختياري)", "Send the receipt (optional)")}</a> ` : ""}<button class="btn ghost" type="button" id="cr-cancel">${bi("سحب الطلب", "Withdraw the request")}</button>`);
  if (r.status === "ok") return card(`<h2>✅ ${r.units ? bi("تم شحن رصيدك", "Your credit was topped up") : bi("تمت الموافقة على طلبك", "Your request was approved")}</h2><p>${r.units ? bi(`تم شحن رصيدك بمبلغ <b>${r.paid}$</b>: أُضيفت <b>${r.units}</b> وحدة، وأصبح رصيدك وقتها <b>${r.left}</b> وحدة.`, `Topped up with <b>$${r.paid}</b>: <b>${r.units}</b> units added, making <b>${r.left}</b> units at that time.`) : bi("يمكنك استخدام رصيدك في المحاكاة المطلوبة.", "You can use your credit in the simulator.")}</p><p>${r.sims.filter(simH).map(s => `<a class="btn" href="${simH(s)}">${bi("افتح:", "Open:")} ${simN(s)}</a>`).join(" ")}</p>`);
  return card(`<h2>❌ ${bi("لم تتم الموافقة على طلبك", "Your request was declined")}</h2>${what}<p>${bi("السبب:", "Reason:")} <b>${esc(r.note || "—")}</b></p><p>${bi("يمكنك إرسال طلب جديد.", "You can send a new request.")}</p>`);
}
function wireReq() { const b = $("cr-cancel"); if (b) b.onclick = async () => { b.disabled = true; try { await window.MHKCredit.cancel(user); await load(); } catch (e) { b.disabled = false; alert(e.code || e); } }; }
function freeList() {
  const S = (window.SiteNav && window.SiteNav.SIMS) || []; if (!cfg) return "";
  const key = id => id.startsWith("s-") ? "sim/" + id.slice(2) : "vlab/" + id;
  const F = S.filter(([id]) => (cfg.all ? (cfg.open || []).includes(id) : !(cfg.locked || []).includes(id)) && !(cfg.paid || []).includes(key(id)));
  return F.length ? `<p>${bi("المجاني حالياً للطالب الموثّق، ولا يستهلك رصيداً:", "Free now for verified students, without credit:")}</p><ul>${F.map(x => `<li><a href="${x[1]}">${bi(x[2], x[3])}</a>${(cfg.trial || {})[key(x[0])] ? " " + bi(`(${cfg.trial[key(x[0])]} ساعات مجانية)`, `(${cfg.trial[key(x[0])]} free hours)`) : ""}</li>`).join("")}</ul>` : "";
}
function payView() {
  const n = per(), waiting = !!(C && C.req && C.req.status === "new"), have = C && C.left > 0; if (!have && usd === 0) usd = 1;
  $("cr-v").innerHTML = `<h1>${bi("آلية الدفع وشحن الرصيد", "Payment and top-up")}</h1>
  <p class="lead">${bi(`كل <b>1$</b> يشحن حسابك بـ <b>${n} وحدة</b>، تكفي نحو ساعة من العمل المستمر في المحاكيات. الرصيد لا ينتهي بتاريخ، ويُخصم منه أثناء عملك فقط.`, `Each <b>$1</b> adds <b>${n} units</b>, enough for about an hour of continuous simulator work. Credit has no end date and is used only while you work.`)}</p>
  ${reqCard()}
  ${card(`<h2>1. ${bi("اختر قيمة الشحن", "Choose the amount")}</h2><div class="cr-p">${have ? `<button type="button" data-usd="0" aria-pressed="${usd === 0}"><b>🔋</b>${bi(`رصيدي الحالي: ${C.left} وحدة`, `My credit: ${C.left} units`)}</button>` : ""}${[1, 2, 3, 5, 10].map(d => `<button type="button" data-usd="${d}" aria-pressed="${d === usd}"><b dir="ltr">$${d}</b>${bi(`${d * n} وحدة`, `${d * n} units`)}${pay.iqd ? `<br><small>${bi(`${(d * pay.iqd).toLocaleString("en")} دينار`, `${(d * pay.iqd).toLocaleString("en")} IQD`)}</small>` : ""}</button>`).join("")}</div>`)}
  ${card(`<h2>2. ${bi("حوّل المبلغ عبر كي كارد", "Pay by Qi Card")}</h2><p>${usd ? bi("حوّل إلى رقم الحساب:", "Send it to account number:") : bi("لا تحتاج هذه الخطوة، لأنك تستخدم رصيدك الحالي.", "Not needed: you are using the credit you have.")}</p>${usd ? `<p><b dir="ltr" style="font-size:1.5em;letter-spacing:1px">${esc(qi())}</b> <button class="btn ghost" type="button" id="cr-cp">📋 ${bi("نسخ", "Copy")}</button></p>` : ""}`)}
  ${card(`<h2>3. ${bi("أرسل الطلب إلى المطور", "Send the request to the developer")}</h2>${!user ? login() : waiting ? `<p>${bi("عندك طلب بانتظار الموافقة. يمكنك إرسال طلب آخر بعد الإجابة عنه.", "You have a request waiting. You can send another once it is answered.")}</p>` : `
    <label>${bi("المحاكاة التي تريد استخدامها", "The simulator you want to use")}<select id="cr-sim"><option value="">${ar() ? "اختر محاكاة" : "Choose a simulator"}</option>${names().map(x => `<option value="${x[0]}"${pick.has(x[0]) ? " disabled" : ""}>${esc(ar() ? x[2] : x[3])}</option>`).join("")}</select></label>
    <div id="cr-pk" style="display:flex;flex-wrap:wrap;gap:6px;margin:10px 0">${[...pick].map(id => `<button class="btn ghost" type="button" data-rm="${esc(id)}" title="${ar() ? "إزالة" : "Remove"}">✕ ${simN(id)}</button>`).join("")}</div>
    ${usd ? `<label>${bi("بيانات التحويل: اسم المحوِّل ووقت التحويل أو رقم العملية", "Transfer details: sender's name and time, or transaction number")}<input id="cr-ref" type="text" maxlength="200" value="${esc(ref)}"></label>` : ""}
    <p style="margin:12px 0 0"><button class="btn" type="button" id="cr-send">📨 ${usd ? bi(`أرسل طلب شراء ${usd * n} وحدة`, `Request ${usd * n} units`) : bi("أرسل طلب الاستخدام", "Send the request")}</button></p>`}<p class="msg" id="cr-sm" hidden></p>`)}
  ${card(`<h2>4. ${bi("انتظر موافقة المطور", "Wait for the approval")}</h2><p style="margin:0">${bi("يتأكد المطور من وصول المبلغ في كي كارد، ثم تُضاف الوحدات إلى رصيدك وتنفتح لك المحاكاة المطلوبة، ويصلك إشعار.", "The developer checks that the money arrived in Qi Card; then the units are added, the simulator opens and you are notified.")}</p>`)}
  ${user ? card(`<details><summary>🎟️ ${bi("عندك كود شحن؟", "Have a top-up code?")}</summary><div class="row" style="margin-top:10px"><input id="cr-code" dir="ltr" maxlength="14" placeholder="XXXXXXXXXX" aria-label="Activation code"><button class="btn" type="button" id="cr-go">${bi("شحن الرصيد", "Add credit")}</button></div><p class="msg" id="cr-m" hidden></p></details>`) : ""}
  ${card(`<h2>${bi("متى يُخصم من الرصيد؟", "When is credit used?")}</h2><ul><li>${bi("وحدة واحدة لكل دقيقة عمل داخل محاكاة تحتاج رصيداً.", "One unit per minute of work in a simulator that needs credit.")}</li><li>${bi("يتوقف العدّ إذا غادرت الصفحة أو توقفت عن العمل دقيقتين.", "Counting pauses when you leave the page or stop working for two minutes.")}</li><li>${bi("المحاكاة المفتوحة لك مجاناً أو عن طريق مجموعة عملك لا تستهلك رصيداً.", "A simulator open to you for free or through your work group uses no credit.")}</li></ul>${freeList()}`)}`;
  $("cr-v").querySelectorAll("[data-usd]").forEach(b => b.onclick = () => { keepRef(); usd = +b.dataset.usd; payView(); });
  if ($("cr-cp")) $("cr-cp").onclick = () => navigator.clipboard.writeText(qi()).then(() => { $("cr-cp").textContent = "✅"; });
  wireReq();
  if ($("cr-sim")) $("cr-sim").onchange = e => { if (e.target.value) { keepRef(); pick.add(e.target.value); payView(); } };
  $("cr-v").querySelectorAll("[data-rm]").forEach(b => b.onclick = () => { keepRef(); pick.delete(b.dataset.rm); payView(); });
  if ($("cr-send")) $("cr-send").onclick = async () => { keepRef(); const m = $("cr-sm"), b = $("cr-send"), err = h => { m.hidden = false; m.className = "msg err"; m.innerHTML = h; b.disabled = false; };
    if (!pick.size) return err(bi("اختر المحاكاة التي تريد استخدامها.", "Choose the simulator you want to use."));
    if (usd && ref.trim().length < 3) return err(bi("اكتب بيانات التحويل حتى يجد المطور دفعتك.", "Write the transfer details so your payment can be found."));
    b.disabled = true;
    try { await window.MHKCredit.send(user, {usd, sims: [...pick], ref: usd ? ref : ""}); await load(); scrollTo({top: 0, behavior: "smooth"}); }
    catch (e) { err(e.code === "permission-denied" ? bi("تعذّر الإرسال. تأكد أن بريدك مؤكَّد وأن ليس عندك طلب بانتظار الموافقة.", "Could not send. Check that your email is confirmed and no other request is waiting.") : esc(e.code || String(e))); } };
  if ($("cr-go")) $("cr-go").onclick = async () => { const m = $("cr-m"), b = $("cr-go"); m.hidden = false; m.className = "msg"; m.textContent = "⏳"; b.disabled = true;
    try { const r = await window.mhkRedeem($("cr-code").value); $("cr-code").value = ""; m.className = "msg ok";
      m.innerHTML = (r.units ? bi(`✅ تم شحن رصيدك بـ ${r.units} وحدة، وأصبح رصيدك ${r.left} وحدة.`, `✅ ${r.units} units added. Your credit is now ${r.left} units.`) : bi(`✅ فُعّل اشتراكك حتى ${day(r.until)}.`, `✅ Subscribed until ${day(r.until)}.`))
        + ` <a class="btn" href="${esc(from || "#balance")}">${from ? bi("العودة إلى المحاكاة", "Back to the simulator") : bi("عرض رصيدي", "See my credit")}</a>`;
    } catch (e) { m.className = "msg err"; m.innerHTML = window.mhkRedeemErr(e); } b.disabled = false; };
}
const keepRef = () => { if ($("cr-ref")) ref = $("cr-ref").value; };
// the credit and the request; while a request waits, the answer shows here at once
async function load() {
  C = null; if (offReq) { offReq(); offReq = null; }
  if (user) try { C = await window.MHKCredit.read(user); } catch (e) {}
  if (C && C.req && C.req.status === "new") offReq = firebase.firestore().collection("creditReqs").doc(user.email.toLowerCase()).onSnapshot(s => { if (!s.metadata.fromCache && (!s.exists || s.data().status !== "new")) load(); }, () => {});
  keepRef(); draw();
}
async function balView() {
  const head = `<h1>${bi("رصيدي المتبقي", "My remaining credit")}</h1>`, put = h => { if (location.hash === "#balance") $("cr-v").innerHTML = head + h; };
  if (!user) return put(card(login()));
  try { const c = C; if (!c) throw 0; const pc = c.bought ? Math.round(c.left / c.bought * 100) : 0;
    put(reqCard() + card(`<div class="cr-n">${c.left} <small style="font-size:.4em">${bi("وحدة متبقية", "units left")}</small></div>
      <div class="cr-bar" role="img" aria-label="${pc}%"><i style="width:${pc}%"></i></div>
      <p>${c.left ? bi(`تكفي نحو ${c.left} دقيقة من العمل المستمر.`, `Enough for about ${c.left} minutes of continuous work.`) : c.bought ? bi("انتهى رصيدك. اشحن حسابك لتكمل العمل في المحاكيات التي تحتاج رصيداً.", "Your credit is used up. Top up to go on with the simulators that need credit.") : bi("لم تشحن حسابك بعد.", "You have not topped up yet.")}</p>
      ${c.left ? "" : `<p>${bi("ما يُفتح لك برصيد 0:", "Open to you with 0 credit:")}</p><ul><li>${bi("الطالب الموثّق: مختبر القياسات (الأسس) ومختبر التقنيات DEL 003.", "Verified student: the measurements (fundamentals) lab and the DEL 003 lab.")}</li><li>${bi("الأستاذ وطلبة مجموعته: كل مختبر وافق المطور على إضافته إلى المجموعة.", "A teacher and their group: every lab the developer approved for the group.")}</li></ul>`}
      <table class="tbl"><tbody><tr><td>${bi("مجموع ما شحنته", "Total bought")}</td><td>${c.bought}</td></tr><tr><td>${bi("المستهلك", "Used")}</td><td>${c.used}</td></tr><tr><td>${bi("آخر شحن", "Last top-up")}</td><td>${c.topAt ? day(c.topAt) : "—"}</td></tr><tr><td>${bi("المحاكيات الموافق عليها", "Approved simulators")}</td><td>${c.open ? bi("كلها", "All") : c.sims.map((s, i) => `${i + 1}. ` + (simH(s) ? `<a href="${simH(s)}">${simN(s)}</a>` : esc(s))).join("<br>") || "—"}</td></tr><tr><td>${bi("الحساب", "Account")}</td><td dir="ltr" style="overflow-wrap:anywhere">${esc(user.email)}</td></tr></tbody></table>
      <p style="margin-bottom:0"><a class="btn" href="#pay">💳 ${bi("شحن رصيد أو طلب محاكاة", "Top up or request a simulator")}</a></p>`)); wireReq();
  } catch (e) { put(card(`<p class="msg err">${navigator.onLine ? bi("تعذّر قراءة الرصيد الآن. حدّث الصفحة بعد قليل.", "Could not read your credit. Reload in a moment.") : bi("يلزم اتصال بالإنترنت لعرض الرصيد.", "Showing your credit needs an internet connection.")}</p>`)); }
}
function draw() { const b = location.hash === "#balance";
  $("cr-root").innerHTML = `<nav class="cr-t"><a href="#pay"${b ? "" : ' aria-current="page"'}>💳 ${bi("آلية الدفع وشحن الرصيد", "Payment and top-up")}</a><a href="#balance"${b ? ' aria-current="page"' : ""}>🔋 ${bi("رصيدي المتبقي", "My remaining credit")}</a></nav><div id="cr-v"></div>`;
  b ? balView() : payView(); }
addEventListener("DOMContentLoaded", () => {
  draw(); addEventListener("hashchange", draw);
  if (!window.firebase || !firebase.auth) return;
  firebase.auth().onAuthStateChanged(u => { user = u; load(); });
  Promise.all([firebase.firestore().collection("config").doc("pay").get().then(d => { pay = d.data() || {}; }).catch(() => {}), window.MHKCredit ? window.MHKCredit.sims().then(c => { cfg = c; }).catch(() => {}) : 0]).then(() => { if (location.hash !== "#balance") { keepRef(); draw(); } });
});
})();
