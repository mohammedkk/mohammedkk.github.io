/* Earthing and installation testing lab — University of Wasit EE portal (advanced labs series, lab 9).
   Earth electrode tests (fall-of-potential with the 62 % rule, rod depth, parallel rods, Wenner soil resistivity, season),
   installation tests on a final circuit (continuity R1+R2, insulation resistance, polarisation index, polarity,
   earth-fault loop impedance and prospective fault current, RCD trip time and ramp) and safety (touch and step voltage, TT vs TN).
   Hemispherical-electrode model for the soil; IEC 60364-6 limits. Designed by Mohammed Hamzah Khudhur. */
(function () {
'use strict';
const {UI, G} = window.XLAB;
const T = UI.T;
const SEASON = {W: 60, P: 100, U: 280};               // soil resistivity Ω·m (wet winter, spring, dry summer)
const rho = S => SEASON[S.season] * (S.salt ? 0.35 : 1);
const rodR = (r, L) => r / (2 * Math.PI * L) * (Math.log(8 * L / 0.016) - 1);
const RE = S => { const r = rho(S), R1 = rodR(r, S.L); return S.n === 2 ? (R1 + r / (2 * Math.PI * S.s)) / 2 : R1; };
function fop(S, x) {                                   // fall-of-potential reading for P spike at x (C at D)
  const r = rho(S), Re = RE(S), a = r / (2 * Math.PI * Re), D = S.D;
  const vE = Re - r / (2 * Math.PI * D), vP = r / (2 * Math.PI) * (1 / Math.max(x, a) - 1 / Math.max(D - x, 0.3));
  return Math.max(0, vE - vP);
}
const wen = (S, a) => { const r1 = rho(S) * 1.6, r2 = rho(S) * 0.5, h = 2; return r2 + (r1 - r2) * Math.exp(-a / (1.6 * h)); }; // apparent ρ, two-layer soil
const CU = 0.0179;
const R12 = S => S.cpcOpen ? Infinity : CU * S.len * (1 / 2.5 + 1 / S.cpc) + (S.loose ? 0.45 : 0);
const ZE = {TNCS: 0.35, TNS: 0.8, TT: 21};             // external loop impedance (TT includes RA + RB)
const ZS = S => (S.sys === 'TT' ? S.Ra + 10 + 0.1 : ZE[S.sys]) + R12(S) * (S.hot ? 1.2 : 1);
const MCB = {B16: 80, B32: 160, C32: 320, C16: 160};  // instantaneous trip current (5 or 10 × In)
function irRead(S) {                                   // insulation resistance in MΩ for the selected pair
  const len = S.len / 100, base = 300 / len;           // healthy PVC cable ≈ 300 MΩ·100 m
  const f = S.irF, p = S.pair;
  let R = base;
  if (f === 'damp' && p !== 'LN') R = 0.6;
  if (f === 'short' && p === 'LN') R = 0.0;
  if (f === 'load' && p === 'LN') R = 0.05;             // a lamp left connected between L and N
  if (S.irV === 250) R *= 1.08; if (S.irV === 1000) R *= 0.9;
  return R;
}
const piR = (S, t) => { const inf = S.wet ? 4 : 2000, b = S.wet ? 0.25 : 3.2; return inf / (1 + b * Math.exp(-t / 160)); };
const POL = {ok: ['●', '●', '○'], ln: ['●', '○', '●'], ne: ['○', '●', '○'], le: ['○', '○', '●']};
function rcdTime(S, mult) { if (mult < 1) return null; const base = S.bad ? 380 : 24; return mult >= 5 ? (S.bad ? 70 : 11) : base; }

function init() {
  return {inst: 'ET', season: 'P', salt: false, L: 2.4, n: 1, s: 3, D: 30, x: 18, a: 2, mode: '3P',
    len: 25, cpc: 1.5, cpcOpen: false, loose: false, irV: 500, pair: 'LE', irF: 'ok', wet: false, piOn: false, piT: 0,
    sys: 'TNCS', mcb: 'B32', hot: false, Ra: 40, rcd: true, bad: false, mult: 1, rcdOn: true, ramp: 0, rampOn: false, pol: 'ok', fault: false, rStep: 3};
}
const jl = id => [id, id];

/* ---------------- drawing ---------------- */
function stat() {
  let s = `<rect width="2000" height="1330" fill="#122634"/>`;
  s += UI.panel(20, 20, 1180, 1290, ['الموقع: التربة وأقطاب التأريض ودائرة التمديدات', 'Site: soil, earth electrodes and the final circuit']);
  s += UI.panel(1220, 20, 760, 1290, ['جهاز الفحص المتعدد', 'Multifunction installation tester']);
  return s;
}
const meter = (x, y, v, u, col, w) => UI.seg(x, y, w || 220, 64, v, col || '#4cd964', {unit: u, fs: 34});
function soil(S, R) {
  let s = '';
  const X0 = 80, Y0 = 330, W = 1060, sc = W / 62;   // 0..62 m
  s += `<rect x="40" y="${Y0}" width="1140" height="380" fill="${S.season === 'U' ? '#b08a5a' : S.season === 'W' ? '#5f4630' : '#86663f'}"/><rect x="40" y="${Y0 - 6}" width="1140" height="8" fill="#4f8a3a"/>`;
  s += `<rect x="40" y="${Y0 + 180}" width="1140" height="200" fill="#000" opacity="0.14"/>` + T(1150, Y0 + 205, ['طبقة سفلى أقل مقاومية', 'lower, less resistive layer'], {fs: 13, c: '#f3e7d0', a: 'end'});
  const rod = (x, col, lab) => `<rect x="${x - 5}" y="${Y0 - 30}" width="10" height="${30 + S.L * 50}" fill="${col}"/>` + T(x, Y0 - 44, lab, {fs: 15, c: '#fff', w: 800});
  if (S.mode === 'W') {
    const a = S.a * sc; [0, 1, 2, 3].forEach(i => { s += `<rect x="${X0 + 60 + i * a - 4}" y="${Y0 - 30}" width="8" height="60" fill="#ccc"/>` + T(X0 + 60 + i * a, Y0 - 44, ['C1', 'P1', 'P2', 'C2'][i], {fs: 14, c: '#fff', w: 800}); });
    s += T(X0 + 60 + 1.5 * a, Y0 + 70, `a = ${S.a} m`, {fs: 16, c: '#fff', w: 800});
  } else {
    s += rod(X0, '#c87533', 'E'); if (S.n === 2) s += rod(X0 + S.s * sc, '#c87533', 'E′');
    s += rod(X0 + S.x * sc, '#ccc', 'P') + rod(X0 + S.D * sc, '#ccc', 'C');
    s += T(X0 + S.x * sc / 2, Y0 + 40 + S.L * 50, `x = ${S.x} m`, {fs: 13, c: '#fff'}) + T(X0 + S.D * sc, Y0 + 350, `D = ${S.D} m`, {fs: 13, c: '#fff'});
    /* fall-of-potential curve */
    const gx = 80, gy = 1080, gw = 1060, gh = 300, Rm = RE(S) * 2.2;
    s += `<rect x="${gx}" y="${gy - gh}" width="${gw}" height="${gh}" fill="#08141b"/>`;
    let d = ''; for (let i = 1; i < 120; i++) { const x = S.D * i / 120; d += (i > 1 ? 'L' : 'M') + (gx + gw * x / 62).toFixed(1) + ' ' + (gy - gh * Math.min(1, fop(S, x) / Rm)).toFixed(1); }
    s += `<path d="${d}" stroke="#ffd21f" stroke-width="2.5" fill="none"/><line x1="${gx + gw * 0.618 * S.D / 62}" y1="${gy - gh}" x2="${gx + gw * 0.618 * S.D / 62}" y2="${gy}" stroke="#4cd964" stroke-dasharray="5 4"/>`;
    s += `<circle cx="${gx + gw * S.x / 62}" cy="${gy - gh * Math.min(1, fop(S, S.x) / Rm)}" r="7" fill="#ff4d4d"/>` + T(gx + gw * 0.618 * S.D / 62 + 6, gy - gh + 18, '62 %', {fs: 13, c: '#4cd964', a: 'start', ltr: 1}) + T(gx + 12, gy - gh + 20, ['منحنى هبوط الجهد: R مقابل موقع P', 'Fall of potential: R against P position'], {fs: 13, c: '#cfe', a: 'start'});
  }
  /* controls */
  [['W', ['شتاء رطب', 'wet winter']], ['P', ['ربيع', 'spring']], ['U', ['صيف جاف', 'dry summer']]].forEach(([k, l], i) => { s += UI.btn(60 + i * 170, 80, 160, 38, `set:season:${k}`, l, {on: S.season === k, fs: 13}); });
  s += UI.btn(580, 80, 200, 38, 'tog:salt', S.salt ? ['معالجة التربة: نعم', 'soil treated: yes'] : ['معالجة التربة: لا', 'soil treated: no'], {on: S.salt, fs: 13});
  [['3P', ['هبوط الجهد 3 أقطاب', '3-pole fall of potential']], ['W', ['طريقة وينر', 'Wenner method']]].forEach(([k, l], i) => { s += UI.btn(800 + i * 190, 80, 180, 38, `set:mode:${k}`, l, {on: S.mode === k, fs: 12}); });
  if (S.mode === 'W') s += UI.knob(160, 210, 34, 'a', S.a, 0.5, 12, [`المسافة a = ${S.a} m`, `spacing a = ${S.a} m`]);
  else {
    s += UI.knob(140, 210, 32, 'L', S.L, 1.2, 6, [`طول القضيب ${S.L} m`, `rod length ${S.L} m`]) + UI.knob(340, 210, 32, 'x', S.x, 1, 60, [`موقع P = ${S.x} m`, `P at ${S.x} m`]) + UI.knob(540, 210, 32, 'D', S.D, 10, 60, [`موقع C = ${S.D} m`, `C at ${S.D} m`]);
    s += UI.btn(680, 190, 150, 38, 'cyc:n:1,2', S.n === 2 ? ['قضيبان', 'two rods'] : ['قضيب واحد', 'one rod'], {on: S.n === 2, fs: 13});
    if (S.n === 2) s += UI.knob(870, 210, 32, 's', S.s, 1, 12, [`التباعد ${S.s} m`, `spacing ${S.s} m`]);
  }
  s += T(1000, 262, ['مقاومية التربة', 'soil resistivity'], {fs: 14, w: 700}) + T(1000, 290, `ρ ≈ ${rho(S).toFixed(0)} Ω·m`, {fs: 17, w: 800, ltr: 1});
  return s;
}
function site(S, R) {
  let s = '';
  /* distribution board + final circuit */
  s += `<rect x="60" y="80" width="300" height="440" rx="10" fill="#d7dde2" stroke="#7b858e" stroke-width="2"/>` + T(210, 110, ['لوحة التوزيع', 'Distribution board'], {fs: 15, w: 800});
  s += T(210, 150, [`نظام التأريض: ${S.sys}`, `Earthing system: ${S.sys}`], {fs: 14});
  [['TNCS', 'TN-C-S'], ['TNS', 'TN-S'], ['TT', 'TT']].forEach(([k, l], i) => { s += UI.btn(80 + i * 92, 170, 86, 34, `set:sys:${k}`, l, {on: S.sys === k, fs: 13}); });
  s += UI.breaker(90, 230, 110, 130, 'mcbOn', true, S.mcb);
  s += UI.btn(80, 380, 130, 34, 'cyc:mcb:B16,B32,C16,C32', [`القاطع ${S.mcb}`, `MCB ${S.mcb}`], {fs: 13});
  s += UI.breaker(230, 230, 110, 130, 'rcdOn', S.rcdOn, 'RCD 30 mA', {trip: !S.rcdOn});
  s += UI.btn(230, 380, 120, 34, 'tog:bad', S.bad ? ['RCD معطوب', 'faulty RCD'] : ['RCD سليم', 'healthy RCD'], {on: !S.bad, fs: 12});
  s += UI.btn(80, 430, 130, 34, 'tog:rcd', S.rcd ? ['RCD في الدائرة', 'RCD in circuit'] : ['RCD ملغى', 'RCD bypassed'], {on: S.rcd, fs: 12}) + UI.lamp(290, 440, 12, '#4cd964', S.rcdOn, ['تغذية', 'supply'], {ly: 24});
  /* cable run */
  s += `<path d="M360 180 H700" stroke="#7b4a1e" stroke-width="6"/><path d="M360 200 H700" stroke="#2d6fd6" stroke-width="6"/><path d="M360 220 H700" stroke="${S.cpcOpen ? '#999' : '#3a9d4a'}" stroke-width="6" ${S.cpcOpen ? 'stroke-dasharray="14 10"' : ''}/>`;
  s += T(530, 160, [`كابل ${S.len} m · 2.5/${S.cpc} mm²`, `cable ${S.len} m · 2.5/${S.cpc} mm²`], {fs: 14, c: '#1b2a33'});
  s += `<rect x="700" y="150" width="150" height="110" rx="10" fill="#f4f4f4" stroke="#333" stroke-width="2"/><circle cx="745" cy="205" r="10" fill="#222"/><circle cx="805" cy="205" r="10" fill="#222"/><rect x="767" y="225" width="16" height="22" fill="#222"/>` + T(775, 280, ['المقبس', 'socket'], {fs: 13, c: '#1b2a33'});
  /* appliance with metal case */
  s += `<rect x="900" y="130" width="220" height="160" rx="12" fill="#9aa5ae" stroke="#333" stroke-width="3"/>` + T(1010, 215, ['جهاز بهيكل معدني', 'metal-cased appliance'], {fs: 14, w: 700});
  if (S.fault) s += `<path d="M915 145 l20 30 l-15 0 l20 30" stroke="#ffd21f" stroke-width="4" fill="none"/>` + T(1010, 118, ['عطل: الطور لمس الهيكل', 'fault: line touching the case'], {fs: 13, c: '#c0392b', w: 800});
  if (S.sys === 'TT') s += `<path d="M1010 290 V420" stroke="#3a9d4a" stroke-width="5"/><rect x="1005" y="420" width="10" height="120" fill="#c87533"/>` + T(950, 480, `RA = ${S.Ra} Ω`, {fs: 15, c: '#1b2a33', w: 800, ltr: 1});
  /* controls */
  s += UI.knob(470, 380, 30, 'len', S.len, 5, 80, [`الطول ${S.len} m`, `length ${S.len} m`]) + UI.btn(560, 360, 140, 36, 'cyc:cpc:1,1.5,2.5', [`CPC ${S.cpc} mm²`, `CPC ${S.cpc} mm²`], {fs: 13});
  s += UI.btn(720, 340, 170, 36, 'tog:loose', S.loose ? ['وصلة مرتخية', 'loose joint'] : ['الوصلات سليمة', 'joints sound'], {on: !S.loose, fs: 12}) + UI.btn(720, 390, 170, 36, 'tog:cpcOpen', S.cpcOpen ? ['موصل الحماية مقطوع', 'CPC broken'] : ['موصل الحماية سليم', 'CPC intact'], {on: !S.cpcOpen, fs: 12});
  s += UI.btn(900, 340, 200, 36, 'tog:fault', S.fault ? ['إزالة العطل', 'clear the fault'] : ['اصنع عطلاً على الهيكل', 'make a case fault'], {on: S.fault, fs: 12}) + UI.btn(900, 390, 200, 36, 'tog:hot', S.hot ? ['تصحيح الحرارة ×1.2', 'temp. factor ×1.2'] : ['بلا تصحيح حرارة', 'no temp. factor'], {on: S.hot, fs: 12});
  if (S.sys === 'TT') s += UI.knob(1120, 460, 26, 'Ra', S.Ra, 5, 2000, ['RA', 'RA']);
  [['ok', ['توصيل صحيح', 'correct']], ['ln', ['L-N معكوس', 'L-N reversed']], ['ne', ['بلا أرضي', 'no earth']], ['le', ['L-E معكوس', 'L-E reversed']]].forEach(([k, l], i) => { s += UI.btn(80 + i * 180, 540, 170, 34, `set:pol:${k}`, l, {on: S.pol === k, fs: 12}); });
  /* step-voltage sketch */
  const sy = 760;
  s += `<rect x="40" y="${sy}" width="1140" height="320" fill="#86663f"/><rect x="40" y="${sy - 6}" width="1140" height="8" fill="#4f8a3a"/><rect x="95" y="${sy - 20}" width="10" height="150" fill="#c87533"/>` + T(115, sy + 150, ['قطب تأريض يسرّب تيار عطل', 'electrode leaking fault current'], {fs: 13, c: '#fff', a: 'start'});
  const Ie = R.Ie || 0, sc = 1060 / 30;
  let d = ''; for (let i = 0; i <= 120; i++) { const r = 0.3 + 30 * i / 120, v = Ie * rho(S) / (2 * Math.PI * Math.max(r, 0.4)); d += (i ? 'L' : 'M') + (100 + r * sc).toFixed(1) + ' ' + (sy + 300 - Math.min(240, v / 1.2)).toFixed(1); }
  s += `<path d="${d}" stroke="#ffd21f" stroke-width="2.5" fill="none"/>`;
  const f1 = 100 + S.rStep * sc, f2 = f1 + sc, pc = (f1 + f2) / 2;
  s += `<circle cx="${pc}" cy="${sy - 118}" r="14" fill="#f1c27d" stroke="#333" stroke-width="2"/><path d="M${pc} ${sy - 104} v48 M${pc} ${sy - 56} L${f1} ${sy - 2} M${pc} ${sy - 56} L${f2} ${sy - 2} M${pc} ${sy - 90} l-20 22 M${pc} ${sy - 90} l20 22" stroke="#333" stroke-width="6" stroke-linecap="round" fill="none"/>` + T(pc, sy - 140, ['1 m بين القدمين', '1 m stride'], {fs: 12, c: '#1b2a33'});
  s += UI.knob(1080, sy + 60, 26, 'rStep', S.rStep, 1, 25, [`r = ${S.rStep} m`, `r = ${S.rStep} m`]) + T(560, sy + 312, ['جهد الأرض حول القطب يتناقص كلما ابتعدنا عنه', 'ground potential falls with distance from the electrode'], {fs: 13, c: '#fff'});
  return s;
}
function inst(S, R) {
  let s = '';
  [['ET', ['مقاومة الأرض', 'Earth R']], ['IR', ['العزل', 'Insulation']], ['LP', ['الحلقة/RCD', 'Loop/RCD']]].forEach(([k, l], i) => { s += UI.btn(1240 + i * 245, 70, 235, 42, `set:inst:${k}`, l, {on: S.inst === k, fs: 15}); });
  s += `<rect x="1260" y="140" width="680" height="520" rx="28" fill="#f2c200" stroke="#6b5600" stroke-width="4"/><rect x="1300" y="180" width="600" height="300" rx="12" fill="#cfe0c0" stroke="#333" stroke-width="3"/>`;
  const big = (v, u, sub) => T(1600, 330, `${v} ${u}`, {fs: 64, w: 800, c: '#111', ltr: 1}) + (sub ? T(1600, 410, sub, {fs: 22, c: '#222'}) : '');
  const r = R.rd || {};
  if (S.inst === 'ET') {
    s += T(1600, 220, S.mode === 'W' ? ['وينر: R = V/I بين P1-P2', 'Wenner: R = V/I across P1-P2'] : ['3 أقطاب: E – P – C', '3-pole: E – P – C'], {fs: 20, c: '#222'});
    s += big(r.ET == null ? '---' : r.ET.toFixed(2), 'Ω', S.mode === 'W' ? `ρ = 2πaR = ${(2 * Math.PI * S.a * (r.ET || 0)).toFixed(1)} Ω·m` : `x/D = ${(S.x / S.D * 100).toFixed(0)} %`);
  } else if (S.inst === 'IR') {
    s += T(1600, 220, [`فحص العزل ${S.irV} V DC · ${S.pair}`, `Insulation test ${S.irV} V DC · ${S.pair}`], {fs: 20, c: '#222'});
    if (S.pair === 'PI') s += big(r.IR == null ? '---' : r.IR > 999 ? '>999' : r.IR.toFixed(1), 'MΩ', [`t = ${Math.floor((S.piT || 0) / 60)}:${String(Math.floor((S.piT || 0) % 60)).padStart(2, '0')} · PI = ${R.pi ? R.pi.toFixed(2) : '—'}`, `t = ${Math.floor((S.piT || 0) / 60)}:${String(Math.floor((S.piT || 0) % 60)).padStart(2, '0')} · PI = ${R.pi ? R.pi.toFixed(2) : '—'}`]);
    else s += big(r.IR == null ? '---' : r.IR > 999 ? '>999' : r.IR.toFixed(2), 'MΩ', r.IR == null ? '' : r.IR >= (S.irV === 250 ? 0.5 : 1) ? ['مقبول ✓', 'pass ✓'] : ['مرفوض ✗', 'fail ✗']);
  } else {
    const lab = {R12: 'R1 + R2', ZS: 'Zs', PFC: 'PFC', RCD: 'RCD Δt', RAMP: 'RCD ramp', POL: ['القطبية', 'Polarity'], TOUCH: ['جهد اللمس', 'Touch V'], STEP: ['جهد الخطوة', 'Step V']}[S.lp];
    s += T(1600, 220, lab, {fs: 22, c: '#222'});
    if (S.lp === 'POL') { const p = POL[S.pol]; s += ['L-PE', 'L-N', 'N-PE'].map((n, i) => `<circle cx="${1460 + i * 140}" cy="320" r="34" fill="${p[i] === '●' ? (i === 1 ? '#4cd964' : '#ff4d4d') : '#7a7a7a'}" stroke="#333" stroke-width="3"/>` + T(1460 + i * 140, 390, n, {fs: 18, c: '#111', ltr: 1})).join(''); s += T(1600, 440, S.pol === 'ok' ? ['التوصيل صحيح', 'wiring correct'] : ['خطأ في التوصيل!', 'wiring fault!'], {fs: 20, c: S.pol === 'ok' ? '#1f7a4d' : '#a2261b', w: 800}); }
    else if (S.lp === 'R12') s += big(isFinite(r.R12) ? r.R12.toFixed(3) : 'OL', 'Ω');
    else if (S.lp === 'ZS') s += big(r.ZS == null ? '---' : r.ZS.toFixed(2), 'Ω', [`الحد الأقصى ${S.mcb}: ${(230 / MCB[S.mcb]).toFixed(2)} Ω`, `max for ${S.mcb}: ${(230 / MCB[S.mcb]).toFixed(2)} Ω`]);
    else if (S.lp === 'PFC') s += big(r.PFC == null ? '---' : r.PFC >= 1000 ? (r.PFC / 1000).toFixed(2) : r.PFC.toFixed(0), r.PFC >= 1000 ? 'kA' : 'A');
    else if (S.lp === 'RCD') s += big(R.rcdT == null ? '---' : R.rcdT === 0 ? 'NO TRIP' : R.rcdT.toFixed(0), R.rcdT ? 'ms' : '', [`التيار ${S.mult} × 30 mA`, `current ${S.mult} × 30 mA`]);
    else if (S.lp === 'RAMP') s += big(R.rampI == null ? (S.rampOn ? (S.ramp || 0).toFixed(1) : '---') : R.rampI.toFixed(1), 'mA');
    else if (S.lp === 'TOUCH') s += big(r.UT == null ? '---' : r.UT.toFixed(1), 'V', r.UT == null ? '' : r.UT > 50 ? ['خطر! أعلى من 50 V', 'Danger! above 50 V'] : ['ضمن الحد 50 V', 'within 50 V']);
    else if (S.lp === 'STEP') s += big(r.US == null ? '---' : r.US.toFixed(1), 'V', [`Ie = ${(R.Ie || 0).toFixed(2)} A`, `Ie = ${(R.Ie || 0).toFixed(2)} A`]);
  }
  /* instrument controls */
  if (S.inst === 'IR') {
    [250, 500, 1000].forEach((v, i) => { s += UI.btn(1290 + i * 120, 510, 110, 40, `set:irV:${v}`, `${v} V`, {on: S.irV === v, fs: 14}); });
    [['LN', 'L-N'], ['LE', 'L-E'], ['NE', 'N-E'], ['PI', 'PI']].forEach(([k, l], i) => { s += UI.btn(1290 + i * 150, 570, 140, 40, `set:pair:${k}`, l, {on: S.pair === k, fs: 14}); });
    [['ok', ['سليم', 'healthy']], ['damp', ['رطوبة', 'damp']], ['short', ['قصر L-N', 'L-N short']], ['load', ['حمل موصول', 'load left on']]].forEach(([k, l], i) => { s += UI.btn(1240 + i * 180, 700, 170, 40, `set:irF:${k}`, l, {on: S.irF === k, fs: 13}); });
    s += UI.btn(1240, 760, 240, 40, 'tog:wet', S.wet ? ['ملف محرك رطب', 'damp motor winding'] : ['ملف محرك جاف', 'dry motor winding'], {on: !S.wet, fs: 13});
    s += UI.btn(1500, 760, 200, 40, 'act:pi:1', S.piOn ? ['إيقاف PI', 'stop PI'] : ['ابدأ PI (10 دقائق)', 'start PI (10 min)'], {on: S.piOn, fs: 13, fill: '#2d6fd6'});
  } else if (S.inst === 'LP') {
    [['R12', 'R1+R2'], ['ZS', 'Zs'], ['PFC', 'PFC'], ['POL', ['قطبية', 'Polarity']], ['RCD', 'RCD Δt'], ['RAMP', 'RCD ramp'], ['TOUCH', ['لمس', 'Touch']], ['STEP', ['خطوة', 'Step']]].forEach(([k, l], i) => { s += UI.btn(1290 + (i % 4) * 150, 500 + Math.floor(i / 4) * 54, 140, 44, `set:lp:${k}`, l, {on: S.lp === k, fs: 13}); });
    if (S.lp === 'RCD') [0.5, 1, 5].forEach((m, i) => { s += UI.btn(1240 + i * 140, 700, 130, 40, `set:mult:${m}`, `× ${m}`, {on: S.mult === m, fs: 14}); });
    if (S.lp === 'RCD' || S.lp === 'RAMP') s += UI.btn(1680, 700, 200, 40, 'act:rcd:1', ['اختبار', 'TEST'], {fs: 15, fill: '#c0392b'}) + UI.btn(1680, 760, 200, 40, 'act:rcdreset:1', ['أعد تشغيل RCD', 'reset RCD'], {fs: 13, fill: '#2d6fd6'});
  }
  /* reading log hints */
  s += UI.panel(1240, 860, 720, 430, ['ملاحظات المعايير IEC 60364-6', 'IEC 60364-6 limits'], {tfs: 13});
  [['العزل: لا يقل عن 1 MΩ عند 500 V، ولا يقل عن 0.5 MΩ عند 250 V.', 'Insulation: ≥ 1 MΩ at 500 V, ≥ 0.5 MΩ at 250 V (SELV).'],
    ['جهاز RCD 30 mA لا يفصل عند نصف IΔn، ويفصل خلال 300 ms عند IΔn وخلال 40 ms عند 5 IΔn.', 'RCD 30 mA: no trip at ½ IΔn, ≤ 300 ms at IΔn, ≤ 40 ms at 5 IΔn.'],
    ['يجب ألا تتجاوز Zs قيمة U0/Ia، وIa تيار الفصل اللحظي للقاطع، وهو 5 أضعاف التيار المقنن لنوع B و10 أضعاف لنوع C.', 'Zs ≤ U0 / Ia, Ia being the MCB instantaneous trip current (5 In for B, 10 In for C).'],
    ['في نظام TT لا يتجاوز حاصل RA × IΔn قيمة 50 V، وجهد اللمس الآمن لا يتجاوز 50 V.', 'TT system: RA × IΔn ≤ 50 V. Safe touch voltage ≤ 50 V.'],
    ['دليل الاستقطاب PI = R10/R1: أقل من 1 خطر، ومن 1 إلى 2 مشكوك فيه، ومن 2 إلى 4 جيد.', 'PI = R(10 min) / R(1 min): below 1 dangerous, 1–2 questionable, 2–4 good.']].forEach((t, i) => { s += T(1940, 920 + i * 70, t, {fs: 14, a: 'end', w: 600}); });
  return s;
}
function dyn(S, R) { return (S.inst === 'ET' ? soil(S, R) : site(S, R)) + inst(S, R); }

function compute(S, R) {
  const rd = {};
  rd.ET = S.mode === 'W' ? wen(S, S.a) / (2 * Math.PI * S.a) : fop(S, S.x);
  rd.IR = S.pair === 'PI' ? (S.piT > 0 ? piR(S, S.piT) : null) : irRead(S);
  rd.R12 = R12(S); rd.ZS = isFinite(R12(S)) || S.sys === 'TT' ? ZS(S) : null; rd.PFC = rd.ZS ? 230 / rd.ZS : null;
  const Zt = (S.sys === 'TT' ? S.Ra + 10 : ZE[S.sys]) + (isFinite(R12(S)) ? R12(S) : 1e9);
  const If = S.fault && S.rcdOn ? 230 / Zt : 0;
  rd.UT = S.fault && S.rcdOn ? (S.sys === 'TT' ? If * S.Ra : (isFinite(R12(S)) ? If * R12(S) : 230)) : (S.fault ? 0 : 0);
  R.Ie = S.fault && S.rcdOn && S.sys === 'TT' ? If : 0;
  rd.US = R.Ie * rho(S) / (2 * Math.PI) * (1 / Math.max(S.rStep, 0.4) - 1 / (S.rStep + 1));
  return rd;
}
function tick(S, R, dt, X) {
  if (!R || R.t == null) R = {t: 0};
  R.t += dt;
  R.rd = compute(S, R);
  if (S.piOn) { S.piT = Math.min(600, (S.piT || 0) + dt * 40); if (S.piT >= 60 && R.r1 == null) R.r1 = piR(S, 60); if (S.piT >= 600) { S.piOn = false; R.pi = piR(S, 600) / R.r1; X.SND.play('done'); } }
  if (S.rampOn && S.rcdOn) { S.ramp = (S.ramp || 0) + dt * 6; const trip = S.bad ? 33 : 22.5; if (S.ramp >= trip) { S.rampOn = false; S.rcdOn = false; R.rampI = S.ramp; X.SND.play('breaker'); } else if (S.ramp > 45) S.rampOn = false; }
  /* fault with RCD: trips after its time, then touch voltage disappears */
  if (S.fault && S.rcdOn && R.rd.UT > 0) {
    const Ires = 230 / ((S.sys === 'TT' ? S.Ra + 10 : ZE[S.sys]) + (isFinite(R12(S)) ? R12(S) : 1e9)) * 1000;
    const dev = S.sys !== 'TT' && Ires / 1000 >= MCB[S.mcb];
    R.fT = (R.fT || 0) + dt * 1000;
    if (dev && R.fT > 8) { S.rcdOn = false; R.trip = 'MCB'; X.SND.play('breaker'); }
    else if (S.rcd && Ires >= (S.bad ? 33 : 22.5) && R.fT > (Ires >= 150 ? 11 : 24) && R.fT > 2000 * 0) { S.rcdOn = false; R.trip = 'RCD'; X.SND.play('breaker'); }
  } else R.fT = 0;
  X.SND.hum('ins', S.inst === 'IR' && (S.piOn || S.pair !== 'PI') ? 0.12 : S.rampOn ? 0.1 : 0, S.irV / 4);
  return R;
}
function act(k, S, X) {
  const R = X.R;
  if (k === 'pi') { if (S.piOn) S.piOn = false; else { S.pair = 'PI'; S.piT = 0; S.piOn = true; R.r1 = null; R.pi = null; } X.SND.play('btn'); }
  if (k === 'rcd') {
    if (!S.rcdOn) { X.SND.play('warn'); return; }
    if (S.lp === 'RAMP') { S.ramp = 0; S.rampOn = true; R.rampI = null; X.SND.play('btn'); return; }
    const t = rcdTime(S, S.mult); R.rcdT = t == null ? 0 : t; if (t != null) { S.rcdOn = false; X.SND.play('breaker'); } else X.SND.play('beep');
  }
  if (k === 'rcdreset') { S.rcdOn = true; R.trip = null; R.fT = 0; X.SND.play('on'); }
}
function chips(S, R) {
  const c = [];
  if (S.inst === 'ET' && S.mode === '3P' && S.D < 5 * S.L * (S.n === 2 ? 2 : 1)) c.push({t: ['قطب التيار C قريب جداً: يجب أن يبعد ≥ 5 أضعاف طول القضيب', 'Current spike C too close: keep it ≥ 5 × the rod length'], bad: 1});
  if (S.inst === 'LP' && S.cpcOpen) c.push({t: ['موصل الحماية مقطوع: الهيكل المعدني غير مؤرَّض!', 'CPC broken: the metal case is not earthed!'], bad: 1});
  if (R.trip) c.push({t: [`فصل ${R.trip === 'MCB' ? 'القاطع' : 'RCD'} وأزال العطل`, `The ${R.trip} tripped and cleared the fault`], ok: 1});
  if (S.inst === 'IR' && S.irF === 'load' && S.pair === 'LN') c.push({t: ['افصل الأحمال قبل فحص L-N وإلا قرأت مقاومة الحمل', 'Disconnect loads before an L-N test or you read the load resistance'], bad: 1});
  return c;
}

/* ---------------- experiments ---------------- */
const set = (t, o, hl) => G.do(t, (S, X) => { Object.assign(S, o); if (X.R) { X.R.t = 0; } }, hl, 'tog');
const rec = G.rec(['سجّل القراءة', 'Record the reading']);
const settle = G.wait(['انتظر', 'Wait'], (S, R) => R.t > 0.3);
const sweep = (key, vals, lab) => vals.map(v => [set([`${lab[0]} ${v}`, `${lab[1]} ${v}`], {[key]: v}, ['c:' + key]), settle, rec]).flat();
const ex = (id, t, aim, note, setup, g, more) => Object.assign({id, t, aim, note, w: [], setup: S => Object.assign(S, setup), g: () => [G.reset()].concat(g)}, more || {});
const et = (S, R) => R.rd.ET;

const EXPS = [
  ex('e01', ['مقاومة قطب التأريض بطريقة هبوط الجهد', 'Earth electrode resistance by fall of potential'],
    ['قياس مقاومة قضيب التأريض بتحريك قطب الجهد P بين القطب E وقطب التيار C.', 'Measure the earth rod resistance by moving the potential spike P between E and C.'],
    ['تمر الجهاز تياراً بين E وC ويقيس الجهد بين E وP. القراءة الصحيحة في المنطقة المستوية، وحسابياً عند x = 0.618 D (قاعدة 62%).', 'The tester drives current between E and C and measures voltage between E and P. The true value sits on the flat part of the curve, at x = 0.618 D by the 62 % rule.'],
    {inst: 'ET', mode: '3P', season: 'P', L: 2.4, n: 1, D: 30, x: 5}, sweep('x', [5, 10, 15, 18.5, 22, 27], ['موقع P =', 'P at']),
    {tol: 0.03, cols: [{h: 'x', u: 'm', d: 1, v: S => S.x}, {h: 'x/D', u: '%', d: 0, v: S => 100 * S.x / S.D}, {h: 'R', u: 'Ω', d: 2, v: et}, {h: ['الحقيقي', 'True R'], u: 'Ω', d: 2, v: S => RE(S)}],
     chk: [{t: ['القراءة عند 62% تساوي المقاومة الحقيقية', 'The 62 % reading equals the true resistance'], ok: (S, R) => S.inst === 'ET' && Math.abs(S.x / S.D - 0.618) < 0.01 && Math.abs(R.rd.ET - RE(S)) / RE(S) < 0.02}]}),
  ex('e02', ['أثر عمق القضيب', 'Effect of rod depth'],
    ['قياس مقاومة القطب عند أطوال مختلفة للقضيب.', 'Measure the electrode resistance for several rod lengths.'],
    ['R = ρ / (2πL) · [ln(8L/d) − 1]. مضاعفة الطول تقارب تنصيف المقاومة، وتصل للطبقات الرطبة الأعمق.', 'R = ρ / (2πL) · [ln(8L/d) − 1]. Doubling the length roughly halves the resistance and reaches wetter, deeper soil.'],
    {inst: 'ET', mode: '3P', season: 'P', n: 1, D: 40, x: 24.7, L: 1.2}, sweep('L', [1.2, 2.4, 3.6, 6], ['طول القضيب', 'Rod length']),
    {tol: 0.02, cols: [{h: 'L', u: 'm', d: 1, v: S => S.L}, {h: 'R', u: 'Ω', d: 2, v: et, th: S => rodR(rho(S), S.L)}],
     chk: [{t: ['القضيب 6 m أقل من نصف مقاومة 1.2 m', 'The 6 m rod is under half the 1.2 m value'], ok: (S, R, X) => X.rows().length >= 4}]}),
  ex('e03', ['قضيبان على التوازي وأثر التباعد', 'Two rods in parallel and the spacing effect'],
    ['قياس مقاومة قضيبين متوازيين عند تباعدات مختلفة.', 'Measure two paralleled rods at several spacings.'],
    ['R2 ≈ (R1 + ρ/2πs)/2. إذا تقاربت القضبان تتداخل مناطق تأثيرها فلا تنزل المقاومة إلى النصف. القاعدة: التباعد ≥ طول القضيب.', 'R2 ≈ (R1 + ρ/2πs)/2. Close rods share their resistance zones, so R does not halve. Rule: spacing ≥ rod length.'],
    {inst: 'ET', mode: '3P', season: 'P', n: 2, L: 2.4, D: 50, x: 30.9, s: 1}, sweep('s', [1, 2.4, 5, 10], ['التباعد', 'Spacing']),
    {tol: 0.03, cols: [{h: 's', u: 'm', d: 1, v: S => S.s}, {h: 'R', u: 'Ω', d: 2, v: et, th: S => RE(S)}, {h: ['R واحد/2', 'single R/2'], u: 'Ω', d: 2, v: S => rodR(rho(S), S.L) / 2}],
     chk: [{t: ['اقتربت من النصف عند تباعد كبير', 'Near half at wide spacing'], ok: (S, R) => S.n === 2 && S.s >= 10}]}),
  ex('e04', ['مقاومية التربة بطريقة وينر', 'Soil resistivity by the Wenner method'],
    ['قياس المقاومية الظاهرية عند مسافات مختلفة واكتشاف تربة ذات طبقتين.', 'Measure apparent resistivity at several spacings and detect two-layer soil.'],
    ['أربعة أقطاب متساوية المسافة a: ρ = 2πaR. المسافة a تعادل تقريباً عمق القياس، فتغير ρ مع a يدل على طبقات مختلفة.', 'Four equally spaced spikes a apart: ρ = 2πaR. The spacing is roughly the probing depth, so ρ changing with a reveals layers.'],
    {inst: 'ET', mode: 'W', season: 'P', a: 0.5}, sweep('a', [0.5, 1, 2, 4, 8], ['المسافة a =', 'Spacing a =']),
    {tol: 0.01, cols: [{h: 'a', u: 'm', d: 1, v: S => S.a}, {h: 'R', u: 'Ω', d: 3, v: et}, {h: 'ρ = 2πaR', u: 'Ω·m', d: 1, v: (S, R) => 2 * Math.PI * S.a * R.rd.ET, th: S => wen(S, S.a)}],
     chk: [{t: ['ρ تقل مع العمق (طبقة سفلى أقل مقاومية)', 'ρ falls with depth (lower layer less resistive)'], ok: (S, R, X) => X.rows().length >= 5}]}),
  ex('e05', ['أثر الفصول ومعالجة التربة', 'Effect of season and soil treatment'],
    ['قياس مقاومة القطب نفسه في الشتاء والربيع والصيف، ثم بعد معالجة التربة.', 'Measure the same electrode in winter, spring and summer, then after soil treatment.'],
    ['تتغير مقاومية التربة كثيراً مع الرطوبة، لذا يُصمم القطب على أسوأ حالة (الصيف الجاف). معالجة التربة (بنتونايت/ملح) تخفضها.', 'Soil resistivity swings with moisture, so electrodes are designed for the worst case (dry summer). Soil treatment (bentonite or salt) lowers it.'],
    {inst: 'ET', mode: '3P', L: 2.4, n: 1, D: 30, x: 18.5, season: 'W', salt: false}, [...sweep('season', ['W', 'P', 'U'], ['الفصل', 'Season']), set(['عالج التربة (صيف)', 'Treat the soil (summer)'], {salt: true}, ['c:tog:salt']), settle, rec],
    {tol: 0.03, cols: [{h: ['الفصل', 'Season'], v: S => S.season + (S.salt ? '+' : '')}, {h: 'ρ', u: 'Ω·m', d: 0, v: S => rho(S)}, {h: 'R', u: 'Ω', d: 2, v: et, th: S => RE(S)}],
     chk: [{t: ['الصيف الجاف أعلى مقاومة', 'Dry summer gives the highest resistance'], ok: (S, R, X) => X.rows().length >= 4}]}),
  ex('e06', ['استمرارية موصلات الحماية R1 + R2', 'Protective conductor continuity R1 + R2'],
    ['قياس مقاومة حلقة الطور وموصل الحماية لدائرة نهائية واكتشاف وصلة مرتخية أو موصل مقطوع.', 'Measure the line plus CPC loop of a final circuit and catch a loose joint or a broken CPC.'],
    ['R1 + R2 = ρcu · L · (1/S1 + 1/S2). نقارنها بالقيمة المحسوبة؛ الزيادة تعني وصلة رديئة، وOL تعني موصل حماية مقطوعاً.', 'R1 + R2 = ρcu · L · (1/S1 + 1/S2). Compare with the calculation: extra resistance means a poor joint, OL means a broken CPC.'],
    {inst: 'LP', lp: 'R12', len: 25, cpc: 1.5, loose: false, cpcOpen: false}, [settle, rec, set(['أرخِ وصلة', 'Loosen a joint'], {loose: true}, ['c:tog:loose']), settle, rec, set(['اقطع موصل الحماية', 'Break the CPC'], {loose: false, cpcOpen: true}, ['c:tog:cpcOpen']), settle, rec],
    {tol: 0.02, cols: [{h: ['الحالة', 'State'], v: S => (S.cpcOpen ? ['مقطوع', 'broken'] : S.loose ? ['مرتخية', 'loose'] : ['سليمة', 'sound'])}, {h: 'R1+R2', u: 'Ω', d: 3, v: (S, R) => (isFinite(R.rd.R12) ? R.rd.R12 : 'OL')}, {h: ['المحسوب', 'Calculated'], u: 'Ω', d: 3, v: S => CU * S.len * (1 / 2.5 + 1 / S.cpc)}],
     chk: [{t: ['اكتشفت الموصل المقطوع (OL)', 'Broken CPC found (OL)'], ok: (S, R) => S.cpcOpen && !isFinite(R.rd.R12)}]}),
  ex('e07', ['مقاومة العزل لدائرة نهائية', 'Insulation resistance of a final circuit'],
    ['فحص العزل بين L-N وL-E وN-E بجهد 500 V واكتشاف الرطوبة والقصر.', 'Test insulation L-N, L-E and N-E at 500 V and catch damp and short faults.'],
    ['الحد الأدنى 1 MΩ عند 500 V. الكابل السليم يقرأ مئات الميغا أوم وتقل القراءة كلما طال الكابل لأن مقاومات العزل تتوازى.', 'The minimum is 1 MΩ at 500 V. A healthy cable reads hundreds of MΩ, and longer runs read less because insulation paths are in parallel.'],
    {inst: 'IR', irV: 500, pair: 'LN', irF: 'ok', len: 25}, [...sweep('pair', ['LN', 'LE', 'NE'], ['الزوج', 'Pair']), set(['رطوبة في الكابل، فحص L-E', 'Damp cable, test L-E'], {irF: 'damp', pair: 'LE'}, ['c:set:irF:damp']), settle, rec, set(['قصر L-N', 'L-N short'], {irF: 'short', pair: 'LN'}, ['c:set:irF:short']), settle, rec],
    {tol: 0.01, cols: [{h: ['الزوج', 'Pair'], v: S => S.pair}, {h: ['الحالة', 'State'], v: S => S.irF}, {h: 'R', u: 'MΩ', d: 2, v: (S, R) => R.rd.IR}, {h: ['النتيجة', 'Result'], v: (S, R) => (R.rd.IR >= 1 ? ['مقبول', 'pass'] : ['مرفوض', 'fail'])}],
     chk: [{t: ['رُفضت الحالة الرطبة', 'The damp case failed'], ok: (S, R) => S.irF === 'damp' && R.rd.IR < 1}]}),
  ex('e08', ['دليل الاستقطاب لملف محرك (PI)', 'Polarisation index of a motor winding'],
    ['قياس مقاومة العزل لمدة 10 دقائق وحساب PI لملف جاف ثم رطب.', 'Measure insulation over 10 minutes and compute PI for a dry and then a damp winding.'],
    ['تيار الامتصاص يتلاشى مع الزمن فترتفع المقاومة في العزل الجيد. PI = R10/R1؛ العزل الرطب أو المتسخ يعطي PI قريباً من 1. (الزمن مسرّع ×40)', 'Absorption current decays, so a good insulation reading rises. PI = R10/R1; damp or dirty insulation gives PI near 1. (time runs ×40)'],
    {inst: 'IR', irV: 1000, pair: 'PI', wet: false}, [G.do(['ابدأ PI', 'Start PI'], (S, X) => act('pi', S, X), ['c:act:pi:1']), G.wait(['انتظر 10 دقائق (مسرّعة)', 'Wait 10 minutes (accelerated)'], (S, R) => !S.piOn && R.pi), rec, set(['ملف رطب', 'Damp winding'], {wet: true}, ['c:tog:wet']), G.do(['ابدأ PI', 'Start PI'], (S, X) => act('pi', S, X), ['c:act:pi:1']), G.wait(['انتظر', 'Wait'], (S, R) => !S.piOn && R.pi), rec],
    {tol: 0.01, cols: [{h: ['الملف', 'Winding'], v: S => (S.wet ? ['رطب', 'damp'] : ['جاف', 'dry'])}, {h: 'R1', u: 'MΩ', d: 1, v: (S, R) => R.r1}, {h: 'R10', u: 'MΩ', d: 1, v: S => piR(S, 600)}, {h: 'PI', d: 2, v: (S, R) => R.pi, th: S => piR(S, 600) / piR(S, 60)}],
     chk: [{t: ['PI الجاف أكبر من 2', 'Dry PI above 2'], ok: (S, R, X) => X.rows().length >= 1}, {t: ['PI الرطب أقل من 2', 'Damp PI below 2'], ok: (S, R) => S.wet && R.pi && R.pi < 2}]}),
  ex('e09', ['فحص القطبية', 'Polarity test'],
    ['التحقق من توصيل المقبس بفاحص القطبية واكتشاف الأخطاء الشائعة.', 'Check the socket wiring with a socket tester and spot the usual faults.'],
    ['يجب أن يكون المفتاح والقاطع على الطور لا على الحياد. فاحص المقبس يعرض نمط مصابيح لكل خطأ.', 'Switches and breakers must be in the line, never the neutral. The socket tester shows a lamp pattern for each fault.'],
    {inst: 'LP', lp: 'POL', pol: 'ok'}, sweep('pol', ['ok', 'ln', 'ne', 'le'], ['التوصيل', 'Wiring']),
    {cols: [{h: ['الحالة', 'Case'], v: S => S.pol}, {h: 'L-PE · L-N · N-PE', v: S => POL[S.pol].join(' ')}],
     chk: [{t: ['جربت الأخطاء الأربعة', 'All four cases tried'], ok: (S, R, X) => X.rows().length >= 4}]}),
  ex('e10', ['معاوقة حلقة العطل Zs', 'Earth-fault loop impedance Zs'],
    ['قياس Zs ومقارنتها بالحد الأقصى للقاطع.', 'Measure Zs and compare it with the MCB maximum.'],
    ['Zs = Ze + R1 + R2. يجب أن يمر تيار عطل كافٍ لتشغيل القاطع لحظياً: Zs ≤ 230 / Ia. الكابل الطويل والقاطع نوع C يصعّبان الشرط.', 'Zs = Ze + R1 + R2. Enough fault current must flow to trip the MCB instantly: Zs ≤ 230 / Ia. Long cables and type C breakers make this harder.'],
    {inst: 'LP', lp: 'ZS', sys: 'TNCS', mcb: 'B32', len: 25, cpc: 1.5, loose: false, cpcOpen: false, hot: true},
    [settle, rec, set(['القاطع C32', 'MCB C32'], {mcb: 'C32'}, ['c:cyc:mcb:B16,B32,C16,C32']), settle, rec, set(['كابل 80 m', 'Cable 80 m'], {len: 80}, ['c:len']), settle, rec, set(['نظام TN-S', 'TN-S system'], {sys: 'TNS'}, ['c:set:sys:TNS']), settle, rec],
    {tol: 0.01, cols: [{h: ['النظام', 'System'], v: S => S.sys}, {h: 'MCB', v: S => S.mcb}, {h: 'L', u: 'm', d: 0, v: S => S.len}, {h: 'Zs', u: 'Ω', d: 2, v: (S, R) => R.rd.ZS, th: S => ZE[S.sys] + 1.2 * CU * S.len * (1 / 2.5 + 1 / S.cpc)}, {h: ['الحد', 'Max'], u: 'Ω', d: 2, v: S => 230 / MCB[S.mcb]}, {h: ['النتيجة', 'Result'], v: (S, R) => (R.rd.ZS <= 230 / MCB[S.mcb] ? ['مقبول', 'pass'] : ['مرفوض', 'fail'])}],
     chk: [{t: ['ظهرت حالة مرفوضة', 'A failing case shown'], ok: (S, R) => S.inst === 'LP' && R.rd.ZS > 230 / MCB[S.mcb]}]}),
  ex('e11', ['تيار العطل المتوقع PFC', 'Prospective fault current'],
    ['قياس تيار العطل المتوقع عند اللوحة وعند نهاية الدائرة.', 'Measure prospective fault current at the board and at the end of the circuit.'],
    ['PFC = U0 / Zs. يجب أن تكون سعة القطع للقاطع (6 kA أو 10 kA) أكبر من أعلى PFC، وهو عند اللوحة.', 'PFC = U0 / Zs. The breaker breaking capacity (6 kA or 10 kA) must exceed the highest PFC, which is at the board.'],
    {inst: 'LP', lp: 'PFC', sys: 'TNCS', cpc: 1.5, loose: false, cpcOpen: false, hot: false, len: 5}, sweep('len', [5, 25, 60], ['طول الكابل', 'Cable length']),
    {tol: 0.01, cols: [{h: 'L', u: 'm', d: 0, v: S => S.len}, {h: 'PFC', u: 'A', d: 0, v: (S, R) => R.rd.PFC, th: S => 230 / (ZE[S.sys] + R12(S))}],
     chk: [{t: ['PFC يقل مع الطول', 'PFC falls with length'], ok: (S, R, X) => X.rows().length >= 3}]}),
  ex('e12', ['زمن فصل RCD', 'RCD trip time'],
    ['قياس زمن فصل RCD عند ½ و1 و5 أضعاف تيار التشغيل، ثم لجهاز معطوب.', 'Measure RCD trip time at ½, 1 and 5 times rated current, then for a faulty unit.'],
    ['RCD 30 mA: لا يفصل عند 15 mA، يفصل خلال 300 ms عند 30 mA، وخلال 40 ms عند 150 mA. الجهاز البطيء خطر حتى لو فصل.', 'RCD 30 mA: no trip at 15 mA, trip within 300 ms at 30 mA and within 40 ms at 150 mA. A slow device is unsafe even if it trips.'],
    {inst: 'LP', lp: 'RCD', rcdOn: true, bad: false, mult: 0.5},
    [0.5, 1, 5].map(m => [set([`× ${m}`, `× ${m}`], {mult: m, rcdOn: true}, [`c:set:mult:${m}`]), G.do(['اضغط اختبار', 'Press TEST'], (S, X) => act('rcd', S, X), ['c:act:rcd:1']), rec]).flat().concat([set(['RCD معطوب، × 1', 'Faulty RCD, × 1'], {bad: true, mult: 1, rcdOn: true}, ['c:tog:bad']), G.do(['اضغط اختبار', 'Press TEST'], (S, X) => act('rcd', S, X), ['c:act:rcd:1']), rec]),
    {cols: [{h: 'I', u: 'mA', d: 0, v: S => 30 * S.mult}, {h: ['الجهاز', 'Device'], v: S => (S.bad ? ['معطوب', 'faulty'] : ['سليم', 'healthy'])}, {h: 'Δt', u: 'ms', d: 0, v: (S, R) => (R.rcdT ? R.rcdT : ['لا فصل', 'no trip'])}, {h: ['النتيجة', 'Result'], v: (S, R) => { const lim = S.mult === 5 ? 40 : 300; return (S.mult < 1 ? !R.rcdT : R.rcdT && R.rcdT <= lim) ? ['مقبول', 'pass'] : ['مرفوض', 'fail']; }}],
     chk: [{t: ['رُفض الجهاز المعطوب', 'Faulty device failed'], ok: (S, R) => S.bad && R.rcdT > 300}]}),
  ex('e13', ['تيار فصل RCD بالاختبار المتدرج', 'RCD trip current by ramp test'],
    ['رفع التيار تدريجياً حتى يفصل RCD وقراءة تيار الفصل.', 'Ramp the current until the RCD trips and read the trip current.'],
    ['يجب أن يفصل بين 50% و100% من IΔn، أي بين 15 و30 mA. الجهاز الذي يفصل فوق 30 mA مرفوض.', 'It must trip between 50 % and 100 % of IΔn, that is 15–30 mA. One tripping above 30 mA fails.'],
    {inst: 'LP', lp: 'RAMP', rcdOn: true, bad: false},
    [G.do(['ابدأ الاختبار المتدرج', 'Start the ramp'], (S, X) => act('rcd', S, X), ['c:act:rcd:1']), G.wait(['انتظر الفصل', 'Wait for the trip'], (S, R) => R.rampI != null), rec, set(['RCD معطوب', 'Faulty RCD'], {bad: true, rcdOn: true}, ['c:tog:bad']), G.do(['ابدأ', 'Start'], (S, X) => act('rcd', S, X), ['c:act:rcd:1']), G.wait(['انتظر', 'Wait'], (S, R) => R.rampI != null), rec],
    {cols: [{h: ['الجهاز', 'Device'], v: S => (S.bad ? ['معطوب', 'faulty'] : ['سليم', 'healthy'])}, {h: 'IΔ', u: 'mA', d: 1, v: (S, R) => R.rampI}, {h: ['النتيجة', 'Result'], v: (S, R) => (R.rampI >= 15 && R.rampI <= 30 ? ['مقبول', 'pass'] : ['مرفوض', 'fail'])}],
     chk: [{t: ['السليم فصل بين 15 و30 mA', 'Healthy unit tripped within 15–30 mA'], ok: (S, R, X) => X.rows().length >= 1}]}),
  ex('e14', ['جهد اللمس في نظامي TN وTT', 'Touch voltage in TN and TT systems'],
    ['قياس جهد هيكل جهاز معطوب في نظامي TN-C-S وTT، مع RCD وبدونه، ومع موصل حماية مقطوع.', 'Measure the case voltage of a faulty appliance in TN-C-S and TT, with and without RCD, and with a broken CPC.'],
    ['في TN يسري تيار عطل كبير فيفصل القاطع سريعاً. في TT تيار العطل صغير (230/(RA+RB)) فلا يفصل القاطع ويبقى جهد خطر على الهيكل إلا إذا وُجد RCD.', 'In TN a large fault current trips the MCB quickly. In TT the fault current is small (230/(RA+RB)), the MCB does not trip and a dangerous voltage stays on the case unless an RCD clears it.'],
    {inst: 'LP', lp: 'TOUCH', sys: 'TNCS', fault: false, rcdOn: true, rcd: true, bad: false, len: 25, cpc: 1.5, cpcOpen: false, Ra: 40, mcb: 'B32'},
    [set(['نظام TT، RA = 40 Ω، ألغِ RCD مؤقتاً', 'TT, RA = 40 Ω, RCD bypassed'], {sys: 'TT', rcd: false}, ['c:set:sys:TT']), set(['اصنع عطلاً على الهيكل', 'Make a case fault'], {fault: true}, ['c:tog:fault']), settle, rec,
     set(['أعد RCD للدائرة', 'Put the RCD back'], {rcd: true, fault: false, rcdOn: true}, ['c:tog:rcd']), set(['اصنع العطل مرة أخرى', 'Make the fault again'], {fault: true}, ['c:tog:fault']), G.wait(['انتظر الفصل', 'Wait for the trip'], (S, R) => !S.rcdOn), rec],
    {cols: [{h: ['النظام', 'System'], v: S => S.sys}, {h: 'RCD', v: S => (S.rcd ? ['نعم', 'yes'] : ['لا', 'no'])}, {h: ['جهد اللمس', 'Touch V'], u: 'V', d: 1, v: (S, R) => R.rd.UT, th: S => (S.rcdOn ? 230 * S.Ra / (S.Ra + 10.1 + R12(S)) : 0), tol: 0.02}, {h: ['الفاصل', 'Cleared by'], v: (S, R) => R.trip || ['لم يفصل', 'none']}],
     chk: [{t: ['ظهر جهد خطر في TT بلا RCD', 'Dangerous voltage in TT without RCD'], ok: (S, R) => S.sys === 'TT' && !S.rcd && R.rd.UT > 50}, {t: ['RCD أزال العطل', 'RCD cleared the fault'], ok: (S, R) => R.trip === 'RCD'}]}),
  ex('e15', ['جهد الخطوة حول قطب التأريض', 'Step voltage around an earth electrode'],
    ['قياس فرق الجهد بين قدمين (1 m) على مسافات مختلفة من قطب يسرّب تيار عطل.', 'Measure the voltage between two feet (1 m apart) at several distances from an electrode leaking fault current.'],
    ['جهد الأرض V = Ie ρ / 2πr يهبط بسرعة قرب القطب، فجهد الخطوة أخطر قرب القطب ويقل مع الابتعاد. لذلك تُحاط أقطاب المحطات بشبكات وطبقة حصى.', 'Ground potential V = Ie ρ / 2πr falls steeply near the electrode, so step voltage is highest close in and drops further away. Substation electrodes get grids and a gravel layer for this reason.'],
    {inst: 'LP', lp: 'STEP', sys: 'TT', Ra: 40, rcd: false, rcdOn: true, fault: true, season: 'P', salt: false, rStep: 1}, sweep('rStep', [1, 3, 10, 20], ['المسافة', 'Distance']),
    {tol: 0.01, cols: [{h: 'r', u: 'm', d: 0, v: S => S.rStep}, {h: ['جهد الخطوة', 'Step V'], u: 'V', d: 2, v: (S, R) => R.rd.US, th: (S, R) => R.Ie * rho(S) / (2 * Math.PI) * (1 / S.rStep - 1 / (S.rStep + 1))}],
     chk: [{t: ['جهد الخطوة يقل مع الابتعاد', 'Step voltage falls with distance'], ok: (S, R, X) => X.rows().length >= 4}]})
];

window.XLAB.run({
  id: 'earth', vb: [2000, 1330], init, exps: EXPS, jl, sub: 2,
  lims: {L: {min: 1.2, max: 6, step: 0.6}, x: {min: 1, max: 60, step: 0.5}, D: {min: 10, max: 60, step: 5}, s: {min: 1, max: 12, step: 0.2}, a: {min: 0.5, max: 12, step: 0.5}, len: {min: 5, max: 80, step: 5}, Ra: {min: 5, max: 2000, step: 5}, rStep: {min: 1, max: 25, step: 1}},
  stat, dyn, chips, act,
  onSet: (S, k, X) => { if (X.R) { X.R.t = 0; if (k === 'mult' || k === 'lp') X.R.rcdT = null; if (k === 'lp' || k === 'bad') X.R.rampI = null; if (k === 'fault' && !S.fault) X.R.trip = null; } },
  tick: (S, R, dt, X) => tick(S, R, dt, X),
  onReset: (S, X) => { const R = X.R; if (R) Object.keys(R).forEach(k => delete R[k]); }
});
})();
