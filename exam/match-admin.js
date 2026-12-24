/* Role comparison (developer's dashboard, users tab): the official role (exam project approved, teachers, blocked) against every copy of it:
   roles/{email} on the site, the public card roleOf/{sha}, and the role on the person's own profile. A copy that differs is written again
   from the official one. Runs by the button, and once a day by itself when the dashboard is opened. It never changes the official role. */
(() => {
"use strict";
const X = window.EXAM, $ = id => document.getElementById(id), bi = X.bi, esc = X.esc, low = e => String(e || "").trim().toLowerCase(), DAY = "mhk-match-day";
if (typeof EXA === "undefined" || !$("c-match")) return;
const RN = {own: ["المطور", "Developer"], tch: ["أستاذ", "Teacher"], stu: ["طالب", "Student"], sub: ["مستخدم", "User"], "": ["غير مسجّلة", "None"], "?": ["تعذّرت القراءة", "Unreadable"]}, nm = r => bi(...(RN[r] || [esc(r), esc(r)]));
let db, busy = false;
const pool = async (L, n, fn) => { let i = 0; await Promise.all(Array.from({length: n}, async () => { while (i < L.length) await fn(L[i++]); })); };
async function run(auto) {
  if (busy) return; busy = true; const b = $("mt-go"), say = (h, c) => { const m = $("mt-msg"); m.hidden = false; m.className = "msg " + (c || ""); m.innerHTML = h; }; b.disabled = true; say("⏳ " + bi("جارٍ المقارنة…", "Comparing…"));
  try { const su = await X.siteUser; if (!su || !X.isAdmin(su)) throw {code: "signin"}; const sd = firebase.firestore();
    const [ap, tc, bl, pr, us, rl] = await Promise.all([db.collection("approved").get(), db.collection("teachers").get(), db.collection("blocked").get(), db.collection("profiles").get(), sd.collection("users").get(), sd.collection("roles").get()]);
    const set = q => new Set(q.docs.map(d => d.id)), A = set(ap), T = set(tc), B = set(bl), RL = {}, P = {}, N = {}, U = new Set(); rl.docs.forEach(d => RL[d.id] = d.data().r); pr.docs.forEach(d => { const x = d.data(); if (x.email) P[low(x.email)] = {ref: d.ref, ...x}; });
    ap.docs.concat(tc.docs).forEach(d => N[d.id] = d.data().name); us.docs.forEach(d => { const x = d.data(); if (x.email) { U.add(low(x.email)); N[low(x.email)] = N[low(x.email)] || x.name; } });
    const E = [...new Set([...A, ...T, ...U, ...Object.keys(P)])].filter(e => e && !X.ADMINS.includes(e) && !B.has(e)), D = [];
    await pool(E, 12, async e => { const real = T.has(e) ? "tch" : A.has(e) ? "stu" : "sub"; let card = "?"; try { const d = await db.collection("roleOf").doc(await X.sha(e)).get(); card = d.exists ? d.data().r : ""; } catch (x) {}
      const site = RL[e] || "", prof = P[e] ? P[e].role || "" : null, off = v => v !== null && v !== "?" && v !== real && !(real === "sub" && v === "");
      if (!off(card) && !off(site) && !off(prof)) return; const o = {e, n: N[e] || (P[e] || {}).name || "", real, site, card, prof, ok: true}; D.push(o);
      try { const at = firebase.firestore.FieldValue.serverTimestamp(); if (off(card)) await db.collection("roleOf").doc(await X.sha(e)).set({r: real, at}); if (off(site)) await sd.collection("roles").doc(e).set({r: real, at}); if (off(prof)) await P[e].ref.update({role: real}); } catch (x) { o.ok = false; o.why = x.code || String(x); } });
    try { localStorage.setItem(DAY, new Date().toDateString()); } catch (x) {}
    const ns = E.filter(e => !P[e]).length, bad = D.filter(o => !o.ok).length, nu = [...A, ...T].filter(e => !U.has(e) && !X.ADMINS.includes(e));
    say(`${bad ? "⚠️" : "✅"} ${bi(`قورن ${E.length} حساباً: ${E.length - D.length} مطابق، و${D.length - bad} صُحّح${bad ? `، و${bad} تعذّر تصحيحه` : ""}.`, `${E.length} compared: ${E.length - D.length} match, ${D.length - bad} corrected${bad ? `, ${bad} failed` : ""}.`)}`, bad ? "err" : "ok");
    $("mt-rows").innerHTML = (D.length ? `<div class="tblw"><table class="tbl"><thead><tr><th>${bi("الاسم", "Name")}</th><th>${bi("الصفة الرسمية", "Official")}</th><th>${bi("نسخة الموقع", "Site copy")}</th><th>${bi("البطاقة العامة", "Public card")}</th><th>${bi("صفحته الشخصية", "Profile")}</th><th>${bi("الحالة", "State")}</th></tr></thead><tbody>${D.map(o => `<tr><td>${esc(o.n)}<br><small dir="ltr">${esc(o.e)}</small></td><td><b>${nm(o.real)}</b></td><td>${nm(o.site)}</td><td>${nm(o.card)}</td><td>${o.prof === null ? "—" : nm(o.prof)}</td><td>${o.ok ? "✅ " + bi("صُحّح", "Corrected") : "⚠️ " + esc(o.why)}</td></tr>`).join("")}</tbody></table></div>` : "")
      + `<p class="note">${bi(`${ns} حساباً لم تُنشأ صفحته الشخصية بعد، أي لم يدخل قسم الامتحانات على جهازه. تظهر له صفته من نسخة الموقع.`, `${ns} accounts have no profile page yet; their role shows from the site copy.`)}${nu.length ? "<br>" + bi(`موثّقون بلا حساب في التطبيق: ${nu.map(esc).join("، ")}`, `Verified without an app account: ${nu.map(esc).join(", ")}`) : ""}</p>`;
  } catch (e) { if (auto) $("mt-msg").hidden = true; else say(e.code === "signin" ? bi("سجّل الدخول في التطبيق بحساب المطور أولاً.", "Sign in to the app with the developer account first.") : esc(e.code || String(e)), "err"); }
  b.disabled = false; busy = false;
}
EXA.auth().onAuthStateChanged(u => { if (!u || !X.isAdmin(u) || db) return; db = EXA.firestore(); $("c-match").hidden = $("c-sys").hidden = false; $("mt-go").onclick = () => run();
  let d = ""; try { d = localStorage.getItem(DAY); } catch (e) {} if (/[?&]admin/.test(location.search) && d !== new Date().toDateString()) setTimeout(() => run(true), 4000); });
})();
