/* Solar PV and storage lab — University of Wasit EE portal (advanced labs series, lab 3).
   Four 550 W modules with bypass diodes wired in any series/parallel arrangement, a DC isolator, an I-V curve tracer,
   a 5 kW hybrid inverter (MPPT 120–450 V, 48 V battery, SBU / utility-first modes), a 48 V 100 Ah LiFePO4 bank,
   the national grid with its supply hours, and a house load board with motor start surges.
   Module curves follow the explicit single-exponential PV model; arrays are built by series/parallel reduction of the
   real cord network, so shading, mismatch and bypass diodes give the true multi-peak curves.
   The sun moves over Wasit (latitude 32.5° N) by month and hour; energy is integrated over a simulated day.
   Designed by Mohammed Hamzah Khudhur. */
(function () {
'use strict';
const {UI, G, nets, clamp} = window.XLAB;
const T = UI.T;
/* ---------------- module (datasheet at STC) ---------------- */
const MOD = {Voc: 49.6, Isc: 14.0, Vmp: 41.7, Imp: 550 / 41.7, P: 550, bV: -0.0035, aI: 0.0005};
const C2 = (MOD.Vmp / MOD.Voc - 1) / Math.log(1 - MOD.Imp / MOD.Isc), C1 = (1 - MOD.Imp / MOD.Isc) * Math.exp(-MOD.Vmp / (C2 * MOD.Voc));
const LAT = 32.5 * Math.PI / 180, BAT = {Ah: 100, R: 0.02}, INV = {P: 5000, Vmin: 120, Vmax: 450, Vabs: 500, eta: 0.94, etaC: 0.97};
const LOADS = [['lamp', ['إنارة', 'Lighting'], 200, 1], ['tv', ['تلفاز وراوتر', 'TV + router'], 150, 1], ['fridge', ['ثلاجة', 'Fridge'], 160, 4], ['ac', ['سبلت 1.5 طن', '1.5 t split AC'], 1500, 3], ['heater', ['سخان ماء', 'Water heater'], 2000, 1], ['wash', ['غسالة', 'Washer'], 500, 3], ['pump', ['مضخة ماء', 'Water pump'], 750, 4]];

function modCurve(Gm, Tc) {   // points [V, I] sorted by V ascending, with the bypass diode below 0 V
  const isc = MOD.Isc * Gm / 1000 * (1 + MOD.aI * (Tc - 25)), voc = Gm > 1 ? MOD.Voc * (1 + MOD.bV * (Tc - 25)) * (1 + 0.045 * Math.log(Gm / 1000)) : 0;
  const pts = [[-0.7, 200], [-0.45, isc]];
  if (voc > 0) for (let k = 0; k <= 70; k++) { const V = voc * k / 70; pts.push([V, Math.max(0, isc * (1 - C1 * (Math.exp(V / (C2 * voc)) - 1)))]); }
  else pts.push([0, 0]);
  return pts;
}
function Iof(c, V) {
  if (V <= c[0][0]) return c[0][1] + (c[0][0] - V) * 200;
  const n = c.length - 1; if (V >= c[n][0]) return c[n][1] - (V - c[n][0]) * 60;
  let lo = 0, hi = n; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m][0] <= V) lo = m; else hi = m; }
  const [v0, i0] = c[lo], [v1, i1] = c[hi]; return v1 === v0 ? i0 : i0 + (i1 - i0) * (V - v0) / (v1 - v0);
}
function Vof(c, I) {   // c has I descending with V
  const n = c.length - 1;
  if (I >= c[0][1]) return c[0][0] - (I - c[0][1]) * 0.005;
  if (I <= c[n][1]) return c[n][0] + (c[n][1] - I) / 60;
  let lo = 0, hi = n; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m][1] >= I) lo = m; else hi = m; }
  const [v0, i0] = c[lo], [v1, i1] = c[hi]; return i1 === i0 ? v0 : v0 + (v1 - v0) * (I - i0) / (i1 - i0);
}
function series(a, b) {
  const Is = new Set(); [a, b].forEach(c => c.forEach(p => { if (p[1] >= 0 && p[1] <= 200) Is.add(+p[1].toFixed(4)); }));
  for (let k = 0; k <= 60; k++) Is.add(k);
  const pts = [...Is].sort((x, y) => y - x).map(I => [Vof(a, I) + Vof(b, I), I]);
  return pts.sort((p, q) => p[0] - q[0]);
}
function parallel(a, b) {
  const Vs = new Set(); [a, b].forEach(c => c.forEach(p => Vs.add(+p[0].toFixed(4))));
  return [...Vs].sort((x, y) => x - y).map(V => [V, Iof(a, V) + Iof(b, V)]);
}
function mpp(c) {
  let best = {P: 0, V: 0, I: 0}; const vmax = Vof(c, 0);
  for (let k = 0; k <= 600; k++) { const V = vmax * k / 600, I = Iof(c, V), P = V * I; if (P > best.P) best = {P, V, I}; }
  return best;
}
/* series–parallel reduction of the module network between two terminals */
function reduce(edges, tp, tn) {
  let E = edges.map(e => Object.assign({}, e)), fault = null, guard = 0;
  while (guard++ < 60) {
    let changed = false;
    for (let i = 0; i < E.length && !changed; i++) for (let j = i + 1; j < E.length && !changed; j++) {
      const a = E[i], b = E[j];
      if (a.a === b.a && a.b === b.b) { E.splice(j, 1); E[i] = {a: a.a, b: a.b, c: parallel(a.c, b.c), n: a.n + b.n}; changed = true; }
      else if (a.a === b.b && a.b === b.a) { fault = ['وحدة موصولة بقطبية معكوسة على التوازي (قصر عبر ثنائي التجاوز)', 'A module is reversed in parallel (short through its bypass diode)']; E.splice(j, 1); E[i] = {a: a.a, b: a.b, c: [[-1, 200], [0.6, 0]], n: a.n + b.n}; changed = true; }
    }
    if (changed) continue;
    const deg = {}; E.forEach(e => { deg[e.a] = (deg[e.a] || 0) + 1; deg[e.b] = (deg[e.b] || 0) + 1; });
    for (const x in deg) {
      if (x === tp || x === tn) continue;
      if (deg[x] === 1) { E = E.filter(e => e.a !== x && e.b !== x); changed = true; break; }
      if (deg[x] === 2) {
        const [e1, e2] = E.filter(e => e.a === x || e.b === x);
        let ne;
        if (e1.b === x && e2.a === x) ne = {a: e1.a, b: e2.b, c: series(e1.c, e2.c), n: e1.n + e2.n};
        else if (e2.b === x && e1.a === x) ne = {a: e2.a, b: e1.b, c: series(e2.c, e1.c), n: e1.n + e2.n};
        else { fault = ['وحدتان متعاكستان على التوالي (+ مع + أو − مع −)', 'Two modules opposed in series (+ to + or − to −)']; ne = {a: e1.b === x ? e1.a : e1.b, b: e2.b === x ? e2.a : e2.b, c: [[-1, 200], [0, 0.0001], [1, 0]], n: e1.n + e2.n}; }
        E = E.filter(e => e !== e1 && e !== e2); E.push(ne); changed = true; break;
      }
    }
    if (!changed) break;
  }
  if (!E.length) return {c: null, fault};
  if (E.length > 1) return {c: null, fault: ['توصيلة غير مدعومة: صحّح ربط الألواح', 'Unsupported arrangement: fix the module wiring']};
  const e = E[0];
  if (e.a === tn && e.b === tp) return {c: e.c, n: e.n, fault};
  if (e.a === tp && e.b === tn) return {c: e.c, n: e.n, rev: true, fault: ['القطبية معكوسة على مدخل الجهاز', 'Reversed polarity at the device input']};
  return {c: null, fault};
}

/* ---------------- sun over Wasit ---------------- */
function sun(S) {
  if (!S.day) return {poa: S.G, Ta: S.Ta, el: 60, az: 0, ghi: S.G};
  const N = 30.4 * (S.month - 1) + 15, d = 23.45 * Math.PI / 180 * Math.sin(2 * Math.PI * (284 + N) / 365), w = (S.hour - 12) * 15 * Math.PI / 180;
  const se = Math.sin(LAT) * Math.sin(d) + Math.cos(LAT) * Math.cos(d) * Math.cos(w), el = Math.asin(clamp(se, -1, 1));
  const az = Math.atan2(Math.sin(w), Math.cos(w) * Math.sin(LAT) - Math.tan(d) * Math.cos(LAT));
  const Tm = [11, 13, 18, 24, 30, 35, 37, 36, 32, 26, 18, 12][S.month - 1], Ta = Tm + 8 * Math.sin((S.hour - 9) / 24 * 2 * Math.PI);
  if (el <= 0.01) return {poa: 0, Ta, el: el * 180 / Math.PI, az: az * 180 / Math.PI, ghi: 0};
  const am = 1 / Math.sin(el), dni = 1000 * Math.pow(0.72, Math.pow(am, 0.678)) * (1 - S.dust / 100), dhi = 0.11 * dni * Math.sin(el) + 25 * Math.sin(el), ghi = dni * Math.sin(el) + dhi;
  const b = S.tilt * Math.PI / 180, g = S.azi * Math.PI / 180, ct = Math.sin(el) * Math.cos(b) + Math.cos(el) * Math.sin(b) * Math.cos(az - g);
  return {poa: Math.max(0, dni * Math.max(0, ct) + dhi * (1 + Math.cos(b)) / 2 + 0.2 * ghi * (1 - Math.cos(b)) / 2), Ta, el: el * 180 / Math.PI, az: az * 180 / Math.PI, ghi};
}
const ocv = soc => { const t = [[0, 46], [5, 49.6], [20, 51.6], [50, 52.6], [90, 53.4], [98, 54.4], [100, 56]]; for (let i = 1; i < t.length; i++) if (soc <= t[i][0]) return t[i - 1][1] + (t[i][1] - t[i - 1][1]) * (soc - t[i - 1][0]) / (t[i][0] - t[i - 1][0]); return 56; };

function init() {
  return {day: false, G: 1000, Ta: 25, month: 6, hour: 12, spd: 0, tilt: 30, azi: 0, dust: 0, shade: 0, QD: false, QB: false, grid: true, sched: false,
    mode: 'SBU', ichg: 50, cut: 20, gchg: false, inv: true, ovl: false, soc: 60, L: {}, E: {pv: 0, load: 0, grid: 0, bin: 0, bout: 0, insol: 0}, fridgeT: 0};
}
function jl(id) {
  const [d, p] = id.split('.');
  const m = {M1: 'لوح 1', M2: 'لوح 2', M3: 'لوح 3', M4: 'لوح 4'};
  if (m[d]) return [`${m[d]} (${p === 'p' ? '+' : '−'})`, `Module ${d[1]} (${p === 'p' ? '+' : '−'})`];
  const nm = {QD: ['عازل DC', 'DC isolator'], TR: ['جهاز منحنى I-V', 'I-V tracer'], INV: ['الانفرتر', 'Inverter'], B: ['البطارية', 'Battery'], GR: ['الوطنية', 'Grid'], LD: ['لوحة الأحمال', 'Load board']}[d] || [d, d];
  const pn = {'i+': 'دخل +', 'i-': 'دخل −', 'o+': 'خرج +', 'o-': 'خرج −', p: '+', n: '−', 'PV+': 'PV +', 'PV-': 'PV −', 'B+': 'BAT +', 'B-': 'BAT −', IL: 'AC-IN L', IN: 'AC-IN N', OL: 'AC-OUT L', ON: 'AC-OUT N', L: 'L', N: 'N'}[p] || p;
  const pe = {'i+': 'in +', 'i-': 'in −', 'o+': 'out +', 'o-': 'out −'}[p] || pn;
  return [`${nm[0]} ${pn}`, `${nm[1]} ${pe}`];
}

/* ---------------- drawing ---------------- */
const MX = [600, 790, 980, 1170];
function stat() {
  let s = `<rect width="2000" height="1360" fill="#122634"/>`;
  s += UI.panel(20, 20, 540, 430, ['الشمس والطقس (الكوت 32.5° ش)', 'Sun and weather (Kut 32.5° N)'], {tfs: 13});
  s += UI.panel(580, 20, 780, 430, ['الألواح الشمسية: 4 × 550 W', 'PV modules: 4 × 550 W']);
  MX.forEach((x, i) => {
    s += `<rect x="${x}" y="70" width="170" height="270" rx="6" fill="#16325a" stroke="#c9d1d8" stroke-width="5"/>`;
    for (let r = 1; r < 6; r++) s += `<line x1="${x}" y1="${70 + r * 45}" x2="${x + 170}" y2="${70 + r * 45}" stroke="#3d5d8a" stroke-width="1.5"/>`;
    for (let c = 1; c < 4; c++) s += `<line x1="${x + c * 42.5}" y1="70" x2="${x + c * 42.5}" y2="340" stroke="#3d5d8a" stroke-width="1.5"/>`;
    s += T(x + 85, 62, [`لوح ${i + 1}`, `Module ${i + 1}`], {fs: 13, w: 800});
    s += UI.jack(`M${i + 1}.p`, x + 125, 385, '#d63a2f', '+', {ly: 28}) + UI.jack(`M${i + 1}.n`, x + 45, 385, '#1d1d1d', '−', {ly: 28});
  });
  s += T(970, 440, 'Voc 49.6 V · Isc 14.0 A · Vmp 41.7 V · Imp 13.2 A · Voc −0.35 %/°C', {fs: 12, c: '#333'});
  s += UI.panel(1380, 20, 600, 430, ['جهاز رسم منحنى I-V', 'I-V curve tracer']);
  s += UI.jack('TR.p', 1430, 405, '#d63a2f', '+', {ly: -18}) + UI.jack('TR.n', 1480, 405, '#1d1d1d', '−', {ly: -18});
  /* isolator + battery */
  s += UI.panel(20, 470, 540, 430, ['عازل DC والبطارية', 'DC isolator and battery']);
  s += UI.jack('QD.i+', 60, 560, '#d63a2f', ['دخل +', 'in +'], {ly: -18}) + UI.jack('QD.i-', 120, 560, '#1d1d1d', ['دخل −', 'in −'], {ly: -18});
  s += UI.jack('QD.o+', 60, 700, '#d63a2f', ['خرج +', 'out +']) + UI.jack('QD.o-', 120, 700, '#1d1d1d', ['خرج −', 'out −']);
  s += `<rect x="290" y="560" width="210" height="250" rx="12" fill="#2c3e50" stroke="#111" stroke-width="2"/>` + T(395, 590, 'LiFePO4 48 V 100 Ah', {fs: 13, c: '#fff', w: 800}) + T(395, 610, '5.12 kWh', {fs: 12, c: '#cfd8dc'});
  s += UI.jack('B.p', 345, 860, '#d63a2f', 'BAT +') + UI.jack('B.n', 445, 860, '#1d1d1d', 'BAT −');
  /* inverter */
  s += UI.panel(580, 470, 560, 870, ['انفرتر هجين 5 kW', '5 kW hybrid inverter']);
  s += `<rect x="610" y="510" width="500" height="380" rx="14" fill="#e9eef1" stroke="#7b858e" stroke-width="2"/>`;
  [['INV.PV+', 640, '#d63a2f', 'PV +'], ['INV.PV-', 700, '#1d1d1d', 'PV −'], ['INV.B+', 780, '#d63a2f', 'BAT +'], ['INV.B-', 840, '#1d1d1d', 'BAT −']].forEach(([id, x, c, l]) => { s += UI.jack(id, x, 1290, c, l, {ly: -20}); });
  [['INV.IL', 920, '#7b4a1e', 'IN L'], ['INV.IN', 970, '#2d6fd6', 'IN N'], ['INV.OL', 1040, '#7b4a1e', 'OUT L'], ['INV.ON', 1090, '#2d6fd6', 'OUT N']].forEach(([id, x, c, l]) => { s += UI.jack(id, x, 1290, c, l, {ly: -20}); });
  s += T(670, 1250, 'PV 120–450 V', {fs: 11, c: '#555'}) + T(810, 1250, 'DC 48 V', {fs: 11, c: '#555'}) + T(945, 1250, ['AC الوطنية', 'AC grid in'], {fs: 11, c: '#555'}) + T(1065, 1250, ['AC الأحمال', 'AC loads out'], {fs: 11, c: '#555'});
  /* grid */
  s += UI.panel(1160, 470, 300, 430, ['الشبكة الوطنية', 'National grid']);
  s += `<path d="M1230 560 l40 -50 l40 50 M1240 548 h60 M1250 535 h40 M1270 510 v130 M1250 640 l20 -80 l20 80" stroke="#455a64" stroke-width="4" fill="none"/>`;
  s += UI.jack('GR.L', 1260, 860, '#7b4a1e', 'L') + UI.jack('GR.N', 1360, 860, '#2d6fd6', 'N');
  /* loads */
  s += UI.panel(1480, 470, 500, 870, ['لوحة أحمال البيت 230 V', 'House load board 230 V']);
  s += UI.jack('LD.L', 1700, 1290, '#7b4a1e', 'L', {ly: -20}) + UI.jack('LD.N', 1780, 1290, '#2d6fd6', 'N', {ly: -20});
  /* energy */
  s += UI.panel(20, 920, 540, 420, ['عدادات الطاقة ومخطط اليوم', 'Energy counters and day chart']);
  s += `<rect x="45" y="1120" width="490" height="190" fill="#0b1820" stroke="#335"/>`;
  for (let h = 0; h <= 24; h += 6) s += `<line x1="${45 + h * 490 / 24}" y1="1120" x2="${45 + h * 490 / 24}" y2="1310" stroke="#1f3a4a"/>` + `<text x="${45 + h * 490 / 24}" y="1330" font-size="11" fill="#9fb3bf" text-anchor="middle">${h}:00</text>`;
  return s;
}
function plot(c, x, y, w, h, Vmax, Imax, col, pcol, best) {
  if (!c) return '';
  let pi = '', pp = ''; const Pm = Math.max(1, best.P * 1.1);
  for (let k = 0; k <= 160; k++) { const V = Vmax * k / 160, I = Math.max(0, Iof(c, V)); pi += (k ? 'L' : 'M') + (x + w * V / Vmax).toFixed(1) + ' ' + (y + h - h * I / Imax).toFixed(1); pp += (k ? 'L' : 'M') + (x + w * V / Vmax).toFixed(1) + ' ' + (y + h - h * V * I / Pm).toFixed(1); }
  return `<path d="${pi}" fill="none" stroke="${col}" stroke-width="3"/><path d="${pp}" fill="none" stroke="${pcol}" stroke-width="2.5" stroke-dasharray="6 3"/>`
    + `<circle cx="${x + w * best.V / Vmax}" cy="${y + h - h * best.I / Imax}" r="7" fill="#ff4d4d"/><circle cx="${x + w * best.V / Vmax}" cy="${y + h - h * best.P / Pm}" r="6" fill="#ff4d4d"/>`;
}
function dyn(S, R) {
  let s = '';
  const sn = R.sun || sun(S);
  /* sky */
  s += `<rect x="40" y="62" width="250" height="150" rx="8" fill="${sn.el > 0 ? '#9fd3f5' : '#0e1a2e'}"/>`;
  if (sn.el > 0) { const sx = 165 + clamp(sn.az, -120, 120) * 0.95, sy = 200 - sn.el * 1.6; s += `<circle cx="${sx}" cy="${sy}" r="16" fill="#ffd21f"/>`; }
  s += `<path d="M40 212 h250" stroke="#6b8e23" stroke-width="6"/>`;
  s += UI.lever(345, 100, 'day', S.day, ['الوضع', 'Mode'], {l0: ['ثابت', 'fix'][0], l1: ['يوم', 'day'][0]});
  s += T(440, 86, S.day ? ['شمس حقيقية حسب الساعة', 'real sun by the clock'] : ['إشعاع ثابت بالمقبض', 'fixed irradiance'], {fs: 11});
  s += UI.seg(395, 120, 130, 40, `${String(Math.floor(S.hour)).padStart(2, '0')}:${String(Math.floor((S.hour % 1) * 60)).padStart(2, '0')}`, '#4cd964', {fs: 26});
  [[0, '||'], [60, '×60'], [600, '×600'], [3600, '×3600']].forEach(([v, l], i) => { s += UI.btn(395 + i * 37 - 25, 168, 33, 26, `set:spd:${v}`, l, {fs: 10, on: S.spd === v}); });
  const kn = [['G', S.G, 0, 1100, `G ${S.G} W/m²`], ['Ta', S.Ta, -5, 50, `Ta ${S.Ta} °C`], ['hour', S.hour, 0, 24, [`الساعة ${S.hour.toFixed(1)}`, `hour ${S.hour.toFixed(1)}`]], ['month', S.month, 1, 12, [`الشهر ${S.month}`, `month ${S.month}`]], ['tilt', S.tilt, 0, 90, [`الميل ${S.tilt}°`, `tilt ${S.tilt}°`]], ['azi', S.azi, -90, 90, [`الاتجاه ${S.azi}°`, `azimuth ${S.azi}°`]], ['shade', S.shade, 0, 100, [`ظل لوح 1 ${S.shade}%`, `shade M1 ${S.shade}%`]], ['dust', S.dust, 0, 40, [`غبار ${S.dust}%`, `dust ${S.dust}%`]]];
  kn.forEach(([k, v, a, b, l], i) => { s += UI.knob(70 + (i % 4) * 130, 270 + Math.floor(i / 4) * 105, 20, k, v, a, b, l, {fs: 10}); });
  s += T(165, 238, [`إشعاع على الألواح ${Math.round(R.poa || 0)} W/m² · حرارة الخلية ${(R.Tc || 25).toFixed(0)} °C`, `On panels ${Math.round(R.poa || 0)} W/m² · cell ${(R.Tc || 25).toFixed(0)} °C`], {fs: 11, w: 800});
  /* shade overlay */
  if (S.shade > 0) s += `<rect x="${MX[0]}" y="${340 - 270 * S.shade / 100}" width="170" height="${270 * S.shade / 100}" fill="#4a4a4a" opacity=".55"/>`;
  if (R.poa > 5) MX.forEach(x => { s += `<rect x="${x}" y="70" width="170" height="270" fill="#fff" opacity="${0.04 + 0.1 * R.poa / 1000}"/>`; });
  /* tracer */
  const tr = R.tr || {};
  s += `<rect x="1400" y="60" width="560" height="290" rx="8" fill="#08141b" stroke="#000"/>`;
  if (tr.c) {
    const Vmax = Math.max(10, tr.voc * 1.08), Imax = Math.max(1, tr.isc * 1.15);
    for (let k = 1; k < 5; k++) s += `<line x1="${1420 + k * 104}" y1="70" x2="${1420 + k * 104}" y2="330" stroke="#163040"/><line x1="1420" y1="${70 + k * 52}" x2="1940" y2="${70 + k * 52}" stroke="#163040"/>`;
    s += plot(tr.c, 1420, 75, 520, 255, Vmax, Imax, '#ffd21f', '#38d6ff', tr.best);
    s += `<text x="1424" y="88" font-size="12" fill="#ffd21f">I (A) ≤ ${Imax.toFixed(1)}</text><text x="1936" y="88" font-size="12" fill="#38d6ff" text-anchor="end">P ≤ ${(tr.best.P * 1.1).toFixed(0)} W</text><text x="1936" y="345" font-size="12" fill="#9fb3bf" text-anchor="end">V ≤ ${Vmax.toFixed(0)} V</text>`;
  } else s += T(1680, 210, tr.msg || ['صِل الألواح إلى المجس عبر العازل وأغلقه', 'Wire the modules to the tracer through the closed isolator'], {fs: 14, c: '#9fb3bf'});
  const vals = tr.c ? [['Voc', tr.voc.toFixed(1) + ' V'], ['Isc', tr.isc.toFixed(2) + ' A'], ['Vmp', tr.best.V.toFixed(1) + ' V'], ['Imp', tr.best.I.toFixed(2) + ' A'], ['Pmax', tr.best.P.toFixed(0) + ' W'], ['FF', (tr.best.P / (tr.voc * tr.isc)).toFixed(3)]] : [];
  vals.forEach(([k, v], i) => { s += `<text x="${1530 + (i % 3) * 150}" y="${385 + Math.floor(i / 3) * 26}" font-size="15" fill="#1b2b36" font-weight="800">${k}: ${v}</text>`; });
  /* isolator & battery */
  s += UI.breaker(170, 560, 90, 160, 'QD', S.QD, ['عازل', 'Isolator']);
  s += UI.breaker(300, 640, 90, 150, 'QB', S.QB, ['قاطع', 'Breaker']) + T(345, 805, ['قاطع البطارية', 'battery breaker'], {fs: 10, c: '#555'});
  const bs = S.soc / 100, bc = S.soc > 50 ? '#2ecc71' : S.soc > 20 ? '#f1c40f' : '#e74c3c';
  s += UI.bar(410, 640, 70, 150, bs, bc, {vert: true}) + T(445, 830, `${S.soc.toFixed(0)} %`, {fs: 18, w: 800, c: '#fff'});
  s += T(445, 630, `${(R.vb || ocv(S.soc)).toFixed(1)} V`, {fs: 13, c: '#fff', w: 800});
  /* inverter LCD */
  const iv = R.iv || {};
  s += `<rect x="630" y="530" width="460" height="230" rx="10" fill="#0d2b3a" stroke="#000"/>`;
  const lcd = [[['شمسي', 'PV'], `${Math.round(iv.ppv || 0)} W`, `${(iv.vpv || 0).toFixed(0)} V`], [['بطارية', 'Battery'], `${(iv.pbat || 0) >= 0 ? '+' : ''}${Math.round(iv.pbat || 0)} W`, `${(iv.ibat || 0).toFixed(1)} A`], [['أحمال', 'Load'], `${Math.round(iv.pload || 0)} W`, `${Math.round(100 * (iv.pload || 0) / INV.P)} %`], [['الوطنية', 'Grid'], `${Math.round(iv.pgrid || 0)} W`, S.grid && R.gridOk ? ['متوفرة', 'present'] : ['مقطوعة', 'off']]];
  lcd.forEach(([n, a, b], i) => { s += T(700, 570 + i * 48, n, {fs: 15, c: '#8fd3ff', w: 800}) + `<text x="880" y="${570 + i * 48}" font-size="22" fill="#4cd964" font-family="ui-monospace,monospace" text-anchor="end" font-weight="700">${a}</text>` + T(990, 570 + i * 48, b, {fs: 14, c: '#cfe', w: 700}); });
  s += T(860, 750, iv.st || ['—', '—'], {fs: 14, c: iv.bad ? '#ff6b5b' : '#ffd21f', w: 800});
  s += UI.btn(630, 780, 110, 34, 'set:mode:SBU', 'SBU', {on: S.mode === 'SBU'}) + UI.btn(750, 780, 110, 34, 'set:mode:UTI', ['الوطنية أولاً', 'Utility first'], {on: S.mode === 'UTI', fs: 12}) + UI.btn(870, 780, 110, 34, 'tog:gchg', ['شحن من الوطنية', 'Grid charge'], {on: S.gchg, fs: 11}) + UI.btn(990, 780, 100, 34, 'act:reset', ['إعادة تشغيل', 'Restart'], {fill: '#a2261b', fs: 12});
  s += UI.knob(700, 940, 28, 'ichg', S.ichg, 10, 100, [`شحن ${S.ichg} A`, `charge ${S.ichg} A`]) + UI.knob(880, 940, 28, 'cut', S.cut, 10, 60, [`قطع ${S.cut}%`, `cutoff ${S.cut}%`]);
  s += T(860, 1040, ['SBU: الشمس ثم البطارية ثم الوطنية', 'SBU: solar, then battery, then grid'], {fs: 12, c: '#555'}) + T(860, 1062, ['قطع البطارية: نسبة الشحن التي تنتقل عندها الأحمال للوطنية أو تُفصل', 'cutoff: battery charge at which loads move to the grid or are shed'], {fs: 11, c: '#555'});
  if (S.ovl) s += `<rect x="640" y="1090" width="440" height="40" rx="8" fill="#a2261b"/>` + T(860, 1117, ['حمل زائد! خفّف الأحمال ثم «إعادة تشغيل»', 'OVERLOAD! Shed load, then Restart'], {fs: 15, c: '#fff', w: 800});
  /* grid */
  s += UI.lever(1250, 700, 'grid', S.grid, ['الكهرباء', 'Power'], {l0: '✕', l1: '⚡'}) + UI.lever(1370, 700, 'sched', S.sched, ['جدول القطع', 'Schedule'], {l0: '—', l1: '⏱'});
  s += T(1310, 800, S.sched ? ['متوفرة 0–4، 8–12، 16–20', 'on 0–4, 8–12, 16–20'] : ['حسب المفتاح', 'by the switch'], {fs: 11, c: '#555'});
  s += UI.lamp(1310, 610, 14, '#ffcf3f', R.gridOk, null);
  /* loads */
  LOADS.forEach(([k, n, p], i) => { const y = 530 + i * 95, onL = !!S.L[k], live = onL && R.acOk && (k !== 'fridge' || R.fridgeRun);
    s += `<rect x="1500" y="${y}" width="460" height="80" rx="10" fill="${live ? '#fff4d6' : '#eef1f3'}" stroke="#9aa7b0"/>` + T(1640, y + 34, n, {fs: 16, w: 800}) + T(1640, y + 58, `${p} W`, {fs: 13, c: '#555'});
    s += UI.lever(1880, y + 32, 'L.' + k, onL, null, {l0: '0', l1: '1'}) + UI.lamp(1530, y + 40, 10, '#f39c12', live, null); });
  s += T(1730, 1235, [`المجموع ${Math.round(R.pl || 0)} W`, `Total ${Math.round(R.pl || 0)} W`], {fs: 18, w: 800});
  /* energy */
  const E = S.E;
  const rowsE = [[['إنتاج الشمس', 'Solar'], E.pv], [['استهلاك الأحمال', 'Loads'], E.load], [['من الوطنية', 'From grid'], E.grid], [['شحن البطارية', 'Battery in'], E.bin], [['تفريغ البطارية', 'Battery out'], E.bout]];
  rowsE.forEach(([n, v], i) => { s += T(260, 975 + i * 27, n, {fs: 13, a: 'end', w: 700}) + `<text x="420" y="${975 + i * 27}" font-size="15" text-anchor="end" font-family="ui-monospace,monospace" font-weight="700" fill="#1b2b36">${(v / 1000).toFixed(2)} kWh</text>`; });
  s += UI.btn(440, 958, 100, 28, 'act:ezero', ['تصفير', 'Zero'], {fs: 12});
  const hist = R.hist || [];
  if (hist.length > 1) { let p1 = '', p2 = ''; hist.forEach((h, i) => { const x = 45 + h[0] * 490 / 24; p1 += (i ? 'L' : 'M') + x.toFixed(1) + ' ' + (1310 - 180 * h[1] / 2500).toFixed(1); p2 += (i ? 'L' : 'M') + x.toFixed(1) + ' ' + (1310 - 180 * h[2] / 2500).toFixed(1); });
    s += `<path d="${p1}" fill="none" stroke="#ffd21f" stroke-width="2"/><path d="${p2}" fill="none" stroke="#ff6b5b" stroke-width="2"/>`; }
  s += T(52, 1138, 'PV', {fs: 11, c: '#ffd21f', a: 'start'}) + T(90, 1138, ['الأحمال', 'load'], {fs: 11, c: '#ff6b5b', a: 'start'});
  return s;
}

/* ---------------- physics ---------------- */
function curveAt(S, N, Gp, Tc, tp, tn, extra) {
  const edges = [1, 2, 3, 4].map(i => ({a: N.find(`M${i}.n`), b: N.find(`M${i}.p`), c: modCurve(Gp * (i === 1 ? 1 - S.shade / 100 : 1), Tc), n: 1}));
  return reduce(edges, N.find(tp), N.find(tn));
}
let cache = {k: '', tr: null, pv: null};
function tick(S, R, dt, X) {
  if (!R || R.t == null) R = {t: 0, hist: [], hl: -1};
  R.t += dt;
  const hrs = dt * S.spd / 3600;
  if (S.day && S.spd) { S.hour += hrs; if (S.hour >= 24) S.hour -= 24; }
  const sn = sun(S); R.sun = sn; R.poa = sn.poa; R.Ta = sn.Ta; R.Tc = sn.Ta + sn.poa / 800 * 25;
  const P = S.cords.slice(); if (S.QD) P.push(['QD.i+', 'QD.o+'], ['QD.i-', 'QD.o-']);
  const N = nets(P);
  const key = JSON.stringify([S.cords, S.QD, Math.round(R.poa), Math.round(R.Tc * 2), S.shade]);
  if (key !== cache.k) {
    cache.k = key;
    const rt = curveAt(S, N, R.poa, R.Tc, 'TR.p', 'TR.n'), rv = curveAt(S, N, R.poa, R.Tc, 'INV.PV+', 'INV.PV-');
    const mk = r => (r.c && !r.rev ? {c: r.c, n: r.n, voc: Math.max(0, Vof(r.c, 0)), isc: Math.max(0, Iof(r.c, 0)), best: mpp(r.c), fault: r.fault} : {c: null, fault: r.fault, rev: r.rev});
    cache.tr = mk(rt); cache.pv = mk(rv);
  }
  R.tr = cache.tr.c ? cache.tr : {c: null, msg: cache.tr.fault};
  /* AC side and battery connection */
  const same = (a, b) => N.same(a, b);
  const gridSched = !S.sched || [[0, 4], [8, 12], [16, 20]].some(([a, b]) => S.hour >= a && S.hour < b);
  R.gridOk = S.grid && gridSched;
  const gIn = same('GR.L', 'INV.IL') && same('GR.N', 'INV.IN'), gRev = same('GR.L', 'INV.IN') && same('GR.N', 'INV.IL');
  const acOut = same('INV.OL', 'LD.L') && same('INV.ON', 'LD.N') || (same('INV.OL', 'LD.N') && same('INV.ON', 'LD.L'));
  const batOk = S.QB && same('B.p', 'INV.B+') && same('B.n', 'INV.B-'), batRev = S.QB && same('B.p', 'INV.B-') && same('B.n', 'INV.B+');
  const grid = R.gridOk && (gIn || gRev);
  const pvr = cache.pv; let pvAvail = 0, vpv = 0, st = null, bad = false;
  if (pvr.rev) { st = ['قطبية PV معكوسة: الانفرتر محمي ولا يعمل', 'PV polarity reversed: inverter protected, no power']; bad = true; }
  else if (pvr.c) {
    if (pvr.voc > INV.Vabs) { st = ['جهد PV أعلى من 500 V: خطر على الانفرتر!', 'PV voltage above 500 V: inverter at risk!']; bad = true; }
    else if (pvr.voc < 5) { /* night: no PV */ }
    else if (pvr.best.V < INV.Vmin) { st = ['جهد PV منخفض (أقل من 120 V): صِل ألواحاً أكثر على التوالي', 'PV voltage low (below 120 V): add modules in series']; bad = true; vpv = pvr.voc; }
    else { pvAvail = pvr.best.P * 0.99; vpv = pvr.best.V; }
  }
  if (batRev) { st = ['البطارية معكوسة: احترق صمام البطارية', 'Battery reversed: battery fuse blown']; bad = true; }
  /* loads, with surges when a motor load switches on (real seconds) */
  R.fridgeRun = Math.floor((S.hour * 60) / 12) % 2 === 0;
  let pl = 0, surge = 0; R.sg = R.sg || {};
  LOADS.forEach(([k, n, p, sf]) => {
    const onL = !!S.L[k] && (k !== 'fridge' || R.fridgeRun);
    if (onL && !R.sg['_' + k]) R.sg[k] = 0.6; R.sg['_' + k] = onL;
    if (R.sg[k] > 0) { R.sg[k] -= dt; if (onL) surge += p * (sf - 1); }
    if (onL) pl += p;
  });
  R.pl = pl;
  const canRun = batOk || grid || pvAvail > 0;
  R.acOk = acOut && S.inv && !S.ovl && canRun;
  let pload = R.acOk ? pl : 0;
  if (R.acOk && pl + surge > INV.P * 1.3) { if (!(S.mode === 'UTI' && grid) && !R.onGrid) { S.ovl = true; X.SND.play('pop'); X.SND.play('warn'); pload = 0; R.acOk = false; } }
  /* energy management */
  const vb = ocv(S.soc); let pbat = 0, pgrid = 0, ppv = 0;
  if (R.onGrid && S.soc > S.cut + 10) R.onGrid = false;
  const battUsable = batOk && S.soc > S.cut;
  if (!battUsable && batOk && S.soc <= S.cut) R.onGrid = grid;
  const loadFromGrid = grid && ((S.mode === 'UTI') || R.onGrid || (!battUsable && pvAvail * INV.eta < pload));
  let need = loadFromGrid ? 0 : pload / INV.eta;   // DC power the inverter needs for the loads
  if (loadFromGrid) pgrid = pload;
  ppv = Math.min(pvAvail, need); need -= ppv;
  if (need > 0) { if (battUsable) { pbat = -Math.min(need, 100 * vb); need += pbat; } }
  if (need > 1) { if (grid) { pgrid += need * INV.eta; need = 0; } else if (pload > 0) { st = st || ['لا تكفي الطاقة: فُصلت الأحمال', 'Not enough energy: loads shed']; bad = true; R.acOk = false; pload = 0; ppv = 0; pbat = 0; } }
  /* charging with what is left */
  if (batOk) {
    const maxC = S.soc >= 99.5 ? 0 : S.ichg * vb * (S.soc > 95 ? (100 - S.soc) / 5 : 1);
    const spare = pvAvail - ppv; let pc = Math.min(maxC, spare * INV.etaC); ppv += pc / INV.etaC; pbat += pc;
    if (S.gchg && grid && pc < maxC) { const g2 = maxC - pc; pbat += g2; pgrid += g2 / 0.95; }
  }
  if (!batOk && !grid && pvAvail > 0 && pload === 0) ppv = 0;
  const ib = pbat / vb; R.vb = vb + ib * BAT.R;
  if (batOk) S.soc = clamp(S.soc + ib * hrs / BAT.Ah * 100, 0, 100);
  if (S.spd) { S.E.pv += ppv * hrs; S.E.load += pload * hrs; S.E.grid += pgrid * hrs; if (pbat > 0) S.E.bin += pbat * hrs; else S.E.bout += -pbat * hrs; S.E.insol += R.poa * hrs; if (batOk && S.soc <= S.cut + 0.05 && R.cutAt == null && R.nightStart != null) R.cutAt = S.hour; }
  if (!st) st = !R.acOk && acOut ? (S.inv ? ['الانفرتر بانتظار مصدر طاقة', 'Inverter waiting for a source'] : ['الانفرتر مطفأ', 'Inverter off']) : loadFromGrid ? ['الأحمال على الوطنية (Bypass)', 'Loads on the grid (bypass)'] : ppv > 0 && pbat >= 0 ? ['الأحمال على الشمس', 'Loads on solar'] : pbat < 0 ? ['الأحمال على البطارية', 'Loads on battery'] : ['جاهز', 'Ready'];
  R.iv = {ppv, vpv, pbat, ibat: ib, pload, pgrid, st, bad};
  R.src = loadFromGrid ? 'grid' : ppv > 0 ? (pbat < 0 ? 'mix' : 'solar') : pbat < 0 ? 'battery' : 'none';
  if (S.spd && Math.floor(S.hour * 4) !== R.hl) { R.hl = Math.floor(S.hour * 4); R.hist.push([S.hour, ppv, pload]); if (R.hist.length > 200) R.hist.shift(); if (R.hist.length > 1 && R.hist[R.hist.length - 1][0] < R.hist[R.hist.length - 2][0]) R.hist = [R.hist[R.hist.length - 1]]; }
  X.SND.hum('inv', R.acOk ? 0.15 + pload / INV.P * 0.4 : 0, 120 + pload / 50, 'square');
  return R;
}
function chips(S, R) {
  const c = [], iv = R.iv || {};
  if (iv.st) c.push({t: iv.st, bad: iv.bad, ok: !iv.bad && R.acOk});
  if (R.tr && R.tr.c) c.push({t: [`المجس: Pmax = ${R.tr.best.P.toFixed(0)} W عند ${R.tr.best.V.toFixed(1)} V`, `Tracer: Pmax = ${R.tr.best.P.toFixed(0)} W at ${R.tr.best.V.toFixed(1)} V`]});
  if (cache.tr && cache.tr.fault) c.push({t: cache.tr.fault, bad: 1});
  if (cache.pv && cache.pv.fault && cache.pv.fault !== (cache.tr && cache.tr.fault)) c.push({t: cache.pv.fault, bad: 1});
  if (S.day) c.push({t: [`ارتفاع الشمس ${Math.max(0, R.sun ? R.sun.el : 0).toFixed(0)}°`, `Sun elevation ${Math.max(0, R.sun ? R.sun.el : 0).toFixed(0)}°`]});
  return c;
}

/* ---------------- experiments ---------------- */
const W = s => s.trim().split(/\s+/).map(p => p.split('>'));
const TRC = W('QD.o+>TR.p QD.o->TR.n');
const S4 = W('M1.p>M2.n M2.p>M3.n M3.p>M4.n M4.p>QD.i+ M1.n>QD.i-');
const S2 = W('M1.p>M2.n M2.p>QD.i+ M1.n>QD.i-');
const P2 = W('M1.p>M2.p M1.n>M2.n M1.p>QD.i+ M1.n>QD.i-');
const S2P2 = W('M1.p>M2.n M3.p>M4.n M2.p>M4.p M1.n>M3.n M2.p>QD.i+ M1.n>QD.i-');
const ONE = W('M1.p>QD.i+ M1.n>QD.i-');
const SYS = S4.concat(W('QD.o+>INV.PV+ QD.o->INV.PV- B.p>INV.B+ B.n>INV.B- GR.L>INV.IL GR.N>INV.IN INV.OL>LD.L INV.ON>LD.N'));
const QD = () => G.do(['أغلق عازل DC', 'Close the DC isolator'], S => { S.QD = true; }, ['c:QD'], 'breaker');
const set = (t, o, hl) => G.set(t, o, hl);
const steps = (w, extra) => [G.reset()].concat(w.map(([a, b]) => G.w(a, b, jl)), extra);
const ex = (id, t, aim, note, w, extra, more) => Object.assign({id, t, aim, note, w, g: () => steps(w, extra)}, more || {});
const TRK = (k, d, u, th, more) => Object.assign({h: k, u, d, v: (S, R) => (R.tr && R.tr.c ? ({Voc: R.tr.voc, Isc: R.tr.isc, Vmp: R.tr.best.V, Imp: R.tr.best.I, Pmax: R.tr.best.P, FF: R.tr.best.P / (R.tr.voc * R.tr.isc)})[k] : null), th}, more || {});
const Gk = {h: ['الإشعاع', 'Irradiance'], u: 'W/m²', d: 0, v: (S, R) => R.poa};
const Tck = {h: ['حرارة الخلية', 'Cell temp.'], u: '°C', d: 1, v: (S, R) => R.Tc};
const vT = Tc => MOD.Voc * (1 + MOD.bV * (Tc - 25));
const LIVE = (t, o) => set(t, Object.assign({QB: true, inv: true}, o || {}), ['c:QB']);

const EXPS = [
  ex('e01', ['منحنى I-V للوح واحد عند الظروف القياسية', 'I-V curve of one module at STC'],
    ['رسم منحنيي I-V وP-V للوح شمسي وإيجاد Voc وIsc ونقطة القدرة العظمى وعامل الملء.', 'Trace the I-V and P-V curves of a module and find Voc, Isc, the maximum power point and the fill factor.'],
    ['الظروف القياسية STC: إشعاع 1000 W/m² وحرارة خلية 25 °C. عامل الملء FF = Pmax ÷ (Voc × Isc) ويقيس جودة اللوح.', 'STC: 1000 W/m² and 25 °C cell temperature. Fill factor FF = Pmax ÷ (Voc × Isc) measures module quality.'],
    ONE.concat(TRC), [set(['اضبط G = 1000 W/m² وحرارة الهواء بحيث تكون الخلية 25 °C', 'Set G = 1000 W/m² and the air so the cell is at 25 °C'], {G: 1000, Ta: -6.25, day: false}, ['c:G', 'c:Ta']), QD(), G.rec(['سجّل قيم المجس', 'Record the tracer values'])],
    {set: {G: 1000, Ta: -6.25}, cols: [TRK('Voc', 2, 'V', () => MOD.Voc, {tol: 0.02}), TRK('Isc', 2, 'A', () => MOD.Isc, {tol: 0.02}), TRK('Vmp', 2, 'V', () => MOD.Vmp, {tol: 0.03}), TRK('Imp', 2, 'A', () => MOD.Imp, {tol: 0.03}), TRK('Pmax', 0, 'W', () => MOD.P, {tol: 0.02}), TRK('FF', 3, '', () => MOD.P / (MOD.Voc * MOD.Isc), {tol: 0.02})],
     chk: [{t: ['ظهر منحنى I-V على المجس', 'The I-V curve appears on the tracer'], ok: (S, R) => R.tr && R.tr.c}]}),
  ex('e02', ['تأثير شدة الإشعاع', 'Effect of irradiance'],
    ['دراسة تغير Isc وVoc وPmax مع الإشعاع.', 'See how Isc, Voc and Pmax change with irradiance.'],
    ['Isc يتناسب طردياً مع الإشعاع، بينما Voc يتغير قليلاً (لوغاريتمياً). لذلك تنخفض القدرة تقريباً بنسبة الإشعاع.', 'Isc is proportional to irradiance while Voc changes only a little (logarithmically), so power falls roughly in proportion.'],
    ONE.concat(TRC), [QD()].concat([1000, 800, 600, 400, 200].map(g => [set([`اضبط G = ${g} W/m²`, `Set G = ${g} W/m²`], {G: g, Ta: 25 - g / 800 * 25 + 0.001, day: false}, ['c:G']), G.rec(['سجّل', 'Record'])]).flat()),
    {set: {G: 1000, Ta: -6.25}, cols: [Gk, TRK('Isc', 2, 'A', (S, R) => MOD.Isc * R.poa / 1000, {tol: 0.02}), TRK('Voc', 2, 'V'), TRK('Pmax', 0, 'W')],
     chk: [{t: ['سُجّلت خمس قيم إشعاع', 'Five irradiance levels recorded'], ok: (S, R, X) => X.rows().length >= 5}]}),
  ex('e03', ['تأثير درجة الحرارة', 'Effect of temperature'],
    ['قياس معامل الحرارة لجهد الدارة المفتوحة وللقدرة.', 'Measure the temperature coefficient of Voc and of power.'],
    ['بثبات الإشعاع 1000 W/m² ارفع حرارة الهواء. كلما سخنت الخلية نقص Voc (−0.35 %/°C لهذا اللوح) ونقصت القدرة. في صيف العراق تصل الخلية إلى 65–70 °C.', 'At a steady 1000 W/m² raise the air temperature. As the cell heats, Voc falls (−0.35 %/°C for this module) and so does power. In an Iraqi summer cells reach 65–70 °C.'],
    ONE.concat(TRC), [QD()].concat([0, 15, 30, 45].map(t => [set([`اضبط حرارة الهواء ${t} °C`, `Set air temperature ${t} °C`], {Ta: t, G: 1000, day: false}, ['c:Ta']), G.rec(['سجّل', 'Record'])]).flat()),
    {set: {G: 1000}, cols: [Tck, TRK('Voc', 2, 'V', (S, R) => vT(R.Tc), {tol: 0.01}), TRK('Pmax', 0, 'W')],
     chk: [{t: ['Voc ينخفض مع ارتفاع الحرارة', 'Voc falls as temperature rises'], ok: (S, R, X) => X.rows().length >= 4}]}),
  ex('e04', ['ربط الألواح على التوالي', 'Modules in series'],
    ['ربط لوحين ثم أربعة على التوالي ومقارنة Voc وIsc وPmax.', 'Connect two, then four modules in series and compare Voc, Isc and Pmax.'],
    ['على التوالي يُجمع الجهد ويبقى التيار تيار لوح واحد: + اللوح الأول إلى − الثاني وهكذا.', 'In series voltages add and the current stays that of one module: + of the first to − of the next and so on.'],
    S4.concat(TRC), [set(['G = 1000 والخلية 25 °C', 'G = 1000, cell 25 °C'], {G: 1000, Ta: -6.25, day: false}), QD(), G.rec(['سجّل أربعة ألواح على التوالي', 'Record four in series'])],
    {set: {G: 1000, Ta: -6.25}, cols: [{h: ['عدد الألواح', 'Modules'], d: 0, v: (S, R) => cache.tr && cache.tr.n}, TRK('Voc', 1, 'V', S => 4 * MOD.Voc, {tol: 0.02}), TRK('Isc', 2, 'A', () => MOD.Isc, {tol: 0.02}), TRK('Pmax', 0, 'W', () => 4 * MOD.P, {tol: 0.02})],
     chk: [{t: ['Voc ≈ 4 × 49.6 V', 'Voc ≈ 4 × 49.6 V'], ok: (S, R) => R.tr && R.tr.c && Math.abs(R.tr.voc - 198.4) < 5}]}),
  ex('e05', ['ربط الألواح على التوازي', 'Modules in parallel'],
    ['ربط لوحين على التوازي وملاحظة جمع التيار.', 'Connect two modules in parallel and see the currents add.'],
    ['على التوازي يُربط + مع + و− مع −: يُجمع التيار ويبقى الجهد جهد لوح واحد.', 'In parallel, + to + and − to −: currents add, voltage stays that of one module.'],
    P2.concat(TRC), [set(['G = 1000 والخلية 25 °C', 'G = 1000, cell 25 °C'], {G: 1000, Ta: -6.25, day: false}), QD(), G.rec(['سجّل', 'Record'])],
    {set: {G: 1000, Ta: -6.25}, cols: [TRK('Voc', 2, 'V', () => MOD.Voc, {tol: 0.02}), TRK('Isc', 2, 'A', () => 2 * MOD.Isc, {tol: 0.02}), TRK('Pmax', 0, 'W', () => 2 * MOD.P, {tol: 0.02})],
     chk: [{t: ['Isc ≈ 2 × 14 A', 'Isc ≈ 2 × 14 A'], ok: (S, R) => R.tr && R.tr.c && Math.abs(R.tr.isc - 28) < 1}]}),
  ex('e06', ['مصفوفة توالي-توازي 2S2P', 'Series-parallel array 2S2P'],
    ['بناء مصفوفة من سلسلتين كل منهما لوحان على التوالي.', 'Build an array of two strings of two modules each.'],
    ['السلسلة الأولى: لوح 1 ثم لوح 2، والثانية: لوح 3 ثم لوح 4، ثم تُربط السلسلتان على التوازي. الجهد ضعف لوح والتيار ضعف لوح والقدرة أربعة أضعاف.', 'String 1: module 1 then 2; string 2: module 3 then 4; the strings are paralleled. Voltage ×2, current ×2, power ×4.'],
    S2P2.concat(TRC), [set(['G = 1000 والخلية 25 °C', 'G = 1000, cell 25 °C'], {G: 1000, Ta: -6.25, day: false}), QD(), G.rec(['سجّل', 'Record'])],
    {set: {G: 1000, Ta: -6.25}, cols: [TRK('Voc', 1, 'V', () => 2 * MOD.Voc, {tol: 0.02}), TRK('Isc', 2, 'A', () => 2 * MOD.Isc, {tol: 0.02}), TRK('Pmax', 0, 'W', () => 4 * MOD.P, {tol: 0.02})],
     chk: [{t: ['Pmax ≈ 2200 W', 'Pmax ≈ 2200 W'], ok: (S, R) => R.tr && R.tr.c && Math.abs(R.tr.best.P - 2200) < 60}]}),
  ex('e07', ['التظليل الجزئي وثنائيات التجاوز', 'Partial shading and bypass diodes'],
    ['ملاحظة أثر ظل على لوح واحد في سلسلة وظهور قمتين في منحنى P-V.', 'See the effect of shading one module in a string and the two peaks on the P-V curve.'],
    ['ظل لوح واحد يحدّ تيار السلسلة كلها، فيعمل ثنائي التجاوز ويُخرج اللوح المظلل. يظهر في المنحنى درج وقمتان؛ متتبع MPPT الجيد يجد القمة العامة.', 'A shaded module limits the whole string current, so its bypass diode switches it out. The curve shows a step and two peaks; a good MPPT finds the global one.'],
    S4.concat(TRC), [set(['G = 1000 بلا ظل', 'G = 1000, no shade'], {G: 1000, Ta: -6.25, shade: 0, day: false}), QD(), G.rec(['سجّل بلا ظل', 'Record without shade']), set(['ظلّل لوح 1 بنسبة 60%', 'Shade module 1 by 60 %'], {shade: 60}, ['c:shade']), G.rec(['سجّل مع الظل', 'Record with shade'])],
    {set: {G: 1000, Ta: -6.25}, tol: 0.06, cols: [{h: ['الظل', 'Shade'], u: '%', d: 0, v: S => S.shade}, TRK('Isc', 2, 'A'), TRK('Pmax', 0, 'W', S => (S.shade ? 3 * MOD.P * 1.0 : 4 * MOD.P))],
     chk: [{t: ['ظهرت قمتان في منحنى P-V', 'Two peaks on the P-V curve'], ok: (S, R) => R.tr && R.tr.c && S.shade >= 40}]}),
  ex('e08', ['زاوية الميل واتجاه الألواح', 'Tilt angle and orientation'],
    ['إيجاد زاوية الميل التي تعطي أكبر قدرة ظهراً في الصيف والشتاء.', 'Find the tilt that gives the most power at noon in summer and winter.'],
    ['في وضع «يوم» الشمس حقيقية فوق الكوت. ظهر حزيران ارتفاعها نحو 81° فأفضل ميل صغير، وفي كانون الأول نحو 34° فأفضل ميل كبير. الميل السنوي الأمثل قريب من خط العرض (≈ 30°) والاتجاه جنوب.', 'In “day” mode the sun is real over Kut. At June noon it is about 81° high, so a small tilt is best; in December about 34°, so a steep tilt is best. The best year-round tilt is close to the latitude (≈ 30°), facing south.'],
    ONE.concat(TRC), [set(['وضع «يوم»، حزيران، الساعة 12', '“Day” mode, June, 12:00'], {day: true, month: 6, hour: 12, spd: 0, azi: 0, tilt: 0}, ['c:day']), QD()].concat([0, 15, 30, 45, 60].map(t => [set([`الميل ${t}°`, `Tilt ${t}°`], {tilt: t}, ['c:tilt']), G.rec(['سجّل', 'Record'])]).flat(), [set(['غيّر الشهر إلى كانون الأول', 'Change to December'], {month: 12}, ['c:month'])], [0, 30, 60].map(t => [set([`الميل ${t}°`, `Tilt ${t}°`], {tilt: t}, ['c:tilt']), G.rec(['سجّل', 'Record'])]).flat()),
    {setup: S => { S.day = true; S.month = 6; S.hour = 12; S.spd = 0; }, cols: [{h: ['الشهر', 'Month'], d: 0, v: S => S.month}, {h: ['الميل', 'Tilt'], u: '°', d: 0, v: S => S.tilt}, Gk, TRK('Pmax', 0, 'W')],
     chk: [{t: ['حزيران: الميل الصغير أفضل', 'June: a small tilt is better'], ok: (S, R) => R.bestJ}, {t: ['كانون الأول: الميل الكبير أفضل', 'December: a steep tilt is better'], ok: (S, R) => R.bestD}]}),
  ex('e09', ['متتبع MPPT ونافذة جهد الانفرتر', 'MPPT and the inverter voltage window'],
    ['ربط الألواح بالانفرتر ومعرفة شرط جهد السلسلة.', 'Connect the array to the inverter and learn the string voltage window.'],
    ['متتبع الانفرتر يعمل بين 120 و450 V. لوحان (Vmp ≈ 83 V) لا يكفيان، وأربعة (Vmp ≈ 167 V) تكفي. أكثر من 500 V دارة مفتوحة يتلف الانفرتر، لذلك احسب Voc في البرد.', 'The inverter MPPT works from 120 to 450 V. Two modules (Vmp ≈ 83 V) are not enough, four (Vmp ≈ 167 V) are. Over 500 V open circuit damages the inverter, so check Voc in cold weather.'],
    SYS, [LIVE(['أغلق قاطع البطارية', 'Close the battery breaker']), set(['G = 1000، شغّل الإنارة والتلفاز', 'G = 1000, switch on lighting and TV'], {G: 1000, Ta: 25, day: false, L: {lamp: 1, tv: 1}}), QD(), G.wait(['انتظر استقرار المتتبع', 'Wait for the tracker'], (S, R) => R.iv && R.iv.ppv > 0), G.rec(['سجّل قدرة PV وجهدها', 'Record PV power and voltage'])],
    {set: {G: 1000, Ta: 25, QB: true}, tol: 0.03, cols: [{h: ['جهد PV', 'PV voltage'], u: 'V', d: 1, v: (S, R) => R.iv.vpv, th: () => cache.pv && cache.pv.best ? cache.pv.best.V : null}, {h: ['قدرة PV المتاحة', 'PV available'], u: 'W', d: 0, v: () => (cache.pv && cache.pv.best ? cache.pv.best.P * 0.99 : 0), th: () => (cache.pv && cache.pv.best ? cache.pv.best.P * 0.99 : null)}],
     chk: [{t: ['الانفرتر يأخذ القدرة من الألواح', 'The inverter takes power from the array'], ok: (S, R) => R.iv && R.iv.ppv > 0}]}),
  ex('e10', ['شحن البطارية من الشمس', 'Charging the battery from the sun'],
    ['ضبط تيار الشحن ومتابعة نسبة الشحن وجهد البطارية.', 'Set the charge current and follow the state of charge and battery voltage.'],
    ['بلا أحمال يذهب فائض الشمس إلى البطارية بحد تيار الشحن المضبوط. قدرة الشحن = جهد البطارية × التيار، وتقل قرب 100% (مرحلة الجهد الثابت).', 'With no load, surplus solar charges the battery up to the set current. Charge power = battery voltage × current, tapering near 100 % (constant-voltage stage).'],
    SYS, [LIVE(['أغلق قاطع البطارية، بلا أحمال', 'Close the battery breaker, no loads'], {soc: 40, L: {}}), set(['G = 1000، تيار الشحن 30 A', 'G = 1000, charge 30 A'], {G: 1000, Ta: 25, day: false, ichg: 30}, ['c:ichg']), QD(), G.wait(['انتظر', 'Wait'], (S, R) => R.iv && R.iv.pbat > 0), G.rec(['سجّل', 'Record']), set(['ارفع تيار الشحن إلى 50 A', 'Raise charge current to 50 A'], {ichg: 50}, ['c:ichg']), G.rec(['سجّل', 'Record'])],
    {set: {QB: true, soc: 40}, tol: 0.04, cols: [{h: ['ضبط الشحن', 'Set current'], u: 'A', d: 0, v: S => S.ichg}, {h: ['تيار البطارية', 'Battery current'], u: 'A', d: 1, v: (S, R) => R.iv.ibat, th: (S, R) => Math.min(S.ichg, (cache.pv && cache.pv.best ? cache.pv.best.P * 0.99 * INV.etaC : 0) / ocv(S.soc))}, {h: ['جهد البطارية', 'Battery V'], u: 'V', d: 2, v: (S, R) => R.vb}, {h: 'SOC', u: '%', d: 1, v: S => S.soc}],
     chk: [{t: ['البطارية تشحن من الشمس', 'The battery charges from the sun'], ok: (S, R) => R.iv && R.iv.pbat > 100}]}),
  ex('e11', ['التشغيل المنفصل وتوازن الطاقة', 'Off-grid operation and energy balance'],
    ['التحقق من توازن القدرة: الشمس = الأحمال ÷ الكفاءة + شحن البطارية.', 'Check the power balance: solar = load ÷ efficiency + battery charging.'],
    ['الوطنية مقطوعة. الانفرتر يحوّل DC إلى AC بكفاءة 94%. إذا زادت الشمس عن الحاجة يشحن الفائض البطارية، وإذا نقصت تكمّل البطارية الفرق.', 'The grid is off. The inverter converts DC to AC at 94 %. Surplus solar charges the battery; a shortfall comes from the battery.'],
    SYS, [LIVE(['أغلق قاطع البطارية واقطع الوطنية', 'Close the battery breaker, switch the grid off'], {grid: false, soc: 60, ichg: 100}), set(['G = 1000، شغّل الإنارة والتلفاز والغسالة', 'G = 1000, lighting, TV and washer on'], {G: 1000, Ta: 25, day: false, L: {lamp: 1, tv: 1, wash: 1}}), QD(), G.wait(['انتظر', 'Wait'], (S, R) => R.acOk), G.rec(['سجّل والشمس قوية', 'Record in strong sun']), set(['خفّض الإشعاع إلى 300', 'Lower irradiance to 300'], {G: 300}, ['c:G']), G.rec(['سجّل والشمس ضعيفة', 'Record in weak sun'])],
    {set: {QB: true, grid: false}, tol: 0.04, cols: [{h: 'PV', u: 'W', d: 0, v: (S, R) => R.iv.ppv}, {h: ['الأحمال', 'Load'], u: 'W', d: 0, v: (S, R) => R.iv.pload}, {h: ['البطارية (+شحن)', 'Battery (+charge)'], u: 'W', d: 0, v: (S, R) => R.iv.pbat, th: (S, R) => { const x = R.iv.ppv - R.iv.pload / INV.eta; return x > 0 ? x * INV.etaC : x; }, ta: 5}],
     chk: [{t: ['البطارية تشحن والشمس قوية', 'Battery charging in strong sun'], ok: (S, R) => R.acOk && R.iv.pbat > 50}, {t: ['البطارية تفرغ والشمس ضعيفة', 'Battery discharging in weak sun'], ok: (S, R) => R.acOk && R.iv.pbat < -50}]}),
  ex('e12', ['الحمل الزائد وتيار إقلاع المحركات', 'Overload and motor starting surge'],
    ['معرفة سبب فصل الانفرتر عند تشغيل المكيف أو المضخة مع أحمال أخرى.', 'See why the inverter trips when the AC or pump starts with other loads on.'],
    ['قدرة الانفرتر 5 kW ويتحمل لحظياً 6.5 kW. المكيف يسحب عند الإقلاع 3 أضعاف قدرته والمضخة 4 أضعاف لنحو نصف ثانية. شغّل الأحمال الكبيرة واحداً بعد الآخر.', 'The inverter is 5 kW and takes 6.5 kW briefly. The AC draws 3× and the pump 4× its power for about half a second at start. Start big loads one at a time.'],
    SYS, [LIVE(['أغلق قاطع البطارية واقطع الوطنية', 'Battery breaker on, grid off'], {grid: false, soc: 90}), set(['G = 800، شغّل السخان والغسالة', 'G = 800, heater and washer on'], {G: 800, Ta: 25, day: false, L: {heater: 1, wash: 1}}), QD(), G.wait(['انتظر', 'Wait'], (S, R) => R.acOk), G.rec(['سجّل', 'Record']), G.do(['شغّل المكيف أيضاً', 'Switch the AC on too'], S => { S.L.ac = 1; }, ['c:L.ac']), G.wait(['لاحظ الفصل', 'Watch it trip'], S => S.ovl), G.rec(['سجّل: حمل زائد', 'Record: overload']), G.do(['أطفئ السخان ثم «إعادة تشغيل»', 'Switch the heater off, then Restart'], S => { S.L.heater = 0; S.ovl = false; }, ['c:L.heater', 'c:act:reset']), G.wait(['انتظر', 'Wait'], (S, R) => R.acOk), G.rec(['سجّل', 'Record'])],
    {set: {QB: true, grid: false}, cols: [{h: ['الأحمال المشغّلة', 'Loads on'], u: 'W', d: 0, v: (S, R) => (R.acOk || S.ovl ? R.pl : 0)}, {h: ['الحالة', 'State'], v: (S, R) => (S.ovl ? ['حمل زائد', 'overload'] : R.acOk ? ['يعمل', 'running'] : ['لا خرج', 'no output']), th: (S, R) => (R.pl + (S.L.ac ? 3000 : 0) > 6500 && S.ovl ? ['حمل زائد', 'overload'] : null)}],
     chk: [{t: ['الانفرتر فصل بالحمل الزائد', 'The inverter tripped on overload'], ok: S => S.ovl}, {t: ['عاد يعمل بعد تخفيف الأحمال', 'Running again after shedding load'], ok: (S, R) => R.wasOvl && R.acOk && !S.ovl}]}),
  ex('e13', ['مدة تشغيل البطارية ليلاً', 'Battery backup time at night'],
    ['حساب ساعات التشغيل ليلاً من سعة البطارية وقدرة الأحمال ومقارنتها بالمحاكاة.', 'Work out the night backup hours from battery capacity and load power and compare with the simulation.'],
    ['الطاقة المتاحة = 5.12 kWh × (100% − حد القطع). الساعات ≈ الطاقة المتاحة × كفاءة الانفرتر ÷ قدرة الأحمال. شغّل الساعة ×3600 من 20:00.', 'Usable energy = 5.12 kWh × (100 % − cutoff). Hours ≈ usable energy × inverter efficiency ÷ load power. Run the clock ×3600 from 20:00.'],
    SYS, [LIVE(['أغلق قاطع البطارية، البطارية 100%', 'Battery breaker on, battery at 100 %'], {soc: 100, grid: false, cut: 20}), set(['وضع «يوم»، الساعة 20:00، شغّل الإنارة والتلفاز والثلاجة والغسالة', '“Day” mode at 20:00, lighting, TV, fridge and washer on'], {day: true, month: 6, hour: 20, L: {lamp: 1, tv: 1, fridge: 1, wash: 1}}), QD(), G.do(['شغّل الساعة ×3600', 'Run the clock ×3600'], (S, X) => { S.spd = 3600; X.R.nightStart = S.hour; X.R.cutAt = null; }, ['c:set:spd:3600']), G.wait(['انتظر حتى تصل البطارية إلى حد القطع', 'Wait for the battery to reach the cutoff'], (S, R) => R.cutAt != null), G.do(['أوقف الساعة', 'Pause the clock'], S => { S.spd = 0; }), G.rec(['سجّل الساعات', 'Record the hours'])],
    {set: {QB: true, soc: 100, grid: false}, tol: 0.1, cols: [{h: ['متوسط الأحمال', 'Average load'], u: 'W', d: 0, v: (S, R) => R.avgL}, {h: ['ساعات التشغيل', 'Backup hours'], u: 'h', d: 2, v: (S, R) => (R.cutAt != null ? ((R.cutAt - R.nightStart + 24) % 24) : null), th: (S, R) => (R.avgL ? 5120 * (100 - S.cut) / 100 * INV.eta / R.avgL : null)}],
     chk: [{t: ['البطارية وصلت حد القطع', 'The battery reached the cutoff'], ok: (S, R) => R.cutAt != null}]}),
  ex('e14', ['أولوية المصادر SBU والوطنية أولاً', 'Source priority: SBU and utility first'],
    ['مقارنة وضعي الأولوية مع جدول قطع الوطنية خلال اليوم.', 'Compare the two priority modes with the grid supply schedule through the day.'],
    ['SBU: الشمس ثم البطارية ثم الوطنية (يوفر الكهرباء). «الوطنية أولاً»: الأحمال على الوطنية متى توفرت والشمس تشحن البطارية فقط. لاحظ مصدر الأحمال في الساعات المختلفة.', 'SBU: solar, battery, then grid (saves the grid). Utility first: loads on the grid whenever it is there, solar only charges the battery. Watch the load source at different hours.'],
    SYS, [LIVE(['أغلق قاطع البطارية، فعّل جدول القطع', 'Battery breaker on, enable the schedule'], {soc: 70, sched: true, grid: true, mode: 'SBU'}), set(['وضع «يوم»، الساعة 10:00، شغّل الإنارة والتلفاز والثلاجة والمكيف', '“Day” mode 10:00, lighting, TV, fridge, AC on'], {day: true, month: 6, hour: 10, L: {lamp: 1, tv: 1, fridge: 1, ac: 1}}), QD(), G.wait(['انتظر', 'Wait'], (S, R) => R.acOk), G.rec(['سجّل: SBU نهاراً', 'Record: SBU, daytime']), set(['اختر «الوطنية أولاً»', 'Choose Utility first'], {mode: 'UTI'}, ['c:set:mode:UTI']), G.rec(['سجّل: الوطنية أولاً', 'Record: utility first']), set(['الساعة 14:00 (الوطنية مقطوعة)', '14:00 (grid off)'], {hour: 14}, ['c:hour']), G.rec(['سجّل', 'Record'])],
    {set: {QB: true}, cols: [{h: ['الساعة', 'Hour'], d: 1, v: S => S.hour}, {h: ['الوضع', 'Mode'], v: S => S.mode}, {h: ['الوطنية', 'Grid'], v: (S, R) => (R.gridOk ? ['متوفرة', 'on'] : ['مقطوعة', 'off'])}, {h: ['مصدر الأحمال', 'Load source'], v: (S, R) => ({grid: ['الوطنية', 'grid'], battery: ['البطارية', 'battery'], solar: ['الشمس', 'solar'], mix: ['الشمس + البطارية', 'solar + battery'], none: ['—', '—']})[R.src], th: (S, R) => (S.mode === 'UTI' && R.gridOk ? ['الوطنية', 'grid'] : null)}],
     chk: [{t: ['SBU نهاراً: الأحمال على الشمس', 'SBU by day: loads on solar'], ok: (S, R) => S.mode === 'SBU' && (R.src === 'solar' || R.src === 'mix')}, {t: ['الوطنية أولاً: الأحمال على الوطنية', 'Utility first: loads on the grid'], ok: (S, R) => S.mode === 'UTI' && R.src === 'grid'}]}),
  ex('e15', ['إنتاج يوم كامل وتقدير الطاقة', 'A full day of production and energy estimate'],
    ['قياس إنتاج المنظومة خلال يوم ومقارنته بتقدير ساعات الذروة الشمسية.', 'Measure a day of production and compare it with the peak-sun-hours estimate.'],
    ['الطاقة اليومية ≈ القدرة المركبة (2.2 kWp) × ساعات الذروة (kWh/m² على الألواح) × نسبة الأداء (≈ 0.86 للحرارة والمتتبع). شغّل الساعة من منتصف الليل لمنتصف الليل.', 'Daily energy ≈ installed power (2.2 kWp) × peak sun hours (kWh/m² on the panels) × performance ratio (≈ 0.86 for heat and MPPT). Run the clock midnight to midnight.'],
    SYS, [LIVE(['أغلق قاطع البطارية، البطارية 20%', 'Battery breaker on, battery at 20 %'], {soc: 20, grid: true, sched: false, mode: 'SBU', cut: 10, ichg: 100}), set(['وضع «يوم»، حزيران، الساعة 0، الميل 30°، شغّل الإنارة والتلفاز والثلاجة والغسالة والسخان', '“Day” mode, June, 0:00, tilt 30°, lighting, TV, fridge, washer, heater on'], {day: true, month: 6, hour: 0, tilt: 30, azi: 0, L: {lamp: 1, tv: 1, fridge: 1, wash: 1, heater: 1}}), QD(), G.do(['صفّر العدادات وشغّل الساعة ×3600', 'Zero the counters and run ×3600'], (S, X) => { S.E = {pv: 0, load: 0, grid: 0, bin: 0, bout: 0, insol: 0}; S.spd = 3600; X.R.dayStart = 1; X.R.dayDone = false; }, ['c:set:spd:3600']), G.wait(['انتظر يوماً كاملاً', 'Wait one full day'], (S, R) => R.dayDone), G.do(['أوقف الساعة', 'Pause'], S => { S.spd = 0; }), G.rec(['سجّل طاقة اليوم', 'Record the day energy'])],
    {set: {QB: true, soc: 20}, tol: 0.1, cols: [{h: ['ساعات الذروة', 'Peak sun hours'], u: 'h', d: 2, v: S => S.E.insol / 1000}, {h: ['إنتاج الشمس', 'Solar energy'], u: 'kWh', d: 2, v: S => S.E.pv / 1000, th: S => 2.2 * S.E.insol / 1000 * 0.86}, {h: ['استهلاك الأحمال', 'Load energy'], u: 'kWh', d: 2, v: S => S.E.load / 1000}, {h: ['من الوطنية', 'From grid'], u: 'kWh', d: 2, v: S => S.E.grid / 1000}],
     chk: [{t: ['اكتمل يوم كامل', 'A full day completed'], ok: (S, R) => R.dayDone}]})
];

function observe(S, R, X) {
  if (S.ovl) R.wasOvl = true;
  if (X.E.id === 'e08' && R.tr && R.tr.c) { const k = S.month + ':' + S.tilt; R.p8 = R.p8 || {}; R.p8[k] = R.tr.best.P; const g = (m, t) => R.p8[m + ':' + t]; if (g(6, 0) && g(6, 60) && g(6, 0) > g(6, 60)) R.bestJ = true; if (g(12, 0) && g(12, 60) && g(12, 60) > g(12, 0)) R.bestD = true; }
  if (R.nightStart != null && R.cutAt == null && S.spd) { R.lsum = (R.lsum || 0) + (R.iv ? R.iv.pload : 0); R.lcnt = (R.lcnt || 0) + 1; R.avgL = R.lsum / R.lcnt; }
  if (R.dayStart && S.spd) { if (S.hour > 12) R.half = true; if (R.half && S.hour < 1) { R.dayDone = true; S.spd = 0; S.hour = 0; } }
}


/* circuit diagram for the report */
function circuit(E, SC) {
  if (!E.w || !E.w.length) return null;
  const ar = document.documentElement.dataset.lang !== 'en';
  return SC.fromWires(E.w, [1, 2, 3, 4].map(i => ({id: 'M' + i, kind: 'pv', a: `M${i}.p`, b: `M${i}.n`, label: 'PV' + i, sub: '550 W'}))
    .concat([{id: 'QDp', kind: 'sw', a: 'QD.i+', b: 'QD.o+', label: ar ? 'عازل DC +' : 'DC isolator +'}, {id: 'QDn', kind: 'sw', a: 'QD.i-', b: 'QD.o-', label: ar ? 'عازل DC −' : 'DC isolator −'},
      {id: 'TR', kind: 'box', a: 'TR.p', b: 'TR.n', label: ar ? 'متتبع I-V' : 'I-V tracer'},
      {id: 'PV', kind: 'box', a: 'INV.PV+', b: 'INV.PV-', label: ar ? 'العاكس: دخل PV' : 'Inverter PV input', sub: 'MPPT 120–450 V'},
      {id: 'BAT', kind: 'vdc', a: 'B.p', b: 'B.n', label: ar ? 'بطارية LiFePO4' : 'LiFePO4 battery', sub: '48 V 100 Ah'}, {id: 'IB', kind: 'box', a: 'INV.B+', b: 'INV.B-', label: ar ? 'العاكس: البطارية' : 'Inverter battery port'},
      {id: 'GR', kind: 'vac', a: 'GR.L', b: 'GR.N', label: ar ? 'الشبكة' : 'Grid', sub: '230 V'}, {id: 'IIN', kind: 'box', a: 'INV.IL', b: 'INV.IN', label: ar ? 'العاكس: دخل AC' : 'Inverter AC input'},
      {id: 'IO', kind: 'vac', a: 'INV.OL', b: 'INV.ON', label: ar ? 'العاكس: خرج AC' : 'Inverter AC output', sub: '230 V'}, {id: 'LD', kind: 'res', a: 'LD.L', b: 'LD.N', label: ar ? 'أحمال المنزل' : 'House loads'}]),
    null);
}
window.XLAB.run({ circuit: circuit,
  id: 'solar', vb: [2000, 1360], init, exps: EXPS, jl, sub: 1,
  lims: {G: {min: 0, max: 1100, step: 50}, Ta: {min: -10, max: 50, step: 1}, hour: {min: 0, max: 23.9, step: 0.5}, month: {min: 1, max: 12, step: 1}, tilt: {min: 0, max: 90, step: 5}, azi: {min: -90, max: 90, step: 15}, shade: {min: 0, max: 100, step: 10}, dust: {min: 0, max: 40, step: 5}, ichg: {min: 10, max: 100, step: 10}, cut: {min: 10, max: 60, step: 5}},
  stat, dyn, chips,
  togSnd: k => (['QD', 'QB'].includes(k) ? 'breaker' : 'tog'),
  act: (k, S) => { if (k === 'reset') { S.ovl = false; S.inv = true; window.XLAB.SND.play('on'); } if (k === 'ezero') S.E = {pv: 0, load: 0, grid: 0, bin: 0, bout: 0, insol: 0}; },
  tick: (S, R, dt, X) => { R = tick(S, R, dt, X); observe(S, R, X); return R; },
  onReset: (S, X) => { const R = X.R; if (R) Object.keys(R).forEach(k => delete R[k]); cache.k = ''; }
});
})();
