/* Motor control panels lab — University of Wasit EE portal (advanced labs series, lab 2).
   A training panel with a 3-pole MCCB, control MCB, three contactors, a thermal overload relay, on-delay and off-delay
   timers, push buttons, emergency stop, selector, pilot lamps, limit switches, a float switch, a 6-terminal 4 kW motor,
   a 1.5 kW pump motor, a screw-driven carriage and a water tank.
   Power and control circuits are solved together every frame: phases are traced through closed contacts, shorts trip
   the breakers, 400 V on a 230 V coil burns it, and the motors follow a slip-dependent torque/current model
   (star = 1/3 current and torque, single phasing hums, plugging draws high current, a stalled carriage trips the relay).
   Designed by Mohammed Hamzah Khudhur. */
(function () {
'use strict';
const {UI, G, nets, clamp} = window.XLAB;
const T = UI.T;
const PH = {L1: '#7b4a1e', L2: '#1d1d1d', L3: '#8a8f94'};
const M1S = {In: 8.2, Tn: 26.4, J: 0.35, P: '4 kW'}, M2S = {In: 3.5, Tn: 10, J: 0.08, P: '1.5 kW'};
const NS = 1500;
const fT = s => { const a = Math.abs(s), Rr = 0.04 + 0.06 * Math.min(a, 1); return s * Rr / (Rr * Rr + (s * 0.25) * (s * 0.25)); };
const F0 = fT(0.0333);
const fI = s => { const a = Math.abs(s), ir = 0.92 * (a / 0.0333) / Math.sqrt(1 + (a / 0.234) * (a / 0.234)); return Math.sqrt(0.16 + ir * ir); };
const KS = ['K1', 'K2', 'K3'];
const LOADS = [['K1', 'K1.A1', 'K1.A2'], ['K2', 'K2.A1', 'K2.A2'], ['K3', 'K3.A1', 'K3.A2'], ['KT1', 'KT1.A1', 'KT1.A2'], ['KT2', 'KT2.A1', 'KT2.A2'], ['H1', 'H1.X1', 'H1.X2'], ['H2', 'H2.X1', 'H2.X2'], ['H3', 'H3.X1', 'H3.X2']];
const BUS = [['F2.L', 'L.a'], ['F2.L', 'L.b'], ['F2.L', 'L.c'], ['F2.L', 'L.d'], ['F2.N', 'N.a'], ['F2.N', 'N.b'], ['F2.N', 'N.c'], ['F2.N', 'N.d'], ['F2.N', 'N.e'], ['F2.N', 'N.f']];

function init() {
  return {Q1: false, F2: false, Q1t: false, F2t: false, S0: false, S4: false, S1: false, S2: false, S3: false, ES: false, SA: false,
    Iset: 9, t1: 5, t2: 8, load1: 50, load2: 100, valve: 2, car: false, p: 50, h: 60, fl: false, olT: false, th: 0, burnt: {},
    n1: 0, n2: 0, K: {K1: false, K2: false, K3: false}, kt: {on1: false, t1: 0, on2: false, t2: 0, arm2: false}};
}

/* ---------------- jack names for the guide ---------------- */
function jl(id) {
  const [d, p] = id.split('.');
  if (d === 'L') return ['L (خط التحكم)', 'L (control line)'];
  if (d === 'N') return ['N (المحايد)', 'N (neutral)'];
  if (d === 'Q1') { const ph = {2: 'L1', 4: 'L2', 6: 'L3'}[p]; return [`Q1 ${p} (${ph})`, `Q1 ${p} (${ph})`]; }
  if (d === 'M1' || d === 'M2') return [`${d} ${p}`, `${d} ${p}`];
  return [`${d} ${p}`, `${d} ${p}`];
}

/* ---------------- static drawing ---------------- */
function contactorStatic(k, x) {
  let s = UI.panel(x, 20, 200, 440, k);
  [['1', 45, 'L1'], ['3', 100, 'L2'], ['5', 155, 'L3']].forEach(([n, dx, ph]) => { s += UI.jack(`${k}.${n}`, x + dx, 66, PH[ph], n, {ly: 30, r: 10}); });
  [['2', 45, 'L1'], ['4', 100, 'L2'], ['6', 155, 'L3']].forEach(([n, dx, ph]) => { s += UI.jack(`${k}.${n}`, x + dx, 322, PH[ph], n, {ly: -18, r: 10}); });
  s += `<rect x="${x + 18}" y="100" width="164" height="190" rx="10" fill="#c9ced3" stroke="#7b858e" stroke-width="2"/>`;
  [['A1', 30, 378, '#d63a2f'], ['A2', 30, 428, '#2d6fd6'], ['13', 78, 378, '#e1b12c'], ['14', 78, 428, '#e1b12c'], ['21', 126, 378, '#e1b12c'], ['22', 126, 428, '#e1b12c'], ['43', 172, 378, '#e1b12c'], ['44', 172, 428, '#e1b12c']]
    .forEach(([n, dx, y, c]) => { s += UI.jack(`${k}.${n}`, x + dx, y, c, n, {r: 9, ly: -15, fs: 11}); });
  s += T(x + 78, 454, 'NO', {fs: 10, c: '#555'}) + T(x + 126, 454, 'NC', {fs: 10, c: '#555'}) + T(x + 172, 454, 'NO', {fs: 10, c: '#555'}) + T(x + 30, 454, ['ملف', 'coil'], {fs: 10, c: '#555'});
  return s;
}
function stat() {
  let s = `<rect x="0" y="0" width="2000" height="1380" fill="#122634"/>`;
  /* supply */
  s += UI.panel(20, 20, 340, 440, ['التغذية', 'Supply']);
  s += T(255, 76, '3~ 400 V 50 Hz', {fs: 13, w: 800});
  ['L1', 'L2', 'L3'].forEach((ph, i) => { s += UI.jack('Q1.' + (2 + 2 * i), 190 + 52 * i, 190, PH[ph], ph, {ly: -20}); });
  s += T(250, 235, ['مخارج Q1', 'Q1 outputs'], {fs: 11, c: '#555'});
  s += T(190, 265, '230 V', {fs: 12, w: 800, a: 'start'});
  ['a', 'b', 'c', 'd'].forEach((q, i) => { s += UI.jack('L.' + q, 185 + 44 * i, 300, '#d63a2f', 'L', {r: 10, ly: -16}); });
  ['a', 'b', 'c', 'd', 'e', 'f'].forEach((q, i) => { s += UI.jack('N.' + q, 180 + 30 * i, 390, '#2d6fd6', 'N', {r: 10, ly: 24}); });
  s += T(250, 440, ['قضيب المحايد', 'Neutral bar'], {fs: 11, c: '#555'});
  KS.forEach((k, i) => { s += contactorStatic(k, 380 + 220 * i); });
  /* overload relay */
  s += UI.panel(1040, 20, 200, 440, ['F3 مرحّل حمل زائد', 'F3 overload relay'], {tfs: 13});
  [['1', 45, 'L1'], ['3', 100, 'L2'], ['5', 155, 'L3']].forEach(([n, dx, ph]) => { s += UI.jack('F3.' + n, 1040 + dx, 66, PH[ph], n, {ly: 30, r: 10}); });
  [['2', 45, 'L1'], ['4', 100, 'L2'], ['6', 155, 'L3']].forEach(([n, dx, ph]) => { s += UI.jack('F3.' + n, 1040 + dx, 322, PH[ph], n, {ly: -18, r: 10}); });
  s += `<rect x="1058" y="100" width="164" height="190" rx="10" fill="#c9ced3" stroke="#7b858e" stroke-width="2"/>`;
  [['95', 1080, 378], ['96', 1080, 428], ['97', 1160, 378], ['98', 1160, 428]].forEach(([n, x, y]) => { s += UI.jack('F3.' + n, x, y, '#e1b12c', n, {r: 9, ly: -15, fs: 11}); });
  s += T(1080, 454, 'NC', {fs: 10, c: '#555'}) + T(1160, 454, 'NO', {fs: 10, c: '#555'});
  /* timers */
  [['KT1', 1260, ['مؤقت تأخير تشغيل', 'ON-delay timer']], ['KT2', 1445, ['مؤقت تأخير فصل', 'OFF-delay timer']]].forEach(([k, x, nm]) => {
    s += UI.panel(x, 20, 175, 440, k) + T(x + 87, 70, nm, {fs: 12, w: 700});
    [['A1', 35, 378, '#d63a2f'], ['A2', 35, 428, '#2d6fd6'], ['15', 105, 360, '#e1b12c'], ['16', 80, 428, '#e1b12c'], ['18', 135, 428, '#e1b12c']].forEach(([n, dx, y, c]) => { s += UI.jack(`${k}.${n}`, x + dx, y, c, n, {r: 9, ly: n === '15' ? -15 : 22, fs: 11}); });
    s += `<path d="M${x + 105} 372 L${x + 80} 414 M${x + 105} 372 L${x + 135} 414" stroke="#777" stroke-width="1.5" stroke-dasharray="3 3"/>`;
    s += T(x + 80, 460 - 6, 'NC', {fs: 10, c: '#555'}) + T(x + 135, 460 - 6, 'NO', {fs: 10, c: '#555'});
  });
  /* meters */
  s += UI.panel(1630, 20, 350, 440, ['القياسات', 'Meters']);
  /* command station */
  s += UI.panel(20, 480, 640, 440, ['محطة الأوامر', 'Command station']);
  [['S0', 80, 665, [['11', '#e1b12c'], ['12', '#e1b12c']]], ['S4', 200, 665, [['11', '#e1b12c'], ['12', '#e1b12c']]], ['ES', 330, 665, [['11', '#e1b12c'], ['12', '#e1b12c']]],
   ['S1', 80, 860, [['13', '#e1b12c'], ['14', '#e1b12c']]], ['S2', 200, 860, [['13', '#e1b12c'], ['14', '#e1b12c']]], ['S3', 320, 860, [['13', '#e1b12c'], ['14', '#e1b12c']]]]
    .forEach(([k, x, y, js]) => { js.forEach(([n, c], i) => { s += UI.jack(`${k}.${n}`, x - 22 + 44 * i, y, c, n, {r: 9, fs: 11}); }); });
  [['S1', 80], ['S2', 200]].forEach(([k, x]) => { [['21', 0], ['22', 1]].forEach(([n, i]) => { s += UI.jack(`${k}.${n}`, x - 22 + 44 * i, 905, '#9b59b6', n, {r: 9, fs: 11, ly: 20}); }); });
  s += T(520, 880, ['S1، S2: 13-14 مفتوح NO', 'S1, S2: 13-14 NO'], {fs: 10, c: '#555'}) + T(520, 898, ['21-22 مغلق NC', '21-22 NC'], {fs: 10, c: '#555'});
  [['13', 450, 665], ['14', 494, 665], ['21', 450, 725], ['22', 494, 725]].forEach(([n, x, y]) => { s += UI.jack('SA.' + n, x, y, n < 20 ? '#e1b12c' : '#9b59b6', n, {r: 9, fs: 11}); });
  s += T(525, 672, ['يغلق في 1', 'closed in 1'], {fs: 10, c: '#555', a: 'start'}) + T(525, 732, ['يغلق في 0', 'closed in 0'], {fs: 10, c: '#555', a: 'start'});
  /* lamps */
  s += UI.panel(680, 480, 260, 440, ['مصابيح الإشارة', 'Pilot lamps']);
  [['H1', 740], ['H2', 810], ['H3', 880]].forEach(([k, x]) => { s += UI.jack(k + '.X1', x, 660, '#e1b12c', 'X1', {r: 9, fs: 11}) + UI.jack(k + '.X2', x, 720, '#2d6fd6', 'X2', {r: 9, fs: 11}); });
  s += T(810, 800, ['أخضر: تشغيل · أحمر: متوقف', 'green: run · red: stopped'], {fs: 11, c: '#555'}) + T(810, 820, ['كهرماني: فصل الحماية', 'amber: protection trip'], {fs: 11, c: '#555'});
  /* sensors */
  s += UI.panel(960, 480, 300, 440, ['المفاتيح الحسّاسة', 'Sensing switches']);
  [['LS1', 1035], ['LS2', 1185]].forEach(([k, x]) => {
    s += T(x, 525, k, {fs: 14, w: 800}) + T(x, 543, k === 'LS1' ? ['نهاية اليسار', 'left end'] : ['نهاية اليمين', 'right end'], {fs: 10, c: '#555'});
    [['11', -22, 640, '#9b59b6'], ['12', 22, 640, '#9b59b6'], ['13', -22, 700, '#e1b12c'], ['14', 22, 700, '#e1b12c']].forEach(([n, dx, y, c]) => { s += UI.jack(`${k}.${n}`, x + dx, y, c, n, {r: 9, fs: 11}); });
  });
  s += T(1110, 760, ['B1 مفتاح طوّافة الخزان', 'B1 tank float switch'], {fs: 13, w: 800});
  [['13', 1050, '#e1b12c'], ['14', 1090, '#e1b12c'], ['11', 1140, '#9b59b6'], ['12', 1180, '#9b59b6']].forEach(([n, x, c]) => { s += UI.jack('B1.' + n, x, 800, c, n, {r: 9, fs: 11}); });
  s += T(1110, 860, ['13-14 يغلق عند المستوى المنخفض', '13-14 closes at low level'], {fs: 10, c: '#555'}) + T(1110, 878, ['ويفتح عند الامتلاء', 'and opens when full'], {fs: 10, c: '#555'});
  /* motors */
  s += UI.panel(1280, 480, 700, 440, ['المحركات', 'Motors']);
  s += `<rect x="1505" y="530" width="160" height="170" rx="10" fill="#4a5560" stroke="#222" stroke-width="2"/>` + T(1585, 552, ['صندوق أطراف M1', 'M1 terminal box'], {fs: 11, c: '#fff'});
  [['U1', 1540, 590], ['V1', 1585, 590], ['W1', 1630, 590], ['W2', 1540, 665], ['U2', 1585, 665], ['V2', 1630, 665]].forEach(([n, x, y]) => { s += UI.jack('M1.' + n, x, y, '#c8a24a', n, {r: 10, ly: n.endsWith('1') ? -16 : 26, fs: 11, lc: '#fff'}); });
  s += T(1400, 722, `M1 · 4 kW · 400 V Δ · 8.2 A · 1450 rpm`, {fs: 12, w: 700});
  s += T(1820, 548, `M2 ${['مضخة', 'pump']} · 1.5 kW · 3.5 A`, {fs: 12, w: 700});
  [['U', 1770], ['V', 1820], ['W', 1870]].forEach(([n, x]) => { s += UI.jack('M2.' + n, x, 745, '#c8a24a', n, {r: 10, fs: 11}); });
  s += T(1820, 795, ['ملفات M2 موصولة نجمة داخلياً', 'M2 windings star-connected inside'], {fs: 10, c: '#555'});
  /* carriage */
  s += UI.panel(20, 940, 1240, 200, ['عربة يحرّكها M1 بلولب (تجربة مفاتيح النهاية)', 'Screw carriage driven by M1 (limit-switch experiment)'], {tfs: 13});
  s += `<rect x="110" y="1070" width="1060" height="14" rx="7" fill="#7f8a93"/>`;
  for (let i = 0; i < 53; i++) s += `<line x1="${120 + i * 20}" y1="1070" x2="${130 + i * 20}" y2="1084" stroke="#5b646b" stroke-width="3"/>`;
  /* notes */
  s += UI.panel(20, 1160, 1240, 200, ['قواعد السلامة في اللوحة', 'Panel safety rules'], {tfs: 13});
  const rules = [['١. صِل وغيّر الأسلاك والقاطعان Q1 وF2 مفتوحان.', '1. Wire and rewire with Q1 and F2 open.'], ['٢. ملفات المرحّلات والمصابيح 230 V: بين L وN فقط؛ 400 V يحرقها.', '2. Coils and lamps are 230 V: between L and N only; 400 V burns them.'],
    ['٣. لا تغذِّ K1 وK2 معاً في دائرة العكس: قصر بين الأطوار.', '3. Never close K1 and K2 together in a reversing circuit: phase-to-phase short.'], ['٤. اضبط F3 على تيار المحرك الاسمي من لوحته.', '4. Set F3 to the motor rated current on its nameplate.']];
  rules.forEach((r, i) => { s += T(50, 1215 + 34 * i, r, {fs: 14, a: 'start', w: 600}); });
  /* tank */
  s += UI.panel(1280, 940, 700, 420, ['خزان الماء ومضخة M2', 'Water tank and pump M2']);
  s += `<rect x="1330" y="990" width="240" height="340" rx="8" fill="#dfe9ef" stroke="#4b5a63" stroke-width="3"/>`;
  s += `<line x1="1322" y1="${1330 - 3.4 * 85}" x2="1580" y2="${1330 - 3.4 * 85}" stroke="#c0392b" stroke-dasharray="6 4"/>` + T(1590, 1330 - 3.4 * 85 + 4, '85 %', {fs: 11, a: 'start', c: '#c0392b'});
  s += `<line x1="1322" y1="${1330 - 3.4 * 25}" x2="1580" y2="${1330 - 3.4 * 25}" stroke="#1f7a4d" stroke-dasharray="6 4"/>` + T(1590, 1330 - 3.4 * 25 + 4, '25 %', {fs: 11, a: 'start', c: '#1f7a4d'});
  return s;
}

/* ---------------- dynamic drawing ---------------- */
function contactorDyn(k, x, S) {
  const on = S.K[k], b = S.burnt[k];
  let s = `<rect x="${x + 40}" y="110" width="120" height="36" rx="6" fill="${b ? '#5b1a12' : on ? '#1f9d55' : '#566069'}"/>` + T(x + 100, 134, b ? ['محترق', 'burnt'] : on ? ['مُغذّى ●', 'pulled in ●'] : ['مفتوح', 'released'], {fs: 14, c: '#fff', w: 800});
  [45, 100, 155].forEach(dx => { const cx = x + dx; s += `<line x1="${cx}" y1="160" x2="${cx}" y2="190" stroke="#222" stroke-width="3"/><line x1="${cx}" y1="250" x2="${cx}" y2="280" stroke="#222" stroke-width="3"/>`
    + (on ? `<line x1="${cx}" y1="190" x2="${cx}" y2="250" stroke="#1f9d55" stroke-width="5"/>` : `<line x1="${cx}" y1="250" x2="${cx - 22}" y2="196" stroke="#222" stroke-width="4"/>`); });
  s += `<line x1="${x + 30}" y1="220" x2="${x + 170}" y2="220" stroke="#666" stroke-dasharray="5 4"/>`;
  return s;
}
function fan(cx, cy, r, ang, on) {
  let s = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#3c6e91" stroke="#1d3546" stroke-width="4"/>`;
  for (let i = 0; i < 4; i++) { const a = ang + i * Math.PI / 2; s += `<path d="M${cx} ${cy} L${cx + Math.cos(a - 0.35) * r * 0.82} ${cy + Math.sin(a - 0.35) * r * 0.82} A${r * 0.82} ${r * 0.82} 0 0 1 ${cx + Math.cos(a + 0.35) * r * 0.82} ${cy + Math.sin(a + 0.35) * r * 0.82}Z" fill="${on ? '#d7e6f0' : '#a9b6bf'}"/>`; }
  return s + `<circle cx="${cx}" cy="${cy}" r="${r * 0.16}" fill="#222"/>`;
}
let ang1 = 0, ang2 = 0;
function dyn(S, R) {
  const r = R.M1 ? R : {M1: {mode: 0, I: 0, dir: 0}, M2: {mode: 0, I: 0}, lamps: {}, kt1: false, kt2: false};
  let s = '';
  /* supply */
  s += UI.breaker(40, 60, 110, 150, 'Q1', S.Q1, 'Q1', {trip: S.Q1t}) + T(95, 228, ['قاطع 3 أطوار', '3-pole MCCB'], {fs: 11, c: '#555'});
  ['L1', 'L2', 'L3'].forEach((ph, i) => { s += UI.lamp(190 + 52 * i, 110, 11, '#ffcf3f', S.Q1, ph, {ly: 22}); });
  s += UI.breaker(40, 250, 110, 150, 'F2', S.F2, 'F2', {trip: S.F2t}) + T(95, 418, ['قاطع التحكم', 'control MCB'], {fs: 11, c: '#555'});
  KS.forEach((k, i) => { s += contactorDyn(k, 380 + 220 * i, S); });
  /* overload */
  s += UI.knob(1120, 175, 26, 'Iset', S.Iset, 2, 14, ['Ir = ' + S.Iset.toFixed(1) + ' A', 'Ir = ' + S.Iset.toFixed(1) + ' A']);
  s += UI.bar(1070, 240, 140, 12, Math.min(1, S.th / 1.32), S.th > 1 ? '#e67e22' : '#2ecc71') + T(1140, 270, ['حرارة ' + Math.round(100 * Math.min(1, S.th / 1.32)) + '%', 'heat ' + Math.round(100 * Math.min(1, S.th / 1.32)) + '%'], {fs: 11});
  s += UI.btn(1062, 108, 70, 26, 'act:olr', 'RESET', {fill: '#2d6fd6', fs: 11}) + UI.btn(1148, 108, 64, 26, 'act:olt', 'TEST', {fill: '#a2261b', fs: 11});
  if (S.olT) s += `<rect x="1060" y="284" width="160" height="22" rx="5" fill="#a2261b"/>` + T(1140, 300, ['فصل! TRIPPED', 'TRIPPED'], {fs: 12, c: '#fff', w: 800});
  /* timers */
  [['KT1', 1260, 't1', S.kt.on1, S.kt.on1 && S.kt.t1 >= S.t1, S.kt.t1], ['KT2', 1445, 't2', S.kt.on2, S.kt.on2 || (S.kt.arm2 && S.kt.t2 < S.t2), S.kt.t2]].forEach(([k, x, key, u, rr, tt]) => {
    s += UI.knob(x + 75, 170, 30, key, S[key], 0.5, 20, [S[key].toFixed(1) + ' s', S[key].toFixed(1) + ' s']);
    s += UI.lamp(x + 40, 270, 7, '#2ecc71', u && !S.burnt[k], 'U', {ly: 18, fs: 11}) + UI.lamp(x + 110, 270, 7, '#f1c40f', rr && !S.burnt[k], 'R', {ly: 18, fs: 11});
    s += UI.seg(x + 30, 300, 115, 34, tt ? tt.toFixed(1) : '0.0', '#4cd964', {fs: 20});
    if (S.burnt[k]) s += T(x + 87, 352, ['محترق', 'burnt'], {fs: 12, c: '#a2261b', w: 800});
  });
  /* meters */
  const I1 = r.M1.I || 0, I2 = r.M2.I || 0;
  s += UI.gauge(1715, 150, 75, I1, 0, 60, 'A', ['I₁ خط M1', 'I₁ M1 line'], {n: 12, major: 2}) + UI.gauge(1890, 150, 75, I2, 0, 24, 'A', ['I₂ خط M2', 'I₂ M2 line'], {n: 12, major: 2});
  s += UI.seg(1650, 270, 140, 46, Math.round(Math.abs(S.n1)) + '', '#ff4630', {label: ['سرعة M1 (rpm)', 'M1 speed (rpm)']}) + UI.seg(1820, 270, 140, 46, Math.round(Math.abs(S.n2)) + '', '#ff4630', {label: ['سرعة M2 (rpm)', 'M2 speed (rpm)']});
  s += UI.seg(1650, 360, 140, 46, Math.round(r.M1.Vw || 0) + '', '#4cd964', {label: ['جهد ملف M1 (V)', 'M1 winding (V)']});
  const md = r.M1.mode;
  s += `<rect x="1820" y="360" width="140" height="46" rx="6" fill="#0b0f0c"/>` + T(1890, 391, md === 'D' ? 'Δ' : md === 'Y' ? 'Y ★' : md === 'P' ? ['طور مفقود', '1-phase!'] : '—', {fs: md === 'P' ? 16 : 26, c: md === 'P' ? '#ff6b5b' : '#8fd3ff', w: 800}) + T(1890, 352, ['توصيلة M1', 'M1 connection'], {fs: 12, w: 700});
  s += T(1805, 440, (r.M1.dir > 0 ? ['↻ اتجاه أمامي', '↻ forward'] : r.M1.dir < 0 ? ['↺ اتجاه عكسي', '↺ reverse'] : ['', '']), {fs: 13, w: 800, c: '#1f4a60'});
  /* command station */
  s += UI.push(80, 570, 28, 'S0', '#c0392b', ['S0 إيقاف', 'S0 stop'], S.S0, {sym: 'O'}) + UI.push(200, 570, 28, 'S4', '#c0392b', ['S4 إيقاف 2', 'S4 stop 2'], S.S4, {sym: 'O'});
  s += `<g data-c="act:es" style="cursor:pointer"><circle cx="330" cy="570" r="44" fill="#f1c40f" stroke="#111" stroke-width="2"/><circle cx="330" cy="${S.ES ? 576 : 570}" r="34" fill="#c0392b" stroke="rgba(0,0,0,.5)" stroke-width="4"/>${T(330, 576, S.ES ? '↻' : 'E', {fs: 20, c: '#fff', w: 800})}</g>` + T(330, 632 - 4, ['ES طوارئ', 'ES emergency'], {fs: 12, w: 700});
  s += UI.lever(472, 570, 'SA', S.SA, ['SA مفتاح اختيار', 'SA selector'], {l0: '0', l1: '1'});
  s += UI.push(80, 790, 28, 'S1', '#1f9d55', ['S1 تشغيل', 'S1 start'], S.S1, {sym: 'I'}) + UI.push(200, 790, 28, 'S2', '#1f9d55', ['S2 تشغيل 2', 'S2 start 2'], S.S2, {sym: 'II'}) + UI.push(320, 790, 28, 'S3', '#2c3e50', ['S3', 'S3'], S.S3, {sym: '•'});
  /* lamps */
  s += UI.lamp(740, 570, 24, '#2ecc71', r.lamps.H1, 'H1') + UI.lamp(810, 570, 24, '#e74c3c', r.lamps.H2, 'H2') + UI.lamp(880, 570, 24, '#f39c12', r.lamps.H3, 'H3');
  ['H1', 'H2', 'H3'].forEach((k, i) => { if (S.burnt[k]) s += T(740 + 70 * i, 625, ['محترق', 'burnt'], {fs: 11, c: '#a2261b', w: 800}); });
  /* sensors state */
  const ls1 = S.p <= 1.5, ls2 = S.p >= 98.5;
  [['LS1', 1035, ls1], ['LS2', 1185, ls2]].forEach(([k, x, a]) => { s += `<rect x="${x - 40}" y="560" width="80" height="40" rx="6" fill="${a ? '#e67e22' : '#566069'}"/>` + T(x, 586, a ? ['مُفعّل', 'actuated'] : ['حر', 'free'], {fs: 12, c: '#fff', w: 800}); });
  s += `<rect x="1035" y="890" width="150" height="22" rx="5" fill="${S.fl ? '#2d6fd6' : '#566069'}"/>` + T(1110, 906, S.fl ? ['B1: طلب ملء', 'B1: fill demand'] : ['B1: لا طلب', 'B1: no demand'], {fs: 11, c: '#fff', w: 800});
  /* motors */
  ang1 += (S.n1 / 60) * 2 * Math.PI * 0.05 * 0.25; ang2 += (S.n2 / 60) * 2 * Math.PI * 0.05 * 0.25;
  s += `<rect x="1310" y="560" width="180" height="140" rx="20" fill="#2f5d7c" stroke="#1d3546" stroke-width="3"/>` + fan(1400, 630, 58, ang1, Math.abs(S.n1) > 5);
  s += UI.knob(1400, 790, 26, 'load1', S.load1, 0, 150, [`${['حمل', 'load'][0]} ${S.load1}%`, `load ${S.load1}%`]);
  s += `<rect x="1720" y="560" width="200" height="130" rx="18" fill="#2f5d7c" stroke="#1d3546" stroke-width="3"/>` + fan(1820, 625, 52, ang2, Math.abs(S.n2) > 5);
  if (S.car) s += T(1585, 730, ['M1 مربوط بالعربة', 'M1 coupled to carriage'], {fs: 11, c: '#1f4a60', w: 800});
  /* carriage */
  const cx = 130 + 10 * S.p;
  s += `<rect x="${cx - 40}" y="1018" width="80" height="50" rx="8" fill="${S.car ? '#e67e22' : '#9aa3a9'}" stroke="#333" stroke-width="2"/>` + T(cx, 1049, ['عربة', 'cart'], {fs: 13, c: '#fff', w: 800});
  s += `<path d="M110 1050 l14 -22 h10 v44 h-10z" fill="${ls1 ? '#e67e22' : '#566069'}"/>` + T(118, 1110, 'LS1', {fs: 12, w: 800}) + `<path d="M1170 1050 l-14 -22 h-10 v44 h10z" fill="${ls2 ? '#e67e22' : '#566069'}"/>` + T(1162, 1110, 'LS2', {fs: 12, w: 800});
  if (!S.car) s += T(640, 1125, ['العربة غير مربوطة في هذه التجربة', 'Carriage not coupled in this experiment'], {fs: 12, c: '#555'});
  /* tank */
  const hy = 1330 - 3.4 * S.h;
  s += `<rect x="1333" y="${hy}" width="234" height="${Math.max(0, 1328 - hy)}" fill="#3b8fd1" opacity=".85"/>` + `<rect x="1580" y="${hy - 14}" width="34" height="20" rx="8" fill="#f1c40f" stroke="#333"/>` + T(1597, hy - 18, 'B1', {fs: 11, w: 800});
  s += UI.seg(1680, 990, 140, 46, S.h.toFixed(0) + ' %', '#8fd3ff', {label: ['مستوى الخزان', 'Tank level']});
  s += UI.knob(1760, 1140, 28, 'valve', S.valve, 0, 6, [`${['صمام السحب', 'outlet valve'][0]} ${S.valve}`, `outlet valve ${S.valve}`]);
  if (Math.abs(S.n2) > 100) s += `<path d="M1600 1300 h60 v-280 h-80" fill="none" stroke="#3b8fd1" stroke-width="8" stroke-dasharray="14 8"><animate attributeName="stroke-dashoffset" values="44;0" dur=".6s" repeatCount="indefinite"/></path>`;
  s += T(1830, 1240, ['المضخة M2 تملأ الخزان', 'Pump M2 fills the tank'], {fs: 12, c: '#555'}) + T(1830, 1260, ['والصمام يسحب منه', 'the valve draws water out'], {fs: 12, c: '#555'});
  return s;
}

/* ---------------- physics ---------------- */
const sign3 = o => { const k = o.map(p => +p.slice(1)).join(''); return ['123', '231', '312'].includes(k) ? 1 : -1; };
function motorConn(N, ph, m6) {
  if (m6) {
    const w = [['U1', 'U2'], ['V1', 'V2'], ['W1', 'W2']].map(([a, b]) => ({pa: ph('M1.' + a), pb: ph('M1.' + b), ra: N.find('M1.' + a), rb: N.find('M1.' + b)}));
    const isP = p => p && p !== 'N';
    if (w.every(x => isP(x.pa) && isP(x.pb) && x.pa !== x.pb)) { const o = w.map(x => x.pa); return new Set(o).size === 3 ? {mode: 'D', dir: sign3(o), Vw: 400} : {mode: 'P', dir: 0, Vw: 400}; }
    const ends = w.map(x => (isP(x.pa) && !x.pb ? {p: x.pa, r: x.rb} : (!x.pa && isP(x.pb) ? {p: x.pb, r: x.ra} : (isP(x.pa) && x.pb === 'N' ? {p: x.pa, r: 'N'} : null))));
    if (ends.every(e => e) && ends[0].r === ends[1].r && ends[1].r === ends[2].r) { const o = ends.map(e => e.p); return new Set(o).size === 3 ? {mode: 'Y', dir: sign3(o), Vw: 230, k: 1 / 3} : {mode: 'P', dir: 0, Vw: 230, k: 1 / 3}; }
    const live = w.some(x => x.pa && x.pb && x.pa !== x.pb) || (ends.filter(e => e).length >= 2 && new Set(ends.filter(e => e).map(e => e.r)).size < ends.filter(e => e).length);
    return live ? {mode: 'P', dir: 0, Vw: 230} : {mode: 0, dir: 0, Vw: 0};
  }
  const o = ['U', 'V', 'W'].map(t => ph('M2.' + t)), ps = o.filter(p => p && p !== 'N');
  if (ps.length === 3 && new Set(ps).size === 3) return {mode: 'Y', dir: sign3(o), Vw: 230};
  if (new Set(ps).size >= 2) return {mode: 'P', dir: 0, Vw: 230};
  return {mode: 0, dir: 0, Vw: 0};
}
function mech(S, key, spec, c, TL, dt) {
  const n = S[key]; let Tm = 0, I = 0;
  if (c.mode === 'D' || c.mode === 'Y') { const s = 1 - n / (c.dir * NS); Tm = c.dir * spec.Tn * fT(s) / F0 * (c.k || 1); I = spec.In * fI(s) * (c.k || 1); }
  else if (c.mode === 'P') { const sd = Math.abs(n) > 30 ? Math.sign(n) : 0, s = sd ? 1 - n / (sd * NS) : 1; I = spec.In * fI(s) * 0.87 * (c.k || 1); Tm = sd ? sd * 0.45 * spec.Tn * fT(s) / F0 * (c.k || 1) : 0; }
  const fr = Math.max(0.08 * spec.Tn, TL), kk = dt * 60 / (2 * Math.PI) / spec.J;
  if (Math.abs(n) < 0.5) { S[key] = Math.abs(Tm) <= fr ? 0 : n + (Tm - Math.sign(Tm) * fr) * kk; }
  else { const nn = n + (Tm - Math.sign(n) * fr) * kk; S[key] = (Math.sign(nn) !== Math.sign(n) && Math.abs(Tm) < fr) ? 0 : nn; }
  return I;
}
function newR() { return {time: 0, M1: {mode: 0, dir: 0, Vw: 0, I: 0}, M2: {mode: 0, dir: 0, Vw: 0, I: 0}, lamps: {}, msg: [], pk1: 0, pk2: 0, ovStart: null, en: {}}; }

function tick(S, R, dt, X) {
  if (!R || !R.M1 || R.time == null) R = newR();
  R.time += dt;
  const P = S.cords.concat(BUS);
  if (S.Q1) P.push(['SRC.L1', 'Q1.2'], ['SRC.L2', 'Q1.4'], ['SRC.L3', 'Q1.6']);
  if (S.F2) P.push(['SRC.L1', 'F2.L'], ['SRC.N', 'F2.N']);
  KS.forEach(k => { if (S.K[k]) P.push([k + '.1', k + '.2'], [k + '.3', k + '.4'], [k + '.5', k + '.6'], [k + '.13', k + '.14'], [k + '.43', k + '.44']); else P.push([k + '.21', k + '.22']); });
  P.push(['F3.1', 'F3.2'], ['F3.3', 'F3.4'], ['F3.5', 'F3.6'], S.olT ? ['F3.97', 'F3.98'] : ['F3.95', 'F3.96']);
  P.push(S.kt.on1 && S.kt.t1 >= S.t1 ? ['KT1.15', 'KT1.18'] : ['KT1.15', 'KT1.16']);
  P.push(S.kt.on2 || (S.kt.arm2 && S.kt.t2 < S.t2) ? ['KT2.15', 'KT2.18'] : ['KT2.15', 'KT2.16']);
  if (!S.S0) P.push(['S0.11', 'S0.12']); if (!S.S4) P.push(['S4.11', 'S4.12']); if (!S.ES) P.push(['ES.11', 'ES.12']);
  P.push(S.S1 ? ['S1.13', 'S1.14'] : ['S1.21', 'S1.22'], S.S2 ? ['S2.13', 'S2.14'] : ['S2.21', 'S2.22']); if (S.S3) P.push(['S3.13', 'S3.14']);
  P.push(S.SA ? ['SA.13', 'SA.14'] : ['SA.21', 'SA.22']);
  P.push(S.p <= 1.5 ? ['LS1.13', 'LS1.14'] : ['LS1.11', 'LS1.12'], S.p >= 98.5 ? ['LS2.13', 'LS2.14'] : ['LS2.11', 'LS2.12']);
  P.push(S.fl ? ['B1.13', 'B1.14'] : ['B1.11', 'B1.12']);
  const N = nets(P), src = {};
  ['L1', 'L2', 'L3', 'N'].forEach(p => { const r = N.find('SRC.' + p); (src[r] = src[r] || []).push(p); });
  /* short circuits trip the breaker that feeds them */
  for (const r in src) if (src[r].length > 1) {
    if (src[r].includes('N') && S.F2) { S.F2 = false; S.F2t = true; R.msg = [['قصر بين L وN: فصل قاطع التحكم F2', 'L–N short: control MCB F2 tripped']]; }
    else if (S.Q1) { S.Q1 = false; S.Q1t = true; R.msg = [['قصر بين الأطوار: فصل القاطع Q1', 'Phase-to-phase short: MCCB Q1 tripped']]; }
    X.SND.play('pop'); X.SND.play('breaker'); return R;
  }
  const ph = id => { const s = src[N.find(id)]; return s ? s[0] : null; };
  /* loads: coils and lamps */
  const en = {};
  LOADS.forEach(([k, a, b]) => {
    const pa = ph(a), pb = ph(b);
    if (pa && pb && pa !== pb && !S.burnt[k]) {
      if (pa !== 'N' && pb !== 'N') { S.burnt[k] = true; R.msg = [[`${k} احترق: وُصل على 400 V بدل 230 V`, `${k} burnt: fed 400 V instead of 230 V`]]; X.SND.play('pop'); }
      else en[k] = true;
    }
  });
  R.en = en;
  /* contactors (one frame of pick-up delay gives real self-holding and interlock behaviour) */
  KS.forEach(k => {
    const was = S.K[k], now = !!en[k];
    if (was !== now) {
      S.K[k] = now; X.SND.play(now ? 'relay' : 'relayoff');
      if (now && k === 'K1') R.tK1 = R.time;
      if (now && k === 'K3') R.tY = R.time;
      if (!now && k === 'K3') R.Iy = R.M1.I;
      if (now && k === 'K2') { if (S.K.K1 && R.tK1 != null) R.seqT = R.time - R.tK1; if (R.tY != null) { R.ydT = R.time - R.tY; R.tY = null; } }
      if (k === 'K1') { if (now) R.lvOn = S.h; else R.lvOff = S.h; }
    }
  });
  /* timers */
  if (en.KT1) { S.kt.t1 += dt; S.kt.on1 = true; } else { S.kt.t1 = 0; S.kt.on1 = false; }
  if (en.KT2) { S.kt.on2 = true; S.kt.arm2 = true; S.kt.t2 = 0; } else { S.kt.on2 = false; if (S.kt.arm2) { S.kt.t2 += dt; if (S.kt.t2 >= S.t2) S.kt.arm2 = false; } }
  R.lamps = {H1: !!en.H1, H2: !!en.H2, H3: !!en.H3};
  /* motors */
  const c1 = motorConn(N, ph, true), c2 = motorConn(N, ph, false);
  const pM1 = R.M1.mode, pM2 = R.M2.mode;
  const TL1 = (S.car ? 30 : S.load1) / 100 * M1S.Tn, TL2 = S.load2 / 100 * M2S.Tn * Math.pow(S.n2 / NS, 2);
  const I1 = mech(S, 'n1', M1S, c1, TL1, dt), I2 = mech(S, 'n2', M2S, c2, TL2, dt);
  if (S.car) { S.p += S.n1 / NS * 12 * dt; if (S.p >= 100) { S.p = 100; if (S.n1 > 0) S.n1 = 0; } if (S.p <= 0) { S.p = 0; if (S.n1 < 0) S.n1 = 0; } }
  R.M1 = Object.assign(c1, {I: I1}); R.M2 = Object.assign(c2, {I: I2});
  if (c1.mode && !pM1) R.pk1 = 0; if (c1.mode) R.pk1 = Math.max(R.pk1, I1);
  if (c2.mode && !pM2) R.pk2 = 0; if (c2.mode) R.pk2 = Math.max(R.pk2, I2);
  const d1 = (S.n1 - (R.pn1 == null ? S.n1 : R.pn1)) / dt; R.pn1 = S.n1; R.acc1 = (R.acc1 || 0) * 0.9 + d1 * 0.1;
  R.st1 = !!c1.mode && Math.abs(R.acc1) < 4 && Math.abs(S.n1) > 200;
  const d2 = (S.n2 - (R.pn2 == null ? S.n2 : R.pn2)) / dt; R.pn2 = S.n2; R.acc2 = (R.acc2 || 0) * 0.9 + d2 * 0.1;
  R.st2 = !!c2.mode && Math.abs(R.acc2) < 4 && Math.abs(S.n2) > 200;
  /* thermal overload relay: measures whichever motor its outputs feed */
  const f3 = N.find('F3.2'), f3b = N.find('F3.4');
  const m1on = ['U1', 'V1', 'W1', 'U2', 'V2', 'W2'].some(t => [f3, f3b].includes(N.find('M1.' + t))), m2on = ['U', 'V', 'W'].some(t => [f3, f3b].includes(N.find('M2.' + t)));
  const Iol = m1on ? I1 : m2on ? I2 : 0, rr = Iol / S.Iset;
  if (rr > 1.05 && R.ovStart == null && !S.olT) { R.ovStart = R.time; R.th0 = S.th; R.ovR = rr; }
  if (rr < 1.0 && !S.olT) R.ovStart = null;
  if (R.ovStart != null) R.ovR = rr;
  S.th += (Math.min(rr * rr, 9) - S.th) / 40 * dt;
  if (!S.olT && S.th > 1.32) { S.olT = true; X.SND.play('relayoff'); X.SND.play('warn'); if (R.ovStart != null) { R.tripT = R.time - R.ovStart; R.tripI = Iol; R.tripR = R.ovR; R.tripTh0 = R.th0; } R.msg = [['مرحّل الحمل الزائد F3 فصل', 'Overload relay F3 tripped']]; }
  /* tank and float switch */
  S.h = clamp(S.h + (Math.max(0, S.n2) / NS * 6 - S.valve * 0.6) * dt, 0, 100);
  if (S.h <= 25) S.fl = true; if (S.h >= 85) S.fl = false;
  /* sounds */
  X.SND.hum('m1', Math.abs(S.n1) / NS * 0.8 + (c1.mode === 'P' ? 0.6 : 0), 30 + Math.abs(S.n1) / NS * 70);
  X.SND.hum('m2', Math.abs(S.n2) / NS * 0.6 + (c2.mode === 'P' ? 0.5 : 0), 40 + Math.abs(S.n2) / NS * 80);
  return R;
}

function chips(S, R) {
  const c = [];
  c.push(S.Q1 ? {t: ['Q1 مغلق: 400 V على المخارج', 'Q1 closed: 400 V on outputs'], ok: 1} : S.Q1t ? {t: ['Q1 فصل بسبب قصر — صحّح التوصيل ثم أعد تشغيله', 'Q1 tripped on a short — fix the wiring, then close it'], bad: 1} : {t: ['Q1 مفتوح', 'Q1 open']});
  c.push(S.F2 ? {t: ['F2 مغلق: 230 V للتحكم', 'F2 closed: 230 V control'], ok: 1} : S.F2t ? {t: ['F2 فصل بسبب قصر L–N', 'F2 tripped on an L–N short'], bad: 1} : {t: ['F2 مفتوح', 'F2 open']});
  (R.msg || []).forEach(m => c.push({t: m, bad: 1}));
  Object.keys(S.burnt).forEach(k => c.push({t: [`${k} محترق (أعد ضبط اللوحة)`, `${k} burnt (reset the bench)`], bad: 1}));
  if (R.M1 && R.M1.mode === 'D') c.push({t: ['M1 دلتا Δ: 400 V على كل ملف', 'M1 delta Δ: 400 V per winding']});
  if (R.M1 && R.M1.mode === 'Y') c.push({t: ['M1 نجمة Y: 230 V على كل ملف، التيار والعزم ⅓', 'M1 star Y: 230 V per winding, ⅓ current and torque']});
  if (R.M1 && R.M1.mode === 'P') c.push({t: ['M1 فقدان طور! يطنّ ولا يقلع والتيار عالٍ', 'M1 single phasing! It hums, cannot start, high current'], bad: 1});
  if (R.M2 && R.M2.mode === 'P') c.push({t: ['M2 فقدان طور!', 'M2 single phasing!'], bad: 1});
  if (S.olT) c.push({t: S.th > 0.9 ? ['F3 فصل — انتظر حتى يبرد ثم RESET', 'F3 tripped — let it cool, then RESET'] : ['F3 فصل — اضغط RESET', 'F3 tripped — press RESET'], bad: 1});
  if (S.ES) c.push({t: ['زر الطوارئ مضغوط ومقفل — اضغطه لتحريره', 'Emergency stop latched — tap to release'], bad: 1});
  if (S.K.K1 && S.K.K2 && R.M1 && R.M1.mode === 0 && S.Q1) c.push({t: ['K1 وK2 مغلقان معاً!', 'K1 and K2 closed together!'], bad: 1});
  return c;
}

/* ---------------- experiments ---------------- */
const W = s => s.trim().split(/\s+/).map(p => p.split('>'));
const PWR_DOL = W('Q1.2>K1.1 Q1.4>K1.3 Q1.6>K1.5 K1.2>F3.1 K1.4>F3.3 K1.6>F3.5 F3.2>M1.U1 F3.4>M1.V1 F3.6>M1.W1 M1.U1>M1.W2 M1.V1>M1.U2 M1.W1>M1.V2');
const PWR_REV = W('Q1.2>K1.1 Q1.4>K1.3 Q1.6>K1.5 Q1.2>K2.5 Q1.4>K2.3 Q1.6>K2.1 K1.2>F3.1 K1.4>F3.3 K1.6>F3.5 K2.2>F3.1 K2.4>F3.3 K2.6>F3.5 F3.2>M1.U1 F3.4>M1.V1 F3.6>M1.W1 M1.U1>M1.W2 M1.V1>M1.U2 M1.W1>M1.V2');
const PWR_SEQ = PWR_DOL.concat(W('Q1.2>K2.1 Q1.4>K2.3 Q1.6>K2.5 K2.2>M2.U K2.4>M2.V K2.6>M2.W'));
const LATCH = W('L.a>F3.95 F3.96>S0.11 S0.12>S1.13 S1.14>K1.A1 K1.A2>N.a S1.13>K1.13 K1.14>S1.14');
const on = (t, keys) => G.do(t, S => keys.forEach(k => { S[k] = true; S[k + 't'] = false; }), keys.map(k => 'c:' + k), 'breaker');
const PWR_ON = () => on(['أغلق القاطعين Q1 (القدرة) وF2 (التحكم)', 'Close Q1 (power) and F2 (control)'], ['Q1', 'F2']);
const CTRL_ON = () => on(['أغلق قاطع التحكم F2', 'Close the control MCB F2'], ['F2']);
const OFF = () => G.do(['افتح Q1 وF2 بعد انتهاء القياس', 'Open Q1 and F2 when you have finished'], S => { S.Q1 = false; S.F2 = false; }, ['c:Q1', 'c:F2'], 'breaker');
const STEADY = (t, k) => G.wait(t || ['انتظر حتى يستقر المحرك على سرعته', 'Wait until the motor settles at speed'], (S, R) => R[k || 'st1']);
const ONOFF = v => (v ? ['يعمل', 'ON'] : ['مطفأ', 'OFF']);
const steps = (w, extra) => [G.reset()].concat(w.map(([a, b]) => G.w(a, b, jl)), extra);
const ex = (id, t, aim, note, w, extra, more) => Object.assign({id, t, aim, note, w, g: () => steps(w, extra)}, more || {});

const EXPS = [
  ex('e01', ['الأزرار الضاغطة ومصابيح الإشارة', 'Push buttons and pilot lamps'],
    ['التمييز بين التلامس المفتوح طبيعياً NO والمغلق طبيعياً NC.', 'Tell normally-open (NO) from normally-closed (NC) contacts.'],
    ['زر التشغيل S1 تلامسه 13-14 مفتوح طبيعياً: يضيء H1 ما دمت ضاغطاً. زر الإيقاف S0 تلامسه 11-12 مغلق طبيعياً: H2 مضاء ويطفأ عند الضغط.', 'Start button S1 has a NO 13-14 contact: H1 lights only while pressed. Stop button S0 has a NC 11-12 contact: H2 is lit and goes out while pressed.'],
    W('L.a>S1.13 S1.14>H1.X1 H1.X2>N.a L.b>S0.11 S0.12>H2.X1 H2.X2>N.b'),
    [CTRL_ON(), G.rec(['سجّل الحالة والزران متروكان', 'Record with both buttons released']), G.do(['اضغط S1 مع الاستمرار', 'Press and hold S1'], S => { S.S1 = true; }, ['c:S1'], 'btn'), G.rec(['سجّل: H1 يضيء', 'Record: H1 lights']), G.do(['اترك S1 واضغط S0 مع الاستمرار', 'Release S1, press and hold S0'], S => { S.S1 = false; S.S0 = true; }, ['c:S0'], 'btn'), G.rec(['سجّل: H2 انطفأ', 'Record: H2 went out']), G.do(['اترك S0', 'Release S0'], S => { S.S0 = false; }, ['c:S0'], 'btn'), OFF()],
    {cols: [{h: 'S1', v: S => (S.S1 ? ['مضغوط', 'pressed'] : ['حر', 'free'])}, {h: 'H1', v: (S, R) => ONOFF(R.lamps.H1), th: S => ONOFF(S.S1 && S.F2)}, {h: 'S0', v: S => (S.S0 ? ['مضغوط', 'pressed'] : ['حر', 'free'])}, {h: 'H2', v: (S, R) => ONOFF(R.lamps.H2), th: S => ONOFF(!S.S0 && S.F2)}],
     chk: [{t: ['H1 يضيء عند الضغط على S1', 'H1 lights while S1 is pressed'], ok: (S, R) => S.S1 && R.lamps.H1}, {t: ['H2 ينطفئ عند الضغط على S0', 'H2 goes out while S0 is pressed'], ok: (S, R) => S.S0 && S.F2 && !R.lamps.H2}]}),
  ex('e02', ['الكونتاكتر: الملف والتلامسات', 'The contactor: coil and contacts'],
    ['تشغيل ملف الكونتاكتر ومشاهدة تلامساته الرئيسية والمساعدة.', 'Energise a contactor coil and watch its main and auxiliary contacts.'],
    ['S1 يغذّي ملف K1 (A1-A2) مباشرة: يعمل K1 ما دام الزر مضغوطاً (تشغيل نقري). H1 على التلامس NO 13-14 يضيء مع K1، وH2 على NC 21-22 ينطفئ معه.', 'S1 feeds the K1 coil (A1-A2) directly: K1 works only while the button is held (jog). H1 on the NO 13-14 contact lights with K1; H2 on the NC 21-22 contact goes out.'],
    W('L.a>S1.13 S1.14>K1.A1 K1.A2>N.a L.b>K1.13 K1.14>H1.X1 H1.X2>N.b L.c>K1.21 K1.22>H2.X1 H2.X2>N.c'),
    [CTRL_ON(), G.rec(['سجّل وK1 مفتوح', 'Record with K1 released']), G.do(['اضغط S1 مع الاستمرار', 'Press and hold S1'], S => { S.S1 = true; }, ['c:S1'], 'btn'), G.wait(['انتظر سحب K1', 'Wait for K1 to pull in'], S => S.K.K1), G.rec(['سجّل وK1 مُغذّى', 'Record with K1 pulled in']), G.do(['اترك S1', 'Release S1'], S => { S.S1 = false; }, ['c:S1'], 'btn'), OFF()],
    {cols: [{h: 'K1', v: S => ONOFF(S.K.K1)}, {h: 'H1 (NO)', v: (S, R) => ONOFF(R.lamps.H1), th: S => ONOFF(S.K.K1 && S.F2)}, {h: 'H2 (NC)', v: (S, R) => ONOFF(R.lamps.H2), th: S => ONOFF(!S.K.K1 && S.F2)}],
     chk: [{t: ['K1 يُسحب عند الضغط على S1', 'K1 pulls in while S1 is pressed'], ok: S => S.S1 && S.K.K1}, {t: ['K1 يفتح عند ترك S1 (لا يوجد إمساك)', 'K1 drops when S1 is released (no holding)'], ok: (S, R) => !S.S1 && !S.K.K1 && R.time > 1 && S.F2}]}),
  ex('e03', ['دائرة الإمساك الذاتي (تشغيل/إيقاف)', 'Self-holding start/stop circuit'],
    ['بناء دائرة إمساك ذاتي بتلامس K1 13-14 مع زر تشغيل وزر إيقاف.', 'Build a self-holding circuit with K1 13-14, a start and a stop button.'],
    ['التلامس 13-14 على التوازي مع S1 يبقي الملف مغذّى بعد ترك الزر. S0 على التوالي يقطع الدائرة. H1 على 43-44 يبيّن حالة K1. هنا F3 جزء من الدائرة لأن تلامسه 95-96 مغلق.', 'Contact 13-14 in parallel with S1 keeps the coil fed after the button is released. S0 in series breaks the circuit. H1 on 43-44 shows K1. F3 95-96 is in the circuit and is closed.'],
    LATCH.concat(W('L.b>K1.43 K1.44>H1.X1 H1.X2>N.b')),
    [CTRL_ON(), G.press(['اضغط S1 ضغطة قصيرة', 'Tap S1'], 'S1'), G.wait(['K1 يبقى مغذّى بعد ترك الزر', 'K1 stays in after the button is released'], S => S.K.K1 && !S.S1), G.rec(['سجّل: إمساك ذاتي', 'Record: self-holding']), G.press(['اضغط S0', 'Tap S0'], 'S0'), G.wait(['K1 فتح', 'K1 released'], S => !S.K.K1), G.rec(['سجّل بعد الإيقاف', 'Record after stop']), OFF()],
    {cols: [{h: ['آخر زر', 'Last button'], v: (S, R) => (R.lastB || '—')}, {h: 'K1', v: S => ONOFF(S.K.K1)}, {h: 'H1', v: (S, R) => ONOFF(R.lamps.H1), th: S => ONOFF(S.K.K1)}],
     chk: [{t: ['K1 يبقى مغذّى بعد ترك S1', 'K1 stays in after S1 is released'], ok: S => S.K.K1 && !S.S1 && S.F2}, {t: ['S0 يوقف K1', 'S0 drops K1'], ok: (S, R) => R.wasLatched && !S.K.K1 && S.F2}]}),
  ex('e04', ['بادئ التشغيل المباشر DOL لمحرك ثلاثي الطور', 'Direct-on-line (DOL) starter for a 3-phase motor'],
    ['تشغيل M1 مباشرة على الشبكة وقياس تيار البدء والتيار المقنن والسرعة.', 'Start M1 direct on line and measure starting current, rated current and speed.'],
    ['دائرة القدرة: Q1 ← K1 ← F3 ← M1، والمحرك موصول دلتا بثلاث قناطر في صندوق الأطراف (U1-W2، V1-U2، W1-V2). دائرة التحكم دائرة إمساك مع تلامس F3 95-96. تيار البدء المباشر نحو 6 أضعاف المقنن.', 'Power circuit: Q1 → K1 → F3 → M1, with the motor in delta by three links in the terminal box (U1-W2, V1-U2, W1-V2). The control circuit is a holding circuit through F3 95-96. Direct starting current is about six times rated.'],
    PWR_DOL.concat(LATCH),
    [G.set(['اضبط F3 على 9 A والحمل على 100%', 'Set F3 to 9 A and the load to 100 %'], {Iset: 9, load1: 100}, ['c:Iset', 'c:load1']), PWR_ON(), G.press(['اضغط S1 لتشغيل M1', 'Tap S1 to start M1'], 'S1'), STEADY(), G.rec(['سجّل تيار البدء والتيار والسرعة', 'Record starting current, current and speed']), G.press(['اضغط S0 للإيقاف', 'Tap S0 to stop'], 'S0'), OFF()],
    {set: {Iset: 9, load1: 100}, tol: 0.06,
     cols: [{h: ['تيار البدء', 'Starting current'], u: 'A', d: 1, v: (S, R) => R.pk1, th: () => 6.3 * M1S.In, tol: 0.12}, {h: ['تيار التشغيل', 'Running current'], u: 'A', d: 2, v: (S, R) => R.M1.I, th: S => (S.load1 === 100 ? M1S.In : null)},
       {h: ['السرعة', 'Speed'], u: 'rpm', d: 0, v: S => Math.abs(S.n1), th: S => (S.load1 === 100 ? 1450 : null), tol: 0.01}, {h: ['تيار البدء ÷ المقنن', 'Start ÷ rated'], d: 2, v: (S, R) => R.pk1 / M1S.In, th: () => 6.3, tol: 0.12}],
     chk: [{t: ['M1 يدور بسرعته المقننة', 'M1 runs at rated speed'], ok: (S, R) => R.st1 && Math.abs(S.n1) > 1300}, {t: ['S0 يوقف المحرك', 'S0 stops the motor'], ok: (S, R) => R.wasRun1 && !S.K.K1 && R.stopBy === 'S0'}]}),
  ex('e05', ['بادئ DOL مع مصابيح الإشارة', 'DOL starter with pilot lamps'],
    ['إضافة مصابيح: أخضر للتشغيل، أحمر للتوقف، كهرماني لفصل الحماية.', 'Add lamps: green for run, red for stopped, amber for protection trip.'],
    ['H1 على تلامس K1 43-44 (NO)، وH2 على K1 21-22 (NC)، وH3 على تلامس F3 97-98 الذي يغلق عند فصل المرحّل. جرّب زر TEST في F3 لرؤية H3.', 'H1 on K1 43-44 (NO), H2 on K1 21-22 (NC), and H3 on F3 97-98, which closes when the relay trips. Try the F3 TEST button to see H3.'],
    PWR_DOL.concat(LATCH, W('L.b>K1.43 K1.44>H1.X1 H1.X2>N.b L.c>K1.21 K1.22>H2.X1 H2.X2>N.c L.d>F3.97 F3.98>H3.X1 H3.X2>N.d')),
    [PWR_ON(), G.rec(['سجّل: المحرك متوقف', 'Record: motor stopped']), G.press(['اضغط S1', 'Tap S1'], 'S1'), STEADY(), G.rec(['سجّل: المحرك يعمل', 'Record: motor running']), G.do(['اضغط TEST في F3 لمحاكاة فصل الحماية', 'Press TEST on F3 to simulate a trip'], (S, X) => { S.olT = true; S.th = 1.4; }, ['c:act:olt']), G.wait(['انتظر توقف K1', 'Wait for K1 to drop'], S => !S.K.K1), G.rec(['سجّل: فصل الحماية', 'Record: protection trip']), G.do(['اضغط RESET في F3', 'Press RESET on F3'], S => { S.olT = false; S.th = 0.5; }, ['c:act:olr']), OFF()],
    {cols: [{h: 'K1', v: S => ONOFF(S.K.K1)}, {h: ['H1 أخضر', 'H1 green'], v: (S, R) => ONOFF(R.lamps.H1), th: S => ONOFF(S.K.K1)}, {h: ['H2 أحمر', 'H2 red'], v: (S, R) => ONOFF(R.lamps.H2), th: S => ONOFF(!S.K.K1 && S.F2)}, {h: ['H3 كهرماني', 'H3 amber'], v: (S, R) => ONOFF(R.lamps.H3), th: S => ONOFF(S.olT && S.F2)}],
     chk: [{t: ['H1 يضيء والمحرك يعمل', 'H1 lit while running'], ok: (S, R) => R.lamps.H1 && S.K.K1}, {t: ['H2 يضيء والمحرك متوقف', 'H2 lit while stopped'], ok: (S, R) => R.lamps.H2 && !S.K.K1}, {t: ['H3 يضيء عند فصل F3', 'H3 lit on F3 trip'], ok: (S, R) => R.lamps.H3 && S.olT}]}),
  ex('e06', ['حماية الحمل الزائد بالمرحّل الحراري', 'Overload protection with the thermal relay'],
    ['ضبط F3 على تيار المحرك وقياس زمن الفصل عند الحمل الزائد.', 'Set F3 to the motor current and measure the trip time on overload.'],
    ['شغّل M1 بحمل 100% ثم ارفع الحمل إلى 140%. التيار يتجاوز Ir فيسخن المرحّل ويفصل بعد زمن يعتمد على نسبة I/Ir (منحنى عكسي). لا يعيد RESET التشغيل قبل أن يبرد.', 'Run M1 at 100 % load, then raise it to 140 %. The current exceeds Ir, the relay heats and trips after a time that depends on I/Ir (inverse curve). RESET works only after it cools.'],
    PWR_DOL.concat(LATCH, W('L.d>F3.97 F3.98>H3.X1 H3.X2>N.d')),
    [G.set(['اضبط Ir = 8.2 A (تيار لوحة المحرك) والحمل 100%', 'Set Ir = 8.2 A (nameplate current), load 100 %'], {Iset: 8.2, load1: 100}, ['c:Iset']), PWR_ON(), G.press(['شغّل M1 بالزر S1', 'Start M1 with S1'], 'S1'), STEADY(), G.set(['ارفع الحمل إلى 140%', 'Raise the load to 140 %'], {load1: 140}, ['c:load1']), G.wait(['انتظر فصل F3 (H3 يضيء)', 'Wait for F3 to trip (H3 lights)'], S => S.olT), G.rec(['سجّل تيار الفصل وزمنه', 'Record trip current and time']), G.set(['أعد الحمل إلى 50%', 'Bring the load back to 50 %'], {load1: 50}, ['c:load1']), G.wait(['انتظر حتى يبرد المرحّل (الحرارة < 68%)', 'Wait for the relay to cool (heat < 68 %)'], S => S.th < 0.9), G.do(['اضغط RESET', 'Press RESET'], S => { S.olT = false; }, ['c:act:olr']), OFF()],
    {set: {Iset: 8.2, load1: 100}, tol: 0.1,
     cols: [{h: ['تيار الفصل', 'Trip current'], u: 'A', d: 2, v: (S, R) => R.tripI}, {h: 'I / Ir', d: 2, v: (S, R) => R.tripR}, {h: ['زمن الفصل', 'Trip time'], u: 's', d: 1, v: (S, R) => R.tripT, th: (S, R) => (R.tripR ? 40 * Math.log((Math.min(R.tripR * R.tripR, 9) - R.tripTh0) / (Math.min(R.tripR * R.tripR, 9) - 1.32)) : null), tol: 0.15}],
     chk: [{t: ['F3 يفصل عند الحمل الزائد ويتوقف المحرك', 'F3 trips on overload and the motor stops'], ok: S => S.olT && !S.K.K1}, {t: ['إعادة الضبط بعد التبريد', 'Reset after cooling'], ok: (S, R) => R.wasTrip && !S.olT}]}),
  ex('e07', ['التحكم من مكانين', 'Control from two locations'],
    ['تشغيل وإيقاف M1 من موقعين: زرا إيقاف على التوالي وزرا تشغيل على التوازي.', 'Start and stop M1 from two places: stops in series, starts in parallel.'],
    ['S0 وS4 على التوالي (أي منهما يوقف)، وS1 وS2 على التوازي (أي منهما يشغّل)، والتلامس 13-14 يمسك.', 'S0 and S4 in series (either stops), S1 and S2 in parallel (either starts), 13-14 holds.'],
    PWR_DOL.concat(W('L.a>F3.95 F3.96>S0.11 S0.12>S4.11 S4.12>S1.13 S1.14>K1.A1 K1.A2>N.a S1.13>S2.13 S2.14>S1.14 S1.13>K1.13 K1.14>S1.14')),
    [PWR_ON(), G.press(['شغّل من الموقع 1 (S1)', 'Start from location 1 (S1)'], 'S1'), G.wait(['K1 مُغذّى', 'K1 in'], S => S.K.K1), G.rec(['سجّل', 'Record']), G.press(['أوقف من الموقع 2 (S4)', 'Stop from location 2 (S4)'], 'S4'), G.wait(['K1 فتح', 'K1 out'], S => !S.K.K1), G.rec(['سجّل', 'Record']), G.press(['شغّل من الموقع 2 (S2)', 'Start from location 2 (S2)'], 'S2'), G.wait(['K1 مُغذّى', 'K1 in'], S => S.K.K1), G.rec(['سجّل', 'Record']), G.press(['أوقف من الموقع 1 (S0)', 'Stop from location 1 (S0)'], 'S0'), OFF()],
    {cols: [{h: ['آخر زر', 'Last button'], v: (S, R) => R.lastB || '—'}, {h: 'K1', v: S => ONOFF(S.K.K1)}, {h: ['M1', 'M1'], v: S => (Math.abs(S.n1) > 50 ? ['يدور', 'turning'] : ['متوقف', 'stopped'])}],
     chk: [{t: ['S1 يشغّل', 'S1 starts'], ok: (S, R) => R.startBy === 'S1'}, {t: ['S2 يشغّل', 'S2 starts'], ok: (S, R) => R.startBy === 'S2'}, {t: ['S4 يوقف', 'S4 stops'], ok: (S, R) => R.stopBy === 'S4'}, {t: ['S0 يوقف', 'S0 stops'], ok: (S, R) => R.stopBy === 'S0'}], sticky: true}),
  ex('e08', ['التشغيل النقري والتشغيل المستمر بمفتاح اختيار', 'Jog and run with a selector switch'],
    ['استعمال مفتاح الاختيار SA لتعطيل الإمساك الذاتي في وضع التشغيل النقري.', 'Use selector SA to disable self-holding in jog mode.'],
    ['تلامس الإمساك K1 13-14 يمر عبر SA 13-14. في الوضع 0 يبقى مفتوحاً فيعمل المحرك ما دام S1 مضغوطاً (ضبط مواقع، تحريك قصير)، وفي الوضع 1 يمسك ويستمر.', 'The holding contact K1 13-14 goes through SA 13-14. In position 0 it stays open, so the motor runs only while S1 is held (positioning, short moves); in position 1 it holds and keeps running.'],
    PWR_DOL.concat(W('L.a>F3.95 F3.96>S0.11 S0.12>S1.13 S1.14>K1.A1 K1.A2>N.a S1.13>SA.13 SA.14>K1.13 K1.14>S1.14')),
    [PWR_ON(), G.set(['SA على 0 (نقري)', 'SA to 0 (jog)'], {SA: false}, ['c:SA']), G.press(['اضغط S1 ضغطة قصيرة', 'Tap S1'], 'S1', 900), G.wait(['K1 يفتح بعد ترك الزر', 'K1 drops after the button'], S => !S.K.K1 && !S.S1), G.rec(['سجّل: نقري', 'Record: jog']), G.set(['SA على 1 (مستمر)', 'SA to 1 (run)'], {SA: true}, ['c:SA']), G.press(['اضغط S1', 'Tap S1'], 'S1'), G.wait(['K1 يبقى مغذّى', 'K1 stays in'], S => S.K.K1 && !S.S1), G.rec(['سجّل: مستمر', 'Record: run']), G.press(['أوقف بـ S0', 'Stop with S0'], 'S0'), OFF()],
    {cols: [{h: 'SA', v: S => (S.SA ? '1' : '0')}, {h: 'S1', v: S => (S.S1 ? ['مضغوط', 'pressed'] : ['حر', 'free'])}, {h: 'K1', v: S => ONOFF(S.K.K1), th: S => (S.F2 ? ONOFF(S.S1 || (S.SA && S.K.K1)) : null)}],
     chk: [{t: ['تشغيل نقري (SA=0): K1 يعمل مع الضغط فقط', 'Jog (SA=0): K1 only while pressed'], ok: S => !S.SA && S.S1 && S.K.K1}, {t: ['تشغيل مستمر (SA=1): K1 يمسك', 'Run (SA=1): K1 holds'], ok: S => S.SA && !S.S1 && S.K.K1}]}),
  ex('e09', ['عكس الاتجاه بتعشيق كهربائي (إيقاف ثم عكس)', 'Reversing with electrical interlock (stop then reverse)'],
    ['عكس اتجاه دوران M1 بتبديل طورين، ومنع غلق K1 وK2 معاً بالتعشيق.', 'Reverse M1 by swapping two phases and keep K1 and K2 from closing together.'],
    ['K1 (أمامي) يوصل L1-L2-L3، وK2 (عكسي) يبدّل L1 وL3. التلامس NC لكل كونتاكتر على التوالي مع ملف الآخر (تعشيق كهربائي). للعكس يجب الضغط على S0 أولاً.', 'K1 (forward) passes L1-L2-L3; K2 (reverse) swaps L1 and L3. Each contactor has its NC contact in series with the other coil (electrical interlock). To reverse you must press S0 first.'],
    PWR_REV.concat(W('L.a>F3.95 F3.96>S0.11 S0.12>S1.13 S1.14>K2.21 K2.22>K1.A1 K1.A2>N.a S1.13>K1.13 K1.14>S1.14 S0.12>S2.13 S2.14>K1.21 K1.22>K2.A1 K2.A2>N.b S2.13>K2.13 K2.14>S2.14')),
    [PWR_ON(), G.press(['اضغط S1 (أمامي)', 'Tap S1 (forward)'], 'S1'), STEADY(), G.rec(['سجّل الاتجاه والسرعة', 'Record direction and speed']), G.press(['جرّب S2 والمحرك يدور أمامياً: لا يحدث شيء', 'Try S2 while running forward: nothing happens'], 'S2'), G.rec(['سجّل: التعشيق منع K2', 'Record: interlock blocked K2']), G.press(['اضغط S0', 'Tap S0'], 'S0'), G.wait(['انتظر توقف المحرك', 'Wait for the motor to stop'], S => Math.abs(S.n1) < 20), G.press(['اضغط S2 (عكسي)', 'Tap S2 (reverse)'], 'S2'), STEADY(), G.rec(['سجّل الاتجاه العكسي', 'Record reverse direction']), G.press(['أوقف بـ S0', 'Stop with S0'], 'S0'), OFF()],
    {cols: [{h: 'K1', v: S => ONOFF(S.K.K1)}, {h: 'K2', v: S => ONOFF(S.K.K2)}, {h: ['الاتجاه', 'Direction'], v: S => (S.n1 > 50 ? ['أمامي', 'forward'] : S.n1 < -50 ? ['عكسي', 'reverse'] : ['متوقف', 'stopped']), th: S => (S.K.K1 ? ['أمامي', 'forward'] : S.K.K2 ? ['عكسي', 'reverse'] : null)}, {h: ['السرعة', 'Speed'], u: 'rpm', d: 0, v: S => S.n1}],
     chk: [{t: ['يدور أمامياً', 'Runs forward'], ok: (S, R) => R.st1 && S.n1 > 1300}, {t: ['يدور عكسياً', 'Runs in reverse'], ok: (S, R) => R.st1 && S.n1 < -1300}, {t: ['لم يُغلق K1 وK2 معاً أبداً', 'K1 and K2 never closed together'], ok: (S, R) => R.time > 3 && !R.bothK, sticky: false}]}),
  ex('e10', ['عكس مباشر بتعشيق مزدوج (أزرار + كونتاكتر)', 'Direct reversing with double interlock (buttons + contactors)'],
    ['عكس الاتجاه مباشرة دون الضغط على الإيقاف، بتعشيق من الأزرار والكونتاكترات.', 'Reverse directly without pressing stop, with button and contactor interlocks.'],
    ['كل زر تشغيل له تلامس NC (21-22) في دائرة الاتجاه الآخر: الضغط على S2 يفتح دائرة K1 أولاً ثم يغلق K2. لاحظ ارتفاع التيار عند العكس أثناء الدوران (كبح بالعكس).', 'Each start button has a NC contact (21-22) in the other direction: pressing S2 opens K1 first, then closes K2. Note the current surge when reversing at speed (plugging).'],
    PWR_REV.concat(W('L.a>F3.95 F3.96>S0.11 S0.12>S2.21 S2.22>S1.13 S1.14>K2.21 K2.22>K1.A1 K1.A2>N.a S1.13>K1.13 K1.14>S1.14 S0.12>S1.21 S1.22>S2.13 S2.14>K1.21 K1.22>K2.A1 K2.A2>N.b S2.13>K2.13 K2.14>S2.14')),
    [G.set(['اضبط الحمل 30% وF3 على 9 A', 'Set load 30 % and F3 to 9 A'], {load1: 30, Iset: 9}, ['c:load1']), PWR_ON(), G.press(['اضغط S1 (أمامي)', 'Tap S1 (forward)'], 'S1'), STEADY(), G.rec(['سجّل', 'Record']), G.press(['اضغط S2 مباشرة (عكس أثناء الدوران)', 'Tap S2 directly (reverse at speed)'], 'S2'), STEADY(), G.rec(['سجّل الاتجاه وأقصى تيار', 'Record direction and peak current']), G.press(['أوقف بـ S0', 'Stop with S0'], 'S0'), OFF()],
    {set: {load1: 30},
     cols: [{h: ['الاتجاه', 'Direction'], v: S => (S.n1 > 50 ? ['أمامي', 'forward'] : S.n1 < -50 ? ['عكسي', 'reverse'] : ['متوقف', 'stopped'])}, {h: ['السرعة', 'Speed'], u: 'rpm', d: 0, v: S => S.n1}, {h: ['أقصى تيار', 'Peak current'], u: 'A', d: 1, v: (S, R) => R.pk1}],
     chk: [{t: ['عكس مباشر من أمامي إلى عكسي', 'Direct reversal forward → reverse'], ok: (S, R) => R.revDirect}, {t: ['لم يُغلق K1 وK2 معاً', 'K1 and K2 never closed together'], ok: (S, R) => R.time > 3 && !R.bothK, sticky: false}]}),
  ex('e11', ['عكس الاتجاه مع مفاتيح النهاية', 'Reversing with limit switches'],
    ['إيقاف العربة تلقائياً عند نهايتي المشوار بمفتاحي النهاية LS1 وLS2.', 'Stop the carriage automatically at both ends with limit switches LS1 and LS2.'],
    ['تلامس LS2 NC على التوالي مع ملف K1 (أمامي = نحو اليمين)، وLS1 NC مع ملف K2. إذا لم توصل مفتاح النهاية تصطدم العربة بالنهاية ويتعطل المحرك فيفصل F3.', 'LS2 NC is in series with the K1 coil (forward = to the right) and LS1 NC with K2. Without the limit switch the carriage hits the end stop, the motor stalls and F3 trips.'],
    PWR_REV.concat(W('L.a>F3.95 F3.96>S0.11 S0.12>S1.13 S1.14>LS2.11 LS2.12>K2.21 K2.22>K1.A1 K1.A2>N.a S1.13>K1.13 K1.14>S1.14 S0.12>S2.13 S2.14>LS1.11 LS1.12>K1.21 K1.22>K2.A1 K2.A2>N.b S2.13>K2.13 K2.14>S2.14')),
    [PWR_ON(), G.press(['اضغط S1: العربة تتحرك يميناً', 'Tap S1: the carriage moves right'], 'S1'), G.wait(['انتظر وصولها إلى LS2', 'Wait for it to reach LS2'], S => S.p >= 98.5 && !S.K.K1), G.rec(['سجّل: توقف عند LS2', 'Record: stopped at LS2']), G.press(['اضغط S2: تعود يساراً', 'Tap S2: it returns left'], 'S2'), G.wait(['انتظر وصولها إلى LS1', 'Wait for it to reach LS1'], S => S.p <= 1.5 && !S.K.K2), G.rec(['سجّل: توقف عند LS1', 'Record: stopped at LS1']), OFF()],
    {setup: S => { S.car = true; S.p = 50; },
     cols: [{h: ['موضع العربة', 'Carriage position'], u: '%', d: 0, v: S => S.p}, {h: 'LS1', v: S => (S.p <= 1.5 ? ['مُفعّل', 'actuated'] : ['حر', 'free'])}, {h: 'LS2', v: S => (S.p >= 98.5 ? ['مُفعّل', 'actuated'] : ['حر', 'free'])}, {h: ['المحرك', 'Motor'], v: S => (Math.abs(S.n1) > 50 ? ['يدور', 'turning'] : ['متوقف', 'stopped']), th: () => ['متوقف', 'stopped']}],
     chk: [{t: ['توقفت عند LS2 تلقائياً', 'Stopped at LS2 automatically'], ok: S => S.p >= 98.5 && !S.K.K1 && !S.olT}, {t: ['توقفت عند LS1 تلقائياً', 'Stopped at LS1 automatically'], ok: S => S.p <= 1.5 && !S.K.K2 && !S.olT}]}),
  ex('e12', ['التشغيل التتابعي لمحركين (يدوي)', 'Sequential start of two motors (manual)'],
    ['منع تشغيل M2 قبل M1، وإيقاف M2 وحده أو الاثنين معاً.', 'Prevent M2 from starting before M1; stop M2 alone or both together.'],
    ['دائرة K2 تتغذّى عبر تلامس K1 43-44، فلا يعمل S2 إلا بعد تشغيل M1. S4 يوقف M2 فقط، وS0 يوقف الاثنين.', 'The K2 branch is fed through K1 43-44, so S2 works only after M1 runs. S4 stops M2 only; S0 stops both.'],
    PWR_SEQ.concat(LATCH, W('K1.14>K1.43 K1.44>S4.11 S4.12>S2.13 S2.14>K2.A1 K2.A2>N.b S2.13>K2.13 K2.14>S2.14')),
    [PWR_ON(), G.press(['جرّب S2 أولاً: M2 لا يعمل', 'Try S2 first: M2 will not start'], 'S2'), G.rec(['سجّل', 'Record']), G.press(['شغّل M1 بـ S1', 'Start M1 with S1'], 'S1'), STEADY(), G.press(['شغّل M2 بـ S2', 'Start M2 with S2'], 'S2'), G.wait(['M2 يدور', 'M2 turning'], (S, R) => R.st2), G.rec(['سجّل', 'Record']), G.press(['أوقف M2 وحده بـ S4', 'Stop M2 alone with S4'], 'S4'), G.wait(['K2 فتح', 'K2 out'], S => !S.K.K2), G.rec(['سجّل', 'Record']), G.press(['أوقف الكل بـ S0', 'Stop all with S0'], 'S0'), OFF()],
    {cols: [{h: 'M1', v: S => (Math.abs(S.n1) > 50 ? ['يدور', 'turning'] : ['متوقف', 'stopped'])}, {h: 'M2', v: S => (Math.abs(S.n2) > 50 ? ['يدور', 'turning'] : ['متوقف', 'stopped'])}, {h: ['I₁', 'I₁'], u: 'A', d: 2, v: (S, R) => R.M1.I}, {h: ['I₂', 'I₂'], u: 'A', d: 2, v: (S, R) => R.M2.I}],
     chk: [{t: ['M2 لا يعمل قبل M1', 'M2 will not run before M1'], ok: (S, R) => R.s2Blocked}, {t: ['المحركان يعملان معاً', 'Both motors run'], ok: (S, R) => R.st1 && R.st2}, {t: ['S4 يوقف M2 وحده', 'S4 stops M2 alone'], ok: S => S.K.K1 && !S.K.K2 && S.S4}]}),
  ex('e13', ['التشغيل التتابعي الآلي بمؤقت تأخير', 'Automatic sequential start with an on-delay timer'],
    ['تشغيل M2 آلياً بعد زمن محدد من تشغيل M1 باستعمال المؤقت KT1.', 'Start M2 automatically a set time after M1 using timer KT1.'],
    ['ملف KT1 يتغذّى مع K1. بعد انتهاء الزمن يغلق التلامس 15-18 فيغذّي K2. قِس التأخير الفعلي وقارنه بضبط المؤقت.', 'KT1 is fed with K1. When the time runs out, contact 15-18 closes and feeds K2. Measure the actual delay and compare it with the setting.'],
    PWR_SEQ.concat(LATCH, W('K1.14>KT1.A1 KT1.A2>N.b K1.14>KT1.15 KT1.18>K2.A1 K2.A2>N.c')),
    [G.set(['اضبط KT1 على 5 ثوانٍ', 'Set KT1 to 5 s'], {t1: 5}, ['c:t1']), PWR_ON(), G.press(['اضغط S1', 'Tap S1'], 'S1'), G.wait(['انتظر تشغيل M2 آلياً', 'Wait for M2 to start by itself'], S => S.K.K2), G.rec(['سجّل التأخير', 'Record the delay']), G.press(['أوقف بـ S0', 'Stop with S0'], 'S0'), G.set(['غيّر الضبط إلى 8 ثوانٍ', 'Change the setting to 8 s'], {t1: 8}, ['c:t1']), G.press(['اضغط S1', 'Tap S1'], 'S1'), G.wait(['انتظر تشغيل M2', 'Wait for M2'], S => S.K.K2), G.rec(['سجّل التأخير', 'Record the delay']), G.press(['أوقف بـ S0', 'Stop with S0'], 'S0'), OFF()],
    {set: {t1: 5}, tol: 0.03,
     cols: [{h: ['ضبط KT1', 'KT1 setting'], u: 's', d: 1, v: S => S.t1}, {h: ['التأخير المقاس', 'Measured delay'], u: 's', d: 2, v: (S, R) => R.seqT, th: S => S.t1, ta: 0.1}],
     chk: [{t: ['M2 يعمل آلياً بعد التأخير', 'M2 starts by itself after the delay'], ok: S => S.K.K1 && S.K.K2}, {t: ['S0 يوقف المحركين معاً', 'S0 stops both motors'], ok: (S, R) => R.wasBoth && !S.K.K1 && !S.K.K2 && R.stopBy === 'S0'}]}),
  ex('e14', ['بادئ ستار-دلتا آلي', 'Automatic star-delta starter'],
    ['تقليل تيار البدء ببدء المحرك نجمة ثم تحويله دلتا آلياً بمؤقت.', 'Cut the starting current by starting in star, then switching to delta with a timer.'],
    ['K1 رئيسي، K3 نجمة (يقصر W2-U2-V2)، K2 دلتا (يوصل W2-U2-V2 بـ L1-L2-L3). KT1 يبدأ مع K1، وبعد الزمن يفتح 15-16 (يسقط K3) ويغلق 15-18 (يغذّي K2). K2 وK3 معشّقان بتلامساتهما NC. في النجمة: الجهد 230 V والتيار والعزم ثلث الدلتا، لذلك يُبدأ بحمل خفيف.', 'K1 main, K3 star (shorts W2-U2-V2), K2 delta (ties W2-U2-V2 to L1-L2-L3). KT1 starts with K1; after the time 15-16 opens (drops K3) and 15-18 closes (feeds K2). K2 and K3 are interlocked by their NC contacts. In star: 230 V, one third of the delta current and torque, so start with a light load.'],
    W('Q1.2>K1.1 Q1.4>K1.3 Q1.6>K1.5 K1.2>F3.1 K1.4>F3.3 K1.6>F3.5 F3.2>M1.U1 F3.4>M1.V1 F3.6>M1.W1 F3.2>K2.1 F3.4>K2.3 F3.6>K2.5 K2.2>M1.W2 K2.4>M1.U2 K2.6>M1.V2 M1.W2>K3.1 M1.U2>K3.3 M1.V2>K3.5 K3.2>K3.4 K3.4>K3.6').concat(LATCH,
      W('K1.14>KT1.A1 KT1.A2>N.b K1.14>KT1.15 KT1.16>K2.21 K2.22>K3.A1 K3.A2>N.c KT1.18>K3.21 K3.22>K2.A1 K2.A2>N.d')),
    [G.set(['اضبط KT1 على 4 ثوانٍ والحمل 40% وF3 على 9 A', 'Set KT1 to 4 s, load 40 %, F3 9 A'], {t1: 4, load1: 40, Iset: 9}, ['c:t1', 'c:load1']), PWR_ON(), G.press(['اضغط S1: يبدأ نجمة', 'Tap S1: starts in star'], 'S1'), G.wait(['انتظر التحويل إلى دلتا', 'Wait for the change to delta'], S => S.K.K2), STEADY(), G.rec(['سجّل تيارات النجمة والدلتا وزمن التحويل', 'Record star and delta currents and the changeover time']), G.press(['أوقف بـ S0', 'Stop with S0'], 'S0'), OFF()],
    {set: {t1: 4, load1: 40, Iset: 9}, tol: 0.08,
     cols: [{h: ['تيار بدء النجمة', 'Star starting current'], u: 'A', d: 1, v: (S, R) => R.pkY, th: () => 6.3 * M1S.In / 3, tol: 0.15}, {h: ['تيار النجمة قبل التحويل', 'Star current before change'], u: 'A', d: 2, v: (S, R) => R.Iy},
       {h: ['جهد الملف نجمة', 'Winding V in star'], u: 'V', d: 0, v: (S, R) => R.VwY, th: () => 230, tol: 0.02}, {h: ['جهد الملف دلتا', 'Winding V in delta'], u: 'V', d: 0, v: (S, R) => R.M1.Vw, th: () => 400, tol: 0.02}, {h: ['زمن التحويل', 'Changeover time'], u: 's', d: 2, v: (S, R) => R.ydT, th: S => S.t1, ta: 0.1}],
     chk: [{t: ['البدء نجمة (K1+K3)', 'Start in star (K1+K3)'], ok: (S, R) => S.K.K1 && S.K.K3 && R.M1.mode === 'Y'}, {t: ['التحويل إلى دلتا (K1+K2)', 'Change to delta (K1+K2)'], ok: (S, R) => S.K.K1 && S.K.K2 && R.M1.mode === 'D'}, {t: ['K2 وK3 لم يُغلقا معاً', 'K2 and K3 never closed together'], ok: (S, R) => R.time > 3 && !R.both23, sticky: false}]}),
  ex('e15', ['مضخة ماء آلية بمفتاح طوّافة', 'Automatic water pump with a float switch'],
    ['تشغيل المضخة M2 آلياً بين مستويين في الخزان مع حماية ومصابيح.', 'Run pump M2 automatically between two tank levels with protection and lamps.'],
    ['B1 13-14 يغلق عند 25% ويفتح عند 85% (فرق مستويين يمنع التشغيل والإطفاء المتكرر). SA يختار الوضع الآلي، وF3 مضبوط على 3.6 A لتيار المضخة. H1 تعمل المضخة، H3 فصل الحماية.', 'B1 13-14 closes at 25 % and opens at 85 % (the gap prevents rapid cycling). SA selects automatic mode, F3 is set to 3.6 A for the pump. H1 pump running, H3 protection trip.'],
    W('Q1.2>K1.1 Q1.4>K1.3 Q1.6>K1.5 K1.2>F3.1 K1.4>F3.3 K1.6>F3.5 F3.2>M2.U F3.4>M2.V F3.6>M2.W L.a>F3.95 F3.96>S0.11 S0.12>SA.13 SA.14>B1.13 B1.14>K1.A1 K1.A2>N.a L.b>K1.43 K1.44>H1.X1 H1.X2>N.b L.c>F3.97 F3.98>H3.X1 H3.X2>N.c'),
    [G.set(['اضبط F3 على 3.6 A والصمام على 3', 'Set F3 to 3.6 A and the valve to 3'], {Iset: 3.6, valve: 3}, ['c:Iset', 'c:valve']), PWR_ON(), G.set(['SA على 1 (آلي)', 'SA to 1 (auto)'], {SA: true}, ['c:SA']), G.wait(['انتظر حتى تعمل المضخة عند 25%', 'Wait for the pump to start at 25 %'], S => S.K.K1), G.wait(['انتظر حتى تتوقف عند 85%', 'Wait for it to stop at 85 %'], (S, R) => !S.K.K1 && R.lvOff != null), G.rec(['سجّل مستويي التشغيل والإيقاف', 'Record the start and stop levels']), OFF()],
    {setup: S => { S.h = 40; S.Iset = 3.6; S.valve = 3; S.fl = false; }, tol: 0.04,
     cols: [{h: ['مستوى التشغيل', 'Start level'], u: '%', d: 1, v: (S, R) => R.lvOn, th: () => 25, ta: 1}, {h: ['مستوى الإيقاف', 'Stop level'], u: '%', d: 1, v: (S, R) => R.lvOff, th: () => 85, ta: 1}, {h: ['تيار المضخة', 'Pump current'], u: 'A', d: 2, v: (S, R) => R.pumpI}],
     chk: [{t: ['المضخة تعمل آلياً عند المستوى المنخفض', 'Pump starts by itself at low level'], ok: (S, R) => S.K.K1 && S.SA && S.h < 30}, {t: ['المضخة تتوقف آلياً عند الامتلاء', 'Pump stops by itself when full'], ok: (S, R) => !S.K.K1 && S.SA && S.h >= 84 && S.Q1}, {t: ['H1 يضيء أثناء عمل المضخة', 'H1 lit while pumping'], ok: (S, R) => R.lamps.H1 && S.K.K1}]})
];
EXPS.forEach(e => { if (!e.set) e.set = {}; });

/* small observers that the task lists use */
function observe(S, R) {
  if (S.K.K1 && !S.S1 && !S.S2) R.wasLatched = true;
  if (S.K.K1 && R.st1) R.wasRun1 = true;
  if (S.olT) R.wasTrip = true;
  if (S.K.K1 && S.K.K2) { R.bothK = R.bothK || (EXPS_REV.has(R.eid)); R.wasBoth = true; }
  if (S.K.K2 && S.K.K3) R.both23 = true;
  ['S0', 'S1', 'S2', 'S3', 'S4'].forEach(b => { if (S[b] && !R['_' + b]) { R.lastB = b; } R['_' + b] = S[b]; });
  if (S.K.K1 && !R._k1) R.startBy = S.S1 ? 'S1' : S.S2 ? 'S2' : R.startBy;
  if (!S.K.K1 && R._k1) R.stopBy = S.S0 ? 'S0' : S.S4 ? 'S4' : R.stopBy;
  R._k1 = S.K.K1;
  if (S.S2 && !S.K.K1 && !S.K.K2 && S.Q1 && S.F2) R.s2Blocked = true;
  if (R.prevDir > 0 && S.n1 < -1000 && R.everNoStop) R.revDirect = true;
  if (S.n1 > 1000) { R.prevDir = 1; R.everNoStop = true; }
  if (S.S0) R.everNoStop = false;
  if (R.M1 && R.M1.mode === 'Y') { R.pkY = Math.max(R.pkY || 0, R.M1.I); R.VwY = R.M1.Vw; }
  if (S.K.K1 && R.st2) R.pumpI = R.M2.I;
}
const EXPS_REV = new Set(['e09', 'e10', 'e11']);


/* circuit diagram for the report: the control circuit as a ladder between L and N (the 3-phase power circuit is listed) */
function circuit(E, SC) {
  const w = E.w || [], ar = document.documentElement.dataset.lang !== 'en';
  const ctl = w.filter(([a, b]) => !/^(Q1|M1|M2|SRC)\./.test(a) && !/^(Q1|M1|M2|SRC)\./.test(b) && !/^(K[123]|F3)\.[1-6]$/.test(a) && !/^(K[123]|F3)\.[1-6]$/.test(b));
  if (!ctl.length) return null;
  const devs = [...new Set(ctl.flat().map(j => j.split('.')[0]))], el = [];
  const PAIR = [['A1', 'A2', 'coil'], ['X1', 'X2', 'lamp'], ['11', '12', 'nc'], ['13', '14', 'no'], ['21', '22', 'nc'], ['43', '44', 'no'], ['95', '96', 'nc'], ['97', '98', 'no'], ['15', '16', 'nc'], ['15', '18', 'no']];
  const NAME = {S0: ['زر إيقاف', 'stop'], S1: ['زر تشغيل', 'start'], S2: ['زر تشغيل', 'start'], S3: ['زر', 'button'], S4: ['زر إيقاف', 'stop'], ES: ['إيقاف طوارئ', 'E-stop'], SA: ['مفتاح اختيار', 'selector'], F3: ['مرحل حمل زائد', 'overload'], KT1: ['مؤقت تأخير تشغيل', 'on-delay timer'], KT2: ['مؤقت تأخير إطفاء', 'off-delay timer'], LS1: ['مفتاح نهاية', 'limit switch'], LS2: ['مفتاح نهاية', 'limit switch'], B1: ['عوامة', 'float'], H1: ['مصباح', 'lamp'], H2: ['مصباح', 'lamp'], H3: ['مصباح', 'lamp'], K1: ['مشغّل', 'contactor'], K2: ['مشغّل', 'contactor'], K3: ['مشغّل', 'contactor']};
  devs.forEach(d => PAIR.forEach(([a, b, k]) => {
    const A = d + '.' + a, B = d + '.' + b; if (!ctl.flat().includes(A) || !ctl.flat().includes(B)) return;
    const nm = NAME[d] ? NAME[d][ar ? 0 : 1] : '', kind = d[0] === 'K' && k === 'coil' ? 'coil' : k;
    el.push({id: A + B, kind, a: A, b: B, label: d, sub: `${a}-${b} ${k === 'coil' ? (ar ? 'ملف' : 'coil') : k === 'lamp' ? nm : k.toUpperCase()}${k !== 'coil' && k !== 'lamp' && nm ? ' · ' + nm : ''}`});
  }));
  el.push({id: 'LN', kind: 'vac', a: 'L.a', b: 'N.a', label: 'L – N', sub: ar ? 'تغذية التحكم عبر F2' : 'control supply via F2', keep: 1});
  const pw = w.filter(x => !ctl.includes(x));
  return SC.fromWires(ctl, el, [['L.a', 'L.b', 'L.c', 'L.d'], ['N.a', 'N.b', 'N.c', 'N.d', 'N.e', 'N.f']], pw.length ? {notes: [ar ? 'دائرة القدرة (ثلاثية الطور):' : 'Power circuit (three-phase):'].concat(Array.from({length: Math.ceil(pw.length / 6)}, (_, i) => pw.slice(i * 6, i * 6 + 6).map(([a, b]) => `${a} → ${b}`).join('    ')))} : null);
}
window.XLAB.run({ circuit: circuit,
  id: 'motor', vb: [2000, 1380], init, exps: EXPS, jl, sub: 3,
  lims: {Iset: {min: 2, max: 14, step: 0.1}, t1: {min: 0.5, max: 20, step: 0.5}, t2: {min: 0.5, max: 20, step: 0.5}, load1: {min: 0, max: 150, step: 5}, valve: {min: 0, max: 6, step: 0.5}},
  fixed: () => BUS,
  stat, dyn, chips,
  togSnd: k => (k === 'Q1' || k === 'F2' ? 'breaker' : 'tog'),
  onSet: (S, k) => { if (k === 'Q1' && S.Q1) S.Q1t = false; if (k === 'F2' && S.F2) S.F2t = false; },
  onWire: S => (S.Q1 || S.F2 ? ['تحذير: أنت توصّل والقاطع مغلق! في المختبر الحقيقي افصل التغذية أولاً.', 'Warning: you are wiring with a breaker closed! On a real panel switch off first.'] : null),
  act: (k, S) => {
    if (k === 'olr') { if (S.th < 0.9) { S.olT = false; window.XLAB.SND.play('relay'); } else window.XLAB.SND.play('warn'); }
    if (k === 'olt') { S.olT = true; S.th = Math.max(S.th, 1.4); window.XLAB.SND.play('relayoff'); }
    if (k === 'es') { S.ES = !S.ES; window.XLAB.SND.play('btn'); }
  },
  solve: (S, R) => R,
  tick: (S, R, dt, X) => { R = tick(S, R, dt, X); R.eid = X.E.id; observe(S, R); if (R.time > 0.3 && R.msg && R.msg.length && !R.msgT) R.msgT = R.time; if (R.msgT && R.time - R.msgT > 6) { R.msg = []; R.msgT = 0; } return R; },
  onReset: (S, X) => { const R = X.R; if (R) Object.keys(R).forEach(k => delete R[k]); }
});
})();
