/* Generators, changeover and synchronising lab — University of Wasit EE portal (advanced labs series, lab 4).
   The national grid, two 100 kVA diesel generators with governor and AVR droop, a common busbar with four breakers,
   an ATS controller with its timers, a synchronising panel (selector, synchroscope, double voltmeter and frequency
   meter, check-sync relay), three synchronising lamps wired by the student (dark or rotating method), and a load bank.
   Every source carries a rotating phasor; closing a breaker out of phase draws a real surge current through the
   machine sub-transient reactance, and reverse power, overload and interlocks behave as on a real switchboard.
   Designed by Mohammed Hamzah Khudhur. */
(function () {
'use strict';
const {UI, G, nets, clamp} = window.XLAB;
const T = UI.T;
const PR = 80, QR = 60, SN = 100, VN = 400, FN = 50, DF = 0.04, DV = 0.05, XS = 0.15;   // kW, kVAR, kVA, V, Hz, governor droop, AVR droop, X'' pu
const TAU = 0.7, d2r = Math.PI / 180;
const wrap = a => { a = ((a + 180) % 360 + 360) % 360 - 180; return a; };

function gen0() { return {on: false, crank: 0, f: 0, v: 0, th: 0, fset: 50, vset: 400, trip: null, rp: 0, ol: 0}; }
function init() {
  return {grid: true, gf: 50, gv: 400, CB1: true, CB2: false, CB3: false, CB4: true, ilk: true, csync: false, ssel: 3, ats: 'MAN',
    tf: 3, tw: 5, tr: 10, tc: 8, pl: 40, ql: 20, g1: gen0(), g2: gen0(), gth: 0, fb: 50, vb: 400, bth: 0, atsSt: 'grid', atsT: 0, surge: 0, damage: null};
}
function jl(id) {
  const [d, p] = id.split('.');
  if (d === 'G2') return [`جهة المولد 2 الطور ${p.toUpperCase()}`, `Generator 2 side phase ${p.toUpperCase()}`];
  if (d === 'BUS') return [`جهة القضيب الطور ${p.toUpperCase()}`, `Busbar side phase ${p.toUpperCase()}`];
  return [`المصباح ${d.slice(1)} طرف ${p}`, `Lamp ${d.slice(1)} end ${p}`];
}

/* ---------------- drawing ---------------- */
const SX = {grid: 170, g1: 560, g2: 950, load: 1340};
function cbSym(x, y, key, on, label, o) {
  o = o || {};
  return `<g data-c="${o.cmd || 'act:cb:' + key}" style="cursor:pointer"><rect x="${x - 34}" y="${y - 34}" width="68" height="68" rx="8" fill="${on ? '#1f9d55' : '#c0392b'}" stroke="#111" stroke-width="2"/>`
    + `<line x1="${x}" y1="${y - 26}" x2="${x}" y2="${y - 10}" stroke="#fff" stroke-width="4"/>` + (on ? `<line x1="${x}" y1="${y - 10}" x2="${x}" y2="${y + 26}" stroke="#fff" stroke-width="4"/>` : `<line x1="${x}" y1="${y + 26}" x2="${x - 18}" y2="${y - 8}" stroke="#fff" stroke-width="4"/>`)
    + `</g>` + T(x + 48, y + 5, label, {fs: 14, w: 800, a: 'start', c: '#fff'}) + T(x + 48, y + 23, on ? ['مغلق', 'closed'] : ['مفتوح', 'open'], {fs: 11, a: 'start', c: on ? '#7dffb0' : '#ffb3a8'});
}
function stat() {
  let s = `<rect width="2000" height="1310" fill="#122634"/>`;
  s += `<rect x="20" y="20" width="1480" height="460" rx="12" fill="#0f2230" stroke="#2d5568" stroke-width="2"/>` + T(760, 46, ['المخطط أحادي الخط للوحة التوزيع', 'Switchboard single-line diagram'], {fs: 16, c: '#cfeaf5', w: 800});
  s += UI.panel(1520, 20, 460, 460, ['لوحة التزامن', 'Synchronising panel']);
  s += UI.panel(20, 500, 430, 800, ['المولد 1 (100 kVA)', 'Generator 1 (100 kVA)']);
  s += UI.panel(470, 500, 430, 800, ['المولد 2 (100 kVA)', 'Generator 2 (100 kVA)']);
  s += UI.panel(920, 500, 360, 800, ['وحدة التحويل الآلي ATS', 'ATS controller']);
  s += UI.panel(1300, 500, 320, 800, ['مصابيح التزامن', 'Synchronising lamps']);
  s += UI.panel(1640, 500, 340, 800, ['حمل الاختبار', 'Load bank']);
  /* lamps jacks */
  ['a', 'b', 'c'].forEach((p, i) => { s += UI.jack('G2.' + p, 1345 + i * 50, 600, ['#7b4a1e', '#1d1d1d', '#8a8f94'][i], ['مولد 2 ', 'G2 '][0] ? `${p.toUpperCase()}` : p, {ly: -18}) + UI.jack('BUS.' + p, 1345 + i * 50, 1240, ['#7b4a1e', '#1d1d1d', '#8a8f94'][i], p.toUpperCase()); });
  s += T(1395, 570, ['جهة المولد 2 قبل القاطع CB3', 'Generator 2 side (before CB3)'], {fs: 11, c: '#555'}) + T(1395, 1285, ['جهة القضيب بعد القاطع CB3', 'Busbar side (after CB3)'], {fs: 11, c: '#555'});
  [1, 2, 3].forEach(i => { const y = 700 + (i - 1) * 170; s += UI.jack(`H${i}.1`, 1560, y, '#e1b12c', '1', {ly: -16}) + UI.jack(`H${i}.2`, 1560, y + 100, '#e1b12c', '2'); });
  return s;
}
function phasor(src, k) { return {v: src.v / Math.sqrt(3), a: src.th + [0, -120, 120][k]}; }
function vdiff(p, q) { const x = p.v * Math.cos(p.a * d2r) - q.v * Math.cos(q.a * d2r), y = p.v * Math.sin(p.a * d2r) - q.v * Math.sin(q.a * d2r); return Math.hypot(x, y); }
function genPanel(x, k, g, R) {
  const r = R[k] || {};
  let s = '';
  s += UI.push(x + 70, 570, 26, k + 'start', '#1f9d55', ['تشغيل', 'START'], false, {cmd: `act:start:${k}`, sym: 'I'}) + UI.push(x + 170, 570, 26, k + 'stop', '#c0392b', ['إيقاف', 'STOP'], false, {cmd: `act:stop:${k}`, sym: 'O'});
  s += UI.lamp(x + 265, 565, 14, g.on ? (g.crank > 0 ? '#f1c40f' : '#2ecc71') : '#e74c3c', true, g.on ? (g.crank > 0 ? ['تدوير', 'cranking'] : ['يعمل', 'running']) : ['متوقف', 'stopped']);
  s += UI.btn(x + 320, 550, 90, 30, `act:greset:${k}`, ['إعادة ضبط', 'Reset'], {fs: 12, fill: '#2d6fd6'});
  s += UI.knob(x + 90, 700, 34, k + '.fset', g.fset, 45, 55, [`الحاكم ${g.fset.toFixed(1)} Hz`, `governor ${g.fset.toFixed(1)} Hz`]);
  s += UI.knob(x + 280, 700, 34, k + '.vset', g.vset, 360, 440, [`المنظم AVR ${g.vset} V`, `AVR ${g.vset} V`]);
  const rows = [['V', (g.v || 0).toFixed(0), 'V'], ['f', (g.f || 0).toFixed(2), 'Hz'], ['P', (r.P || 0).toFixed(1), 'kW'], ['Q', (r.Q || 0).toFixed(1), 'kVAR'], ['I', (r.I || 0).toFixed(0), 'A'], ['PF', r.P || r.Q ? (r.P / Math.max(0.01, Math.hypot(r.P, r.Q))).toFixed(2) : '—', '']];
  rows.forEach(([n, v, u], i) => { const yy = 800 + Math.floor(i / 2) * 70, xx = x + 30 + (i % 2) * 195; s += UI.seg(xx, yy, 150, 46, v, '#4cd964', {label: n, unit: u, fs: 26}); });
  s += UI.bar(x + 30, 1030, 370, 16, (r.P || 0) / PR, (r.P || 0) / PR > 1.1 ? '#e74c3c' : (r.P || 0) < 0 ? '#9b59b6' : '#2ecc71') + T(x + 215, 1065, [`الحمل ${Math.round(100 * (r.P || 0) / PR)}% من 80 kW`, `load ${Math.round(100 * (r.P || 0) / PR)} % of 80 kW`], {fs: 12, w: 700});
  if (g.trip) s += `<rect x="${x + 30}" y="1085" width="370" height="46" rx="8" fill="#a2261b"/>` + T(x + 215, 1115, g.trip, {fs: 14, c: '#fff', w: 800});
  if (k === 'g1' || k === 'g2') s += T(x + 215, 1180, ['ميل الحاكم 4% · ميل المنظم 5%', 'governor droop 4 % · AVR droop 5 %'], {fs: 11, c: '#555'});
  return s;
}
function dyn(S, R) {
  let s = '';
  const L = R.flow || {};
  /* single-line diagram */
  const bus = R.busLive;
  s += `<line x1="90" y1="370" x2="1420" y2="370" stroke="${bus ? '#ffd21f' : '#5b6b75'}" stroke-width="10"/>` + T(1450, 376, ['القضيب', 'Bus'], {fs: 13, c: '#cfeaf5', w: 800});
  const src = (x, lbl, live, val, kind) => {
    let t = `<line x1="${x}" y1="150" x2="${x}" y2="236" stroke="${live ? '#ffd21f' : '#5b6b75'}" stroke-width="6"/><line x1="${x}" y1="304" x2="${x}" y2="370" stroke="${bus ? '#ffd21f' : '#5b6b75'}" stroke-width="6"/>`;
    if (kind === 'grid') t += `<path d="M${x - 40} 130 l40 -60 l40 60 M${x - 30} 112 h60 M${x - 20} 94 h40 M${x} 70 v80" stroke="${live ? '#ffd21f' : '#7f8c8d'}" stroke-width="4" fill="none"/>`;
    else if (kind === 'load') t += `<path d="M${x - 30} 90 h60 l-30 50z" fill="${live ? '#ffd21f' : '#7f8c8d'}"/>`;
    else t += `<circle cx="${x}" cy="110" r="40" fill="#0f2230" stroke="${live ? '#ffd21f' : '#7f8c8d'}" stroke-width="5"/>` + T(x, 118, 'G', {fs: 26, c: live ? '#ffd21f' : '#7f8c8d', w: 800}) + `<path d="M${x - 18} 132 q9 -12 18 0 t18 0" stroke="${live ? '#ffd21f' : '#7f8c8d'}" fill="none" stroke-width="3"/>`;
    return t + T(x, 62, lbl, {fs: 14, c: '#fff', w: 800}) + (val ? T(x + 60, 196, val, {fs: 12, c: '#8fd3ff', a: 'start', w: 700}) : '');
  };
  s += src(SX.grid, ['الوطنية', 'Grid'], R.gridOk, L.grid != null ? `${L.grid.toFixed(1)} kW` : '', 'grid') + cbSym(SX.grid, 270, 'CB1', S.CB1, 'CB1');
  s += src(SX.g1, ['المولد 1', 'Gen 1'], S.g1.v > 50, R.g1 ? `${R.g1.P.toFixed(1)} kW / ${R.g1.Q.toFixed(1)} kVAR` : '', 'gen') + cbSym(SX.g1, 270, 'CB2', S.CB2, 'CB2');
  s += src(SX.g2, ['المولد 2', 'Gen 2'], S.g2.v > 50, R.g2 ? `${R.g2.P.toFixed(1)} kW / ${R.g2.Q.toFixed(1)} kVAR` : '', 'gen') + cbSym(SX.g2, 270, 'CB3', S.CB3, 'CB3');
  s += src(SX.load, ['حمل الاختبار', 'Load bank'], bus && S.CB4, `${(R.plAct || 0).toFixed(0)} kW / ${(R.qlAct || 0).toFixed(0)} kVAR`, 'load') + cbSym(SX.load, 270, 'CB4', S.CB4, 'CB4');
  s += UI.seg(1120, 400, 150, 44, bus ? S.vb.toFixed(0) : '0', '#ffd21f', {label: ['جهد القضيب', 'Bus voltage'], unit: 'V', fs: 24, lc: '#cfeaf5', uc: '#cfeaf5'}) + UI.seg(1300, 400, 130, 44, bus ? S.fb.toFixed(2) : '0', '#ffd21f', {label: ['التردد', 'Frequency'], unit: 'Hz', fs: 24, lc: '#cfeaf5', uc: '#cfeaf5'});
  s += UI.lever(330, 140, 'grid', S.grid, ['تغذية الوطنية', 'Grid supply'], {l0: '✕', l1: '⚡', lc: '#cfeaf5'});
  s += UI.btn(270, 400, 200, 34, 'tog:ilk', S.ilk ? ['قفل متبادل CB1/CB2: مفعّل', 'CB1/CB2 interlock: ON'] : ['قفل متبادل: معطّل!', 'Interlock: OFF!'], {fs: 12, on: S.ilk, fill: '#a2261b'});
  if (S.damage) s += `<rect x="40" y="440" width="900" height="34" rx="8" fill="#a2261b"/>` + T(490, 463, S.damage, {fs: 14, c: '#fff', w: 800});
  if (R.surgeShow > 0 && R.surgeX) s += `<circle cx="${R.surgeX}" cy="270" r="${60 + 20 * Math.sin(R.surgeShow * 30)}" fill="none" stroke="#ff4d4d" stroke-width="6"/>`;
  /* synchronising panel */
  const cmp = R.sync || {};
  s += T(1750, 70, ['مفتاح اختيار التزامن', 'Sync selector'], {fs: 12, w: 700});
  [[1, 'CB1'], [2, 'CB2'], [3, 'CB3']].forEach(([v, l], i) => { s += UI.btn(1600 + i * 110, 80, 96, 30, `set:ssel:${v}`, l, {on: S.ssel === v}); });
  const cx = 1650, cy = 230, r = 70;
  s += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#f7f3e8" stroke="#333" stroke-width="3"/>` + T(cx, cy - r - 8, ['منظار التزامن', 'Synchroscope'], {fs: 12, w: 700});
  s += `<path d="M${cx - 12} ${cy - r + 2} L${cx + 12} ${cy - r + 2} L${cx} ${cy - r + 22}Z" fill="#1f9d55"/>` + T(cx - r + 14, cy + 5, ['أبطأ', 'SLOW'], {fs: 10}) + T(cx + r - 16, cy + 5, ['أسرع', 'FAST'], {fs: 10});
  if (cmp.ok) { const a = (cmp.d - 90) * d2r; s += `<line x1="${cx}" y1="${cy}" x2="${cx + Math.cos(a) * (r - 10)}" y2="${cy + Math.sin(a) * (r - 10)}" stroke="#c0392b" stroke-width="6" stroke-linecap="round"/>`; }
  s += `<circle cx="${cx}" cy="${cy}" r="7" fill="#222"/>`;
  s += UI.seg(1760, 160, 100, 36, cmp.ok ? cmp.vi.toFixed(0) : '—', '#4cd964', {label: ['الداخل V', 'Incoming V'], fs: 20}) + UI.seg(1870, 160, 100, 36, cmp.ok ? cmp.vr.toFixed(0) : '—', '#ffd21f', {label: ['القضيب V', 'Bus V'], fs: 20});
  s += UI.seg(1760, 230, 100, 36, cmp.ok ? cmp.fi.toFixed(2) : '—', '#4cd964', {label: ['الداخل Hz', 'Incoming Hz'], fs: 20}) + UI.seg(1870, 230, 100, 36, cmp.ok ? cmp.fr.toFixed(2) : '—', '#ffd21f', {label: ['القضيب Hz', 'Bus Hz'], fs: 20});
  s += T(1865, 300, cmp.ok ? `Δφ ${cmp.d.toFixed(0)}° · Δf ${(cmp.fi - cmp.fr).toFixed(2)} Hz · ΔV ${(100 * (cmp.vi - cmp.vr) / VN).toFixed(1)}%` : ['لا مقارنة: أحد الجانبين بلا جهد', 'No comparison: one side is dead'], {fs: 12, w: 700});
  s += UI.lamp(1620, 360, 16, '#2ecc71', cmp.perm, ['سماح التزامن', 'Sync permit'], {ly: 26});
  s += UI.btn(1700, 340, 260, 36, 'tog:csync', S.csync ? ['مرحّل فحص التزامن: يمنع الإغلاق الخاطئ', 'Check-sync relay: blocks bad closing'] : ['مرحّل فحص التزامن: معطّل', 'Check-sync relay: off'], {fs: 11, on: S.csync});
  s += T(1750, 430, ['السماح: فرق الطور أقل من 10° وفرق التردد أقل من 0.2 Hz وفرق الجهد أقل من 5%', 'Permit: |Δφ| < 10°, |Δf| < 0.2 Hz, |ΔV| < 5 %'], {fs: 11, c: '#555'});
  /* generators */
  s += genPanel(20, 'g1', S.g1, R) + genPanel(470, 'g2', S.g2, R);
  /* ATS */
  s += UI.btn(950, 550, 140, 36, 'set:ats:MAN', ['يدوي', 'MANUAL'], {on: S.ats === 'MAN'}) + UI.btn(1110, 550, 140, 36, 'set:ats:AUTO', ['آلي', 'AUTO'], {on: S.ats === 'AUTO'});
  const st = {grid: ['على الوطنية', 'On grid'], fail: ['انقطاع الوطنية: عدّ تأخير البدء', 'Mains fail: start delay'], start: ['تشغيل المولد 1', 'Starting Gen 1'], warm: ['تسخين المولد', 'Gen warm-up'], gen: ['على المولد 1', 'On Gen 1'], ret: ['عادت الوطنية: انتظار الاستقرار', 'Mains back: waiting'], cool: ['تبريد المولد قبل الإيقاف', 'Gen cool-down']}[S.atsSt] || ['—', '—'];
  s += `<rect x="950" y="610" width="300" height="70" rx="10" fill="#0d2b3a"/>` + T(1100, 640, st, {fs: 15, c: '#ffd21f', w: 800}) + T(1100, 665, S.ats === 'AUTO' && S.atsT > 0 ? `${S.atsT.toFixed(1)} s` : '', {fs: 14, c: '#cfe', w: 700});
  [['tf', ['تأخير البدء', 'start delay']], ['tw', ['التسخين', 'warm-up']], ['tr', ['تأخير الرجوع', 'retransfer delay']], ['tc', ['التبريد', 'cool-down']]].forEach(([k, l], i) => { s += UI.knob(1000 + (i % 2) * 160, 760 + Math.floor(i / 2) * 140, 26, k, S[k], 1, 30, [`${l[0]} ${S[k]} s`, `${l[1]} ${S[k]} s`], {fs: 11}); });
  s += T(1100, 1050, ['في الوضع الآلي يتحكم ATS بالقاطعين CB1 وCB2', 'In AUTO the ATS operates CB1 and CB2'], {fs: 11, c: '#555'}) + T(1100, 1070, ['ويشغّل المولد 1 ويوقفه', 'and starts and stops Gen 1'], {fs: 11, c: '#555'});
  [['grid', ['الوطنية متوفرة', 'Mains OK'], R.gridOk], ['g', ['المولد جاهز', 'Gen ready'], S.g1.v > 360 && Math.abs(S.g1.f - 50) < 1.5], ['c1', 'CB1', S.CB1], ['c2', 'CB2', S.CB2]].forEach(([k, l, on], i) => { s += UI.lamp(970 + i * 75, 1130, 12, '#2ecc71', on, l, {fs: 10}); });
  /* lamps */
  (R.lamps || [0, 0, 0]).forEach((b, i) => { const y = 750 + i * 170; s += `${b > 0.08 ? `<circle cx="1470" cy="${y}" r="${30 + 20 * b}" fill="#ffd21f" opacity="${0.25 * b + 0.05}"/>` : ''}<circle cx="1470" cy="${y}" r="26" fill="${b > 0.03 ? `rgba(255,210,31,${0.3 + 0.7 * b})` : '#4b4f53'}" stroke="#222" stroke-width="3"/>` + T(1470, y + 50, `H${i + 1} ${Math.round((R.lv || [])[i] || 0)} V`, {fs: 12, w: 700}); });
  /* load bank */
  s += UI.knob(1740, 620, 36, 'pl', S.pl, 0, 150, [`P ${S.pl} kW`, `P ${S.pl} kW`]) + UI.knob(1740, 790, 36, 'ql', S.ql, 0, 100, [`Q ${S.ql} kVAR`, `Q ${S.ql} kVAR`]);
  s += UI.btn(1670, 900, 140, 34, 'act:step:20', '+20 kW', {fs: 13}) + UI.btn(1820, 900, 140, 34, 'act:step:-20', '−20 kW', {fs: 13});
  s += T(1810, 980, [`PF الحمل ${(S.pl / Math.max(0.01, Math.hypot(S.pl, S.ql))).toFixed(2)}`, `Load PF ${(S.pl / Math.max(0.01, Math.hypot(S.pl, S.ql))).toFixed(2)}`], {fs: 15, w: 800});
  s += T(1810, 1010, [`S = ${Math.hypot(S.pl, S.ql).toFixed(0)} kVA`, `S = ${Math.hypot(S.pl, S.ql).toFixed(0)} kVA`], {fs: 14});
  return s;
}

/* ---------------- physics ---------------- */
function engine(g, dt, X, name) {
  if (g.crank > 0) { g.crank -= dt; if (g.crank <= 0) { g.crank = 0; X.SND.play('on'); } return; }
  if (g.on) { g.fe = g.fe == null ? 0 : g.fe; g.fe += (1 - g.fe) * dt / 0.8; if (g.fe > 0.995) g.fe = 1; } else { g.fe = (g.fe || 0) * Math.exp(-dt / 1.6); if (g.fe < 0.01) g.fe = 0; }
}
function tick(S, R, dt, X) {
  if (!R || R.t == null) R = {t: 0, lamps: [0, 0, 0], lv: [0, 0, 0]};
  R.t += dt; R.surgeShow = Math.max(0, (R.surgeShow || 0) - dt);
  R.gridOk = S.grid;
  S.gth = (S.gth + 360 * S.gf * dt) % 360;
  ['g1', 'g2'].forEach(k => engine(S[k], dt, X, k));
  /* ATS sequence */
  if (S.ats === 'AUTO') atsStep(S, R, dt, X);
  if (!R.gridOk && S.CB1) { /* grid lost: breaker stays, bus dead from grid */ }
  /* which sources feed the bus */
  const gridOn = S.CB1 && R.gridOk;
  const on = ['g1', 'g2'].filter(k => S[k === 'g1' ? 'CB2' : 'CB3'] && S[k].fe > 0.05);
  const pl = S.CB4 ? S.pl : 0, ql = S.CB4 ? S.ql : 0;
  R.flow = {};
  ['g1', 'g2'].forEach(k => { R[k] = {P: 0, Q: 0, I: 0}; });
  if (gridOn) {
    S.fb = S.gf; S.vb = S.gv; S.bth = S.gth;
    let sp = 0, sq = 0;
    on.forEach(k => { const g = S[k], fe = g.fe; const P = clamp((g.fset * fe - S.gf) / (DF * FN) * PR, -0.6 * PR, 1.6 * PR), Q = clamp((g.vset * fe - S.gv) / (DV * VN) * QR, -QR, 1.6 * QR);
      R[k] = {P, Q}; sp += P; sq += Q; g.f = S.gf; g.v = S.gv; g.th = S.gth; });
    R.flow.grid = pl - sp; R.flow.gridQ = ql - sq;
  } else if (on.length) {
    const kf = PR / (DF * FN), kv = QR / (DV * VN);
    const ft = (on.reduce((a, k) => a + S[k].fset * S[k].fe, 0) * kf - pl) / (on.length * kf);
    const vt = (on.reduce((a, k) => a + S[k].vset * S[k].fe, 0) * kv - ql) / (on.length * kv);
    if (R.bfree) { S.fb = on.length ? S[on[0]].f : S.fb; S.bth = S[on[0]].th; R.bfree = false; }
    S.fb += (ft - S.fb) * Math.min(1, dt / TAU); S.vb += (vt - S.vb) * Math.min(1, dt / 0.4);
    S.bth = (S.bth + 360 * S.fb * dt) % 360;
    on.forEach(k => { const g = S[k]; R[k] = {P: (g.fset * g.fe - S.fb) * kf, Q: (g.vset * g.fe - S.vb) * kv}; g.f = S.fb; g.v = S.vb; g.th = S.bth; });
  } else { R.bfree = true; }
  R.busLive = gridOn || on.length > 0;
  /* generators not on the bus run free */
  ['g1', 'g2'].forEach(k => { const g = S[k]; if (!on.includes(k) || !R.busLive) { if (!(gridOn && on.includes(k))) { g.f += (g.fset * g.fe - g.f) * Math.min(1, dt / TAU); g.v += ((g.fe > 0.8 ? g.vset : g.vset * Math.max(0, (g.fe - 0.3) / 0.5)) - g.v) * Math.min(1, dt / 0.5); g.v = Math.max(0, g.v); g.th = (g.th + 360 * g.f * dt) % 360; } } });
  const fv = [S.fb, S.vb, S.g1.f, S.g1.v, S.g2.f, S.g2.v]; if (R.pfv) { const dmax = Math.max(...fv.map((x, i) => Math.abs(x - R.pfv[i]) / Math.max(dt, 1e-3))); R.calm = dmax < 0.05 ? (R.calm || 0) + dt : 0; } R.pfv = fv;
  R.plAct = R.busLive ? pl : 0; R.qlAct = R.busLive ? ql : 0;
  ['g1', 'g2'].forEach(k => { const r = R[k], g = S[k]; r.I = g.v > 10 ? Math.hypot(r.P, r.Q) * 1000 / (Math.sqrt(3) * g.v) : 0; });
  /* protection: reverse power (−5 % for 2 s), overload (>110 % for 5 s) */
  [['g1', 'CB2'], ['g2', 'CB3']].forEach(([k, cb]) => {
    const g = S[k], r = R[k]; if (!S[cb]) { g.rp = 0; g.ol = 0; return; }
    g.rp = r.P < -0.05 * PR ? g.rp + dt : 0; g.ol = r.P > 1.1 * PR ? g.ol + dt : Math.max(0, g.ol - dt);
    if (g.rp > 2) { S[cb] = false; g.trip = ['فصل: قدرة عكسية (المولد يعمل كمحرك)', 'Trip: reverse power (motoring)']; R.rpTrip = k; X.SND.play('breaker'); X.SND.play('warn'); }
    if (g.ol > 5) { S[cb] = false; g.trip = ['فصل: حمل زائد', 'Trip: overload']; R.olTrip = k; X.SND.play('breaker'); X.SND.play('warn'); }
  });
  if (!gridOn && on.length === 0) ['g1', 'g2'].forEach(k => { /* nothing */ });
  /* sync comparison for the selected breaker */
  const incoming = S.ssel === 1 ? (R.gridOk ? {v: S.gv, f: S.gf, th: S.gth} : null) : S.ssel === 2 ? S.g1 : S.g2;
  const cbOn = S['CB' + S.ssel];
  if (incoming && incoming.v > 50 && R.busLive && !cbOn) {
    const d = wrap(incoming.th - S.bth);
    R.sync = {ok: true, d, vi: incoming.v, vr: S.vb, fi: incoming.f, fr: S.fb, perm: Math.abs(d) < 10 && Math.abs(incoming.f - S.fb) < 0.2 && Math.abs(incoming.v - S.vb) / VN < 0.05};
  } else R.sync = {ok: false};
  /* synchronising lamps between G2 side and bus side */
  const nn = nets(S.cords), side = j => { const [d, p] = j.split('.'); const k = 'abc'.indexOf(p); if (d === 'G2') return phasor(S.g2, k); return R.busLive ? phasor({v: S.vb, th: S.bth}, k) : {v: 0, a: 0}; };
  R.lamps = [1, 2, 3].map(i => {
    const ends = ['1', '2'].map(e => { const id = `H${i}.${e}`, hit = ['G2.a', 'G2.b', 'G2.c', 'BUS.a', 'BUS.b', 'BUS.c'].find(j => nn.same(j, id)); return hit ? side(hit) : null; });
    if (!ends[0] || !ends[1]) { R.lv[i - 1] = 0; return 0; }
    const v = S.CB3 ? 0 : vdiff(ends[0], ends[1]); R.lv[i - 1] = v; return clamp(v / 460, 0, 1);
  });
  if (R.lampLog == null) R.lampLog = [];
  /* sounds */
  X.SND.hum('g1', S.g1.fe * 0.6 + (S.g1.crank > 0 ? 0.5 : 0), S.g1.crank > 0 ? 18 : 25 + 25 * (S.g1.f / 50) * (1 + Math.max(0, (R.g1 && R.g1.P || 0)) / 200));
  X.SND.hum('g2', S.g2.fe * 0.6 + (S.g2.crank > 0 ? 0.5 : 0), S.g2.crank > 0 ? 20 : 27 + 25 * (S.g2.f / 50) * (1 + Math.max(0, (R.g2 && R.g2.P || 0)) / 200));
  return R;
}
function srcOf(S, R, cb) { return cb === 'CB1' ? (R.gridOk ? {v: S.gv, f: S.gf, th: S.gth} : null) : cb === 'CB2' ? S.g1 : cb === 'CB3' ? S.g2 : null; }
function closeCB(S, R, cb, X, auto) {
  if (cb === 'CB4') { S.CB4 = true; X.SND.play('breaker'); return; }
  if (S.ats === 'AUTO' && (cb === 'CB1' || cb === 'CB2') && !auto) { R.msg = ['الوضع آلي: ATS يتحكم بالقاطعين CB1 وCB2', 'AUTO mode: the ATS operates CB1 and CB2']; X.SND.play('warn'); return; }
  if (S.ilk && ((cb === 'CB1' && S.CB2) || (cb === 'CB2' && S.CB1))) { R.msg = ['القفل المتبادل يمنع غلق CB1 وCB2 معاً', 'The interlock prevents closing CB1 and CB2 together']; X.SND.play('warn'); return; }
  const inc = srcOf(S, R, cb);
  if (!inc || inc.v < 50) { S[cb] = true; X.SND.play('breaker'); return; }   // dead source: nothing to synchronise
  if (!R.busLive) { S[cb] = true; X.SND.play('breaker'); R.bfree = true; return; }   // dead bus closing
  const d = wrap(inc.th - S.bth), df = inc.f - S.fb, dv = (inc.v - S.vb) / VN;
  const perm = Math.abs(d) < 10 && Math.abs(df) < 0.2 && Math.abs(dv) < 0.05;
  if (S.csync && !perm) { R.msg = ['مرحّل فحص التزامن منع الإغلاق', 'The check-sync relay blocked closing']; X.SND.play('warn'); return; }
  const dvp = Math.hypot(inc.v / VN * Math.cos(d * d2r) - S.vb / VN, inc.v / VN * Math.sin(d * d2r));
  const Ipu = dvp / XS;
  R.closeLog = {cb, d, df, dv: dv * 100, Ipu, Ia: Ipu * SN * 1000 / (Math.sqrt(3) * VN)};
  R.surgeX = {CB1: SX.grid, CB2: SX.g1, CB3: SX.g2}[cb]; R.surgeShow = Math.min(2, 0.3 + Ipu / 3);
  if (Ipu > 2) {
    S.damage = [`إغلاق خارج التزامن! تيار صدمة ${Ipu.toFixed(1)} pu (${R.closeLog.Ia.toFixed(0)} A) — ضرر في عمود المولد والقاطع فصل`, `Out-of-phase closing! Surge ${Ipu.toFixed(1)} pu (${R.closeLog.Ia.toFixed(0)} A) — shaft damage, breaker tripped`];
    X.SND.play('pop'); X.SND.play('breaker'); R.badClose = true; return;
  }
  S[cb] = true; X.SND.play('breaker'); if (Ipu > 0.6) X.SND.play('relay');
  if (cb === 'CB3' || cb === 'CB2') { const g = cb === 'CB2' ? S.g1 : S.g2; g.th = S.bth; }
  R.goodClose = Ipu < 0.6 ? cb : R.goodClose;
}
function atsStep(S, R, dt, X) {
  const g = S.g1, ready = g.v > 360 && Math.abs(g.f - 50) < 1.5 && g.crank === 0;
  const t = () => { S.atsT -= dt; return S.atsT <= 0; };
  switch (S.atsSt) {
    case 'grid': if (!R.gridOk) { S.atsSt = 'fail'; S.atsT = S.tf; R.tFail = R.t; } else if (!S.CB1 && !S.CB2) closeCB(S, R, 'CB1', X, true); break;
    case 'fail': if (R.gridOk) { S.atsSt = 'grid'; break; } if (t()) { S.atsSt = 'start'; S.CB1 = false; R.tCrank = R.t; if (!g.on) { g.on = true; g.crank = 2; g.trip = null; X.SND.play('btn'); } } break;
    case 'start': if (ready) { S.atsSt = 'warm'; S.atsT = S.tw; R.tRun = R.t - R.tCrank; } break;
    case 'warm': if (t()) { S.CB1 = false; closeCB(S, R, 'CB2', X, true); S.atsSt = 'gen'; R.tXfer = R.t - R.tFail; } break;
    case 'gen': if (R.gridOk) { S.atsSt = 'ret'; S.atsT = S.tr; R.tBack = R.t; } break;
    case 'ret': if (!R.gridOk) { S.atsSt = 'gen'; break; } if (t()) { S.CB2 = false; X.SND.play('breaker'); setTimeout(() => {}, 0); R.neutral = 0.5; S.atsSt = 'cool'; S.atsT = S.tc; R.tRet = R.t - R.tBack; } break;
    case 'cool': if (R.neutral > 0) { R.neutral -= dt; if (R.neutral <= 0) closeCB(S, R, 'CB1', X, true); } if (t()) { g.on = false; S.atsSt = 'grid'; X.SND.play('off'); R.coolDone = true; } break;
  }
}
function chips(S, R) {
  const c = [];
  c.push(R.busLive ? {t: [`القضيب حي: ${S.vb.toFixed(0)} V · ${S.fb.toFixed(2)} Hz`, `Bus live: ${S.vb.toFixed(0)} V · ${S.fb.toFixed(2)} Hz`], ok: 1} : {t: ['القضيب بلا جهد: الأحمال مطفأة', 'Bus dead: loads off'], bad: 1});
  if (R.msg) c.push({t: R.msg, bad: 1});
  if (R.flow && R.flow.grid != null) c.push({t: R.flow.grid < 0 ? [`تصدير إلى الوطنية ${(-R.flow.grid).toFixed(1)} kW`, `Exporting ${(-R.flow.grid).toFixed(1)} kW to the grid`] : [`سحب من الوطنية ${R.flow.grid.toFixed(1)} kW`, `Importing ${R.flow.grid.toFixed(1)} kW from the grid`]});
  if (R.closeLog) c.push({t: [`آخر إغلاق ${R.closeLog.cb}: Δφ ${R.closeLog.d.toFixed(0)}° · تيار ${R.closeLog.Ia.toFixed(0)} A`, `Last ${R.closeLog.cb} closing: Δφ ${R.closeLog.d.toFixed(0)}° · ${R.closeLog.Ia.toFixed(0)} A`], bad: R.closeLog.Ipu > 2});
  return c;
}

/* ---------------- experiments ---------------- */
const start = (k, t) => G.do(t || [`شغّل المولد ${k[1]} (START)`, `Start generator ${k[1]} (START)`], S => { S[k].on = true; S[k].crank = 2; S[k].trip = null; }, [`c:act:start:${k}`], 'btn');
const ready = k => G.wait([`انتظر حتى يستقر المولد ${k[1]}`, `Wait for generator ${k[1]} to settle`], S => S[k].fe > 0.97 && S[k].crank === 0 && S[k].v > 350);
const cb = (n, on, t) => G.do(t || [`${on ? 'أغلق' : 'افتح'} ${n}`, `${on ? 'Close' : 'Open'} ${n}`], (S, X) => { if (on) closeCB(S, X.R, n, X); else { S[n] = false; } }, [`c:act:cb:${n}`], 'breaker');
const set = (t, o, hl) => G.set(t, o, hl);
const settle = t => G.wait(t || ['انتظر استقرار القراءات', 'Wait for readings to settle'], (S, R) => (R.calm || 0) > 1.5 && ['g1', 'g2'].every(k => !S[k].on || S[k].fe === 1));
const ISL = {grid: false, CB1: false, CB2: false, CB3: false, CB4: true};
const ex = (id, t, aim, note, g, more) => Object.assign({id, t, aim, note, w: (more && more.w) || [], g: () => [G.reset()].concat(((more && more.w) || []).map(([a, b]) => G.w(a, b, jl)), g)}, more || {});
const fcol = k => ({h: [`تردد المولد ${k[1]}`, `Gen ${k[1]} frequency`], u: 'Hz', d: 2, v: S => S[k].f});
const vcol = k => ({h: [`جهد المولد ${k[1]}`, `Gen ${k[1]} voltage`], u: 'V', d: 0, v: S => S[k].v});
const pcol = (k, th) => ({h: [`قدرة المولد ${k[1]}`, `Gen ${k[1]} power`], u: 'kW', d: 1, v: (S, R) => R[k].P, th, ta: 0.8});
const qcol = (k, th) => ({h: [`غير الفعالة ${k[1]}`, `Gen ${k[1]} reactive`], u: 'kVAR', d: 1, v: (S, R) => R[k].Q, th, ta: 0.8});
const W = s => s.trim().split(/\s+/).map(p => p.split('>'));
const DARK = W('G2.a>H1.1 BUS.a>H1.2 G2.b>H2.1 BUS.b>H2.2 G2.c>H3.1 BUS.c>H3.2');
const ROT = W('G2.a>H1.1 BUS.a>H1.2 G2.b>H2.1 BUS.c>H2.2 G2.c>H3.1 BUS.b>H3.2');
const syncClose = (n, t) => ({t: t || [`أغلق ${n} لحظة التزامن (المؤشر عند 12 والمصابيح مطفأة)`, `Close ${n} at synchronism (pointer at 12, lamps dark)`], wait: (S, R) => R.sync && R.sync.ok && R.sync.perm && Math.abs(R.sync.d) < 6, a: (S, X) => closeCB(S, X.R, n, X), hl: [`c:act:cb:${n}`], snd: 'breaker'});
const syncTo = (lo) => G.wait(['انتظر لحظة التزامن (المؤشر عند 12 ببطء والمصابيح مطفأة)', 'Wait for synchronism (pointer slowly at 12, lamps dark)'], (S, R) => R.sync && R.sync.ok && R.sync.perm && Math.abs(R.sync.d) < (lo || 6));

const EXPS = [
  ex('e01', ['تشغيل المولد وضبط الجهد والتردد بلا حمل', 'Starting the generator and setting no-load voltage and frequency'],
    ['تشغيل مولد ديزل وضبط الحاكم والمنظم للحصول على 400 V و50 Hz.', 'Start a diesel generator and set the governor and AVR for 400 V and 50 Hz.'],
    ['الحاكم (Governor) يحدد سرعة المحرك أي التردد، والمنظم الآلي للجهد (AVR) يحدد تيار الإثارة أي الجهد. ابدأ والقاطع CB2 مفتوح.', 'The governor sets engine speed, i.e. frequency; the AVR sets field current, i.e. voltage. Start with CB2 open.'],
    [set(['افصل الوطنية وافتح كل القواطع', 'Grid off, all breakers open'], Object.assign({}, ISL, {CB4: false})), set(['اضبط الحاكم 48 Hz والمنظم 380 V', 'Set governor 48 Hz and AVR 380 V'], {g1: Object.assign(gen0(), {fset: 48, vset: 380})}, ['c:g1.fset']), start('g1'), ready('g1'), G.rec(['سجّل', 'Record']), G.do(['اضبط الحاكم على 50 Hz والمنظم على 400 V', 'Set the governor to 50 Hz and the AVR to 400 V'], S => { S.g1.fset = 50; S.g1.vset = 400; }, ['c:g1.fset', 'c:g1.vset'], 'knob'), settle(), G.rec(['سجّل', 'Record'])],
    {setup: S => Object.assign(S, ISL, {CB4: false}), tol: 0.01, cols: [{h: ['ضبط الحاكم', 'Governor set'], u: 'Hz', d: 1, v: S => S.g1.fset}, fcol('g1'), {h: ['ضبط المنظم', 'AVR set'], u: 'V', d: 0, v: S => S.g1.vset}, Object.assign(vcol('g1'), {th: S => S.g1.vset})],
     chk: [{t: ['المولد يعمل بلا حمل عند 50 Hz و400 V', 'Generator at 50 Hz and 400 V on no load'], ok: S => S.g1.fe > 0.97 && Math.abs(S.g1.f - 50) < 0.1 && Math.abs(S.g1.v - 400) < 4}]}),
  ex('e02', ['خاصية الحاكم: هبوط التردد مع الحمل', 'Governor droop: frequency falls with load'],
    ['قياس خاصية ميل الحاكم 4% لمولد منفرد.', 'Measure the 4 % governor droop of an isolated generator.'],
    ['مع ميل 4% ينخفض التردد 2 Hz من اللاحمل إلى الحمل الكامل 80 kW: f = f₀ − 2 × P/80. هذا الميل هو ما يسمح بتقاسم الحمل بين المولدات.', 'With 4 % droop the frequency falls 2 Hz from no load to full load 80 kW: f = f₀ − 2 × P/80. This droop is what lets generators share load.'],
    [set(['افصل الوطنية، وحمل الاختبار 0', 'Grid off, load bank 0'], Object.assign({}, ISL, {pl: 0, ql: 0, CB4: true})), start('g1'), ready('g1'), cb('CB2', true)].concat([0, 20, 40, 60, 80].map(p => [set([`الحمل ${p} kW`, `Load ${p} kW`], {pl: p}, ['c:pl']), settle(), G.rec(['سجّل', 'Record'])]).flat()),
    {setup: S => Object.assign(S, ISL, {pl: 0, ql: 0}), tol: 0.004, cols: [{h: ['الحمل', 'Load'], u: 'kW', d: 0, v: S => S.pl}, Object.assign(fcol('g1'), {th: S => 50 - 2 * S.pl / 80})],
     chk: [{t: ['التردد ينخفض بزيادة الحمل', 'Frequency falls as load rises'], ok: (S, R, X) => X.rows().length >= 4}]}),
  ex('e03', ['المنظم الآلي للجهد والحمل غير الفعال', 'AVR and reactive load'],
    ['قياس هبوط الجهد مع القدرة غير الفعالة (ميل المنظم 5%).', 'Measure the voltage droop with reactive power (5 % AVR droop).'],
    ['الحمل الحثي (kVAR) يُسقط جهد المولد؛ المنظم ذو الميل 5% يعطي V = V₀ − 20 × Q/60. الحمل المقاومي لا يغير الجهد تقريباً.', 'Inductive load (kVAR) pulls the generator voltage down; a 5 % droop AVR gives V = V₀ − 20 × Q/60. Resistive load hardly changes it.'],
    [set(['افصل الوطنية، الحمل 40 kW و0 kVAR', 'Grid off, load 40 kW and 0 kVAR'], Object.assign({}, ISL, {pl: 40, ql: 0})), start('g1'), ready('g1'), cb('CB2', true)].concat([0, 20, 40, 60].map(q => [set([`Q = ${q} kVAR`, `Q = ${q} kVAR`], {ql: q}, ['c:ql']), settle(), G.rec(['سجّل', 'Record'])]).flat()),
    {setup: S => Object.assign(S, ISL, {pl: 40, ql: 0}), tol: 0.005, cols: [{h: 'Q', u: 'kVAR', d: 0, v: S => S.ql}, Object.assign(vcol('g1'), {th: S => 400 - 20 * S.ql / 60})],
     chk: [{t: ['الجهد ينخفض مع الحمل الحثي', 'Voltage falls with inductive load'], ok: (S, R, X) => X.rows().length >= 3}]}),
  ex('e04', ['تحميل المولد ومعامل القدرة', 'Loading the generator and power factor'],
    ['حساب التيار ومعامل القدرة من P وQ والتحقق منهما.', 'Work out current and power factor from P and Q and check them.'],
    ['S = √(P² + Q²)، I = S ÷ (√3 V)، PF = P ÷ S. المولد 100 kVA مصمم لمعامل قدرة 0.8: 80 kW و60 kVAR وتيار 144 A.', 'S = √(P² + Q²), I = S ÷ (√3 V), PF = P ÷ S. The 100 kVA set is rated at 0.8 PF: 80 kW, 60 kVAR, 144 A.'],
    [set(['افصل الوطنية', 'Grid off'], Object.assign({}, ISL, {pl: 30, ql: 10})), start('g1'), ready('g1'), cb('CB2', true)].concat([[30, 10], [60, 30], [80, 60]].map(([p, q]) => [set([`الحمل ${p} kW و${q} kVAR`, `Load ${p} kW and ${q} kVAR`], {pl: p, ql: q}, ['c:pl', 'c:ql']), settle(), G.rec(['سجّل', 'Record'])]).flat()),
    {setup: S => Object.assign(S, ISL), tol: 0.02, cols: [{h: 'P', u: 'kW', d: 1, v: (S, R) => R.g1.P}, {h: 'Q', u: 'kVAR', d: 1, v: (S, R) => R.g1.Q}, {h: 'I', u: 'A', d: 1, v: (S, R) => R.g1.I, th: (S, R) => Math.hypot(R.g1.P, R.g1.Q) * 1000 / (Math.sqrt(3) * S.g1.v)}, {h: 'PF', d: 3, v: (S, R) => R.g1.P / Math.hypot(R.g1.P, R.g1.Q), th: S => S.pl / Math.hypot(S.pl, S.ql)}],
     chk: [{t: ['وصل المولد إلى حمله المقنن 80 kW / 60 kVAR', 'Generator at its rating 80 kW / 60 kVAR'], ok: (S, R) => R.g1 && R.g1.P > 76 && R.g1.Q > 55}]}),
  ex('e05', ['حماية الحمل الزائد للمولد', 'Generator overload protection'],
    ['تجاوز 110% من القدرة وملاحظة فصل القاطع بعد التأخير.', 'Exceed 110 % power and see the breaker trip after its delay.'],
    ['مرحّل الحمل الزائد يفصل CB2 إذا بقيت القدرة فوق 88 kW لخمس ثوانٍ. لاحظ أيضاً هبوط التردد بسبب ميل الحاكم.', 'The overload relay opens CB2 if power stays above 88 kW for five seconds. Note the frequency drop from the droop too.'],
    [set(['افصل الوطنية، الحمل 60 kW', 'Grid off, load 60 kW'], Object.assign({}, ISL, {pl: 60, ql: 20})), start('g1'), ready('g1'), cb('CB2', true), settle(), G.rec(['سجّل', 'Record']), set(['ارفع الحمل إلى 100 kW', 'Raise the load to 100 kW'], {pl: 100}, ['c:pl']), G.wait(['انتظر الفصل', 'Wait for the trip'], S => !S.CB2), G.rec(['سجّل', 'Record'])],
    {setup: S => Object.assign(S, ISL), cols: [{h: ['الحمل', 'Load'], u: 'kW', d: 0, v: S => S.pl}, {h: 'CB2', v: S => (S.CB2 ? ['مغلق', 'closed'] : ['مفصول', 'tripped']), th: S => (S.pl > 88 ? ['مفصول', 'tripped'] : ['مغلق', 'closed'])}, fcol('g1')],
     chk: [{t: ['CB2 فصل بالحمل الزائد', 'CB2 tripped on overload'], ok: (S, R) => R.olTrip === 'g1'}]}),
  ex('e06', ['التحويل اليدوي بين الوطنية والمولد والقفل المتبادل', 'Manual changeover between grid and generator, and the interlock'],
    ['نقل الأحمال من الوطنية إلى المولد يدوياً وفهم سبب القفل المتبادل.', 'Move the loads from grid to generator by hand and see why the interlock is needed.'],
    ['القاعدة: افتح ثم أغلق (Break-before-make). القفل المتبادل يمنع غلق CB1 وCB2 معاً، لأن المولد غير متزامن مع الوطنية فيحدث تيار صدمة هائل. جرّب تعطيل القفل لترى النتيجة (ولا تفعلها في الواقع!).', 'Rule: break before make. The interlock stops CB1 and CB2 closing together, because the generator is not synchronised with the grid and a huge surge results. Try disabling it to see why (never in real life!).'],
    [set(['الوطنية تغذي الأحمال عبر CB1', 'Grid feeds the loads through CB1'], {grid: true, CB1: true, CB2: false, pl: 40, ql: 20}), start('g1'), ready('g1'), cb('CB2', true, ['حاول غلق CB2 والوطنية موصولة (القفل يمنعك)', 'Try closing CB2 with the grid on (the interlock stops you)']), G.rec(['سجّل', 'Record']), cb('CB1', false, ['افتح CB1 (تنقطع الأحمال لحظة)', 'Open CB1 (loads drop for a moment)']), cb('CB2', true, ['أغلق CB2: الأحمال على المولد', 'Close CB2: loads on the generator']), settle(), G.rec(['سجّل', 'Record'])],
    {cols: [{h: 'CB1', v: S => (S.CB1 ? ['مغلق', 'closed'] : ['مفتوح', 'open'])}, {h: 'CB2', v: S => (S.CB2 ? ['مغلق', 'closed'] : ['مفتوح', 'open'])}, {h: ['مصدر الأحمال', 'Load source'], v: S => (S.CB1 && S.grid ? ['الوطنية', 'grid'] : S.CB2 ? ['المولد 1', 'Gen 1'] : ['لا شيء', 'none'])}],
     chk: [{t: ['القفل منع غلق القاطعين معاً', 'The interlock blocked closing both'], ok: (S, R) => R.msg && R.msg[1].startsWith('The interlock')}, {t: ['الأحمال على المولد', 'Loads on the generator'], ok: S => S.CB2 && !S.CB1 && S.g1.fe > 0.9}]}),
  ex('e07', ['التحويل الآلي ATS عند انقطاع الوطنية', 'ATS transfer on mains failure'],
    ['متابعة تسلسل ATS: تأخير البدء، تشغيل المولد، التسخين، ثم نقل الأحمال.', 'Follow the ATS sequence: start delay, generator start, warm-up, then load transfer.'],
    ['زمن انقطاع الأحمال = تأخير البدء + زمن التدوير والاستقرار + التسخين. قلّل التسخين للأحمال الحرجة، لكن لا تحذفه.', 'Load outage time = start delay + cranking and run-up + warm-up. Shorten the warm-up for critical loads, but do not remove it.'],
    [set(['الوضع آلي، الوطنية متوفرة', 'AUTO mode, grid present'], {ats: 'AUTO', atsSt: 'grid', grid: true, CB1: true, CB2: false, pl: 40, ql: 20, tf: 3, tw: 5}, ['c:set:ats:AUTO']), G.do(['اقطع الوطنية', 'Switch the grid off'], S => { S.grid = false; }, ['c:grid'], 'off'), G.wait(['انتظر حتى تنتقل الأحمال إلى المولد', 'Wait for the loads to move to the generator'], S => S.atsSt === 'gen' && S.CB2), G.rec(['سجّل زمن التحويل', 'Record the transfer time'])],
    {setup: S => Object.assign(S, {ats: 'AUTO', atsSt: 'grid', CB1: true}), tol: 0.05, cols: [{h: ['تأخير البدء', 'Start delay'], u: 's', d: 0, v: S => S.tf}, {h: ['التسخين', 'Warm-up'], u: 's', d: 0, v: S => S.tw}, {h: ['زمن الإقلاع حتى الجاهزية', 'Crank to ready'], u: 's', d: 1, v: (S, R) => R.tRun}, {h: ['زمن الانقطاع', 'Outage time'], u: 's', d: 1, v: (S, R) => R.tXfer, th: (S, R) => S.tf + (R.tRun || 0) + S.tw, ta: 0.3}],
     chk: [{t: ['الأحمال انتقلت آلياً إلى المولد', 'Loads moved to the generator automatically'], ok: S => S.atsSt === 'gen' && S.CB2}]}),
  ex('e08', ['رجوع الوطنية والتبريد', 'Mains return, retransfer and cool-down'],
    ['متابعة رجوع الأحمال إلى الوطنية بعد استقرارها، ثم تبريد المولد وإيقافه.', 'Follow the return to mains after it stabilises, then the generator cool-down and stop.'],
    ['تأخير الرجوع يحمي من عودة متقطعة للوطنية. بعد النقل يدور المولد بلا حمل زمن التبريد ثم يتوقف، ليحمي الشاحن التوربيني.', 'The retransfer delay guards against a flickering return. After transfer the generator idles for the cool-down, protecting the turbocharger, then stops.'],
    [set(['الوضع آلي والأحمال على المولد', 'AUTO with loads on the generator'], {ats: 'AUTO', grid: false, pl: 40, ql: 20, tr: 6, tc: 5}), G.wait(['انتظر تشغيل المولد ونقل الأحمال', 'Wait for the generator to take the load'], S => S.atsSt === 'gen'), G.do(['أعد الوطنية', 'Restore the grid'], S => { S.grid = true; }, ['c:grid'], 'on'), G.wait(['انتظر الرجوع إلى الوطنية', 'Wait for the return to mains'], S => S.atsSt === 'cool' && S.CB1), G.rec(['سجّل زمن الرجوع', 'Record the retransfer time']), G.wait(['انتظر إيقاف المولد', 'Wait for the generator to stop'], (S, R) => R.coolDone)],
    {setup: S => Object.assign(S, {ats: 'AUTO', atsSt: 'grid', CB1: true}), tol: 0.1, cols: [{h: ['تأخير الرجوع', 'Retransfer delay'], u: 's', d: 0, v: S => S.tr}, {h: ['الزمن المقاس', 'Measured'], u: 's', d: 1, v: (S, R) => R.tRet, th: S => S.tr}],
     chk: [{t: ['الأحمال رجعت إلى الوطنية', 'Loads back on the grid'], ok: S => S.CB1 && !S.CB2 && S.grid}, {t: ['المولد توقف بعد التبريد', 'Generator stopped after cool-down'], ok: (S, R) => R.coolDone}]}),
  ex('e09', ['مصابيح التزامن: طريقة المصابيح المطفأة', 'Synchronising lamps: dark-lamp method'],
    ['ربط ثلاثة مصابيح بين المولد 2 والقضيب وتحديد لحظة التزامن عند انطفائها معاً.', 'Wire three lamps between Gen 2 and the bus and find synchronism when they all go dark.'],
    ['كل مصباح بين الطور نفسه على جانبي CB3. فرق التردد يجعلها تضيء وتنطفئ معاً بتردد يساوي فرق التردد. أغلق CB3 في منتصف فترة الظلام. إذا أضاءت المصابيح بالتتابع فتسلسل الأطوار خاطئ.', 'Each lamp sits across the same phase on both sides of CB3. The slip makes them flash together at the slip frequency. Close CB3 in the middle of the dark period. If they light in turn, the phase sequence is wrong.'],
    [set(['الوطنية مفصولة، المولد 1 يغذي القضيب', 'Grid off, Gen 1 feeds the bus'], Object.assign({}, ISL, {pl: 40, ql: 20})), start('g1'), ready('g1'), cb('CB2', true), set(['اضبط المولد 2 على 50.10 Hz', 'Set Gen 2 to 50.10 Hz'], {g2: Object.assign(gen0(), {fset: 50.1 + 40 / 80 * 2 * 0})}), start('g2'), ready('g2'), G.do(['اضبط حاكم المولد 2 أعلى قليلاً من القضيب (فرق 0.1 Hz)', 'Set Gen 2 governor slightly above the bus (0.1 Hz slip)'], S => { S.g2.fset = S.fb + 0.1; }, ['c:g2.fset'], 'knob'), G.rec(['سجّل فرق التردد', 'Record the slip']), syncClose('CB3'), settle(), G.rec(['سجّل', 'Record'])],
    {w: DARK, setup: S => Object.assign(S, ISL, {pl: 40, ql: 20}), cols: [{h: ['فرق التردد', 'Slip'], u: 'Hz', d: 2, v: S => S.g2.f - S.fb}, {h: ['جهد المصباح 1', 'Lamp 1 V'], u: 'V', d: 0, v: (S, R) => R.lv[0]}, {h: 'CB3', v: S => (S.CB3 ? ['مغلق', 'closed'] : ['مفتوح', 'open'])}],
     chk: [{t: ['المصابيح الثلاثة تضيء وتنطفئ معاً', 'The three lamps flash together'], ok: (S, R) => R.lamps && R.lamps[0] > 0.3 && Math.abs(R.lamps[0] - R.lamps[1]) < 0.02}, {t: ['CB3 أُغلق بتزامن سليم', 'CB3 closed in synchronism'], ok: (S, R) => R.goodClose === 'CB3'}]}),
  ex('e10', ['مصابيح التزامن: طريقة المصابيح الدوارة', 'Synchronising lamps: rotating-lamp method'],
    ['تبديل توصيل مصباحين لرؤية اتجاه الدوران ومعرفة أي المصدرين أسرع.', 'Cross two lamps to see the rotation and tell which source is faster.'],
    ['المصباح 1 على الطور نفسه، و2 و3 متعاكسان (B مع C). الضوء يدور: اتجاهه يبيّن هل المولد أسرع أم أبطأ. لحظة التزامن: المصباح 1 مطفأ و2 و3 متساويان في السطوع.', 'Lamp 1 on the same phase, lamps 2 and 3 crossed (B to C). The light rotates and its direction shows whether the generator is fast or slow. Synchronism: lamp 1 dark, lamps 2 and 3 equally bright.'],
    [set(['الوطنية مفصولة، المولد 1 يغذي القضيب', 'Grid off, Gen 1 feeds the bus'], Object.assign({}, ISL, {pl: 40, ql: 20})), start('g1'), ready('g1'), cb('CB2', true), start('g2'), ready('g2'), G.do(['اضبط المولد 2 أبطأ بـ 0.15 Hz', 'Set Gen 2 0.15 Hz slow'], S => { S.g2.fset = S.fb - 0.15; }, ['c:g2.fset'], 'knob'), G.rec(['سجّل: المولد أبطأ', 'Record: generator slow']), G.do(['اضبطه أسرع بـ 0.1 Hz', 'Set it 0.1 Hz fast'], S => { S.g2.fset = S.fb + 0.1; }, ['c:g2.fset'], 'knob'), G.rec(['سجّل: المولد أسرع', 'Record: generator fast']), syncClose('CB3')],
    {w: ROT, setup: S => Object.assign(S, ISL, {pl: 40, ql: 20}), cols: [{h: ['فرق التردد', 'Slip'], u: 'Hz', d: 2, v: S => S.g2.f - S.fb}, {h: ['الاتجاه', 'Rotation'], v: S => (S.g2.f > S.fb ? ['أسرع', 'fast'] : ['أبطأ', 'slow'])}],
     chk: [{t: ['المصباح 1 مطفأ و2 و3 متساويان', 'Lamp 1 dark, 2 and 3 equal'], ok: (S, R) => R.lamps && R.lamps[0] < 0.05 && R.lamps[1] > 0.6 && Math.abs(R.lamps[1] - R.lamps[2]) < 0.05}, {t: ['CB3 أُغلق بتزامن سليم', 'CB3 closed in synchronism'], ok: (S, R) => R.goodClose === 'CB3'}]}),
  ex('e11', ['منظار التزامن ومرحّل فحص التزامن', 'Synchroscope and check-sync relay'],
    ['تزامن المولد 2 مع القضيب بالمنظار، ورؤية ماذا يحدث عند الإغلاق الخاطئ.', 'Synchronise Gen 2 with the bus by the synchroscope and see what a bad closing does.'],
    ['شروط التزامن: الجهد نفسه، والتردد نفسه تقريباً (المؤشر يدور ببطء باتجاه «أسرع»)، والطور نفسه (المؤشر عند الساعة 12)، وتسلسل الأطوار نفسه. مرحّل فحص التزامن يمنع الإغلاق خارج النافذة.', 'Conditions: same voltage, nearly the same frequency (pointer turning slowly towards FAST), same phase (pointer at 12 o\'clock) and same phase sequence. The check-sync relay blocks closing outside the window.'],
    [set(['الوطنية مفصولة، المولد 1 يغذي القضيب', 'Grid off, Gen 1 feeds the bus'], Object.assign({}, ISL, {pl: 40, ql: 20, ssel: 3, csync: true})), start('g1'), ready('g1'), cb('CB2', true), start('g2'), ready('g2'), G.do(['اضبط المولد 2 أسرع بـ 0.08 Hz ومساوياً في الجهد', 'Set Gen 2 0.08 Hz fast and at equal voltage'], S => { S.g2.fset = S.fb + 0.08; S.g2.vset = Math.round(S.vb); }, ['c:g2.fset', 'c:g2.vset'], 'knob'), syncClose('CB3'), G.rec(['سجّل ظروف الإغلاق', 'Record the closing conditions'])],
    {setup: S => Object.assign(S, ISL, {pl: 40, ql: 20, ssel: 3, csync: true}), cols: [{h: 'Δφ', u: '°', d: 1, v: (S, R) => R.closeLog && R.closeLog.d}, {h: 'Δf', u: 'Hz', d: 2, v: (S, R) => R.closeLog && R.closeLog.df}, {h: 'ΔV', u: '%', d: 1, v: (S, R) => R.closeLog && R.closeLog.dv}, {h: ['تيار الإغلاق', 'Closing current'], u: 'A', d: 0, v: (S, R) => R.closeLog && R.closeLog.Ia, th: (S, R) => (R.closeLog ? 2 * Math.sin(Math.abs(R.closeLog.d) * d2r / 2) / XS * SN * 1000 / (Math.sqrt(3) * VN) : null), tol: 0.15, ta: 20}],
     chk: [{t: ['إغلاق ضمن نافذة التزامن', 'Closing inside the sync window'], ok: (S, R) => R.goodClose === 'CB3'}]}),
  ex('e12', ['تقاسم الحمل الفعال بين مولدين', 'Active load sharing between two generators'],
    ['ضبط الحاكمين لتقاسم الكيلوواط بالتساوي بين المولدين.', 'Adjust the two governors so the kW are shared equally.'],
    ['بعد التوازي، المولد ذو ضبط الحاكم الأعلى يأخذ حملاً أكبر. لنقل الحمل ارفع حاكم أحدهما واخفض الآخر بالمقدار نفسه، فيبقى التردد ثابتاً.', 'Once paralleled, the set with the higher governor setting takes more load. To shift load raise one governor and lower the other equally, keeping frequency steady.'],
    [set(['الوطنية مفصولة، الحمل 80 kW', 'Grid off, load 80 kW'], Object.assign({}, ISL, {pl: 80, ql: 40, csync: true})), start('g1'), start('g2'), ready('g1'), ready('g2'), cb('CB2', true), G.do(['زامن المولد 2 (أسرع بـ 0.08 Hz)', 'Synchronise Gen 2 (0.08 Hz fast)'], S => { S.g2.fset = S.fb + 0.08; S.g2.vset = Math.round(S.vb); }, ['c:g2.fset'], 'knob'), syncClose('CB3'), settle(), G.rec(['سجّل: تقاسم غير متساوٍ', 'Record: unequal sharing']), G.do(['ساوِ ضبط الحاكمين', 'Make both governor settings equal'], S => { const m = (S.g1.fset + S.g2.fset) / 2; S.g1.fset = +m.toFixed(2); S.g2.fset = +m.toFixed(2); }, ['c:g1.fset', 'c:g2.fset'], 'knob'), settle(), G.rec(['سجّل: تقاسم متساوٍ', 'Record: equal sharing'])],
    {setup: S => Object.assign(S, ISL, {pl: 80, ql: 40}), tol: 0.03, cols: [pcol('g1', (S, R) => (Math.abs(S.g1.fset - S.g2.fset) < 0.01 ? S.pl / 2 : null)), pcol('g2', (S, R) => (Math.abs(S.g1.fset - S.g2.fset) < 0.01 ? S.pl / 2 : null)), {h: ['تردد القضيب', 'Bus frequency'], u: 'Hz', d: 2, v: S => S.fb}],
     chk: [{t: ['المولدان متوازيان', 'Both generators in parallel'], ok: S => S.CB2 && S.CB3}, {t: ['الحمل مقسوم بالتساوي', 'Load shared equally'], ok: (S, R) => S.CB2 && S.CB3 && Math.abs(R.g1.P - R.g2.P) < 2}]}),
  ex('e13', ['تقاسم الحمل غير الفعال والتيار الدائر', 'Reactive sharing and circulating current'],
    ['ضبط المنظمين لتقاسم kVAR ورؤية التيار الدائر عند اختلاف الإثارة.', 'Adjust the AVRs to share kVAR and see circulating current when excitations differ.'],
    ['إذا رُفعت إثارة مولد واحد يعطي kVAR أكثر ويأخذ الآخر kVAR (تيار دائر) دون تغير الحمل. معامل القدرة يختلف بين المولدين. ساوِ ضبط المنظمين لتتساوى التيارات.', 'Raising one set\'s excitation makes it supply more kVAR while the other absorbs it (circulating current) with no change in load. The power factors differ. Equal AVR settings equalise the currents.'],
    [set(['الوطنية مفصولة، الحمل 60 kW و20 kVAR', 'Grid off, load 60 kW and 20 kVAR'], Object.assign({}, ISL, {pl: 60, ql: 20, csync: true})), start('g1'), start('g2'), ready('g1'), ready('g2'), cb('CB2', true), G.do(['زامن المولد 2', 'Synchronise Gen 2'], S => { S.g2.fset = S.fb + 0.08; S.g2.vset = Math.round(S.vb); }, ['c:g2.fset'], 'knob'), syncClose('CB3'), G.do(['ساوِ الحاكمين', 'Equalise the governors'], S => { S.g1.fset = 50; S.g2.fset = 50; }), G.do(['ارفع إثارة المولد 1 إلى 420 V', 'Raise Gen 1 excitation to 420 V'], S => { S.g1.vset = 420; S.g2.vset = 400; }, ['c:g1.vset'], 'knob'), settle(), G.rec(['سجّل', 'Record']), G.do(['ساوِ المنظمين على 400 V', 'Equalise both AVRs at 400 V'], S => { S.g1.vset = 400; S.g2.vset = 400; }, ['c:g1.vset'], 'knob'), settle(), G.rec(['سجّل', 'Record'])],
    {setup: S => Object.assign(S, ISL, {pl: 60, ql: 20}), tol: 0.05, cols: [qcol('g1', S => (S.g1.vset === S.g2.vset ? S.ql / 2 : null)), qcol('g2', S => (S.g1.vset === S.g2.vset ? S.ql / 2 : null)), {h: ['تيار المولد 1', 'Gen 1 current'], u: 'A', d: 0, v: (S, R) => R.g1.I}, {h: ['تيار المولد 2', 'Gen 2 current'], u: 'A', d: 0, v: (S, R) => R.g2.I}],
     chk: [{t: ['ظهر تيار دائر (أحد المولدين يمتص kVAR)', 'Circulating current seen (one set absorbs kVAR)'], ok: (S, R) => S.CB2 && S.CB3 && (R.g1.Q < -1 || R.g2.Q < -1)}, {t: ['تقاسم kVAR متساوٍ', 'Equal kVAR sharing'], ok: (S, R) => S.CB2 && S.CB3 && Math.abs(R.g1.Q - R.g2.Q) < 1.5}]}),
  ex('e14', ['ربط المولد بالوطنية (قضيب لانهائي)', 'Generator on the grid (infinite bus)'],
    ['تزامن المولد مع الوطنية والتحكم بالقدرة المصدّرة بالحاكم.', 'Synchronise the generator with the grid and control its output with the governor.'],
    ['على الوطنية لا يتغير التردد؛ رفع ضبط الحاكم يزيد قدرة المولد: P = (f_set − 50) ÷ (0.04 × 50) × 80 kW. ورفع الإثارة يزيد kVAR فقط.', 'On the grid the frequency does not move; raising the governor setting raises the output: P = (f_set − 50) ÷ (0.04 × 50) × 80 kW. Raising excitation only raises kVAR.'],
    [set(['الوطنية تغذي القضيب، فحص التزامن مفعّل', 'Grid feeds the bus, check-sync on'], {grid: true, CB1: true, CB2: false, CB3: false, pl: 60, ql: 20, ssel: 2, csync: true, ilk: false}), start('g1'), ready('g1'), G.do(['اضبط المولد 1 أسرع بـ 0.08 Hz', 'Set Gen 1 0.08 Hz fast'], S => { S.g1.fset = 50.08; S.g1.vset = 400; }, ['c:g1.fset'], 'knob'), syncClose('CB2')].concat([50.5, 51.0, 51.5].map(f => [G.do([`اضبط الحاكم ${f} Hz`, `Set governor ${f} Hz`], S => { S.g1.fset = f; }, ['c:g1.fset'], 'knob'), settle(), G.rec(['سجّل', 'Record'])]).flat()),
    {setup: S => Object.assign(S, {grid: true, CB1: true, ilk: false, ssel: 2, csync: true}), tol: 0.03, cols: [{h: ['ضبط الحاكم', 'Governor set'], u: 'Hz', d: 2, v: S => S.g1.fset}, pcol('g1', S => (S.g1.fset - 50) / (DF * FN) * PR), {h: ['تردد القضيب', 'Bus frequency'], u: 'Hz', d: 2, v: S => S.fb, th: () => 50, tol: 0.001}],
     chk: [{t: ['المولد متوازٍ مع الوطنية', 'Generator paralleled with the grid'], ok: S => S.CB1 && S.CB2 && S.grid}, {t: ['القدرة تزيد مع ضبط الحاكم والتردد ثابت', 'Power rises with the governor, frequency fixed'], ok: (S, R) => S.CB2 && S.CB1 && R.g1.P > 30}]}),
  ex('e15', ['حماية القدرة العكسية', 'Reverse power protection'],
    ['خفض حاكم مولد متوازٍ حتى يعمل كمحرك وملاحظة فصل مرحّل القدرة العكسية.', 'Lower the governor of a paralleled set until it motors and see the reverse-power relay trip.'],
    ['إذا قلّ وقود المحرك أو خُفض حاكمه وهو على التوازي، يسحب المولد قدرة من القضيب ويدير المحرك (يعمل كمحرك). مرحّل القدرة العكسية (−5% لثانيتين) يفصل قاطعه.', 'If the engine loses fuel or its governor is lowered while paralleled, the set draws power from the bus and drives the engine (motoring). The reverse-power relay (−5 % for 2 s) opens its breaker.'],
    [set(['الوطنية تغذي القضيب', 'Grid feeds the bus'], {grid: true, CB1: true, CB2: false, pl: 40, ql: 10, ssel: 2, csync: true, ilk: false}), start('g1'), ready('g1'), G.do(['زامن المولد 1', 'Synchronise Gen 1'], S => { S.g1.fset = 50.08; S.g1.vset = 400; }, ['c:g1.fset'], 'knob'), syncClose('CB2'), G.do(['خفّض الحاكم إلى 49.6 Hz', 'Lower the governor to 49.6 Hz'], S => { S.g1.fset = 49.6; }, ['c:g1.fset'], 'knob'), G.wait(['انتظر الفصل', 'Wait for the trip'], S => !S.CB2), G.rec(['سجّل', 'Record'])],
    {setup: S => Object.assign(S, {grid: true, CB1: true, ilk: false, ssel: 2, csync: true}), cols: [{h: ['ضبط الحاكم', 'Governor set'], u: 'Hz', d: 2, v: S => S.g1.fset}, {h: ['القدرة قبل الفصل', 'Power before trip'], u: 'kW', d: 1, v: (S, R) => R.pBefore, th: S => (S.g1.fset - 50) / (DF * FN) * PR, ta: 1}, {h: 'CB2', v: S => (S.CB2 ? ['مغلق', 'closed'] : ['مفصول', 'tripped']), th: () => ['مفصول', 'tripped']}],
     chk: [{t: ['مرحّل القدرة العكسية فصل CB2', 'The reverse-power relay opened CB2'], ok: (S, R) => R.rpTrip === 'g1'}]})
];

function observe(S, R) { if (R.g1 && S.CB2) R.pBefore = R.g1.P; }


/* circuit diagram for the report: each synchronising lamp sits between one phase of G2 and one phase of the busbar */
function circuit(E, SC) {
  if (!E.w || !E.w.length) return null;
  const ar = document.documentElement.dataset.lang !== 'en', PH = {a: 'L1', b: 'L2', c: 'L3'}, els = [];
  [1, 2, 3].forEach(i => {
    const peer = t => { const w = E.w.find(x => x.includes(`H${i}.${t}`)); return w ? w.find(x => x !== `H${i}.${t}`) : null; };
    const g = peer(1), b = peer(2); if (!g || !b) return;
    const n = '_N' + i;
    els.push({id: 'S' + i, kind: /^G2/.test(g) ? 'gen' : 'vac', a: 'x' + i + g, b: n, label: (/^G2/.test(g) ? 'G2 ' : (ar ? 'القضبان ' : 'Bus ')) + PH[g.slice(-1)]});
    els.push({id: 'H' + i, kind: 'lamp', a: 'x' + i + g, b: 'y' + i + b, label: 'H' + i});
    els.push({id: 'T' + i, kind: /^G2/.test(b) ? 'gen' : 'vac', a: n, b: 'y' + i + b, label: (/^G2/.test(b) ? 'G2 ' : (ar ? 'القضبان ' : 'Bus ')) + PH[b.slice(-1)]});
  });
  return {els, notes: [ar ? 'كل مصباح بين طور من المولد G2 وطور من القضبان، ونقطة التعادل N مشتركة.' : 'Each lamp sits between one phase of G2 and one phase of the busbar; the neutral N is shared.']};
}
window.XLAB.run({ circuit: circuit,
  id: 'gen', vb: [2000, 1310], init, exps: EXPS, jl, sub: 2,
  lims: {'g1.fset': {min: 45, max: 55, step: 0.05}, 'g2.fset': {min: 45, max: 55, step: 0.05}, 'g1.vset': {min: 360, max: 440, step: 2}, 'g2.vset': {min: 360, max: 440, step: 2}, pl: {min: 0, max: 150, step: 5}, ql: {min: 0, max: 100, step: 5}, tf: {min: 1, max: 30, step: 1}, tw: {min: 1, max: 30, step: 1}, tr: {min: 1, max: 30, step: 1}, tc: {min: 1, max: 30, step: 1}},
  stat, dyn, chips,
  onSet: (S, k, X) => {
    if (k === 'grid') X.SND.play(S.grid ? 'on' : 'off');
    if (X.R) X.R.lastAct = X.R.t;
  },
  act: (k, S, X, v) => {
    const R = X.R; if (R) R.lastAct = R.t;
    if (k === 'start') { const g = S[v]; if (!g.on) { g.on = true; g.crank = 2; g.trip = null; X.SND.play('btn'); } }
    if (k === 'stop') { S[v].on = false; X.SND.play('off'); }
    if (k === 'greset') { S[v].trip = null; S.damage = null; X.SND.play('btn'); }
    if (k === 'cb') { if (S[v]) { if (S.ats === 'AUTO' && (v === 'CB1' || v === 'CB2')) { R.msg = ['الوضع آلي: ATS يتحكم بالقاطعين', 'AUTO mode: the ATS operates these breakers']; X.SND.play('warn'); return; } S[v] = false; X.SND.play('breaker'); } else { R.msg = null; closeCB(S, R, v, X); } }
    if (k === 'step') S.pl = clamp(S.pl + (+v), 0, 150);
  },
  tick: (S, R, dt, X) => { R = tick(S, R, dt, X); observe(S, R); if (R.msg && !R.msgT) R.msgT = R.t; if (R.msgT && R.t - R.msgT > 5) { R.msg = null; R.msgT = 0; } return R; },
  onReset: (S, X) => { const R = X.R; if (R) Object.keys(R).forEach(k => delete R[k]); }
});
})();
