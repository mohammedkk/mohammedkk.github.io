/* Challenges, prizes and global problems (assets/challenges.json), and the home page spotlight banners.
   - On /challenges/: the full list in tabs, with a countdown to each deadline.
   - On the home page (#spot): two rotating banners: the newest discoveries, and a global problem or open prize. */
(() => {
  const $ = id => document.getElementById(id);
  const en = () => document.documentElement.dataset.lang === "en" || document.documentElement.lang === "en";
  const bi = (a, e) => `<span lang="ar">${a}</span><span lang="en">${e}</span>`;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
  const T = o => o ? bi(esc(o.ar || o.en || ""), esc(o.en || o.ar || "")) : "";
  const days = d => d ? Math.ceil((new Date(d + "T23:59:59+03:00") - Date.now()) / 864e5) : null;
  const fmt = d => { try { return new Date(d + "T12:00:00").toLocaleDateString(en() ? "en-GB" : "ar-IQ", {day: "numeric", month: "long", year: "numeric"}); } catch (e) { return d; } };
  const ST = {open: ["🟢 مفتوح للتقديم", "🟢 Open", "#16a34a"], running: ["🔵 جارٍ (التقديم مغلق)", "🔵 Running (entries closed)", "#2563eb"],
    check: ["🟡 راجع موعد الدورة القادمة", "🟡 Check the next round", "#b7791f"], soon: ["🟣 يُعلن قريباً", "🟣 Coming soon", "#7c3aed"], closed: ["⚪ مغلق", "⚪ Closed", "#6b7280"]};
  const load = () => fetch("/assets/challenges.json", {cache: "no-cache"}).then(r => r.json());

  const CSS = `
.chx-k{display:inline-block;font-size:12px;font-weight:700;padding:2px 9px;border-radius:999px;color:#fff}
.chx-card{border:1px solid var(--line,rgba(127,127,127,.3));border-radius:14px;padding:16px 18px;background:var(--bg,#fff);display:flex;flex-direction:column;gap:8px}
.chx-card h3{margin:0;font-size:18px;line-height:1.4}.chx-card .org{font-size:13.5px;opacity:.8}.chx-card p{margin:0;line-height:1.7}
.chx-prize{font-weight:800;color:#b8571f;font-size:16px}.chx-cd{font-weight:700}.chx-cd.urgent{color:#d32f2f}
.chx-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,330px),1fr));gap:14px}
.chx-tabs{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0 16px}.chx-tabs button{font:inherit;font-weight:700;padding:8px 14px;border-radius:999px;border:1.5px solid var(--line,rgba(127,127,127,.4));background:transparent;color:inherit;cursor:pointer}
.chx-tabs button.on{background:#0b4f6c;border-color:#0b4f6c;color:#fff}
/* home page spotlight */
#spot{max-width:1100px;margin:14px auto 0;padding:0 max(2vw,12px);display:grid;grid-template-columns:1.25fr 1fr;gap:14px}
@media(max-width:820px){#spot{grid-template-columns:1fr}}
.sp{position:relative;overflow:hidden;border-radius:18px;color:#fff;padding:18px 20px 16px;min-height:190px;display:flex;flex-direction:column;gap:8px;box-shadow:0 10px 30px rgba(0,0,0,.18);text-decoration:none}
.sp.disc{background:radial-gradient(120% 140% at 100% 0%,#1d8fb8 0%,#0b4f6c 45%,#0a2433 100%)}
.sp.prob{background:radial-gradient(120% 140% at 0% 0%,#f0a36b 0%,#b8571f 45%,#5a240a 100%)}
.sp::after{content:"";position:absolute;inset:-40%;background:conic-gradient(from 0deg,transparent 0 70%,rgba(255,255,255,.14) 80%,transparent 90%);animation:spspin 9s linear infinite;pointer-events:none}
@keyframes spspin{to{transform:rotate(1turn)}}
.sp .bdg{align-self:flex-start;font-size:12.5px;font-weight:800;letter-spacing:.3px;padding:4px 11px;border-radius:999px;background:rgba(255,255,255,.18);border:1px solid rgba(255,255,255,.35);animation:sppulse 2s ease-in-out infinite;position:relative;z-index:1}
@keyframes sppulse{0%,100%{box-shadow:0 0 0 0 rgba(255,255,255,.45)}50%{box-shadow:0 0 0 7px rgba(255,255,255,0)}}
.sp h3{margin:2px 0 0;font-size:clamp(18px,2.4vw,23px);line-height:1.35;position:relative;z-index:1}
.sp p{margin:0;opacity:.93;line-height:1.65;position:relative;z-index:1;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.sp .ft{margin-top:auto;display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;justify-content:space-between;font-size:13px;position:relative;z-index:1}
.sp .go{font-weight:800;background:#fff;color:#0b4f6c;padding:6px 14px;border-radius:999px;text-decoration:none}.sp.prob .go{color:#8a3c12}
.sp .big{font-size:clamp(22px,3vw,30px);font-weight:900;position:relative;z-index:1}
.sp .dots{display:flex;gap:5px}.sp .dots i{width:7px;height:7px;border-radius:50%;background:rgba(255,255,255,.4)}.sp .dots i.on{background:#fff;width:18px;border-radius:5px}
.sp .fade{animation:spfade .6s ease}@keyframes spfade{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
@media(prefers-reduced-motion:reduce){.sp::after,.sp .bdg{animation:none}}`;
  const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);

  const card = x => { const s = ST[x.status] || ST.check, n = days(x.deadline);
    return `<article class="chx-card"><div style="display:flex;gap:6px;flex-wrap:wrap"><span class="chx-k" style="background:${s[2]}">${bi(s[0], s[1])}</span></div>
      <h3>${T(x.title)}</h3><div class="org">🏢 ${esc(x.org || "")}</div>
      ${x.prize ? `<div class="chx-prize">💰 ${T(x.prize)}</div>` : ""}
      ${x.deadline ? `<div class="chx-cd${n !== null && n <= 14 ? " urgent" : ""}">⏳ ${n > 0 ? bi(`باقي ${n} يوماً`, `${n} days left`) : bi("انتهى الموعد", "Deadline passed")} · ${bi("آخر موعد", "Deadline")} ${fmt(x.deadline)}</div>` : ""}
      <p>${T(x.sum)}</p><a class="tbtn" href="${esc(x.url)}" target="_blank" rel="noopener" style="align-self:flex-start">${bi("التفاصيل والتقديم في المصدر ←", "Details and entry at the source →")}</a></article>`; };

  // ---------- the /challenges/ page ----------
  async function page(root) {
    let d; try { d = await load(); } catch (e) { root.innerHTML = `<p class="msg err">${bi("تعذّر تحميل القائمة.", "Could not load the list.")}</p>`; return; }
    const items = d.items.slice().sort((a, b) => (days(a.deadline) ?? 9e9) - (days(b.deadline) ?? 9e9));
    const TABS = [["open", "🏆 تحديات وجوائز", "🏆 Challenges & prizes", items.filter(x => x.kind === "challenge")],
      ["stu", "🎓 مسابقات طلابية", "🎓 Student competitions", items.filter(x => x.kind === "student")],
      ["problems", "🌍 مشاكل عالمية تنتظر حلاً", "🌍 Global problems", items.filter(x => x.kind === "problem")],
      ["found", "🆕 رُصد تلقائياً", "🆕 Noticed automatically", d.found || []],
      ["watch", "🏢 الشركات والمنصات المراقبة", "🏢 Watched companies", d.watch || []]];
    const want = (location.hash || "").slice(1), first = TABS.some(t => t[0] === want) ? want : "open";
    root.innerHTML = `<div class="chx-tabs">${TABS.map(([k, a, e, l]) => `<button type="button" data-t="${k}"${k === first ? ' class="on"' : ""}>${bi(a, e)} (${l.length})</button>`).join("")}</div><div id="chx-body"></div>
      <p class="note" style="margin-top:18px">🔄 ${bi("تُفحص صفحات الشركات والمنصات تلقائياً كل يوم.", "The companies' and platforms' pages are checked automatically every day.")} ${d.checked ? bi(`آخر فحص: ${fmt(d.checked.date)}.`, `Last check: ${fmt(d.checked.date)}.`) : ""}</p>`;
    const show = k => { const t = TABS.find(x => x[0] === k), b = $("chx-body");
      root.querySelectorAll("[data-t]").forEach(x => x.classList.toggle("on", x.dataset.t === k)); history.replaceState(null, "", "#" + k);
      if (k === "found") b.innerHTML = t[3].length ? `<p class="note">${bi("روابط رصدها الفحص اليومي في صفحات الشركات والمنصات. العناوين بلغة المصدر؛ تحقّق من الشروط والمواعيد في الرابط.", "Links the daily check noticed; titles are in the source's language; check terms and dates at the link.")}</p>
        <div class="chx-grid">${t[3].map(f => `<article class="chx-card"><span class="chx-k" style="background:#0b4f6c;align-self:flex-start">🆕 ${fmt(f.seen)}</span><h3 dir="auto">${esc(f.title)}</h3><div class="org">🔎 ${esc(f.source)}</div><a class="tbtn" href="${esc(f.url)}" target="_blank" rel="noopener" style="align-self:flex-start">${bi("فتح المصدر ←", "Open the source →")}</a></article>`).join("")}</div>`
        : `<p class="note">${bi("لم يُرصد شيء جديد بعد. يعمل الفحص التلقائي مرة كل يوم.", "Nothing noticed yet; the automatic check runs once a day.")}</p>`;
      else if (k === "watch") b.innerHTML = `<div class="chx-grid">${t[3].map(w => `<article class="chx-card"><h3>🏢 ${esc(w.name)}</h3><a href="${esc(w.url)}" target="_blank" rel="noopener" dir="ltr" style="word-break:break-all">${esc(w.url)}</a></article>`).join("")}</div>`;
      else b.innerHTML = t[3].length ? `<div class="chx-grid">${t[3].map(card).join("")}</div>` : `<p class="note">${bi("لا شيء هنا الآن.", "Nothing here right now.")}</p>`; };
    root.querySelectorAll("[data-t]").forEach(b => b.onclick = () => show(b.dataset.t));
    show(first);
  }

  // ---------- home page spotlight ----------
  function rotor(el, list, draw, ms) {
    if (!list.length) { el.remove(); return; }
    let i = 0, t = null, paused = false;
    const go = n => { i = (n + list.length) % list.length; el.innerHTML = draw(list[i]) + `<div class="ft" style="justify-content:flex-end;margin-top:2px"><span class="dots">${list.map((_, k) => `<i${k === i ? ' class="on"' : ""}></i>`).join("")}</span></div>`; };
    const tick = () => { if (!paused && !document.hidden) go(i + 1); };
    el.addEventListener("mouseenter", () => paused = true); el.addEventListener("mouseleave", () => paused = false);
    go(0); t = setInterval(tick, ms);
  }
  async function spot(box) {
    const disc = Array.isArray(window.DISC) ? [...window.DISC].sort((a, b) => a[0] < b[0] ? 1 : -1).slice(0, 6) : [];
    box.innerHTML = `<div class="sp disc" id="sp-d"></div><div class="sp prob" id="sp-p"></div>`;
    rotor($("sp-d"), disc, d => `<div class="fade" style="display:contents"><span class="bdg">🔬 ${bi("اكتشاف علمي جديد", "New scientific discovery")}</span>
      <h3>${bi(esc(d[3]), esc(d[4]))}</h3><p>${bi(esc(d[5]), esc(d[6]))}</p>
      <div class="ft"><span>📅 ${esc(d[0])} · ${esc(d[1])}</span><a class="go" href="${esc(d[2])}" target="_blank" rel="noopener">${bi("اقرأ الاكتشاف ←", "Read it →")}</a></div></div>`, 7000);
    let d = null; try { d = await load(); } catch (e) {}
    const pool = d ? d.items.filter(x => x.kind === "problem" || x.status === "open") : [];
    rotor($("sp-p"), pool, x => { const n = days(x.deadline);
      return `<div class="fade" style="display:contents"><span class="bdg">${x.kind === "problem" ? "🌍 " + bi("مشكلة عالمية تنتظر حلاً", "A global problem awaiting a solution") : "🏆 " + bi("تحدٍّ مفتوح بجائزة", "Open challenge with a prize")}</span>
        <h3>${T(x.title)}</h3>${x.prize ? `<div class="big">💰 ${T(x.prize)}</div>` : ""}
        <div class="ft"><span>🏢 ${esc(x.org)}${n > 0 ? ` · ⏳ ${bi(`باقي ${n} يوماً`, `${n} days left`)}` : ""}</span><a class="go" href="/challenges/#${x.kind === "problem" ? "problems" : x.kind === "student" ? "stu" : "open"}">${bi("كل التحديات ←", "All challenges →")}</a></div></div>`; }, 8000);
  }

  const go = () => { const r = $("chx-root"); if (r) page(r); const s = $("spot"); if (s) spot(s); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go); else go();
})();
