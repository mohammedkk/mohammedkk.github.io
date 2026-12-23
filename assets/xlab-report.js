/* Experiment reports for the advanced virtual labs — University of Wasit EE portal.
   Stage photos of the bench (taken at every recorded reading or on demand, kept per experiment in IndexedDB),
   and a full report per experiment: student details, aim, theory, connections, procedure, stage photos,
   results with theoretical values and errors, calculations, a chart, the task checklist, and a discussion section.
   Exports: print / PDF, Word (.doc, MHTML with embedded pictures) and Excel (.xlsx written here, no library).
   Designed by Mohammed Hamzah Khudhur. */
(function () {
'use strict';
const L = () => (document.documentElement.dataset.lang === 'en' ? 1 : 0);
const tx = p => (Array.isArray(p) ? p[L()] : (p == null ? '' : String(p)));
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const strip = s => String(s).replace(/[\u2066-\u2069]/g, '');
const fmt = (v, d) => (typeof v === 'number' ? (isFinite(v) ? (d != null ? v.toFixed(d) : String(+v.toPrecision(6))) : (v > 0 ? '∞' : '—')) : v == null ? '—' : strip(tx(v)));
const MAXS = 16;

/* ---------- IndexedDB for stage photos ---------- */
let dbp = null;
function db() { if (!dbp) dbp = new Promise(res => { try { const r = indexedDB.open('mhk-xshots', 1); r.onupgradeneeded = () => r.result.createObjectStore('s'); r.onsuccess = () => res(r.result); r.onerror = () => res(null); } catch (e) { res(null); } }); return dbp; }
async function idbGet(k) { const d = await db(); if (!d) return null; return new Promise(res => { try { const q = d.transaction('s').objectStore('s').get(k); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); } catch (e) { res(null); } }); }
async function idbSet(k, v) { const d = await db(); if (!d) return; try { d.transaction('s', 'readwrite').objectStore('s').put(v, k); } catch (e) {} }

const cur = () => window.XLAB && window.XLAB.cur;
/* A lab plugs in with XLABR.use(adapter). The adapter returns plain data; strings may be [ar, en] pairs.
   {id, eid(), idx(), title(), aim(), theory(), steps(), conn(), cols(), rows(), tasks(), extra(), parts(), tol} */
let AD = null;
function xlabAdapter() {
  const c = cur(); if (!c) return null;
  return {
    id: c.lab.id, eid: () => c.E.id, idx: () => c.lab.exps.indexOf(c.E) + 1, title: () => c.E.t, aim: () => c.E.aim, theory: () => c.E.note, tol: c.E.tol,
    steps: () => { const out = []; c.steps().forEach(s => { const t = strip(tx(s.t)); if (s.rec) { if (out.length) out[out.length - 1] += T(' ← ثم سجّل القراءة', ' → then record the reading'); else out.push(t); } else if (!(s.wait && t.length < 16)) out.push(t); }); return out; },
    conn: () => (c.E.w || []).map(([a, b]) => `${strip(c.lab.jl(a)[L()])} ↔ ${strip(c.lab.jl(b)[L()])}`),
    cols: () => c.E.cols || [], rows: () => c.rows[c.E.id] || [],
    tasks: () => { c.checklist(); return liTasks('#xchk li'); }, parts: () => [document.getElementById('xpanel')],
    circuit: () => (c.lab.circuit && window.SCHEM ? c.lab.circuit(c.E, window.SCHEM) : null), setupPic: c.preview ? (() => c.preview(() => grab())) : null,
    step: () => { const st = c.steps()[Math.max(0, c.gi - 1)]; return st ? st.t : null; }
  };
}
function liTasks(sel) { return [...document.querySelectorAll(sel)].map(li => ({ok: li.classList.contains('ok'), t: li.textContent.replace(/^\s*[✅⬜⚙️❌☑️✔️]+\s*/u, '').trim()})); }
function A() { return AD || xlabAdapter(); }
const call = (f, d) => { try { const v = f ? f() : d; return v == null ? d : v; } catch (e) { return d; } };
function D() {
  const a = A(); if (!a) return null;
  return {a, id: a.id, eid: call(a.eid, ''), idx: call(a.idx, 1), title: call(a.title, ''), aim: call(a.aim, ''), theory: call(a.theory, ''), steps: call(a.steps, []), conn: call(a.conn, []),
    cols: call(a.cols, []), rows: call(a.rows, []), tasks: call(a.tasks, []), extra: call(a.extra, []), tol: a.tol != null ? a.tol : 0.05, q: call(a.q, null), circuit: call(a.circuit, null), setupPic: a.setupPic || null,
    url: `mohammedkk.github.io${location.pathname}${a.urlq ? call(a.urlq, '') : (a.eid ? '?e=' + call(a.eid, '') : '')}`};
}
const key = () => { const a = A(); return a ? `${a.id}:${call(a.eid, '')}` : ''; };
let shots = [], shotsKey = '';
async function load() { const k = key(); if (!k || k === shotsKey) return; shotsKey = k; shots = []; const v = await idbGet(k); if (shotsKey === k && v) shots = v; badge(); }
/* pictures of the live drawing: SVG with computed styles and embedded images, or a canvas */
const imgCache = new Map();
async function dataUrl(href) {
  if (!href || href.startsWith('data:')) return href;
  if (imgCache.has(href)) return imgCache.get(href);
  const p = fetch(href).then(r => r.blob()).then(b => new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => res(href); fr.readAsDataURL(b); })).catch(() => href);
  imgCache.set(href, p); return p;
}
const STY = ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-linecap', 'stroke-opacity', 'opacity', 'fill-opacity', 'font-size', 'font-weight', 'text-anchor', 'dominant-baseline', 'paint-order', 'display', 'visibility'];
async function svgString(el) {
  const vb = el.viewBox && el.viewBox.baseVal && el.viewBox.baseVal.width ? el.viewBox.baseVal : null;
  const w = vb ? vb.width : el.clientWidth || 1000, h = vb ? vb.height : el.clientHeight || 600;
  const c = el.cloneNode(true), src = el.querySelectorAll('*'), dst = c.querySelectorAll('*');
  for (let i = 0; i < src.length; i++) if (src[i].getAttribute && src[i].getAttribute('class')) { const cs = getComputedStyle(src[i]); STY.forEach(k => { const v = cs.getPropertyValue(k); if (v) dst[i].style.setProperty(k, v); }); }
  for (const im of c.querySelectorAll('image')) { const hr = im.getAttribute('href') || im.getAttribute('xlink:href'); if (hr && !hr.startsWith('data:')) { im.setAttribute('href', await dataUrl(new URL(hr, location.href).href)); im.removeAttribute('xlink:href'); } }
  c.setAttribute('width', w); c.setAttribute('height', h); c.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); c.removeAttribute('style');
  c.querySelectorAll('.sel').forEach(e => e.classList.remove('sel'));
  const st = document.createElementNS('http://www.w3.org/2000/svg', 'style'); st.textContent = 'text{font-family:Tahoma,"Segoe UI",Arial,"Noto Sans Arabic",sans-serif}'; c.insertBefore(st, c.firstChild);
  return {s: new XMLSerializer().serializeToString(c), w, h};
}
function loadImg(src) { return new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; }); }
async function grab() {
  const parts = (call(A().parts, []) || []).filter(Boolean), out = 1500, pics = [];
  for (const el of parts) {
    if (el.tagName && el.tagName.toLowerCase() === 'canvas') { try { const i = await loadImg(el.toDataURL('image/png')); if (i) pics.push(i); } catch (e) {} }
    else if (el.tagName && el.tagName.toLowerCase() === 'svg') { const g = await svgString(el), url = URL.createObjectURL(new Blob([g.s], {type: 'image/svg+xml'})); const i = await loadImg(url); URL.revokeObjectURL(url); if (i) { i._w = g.w; i._h = g.h; pics.push(i); } }
  }
  if (!pics.length) return null;
  const hs = pics.map(i => Math.round(out * (i._h || i.height) / (i._w || i.width))), cv = document.createElement('canvas');
  cv.width = out; cv.height = hs.reduce((a, b) => a + b, 0) + 12 * (pics.length - 1);
  const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
  let y = 0; pics.forEach((i, k) => { g.drawImage(i, 0, y, out, hs[k]); y += hs[k] + 12; });
  return {img: cv.toDataURL('image/jpeg', 0.86), w: cv.width, h: cv.height};
}
function capRow(n) {
  const d = D(); if (!d) return ''; const r = d.rows[n - 1]; if (!r) return '';
  return d.cols.slice(0, 4).map((col, k) => `${strip(tx(col.h))} = ${fmt(r[k][0], col.d)}${col.u ? ' ' + col.u : ''}`).join(' · ');
}
let snapQ = Promise.resolve();
function snap(cap) {
  const a = A(); if (!a) return;
  const k = key(), step = call(a.step, null);
  snapQ = snapQ.then(async () => {
    const g = await grab(); if (!g) return;
    if (k !== shotsKey) { shotsKey = k; shots = (await idbGet(k)) || []; }
    shots.push({img: g.img, w: g.w, h: g.h, cap: cap || [`لقطة ${shots.length + 1}`, `Snapshot ${shots.length + 1}`], step, t: Date.now()});
    if (shots.length > MAXS) shots.splice(1, 1);
    idbSet(k, shots); badge();
  });
  return snapQ;
}
function badge() { document.querySelectorAll('.xshotn').forEach(b => { b.textContent = shots.length ? `(${shots.length})` : ''; }); const b = document.getElementById('xshotn'); if (b) b.textContent = shots.length ? `(${shots.length})` : ''; }

/* ---------- pictures ---------- */
function toJpeg(svgStr, w, h, out) {
  return new Promise(res => {
    const img = new Image(), url = URL.createObjectURL(new Blob([svgStr], {type: 'image/svg+xml'}));
    img.onload = () => { const cv = document.createElement('canvas'); cv.width = out; cv.height = Math.round(out * h / w); const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url); res(cv.toDataURL('image/jpeg', 0.86)); };
    img.onerror = () => { URL.revokeObjectURL(url); res(null); };
    img.src = url;
  });
}
function chartSvg(cols, rs) {
  const num = cols.map((c, k) => k).filter(k => rs.length && rs.every(r => typeof r[k][0] === 'number' && isFinite(r[k][0])));
  if (num.length < 2 || rs.length < 2) return null;
  const xk = num[0], cand = num.slice(1), wt = cand.filter(k => cols[k].th), ys = wt.length ? wt.slice(0, 2) : cand.slice(-2), W = 900, H = 460, m = {l: 90, r: 30, t: 40, b: 70};
  const xs = rs.map(r => r[xk][0]), all = [];
  ys.forEach(k => rs.forEach(r => { all.push(r[k][0]); if (typeof r[k][1] === 'number') all.push(r[k][1]); }));
  let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(0, ...all), y1 = Math.max(...all); const mn = Math.min(...all); if (mn > 0 && mn > 0.3 * y1) y0 = mn - 0.15 * (y1 - mn || mn * 0.1); if (x0 === x1) { x0 -= 1; x1 += 1; } if (y0 === y1) y1 = y0 + 1; y1 += (y1 - y0) * 0.08;
  const X = v => m.l + (W - m.l - m.r) * (v - x0) / (x1 - x0), Y = v => H - m.b - (H - m.t - m.b) * (v - y0) / (y1 - y0);
  const col = ['#1f5fbf', '#c0392b'];
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><style>text{font-family:Tahoma,Arial,sans-serif}</style><rect width="${W}" height="${H}" fill="#fff"/>`;
  for (let i = 0; i <= 5; i++) { const yv = y0 + (y1 - y0) * i / 5, xv = x0 + (x1 - x0) * i / 5; s += `<line x1="${m.l}" y1="${Y(yv)}" x2="${W - m.r}" y2="${Y(yv)}" stroke="#e3e7ea"/><text x="${m.l - 8}" y="${Y(yv) + 5}" font-size="15" text-anchor="end" fill="#444">${+yv.toPrecision(3)}</text><text x="${X(xv)}" y="${H - m.b + 24}" font-size="15" text-anchor="middle" fill="#444">${+xv.toPrecision(3)}</text>`; }
  s += `<rect x="${m.l}" y="${m.t}" width="${W - m.l - m.r}" height="${H - m.t - m.b}" fill="none" stroke="#888"/>`;
  const order = rs.map((r, i) => i).sort((a, b) => xs[a] - xs[b]);
  ys.forEach((k, j) => {
    s += `<path d="${order.map((i, n) => (n ? 'L' : 'M') + X(xs[i]).toFixed(1) + ' ' + Y(rs[i][k][0]).toFixed(1)).join('')}" stroke="${col[j]}" stroke-width="3" fill="none"/>` + order.map(i => `<circle cx="${X(xs[i])}" cy="${Y(rs[i][k][0])}" r="5" fill="${col[j]}"/>`).join('');
    if (rs.every(r => typeof r[k][1] === 'number')) s += `<path d="${order.map((i, n) => (n ? 'L' : 'M') + X(xs[i]).toFixed(1) + ' ' + Y(rs[i][k][1]).toFixed(1)).join('')}" stroke="${col[j]}" stroke-width="2" stroke-dasharray="8 6" fill="none" opacity=".8"/>`;
  });
  const lab = c => strip(tx(c.h)) + (c.u ? ` (${c.u})` : '');
  s += `<text x="${(m.l + W - m.r) / 2}" y="${H - 18}" font-size="17" text-anchor="middle" font-weight="700">${esc(lab(cols[xk]))}</text>`;
  ys.forEach((k, j) => { s += `<rect x="${m.l + 10 + j * 330}" y="12" width="22" height="6" fill="${col[j]}"/><text x="${m.l + 40 + j * 330}" y="20" font-size="15" fill="#222">${esc(lab(cols[k]))}${cols[k].th ? (L() ? ' (dashed: theory)' : ' (المتقطع: النظري)') : ''}</text>`; });
  return s + '</svg>';
}

/* ---------- report content ---------- */
const T = (ar, en) => (L() ? en : ar);
function labTitle() { const h = document.querySelector('h1'); if (!h) return (A() || {}).id || ''; const sp = h.querySelector(`span[lang="${L() ? 'en' : 'ar'}"]`); return strip(((h.firstChild && h.firstChild.nodeType === 3 ? h.firstChild.textContent : '') + (sp ? sp.textContent : h.textContent))).trim(); }
function prof() { try { return JSON.parse(localStorage.getItem('mhk-prof') || 'null'); } catch (e) { return null; } }
// the profile (My page) fills the name, number/group and year; what is typed here is only a fallback
function info() { let o = {}; try { o = JSON.parse(localStorage.getItem('mhk-x-student') || '{}'); } catch (e) {} const p = prof();
  if (p) { if (p.name) o.name = p.name; if (p.id) o.id = p.id; if (p.stage) o.stage = p.stage; } return o; }
function stats(d) {
  const cols = d.cols, rs = d.rows;
  const tol = col => (col.tol != null ? col.tol : d.tol);
  let n = 0, ok = 0, mx = 0, sum = 0, cnt = 0;
  const per = cols.map(col => ({col, errs: []}));
  rs.forEach(r => cols.forEach((col, k) => {
    const v = r[k][0], th = r[k][1]; if (!col.th || th == null) return;
    if (typeof v === 'number' && typeof th === 'number') { n++; const e = th ? Math.abs(v - th) / Math.abs(th) * 100 : Math.abs(v - th); const good = Math.abs(v - th) <= tol(col) * Math.abs(th) + (col.ta || 0); if (good) ok++; per[k].errs.push(e); if (isFinite(e)) { mx = Math.max(mx, e); sum += e; cnt++; } }
    else { n++; if (tx(v) === tx(th)) ok++; }
  }));
  return {n, ok, mx, cnt, mean: cnt ? sum / cnt : 0, per, tol};
}
async function model() {
  await snapQ;
  const d = D(), cols = d.cols, rs = d.rows, st = stats(d), me = info();
  const M = {rtl: !L(), lab: labTitle(), sub: (() => { const e = document.querySelector('p.sub'); if (!e) return ''; const sp = e.querySelector(`span[lang="${L() ? 'en' : 'ar'}"]`); return strip((sp || e).textContent).trim(); })(), idx: d.idx, et: strip(tx(d.title)), name: `${d.id}-${d.eid || 'lab'}-report`, url: d.url};
  M.uni = T('جامعة واسط — كلية الهندسة — قسم الهندسة الكهربائية', 'University of Wasit — College of Engineering — Department of Electrical Engineering');
  M.head = d.a.noIdx ? `${T('تقرير التجربة', 'Experiment report')}: ${M.et}` : `${T('تقرير التجربة', 'Experiment report')} ${M.idx}: ${M.et}`;
  M.meta = [[T('اسم الطالب', 'Student name'), me.name || '', T('الرقم / الشعبة', 'ID / group'), me.id || ''], [T('المرحلة', 'Stage'), me.stage || '', T('التاريخ', 'Date'), new Date().toLocaleDateString(L() ? 'en-GB' : 'ar-IQ')], [T('المشرف', 'Supervisor'), me.sup || '', T('المختبر', 'Lab'), M.lab]];
  M.aim = strip(tx(d.aim)); M.note = strip(tx(d.theory));
  if (d.circuit && window.SCHEM) { try { const g = window.SCHEM.draw(d.circuit); if (g) { const sc = Math.min(2, 1800 / g.w); M.circ = {h: T('الدائرة العملية', 'The practical circuit'), src: await toJpeg(g.s || g.svg, g.w, g.h, Math.round(g.w * sc)), w: g.w, h2: g.h, cap: T('مخطط الدائرة المطلوب تنفيذها قبل التوصيل', 'Diagram of the circuit to build, before wiring'), note: d.circuit.note ? strip(tx(d.circuit.note)) : ''}; } } catch (er) { console.error(er); } }
  if (d.setupPic) { try { const g = await d.setupPic(grab); if (g) M.wired = {src: g.img, w: g.w, h2: g.h, cap: T('المنضدة موصولة حسب التجربة قبل التشغيل', 'The bench wired for the experiment, before switching on')}; } catch (er) { console.error(er); } }
  if (!M.circ && M.wired) { M.circ = Object.assign({h: T('الدائرة العملية', 'The practical circuit')}, M.wired); M.wired = null; }
  M.conn = d.conn.map(x => strip(tx(x))); M.steps = d.steps.map(x => strip(tx(x)));
  const fin = await grab(), list = shots.concat(fin ? [{img: fin.img, w: fin.w, h: fin.h, cap: ['الحالة النهائية للمنضدة', 'Final state of the bench']}] : []);
  M.shots = [];
  for (const sh of list) { let src = sh.img, w = sh.w, h = sh.h; if (!src && sh.svg) { const vb = (sh.svg.match(/width="(\d+)" height="(\d+)"/) || [0, 2000, 1330]); w = 1500; h = Math.round(1500 * vb[2] / vb[1]); src = await toJpeg(sh.svg, +vb[1], +vb[2], 1500); } if (src) M.shots.push({src, w, h, cap: strip(tx(sh.cap)) + (sh.step ? ` — ${strip(tx(sh.step))}` : '')}); }
  M.extra = (d.extra || []).map(x => ({h: strip(tx(x.h)), head: x.head.map(v => strip(tx(v))), rows: x.rows.map(r => r.map(v => strip(tx(v))))}));
  const ch = d.a.noChart ? null : chartSvg(cols, rs); M.chart = ch ? {src: await toJpeg(ch, 900, 460, 900), w: 900, h: 460} : null;
  M.thead = ['#']; cols.forEach(col => { M.thead.push(strip(tx(col.h)) + (col.u ? ` (${col.u})` : '')); if (col.th) { const k = cols.indexOf(col), str = rs.some(r => r[k] && r[k][1] != null && typeof r[k][1] !== 'number'); M.thead.push(str ? T('المتوقع', 'Expected') : T('النظري', 'Theory'), str ? T('المطابقة', 'Match') : T('الخطأ %', 'Error %')); } });
  M.trows = rs.map((r, i) => { const row = [{v: String(i + 1)}]; cols.forEach((col, k) => { const v = r[k][0], th = r[k][1]; row.push({v: fmt(v, col.d)}); if (col.th) { let e = '—', bad = false; if (typeof v === 'number' && typeof th === 'number' && th) { e = (Math.abs(v - th) / Math.abs(th) * 100).toFixed(2); bad = !(Math.abs(v - th) <= st.tol(col) * Math.abs(th) + (col.ta || 0)); } else if (th != null) { bad = tx(v) !== tx(th); e = bad ? '✗' : '✓'; } row.push({v: fmt(th, col.d)}, {v: e, bad, ok: !bad}); } }); return row; });
  M.calc = [];
  st.per.filter(p => p.col.th && p.errs.length).forEach(p => {
    const k = cols.indexOf(p.col), r0 = rs.find(r => typeof r[k][0] === 'number' && typeof r[k][1] === 'number'), nm = strip(tx(p.col.h)), u = p.col.u ? ' ' + p.col.u : '';
    const mean = p.errs.reduce((a, b) => a + b, 0) / p.errs.length, mx = Math.max(...p.errs);
    M.calc.push({h: nm, eq: r0 ? `Error % = |${nm}(meas) − ${nm}(th)| / |${nm}(th)| × 100 = |${fmt(r0[k][0], p.col.d)} − ${fmt(r0[k][1], p.col.d)}| / ${fmt(Math.abs(r0[k][1]), p.col.d)} × 100 = ${(Math.abs(r0[k][0] - r0[k][1]) / Math.abs(r0[k][1] || 1) * 100).toFixed(2)} %` : '',
      p: T(`متوسط الخطأ النسبي لـ ${nm} = ${mean.toFixed(2)}%، وأكبر خطأ = ${mx.toFixed(2)}%، وحدّ القبول = ${(st.tol(p.col) * 100).toFixed(1)}%${p.col.ta ? ` + ${p.col.ta}${u}` : ''}.`, `Mean relative error of ${nm} = ${mean.toFixed(2)} %, largest = ${mx.toFixed(2)} %, acceptance limit = ${(st.tol(p.col) * 100).toFixed(1)} %${p.col.ta ? ` + ${p.col.ta}${u}` : ''}.`)});
  });
  if (!M.calc.length && st.n) M.calc.push({h: T('مطابقة النتائج العملية بالمتوقعة', 'Measured against expected'), eq: '', p: T(`قورنت ${st.n} قيمة عملية بقيمها المتوقعة نظرياً، فطابقت منها ${st.ok} (${Math.round(100 * st.ok / st.n)}%).${st.ok < st.n ? ' الصفوف غير المطابقة مؤشرة في جدول النتائج ويجب مراجعة التوصيل أو الحالة عندها.' : ''}`, `${st.n} measured values were compared with their expected values; ${st.ok} matched (${Math.round(100 * st.ok / st.n)} %).${st.ok < st.n ? ' Mismatching rows are marked in the results table; check the wiring or the state there.' : ''}`)});
  M.tasks = d.tasks.map(t => ({ok: !!t.ok, t: strip(tx(t.t))}));
  const pct = st.n ? Math.round(100 * st.ok / st.n) : null, td = M.tasks.filter(t => t.ok).length;
  M.concl = rs.length ? T(`سُجّلت ${rs.length} قراءة. ${st.n ? `قورنت ${st.n} قيمة بالحساب النظري، منها ${st.ok} ضمن حدود الخطأ المقبول (${pct}%)${st.cnt ? `، بمتوسط خطأ ${st.mean.toFixed(2)}% وأكبر خطأ ${st.mx.toFixed(2)}%` : ''}.` : ''} أُنجزت ${td} من ${M.tasks.length} مهام التحقق.`, `${rs.length} readings were recorded. ${st.n ? `${st.n} values were compared with theory, ${st.ok} within the accepted error (${pct} %)${st.cnt ? `, mean error ${st.mean.toFixed(2)} % and largest ${st.mx.toFixed(2)} %` : ''}.` : ''} ${td} of ${M.tasks.length} check tasks were completed.`) : T('لم تُسجّل قراءات بعد.', 'No readings were recorded yet.');
  M.q = d.q && d.q.length ? d.q.map(x => strip(tx(x))) : [T('قارن النتائج العملية بالنظرية، وفسّر سبب أي فرق.', 'Compare the measured and theoretical results and explain any difference.'), T('ما مصادر الخطأ المحتملة لو أُجريت التجربة على أجهزة حقيقية؟', 'What error sources would a real bench add?'), T('ماذا تستنتج من المخطط البياني؟', 'What do you conclude from the chart?')];
  M.H = [T('الهدف', 'Aim'), T('الأساس النظري', 'Theory'), M.conn.length ? T('الدائرة والتوصيلات', 'Circuit and connections') : T('الأجهزة', 'Equipment'), T('خطوات العمل', 'Procedure'), T('صور مراحل العمل', 'Pictures of the work stages'), T('النتائج', 'Results'), T('الحسابات', 'Calculations'), T('مهام التحقق', 'Check tasks'), T('المناقشة والاستنتاج', 'Discussion and conclusion')];
  M.equip = T('المحاكي الافتراضي للمختبر بالأجهزة الظاهرة في الصور أدناه.', 'The virtual lab simulator, with the equipment shown in the pictures below.');
  M.nocalc = T('لا توجد قيم نظرية للمقارنة في هذه التجربة؛ نوقشت النتائج بالمشاهدة ومهام التحقق.', 'This experiment has no theoretical values to compare; results are discussed through observation and the task list.');
  M.fig = T('شكل', 'Figure'); M.chcap = T('المخطط البياني للنتائج (الخط المتقطع: القيم النظرية)', 'Chart of the results (dashed: theoretical values)');
  M.sig = [T('توقيع الطالب', 'Student signature'), T('توقيع المشرف والدرجة', 'Supervisor signature and mark')];
  M.foot = T('أُنشئ من المختبر الافتراضي — بوابة الهندسة الكهربائية', 'Generated by the virtual lab — Electrical Engineering Hub');
  M.norows = T('لم تُسجّل قراءات.', 'No readings recorded.');
  return M;
}
const CSS = `body{font-family:Tahoma,"Segoe UI",Arial,sans-serif;color:#1b2a33;margin:0;background:#eef1f4}
  .pg{max-width:900px;margin:0 auto;background:#fff;padding:36px 44px}
  h1{font-size:24px;margin:6px 0;color:#0f3a52;text-align:center}h2{font-size:18px;color:#fff;background:#0f3a52;padding:6px 12px;border-radius:6px;margin:26px 0 10px;-webkit-print-color-adjust:exact;print-color-adjust:exact}h4{margin:12px 0 4px}
  .hd{text-align:center;border-bottom:3px double #0f3a52;padding-bottom:10px}.hd p{margin:3px 0}
  table{border-collapse:collapse;width:100%;font-size:13px;margin:6px 0}th,td{border:1px solid #9aa7b0;padding:4px 6px;text-align:center}th{background:#e3edf3}
  td.bad{color:#b4261b;font-weight:700}td.ok{color:#1f7a4d}.meta th{width:20%}
  figure{margin:12px auto;text-align:center;page-break-inside:avoid}figure img{max-width:100%;border:1px solid #c3ccd3}figcaption{font-size:12px;color:#444;margin-top:4px}
  .eq{font-family:Consolas,monospace;background:#f4f6f8;padding:6px 10px;border-radius:6px;direction:ltr;text-align:left}
  ol li,ul li{margin:3px 0}.lines div{border-bottom:1px solid #9aa7b0;height:28px}
  .sig{display:flex;justify-content:space-between;margin-top:40px}.sig div{width:40%;border-top:1px solid #333;text-align:center;padding-top:6px}
  .bar{position:sticky;top:0;background:#0f3a52;padding:8px;text-align:center;z-index:5}.bar button{font:inherit;font-weight:700;padding:8px 16px;margin:0 4px;border-radius:8px;border:0;cursor:pointer}
  @media print{.bar{display:none}body{background:#fff}.pg{padding:0;max-width:none}}`;
function html(M) {
  const e = esc; let sn = 0; const n = i => `${++sn}. ${e(M.H[i])}`, nn = t => `${++sn}. ${e(t)}`;
  let b = `<div class="pg"><div class="hd"><p><b>${e(M.uni)}</b></p><p>${e(M.lab)}</p><h1>${e(M.head)}</h1></div>`;
  b += `<table class="meta">${M.meta.map(r => `<tr><th>${e(r[0])}</th><td>${e(r[1])}</td><th>${e(r[2])}</th><td>${e(r[3])}</td></tr>`).join('')}</table>`;
  b += `<h2>${n(0)}</h2><p>${e(M.aim)}</p><h2>${n(1)}</h2><p>${e(M.note)}</p>${M.sub ? `<p style="color:#555">${e(M.sub)}</p>` : ''}`;
  if (M.circ) b += `<h2>${nn(M.circ.h)}</h2><figure><img src="${M.circ.src}" width="${Math.min(680, Math.round(M.circ.w * 0.6))}" alt=""><figcaption>${e(M.circ.cap)}</figcaption></figure>${M.circ.note ? `<p>${e(M.circ.note)}</p>` : ''}`;
  if (M.wired) b += `<figure><img src="${M.wired.src}" width="640" alt=""><figcaption>${e(M.wired.cap)}</figcaption></figure>`;
  b += `<h2>${n(2)}</h2>` + (M.conn.length ? `<ol>${M.conn.map(x => `<li>${e(x)}</li>`).join('')}</ol>` : `<p>${e(M.equip)}</p>`);
  b += `<h2>${n(3)}</h2><ol>${M.steps.map(x => `<li>${e(x)}</li>`).join('')}</ol>`;
  b += `<h2>${n(4)}</h2>` + M.shots.map((s, i) => `<figure><img src="${s.src}" width="640" alt=""><figcaption>${e(M.fig)} ${i + 1}: ${e(s.cap)}</figcaption></figure>`).join('');
  b += `<h2>${n(5)}</h2>` + (M.trows.length ? `<table><tr>${M.thead.map(h => `<th>${e(h)}</th>`).join('')}</tr>${M.trows.map(r => `<tr>${r.map(cl => `<td class="${cl.bad ? 'bad' : cl.ok ? 'ok' : ''}">${e(cl.v)}</td>`).join('')}</tr>`).join('')}</table>` : (M.extra.length ? '' : `<p>${e(M.norows)}</p>`));
  M.extra.forEach(x => { b += `<h4>${e(x.h)}</h4><table><tr>${x.head.map(h => `<th>${e(h)}</th>`).join('')}</tr>${x.rows.map(r => `<tr>${r.map(v => `<td>${e(v)}</td>`).join('')}</tr>`).join('')}</table>`; });
  if (M.chart && M.chart.src) b += `<figure><img src="${M.chart.src}" width="640" alt=""><figcaption>${e(M.chcap)}</figcaption></figure>`;
  b += `<h2>${n(6)}</h2>` + (M.calc.length ? M.calc.map(cx => `<h4>${e(cx.h)}</h4>${cx.eq ? `<p class="eq">${e(cx.eq)}</p>` : ''}<p>${e(cx.p)}</p>`).join('') : `<p>${e(M.nocalc)}</p>`);
  b += `<h2>${n(7)}</h2><ul>${M.tasks.map(t => `<li>${t.ok ? '✅' : '⬜'} ${e(t.t)}</li>`).join('')}</ul>`;
  b += `<h2>${n(8)}</h2><p>${e(M.concl)}</p><ol>${M.q.map(x => `<li>${e(x)}</li>`).join('')}</ol><div class="lines">${'<div></div>'.repeat(6)}</div>`;
  b += `<div class="sig"><div>${e(M.sig[0])}</div><div>${e(M.sig[1])}</div></div><p style="font-size:11px;color:#777;text-align:center;margin-top:24px">${e(M.foot)} · ${e(M.url)}</p></div>`;
  return b;
}

/* ---------- the official stamp: students from level 4 (Expert) get the report as an official portal document ---------- */
function official(M) {
  const SN = window.SiteNav, l = SN && SN.myLevel ? SN.myLevel() : {n: 0}, L = SN && SN.LEVELS && SN.LEVELS.stu;
  if (!(l.role === 'stu' && l.n >= 4 && L)) return '';
  const x = L[l.n - 1], me = info(), id = 'EE-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
  return `<div style="border:2px solid ${x[3]};border-radius:12px;padding:10px 14px;margin:0 0 14px;display:flex;gap:12px;align-items:center;flex-wrap:wrap">
    <div style="font-size:30px">📜</div><div style="flex:1;min-width:220px"><b>${T('تقرير تجربة رسمي · بوابة الهندسة الكهربائية، قسم الهندسة الكهربائية، جامعة واسط', 'Official experiment report · Electrical Engineering Portal, University of Wasit')}</b><br>
    <span>${esc(me.name || '')}</span> · <b style="color:${x[3]}">${x[0]} ${T(x[1], x[2])}</b> · ${T('رمز التقرير', 'Report code')}: <span dir="ltr">${id}</span> · ${new Date().toLocaleDateString(M.rtl ? 'ar-IQ' : 'en-GB')}</div></div>`;
}
/* ---------- exports ---------- */
async function openPrint() {
  const w = window.open('', '_blank'); if (!w) { alert(T('اسمح بالنوافذ المنبثقة لعرض التقرير', 'Allow pop-ups to open the report')); return; }
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"></head><body style="font-family:Tahoma;padding:40px">${T('جارٍ تجهيز التقرير…', 'Preparing the report…')}</body></html>`);
  const M = await model();
  w.document.open();
  w.document.write(`<!doctype html><html lang="${M.rtl ? 'ar' : 'en'}" dir="${M.rtl ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><title>${esc(M.head)}</title><style>${CSS}</style></head><body><div class="bar"><button onclick="print()">🖨️ ${T('طباعة / حفظ PDF', 'Print / save as PDF')}</button><button onclick="close()">✕</button></div>${official(M)}${html(M)}</body></html>`);
  w.document.close();
}
/* .docx writer */
function docx(M) {
  const rtl = M.rtl, x = xe, media = [];
  const run = (t, o) => { o = o || {}; return `<w:r><w:rPr><w:rFonts w:ascii="Tahoma" w:hAnsi="Tahoma" w:cs="Tahoma"/>${o.b ? '<w:b/><w:bCs/>' : ''}${o.col ? `<w:color w:val="${o.col}"/>` : ''}<w:sz w:val="${o.sz || 22}"/><w:szCs w:val="${o.sz || 22}"/>${rtl && !o.ltr ? '<w:rtl/>' : ''}</w:rPr><w:t xml:space="preserve">${x(t)}</w:t></w:r>`; };
  const para = (inner, o) => { o = o || {}; return `<w:p><w:pPr>${o.bottom ? '<w:pBdr><w:bottom w:val="double" w:sz="6" w:space="4" w:color="0F3A52"/></w:pBdr>' : ''}${o.shade ? `<w:shd w:val="clear" w:color="auto" w:fill="${o.shade}"/>` : ''}${o.bidi === false ? '' : rtl ? '<w:bidi/>' : ''}<w:spacing w:before="${o.before || 60}" w:after="${o.after || 60}"/>${o.jc ? `<w:jc w:val="${o.jc}"/>` : ''}</w:pPr>${inner}</w:p>`; };
  const P = (t, o) => para(run(t, o), o);
  const H2 = t => para(run(t, {b: true, col: 'FFFFFF', sz: 26}), {shade: '0F3A52', before: 240, after: 100});
  const cell = (t, o) => { o = o || {}; return `<w:tc><w:tcPr>${o.w ? `<w:tcW w:w="${o.w}" w:type="dxa"/>` : ''}${o.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${o.fill}"/>` : ''}</w:tcPr>${para(run(t, {b: o.b, col: o.col, sz: o.sz || 18}), {jc: 'center', before: 20, after: 20})}</w:tc>`; };
  const table = rows => { const nc = (rows[0].match(/<w:tc>/g) || []).length || 1; return `<w:tbl><w:tblPr>${rtl ? '<w:bidiVisual/>' : ''}<w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(b => `<w:${b} w:val="single" w:sz="4" w:color="9AA7B0"/>`).join('')}</w:tblBorders></w:tblPr><w:tblGrid>${'<w:gridCol w:w="' + Math.floor(9638 / nc) + '"/>'.repeat(1)}${Array(nc - 1).fill('<w:gridCol w:w="' + Math.floor(9638 / nc) + '"/>').join('')}</w:tblGrid>${rows.join('')}</w:tbl>`; };
  const tr = cells => `<w:tr>${cells.join('')}</w:tr>`;
  const img = (src, w, h, cap) => {
    const id = media.length + 1, nm = `image${id}.jpeg`; media.push({nm, data: src.split(',')[1]});
    const cx = Math.min(5760000, Math.round(w * 9525 * 0.75)), cy = Math.round(cx * h / w);
    return para(`<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="Picture ${id}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${id}" name="${nm}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdImg${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`, {jc: 'center'}) + P(cap, {sz: 18, col: '444444', jc: 'center'});
  };
  let sn = 0; const n = i => `${++sn}. ${M.H[i]}`, nn = t => `${++sn}. ${t}`;
  let b = P(M.uni, {b: true, jc: 'center'}) + P(M.lab, {jc: 'center'}) + para(run(M.head, {b: true, sz: 32, col: '0F3A52'}), {jc: 'center', bottom: true, after: 200});
  b += table(M.meta.map(r => tr([cell(r[0], {b: true, fill: 'E3EDF3', w: 1800}), cell(r[1], {w: 2700}), cell(r[2], {b: true, fill: 'E3EDF3', w: 1800}), cell(r[3], {w: 2700})])));
  b += H2(n(0)) + P(M.aim) + H2(n(1)) + P(M.note) + (M.sub ? P(M.sub, {col: '555555'}) : '');
  if (M.circ) b += H2(nn(M.circ.h)) + img(M.circ.src, M.circ.w, M.circ.h2, M.circ.cap) + (M.circ.note ? P(M.circ.note) : '');
  if (M.wired) b += img(M.wired.src, M.wired.w, M.wired.h2, M.wired.cap);
  b += H2(n(2)) + (M.conn.length ? M.conn.map((c, i) => P(`${i + 1}. ${c}`, {ind: 300})).join('') : P(M.equip));
  b += H2(n(3)) + M.steps.map((s, i) => P(`${i + 1}. ${s}`, {ind: 300})).join('');
  b += H2(n(4)) + M.shots.map((s, i) => img(s.src, s.w, s.h, `${M.fig} ${i + 1}: ${s.cap}`)).join('');
  b += H2(n(5)) + (M.trows.length ? table([tr(M.thead.map(h => cell(h, {b: true, fill: 'E3EDF3'})))].concat(M.trows.map(r => tr(r.map(c => cell(c.v, {col: c.bad ? 'B4261B' : c.ok ? '1F7A4D' : null, b: c.bad})))))) : (M.extra.length ? '' : P(M.norows)));
  M.extra.forEach(xt => { b += P(xt.h, {b: true}) + table([tr(xt.head.map(h => cell(h, {b: true, fill: 'E3EDF3'})))].concat(xt.rows.map(r => tr(r.map(v => cell(v)))))); });
  if (M.chart && M.chart.src) b += img(M.chart.src, M.chart.w, M.chart.h, M.chcap);
  b += H2(n(6)) + (M.calc.length ? M.calc.map(c => P(c.h, {b: true}) + (c.eq ? para(run(c.eq, {ltr: true, sz: 20}), {bidi: false, shade: 'F4F6F8', jc: 'left'}) : '') + P(c.p)).join('') : P(M.nocalc));
  b += H2(n(7)) + M.tasks.map(t => P(`${t.ok ? '✅' : '⬜'} ${t.t}`)).join('');
  b += H2(n(8)) + P(M.concl) + M.q.map((q, i) => P(`${i + 1}. ${q}`, {ind: 300})).join('') + Array(6).fill(P('_____________________________________________________________________________', {col: '9AA7B0'})).join('');
  b += P('') + table([tr([cell(M.sig[0], {b: true}), cell(M.sig[1], {b: true})]), tr([cell(' '), cell(' ')])]) + P(`${M.foot} · ${M.url}`, {sz: 16, col: '777777', jc: 'center'});
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>${b}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/>${rtl ? '<w:bidi/>' : ''}</w:sectPr></w:body></w:document>`;
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${media.map((m, i) => `<Relationship Id="rIdImg${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${m.nm}"/>`).join('')}</Relationships>`;
  const files = [
    ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`],
    ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`],
    ['word/document.xml', doc], ['word/_rels/document.xml.rels', rels]
  ].concat(media.map(m => ['word/media/' + m.nm, Uint8Array.from(atob(m.data), ch => ch.charCodeAt(0))]));
  return zip(files, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
}
async function word() { const M = await model(); save(docx(M), M.name + '.docx'); }
/* minimal xlsx writer (stored zip) */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function zip(files, mime) {
  const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
  files.forEach(([name, text]) => {
    const nb = enc.encode(name), db = typeof text === 'string' ? enc.encode(text) : text, cr = crc32(db), h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint32(14, cr, true); h.setUint32(18, db.length, true); h.setUint32(22, db.length, true); h.setUint16(26, nb.length, true);
    parts.push(new Uint8Array(h.buffer), nb, db);
    const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint32(16, cr, true); c.setUint32(20, db.length, true); c.setUint32(24, db.length, true); c.setUint16(28, nb.length, true); c.setUint32(42, off, true);
    cen.push(new Uint8Array(c.buffer), nb); off += 30 + nb.length + db.length;
  });
  const cl = cen.reduce((a, b) => a + b.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cl, true); e.setUint32(16, off, true);
  return new Blob(parts.concat(cen, [new Uint8Array(e.buffer)]), {type: mime || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
const xe = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
function colName(i) { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = (i - m - 1) / 26; } return s; }
function sheet(rows, rtl, widths, boldFirst) {
  const r = rows.map((row, i) => `<row r="${i + 1}">${row.map((v, j) => { const ref = colName(j) + (i + 1), s = boldFirst && i === 0 ? ' s="1"' : ''; return typeof v === 'number' && isFinite(v) ? `<c r="${ref}"${s}><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"${s}><is><t xml:space="preserve">${xe(v == null ? '' : v)}</t></is></c>`; }).join('')}</row>`).join('');
  const cols = widths ? `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : '';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"${rtl ? ' rightToLeft="1"' : ''}/></sheetViews>${cols}<sheetData>${r}</sheetData></worksheet>`;
}
function excel() {
  const d = D(), cols = d.cols, rs = d.rows, st = stats(d), me = info(), rtl = !L();
  const head = ['#']; cols.forEach(col => { head.push(strip(tx(col.h)) + (col.u ? ` (${col.u})` : '')); if (col.th) head.push(T('النظري', 'Theory'), T('الخطأ %', 'Error %'), T('الحالة', 'Status')); });
  const data = [head].concat(rs.map((r, i) => { const row = [i + 1]; cols.forEach((col, k) => { const v = r[k][0], th = r[k][1]; row.push(typeof v === 'number' ? +v.toPrecision(10) : fmt(v)); if (col.th) { if (typeof v === 'number' && typeof th === 'number') { row.push(+th.toPrecision(10), th ? +(Math.abs(v - th) / Math.abs(th) * 100).toFixed(3) : ''); row.push(Math.abs(v - th) <= st.tol(col) * Math.abs(th) + (col.ta || 0) ? T('مقبول', 'OK') : T('خارج الحد', 'Out of limit')); } else if (th == null) row.push('', '', ''); else row.push(fmt(th), '', tx(v) === tx(th) ? T('مطابق', 'Match') : T('غير مطابق', 'Mismatch')); } }); return row; }));
  if (!cols.length && d.extra && d.extra.length) { data.length = 0; d.extra.forEach(x => { data.push([strip(tx(x.h))], x.head.map(v => strip(tx(v)))); x.rows.forEach(r => data.push(r.map(v => strip(tx(v))))); data.push([]); }); }
  if (d.tasks.length) { data.push([], [T('مهام التحقق', 'Check tasks'), T('الحالة', 'Status')]); d.tasks.forEach(t => data.push([strip(tx(t.t)), t.ok ? T('منجزة', 'done') : T('غير منجزة', 'not done')])); }
  const title = labTitle();
  const inf = [[T('البند', 'Item'), T('القيمة', 'Value')], [T('المختبر', 'Lab'), title], [T('التجربة', 'Experiment'), d.a.noIdx ? strip(tx(d.title)) : `${d.idx}: ${strip(tx(d.title))}`], [T('الهدف', 'Aim'), strip(tx(d.aim))], [T('الأساس النظري', 'Theory'), strip(tx(d.theory))],
    [T('اسم الطالب', 'Student'), me.name || ''], [T('الرقم / الشعبة', 'ID / group'), me.id || ''], [T('المرحلة', 'Stage'), me.stage || ''], [T('التاريخ', 'Date'), new Date().toISOString().slice(0, 10)],
    [T('عدد القراءات', 'Readings'), rs.length], [T('قيم ضمن الحد', 'Values within limit'), `${st.ok} / ${st.n}`], [T('متوسط الخطأ %', 'Mean error %'), +st.mean.toFixed(3)], [T('أكبر خطأ %', 'Largest error %'), +st.mx.toFixed(3)]];
  const steps = [[T('الخطوة', 'Step'), T('الوصف', 'Description')]].concat(d.steps.map((x, i) => [i + 1, strip(tx(x))]));
  const names = [T('النتائج', 'Results'), T('معلومات', 'Info'), T('الخطوات', 'Procedure')];
  const files = [
    ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${[1, 2, 3].map(i => `<Override PartName="/xl/worksheets/sheet${i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names.map((n, i) => `<sheet name="${xe(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${[1, 2, 3].map(i => `<Relationship Id="rId${i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i}.xml"/>`).join('')}<Relationship Id="rId9" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0F3A52"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf xfId="0"/><xf xfId="0" fontId="1" fillId="2" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ['xl/worksheets/sheet1.xml', sheet(data, rtl, head.map(h => Math.max(10, Math.min(40, String(h).length + 4))), true)],
    ['xl/worksheets/sheet2.xml', sheet(inf, rtl, [24, 90], true)],
    ['xl/worksheets/sheet3.xml', sheet(steps, rtl, [8, 100], true)]
  ];
  save(zip(files), `${d.id}-${d.eid || 'lab'}-results.xlsx`);
}
function save(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); }

/* ---------- dialog ---------- */
function dialog() {
  if (!A()) return; load();
  let d = document.getElementById('xrepdlg');
  if (!d) {
    d = document.createElement('div'); d.id = 'xrepdlg';
    d.innerHTML = `<div class="xrb"><h3>📄 <span lang="ar">تقرير التجربة</span><span lang="en">Experiment report</span></h3>
<p class="note"><span lang="ar">يضم التقرير: الهدف، الأساس النظري، التوصيلات، خطوات العمل، صور مراحل العمل (لقطة عند كل قراءة)، النتائج مع النظري ونسب الخطأ، الحسابات، المخطط، مهام التحقق، والمناقشة.</span><span lang="en">The report holds the aim, theory, connections, procedure, pictures of each stage (one per reading), results with theory and errors, calculations, a chart, the check tasks and a discussion.</span></p>
<label><span lang="ar">اسم الطالب</span><span lang="en">Student name</span><input id="xr-name"></label><label><span lang="ar">الرقم / الشعبة</span><span lang="en">ID / group</span><input id="xr-id"></label>
<label><span lang="ar">المرحلة</span><span lang="en">Stage</span><input id="xr-stage"></label><label><span lang="ar">المشرف (اختياري)</span><span lang="en">Supervisor (optional)</span><input id="xr-sup"></label>
<p class="xri" id="xr-sum"></p>
<div class="xrbtn"><button type="button" class="tbtn" data-x="pdf">🖨️ <span lang="ar">عرض وطباعة / PDF</span><span lang="en">View, print / PDF</span></button><button type="button" class="tbtn" data-x="doc">📝 Word</button><button type="button" class="tbtn" data-x="xls">📊 Excel</button><button type="button" class="tbtn ghost" data-x="clr">🗑️ <span lang="ar">مسح الصور</span><span lang="en">Clear pictures</span></button><button type="button" class="tbtn ghost" data-x="x">✕</button></div></div>`;
    document.body.appendChild(d);
    const st = document.createElement('style'); st.textContent = `#xrepdlg{position:fixed;inset:0;background:rgba(5,15,22,.6);display:none;align-items:center;justify-content:center;z-index:9999;padding:12px}#xrepdlg.on{display:flex}#xrepdlg .xrb{background:var(--card,#fff);color:inherit;border-radius:16px;padding:18px 20px;max-width:560px;width:100%;max-height:92vh;overflow:auto;box-shadow:0 10px 40px rgba(0,0,0,.4)}#xrepdlg label{display:block;margin:8px 0;font-weight:700}#xrepdlg input{display:block;width:100%;font:inherit;padding:8px;border-radius:8px;border:1px solid var(--line,#ccc);margin-top:4px;box-sizing:border-box}#xrepdlg .xrbtn{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}#xrepdlg .xri{font-size:14px;color:#1f7a4d;font-weight:700}`;
    document.head.appendChild(st);
    const F = ['name', 'id', 'stage', 'sup'];
    d.addEventListener('click', async e => {
      if (e.target === d) { d.classList.remove('on'); return; }
      const b = e.target.closest('[data-x]'); if (!b) return;
      const me = {}; F.forEach(f => { me[f] = document.getElementById('xr-' + f).value.trim(); }); try { localStorage.setItem('mhk-x-student', JSON.stringify(me)); } catch (er) {}
      const x = b.dataset.x;
      if (x === 'x') { d.classList.remove('on'); return; }
      if (x === 'clr') { shots = []; idbSet(key(), shots); badge(); summary(); return; }
      b.disabled = true; try { if (x === 'pdf') await openPrint(); if (x === 'doc') await word(); if (x === 'xls') excel(); } finally { b.disabled = false; }
    });
  }
  const me = info(), pr = prof(); ['name', 'id', 'stage', 'sup'].forEach(f => { const i = document.getElementById('xr-' + f); i.value = me[f] || '';
    const fromP = pr && f !== 'sup' && (f === 'name' ? pr.name : f === 'id' ? pr.id : pr.stage); i.readOnly = !!fromP; i.title = fromP ? (document.documentElement.dataset.lang === 'en' ? 'From your profile (My page)' : 'من ملفك الشخصي (صفحتي)') : ''; i.style.opacity = fromP ? '.85' : ''; });
  let pn = document.getElementById('xr-pn'); if (!pn) { pn = document.createElement('p'); pn.id = 'xr-pn'; pn.className = 'note'; document.getElementById('xr-sum').before(pn); }
  pn.innerHTML = pr ? '🔒 <span lang="ar">الاسم والرقم والمرحلة مأخوذة من ملفك الشخصي. لتغييرها عدّل ملفك في «صفحتي».</span><span lang="en">Name, number and year come from your profile; edit them on My page.</span>'
    : '<span lang="ar">💡 سجّل الدخول وأكمل ملفك في «صفحتي» فتُملأ هذه الحقول تلقائياً.</span><span lang="en">Sign in and complete your profile on My page to fill these automatically.</span>';
  summary(); d.classList.add('on'); if (window.MHKX) window.MHKX(d);
}
function summary() { const d = D(), el = document.getElementById('xr-sum'); if (!el || !d) return; const n = d.rows.length; el.textContent = T(`${d.a.noIdx ? '' : 'التجربة ' + d.idx + ': '}${strip(tx(d.title))} — ${n} قراءة، ${shots.length} صورة`, `${d.a.noIdx ? '' : 'Experiment ' + d.idx + ': '}${strip(tx(d.title))} — ${n} readings, ${shots.length} pictures`); }

window.XLABR = {
  use: ad => { AD = ad; shotsKey = ''; setTimeout(load, 0); },
  onRecord: n => snap([`القراءة ${n}: ${capRow(n)}`, `Reading ${n}: ${capRow(n)}`]),
  onExp: () => { shotsKey = ''; load(); },
  onClear: () => { shots = []; idbSet(key(), shots); badge(); },
  snap: () => snap(null), snapAs: cap => snap(cap), dialog, excel, word, openPrint, get shots() { return shots; },
  model, css: () => CSS   // the lab-manual builder (scripts/lab_manuals.py) reuses the report model
};
setTimeout(() => { if (A()) load(); }, 0);
document.addEventListener('click', e => { const b = e.target.closest('[data-xr]'); if (!b || !A()) return; const k = b.dataset.xr; if (k === 'snap') snap(null); else if (k === 'rep') dialog(); else if (k === 'xls') excel(); });
})();
