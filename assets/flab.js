/* Electrical measurements (fundamentals) lab simulator — University of Wasit.
   The bench is the lab's own kit, laid out as one console: two UNI-T UTP3313TFL-II supplies, two UT801 bench multimeters
   and the department's component board, redrawn clean with every banana jack live.
   Circuits are solved by vlab-engine.js (nodal analysis with real meter shunts, 10 MΩ inputs, fuses and CV/CC supplies).
   Designed by Mohammed Hamzah Khudhur. */
(function () {
'use strict';
const $ = id => document.getElementById(id);
const L = () => (document.documentElement.dataset.lang === 'en' ? 1 : 0);
const bi = (a, e) => `<span lang="ar">${a}</span><span lang="en">${e}</span>`;
const tx = (a, e) => (L() ? e : a);
const VL = window.VLAB;
const XM = window.MHKXM || null;   // the simulator inside an exam (exam/sim.js): every aid is off
const store = {get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }};
const xesc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/* ---------------- console geometry (viewBox 2000 × 1420) ---------------- */
const PS = {1: {x: 30, y: 80}, 2: {x: 380, y: 80}};            // two UTP3313TFL-II, 330 × 520 each
const MG = {M1: {x: 762, y: 80, k: 0.54}, M2: {x: 762, y: 346, k: 0.54}};   // two UT801, drawn in the photo's 1200 × 461 space
const SWG = {x: 1430, y: 80};                                  // stopwatch 540 × 170, live summary below
const BRD = {x: 30, y: 630, w: 1940, h: 760};                  // component board

/* component board: every part of the real Wasit board that the experiments use, tidied into a grid.
   ids keep the photo's columns (A, B, C, D) so the wiring of each experiment stays the same. */
const RV = v => v >= 1e6 ? (v / 1e6) + 'M' : v >= 1e3 ? (v / 1e3) + 'k' : String(v);
const BOARD = [];
(function () {
  const add = (id, kind, val, ex) => BOARD.push(Object.assign({id, kind, val, jc: {A: 'b', B: 'r', C: 'b', D: 'r', P: 'r'}[id[0]]}, ex || {}));
  [100, 100, 220, 500, 1000, 1000, 1000, 1000, 1200, 1200, 1800, 1800, 2000, 2000, 3300, 25000].forEach((v, k) => add('A' + (k + 1), 'res', v));
  [4000, 5000, 6800, 6800, 6800, 6800, 8000, 8000, 10000, 10000, 10000, 12000, 15000, 15000, 18000, 47000, 56000].forEach((v, k) => add('B' + (k + 1), 'res', v, k === 6 || k === 7 ? {blue: 1} : null));
  [['res', 100e3], ['res', 100e3], ['res', 560e3], ['cap', 10e-9], ['cap', 10e-9], ['cap', 22e-9], ['cap', 22e-9], ['cap', 22e-9], ['cap', 100e-9], ['cap', 100e-9], ['cap', 100e-9], ['cap', 220e-9], ['cap', 400e-9], ['cap', 1e-6], ['cap', 1e-6], ['res', 100e3], ['res', 100e3]]
    .forEach(([kind, v], k) => add('C' + (k + 1), kind, v));
  [['cap', 1e-6, 0], ['cap', 2.2e-6, 0], ['cap', 10e-6, 1], ['cap', 32e-6, 1], ['cap', 47e-9, 0], ['dio', 0, 0], ['dio', 0, 0], ['zen', 6.2, 0], ['zen', 9.1, 0], ['res', 33e3, 0], ['res', 33e3, 0]]
    .forEach(([kind, v, pol], k) => add('D' + (k + 1), kind, v, pol ? {pol: 1} : null));
  add('P10', 'pot', 10e3); add('P500', 'pot', 500e3);
  // grid placement: resistors by value, then capacitors by value, then diodes and Zeners, then the two pots
  const byV = (a, b) => a.val - b.val || a.id.localeCompare(b.id, undefined, {numeric: true});
  const res = BOARD.filter(b => b.kind === 'res').sort(byV), caps = BOARD.filter(b => b.kind === 'cap').sort(byV), semi = BOARD.filter(b => b.kind === 'dio' || b.kind === 'zen');
  const COLS = 7, ROWS = 10, cw = (BRD.w - 40) / COLS, rh = 64, x0 = BRD.x + 20, y0 = BRD.y + 84;
  const place = (b, c, r, span) => { const cx = x0 + c * cw, cy = y0 + r * rh, jy = cy + (span ? 70 : 40); Object.assign(b, {cell: [cx, cy, cw, span ? 2 * rh + 40 : rh], a: [cx + 34, jy], b: [cx + cw - 40, jy]}); };
  res.forEach((b, k) => place(b, Math.floor(k / ROWS), k % ROWS));
  caps.forEach((b, k) => { const i = 40 + k; place(b, Math.floor(i / ROWS), i % ROWS); });
  semi.forEach((b, k) => { const i = 57 + k; place(b, Math.floor(i / ROWS), i % ROWS); });
  place(BMAP0('P10'), 6, 1, 1); place(BMAP0('P500'), 6, 4, 1);
  function BMAP0(id) { return BOARD.find(b => b.id === id); }
  BOARD.forEach(b => { if (b.kind === 'pot') b.knob = [b.cell[0] + b.cell[2] / 2, b.cell[1] + 116]; });
})();
const BMAP = Object.fromEntries(BOARD.map(b => [b.id, b]));
// every real resistor is a little off its colour code (±2 %), the same on every visit
const dev = id => { let h = 7; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) % 9973; return 1 + ((h % 41) - 20) / 1000; };
const valueOf = b => (b.kind === 'res' ? b.val * dev(b.id) : b.val);

/* UT801 dial: dot positions read off the photo (photo pixels) */
const D801 = {ohm200: [1010, 121], ohm2k: [983, 120], ohm20k: [956, 124], ohm200k: [929, 131], ohm2M: [903, 143], ohm20M: [881, 161], dio: [848, 206], hz: [839, 231],
  dca200u: [835, 283], dca2m: [841, 308], dca20m: [853, 330], dca200m: [869, 348], dca10: [887, 366], aca10: [911, 376], aca200m: [935, 384], aca20m: [961, 386], aca2m: [987, 383],
  cap20n: [1013, 375], cap2u: [1036, 364], cap200u: [1057, 348], acv2: [1077, 329], acv20: [1092, 306], acv200: [1100, 282], acv750: [1106, 256],
  dcv1000: [1106, 231], dcv200: [1100, 202], dcv20: [1092, 178], dcv2: [1078, 161], dcv200m: [1058, 143]};
const K801 = [977, 258];
const DORDER = Object.keys(D801).sort((a, b) => { const f = p => { const t = Math.atan2(p[0] - K801[0], -(p[1] - K801[1])); return t < -2.3 ? t + 2 * Math.PI : t; }; return f(D801[a]) - f(D801[b]); });
const DSHORT = id => id === 'dio' ? '→|' : id === 'hz' ? 'Hz' : id.replace(/^ohm|^dcv|^dca|^acv|^aca|^cap/, '').replace('u', 'µ');
const DNAME = id => { const d = VL.DIALS[id]; return `${DSHORT(id)} ${({ohm: 'Ω', dcv: 'V⎓', dca: 'A⎓', acv: 'V~', aca: 'A~', cap: 'F', dio: '', hz: ''})[d.m]}`.trim(); };

/* ---------------- jacks ---------------- */
const MJ = [['A', 433], ['mA', 528], ['COM', 627], ['V', 724]];
function jacks() {
  const J = [];
  [1, 2].forEach(n => { const o = PS[n]; [['+', 66, 'r'], ['-', 158, 'b'], ['G', 250, 'g']].forEach(([t, x, c]) => J.push({id: `S${n}${t}`, x: o.x + x, y: o.y + 438, c, r: 18, ring: 1})); });
  ['M1', 'M2'].forEach(m => { const g = MG[m]; MJ.forEach(([k, x]) => J.push({id: `${m}.${k}`, x: g.x + x * g.k, y: g.y + 407 * g.k, c: k === 'COM' ? 'b' : 'r', r: 15, sock: 1})); });
  BOARD.forEach(b => { J.push({id: b.id + '.a', x: b.a[0], y: b.a[1], c: b.pol ? 'b' : b.jc, r: 16, b: b.id}); J.push({id: b.id + '.b', x: b.b[0], y: b.b[1], c: b.pol ? 'r' : b.jc, r: 16, b: b.id}); });
  return J;
}
const J = jacks(), JX = Object.fromEntries(J.map(j => [j.id, j]));
// jack -> engine terminal
const TERM = id => {
  const s = /^S([12])([+\-G])$/.exec(id); if (s) return s[2] === 'G' ? ['G' + s[1], 0] : ['S' + s[1], s[2] === '+' ? 0 : 1];
  const m = /^M([12])\.(A|mA|COM|V)$/.exec(id); if (m) return ['M' + m[1], {A: 0, mA: 1, COM: 2, V: 3}[m[2]]];
  const [b, e] = id.split('.'), B = BMAP[b];
  if (B && B.pol) return [b, e === 'b' ? 0 : 1];   // electrolytic: right (red) jack is +
  return [b, e === 'a' ? 0 : 1];
};
const MN = k => (k === 'M1' ? 'UT801 ①' : 'UT801 ②');
const jlab = id => {
  const s = /^S([12])([+\-G])$/.exec(id); if (s) return `${tx('المجهز', 'Supply')} ${s[1]} ${s[2] === 'G' ? 'GND' : s[2] === '+' ? '+' : '−'}`;
  const m = /^M([12])\.(A|mA|COM|V)$/.exec(id); if (m) return `${MN('M' + m[1])} ${{A: '10A', mA: 'mA', COM: 'COM', V: 'VΩ'}[m[2]]}`;
  const [b, e] = id.split('.'), B = BMAP[b]; if (!B) return id;
  const v = B.kind === 'res' ? RV(B.val) + 'Ω' : B.kind === 'cap' ? fmtC(B.val) : B.kind === 'pot' ? '0–' + RV(B.val) + 'Ω' : B.kind === 'dio' ? tx('دايود', 'Diode') : 'Zener ' + B.val + 'V';
  return `${v} [${b}] ${B.pol ? (e === 'b' ? '+' : '−') : (e === 'a' ? tx('يسار', 'L') : tx('يمين', 'R'))}`;
};
const fmtC = v => v >= 1e-6 ? +(v * 1e6).toPrecision(3) + 'µF' : +(v * 1e9).toPrecision(3) + 'nF';

/* ---------------- state ---------------- */
const init = () => ({pwr1: 0, out1: 0, pwr2: 0, out2: 0, V1: 0, I1: 0.5, V2: 0, I2: 0.5, M1: 'dcv20', M2: 'dcv20', f1: 0, f2: 0, P10: 50, P500: 50, sw: {run: 0, t: 0, v0: 0}});
const on = n => !!(S['pwr' + n] && S['out' + n]), anyOn = () => on(1) || on(2), anyPwr = () => !!(S.pwr1 || S.pwr2);
let S = init(), E, cords = [], pick = null, selCord = -1, rows = [], RES = null, dirty = true, TS = {}, viewK = 1, lastT = 0, sigPrev = '';

/* ---------------- circuit ---------------- */
function buildCirc(ideal) {
  const used = new Set(); cords.forEach(c => c.forEach(id => used.add(TERM(id)[0])));
  const comps = [], wires = [];
  if (!ideal) {
    if (on(1) && used.has('S1')) comps.push({id: 'S1', type: 'supply', val: S.V1, ilim: S.I1});
    if (on(2) && used.has('S2')) comps.push({id: 'S2', type: 'supply', val: S.V2, ilim: S.I2});
  }
  if (!ideal) { if (used.has('M1')) comps.push({id: 'M1', type: 'dmm', val: S.M1, fuse: S.f1}); if (used.has('M2')) comps.push({id: 'M2', type: 'dmm', val: S.M2, fuse: S.f2}); }
  BOARD.forEach(b => {
    if (!used.has(b.id)) return;
    if (b.kind === 'res') comps.push({id: b.id, type: 'resistor', val: ideal ? b.val : valueOf(b)});
    else if (b.kind === 'pot') comps.push({id: b.id, type: 'pot', val: b.val, pos: Math.max(0.05, S[b.id])});
    else if (b.kind === 'cap' && !ideal) comps.push({id: b.id, type: 'cap', val: b.val});
    else if (b.kind === 'dio' && !ideal) comps.push({id: b.id, type: 'diode'});
    else if (b.kind === 'zen' && !ideal) comps.push({id: b.id, type: 'zener', val: b.val});
  });
  comps.push({id: 'G1', type: 'node'}, {id: 'G2', type: 'node'});
  // every source and meter sits a gigaohm from the bench earth, so separate loops never float numerically
  comps.push({id: 'E0', type: 'node'});
  ['S1', 'S2', 'M1', 'M2'].forEach(k => { if (comps.some(c => c.id === k)) { comps.push({id: 'lk' + k, type: 'resistor', val: 1e9}); wires.push({a: {c: 'lk' + k, t: 0}, b: {c: k, t: k[0] === 'S' ? 1 : 2}}, {a: {c: 'lk' + k, t: 1}, b: {c: 'E0', t: 0}}); } });
  cords.forEach(([a, b]) => { const A = TERM(a), B = TERM(b); wires.push({a: {c: A[0], t: A[1]}, b: {c: B[0], t: B[1]}}); });
  return {comps, wires};
}
const hasCap = () => cords.some(c => c.some(id => { const B = BMAP[id.split('.')[0]]; return B && B.kind === 'cap'; }));
function solveNow(dt) {
  const circ = buildCirc(false);
  if (hasCap()) { RES = VL.tran(circ, TS, Math.max(dt, 0.002), 0.004, 200); }
  else { const sig = JSON.stringify(circ); if (sig !== sigPrev || dirty) { RES = VL.solve(circ); sigPrev = sig; } }
  dirty = false;
  // a blown mA fuse stays blown until it is replaced
  if (RES) RES.warn.forEach(w => { if (w.kind === 'fuse') { const k = w.id === 'M1' ? 'f1' : 'f2'; if (!S[k]) { S[k] = 1; snd('fuse'); dirty = true; } } });
}
/* equivalent resistance between two jacks, from the nominal resistor values (sources and meters out of the circuit) */
function eqR(ja, jb) {
  const circ = buildCirc(true); const A = TERM(ja), B = TERM(jb);
  circ.comps.push({id: 'TT', type: 'supply', val: 1, ilim: 100});
  circ.wires.push({a: {c: 'TT', t: 0}, b: {c: A[0], t: A[1]}}, {a: {c: 'TT', t: 1}, b: {c: B[0], t: B[1]}});
  const r = VL.solve(circ), i = -r.cur.TT; return i > 1e-12 ? 1 / i : Infinity;
}
const meter = k => (RES && RES.dmm[k]) || null;
const supV = k => (RES && RES.vd[k] !== undefined ? RES.vd[k] : null), supI = k => (RES && RES.cur[k] !== undefined ? -RES.cur[k] : null);
const cvcc = k => !!(RES && RES.cc[k]);

/* ---------------- nets (for the wiring checklist) ---------------- */
function nets() { const p = {}, f = k => (p[k] === undefined ? (p[k] = k) : p[k] === k ? k : (p[k] = f(p[k]))); cords.forEach(([a, b]) => { p[f(a)] = f(b); }); return f; }

/* ---------------- experiments ---------------- */
// board parts used by the experiments
const R1 = 'A6', R1b = 'A7', R2 = 'A13', R3 = 'A15', R4 = 'B1', R5 = 'B2', R10 = 'B9', R220 = 'A3', R18 = 'A11', R100k = 'C1', C32 = 'D4';
const NOM = id => BMAP[id].val;
const par = (a, b) => a * b / (a + b);
const col = (k, ar, en, u, src) => ({k, ar, en, u, src});
const mcol = (k, ar, en, u) => col(k, ar, en, u, 'meter');
const EXPS = [];
const X = (id, t, n, w, set, cols, th, opt) => EXPS.push(Object.assign({id, t, n, w, set, cols, th}, opt || {}));
// 1 — instruments
X('e01a', ['1-أ قياس الجهد بالفولتميتر', '1a Measuring voltage'], ['صِل مخرج CH1 بالملتيميتر UT801 ② على تدريج 20V⎓ (المجس الأحمر في VΩ والأسود في COM). شغّل المجهز واضغط OUTPUT، ثم غيّر جهد CH1 (2، 4، 6، 8، 10V) وسجّل قراءة الملتيميتر مقابل قراءة شاشة المجهز.', 'Connect CH1 to the UT801 ② on the 20 V⎓ range (red lead in VΩ, black in COM). Switch the supply on and press OUTPUT, then set CH1 to 2, 4, 6, 8, 10 V and record the meter against the supply display.'],
  [['S1+', 'M2.V'], ['S1-', 'M2.COM']], {M2: 'dcv20', V1: 2, I1: 0.5}, [col('V1', 'جهد المجهز', 'Supply set', 'V', 'V1'), mcol('M2', 'قراءة الفولتميتر', 'Voltmeter', 'V')], c => ({M2: c.V1}));
X('e01b', ['1-ب قياس المقاومة بالأوميتر', '1b Measuring resistance'], ['صِل الملتيميتر UT801 ② على طرفي المقاومة 1kΩ [A6] من لوحة القطع، والدائرة غير موصولة بأي مصدر. اختر تدريج 2k Ω. انقل المجسين إلى مقاومات أخرى وقارن القراءة بقيمة الترميز اللوني.', 'Put the UT801 ② across the 1 kΩ resistor [A6] on the component board, with no source connected. Use the 2k Ω range. Move the leads to other resistors and compare with the colour code.'],
  [['M2.V', R1 + '.a'], ['M2.COM', R1 + '.b']], {M2: 'ohm2k'}, [mcol('M2', 'المقاومة المقاسة', 'Measured R', 'kΩ')], () => ({M2: eqR('M2.V', 'M2.COM')}), {rmeas: 'M2'});
X('e01c', ['1-ج قياس التيار بالأميتر', '1c Measuring current'], ['الأميتر يُربط على التوالي: من CH1+ إلى مقبس mA في UT801 ①، ومن COM إلى المقاومة 1kΩ، ومن طرفها الآخر إلى CH1−. اختر تدريج 20mA⎓. لا تضع المجس في mA وأنت تقيس جهداً: هذا قصر يحرق المصهر.', 'The ammeter goes in series: CH1+ to the UT801 ① mA jack, COM to the 1 kΩ resistor, its other end to CH1−. Use 20 mA⎓. Never leave the lead in mA while measuring voltage: it is a short that blows the fuse.'],
  [['S1+', 'M1.mA'], ['M1.COM', R1 + '.a'], [R1 + '.b', 'S1-']], {M1: 'dca20m', V1: 2, I1: 0.5}, [col('V1', 'جهد المجهز', 'Supply', 'V', 'V1'), mcol('M1', 'التيار', 'Current', 'mA')], c => ({M1: c.V1 / NOM(R1)}));
// 2 — resistors
X('e02a', ['2-أ الترميز اللوني وقياس مقاومة', '2a Colour code and one resistor'], ['اقرأ ألوان المقاومة 3.3kΩ [A15] على اللوحة، ثم قسها بالأوميتر على تدريج 20k. يمكنك نقل المجسين لأي مقاومة أخرى: العمود النظري يتبع المقاومة الموصولة.', 'Read the bands of the 3.3 kΩ resistor [A15], then measure it on the 20k range. Move the leads to any other resistor: the theory column follows what is connected.'],
  [['M2.V', R3 + '.a'], ['M2.COM', R3 + '.b']], {M2: 'ohm20k'}, [mcol('M2', 'المقاومة', 'Resistance', 'kΩ')], () => ({M2: eqR('M2.V', 'M2.COM')}), {rmeas: 'M2'});
X('e02b', ['2-ب ربط التوالي', '2b Series connection'], ['صِل 1kΩ و2kΩ و3.3kΩ على التوالي بسلكين، وقس المقاومة الكلية بين الطرفين البعيدين. R = R1 + R2 + R3.', 'Join 1 kΩ, 2 kΩ and 3.3 kΩ in series with two cords and measure across the far ends. R = R1 + R2 + R3.'],
  [[R1 + '.b', R2 + '.a'], [R2 + '.b', R3 + '.a'], ['M2.V', R1 + '.a'], ['M2.COM', R3 + '.b']], {M2: 'ohm20k'}, [mcol('M2', 'المقاومة الكلية', 'Total R', 'kΩ')], () => ({M2: eqR('M2.V', 'M2.COM')}), {rmeas: 'M2'});
X('e02c', ['2-ج ربط التوازي', '2c Parallel connection'], ['صِل الأطراف اليسرى للمقاومات الثلاث معاً واليمنى معاً، وقس بين الجهتين. 1/R = 1/R1 + 1/R2 + 1/R3.', 'Join the three left ends together and the three right ends together, and measure between them. 1/R = 1/R1 + 1/R2 + 1/R3.'],
  [[R1 + '.a', R2 + '.a'], [R2 + '.a', R3 + '.a'], [R1 + '.b', R2 + '.b'], [R2 + '.b', R3 + '.b'], ['M2.V', R1 + '.a'], ['M2.COM', R1 + '.b']], {M2: 'ohm2k'}, [mcol('M2', 'المقاومة المكافئة', 'Equivalent R', 'kΩ')], () => ({M2: eqR('M2.V', 'M2.COM')}), {rmeas: 'M2'});
X('e02d', ['2-د الربط المختلط', '2d Series–parallel'], ['1kΩ على التوالي مع (2kΩ ∥ 3.3kΩ). R = R1 + R2·R3/(R2 + R3).', '1 kΩ in series with (2 kΩ ∥ 3.3 kΩ). R = R1 + R2·R3/(R2 + R3).'],
  [[R1 + '.b', R2 + '.a'], [R1 + '.b', R3 + '.a'], [R2 + '.b', R3 + '.b'], ['M2.V', R1 + '.a'], ['M2.COM', R2 + '.b']], {M2: 'ohm20k'}, [mcol('M2', 'المقاومة المكافئة', 'Equivalent R', 'kΩ')], () => ({M2: eqR('M2.V', 'M2.COM')}), {rmeas: 'M2'});
// 3 — Ohm
X('e03', ['3 قانون أوم', "3 Ohm's law"], ['المجهز CH1 ← أميتر UT801 ① (20mA⎓) ← المقاومة 1kΩ ← CH1−، والفولتميتر UT801 ② على طرفي المقاومة. غيّر الجهد من 0 إلى 10V بخطوة 2V وسجّل V وI، ثم ارسم V مقابل I: الميل = R.', 'CH1 → UT801 ① ammeter (20 mA⎓) → 1 kΩ → CH1−, with the UT801 ② across the resistor. Step the voltage 0–10 V in 2 V steps, record V and I and plot V against I: the slope is R.'],
  [['S1+', 'M1.mA'], ['M1.COM', R1 + '.a'], [R1 + '.b', 'S1-'], ['M2.V', R1 + '.a'], ['M2.COM', R1 + '.b']], {M1: 'dca20m', M2: 'dcv20', V1: 2, I1: 0.5},
  [mcol('M2', 'الجهد V', 'Voltage V', 'V'), mcol('M1', 'التيار I', 'Current I', 'mA'), col('R', 'R = V/I', 'R = V/I', 'kΩ', c => c.M2 / c.M1)], c => ({M1: c.M2 / NOM(R1), R: NOM(R1)}));
// 4 — mesh
const mesh = (V1, V2) => { const a = NOM(R1), b = NOM(R2), d = NOM(R3), vn = (V1 / a + V2 / b) / (1 / a + 1 / b + 1 / d); return {vn, i1: (V1 - vn) / a, i2: (V2 - vn) / b}; };
X('e04', ['4 تحليل العُرى', '4 Mesh analysis'], ['مصدران: CH1 = 10V عبر R1 = 1kΩ، وCH2 = 5V عبر R2 = 2kΩ، والمقاومة المشتركة R3 = 3.3kΩ. الأميتر يقيس تيار العروة الأولى، والفولتميتر جهد R3 = R3(I1 + I2). اكتب معادلتي العروتين وحلّهما ثم قارن.', 'Two sources: CH1 = 10 V through R1 = 1 kΩ and CH2 = 5 V through R2 = 2 kΩ, sharing R3 = 3.3 kΩ. The ammeter reads mesh current I1 and the voltmeter V(R3) = R3(I1 + I2). Write and solve the two mesh equations, then compare.'],
  [['S1+', 'M1.mA'], ['M1.COM', R1 + '.a'], [R1 + '.b', R3 + '.a'], [R3 + '.a', R2 + '.a'], [R2 + '.b', 'S2+'], [R3 + '.b', 'S1-'], ['S2-', 'S1-'], ['M2.V', R3 + '.a'], ['M2.COM', R3 + '.b']],
  {M1: 'dca20m', M2: 'dcv20', V1: 10, I1: 0.5, V2: 5, I2: 0.5},
  [col('V1', 'E1', 'E1', 'V', 'V1'), col('V2', 'E2', 'E2', 'V', 'V2'), mcol('M1', 'تيار العروة I1', 'Mesh current I1', 'mA'), mcol('M2', 'جهد R3', 'V(R3)', 'V')], c => { const m = mesh(c.V1, c.V2); return {M1: m.i1, M2: m.vn}; });
// 5 — Kirchhoff
const kir = V => { const rp = par(NOM(R2), NOM(R3)), it = V / (NOM(R1) + rp); return {it, v1: it * NOM(R1), v2: it * rp, i2: it * rp / NOM(R2), i3: it * rp / NOM(R3)}; };
X('e05a', ['5-أ قانون كيرشوف للجهد', "5a Kirchhoff's voltage law"], ['R1 = 1kΩ على التوالي مع (R2 = 2kΩ ∥ R3 = 3.3kΩ) على CH1 = 12V. UT801 ② يقيس جهد R1 وUT801 ① (على 20V⎓) يقيس جهد R2. مجموع الجهدين = جهد المصدر.', 'R1 = 1 kΩ in series with (R2 = 2 kΩ ∥ R3 = 3.3 kΩ) on CH1 = 12 V. The UT801 ② reads V(R1) and the UT801 ① (20 V⎓) reads V(R2). The two drops add up to the source.'],
  [['S1+', R1 + '.a'], [R1 + '.b', R2 + '.a'], [R1 + '.b', R3 + '.a'], [R2 + '.b', 'S1-'], [R3 + '.b', 'S1-'], ['M2.V', R1 + '.a'], ['M2.COM', R1 + '.b'], ['M1.V', R2 + '.a'], ['M1.COM', R2 + '.b']],
  {M1: 'dcv20', M2: 'dcv20', V1: 12, I1: 0.5}, [col('V1', 'E', 'E', 'V', 'V1'), mcol('M2', 'V(R1)', 'V(R1)', 'V'), mcol('M1', 'V(R2)', 'V(R2)', 'V'), col('sum', 'V(R1)+V(R2)', 'V(R1)+V(R2)', 'V', c => c.M1 + c.M2)],
  c => { const k = kir(c.V1); return {M2: k.v1, M1: k.v2, sum: c.V1}; });
X('e05b', ['5-ب قانون كيرشوف للتيار', "5b Kirchhoff's current law"], ['UT801 ① (20mA⎓) يقيس التيار الكلي I، وUT801 ② (20mA⎓) يقيس تيار فرع R2. تيار R3 = I − I2. مجموع تياري الفرعين = التيار الداخل للعقدة.', 'The UT801 ① (20 mA⎓) reads the total current I and the UT801 ② (20 mA⎓) the R2 branch. I3 = I − I2: the branch currents add up to the current entering the node.'],
  [['S1+', 'M1.mA'], ['M1.COM', R1 + '.a'], [R1 + '.b', 'M2.mA'], ['M2.COM', R2 + '.a'], [R1 + '.b', R3 + '.a'], [R2 + '.b', 'S1-'], [R3 + '.b', 'S1-']],
  {M1: 'dca20m', M2: 'dca20m', V1: 12, I1: 0.5}, [col('V1', 'E', 'E', 'V', 'V1'), mcol('M1', 'التيار الكلي I', 'Total I', 'mA'), mcol('M2', 'تيار R2', 'I(R2)', 'mA'), col('i3', 'I(R3) = I − I2', 'I(R3) = I − I2', 'mA', c => c.M1 - c.M2)],
  c => { const k = kir(c.V1); return {M1: k.it, M2: k.i2, i3: k.i3}; });
// 6, 7 — Norton and Thevenin (network: E → 5 kΩ → A, 10 kΩ from A to common)
const RN = () => par(NOM(R5), NOM(R10)), VTH = V => V * NOM(R10) / (NOM(R5) + NOM(R10));
const NET = [['S1+', R5 + '.a'], [R5 + '.b', R10 + '.a'], [R10 + '.b', 'S1-']];
X('e06a', ['6-أ نورتن: تيار القصر IN', "6a Norton: short-circuit current"], ['الشبكة: CH1 = 10V ثم 5kΩ إلى العقدة A، و10kΩ من A إلى الأرضي. قصّر الطرفين A وB بالأميتر (20mA⎓): IN = E/R1.', 'Network: CH1 = 10 V, 5 kΩ to node A, 10 kΩ from A to common. Short A–B through the ammeter (20 mA⎓): IN = E/R1.'],
  NET.concat([[R5 + '.b', 'M1.mA'], ['M1.COM', 'S1-']]), {M1: 'dca20m', V1: 10, I1: 0.5}, [col('V1', 'E', 'E', 'V', 'V1'), mcol('M1', 'IN', 'IN', 'mA')], c => ({M1: c.V1 / NOM(R5)}));
X('e06b', ['6-ب نورتن: المقاومة RN', '6b Norton: resistance RN'], ['ارفع المصدر وضع مكانه سلكاً (قصر)، وقس المقاومة بين A وB بالأوميتر: RN = R1 ∥ R2.', 'Remove the source and put a cord in its place (short), then measure between A and B: RN = R1 ∥ R2.'],
  [[R5 + '.a', R10 + '.b'], [R5 + '.b', R10 + '.a'], ['M2.V', R5 + '.b'], ['M2.COM', R10 + '.b']], {M2: 'ohm20k'}, [mcol('M2', 'RN', 'RN', 'kΩ')], () => ({M2: eqR('M2.V', 'M2.COM')}), {rmeas: 'M2'});
X('e06c', ['6-ج نورتن: تيار الحمل', '6c Norton: load current'], ['صِل الحمل RL = 3.3kΩ بين A وB والأميتر على التوالي معه. IL = IN·RN/(RN + RL).', 'Connect RL = 3.3 kΩ between A and B with the ammeter in series. IL = IN·RN/(RN + RL).'],
  NET.concat([[R5 + '.b', 'M1.mA'], ['M1.COM', R3 + '.a'], [R3 + '.b', 'S1-']]), {M1: 'dca20m', V1: 10, I1: 0.5}, [col('V1', 'E', 'E', 'V', 'V1'), mcol('M1', 'IL', 'IL', 'mA')],
  c => ({M1: (c.V1 / NOM(R5)) * RN() / (RN() + NOM(R3))}));
X('e07a', ['7-أ ثيفنن: جهد الدائرة المفتوحة', '7a Thevenin: open-circuit voltage'], ['نفس الشبكة، وقس الجهد بين A وB دون حمل: Vth = E·R2/(R1 + R2).', 'Same network; measure A–B with no load: Vth = E·R2/(R1 + R2).'],
  NET.concat([['M2.V', R5 + '.b'], ['M2.COM', R10 + '.b']]), {M2: 'dcv20', V1: 10, I1: 0.5}, [col('V1', 'E', 'E', 'V', 'V1'), mcol('M2', 'Vth', 'Vth', 'V')], c => ({M2: VTH(c.V1)}));
X('e07b', ['7-ب ثيفنن: المقاومة Rth', '7b Thevenin: resistance Rth'], ['كما في 6-ب: المصدر مستبدل بقصر، وRth بين A وB.', 'As in 6b: the source replaced by a short, Rth across A–B.'],
  [[R5 + '.a', R10 + '.b'], [R5 + '.b', R10 + '.a'], ['M2.V', R5 + '.b'], ['M2.COM', R10 + '.b']], {M2: 'ohm20k'}, [mcol('M2', 'Rth', 'Rth', 'kΩ')], () => ({M2: eqR('M2.V', 'M2.COM')}), {rmeas: 'M2'});
X('e07c', ['7-ج نقل القدرة القصوى', '7c Maximum power transfer'], ['الحمل هو المقاومة المتغيرة 0–10kΩ. غيّر مقبضها (اسحب أو ▲▼) وسجّل VL وIL عند عدة مواضع. P = VL·IL تكون أكبر ما يمكن عندما RL = Rth ≈ 3.33kΩ، وPmax = Vth²/(4Rth).', 'The load is the 0–10 kΩ pot. Turn it (drag or ▲▼) and record VL and IL at several settings. P = VL·IL peaks when RL = Rth ≈ 3.33 kΩ, with Pmax = Vth²/(4Rth).'],
  NET.concat([[R5 + '.b', 'M1.mA'], ['M1.COM', 'P10.a'], ['P10.b', 'S1-'], ['M2.V', 'P10.a'], ['M2.COM', 'P10.b']]), {M1: 'dca20m', M2: 'dcv20', V1: 10, I1: 0.5},
  [mcol('M2', 'VL', 'VL', 'V'), mcol('M1', 'IL', 'IL', 'mA'), col('RL', 'RL = VL/IL', 'RL = VL/IL', 'kΩ', c => c.M2 / c.M1), col('P', 'P = VL·IL', 'P = VL·IL', 'mW', c => c.M2 * c.M1)],
  c => { const rl = c.M2 / c.M1, vt = VTH(c.V1), il = vt / (RN() + rl); return {M1: il, M2: il * rl, P: il * il * rl}; });
// 8 — superposition
const sup = (V1, V2) => mesh(V1, V2).vn / NOM(R3);
const SUPW = [[R1 + '.b', R2 + '.a'], [R1 + '.b', 'M1.mA'], ['M1.COM', R3 + '.a']];
X('e08a', ['8-أ التراكب: المصدران معاً', '8a Superposition: both sources'], ['CH1 = 10V عبر 1kΩ، CH2 = 5V عبر 2kΩ، والأميتر في فرع R3 = 3.3kΩ. سجّل I3 هنا ثم في 8-ب و8-ج: I3 = I3′ + I3″.', 'CH1 = 10 V through 1 kΩ, CH2 = 5 V through 2 kΩ, the ammeter in the R3 = 3.3 kΩ branch. Record I3 here and in 8b and 8c: I3 = I3′ + I3″.'],
  [['S1+', R1 + '.a'], ...SUPW, [R3 + '.b', 'S1-'], [R2 + '.b', 'S2+'], ['S2-', 'S1-']], {M1: 'dca20m', V1: 10, I1: 0.5, V2: 5, I2: 0.5}, [col('V1', 'E1', 'E1', 'V', 'V1'), col('V2', 'E2', 'E2', 'V', 'V2'), mcol('M1', 'I3', 'I3', 'mA')], c => ({M1: sup(c.V1, c.V2)}));
X('e08b', ['8-ب التراكب: E1 وحده', '8b Superposition: E1 alone'], ['ارفع CH2 وضع مكانه سلكاً (اربط طرف R2 بالأرضي). I3′ من E1 وحده.', 'Remove CH2 and put a cord in its place (R2 to common). I3′ from E1 alone.'],
  [['S1+', R1 + '.a'], ...SUPW, [R3 + '.b', 'S1-'], [R2 + '.b', 'S1-']], {M1: 'dca20m', V1: 10, I1: 0.5}, [col('V1', 'E1', 'E1', 'V', 'V1'), mcol('M1', 'I3′', 'I3′', 'mA')], c => ({M1: sup(c.V1, 0)}));
X('e08c', ['8-ج التراكب: E2 وحده', '8c Superposition: E2 alone'], ['ارفع CH1 وضع مكانه سلكاً (اربط طرف R1 بالأرضي)، وشغّل CH2 = 5V. I3″ من E2 وحده.', 'Remove CH1 and put a cord in its place (R1 to common), with CH2 = 5 V. I3″ from E2 alone.'],
  [[R1 + '.a', R3 + '.b'], ...SUPW, [R2 + '.b', 'S2+'], ['S2-', R3 + '.b']], {M1: 'dca20m', V2: 5, I2: 0.5}, [col('V2', 'E2', 'E2', 'V', 'V2'), mcol('M1', 'I3″', 'I3″', 'mA')], c => ({M1: sup(0, c.V2)}));
// 9 — Wheatstone bridge
X('e09', ['9 قنطرة ويتستون', '9 Wheatstone bridge'], ['الذراعان R1 = 1kΩ وR2 = 2kΩ، والمقاومة المجهولة Rx (الـ 1.8kΩ [A11])، والذراع المتغير Rv هو المقاومة 0–10kΩ. الكاشف UT801 ① على 200mV⎓ بين C وD. غيّر Rv حتى تصبح القراءة صفراً (اتزان)، فتكون Rx = Rv·R1/R2.', 'Ratio arms R1 = 1 kΩ and R2 = 2 kΩ, the unknown Rx (the 1.8 kΩ [A11]) and the 0–10 kΩ pot as Rv. The UT801 ① on 200 mV⎓ is the detector between C and D. Turn Rv until it reads zero (balance): Rx = Rv·R1/R2.'],
  [['S1+', R1 + '.a'], ['S1+', R2 + '.a'], [R1 + '.b', R18 + '.a'], [R2 + '.b', 'P10.a'], [R18 + '.b', 'S1-'], ['P10.b', 'S1-'], ['M1.V', R1 + '.b'], ['M1.COM', R2 + '.b']],
  {M1: 'dcv200m', V1: 5, I1: 0.5}, [mcol('M1', 'V(CD)', 'V(CD)', 'mV'), col('Rv', 'Rv (بالأوميتر)', 'Rv (ohmmeter)', 'kΩ', c => c.P10), col('Rx', 'Rx = Rv·R1/R2', 'Rx = Rv·R1/R2', 'kΩ', c => c.P10 * NOM(R1) / NOM(R2))],
  c => ({M1: 0, Rx: NOM(R18)}), {tolAbs: {M1: 0.005}});
// 10 — nodal analysis
const nodal = (V1, V2) => { const a = NOM(R1), b = NOM(R2), d = NOM(R3), e = NOM(R4), f = NOM(R5);
  const g11 = 1 / a + 1 / b + 1 / d, g12 = -1 / d, g22 = 1 / d + 1 / e + 1 / f, i1 = V1 / a, i2 = V2 / f, det = g11 * g22 - g12 * g12;
  return {va: (i1 * g22 - g12 * i2) / det, vb: (g11 * i2 - g12 * i1) / det}; };
X('e10', ['10 تحليل العُقد', '10 Nodal analysis'], ['CH1 = 12V عبر R1 = 1kΩ إلى العقدة A، R2 = 2kΩ من A للأرضي، R3 = 3.3kΩ بين A وB، R4 = 4kΩ من B للأرضي، وCH2 = 6V عبر R5 = 5kΩ إلى B. UT801 ① يقيس VA وUT801 ② يقيس VB. اكتب معادلتي العقدتين وقارن.', 'CH1 = 12 V through R1 = 1 kΩ to node A, R2 = 2 kΩ A–common, R3 = 3.3 kΩ A–B, R4 = 4 kΩ B–common, CH2 = 6 V through R5 = 5 kΩ to B. The UT801 ① reads VA and the UT801 ② VB. Write both node equations and compare.'],
  [['S1+', R1 + '.a'], [R1 + '.b', R2 + '.a'], [R2 + '.b', 'S1-'], [R1 + '.b', R3 + '.a'], [R3 + '.b', R4 + '.a'], [R4 + '.b', 'S1-'], [R3 + '.b', R5 + '.a'], [R5 + '.b', 'S2+'], ['S2-', 'S1-'], ['M1.V', R1 + '.b'], ['M1.COM', 'S1-'], ['M2.V', R3 + '.b'], ['M2.COM', 'S1-']],
  {M1: 'dcv20', M2: 'dcv20', V1: 12, I1: 0.5, V2: 6, I2: 0.5}, [col('V1', 'E1', 'E1', 'V', 'V1'), col('V2', 'E2', 'E2', 'V', 'V2'), mcol('M1', 'VA', 'VA', 'V'), mcol('M2', 'VB', 'VB', 'V')], c => { const n = nodal(c.V1, c.V2); return {M1: n.va, M2: n.vb}; });
// 11 — Millman
const mill = (V1, V2) => { const a = NOM(R1), b = NOM(R2), d = NOM(R3), l = NOM(R10); return (V1 / a + V2 / b) / (1 / a + 1 / b + 1 / d + 1 / l); };
X('e11', ['11 نظرية ملمان', "11 Millman's theorem"], ['ثلاثة فروع على التوازي: المجهز 1 = 10V عبر 1kΩ، والمجهز 2 = 6V عبر 2kΩ، وفرع ثالث 3.3kΩ بلا مصدر (E3 = 0)، والحمل 10kΩ. Vm = (ΣE/R)/(Σ1/R).', 'Three parallel branches: supply 1 = 10 V through 1 kΩ, supply 2 = 6 V through 2 kΩ and a third 3.3 kΩ branch with no source (E3 = 0), with a 10 kΩ load. Vm = (ΣE/R)/(Σ1/R).'],
  [['S1+', R1 + '.a'], ['S2+', R2 + '.a'], [R3 + '.a', 'S1-'], [R1 + '.b', R2 + '.b'], [R2 + '.b', R3 + '.b'], [R3 + '.b', R10 + '.a'], [R10 + '.b', 'S1-'], ['S2-', 'S1-'], ['M2.V', R10 + '.a'], ['M2.COM', R10 + '.b']],
  {M2: 'dcv20', V1: 10, I1: 0.5, V2: 6, I2: 0.5}, [col('V1', 'E1', 'E1', 'V', 'V1'), col('V2', 'E2', 'E2', 'V', 'V2'), mcol('M2', 'Vm', 'Vm', 'V')], c => ({M2: mill(c.V1, c.V2)}));
// 12 — reciprocity
const recip = V => { const a = NOM(R1), b = NOM(R2), d = NOM(R3); return V * b / (a * b + a * d + b * d); };
X('e12a', ['12-أ التبادل: المصدر في المدخل', '12a Reciprocity: source at port 1'], ['شبكة T: R1 = 1kΩ ثم R2 = 2kΩ إلى الأرضي ثم R3 = 3.3kΩ. المصدر CH1 = 10V عند المدخل والأميتر عند المخرج.', 'A T network: R1 = 1 kΩ, R2 = 2 kΩ to common, R3 = 3.3 kΩ. CH1 = 10 V at the input, the ammeter at the output.'],
  [['S1+', R1 + '.a'], [R1 + '.b', R2 + '.a'], [R2 + '.b', 'S1-'], [R1 + '.b', R3 + '.a'], [R3 + '.b', 'M1.mA'], ['M1.COM', 'S1-']], {M1: 'dca20m', V1: 10, I1: 0.5}, [col('V1', 'E', 'E', 'V', 'V1'), mcol('M1', 'I2', 'I2', 'mA')], c => ({M1: recip(c.V1)}));
X('e12b', ['12-ب التبادل: تبديل المصدر والأميتر', '12b Reciprocity: source and ammeter swapped'], ['بدّل مكاني المصدر والأميتر. التيار نفسه: نسبة الجهد إلى التيار لا تتغير بالتبديل.', 'Swap the source and the ammeter. The current is the same: the ratio does not change when they swap.'],
  [['S1+', R3 + '.b'], [R3 + '.a', R1 + '.b'], [R1 + '.b', R2 + '.a'], [R2 + '.b', 'S1-'], [R1 + '.a', 'M1.mA'], ['M1.COM', 'S1-']], {M1: 'dca20m', V1: 10, I1: 0.5}, [col('V1', 'E', 'E', 'V', 'V1'), mcol('M1', 'I1', 'I1', 'mA')], c => ({M1: recip(c.V1)}));
// 13 — source transformation
X('e13a', ['13-أ مصدر جهد مع مقاومة توالٍ', '13a Voltage source with series R'], ['CH1 = 10V مع R = 1kΩ على التوالي، والحمل RL = 2kΩ. سجّل IL وVL.', 'CH1 = 10 V with R = 1 kΩ in series and RL = 2 kΩ. Record IL and VL.'],
  [['S1+', R1 + '.a'], [R1 + '.b', 'M1.mA'], ['M1.COM', R2 + '.a'], [R2 + '.b', 'S1-'], ['M2.V', R2 + '.a'], ['M2.COM', R2 + '.b']], {M1: 'dca20m', M2: 'dcv20', V1: 10, I1: 0.5},
  [col('V1', 'E', 'E', 'V', 'V1'), mcol('M1', 'IL', 'IL', 'mA'), mcol('M2', 'VL', 'VL', 'V')], c => { const il = c.V1 / (NOM(R1) + NOM(R2)); return {M1: il, M2: il * NOM(R2)}; });
X('e13b', ['13-ب مصدر تيار مع مقاومة توازٍ', '13b Current source with parallel R'], ['حوّل المصدر: CH2 يعمل مصدر تيار (اجعل الجهد 30V وحد التيار I = E/R = 10mA فيضيء CC)، مع R = 1kΩ على التوازي والحمل نفسه. IL وVL كما في 13-أ.', 'Transform the source: CH2 works as a current source (30 V with the limit at I = E/R = 10 mA, so CC lights), with R = 1 kΩ in parallel and the same load. IL and VL match 13a.'],
  [['S2+', R1 + '.a'], [R1 + '.b', 'S2-'], ['S2+', 'M1.mA'], ['M1.COM', R2 + '.a'], [R2 + '.b', 'S2-'], ['M2.V', R2 + '.a'], ['M2.COM', R2 + '.b']], {M1: 'dca20m', M2: 'dcv20', V2: 30, I2: 0.010},
  [col('I2', 'تيار المصدر', 'Source current', 'mA', 'I2'), mcol('M1', 'IL', 'IL', 'mA'), mcol('M2', 'VL', 'VL', 'V')], c => { const il = c.I2 * NOM(R1) / (NOM(R1) + NOM(R2)); return {M1: il, M2: il * NOM(R2)}; });
// 14 — capacitor
const TAU = () => NOM(R100k) * NOM(C32);
X('e14a', ['14-أ شحن المتسعة', '14a Charging the capacitor'], ['CH1 = 10V ← R = 100kΩ ← المتسعة 32µF (الطرف الأحمر +). τ = RC = 3.2 s. ساعة الإيقاف تبدأ وحدها لحظة الضغط على OUTPUT؛ اضغط «سجّل القراءة» كل ثانية تقريباً. Vc = E(1 − e^(−t/τ)).', 'CH1 = 10 V → R = 100 kΩ → the 32 µF capacitor (red jack is +). τ = RC = 3.2 s. The stopwatch starts by itself when you press OUTPUT; press Record about every second. Vc = E(1 − e^(−t/τ)).'],
  [['S1+', R100k + '.a'], [R100k + '.b', C32 + '.b'], [C32 + '.a', 'S1-'], ['M2.V', C32 + '.b'], ['M2.COM', C32 + '.a']], {M2: 'dcv20', V1: 10, I1: 0.5},
  [col('t', 'الزمن t', 'Time t', 's', 't'), mcol('M2', 'Vc', 'Vc', 'V')], c => ({M2: c.V1 + (c.v0 - c.V1) * Math.exp(-c.t / TAU())}), {cap: 1, tolAbs: {M2: 0.25}});
X('e14b', ['14-ب تفريغ المتسعة', '14b Discharging the capacitor'], ['بعد الشحن أطفئ OUTPUT، وانقل السلك من CH1+ إلى طرف المتسعة السالب (المقاومة على طرفي المتسعة). ساعة الإيقاف تبدأ لحظة اكتمال الدائرة. Vc = V0·e^(−t/τ).', 'After charging switch OUTPUT off and move the cord from CH1+ to the capacitor − (the resistor across the capacitor). The stopwatch starts when the loop closes. Vc = V0·e^(−t/τ).'],
  [['M2.V', C32 + '.b'], ['M2.COM', C32 + '.a'], [R100k + '.b', C32 + '.b'], [R100k + '.a', C32 + '.a']], {M2: 'dcv20'},
  [col('t', 'الزمن t', 'Time t', 's', 't'), mcol('M2', 'Vc', 'Vc', 'V')], c => ({M2: c.v0 * Math.exp(-c.t / TAU())}), {cap: 1, tolAbs: {M2: 0.25}, keepCap: 1});
// 15 — compensation
const comp = dR => { const a = NOM(R1), b = NOM(R2) + dR, d = NOM(R3), it = 10 / (a + par(b, d)); return it * d / (b + d); };
X('e15a', ['15-أ التعويض: التيار الأصلي', '15a Compensation: original current'], ['CH1 = 10V عبر R1 = 1kΩ إلى فرعين: R2 = 2kΩ (مع الأميتر) وR3 = 3.3kΩ. سجّل تيار فرع R2.', 'CH1 = 10 V through R1 = 1 kΩ into two branches: R2 = 2 kΩ (with the ammeter) and R3 = 3.3 kΩ. Record the R2 branch current.'],
  [['S1+', R1 + '.a'], [R1 + '.b', 'M1.mA'], ['M1.COM', R2 + '.a'], [R2 + '.b', 'S1-'], [R1 + '.b', R3 + '.a'], [R3 + '.b', 'S1-']], {M1: 'dca20m', V1: 10, I1: 0.5}, [mcol('M1', 'I', 'I', 'mA')], () => ({M1: comp(0)}));
X('e15b', ['15-ب التعويض: بعد زيادة المقاومة', '15b Compensation: after the change'], ['أضف ΔR = 220Ω على التوالي مع R2 وسجّل التيار الجديد I′. التغيّر ΔI = I′ − I.', 'Add ΔR = 220 Ω in series with R2 and record the new current I′. ΔI = I′ − I.'],
  [['S1+', R1 + '.a'], [R1 + '.b', 'M1.mA'], ['M1.COM', R220 + '.a'], [R220 + '.b', R2 + '.a'], [R2 + '.b', 'S1-'], [R1 + '.b', R3 + '.a'], [R3 + '.b', 'S1-']], {M1: 'dca20m', V1: 10, I1: 0.5}, [mcol('M1', 'I′', 'I′', 'mA')], () => ({M1: comp(NOM(R220))}));
X('e15c', ['15-ج مصدر التعويض', '15c Compensating source'], ['استبدل CH1 بقصر، وضع CH2 في فرع R2 بجهد Vc = I·ΔR (≈ 0.61V) وقطبيته تعاكس التيار الأصلي. الأميتر (2mA⎓) يقرأ ΔI مباشرة (سالباً).', 'Replace CH1 with a short and put CH2 in the R2 branch at Vc = I·ΔR (≈ 0.61 V), polarity against the original current. The ammeter (2 mA⎓) reads ΔI directly (negative).'],
  [[R1 + '.a', R3 + '.b'], [R1 + '.b', 'M1.mA'], ['M1.COM', R220 + '.a'], [R220 + '.b', R2 + '.a'], [R2 + '.b', 'S2+'], ['S2-', R3 + '.b'], [R1 + '.b', R3 + '.a']], {M1: 'dca2m', V2: 0.61, I2: 0.5},
  [col('V2', 'Vc', 'Vc', 'V', 'V2'), mcol('M1', 'ΔI', 'ΔI', 'mA')], c => ({M1: -c.V2 / (NOM(R2) + NOM(R220) + par(NOM(R1), NOM(R3)))}));
const SWEEP = {e01a: ['V1', [2, 4, 6, 8, 10]], e01c: ['V1', [2, 4, 6, 8, 10]], e03: ['V1', [0, 2, 4, 6, 8, 10]], e07c: ['P10', [10, 20, 30, 33.3, 40, 60, 80, 100]], e13a: ['V1', [10, 6]], e04: ['V2', [5, 0]]};
const CAPT = [1, 2, 3, 4, 5, 6, 8, 10, 13];
X('free', ['تجربة حرة', 'Free bench'], ['منضدة حرة: صِل ما تشاء من القطع والأجهزة. القراءات تُحسب فعلاً، وأخطاء التوصيل لها عواقب (المصهر، حد التيار، الأوميتر على دائرة حية).', 'A free bench: wire anything. Readings are really computed and wiring mistakes have consequences (fuse, current limit, ohmmeter on a live circuit).'],
  [], {}, [col('V1', 'CH1', 'CH1', 'V', 'V1'), mcol('M1', 'UT801 ①', 'UT801 ①', ''), mcol('M2', 'UT801 ②', 'UT801 ②', '')], null);

/* ---------------- drawing helpers ---------------- */
const T = (x, y, t, fs = 16, a = 'middle', w = 700, c = '#222', ex = '') => `<text x="${x}" y="${y}" font-size="${fs}" text-anchor="${a}" font-weight="${w}" fill="${c}"${ex}>${t}</text>`;
// seven-segment text (digits, '-', '.', 'O', 'L', ' ')
const SEG = {'0': 'abcdef', '1': 'bc', '2': 'abdeg', '3': 'abcdg', '4': 'bcfg', '5': 'acdfg', '6': 'acdefg', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg', '-': 'g', 'O': 'abcdef', 'L': 'def', 'E': 'adefg', 'r': 'eg', 'F': 'aefg', 'U': 'bcdef', 'S': 'acdfg', ' ': ''};
function seg7(str, x, y, h, on, off, right) {
  // h = digit height, x = right edge when right is true
  const w = h * 0.55, t = h * 0.12, gap = h * 0.18; const chars = [];
  for (const ch of String(str)) { if (ch === '.' && chars.length) chars[chars.length - 1].dp = 1; else chars.push({ch, dp: 0}); }
  const tot = chars.length * (w + gap); let x0 = right ? x - tot : x, s = '';
  chars.forEach(({ch, dp}) => {
    const lit = SEG[ch] ?? '', p = {
      a: `M${x0 + t} ${y} h${w - 2 * t} l${-t / 2} ${t} h${-(w - 3 * t)} z`, d: `M${x0 + t} ${y + h} h${w - 2 * t} l${-t / 2} ${-t} h${-(w - 3 * t)} z`,
      g: `M${x0 + t} ${y + h / 2} l${t / 2} ${-t / 2} h${w - 3 * t} l${t / 2} ${t / 2} l${-t / 2} ${t / 2} h${-(w - 3 * t)} z`,
      f: `M${x0} ${y + t * 0.6} l${t} ${t * 0.6} v${h / 2 - 2 * t} l${-t} ${t / 2} z`, b: `M${x0 + w} ${y + t * 0.6} l${-t} ${t * 0.6} v${h / 2 - 2 * t} l${t} ${t / 2} z`,
      e: `M${x0} ${y + h / 2 + t * 0.4} l${t} ${t / 2} v${h / 2 - 2 * t} l${-t} ${t * 0.6} z`, c: `M${x0 + w} ${y + h / 2 + t * 0.4} l${-t} ${t / 2} v${h / 2 - 2 * t} l${t} ${t * 0.6} z`};
    Object.entries(p).forEach(([k, d]) => { const l = lit.includes(k); if (l || off) s += `<path d="${d}" fill="${l ? on : off}"/>`; });
    if (dp || off) s += `<circle cx="${x0 + w + gap * 0.45}" cy="${y + h - t / 2}" r="${t * 0.6}" fill="${dp ? on : off}"/>`;
    x0 += w + gap;
  });
  return s;
}
const knob = (x, y, r, ang, cls, k) => `<g class="${cls}" data-k="${k}" style="cursor:ns-resize"><circle cx="${x}" cy="${y}" r="${r + 6}" fill="#9fa4a7"/><circle cx="${x}" cy="${y}" r="${r}" fill="#2e3134" stroke="#111" stroke-width="2"/>
  ${Array.from({length: 18}, (_, i) => { const a = i * 20 * Math.PI / 180; return `<line x1="${x + Math.sin(a) * (r - 3)}" y1="${y - Math.cos(a) * (r - 3)}" x2="${x + Math.sin(a) * r}" y2="${y - Math.cos(a) * r}" stroke="#555" stroke-width="3"/>`; }).join('')}
  <line x1="${x}" y1="${y}" x2="${x + Math.sin(ang) * (r - 6)}" y2="${y - Math.cos(ang) * (r - 6)}" stroke="#f2f2f2" stroke-width="5" stroke-linecap="round"/></g>`;
const arrows = (x, y, k) => `<g class="kb" data-k="${k}" data-d="1" style="cursor:pointer"><rect x="${x}" y="${y - 30}" width="34" height="26" rx="6" fill="#5b6165"/><path d="M${x + 9} ${y - 11} l8 -10 l8 10 z" fill="#fff"/></g><g class="kb" data-k="${k}" data-d="-1" style="cursor:pointer"><rect x="${x}" y="${y + 4}" width="34" height="26" rx="6" fill="#5b6165"/><path d="M${x + 9} ${y + 11} l8 10 l8 -10 z" fill="#fff"/></g>`;
const jackG = (j, hot) => {
  const col = {r: '#d32f2f', b: '#181818', g: '#16a37a'}[j.c] || 'none';
  const body = j.ring ? `<circle cx="${j.x}" cy="${j.y}" r="${j.r}" fill="#fafafa" stroke="${col}" stroke-width="6"/><circle cx="${j.x}" cy="${j.y}" r="${j.r * .42}" fill="#6d7378" stroke="#3a3f43" stroke-width="2"/>`
    : j.sock ? `<circle cx="${j.x}" cy="${j.y}" r="${j.r}" fill="#111" stroke="${col === '#181818' ? '#555' : col}" stroke-width="3"/><circle cx="${j.x}" cy="${j.y}" r="${j.r * .45}" fill="#000"/>`
    : `<circle cx="${j.x}" cy="${j.y + 2}" r="${j.r}" fill="rgba(0,0,0,.25)"/><circle cx="${j.x}" cy="${j.y}" r="${j.r}" fill="${col}" stroke="#000" stroke-width="2"/><circle cx="${j.x - j.r * .3}" cy="${j.y - j.r * .3}" r="${j.r * .3}" fill="#fff" opacity=".22"/><circle cx="${j.x}" cy="${j.y}" r="${j.r * .42}" fill="#0b0b0b" stroke="#888" stroke-width="1.5"/>`;
  return `<g class="fj" data-j="${j.id}" style="cursor:pointer"><circle cx="${j.x}" cy="${j.y}" r="${j.r + 8}" fill="transparent"/>${body}
    ${hot ? `<circle cx="${j.x}" cy="${j.y}" r="${j.r + 7}" fill="none" stroke="#18c8ff" stroke-width="5"/>` : ''}</g>`;
};
const U = {V: 1, mV: 1e3, A: 1, mA: 1e3, 'µA': 1e6, 'Ω': 1, 'kΩ': 1e-3, 'MΩ': 1e-6, s: 1, mW: 1e3, W: 1, nF: 1e9, 'µF': 1e6, Hz: 1, kHz: 1e-3, '': 1};

/* ---------------- device drawings ---------------- */
function supplySvg(n) {
  // UNI-T UTP3313TFL-II, the white bench supply of the lab (0–30 V, 0–3 A)
  const {x, y} = PS[n], pw = S['pwr' + n], V = S['V' + n], I = S['I' + n], live = on(n), vv = live ? (supV('S' + n) ?? V) : V, ii = live ? Math.max(0, supI('S' + n) ?? 0) : (pw ? I : 0), cc = live && cvcc('S' + n);
  const kn = (cx, cy, r, f, k) => knob(x + cx, y + cy, r, f * 5 - 2.5, 'knob', k);
  let s = `<rect x="${x}" y="${y}" width="330" height="520" rx="18" fill="#eef1f3" stroke="#a8b3ba" stroke-width="3"/><rect x="${x}" y="${y}" width="330" height="16" rx="8" fill="#dfe4e8"/>
   <rect x="${x + 14}" y="${y + 26}" width="186" height="340" rx="8" fill="#06080a" stroke="#000"/>${T(x + 24, y + 50, 'UTP3313TFL-II', 15, 'start', 800, '#e9eef2')}${T(x + 24, y + 66, 'REGULATED DC POWER SUPPLY', 9, 'start', 600, '#9aa6ae')}${T(x + 190, y + 50, n === 1 ? 'CH1' : 'CH2', 14, 'end', 900, '#38d6ff')}
   <g class="disp" data-k="V${n}" style="cursor:pointer"><rect x="${x + 18}" y="${y + 80}" width="178" height="90" fill="transparent"/>${pw ? seg7(Math.min(99.99, Math.max(0, vv)).toFixed(2).padStart(5, ' '), x + 180, y + 100, 50, '#ff3b30', '#2a0e0c', true) : seg7('88.88', x + 180, y + 100, 50, '#1c0a09', null, true)}</g>${T(x + 192, y + 168, 'V', 15, 'end', 800, '#c6d0d6')}
   <circle cx="${x + 40}" cy="${y + 196}" r="7" fill="${cc ? '#ff3b30' : '#3a1512'}"/>${T(x + 52, y + 201, 'C.C', 12, 'start', 700, '#9fb2bd')}<circle cx="${x + 110}" cy="${y + 196}" r="7" fill="${live && !cc ? '#7cff4d' : '#173214'}"/>${T(x + 122, y + 201, 'C.V', 12, 'start', 700, '#9fb2bd')}
   <g class="disp" data-k="I${n}" style="cursor:pointer"><rect x="${x + 18}" y="${y + 220}" width="178" height="90" fill="transparent"/>${pw ? seg7(ii.toFixed(3).padStart(5, ' '), x + 180, y + 240, 50, '#2bf5c0', '#062a22', true) : seg7('8.888', x + 180, y + 240, 50, '#05201a', null, true)}</g>${T(x + 192, y + 308, 'A', 15, 'end', 800, '#c6d0d6')}
   ${T(x + 24, y + 350, pw ? (live ? 'OUTPUT ON' : 'OUTPUT OFF · SET') : '', 11, 'start', 700, live ? '#7cff4d' : '#9aa6ae')}
   <rect x="${x + 208}" y="${y + 26}" width="108" height="164" rx="8" fill="#e3e9ee" stroke="#c3ccd3"/>${T(x + 262, y + 44, 'VOLTAGE', 12, 'middle', 800, '#3b6b8f')}
   ${kn(246, 86, 24, V / 30, 'V' + n)}${T(x + 246, y + 124, 'COARSE', 9, 'middle', 700, '#6b7c88')}${kn(246, 152, 19, (V * 10 % 10) / 10, 'V' + n + 'f')}${T(x + 246, y + 184, 'FINE', 9, 'middle', 700, '#6b7c88')}${arrows(x + 278, y + 116, 'V' + n + 'f')}
   <rect x="${x + 208}" y="${y + 200}" width="108" height="166" rx="8" fill="#e3e9ee" stroke="#c3ccd3"/>${T(x + 262, y + 218, 'CURRENT', 12, 'middle', 800, '#3b6b8f')}
   ${kn(246, 262, 24, I / 3, 'I' + n)}${T(x + 246, y + 300, 'COARSE', 9, 'middle', 700, '#6b7c88')}${kn(246, 328, 19, (I * 10 % 1), 'I' + n + 'f')}${T(x + 246, y + 360, 'FINE', 9, 'middle', 700, '#6b7c88')}${arrows(x + 278, y + 292, 'I' + n + 'f')}
   <rect x="${x + 14}" y="${y + 382}" width="302" height="84" rx="10" fill="#e1e6ea" stroke="#c3ccd3"/>${T(x + 66, y + 408, '+', 18, 'middle', 900, '#222')}${T(x + 158, y + 408, '−', 18, 'middle', 900, '#222')}${T(x + 250, y + 408, 'GND', 12, 'middle', 800, '#222')}
   <g class="pwr" data-n="${n}" style="cursor:pointer"><rect x="${x + 14}" y="${y + 474}" width="120" height="36" rx="8" fill="#2a2d30"/><rect x="${x + 20}" y="${y + 479}" width="46" height="26" rx="4" fill="${pw ? '#c62828' : '#555'}"/>${T(x + 43, y + 498, pw ? 'I' : 'O', 15, 'middle', 900, '#fff')}${T(x + 100, y + 497, 'POWER', 11, 'middle', 800, '#fff')}</g>
   <g class="outb" data-n="${n}" style="cursor:pointer"><rect x="${x + 180}" y="${y + 474}" width="136" height="36" rx="8" fill="#3b4045"/><circle cx="${x + 200}" cy="${y + 492}" r="7" fill="${live ? '#3cff6a' : '#1d4a26'}"/>${T(x + 258, y + 497, 'OUTPUT', 13, 'middle', 800, '#fff')}</g>
   ${T(x + 157, y + 470, '0-30V 0-3A', 10, 'middle', 700, '#555')}`;
  return s;
}
function meterSvg(m) {
  // UNI-T UT801 bench multimeter, drawn in the photo's own 1200 × 461 coordinates
  const G = MG[m], k = G.k, X = v => G.x + v * k, Y = v => G.y + v * k, r = meter(m), d = VL.DIALS[S[m]], fuse = S[m === 'M1' ? 'f1' : 'f2'];
  const t = (x, y, str, fs, a = 'middle', w = 700, c = '#e8ecef', ex = '') => T(X(x), Y(y), str, fs * k, a, w, c, ex);
  let s = `<rect x="${X(0)}" y="${Y(0)}" width="${1200 * k}" height="${461 * k}" rx="${40 * k}" fill="#c62026"/><rect x="${X(26)}" y="${Y(8)}" width="${1148 * k}" height="${445 * k}" rx="${30 * k}" fill="#2a2c2f" stroke="#111" stroke-width="2"/>
   <rect x="${X(70)}" y="${Y(36)}" width="${96 * k}" height="${32 * k}" fill="#c8102e"/>${t(118, 61, 'UNI-T', 24, 'middle', 900, '#fff')}${t(182, 62, 'UT801', 30, 'start', 800, '#eef1f3', ' font-style="italic"')}${t(684, 62, '2000 Counts DMM', 24, 'middle', 600, '#e9ecef')}${t(1150, 66, 'CE', 34, 'end', 700, '#e9ecef')}
   <rect x="${X(64)}" y="${Y(86)}" width="${724 * k}" height="${256 * k}" rx="${14 * k}" fill="#141618" stroke="#000"/><rect x="${X(104)}" y="${Y(108)}" width="${644 * k}" height="${210 * k}" rx="${6 * k}" fill="#b4c0a3"/>`;
  const txt = r ? (fuse && (d.m === 'dca' || d.m === 'aca') && d.jack === 1 ? 'FUSE' : VL.dmmText(r)) : '';
  s += txt === 'FUSE' ? t(426, 250, 'FUSE', 110, 'middle', 900, '#1b1d18') : seg7((txt || '').padStart(5, ' '), X(690), Y(140), 140 * k, '#191c16', 'rgba(0,0,0,.06)', true);
  s += t(735, 305, xesc(VL.hzUnit(r) || d.u), 36, 'end', 800, '#191c16') + t(120, 148, {dcv: 'DC', dca: 'DC', acv: 'AC', aca: 'AC', dio: '→|'}[d.m] || '', 30, 'start', 900, '#191c16');
  if (r && r.live) s += t(120, 305, '⚠ LIVE', 28, 'start', 900, '#7a1010');
  // buttons and jack legends
  s += `<rect x="${X(112)}" y="${Y(380)}" width="${56 * k}" height="${56 * k}" rx="${8 * k}" fill="#1b1d20" stroke="#4a5056"/>${t(140, 418, '⏻', 30, 'middle', 700, '#dfe3e6')}
   <circle cx="${X(230)}" cy="${Y(396)}" r="${24 * k}" fill="#1b1d20" stroke="#4a5056"/><circle cx="${X(312)}" cy="${Y(396)}" r="${24 * k}" fill="#1b1d20" stroke="#4a5056"/>${t(230, 444, 'LIGHT', 17)}${t(312, 444, 'HOLD', 17)}
   ${t(433, 446, '10Amax', 17)}${t(528, 446, 'mA µA', 17)}${t(627, 446, 'COM', 19, 'middle', 800, '#f2c94c')}${t(724, 446, '→|ΩV Hz', 17)}
   ${t(480, 362, 'FUSED 250Vmax', 13, 'middle', 600, '#bfc5ca')}${t(577, 362, '200mA max', 13, 'middle', 600, '#bfc5ca')}${t(676, 362, 'CAT II 1000V', 13, 'middle', 600, '#bfc5ca')}`;
  // dial: ring of ranges, labels, the knob and its pointer
  const [cx, cy] = K801, sel = D801[S[m]], ang = Math.atan2(sel[0] - cx, -(sel[1] - cy));
  Object.entries(D801).forEach(([id, p]) => {
    const a = Math.atan2(p[0] - cx, -(p[1] - cy)), lx = cx + Math.sin(a) * 174, ly = cy - Math.cos(a) * 174, on1 = id === S[m];
    s += `<g class="dpos" data-m="${m}" data-d="${id}" style="cursor:pointer"><circle cx="${X(p[0])}" cy="${Y(p[1])}" r="12" fill="transparent"/><circle cx="${X(p[0])}" cy="${Y(p[1])}" r="${(on1 ? 9 : 5) * k}" fill="${on1 ? '#ffd400' : '#e8ecef'}"/>${t(lx, ly + 6, xesc(DSHORT(id)), 16, 'middle', 800, on1 ? '#ffd400' : '#e8ecef')}</g>`;
  });
  [['Ω', 880, 70], ['V⎓', 1160, 150], ['V~', 1162, 345], ['F', 1105, 440], ['A~', 950, 452], ['A⎓', 800, 398]].forEach(([g, x, y]) => { s += t(x, y, g, 28, 'middle', 900, '#e8ecef'); });
  s += `<g class="kn" data-m="${m}" style="cursor:pointer"><circle cx="${X(cx)}" cy="${Y(cy)}" r="${112 * k}" fill="#1e2022" stroke="#000" stroke-width="2"/><circle cx="${X(cx)}" cy="${Y(cy)}" r="${100 * k}" fill="#25282b"/>
   <line x1="${X(cx - Math.sin(ang) * 84)}" y1="${Y(cy + Math.cos(ang) * 84)}" x2="${X(cx + Math.sin(ang) * 100)}" y2="${Y(cy - Math.cos(ang) * 100)}" stroke="#121314" stroke-width="${52 * k}" stroke-linecap="round"/>
   <line x1="${X(cx)}" y1="${Y(cy)}" x2="${X(cx + Math.sin(ang) * 96)}" y2="${Y(cy - Math.cos(ang) * 96)}" stroke="#e9eaea" stroke-width="${8 * k}" stroke-linecap="round"/></g>`;
  s += `<g class="mstep" data-m="${m}" data-d="-1" style="cursor:pointer"><circle cx="${G.x - 22}" cy="${G.y + 84}" r="18" fill="#3b4045"/>${T(G.x - 22, G.y + 91, '↺', 20, 'middle', 900, '#fff')}</g><g class="mstep" data-m="${m}" data-d="1" style="cursor:pointer"><circle cx="${G.x - 22}" cy="${G.y + 134}" r="18" fill="#3b4045"/>${T(G.x - 22, G.y + 141, '↻', 20, 'middle', 900, '#fff')}</g>`;
  s += T(X(1040), Y(66), m === 'M1' ? '①' : '②', 30, 'middle', 900, '#ffd400');
  return s;
}
const BANDS = ['#111', '#7a3e10', '#d32f2f', '#f57c00', '#f9d71c', '#2e9b3e', '#1f5fd6', '#7b3fbf', '#8a8a8a', '#f4f4f4'];
function bandsOf(v) { const e = Math.floor(Math.log10(v)), d = Math.round(v / Math.pow(10, e - 1)); const d1 = Math.floor(d / 10) % 10, d2 = d % 10; return [BANDS[d1], BANDS[d2], BANDS[Math.max(0, e - 1)]]; }
function partSvg(b) {
  const [ax, ay] = b.a, [bx] = b.b, mx = (ax + bx) / 2, [cx0, cy0, cw] = b.cell;
  const lead = `<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${ay}" stroke="#9aa0a4" stroke-width="3"/>`;
  let body = '', label = '';
  if (b.kind === 'res') {
    const bc = bandsOf(b.val), w = 92, h = 22, x = mx - w / 2;
    body = `<rect x="${x}" y="${ay - h / 2}" width="${w}" height="${h}" rx="10" fill="${b.blue ? '#5b8fd8' : '#e2c48f'}" stroke="#9c7b45" stroke-width="1.5"/>` + bc.map((c, k) => `<rect x="${x + 18 + k * 14}" y="${ay - h / 2}" width="8" height="${h}" fill="${c}"/>`).join('') + `<rect x="${x + w - 22}" y="${ay - h / 2}" width="7" height="${h}" fill="#c9a227"/>`;
    label = 'R = ' + RV(b.val) + 'Ω';
  } else if (b.kind === 'cap' && b.pol) {
    body = `<rect x="${mx - 34}" y="${ay - 15}" width="68" height="30" rx="7" fill="#22408a" stroke="#132654"/><rect x="${mx - 34}" y="${ay - 15}" width="14" height="30" rx="5" fill="#c8d3ea"/>${T(mx - 27, ay + 6, '−', 15, 'middle', 900, '#22408a')}${T(mx + 10, ay + 5, fmtC(b.val), 11, 'middle', 800, '#fff')}`;
    label = 'C = ' + fmtC(b.val) + '  (+ →)';
  } else if (b.kind === 'cap') {
    const code = (v => { const p = v * 1e12, e = Math.floor(Math.log10(p)) - 1; return String(Math.round(p / Math.pow(10, e))).slice(0, 2) + e; })(b.val);
    body = `<ellipse cx="${mx}" cy="${ay}" rx="19" ry="16" fill="${b.val >= 1e-6 ? '#2c4fa8' : '#e88a2a'}" stroke="#7a3f08"/>${T(mx, ay + 4, code, 10, 'middle', 800, '#fff')}`;
    label = 'C = ' + fmtC(b.val);
  } else if (b.kind === 'dio' || b.kind === 'zen') {
    body = `<rect x="${mx - 26}" y="${ay - 9}" width="52" height="18" rx="5" fill="${b.kind === 'zen' ? '#e9893b' : '#1d1d1d'}"/><rect x="${mx + 12}" y="${ay - 9}" width="6" height="18" fill="${b.kind === 'zen' ? '#111' : '#cfd3d6'}"/>`;
    label = b.kind === 'zen' ? `Zener ${b.val}V` : tx('دايود', 'Diode');
  } else if (b.kind === 'pot') {
    const zz = Array.from({length: 8}, (_, k) => `l9 ${k % 2 ? 12 : -12}`).join(' ');
    body = `<path d="M${mx - 40} ${ay} ${zz} l4 0" fill="none" stroke="#1d1d1d" stroke-width="3"/><path d="M${mx - 44} ${ay + 22} L${mx + 40} ${ay - 24}" stroke="#1d1d1d" stroke-width="2.5"/><path d="M${mx + 40} ${ay - 24} l-12 2 l6 8 z" fill="#1d1d1d"/>`;
    label = '0 – ' + RV(b.val) + 'Ω';
  }
  return lead + body + T(cx0 + cw / 2, cy0 + 14 + (b.kind === 'pot' ? 22 : 0), xesc(label), b.kind === 'pot' ? 17 : 15, 'middle', 800, '#1b2a4a');
}
function boardSvg() {
  const {x, y, w, h} = BRD;
  let s = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="18" fill="#c9ad7c" stroke="#8a6a3c" stroke-width="3"/><rect x="${x + 12}" y="${y + 12}" width="${w - 24}" height="${h - 24}" rx="10" fill="#f7f8f5" stroke="#d6d2c6" stroke-width="2"/>
   <rect x="${x + 12}" y="${y + 12}" width="${w - 24}" height="56" rx="10" fill="#1b3a6b"/>${T(x + 40, y + 49, 'COMPONENT BOARD · ELECTRICAL MEASUREMENTS LAB', 22, 'start', 800, '#fff')}${T(x + w - 120, y + 49, 'جامعة واسط — كلية الهندسة', 21, 'end', 800, '#ffd36a')}
   <circle cx="${x + w - 64}" cy="${y + 40}" r="24" fill="#2e7d32" stroke="#ffd36a" stroke-width="4"/>${T(x + w - 64, y + 47, 'UoW', 14, 'middle', 900, '#ffd36a')}`;
  // section captions
  const cw = (w - 40) / 7;
  [[0, 4, tx('المقاومات', 'Resistors')], [4, 6, tx('المتسعات', 'Capacitors')], [6, 7, tx('أشباه الموصلات والمتغيرات', 'Semiconductors & pots')]].forEach(([c0, c1, t]) => {
    s += `<line x1="${x + 20 + c0 * cw + 8}" y1="${y + 80}" x2="${x + 20 + c1 * cw - 8}" y2="${y + 80}" stroke="#1b3a6b" stroke-width="2" opacity=".35"/>`;
    if (c0) s += `<line x1="${x + 20 + c0 * cw}" y1="${y + 84}" x2="${x + 20 + c0 * cw}" y2="${y + h - 24}" stroke="#1b3a6b" stroke-width="2" stroke-dasharray="6 6" opacity=".35"/>`;
  });
  BOARD.forEach(b => { s += partSvg(b); });
  ['P10', 'P500'].forEach(k => { const b = BMAP[k], [kx, ky] = b.knob; s += knob(kx - 22, ky, 22, (S[k] / 100) * 5 - 2.5, 'pknob', k) + arrows(kx + 12, ky, k) + T(kx - 22, ky + 46, `${S[k].toFixed(1)}%`, 13, 'middle', 800, '#1b2a4a'); });
  const lx = x + 20 + 6 * cw + cw / 2, ly = y + 84 + 7 * 64 + 20;
  s += `<rect x="${lx - cw / 2 + 12}" y="${ly}" width="${cw - 24}" height="164" rx="12" fill="#eef3fb" stroke="#c9d6ea"/>${T(lx, ly + 34, 'University of Wasit', 17, 'middle', 800, '#1b3a6b')}${T(lx, ly + 60, 'College of Engineering', 14, 'middle', 700, '#2e4a7a')}${T(lx, ly + 84, 'Dept. of Electrical Eng.', 14, 'middle', 700, '#2e4a7a')}${T(lx, ly + 122, 'قسم الهندسة الكهربائية', 16, 'middle', 800, '#1b3a6b')}${T(lx, ly + 148, 'مختبر القياسات', 14, 'middle', 700, '#2e4a7a')}`;
  return s;
}
function stopwatchSvg() {
  const x = SWG.x, y = SWG.y, t = S.sw.t;
  const mm = Math.floor(t / 60), ss = (t % 60).toFixed(1).padStart(4, '0');
  return `<rect x="${x}" y="${y}" width="540" height="170" rx="18" fill="#22272b" stroke="#0d0f10" stroke-width="3"/>${T(x + 22, y + 34, '⏱ STOPWATCH', 18, 'start', 800, '#9fb2bf')}
   <rect x="${x + 22}" y="${y + 48}" width="320" height="88" rx="8" fill="#0d1a12"/>${seg7(`${String(mm).padStart(2, '0')}-${ss}`, x + 330, y + 60, 64, '#3cff7a', '#10301a', true)}
   <g class="swst" style="cursor:pointer"><rect x="${x + 362}" y="${y + 48}" width="156" height="40" rx="8" fill="${S.sw.run ? '#c62828' : '#2e7d32'}"/>${T(x + 440, y + 75, S.sw.run ? 'STOP' : 'START', 16, 'middle', 800, '#fff')}</g>
   <g class="swrs" style="cursor:pointer"><rect x="${x + 362}" y="${y + 96}" width="156" height="40" rx="8" fill="#455a64"/>${T(x + 440, y + 123, 'RESET', 16, 'middle', 800, '#fff')}</g>
   ${T(x + 22, y + 158, tx('دقيقة - ثانية', 'min - s'), 13, 'start', 600, '#8aa')}`;
}
function infoSvg() {
  const x = SWG.x, y = SWG.y + 186;
  const mtxt = m => { const r = meter(m); return r ? `${S[m === 'M1' ? 'f1' : 'f2'] && r.dial.jack === 1 && (r.m === 'dca' || r.m === 'aca') ? 'FUSE' : VL.dmmText(r)} ${VL.hzUnit(r)}` : '—'; };
  const sv = n => on(n) && supV('S' + n) !== null ? `${supV('S' + n).toFixed(2)} V · ${(Math.max(0, supI('S' + n)) * 1e3).toFixed(2)} mA${cvcc('S' + n) ? ' · CC' : ''}` : S['pwr' + n] ? tx('OUTPUT مطفأ', 'output off') : tx('مطفأ', 'off');
  const lines = [['UT801 ①', mtxt('M1'), DNAME(S.M1)], ['UT801 ②', mtxt('M2'), DNAME(S.M2)], [tx('المجهز 1', 'Supply 1'), sv(1), ''], [tx('المجهز 2', 'Supply 2'), sv(2), '']];
  return `<rect x="${x}" y="${y}" width="540" height="${44 + lines.length * 72}" rx="16" fill="#10202b" stroke="#1f5068" stroke-width="2"/>` + lines.map(([a, b, c], k) => T(x + 24, y + 54 + k * 72, a, 20, 'start', 800, '#8fd3ff') + (c ? T(x + 24, y + 80 + k * 72, xesc(c), 15, 'start', 600, '#6f98b3', ' direction="ltr"') : '') + T(x + 516, y + 62 + k * 72, xesc(b), 26, 'end', 800, '#ffffff', ' direction="ltr"')).join('');
}
const CC = ['#d62f2f', '#1b1b1b', '#e6b400', '#2563eb', '#16a37a', '#8e44ad', '#e67e22'];
function cordPath(a, b) { const A = JX[a], B = JX[b]; const sag = 50 + Math.hypot(A.x - B.x, A.y - B.y) * .2; return `M${A.x} ${A.y} C ${A.x} ${A.y + sag}, ${B.x} ${B.y + sag}, ${B.x} ${B.y}`; }
function draw() {
  // the two photos are static layers: drawn once, never recreated (re-creating <image> every frame stops it from ever painting)
  if (!$('fdyn')) $('fpanel').innerHTML = `<rect x="0" y="0" width="2000" height="1420" rx="26" fill="#2b3540"/><rect x="8" y="8" width="1984" height="1404" rx="20" fill="#1c2630" stroke="#3c4a57" stroke-width="2"/>
    <rect x="8" y="8" width="1984" height="58" rx="20" fill="#24313d"/><text x="40" y="47" font-size="24" font-weight="800" fill="#e8f1f7">ELECTRICAL MEASUREMENTS LAB · UNIVERSITY OF WASIT</text><text x="1960" y="47" font-size="24" font-weight="800" text-anchor="end" fill="#ffd36a">مختبر القياسات الكهربائية</text>
    <text x="1000" y="1410" font-size="20" font-weight="700" text-anchor="middle" fill="#cfe9ff">Designed by Mohammed Hamzah Khudhur</text><g id="fdyn"></g>`;
  let s = boardSvg() + supplySvg(1) + supplySvg(2) + meterSvg('M1') + meterSvg('M2') + stopwatchSvg() + infoSvg();
  s += cords.map(([a, b], k) => { const d = cordPath(a, b); return `<path d="${d}" fill="none" stroke="#000" stroke-opacity=".3" stroke-width="10" stroke-linecap="round"/><path class="fcord${k === selCord ? ' sel' : ''}" data-k="${k}" d="${d}" fill="none" stroke="${CC[k % CC.length]}" stroke-width="6" stroke-linecap="round"/>`; }).join('');
  const hl = performance.now() < hlUntil ? HL : [];
  s += J.map(j => jackG(j, pick === j.id || hl.includes(j.id))).join('');
  s += cords.map(([a, b], k) => [a, b].map(id => { const q = JX[id]; return `<circle cx="${q.x}" cy="${q.y}" r="9" fill="${CC[k % CC.length]}" stroke="#000" stroke-width="2" pointer-events="none"/>`; }).join('')).join('');
  $('fdyn').innerHTML = s;
  status(); checklist();
}

/* ---------------- checklist, status, readings ---------------- */
function setItems() {
  const it = [];
  const st = E.set || {};
  if (st.M1) it.push([tx('ضع UT801 ① على ', 'Set UT801 ① to ') + DNAME(st.M1), S.M1 === st.M1]);
  if (st.M2) it.push([tx('ضع UT801 ② على ', 'Set UT801 ② to ') + DNAME(st.M2), S.M2 === st.M2]);
  if (st.V1 !== undefined) it.push([tx(`المجهز 1 (CH1) = ${st.V1} V`, `Supply 1 (CH1) = ${st.V1} V`), Math.abs(S.V1 - st.V1) < 0.011]);
  if (st.V2 !== undefined) it.push([tx(`المجهز 2 (CH2) = ${st.V2} V`, `Supply 2 (CH2) = ${st.V2} V`), Math.abs(S.V2 - st.V2) < 0.011]);
  if (st.I2 !== undefined && st.I2 < 0.1) it.push([tx(`حد تيار المجهز 2 = ${st.I2 * 1e3} mA`, `Supply 2 current limit = ${st.I2 * 1e3} mA`), Math.abs(S.I2 - st.I2) < 0.0006]);
  return it;
}
function checklist() {
  if (XM) return;
  const f = nets(), ok = E.w.map(([a, b]) => f(a) === f(b)), it = setItems();
  $('fchk').innerHTML = E.w.map(([a, b], k) => `<li class="${ok[k] ? 'ok' : ''}">${ok[k] ? '✅' : '⬜'} <b>${xesc(jlab(a))}</b> ↔ <b>${xesc(jlab(b))}</b></li>`).join('') + it.map(([t, o]) => `<li class="${o ? 'ok' : ''}">${o ? '✅' : '⚙️'} ${xesc(t)}</li>`).join('');
  $('fprog').textContent = `${ok.filter(Boolean).length + it.filter(x => x[1]).length}/${ok.length + it.length}`;
}
function status() {
  if (XM) { $('fstat').innerHTML = XM.view ? '' : ['f1', 'f2'].filter(k => S[k]).map(k => { const m = k === 'f1' ? 'M1' : 'M2'; return `<span class="chip"><button type="button" class="vb fuse" data-k="${m}">🔧 ${tx(`استبدل مصهر ${MN(m)}`, `Replace the ${MN(m)} fuse`)}</button></span>`; }).join(''); return; }
  const st = [];
  const need = [1, 2].filter(n => cords.some(c => c.some(id => id.startsWith('S' + n))));
  need.forEach(n => { if (!S['pwr' + n]) st.push(tx(`شغّل POWER في المجهز ${n} ثم OUTPUT.`, `Switch supply ${n} POWER on, then OUTPUT.`)); else if (!S['out' + n]) st.push(tx(`المجهز ${n} يعرض القيم المضبوطة؛ اضغط OUTPUT لتوصيلها للمقابس.`, `Supply ${n} shows the set values; press OUTPUT to put them on the terminals.`)); });
  if (!need.length && !cords.length && !window.__mhkExam) st.push(tx('اختر التجربة ثم صِل الأسلاك أو اضغط «توصيل تلقائي». الملتيميترات تعمل دائماً.', 'Pick an experiment, then run the cords or press Auto-wire. The meters are always on.'));
  ['M1', 'M2'].forEach(k => {
    const d = VL.DIALS[S[k]], used = j => cords.some(c => c.includes(k + '.' + j)), nm = MN(k);
    if ((d.m === 'dca' || d.m === 'aca') && used('V') && !used('mA') && !used('A')) st.push('⚠️ ' + tx(`${nm} على تدريج تيار لكن المجس في VΩ: لن يقرأ تياراً.`, `${nm} is on a current range but the lead is in VΩ: it will read no current.`));
    if (d.m !== 'dca' && d.m !== 'aca' && (used('mA') || used('A'))) st.push('⚠️ ' + tx(`${nm}: المجس في مقبس التيار والتدريج ليس تياراً — مقبس التيار قصر تقريباً!`, `${nm}: a lead is in a current jack but the dial is not on current — that jack is almost a short!`));
    if (d.jack === 0 && used('mA') && !used('A')) st.push('⚠️ ' + tx(`${nm} على 10A والمجس في mA.`, `${nm} is on 10 A but the lead is in mA.`));
    if (d.jack === 1 && used('A') && !used('mA')) st.push('⚠️ ' + tx(`${nm} على تدريج mA والمجس في 10A.`, `${nm} is on a mA range but the lead is in 10 A.`));
    const r = meter(k); if (r && r.live) st.push('⚠️ ' + tx(`${nm}: الأوميتر على دائرة فيها جهد — أطفئ المصدر قبل قياس المقاومة.`, `${nm}: ohmmeter on a live circuit — switch the source off before measuring resistance.`));
    if (S[k === 'M1' ? 'f1' : 'f2']) st.push(`<button type="button" class="vb fuse" data-k="${k}">🔧 ${tx(`استبدل مصهر ${nm}`, `Replace the ${nm} fuse`)}</button> ` + tx('احترق مصهر mA: تيار أكبر من 200mA مرّ في مقبس mA.', 'The mA fuse blew: more than 200 mA went through the mA jack.'));
  });
  [1, 2].forEach(n => { if (on(n) && cvcc('S' + n)) st.push('ℹ️ ' + tx(`المجهز ${n} في وضع التيار الثابت C.C (وصل حد التيار).`, `Supply ${n} is in constant-current C.C mode (at its limit).`)); });
  if (RES) BOARD.forEach(b => { if (b.pol && RES.vd[b.id] < -1) st.push('⚠️ ' + tx(`المتسعة ${fmtC(b.val)} معكوسة القطبية!`, `The ${fmtC(b.val)} capacitor is reverse-biased!`)); });
  $('fstat').innerHTML = st.map(x => `<span class="chip">${x}</span>`).join('');
}
function ctxNow() {
  const c = {V1: S.V1, V2: S.V2, I1: S.I1, I2: S.I2, t: S.sw.t, v0: S.sw.v0, P10: S.P10 / 100 * 10, P500: S.P500 / 100 * 500};
  ['M1', 'M2'].forEach(k => { const r = meter(k); c[k] = r && !r.ol ? r.read : null; c[k + 'u'] = r ? (r.dial.m === 'hz' ? 'Hz' : r.dial.u) : ''; });
  return c;
}
function rowFrom() {
  const c = ctxNow();
  const unitOf = col => col.u || c[col.k + 'u'] || '';
  const K = col => U[unitOf(col)] ?? 1;
  const conv = Object.assign({}, c); E.cols.forEach(col => { if (col.src === 'meter' && c[col.k] !== null) conv[col.k] = c[col.k] * K(col); });
  const vals = E.cols.map(col => {
    if (col.src === 'meter') return c[col.k] === null ? null : c[col.k] * K(col);
    if (typeof col.src === 'function') { try { const v = col.src(conv); return isFinite(v) ? v : null; } catch (e) { return null; } }
    return c[col.src] * K(col);
  });
  let th = null;
  if (E.th) { try { const raw = E.th(Object.assign({}, c)); th = E.cols.map(col => (raw[col.k] === undefined || raw[col.k] === null || !isFinite(raw[col.k])) ? null : raw[col.k] * K(col)); } catch (e) { th = null; } }
  return {e: E.id, v: vals, th, units: E.cols.map(unitOf)};
}
const fmtN = v => (v === null || v === undefined || !isFinite(v) ? '—' : Math.abs(v) >= 100 ? v.toFixed(1) : Math.abs(v) >= 10 ? v.toFixed(2) : v.toFixed(3));
function judge(r, k) {
  const m = r.v[k], t = r.th ? r.th[k] : null; if (m === null || t === null || t === undefined) return '';
  const col = E.cols[k], abs = (E.tolAbs || {})[col.k], err = Math.abs(m - t);
  const ok = abs !== undefined ? err <= abs * (col.src === 'meter' ? U[col.u] : 1) : err <= Math.max(Math.abs(t) * 0.05, 1e-9);
  const pc = Math.abs(t) > 1e-12 ? ` (${(100 * (m - t) / t).toFixed(1)}%)` : '';
  return `${ok ? '✅' : '❌'} ${fmtN(t)}${ok ? '' : pc}`;
}
function table() {
  const h = `<thead><tr><th>#</th>${E.cols.map(c => `<th>${xesc(tx(c.ar, c.en))}${c.u ? ` (${c.u})` : ''}</th>`).join('')}${E.th && !XM ? `<th>${tx('النظري', 'Theory')}</th>` : ''}</tr></thead>`;
  const R = rows.filter(r => r.e === E.id);
  const b = R.map((r, i) => `<tr><td>${i + 1}</td>${r.v.map((v, k) => `<td>${fmtN(v)}${E.cols[k].u ? '' : ' ' + xesc(r.units[k] || '')}</td>`).join('')}${E.th && !XM ? `<td>${E.cols.map((c, k) => judge(r, k) ? `<div>${xesc(tx(c.ar, c.en))}: ${judge(r, k)}</div>` : '').join('')}</td>` : ''}</tr>`).join('');
  $('ftab').innerHTML = h + `<tbody>${b || `<tr><td colspan="${E.cols.length + 2}">${tx('لا توجد قراءات بعد', 'No readings yet')}</td></tr>`}</tbody>`;
}
// tells the preparation task (assets/prelab.js) whether this reading was taken on a complete circuit and matches theory
function announce(r) { const f = nets(), j = E.cols.map((c, k) => judge(r, k)); window.dispatchEvent(new CustomEvent('lab-rec', {detail: {e: E.id, need: 1,
  wired: E.w.every(([a, b]) => f(a) === f(b)) && setItems().filter((x, k) => k < ['M1', 'M2'].filter(n => (E.set || {})[n]).length).every(x => x[1]),
  ok: r.v.some(v => v !== null && Math.abs(v) > 1e-9) && !j.some(x => x[0] === '❌') && (!E.th || j.some(x => x[0] === '✅'))}})); }
function record() { const r0 = rowFrom(); if (XM) { r0.k = xmRow(r0); rows.push(r0); save(); table(); snd('rec'); return XM.push(); } rows.push(r0); announce(r0); save(); table(); snd('rec'); if (window.XLABR) window.XLABR.onRecord(rows.filter(r => r.e === E.id).length); }


/* ---------------- inside an exam (exam/sim.js): the task's own values, and three points for the teacher ----------------
   [circuit, settings, readings]. A circuit counts when its cords make the experiment's connections, or when it uses the
   same parts another way (say, the ammeter on the return side) and still reads what it should. */
let XTH = null;
const partVals = w => w.flat().map(id => id.split('.')[0]).filter((id, k, a) => a.indexOf(id) === k && BMAP[id]).map(id => BMAP[id].val).sort((a, b) => a - b).join();
const meterCols = () => E.cols.map((c, k) => k).filter(k => E.cols[k].src === 'meter');
function xmStart(d) {
  E = Object.assign({}, E, {set: Object.assign({}, E.set, XM.q.set)});
  if (E.rmeas) { const keep = cords; cords = E.w; XTH = rowFrom().th; cords = keep; }   // the right resistance does not follow what the student connects
  if (XM.view && d.S) Object.assign(S, d.S);
  XM.api = {rows: () => rows.length, circuit: () => fCircuit(E), answer: xmAnswer};
}
function xmRow(r) {
  const f = nets(), st = E.set || {}, wired = E.w.every(([a, b]) => f(a) === f(b)), th = XTH || r.th || [], M = meterCols().filter(k => th[k] !== null && th[k] !== undefined);
  const ok = !M.length ? 0 : M.filter(k => r.v[k] !== null && (E.tolAbs || Math.abs(r.v[k]) > 1e-9) && judge(Object.assign({}, r, {th}), k)[0] === '✅').length / M.length;
  const near = (a, b, t) => Math.abs(a - b) <= t;
  const set = ['M1', 'M2'].every(m => !st[m] || VL.DIALS[S[m]].m === VL.DIALS[st[m]].m) && ['V1', 'V2'].every(k => st[k] === undefined || near(S[k], st[k], 0.05)) && [1, 2].every(n => st['V' + n] === undefined || on(n) || E.cap);
  const same = !E.tolAbs && ok === 1 && partVals(cords) === partVals(E.w);
  return [wired || same ? 1 : 0, set && cords.length ? 1 : 0, wired || same ? ok : 0];
}
function xmAnswer() {
  if (XM.view) return {k: xmRow(rowFrom())};
  let k = [0, 0, 0]; const R = rows.filter(r => r.k);
  if (E.cap) { if (R.length) k = [Math.max(...R.map(r => r.k[0])), Math.max(...R.map(r => r.k[1])), Math.min(1, new Set(R.filter(r => r.k[2] === 1).map(r => r.v[0].toFixed(1))).size / 3)]; }
  else R.forEach(r => { if (r.k[0] + r.k[1] + r.k[2] > k[0] + k[1] + k[2]) k = r.k; });
  if (!R.length) { const l = xmRow(rowFrom()); k = [l[0], l[1], 0]; }   // nothing recorded: only the bench as it stands
  return {k: k.map(x => Math.round(x * 100) / 100), cords, e: E.id, h: E.cols.map(c => tx(c.ar, c.en) + (c.u ? ` (${c.u})` : '')), rows: rows.map(r => Object.assign({}, r, {x: r.v.map(fmtN).join(' | ')})), S: Object.assign({}, S)};
}

/* ---------------- guided mode: the simulator performs the experiment one step at a time ---------------- */
let G = {i: 0, hist: [], list: null}, HL = [], hlUntil = 0;
const fmtV = (k, v) => k[0] === 'V' ? v + ' V' : k[0] === 'I' ? (v * 1e3) + ' mA' : v + '%';
function stepsFor(e) {
  const L = [], st = e.set || {}, sup = [1, 2].filter(n => e.w.some(w => w.some(j => j.startsWith('S' + n))));
  L.push({k: 'reset', t: [tx('ابدأ من منضدة فارغة: أطفئ المجهزات وارفع الأسلاك', 'Start from a clear bench: supplies off, cords out')][0]});
  e.w.forEach(([a, b]) => L.push({k: 'cord', a, b, t: tx('صِل ', 'Connect ') + jlab(a) + ' ↔ ' + jlab(b)}));
  ['M1', 'M2'].forEach(m => { if (st[m]) L.push({k: 'dial', m, v: st[m], t: tx(`أدِر مفتاح ${MN(m)} إلى `, `Turn ${MN(m)} to `) + DNAME(st[m])}); });
  ['V1', 'I1', 'V2', 'I2'].forEach(k => { if (st[k] !== undefined) L.push({k: 'set', key: k, v: st[k], t: tx(`اضبط ${k[0] === 'V' ? 'جهد' : 'حد تيار'} المجهز ${k[1]} على `, `Set supply ${k[1]} ${k[0] === 'V' ? 'voltage' : 'current limit'} to `) + fmtV(k, st[k])}); });
  sup.forEach(n => L.push({k: 'pwr', n, t: tx(`شغّل POWER في المجهز ${n}`, `Switch supply ${n} POWER on`)}));
  sup.forEach(n => L.push({k: 'out', n, t: tx(`اضغط OUTPUT في المجهز ${n}`, `Press supply ${n} OUTPUT`)}));
  if (e.cap) CAPT.forEach(t => L.push({k: 'rec', at: t, t: tx(`انتظر حتى t = ${t} s ثم سجّل Vc`, `Wait until t = ${t} s, then record Vc`)}));
  else if (e.id === 'e09') { L.push({k: 'balance', t: tx('أدِر المقاومة المتغيرة Rv حتى تصبح قراءة الكاشف صفراً (اتزان)', 'Turn the pot Rv until the detector reads zero (balance)')}); L.push({k: 'rec', t: tx('سجّل القراءة', 'Record the reading')}); }
  else if (SWEEP[e.id]) { const [k, vals] = SWEEP[e.id]; vals.forEach((v, i) => { if (i || (st[k] !== undefined && st[k] !== v) || k === 'P10') L.push({k: 'set', key: k, v, t: k === 'P10' ? tx(`أدِر المقاومة المتغيرة إلى ${v}%`, `Turn the pot to ${v}%`) : tx(`غيّر ${k[0] === 'V' ? 'جهد' : 'تيار'} المجهز ${k[1]} إلى `, `Change supply ${k[1]} to `) + fmtV(k, v)}); L.push({k: 'rec', t: tx('سجّل القراءة', 'Record the reading')}); }); }
  else L.push({k: 'rec', t: tx('سجّل القراءة', 'Record the reading')});
  if (sup.length) L.push({k: 'off', t: tx('أطفئ OUTPUT ثم POWER: انتهت التجربة', 'Switch OUTPUT, then POWER off: the experiment is done')});
  else L.push({k: 'done', t: tx('انتهت التجربة: قارن القراءات بالنظري في الجدول', 'Done: compare the readings with theory in the table')});
  return L;
}
const snap = () => ({cords: cords.map(c => c.slice()), S: JSON.parse(JSON.stringify(S)), rows: rows.length, vc: TS.vc ? Object.assign({}, TS.vc) : null});
function doStep(st) {
  window.dispatchEvent(new Event('lab-help')); 
  HL = []; 
  switch (st.k) {
    case 'reset': S.out1 = S.out2 = 0; S.pwr1 = S.pwr2 = 0; humStop(); cords = []; snd('unplug'); break;
    case 'cord': cords.push([st.a, st.b]); HL = [st.a, st.b]; { const f = nets(), all = E.w.every(([a, c]) => f(a) === f(c)); snd(all ? 'done' : 'ok'); } break;
    case 'dial': S[st.m] = st.v; snd('dial'); break;
    case 'set': S[st.key] = st.v; snd('tick'); break;
    case 'pwr': S['pwr' + st.n] = 1; snd('pwrOn'); break;
    case 'out': S['out' + st.n] = 1; snd('outOn'); break;
    case 'balance': { let best = null; for (let p = 0; p <= 1000; p++) { S.P10 = p / 10; dirty = true; solveNow(0.01); const r = meter('M1'); const v = r ? Math.abs(r.read) : 1e9; if (!best || v < best[1]) best = [S.P10, v]; } S.P10 = best[0]; snd('tick'); break; }
    case 'rec': record(); break;
    case 'off': S.out1 = S.out2 = 0; snd('outOff'); setTimeout(() => { S.pwr1 = S.pwr2 = 0; snd('pwrOff'); humStop(); dirty = true; draw(); }, 350); break;
  }
  hlUntil = performance.now() + 1500; dirty = true; save();
}
function guideUI() {
  if (XM) return;
  if (!G.list) G.list = stepsFor(E);
  const n = G.list.length, cur = G.list[G.i];
  $('fstepn').textContent = `${Math.min(G.i + 1, n)} / ${n}`;
  $('fstep').textContent = cur ? cur.t : tx('اكتملت كل الخطوات ✓', 'All steps done ✓');
  $('fprev').disabled = !G.hist.length; $('fnext').disabled = !cur;
  $('fgprog').style.width = (100 * G.i / n) + '%';
}
function gNext() {
  if (!G.list) G.list = stepsFor(E); const st = G.list[G.i]; if (!st) return;
  if (st.k === 'rec' && st.at !== undefined && S.sw.t < st.at) {   // capacitor: wait for the stopwatch
    $('fnext').disabled = true; $('fstep').textContent = tx(`⏳ بانتظار t = ${st.at} s …`, `⏳ waiting for t = ${st.at} s …`);
    const w = () => { if (S.sw.t >= st.at) { gNext(); } else setTimeout(w, 100); }; return setTimeout(w, 100);
  }
  G.hist.push(snap()); doStep(st); G.i++; guideUI();
}
function gPrev() {
  const h = G.hist.pop(); if (!h) return; cords = h.cords; Object.assign(S, h.S); rows.length = h.rows; if (h.vc) TS.vc = h.vc; G.i = Math.max(0, G.i - 1);
  if (!anyPwr()) humStop(); snd('unplug'); dirty = true; save(); table(); guideUI();
}
const gReset = () => { G = {i: 0, hist: [], list: null}; guideUI(); };

/* ---------------- sounds (synthesised) ---------------- */
const SND = {on: store.get('mhk-flab-snd', 1), ac: null, hum: null, log: []};
function sndInit() { if (SND.ac) { if (SND.ac.state === 'suspended') SND.ac.resume(); return SND.ac; } try { SND.ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { SND.ac = null; } return SND.ac; }
function noiseBuf(ac, sec) { const b = ac.createBuffer(1, Math.ceil(ac.sampleRate * sec), ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; }
function burst(t0, {dur = .02, f = 3000, q = 1.5, vol = .5, tone = 0, tdur = .04} = {}) {
  const ac = SND.ac, n = ac.createBufferSource(), bp = ac.createBiquadFilter(), g = ac.createGain();
  n.buffer = noiseBuf(ac, dur + .02); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
  g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(.0005, t0 + dur); n.connect(bp).connect(g).connect(ac.destination); n.start(t0); n.stop(t0 + dur + .02);
  if (tone) { const o = ac.createOscillator(), og = ac.createGain(); o.frequency.setValueAtTime(tone, t0); o.frequency.exponentialRampToValueAtTime(tone * .6, t0 + tdur); og.gain.setValueAtTime(vol * .5, t0); og.gain.exponentialRampToValueAtTime(.0005, t0 + tdur); o.connect(og).connect(ac.destination); o.start(t0); o.stop(t0 + tdur + .02); }
}
function beep(t0, f, d, vol, type = 'sine') { const ac = SND.ac, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + .01); g.gain.exponentialRampToValueAtTime(.0005, t0 + d); o.connect(g).connect(ac.destination); o.start(t0); o.stop(t0 + d + .02); }
let lastTick = 0;
function snd(kind) {
  SND.log.push(kind); if (SND.log.length > 30) SND.log.shift();
  if (!SND.on || !sndInit()) return; const t = SND.ac.currentTime + .005;
  switch (kind) {
    case 'pwrOn': burst(t, {dur: .035, f: 1600, q: 1, vol: .8, tone: 150, tdur: .09}); beep(t + .1, 2400, .12, .05, 'square'); humStart(); break;   // rocker + the supply's power-on beep
    case 'pwrOff': burst(t, {dur: .035, f: 1300, q: 1, vol: .8, tone: 110, tdur: .1}); break;
    case 'outOn': burst(t, {dur: .012, f: 3800, q: 3, vol: .5}); burst(t + .03, {dur: .02, f: 900, q: 2, vol: .35, tone: 180, tdur: .04}); break;      // output relay pull-in
    case 'outOff': burst(t, {dur: .018, f: 1100, q: 2, vol: .45, tone: 140, tdur: .05}); break;
    case 'tick': if (t - lastTick > .035) { lastTick = t; burst(t, {dur: .006, f: 5200, q: 4, vol: .18}); } break;                                      // knob detent
    case 'dial': burst(t, {dur: .014, f: 2600, q: 2, vol: .5}); burst(t + .02, {dur: .01, f: 4200, q: 3, vol: .25}); break;                            // rotary switch click
    case 'pick': burst(t, {dur: .008, f: 5000, q: 3, vol: .2}); break;
    case 'plug': burst(t, {dur: .025, f: 1200, q: 1, vol: .55, tone: 220, tdur: .05}); break;
    case 'ok': burst(t, {dur: .025, f: 1200, q: 1, vol: .55, tone: 220, tdur: .05}); beep(t + .05, 880, .07, .06); beep(t + .12, 1320, .12, .06); break;
    case 'done': [523, 659, 784, 1047].forEach((f, k) => beep(t + .05 + k * .1, f, k === 3 ? .3 : .1, .07)); break;
    case 'unplug': burst(t, {dur: .03, f: 900, q: .8, vol: .45, tone: 300, tdur: .06}); break;
    case 'fuse': burst(t, {dur: .08, f: 700, q: .7, vol: .9, tone: 90, tdur: .15}); break;                                                            // pop
    case 'rec': beep(t, 1500, .06, .05); break;
    case 'btn': burst(t, {dur: .012, f: 2400, q: 2, vol: .4}); break;
    case 'warn': { const ac = SND.ac, o = ac.createOscillator(), g = ac.createGain(); o.type = 'square'; o.frequency.value = 420; g.gain.setValueAtTime(.06, t); g.gain.setValueAtTime(0, t + .12); g.gain.setValueAtTime(.06, t + .18); g.gain.linearRampToValueAtTime(0, t + .3); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + .32); break; }
  }
}
function humStart() { if (!SND.on || !SND.ac || SND.hum) return; const ac = SND.ac, g = ac.createGain(), lp = ac.createBiquadFilter(), o1 = ac.createOscillator(), o2 = ac.createOscillator(); o1.frequency.value = 100; o2.frequency.value = 200; o2.type = 'triangle'; lp.type = 'lowpass'; lp.frequency.value = 400; g.gain.setValueAtTime(0, ac.currentTime); g.gain.linearRampToValueAtTime(.014, ac.currentTime + .25); o1.connect(lp); o2.connect(lp); lp.connect(g).connect(ac.destination); o1.start(); o2.start(); SND.hum = {g, o: [o1, o2]}; }
function humStop() { if (!SND.hum) return; const h = SND.hum, t = SND.ac.currentTime; SND.hum = null; h.g.gain.cancelScheduledValues(t); h.g.gain.setValueAtTime(h.g.gain.value, t); h.g.gain.linearRampToValueAtTime(0, t + .4); h.o.forEach(o => o.stop(t + .45)); }

/* ---------------- controls ---------------- */
const LIM = {V1: [0, 30, 0.5], V2: [0, 30, 0.5], I1: [0, 3, 0.1], I2: [0, 3, 0.1], V1f: [0, 30, 0.01, 1], V2f: [0, 30, 0.01, 1], I1f: [0, 3, 0.001, 0.1], I2f: [0, 3, 0.001, 0.1], P10: [0, 100, 0.1], P500: [0, 100, 0.1]};
const baseK = k => k.replace(/f$/, '');
function setVal(k, v) { const [a, b] = LIM[k]; k = baseK(k); const nv = Math.min(b, Math.max(a, Math.round(v * 1000) / 1000)); if (nv !== S[k]) { S[k] = nv; dirty = true; snd('tick'); save(); } }
const save = () => XM ? XM.save() : window.__mhkExam ? 0 : store.set('mhk-flab2', {cords, e: E.id, rows, S: Object.assign({}, S, {pwr1: 0, out1: 0, pwr2: 0, out2: 0, sw: {run: 0, t: 0, v0: 0}})});
function capV() { const b = BOARD.find(x => x.pol && cords.some(c => c.some(id => id.startsWith(x.id + '.')))) || BMAP[C32]; return TS.vc ? (TS.vc[b.id] || 0) : 0; }
function swStart() { S.sw = {run: 1, t: 0, v0: capV()}; }
let capSig = '', lastDraw = 0;
function tick(now) {
  const dt = Math.min(0.1, (now - (lastT || now)) / 1000); lastT = now;
  if (S.sw.run) S.sw.t += dt;
  // capacitor experiments: the stopwatch restarts by itself whenever the RC loop changes (switching on, or closing the discharge loop)
  if (E.cap) { const sig = JSON.stringify([cords, on(1), on(2)]); if (sig !== capSig) { if (capSig) swStart(); capSig = sig; } }
  solveNow(dt); if (now - lastDraw > 50) { lastDraw = now; draw(); } requestAnimationFrame(tick);
}
function renderAll() {
  if (!XM) $('fexp').innerHTML = EXPS.map(x => `<option value="${x.id}"${x === E ? ' selected' : ''}>${xesc(tx(x.t[0], x.t[1]))}</option>`).join('');
  if (!XM) $('fnote').textContent = tx(E.n[0], E.n[1]); table(); draw(); if (G.list) { G.list = stepsFor(E); guideUI(); }
}

/* ---------------- exam mode ----------------
   A clean bench with nothing from earlier visits: no auto-wiring, no step-by-step guide, no wiring checklist,
   no readings table and nothing is saved. The task is shown on top; "Submit the answer" reads the multimeter
   that is set to the task's quantity and sends its reading (in the task's unit) to the exam page, then locks. */
function examMode(T) {
  E = EXPS.find(x => x.id === 'free') || EXPS[0]; rows = []; cords = []; S = init();
  window.__mhkExam = 1;
  const css = document.createElement('style');
  css.textContent = `body.fexam>*:not(main):not(.xlock):not(script):not(style),body.fexam main>*:not(#fl),body.fexam #fexp,body.fexam label:has(#fexp),body.fexam #fauto,body.fexam .gbar,body.fexam #fnote,body.fexam .mgrid,body.fexam #prelab,body.fexam a{display:none!important}
  body.fexam main{padding-top:6px}.xtask{position:sticky;top:0;z-index:20;background:#0f2633;color:#e6f3fb;border:1px solid #1f5068;border-radius:14px;padding:10px 12px;margin:0 0 8px;line-height:1.8}
  .xtask button{font:inherit;font-weight:700;min-height:40px;padding:0 16px;border-radius:10px;border:0;background:#1f7a4d;color:#fff;cursor:pointer}.xlock{position:fixed;inset:0;z-index:99;background:rgba(8,20,28,.82);color:#fff;display:grid;place-items:center;font-size:22px;text-align:center;padding:20px}`;
  document.head.appendChild(css); document.body.classList.add('fexam');
  document.addEventListener('contextmenu', e => e.preventDefault());
  const host = $('fl'); host.insertAdjacentHTML('afterbegin', `<div class="xtask" dir="rtl"><b>📝 ${tx('مهمة الامتحان', 'Exam task')}:</b> ${xesc(T.ar).replace(/([A-Za-z0-9][A-Za-z0-9 .,+−\-×\/Ωµ\[\]]*[A-Za-z0-9\]Ωµ]|[A-Za-z0-9])/g, '<bdi dir="ltr">$1</bdi>')}<br>
    <small>${tx('المطلوب في الجواب', 'Answer read as')}: ${({ohm: tx('مقاومة', 'resistance'), dcv: tx('جهد مستمر', 'DC voltage'), dca: tx('تيار مستمر', 'DC current')})[T.m] || ''} (${xesc(T.u)}) · ${tx('تُقرأ القيمة من الملتيميتر المضبوط على هذا النوع من القياس.', 'The value is read from the multimeter set to this kind of measurement.')}</small>
    <div style="margin-top:6px"><button type="button" id="xsend">✅ ${tx('تسليم الجواب', 'Submit the answer')}</button></div></div>`);
  addEventListener('blur', () => { try { parent.postMessage({t: 'mhk-sim-blur'}, location.origin); } catch (e) {} });
  const U = String(T.u).normalize('NFKC'), conv = U === 'k\u03a9' ? 1e-3 : U === 'mA' ? 1e3 : 1;
  // the circuit must be the task's: exactly the named board parts, each with both ends wired, the supply at the task's
  // voltage (supply 2 unused), and no supply at all for a resistance task. Otherwise the answer is sent empty.
  const fits = () => {
    const used = new Set(), ends = {};
    cords.forEach(c => c.forEach(id => { const b = id.split('.')[0]; if (BMAP[b]) { used.add(b); (ends[b] = ends[b] || new Set()).add(id); } }));
    const need = new Set(T.parts || []);
    if (need.size && (used.size !== need.size || [...need].some(b => !used.has(b) || ends[b].size < 2))) return false;
    { const f = nets(); if ([...need].some(b => new Set([...ends[b]].map(id => f(id))).size < 2)) return false; }   // both ends on different nodes
    const sup = n => cords.some(c => c.some(id => id.startsWith('S' + n)));
    if (sup(2)) return false;
    if (T.v == null) return !sup(1);
    return sup(1) && Math.abs(S.V1 - T.v) < 0.02 && S.I1 >= 0.05;   // a current limit near the answer would make the supply do the work
  };
  const readFor = () => {
    solveNow(0.01);
    for (const k of ['M1', 'M2']) {
      const used = j => cords.some(c => c.includes(k + '.' + j)), r = meter(k);
      if (!r || r.dial.m !== T.m || !used('COM')) continue;
      if (T.m === 'dca' ? !(used('mA') || used('A')) : !used('V')) continue;
      if (r.ol || !isFinite(r.read) || (T.m === 'ohm' && r.live)) return null;
      const shown = parseFloat(VL.dmmText(r)); if (!isFinite(shown)) return null;
      return {v: Math.abs(shown / r.dial.k) * conv, ok: fits()};          // the value as the display shows it, in the task's unit
    }
    return null;
  };
  let sent = 0;
  const send = rd => { if (sent) return; sent = 1; $('xsend').disabled = true;
    try { parent.postMessage({t: 'mhk-sim', id: T.id, v: rd && rd.ok ? rd.v : null}, location.origin); } catch (e) {}
    document.body.insertAdjacentHTML('beforeend', `<div class="xlock">🔒 ${tx('سُلِّم الجواب وقُفل المحاكي.', 'Answer submitted; the simulator is locked.')}</div>`); };
  addEventListener('message', e => { if (e.source === parent && e.origin === location.origin && e.data && e.data.t === 'mhk-sim-collect') send(readFor()); });
  $('xsend').onclick = () => {
    if (sent) return;
    const rd = readFor(), v = rd ? rd.v : null;
    window.LABASK.yes(v == null ? tx('لا يقرأ أيّ ملتيميتر مضبوط على نوع القياس المطلوب قيمة صالحة الآن. تسليم المهمة دون قيمة؟', 'No multimeter set to the asked quantity shows a valid reading now. Submit without a value?')
      : !rd.ok ? tx('الدائرة لا تطابق المهمة المطلوبة (القطع المذكورة فقط، كلٌّ بطرفيه على نقطتين مختلفتين، والمجهز على الجهد المطلوب دون تحديد للتيار). إن سلّمت الآن يُحسب الجواب خاطئاً. تسليم؟', 'The circuit does not match the task (only the named parts, each across two different nodes, the supply at the task voltage with no current limit). Submitting now counts as wrong. Submit?')
      : tx(`ستُسلَّم القراءة ${+v.toPrecision(4)} ${T.u}، ولا يمكن تعديلها بعد التسليم. متابعة؟`, `The reading ${+v.toPrecision(4)} ${T.u} will be submitted and cannot be changed. Go on?`), () => send(rd));
  };
}
document.addEventListener('DOMContentLoaded', () => {
  if (!$('fpanel')) return;
  if (/[?&]exam=1/.test(location.search) && window.parent === window) { $('fl').innerHTML = `<p class="note" style="font-size:18px">${tx('هذه مهمة امتحان: تُؤدّى من شاشة الامتحان فقط.', 'This is an exam task: it is done from the exam screen only.')}</p>`; return; }
  // exam mode (الامتحان الأونلاين المدمج بالمحاكي): opened inside the exam page with ?exam=1&task=…
  const XQ = new URLSearchParams(location.search), XT = (() => { try { return XQ.get('exam') && window.parent !== window ? JSON.parse(decodeURIComponent(escape(atob(XQ.get('task') || '')))) : null; } catch (e) { return null; } })();
  const d = XM ? XM.state : store.get('mhk-flab2', {}); E = EXPS.find(x => x.id === (XM ? XM.q.e : d.e)) || EXPS[0]; rows = d.rows || []; if (d.S) Object.assign(S, d.S, {pwr1: 0, out1: 0, pwr2: 0, out2: 0, f1: 0, f2: 0, sw: {run: 0, t: 0, v0: 0}});
  cords = (d.cords || []).filter(([a, b]) => JX[a] && JX[b]);
  const qe = !XM && new URLSearchParams(location.search).get('e'); if (qe) { const m = EXPS.find(x => x.id === qe) || EXPS.find(x => x.id.startsWith(qe)); if (m) E = m; }
  if (XT) examMode(XT);
  const warn = () => { snd('warn'); $('fstat').insertAdjacentHTML('afterbegin', `<span class="chip bad">🔒 ${tx('أطفئ OUTPUT في المجهزين قبل تغيير الأسلاك', 'Switch both supplies’ OUTPUT off before changing cords')}</span>`); };
  const live = anyOn;
  let drag = null;
  const P = $('fpanel');
  const svgPt = e => { const r = P.getBoundingClientRect(); return {k: 2000 / r.width}; };
  P.addEventListener('pointerdown', e => {
    sndInit(); const t = e.target;
    const pb = t.closest('.pwr'); if (pb) { const n = pb.dataset.n; S['pwr' + n] ^= 1; if (!S['pwr' + n]) S['out' + n] = 0; snd(S['pwr' + n] ? 'pwrOn' : 'pwrOff'); if (!anyPwr()) humStop(); dirty = true; return; }
    const ob = t.closest('.outb'); if (ob) { const n = ob.dataset.n; if (!S['pwr' + n]) return; S['out' + n] ^= 1; snd(S['out' + n] ? 'outOn' : 'outOff'); dirty = true; return; }
    const kb = t.closest('.kb'); if (kb) { const k = kb.dataset.k; setVal(k, S[baseK(k)] + LIM[k][2] * +kb.dataset.d); return; }
    const kn = t.closest('.knob,.pknob'); if (kn) { drag = {k: kn.dataset.k, y: e.clientY, x: e.clientX, v: S[baseK(kn.dataset.k)], s: svgPt(e).k}; P.setPointerCapture(e.pointerId); return; }
    const ds = t.closest('.disp'); if (ds) { const k = ds.dataset.k, u = k[0] === 'V' ? 'V' : 'A'; if (XM || window.__mhkExam) return (XM ? XM.ask : window.LABASK.value)(tx(`القيمة الجديدة (${u})`, `New value (${u})`), S[k], x => setVal(k, x)); const v = prompt(tx(`القيمة الجديدة (${u})`, `New value (${u})`), S[k]); if (v !== null && v.trim() !== '' && isFinite(+v)) { setVal(k, +v); } return; }
    const dp = t.closest('.dpos'); if (dp) { const k = dp.dataset.m; if (S[k] !== dp.dataset.d) { S[k] = dp.dataset.d; snd('dial'); dirty = true; save(); } return; }
    const ms = t.closest('.mstep'); if (ms) { const k = ms.dataset.m, L2 = DORDER, i = L2.indexOf(S[k]); S[k] = L2[(i + +ms.dataset.d + L2.length) % L2.length]; snd('dial'); dirty = true; save(); return; }
    const kq = t.closest('.kn'); if (kq) { const k = kq.dataset.m, i = DORDER.indexOf(S[k]); S[k] = DORDER[(i + 1) % DORDER.length]; snd('dial'); dirty = true; save(); return; }
    if (t.closest('.swst')) { if (S.sw.run) S.sw.run = 0; else { S.sw.run = 1; S.sw.v0 = capV(); } snd('btn'); return; }
    if (t.closest('.swrs')) { S.sw = {run: 0, t: 0, v0: capV()}; snd('btn'); return; }
    const cd = t.closest('.fcord'); if (cd) { selCord = +cd.dataset.k; pick = null; $('fdel').hidden = false; return; }
    const j = t.closest('.fj'); if (!j) { pick = null; selCord = -1; $('fdel').hidden = true; return; }
    if (live()) return warn();
    const id = j.dataset.j; if (!pick) { pick = id; snd('pick'); return; }
    if (pick !== id) { const f0 = nets(), b0 = E.w.filter(([a, c]) => f0(a) === f0(c)).length; cords.push([pick, id]); save(); dirty = true;
      const f1 = nets(), b1 = E.w.filter(([a, c]) => f1(a) === f1(c)).length; snd(XM ? 'plug' : E.w.length && b1 === E.w.length && b1 > b0 ? 'done' : b1 > b0 ? 'ok' : 'plug'); }
    pick = null;
  });
  P.addEventListener('pointermove', e => { if (!drag) return; const dy = (drag.y - e.clientY) * drag.s, dx = (e.clientX - drag.x) * drag.s, d = (Math.abs(dy) > Math.abs(dx) ? dy : dx); const k = drag.k, span = LIM[k][3] || (LIM[k][1] - LIM[k][0]); setVal(k, drag.v + d / 400 * span); });
  const end = () => { drag = null; }; P.addEventListener('pointerup', end); P.addEventListener('pointercancel', end);
  P.addEventListener('wheel', e => { const kn = e.target.closest('.knob,.pknob'); if (!kn) return; e.preventDefault(); const k = kn.dataset.k; setVal(k, S[baseK(k)] - Math.sign(e.deltaY) * LIM[k][2]); }, {passive: false});
  $('fstat').addEventListener('click', e => { const b = e.target.closest('.fuse'); if (b) { S[b.dataset.k === 'M1' ? 'f1' : 'f2'] = 0; dirty = true; snd('btn'); } });
  $('fdel').onclick = () => { if (live()) return warn(); if (selCord >= 0) { cords.splice(selCord, 1); snd('unplug'); selCord = -1; $('fdel').hidden = true; dirty = true; save(); } };
  if (!XM) $('fexp').onchange = e => { E = EXPS.find(x => x.id === e.target.value); capSig = ''; save(); gReset(); renderAll(); if (window.XLABR) window.XLABR.onExp(); };
  if (!XM) { $('fnext').onclick = () => { sndInit(); gNext(); }; $('fprev').onclick = gPrev; }
  if (!XM) $('fauto').onclick = () => { if (live()) return warn(); window.dispatchEvent(new Event('lab-help')); const st = E.set || {}; Object.entries(st).forEach(([k, v]) => { S[k] = v; }); cords = E.w.map(p => p.slice()); if (!E.keepCap) TS = {}; capSig = E.cap ? '#' : ''; dirty = true; snd('plug'); setTimeout(() => snd('plug'), 90); save(); renderAll(); };
  $('fclear').onclick = () => { if (live()) return warn(); if (window.__mhkExam) return cords.length && window.LABASK.yes(tx('إزالة كل الأسلاك؟', 'Remove all cords?'), () => { cords = []; snd('unplug'); dirty = true; draw(); }); if (cords.length && !confirm(tx('إزالة كل الأسلاك؟', 'Remove all cords?'))) return; cords = []; window.dispatchEvent(new Event('lab-clear')); snd('unplug'); dirty = true; save(); draw(); };
  $('frec').onclick = record;
  $('frst').onclick = () => { rows = rows.filter(r => r.e !== E.id); save(); table(); if (window.XLABR) window.XLABR.onClear(); };
  if (!XM) $('fcsv').onclick = () => { if (window.XLABR) return window.XLABR.excel(); const R2 = rows.filter(r => r.e === E.id), head = E.cols.map(c => `${tx(c.ar, c.en)}${c.u ? ' (' + c.u + ')' : ''}`).concat(E.th ? E.cols.map(c => tx('نظري ', 'theory ') + tx(c.ar, c.en)) : []);
    const csv = [head.join(',')].concat(R2.map(r => r.v.map(fmtN).concat(E.th ? (r.th || []).map(fmtN) : []).join(','))).join('\n'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], {type: 'text/csv'})); a.download = 'measurements-' + E.id + '.csv'; a.click(); };
  const sb = () => { $('fsnd').innerHTML = (SND.on ? '🔊 ' : '🔇 ') + bi('الصوت', 'Sound'); }; sb();
  $('fsnd').onclick = () => { SND.on = SND.on ? 0 : 1; store.set('mhk-flab-snd', SND.on); if (SND.on) { sndInit(); if (anyPwr()) humStart(); snd('btn'); } else humStop(); sb(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) humStop(); else if (anyPwr() && SND.on && SND.ac) humStart(); });
  $('fzin').onclick = () => { viewK = Math.min(2.5, viewK * 1.25); P.style.width = (100 * viewK) + '%'; };
  $('fzout').onclick = () => { viewK = Math.max(1, viewK / 1.25); P.style.width = (100 * viewK) + '%'; };
  new MutationObserver(renderAll).observe(document.documentElement, {attributes: true, attributeFilter: ['data-lang']});
  if (XM) xmStart(d);
  renderAll(); gReset(); requestAnimationFrame(tick);
});

/* ---------------- experiment report (assets/xlab-report.js) ---------------- */
const FTH = {
  e01: [['التعرّف على أجهزة القياس: قياس الجهد والمقاومة والتيار بالملتيميتر ومقارنتها بالقيم الاسمية.', 'Get to know the meters: measure voltage, resistance and current and compare them with the nominal values.'],
    ['الفولتميتر يُربط على التوازي وممانعته الداخلية كبيرة جداً (10 MΩ) فلا يغيّر الدائرة. الأميتر يُربط على التوالي ومقاومته صغيرة جداً، لذلك وضعه على التوازي مع مصدر يعني قصراً يحرق المصهر. الأوميتر يمرر تياراً صغيراً من بطاريته ويقيس الجهد، فيجب أن تكون الدائرة مطفأة. دقة القراءة تتحدد بالتدريج: اختر أصغر تدريج أكبر من القيمة المتوقعة.', 'A voltmeter goes in parallel and has a very high input resistance (10 MΩ), so it does not disturb the circuit. An ammeter goes in series and has a very small resistance, so placing it across a source is a short that blows the fuse. An ohmmeter drives a small current from its own battery and reads the voltage, so the circuit must be dead. Resolution depends on the range: choose the smallest range above the expected value.']],
  e02: [['قراءة الترميز اللوني وقياس المقاومة المكافئة لربط التوالي والتوازي والربط المختلط.', 'Read the colour code and measure the equivalent resistance of series, parallel and mixed connections.'],
    ['التوالي: Req = R1 + R2 + … والتيار نفسه في كل المقاومات. التوازي: 1/Req = 1/R1 + 1/R2 + … والجهد نفسه على كل المقاومات، والمكافئة أصغر من أصغر مقاومة. في الربط المختلط تُختزل الدائرة خطوة خطوة من الأبعد نحو المصدر. سماحية المقاومات (±5% للشريط الذهبي) تفسر الفرق بين المقاس والاسمي.', 'Series: Req = R1 + R2 + … with the same current everywhere. Parallel: 1/Req = 1/R1 + 1/R2 + … with the same voltage, and Req is below the smallest resistor. A mixed network is reduced step by step from the far end towards the source. Resistor tolerance (±5 % for a gold band) explains the difference between measured and nominal.']],
  e03: [['التحقق من قانون أوم ورسم العلاقة بين الجهد والتيار لمقاومة ثابتة.', "Verify Ohm's law and plot voltage against current for a fixed resistor."],
    ['قانون أوم: V = I × R. للمقاومة الخطية تكون العلاقة بين V وI خطاً مستقيماً يمر بنقطة الأصل وميله يساوي R، والقدرة المبددة P = V × I = I²R.', "Ohm's law: V = I × R. For a linear resistor V against I is a straight line through the origin with slope R, and the power dissipated is P = V × I = I²R."]],
  e04: [['حساب تيارات العُرى في دائرة بمصدرين ومقارنتها بالقياس.', 'Calculate mesh currents in a two-source circuit and compare them with the measurement.'],
    ['تحليل العرى: نفرض تياراً لكل عروة مغلقة ونطبق قانون كيرشوف للجهد عليها، فنحصل على معادلات خطية بعدد العرى. التيار في الفرع المشترك يساوي الفرق بين تياري العروتين.', "Mesh analysis: assign a current to each loop and apply Kirchhoff's voltage law around it, giving one linear equation per loop. The current in a shared branch is the difference of the two mesh currents."]],
  e05: [['التحقق من قانوني كيرشوف للجهد والتيار.', "Verify Kirchhoff's voltage and current laws."],
    ['قانون الجهد (KVL): مجموع الجهود حول أي مسار مغلق يساوي صفراً، أي أن جهد المصدر يساوي مجموع هبوط الجهد على المقاومات. قانون التيار (KCL): مجموع التيارات الداخلة إلى عقدة يساوي مجموع الخارجة منها.', 'KVL: the voltages around any closed path add to zero, so the source voltage equals the sum of the drops. KCL: the currents entering a node equal the currents leaving it.']],
  e06: [['إيجاد مكافئ نورتن (IN وRN) لدائرة وحساب تيار الحمل منه.', "Find a circuit's Norton equivalent (IN and RN) and use it to predict the load current."],
    ['أي دائرة خطية بين طرفين تكافئ مصدر تيار IN على التوازي مع مقاومة RN. IN هو تيار القصر بين الطرفين، وRN هي المقاومة المرئية بين الطرفين بعد قصر مصادر الجهد. تيار الحمل: IL = IN × RN / (RN + RL).', 'Any linear two-terminal circuit is equivalent to a current source IN in parallel with RN. IN is the short-circuit current between the terminals; RN is the resistance seen with voltage sources shorted. Load current: IL = IN × RN / (RN + RL).']],
  e07: [['إيجاد مكافئ ثيفنن (Vth وRth) والتحقق من نظرية نقل القدرة القصوى.', "Find the Thevenin equivalent (Vth and Rth) and verify the maximum power transfer theorem."],
    ['أي دائرة خطية تكافئ مصدر جهد Vth على التوالي مع Rth. Vth هو جهد الدائرة المفتوحة وRth = Vth / IN. تكون القدرة على الحمل أكبر ما يمكن عندما RL = Rth وقيمتها Pmax = Vth² / (4 Rth)، والكفاءة عندها 50%.', 'Any linear circuit is equivalent to a voltage source Vth in series with Rth. Vth is the open-circuit voltage and Rth = Vth / IN. The load power peaks when RL = Rth, at Pmax = Vth² / (4 Rth), with 50 % efficiency.']],
  e08: [['التحقق من نظرية التراكب في دائرة بمصدرين.', 'Verify the superposition theorem in a two-source circuit.'],
    ['في الدائرة الخطية، الاستجابة لعدة مصادر تساوي مجموع الاستجابات لكل مصدر وحده بعد قصر مصادر الجهد الأخرى (وفتح مصادر التيار). التراكب يصح للجهد والتيار ولا يصح للقدرة لأنها تتناسب مع مربع التيار.', 'In a linear circuit the response to several sources is the sum of the responses to each source alone, with the other voltage sources shorted (current sources opened). It holds for voltage and current, not for power, which goes as current squared.']],
  e09: [['قياس مقاومة مجهولة بقنطرة ويتستون.', 'Measure an unknown resistance with a Wheatstone bridge.'],
    ['تتزن القنطرة عندما يصبح تيار الكاشف صفراً، وعندها R1 / R2 = R3 / Rx، أي Rx = R2 × R3 / R1. الطريقة دقيقة لأنها تعتمد على قراءة صفر ولا تتأثر بدقة المصدر.', 'The bridge balances when the detector current is zero; then R1 / R2 = R3 / Rx, so Rx = R2 × R3 / R1. The method is accurate because it relies on a null reading and not on the source accuracy.']],
  e10: [['حساب جهود العُقد ومقارنتها بالقياس.', 'Calculate node voltages and compare them with the measurement.'],
    ['تحليل العقد: نختار عقدة مرجعية (أرضي) ونطبق قانون كيرشوف للتيار على كل عقدة أخرى، فيكتب كل تيار فرع بدلالة فرق جهدي طرفيه مقسوماً على المقاومة.', "Nodal analysis: pick a reference node and apply KCL at every other node, writing each branch current as the voltage difference across it divided by its resistance."]],
  e11: [['التحقق من نظرية ملمان لعدة مصادر على التوازي.', "Verify Millman's theorem for several sources in parallel."],
    ['عدة فروع متوازية، كل منها مصدر Ek مع مقاومة Rk، تكافئ مصدراً واحداً: V = (Σ Ek / Rk) / (Σ 1 / Rk) مع مقاومة 1 / Σ(1/Rk).', 'Parallel branches, each a source Ek with a resistor Rk, are equivalent to one source V = (Σ Ek / Rk) / (Σ 1 / Rk) with resistance 1 / Σ(1/Rk).']],
  e12: [['التحقق من نظرية التبادل.', 'Verify the reciprocity theorem.'],
    ['في الدائرة الخطية ذات المصدر الواحد، إذا وُضع مصدر الجهد في فرع وقِيس التيار في فرع آخر، ثم بودل مكانا المصدر والأميتر، تبقى قراءة التيار نفسها.', 'In a linear single-source circuit, if the voltage source sits in one branch and the current is read in another, swapping the source and the ammeter gives the same current.']],
  e13: [['التحقق من تحويل المصادر بين مصدر جهد ومصدر تيار.', 'Verify source transformation between a voltage source and a current source.'],
    ['مصدر جهد E على التوالي مع R يكافئ مصدر تيار I = E / R على التوازي مع R نفسها، ويعطيان الجهد والتيار نفسيهما لأي حمل.', 'A voltage source E in series with R is equivalent to a current source I = E / R in parallel with the same R; both give the same load voltage and current for any load.']],
  e14: [['رسم منحني شحن وتفريغ المتسعة وإيجاد ثابت الزمن.', 'Plot the charge and discharge curves of a capacitor and find the time constant.'],
    ['الشحن: Vc = E (1 − e^(−t/τ)). التفريغ: Vc = V0 e^(−t/τ). ثابت الزمن τ = R × C، وبعد τ يصل الجهد 63.2% من النهاية عند الشحن ويهبط إلى 36.8% عند التفريغ، وبعد 5τ تعتبر العملية منتهية.', 'Charging: Vc = E (1 − e^(−t/τ)). Discharging: Vc = V0 e^(−t/τ). The time constant τ = R × C; after τ the voltage reaches 63.2 % (charging) or falls to 36.8 % (discharging), and after 5τ the process is complete.']],
  e15: [['التحقق من نظرية التعويض.', 'Verify the compensation theorem.'],
    ['إذا تغيرت مقاومة فرع بمقدار ΔR وكان تيارها الأصلي I، فإن تغيرات التيارات في الدائرة تساوي ما ينتجه مصدر تعويض ΔV = I × ΔR موضوع في ذلك الفرع وحده (مع قصر المصادر الأصلية).', 'If a branch resistance changes by ΔR while carrying I, the changes in all currents equal those produced by a compensation source ΔV = I × ΔR placed in that branch alone, with the original sources shorted.']],
  free: [['تجربة حرة على المنضدة.', 'A free experiment on the bench.'], ['', '']]
};

function fCircuit(e) {
  if (!e.w || !e.w.length) return null;
  const par = {}, f = x => (par[x] === undefined || par[x] === x ? (par[x] = x) : (par[x] = f(par[x])));
  const key = id => TERM(id).join(':');
  const jacks = new Set(e.w.flat());
  e.w.forEach(([a, b]) => { par[f(key(a))] = f(key(b)); });
  const used = new Set([...jacks].map(id => TERM(id)[0])), st = e.set || {}, els = [];
  const node = (c, t) => f(c + ':' + t);
  ['S1', 'S2'].forEach((k, i) => { if (used.has(k)) { const v = st['V' + (i + 1)]; els.push({id: k, kind: 'vdc', a: node(k, 0), b: node(k, 1), label: 'E' + (i + 1), sub: v != null ? `${v} V` : tx('مجهز ' + (i + 1), 'supply ' + (i + 1))}); } });
  ['M1', 'M2'].forEach(k => {
    if (!used.has(k)) return;
    const t = [0, 1, 2, 3].filter(n => [...jacks].some(j => { const T2 = TERM(j); return T2[0] === k && T2[1] === n; }));
    if (t.length < 2) return;
    const d = VL.DIALS[st[k] || S[k]] || {m: 'dcv'}, kind = {dcv: 'V', acv: 'V', dca: 'A', aca: 'A', ohm: 'O', hz: 'Hz'}[d.m] || 'box';
    const plus = t.find(n => n !== 2), minus = t.includes(2) ? 2 : t.find(n => n !== plus);
    els.push({id: k, kind, a: node(k, plus), b: node(k, minus), label: MN(k), sub: DNAME(st[k] || S[k])});
  });
  BOARD.forEach(b => {
    if (!used.has(b.id)) return;
    const kind = b.kind === 'res' ? 'res' : b.kind === 'pot' ? 'pot' : b.kind === 'cap' ? (b.pol ? 'capp' : 'cap') : b.kind === 'dio' ? 'diode' : b.kind === 'zen' ? 'zener' : 'box';
    const sub = b.kind === 'res' ? RV(b.val) + 'Ω' : b.kind === 'pot' ? '0–' + RV(b.val) + 'Ω' : b.kind === 'cap' ? fmtC(b.val) : b.kind === 'zen' ? 'Vz ' + b.val + ' V' : '';
    els.push({id: b.id, kind, a: node(b.id, 0), b: node(b.id, 1), label: `[${b.id}]`, sub});
  });
  ['G1', 'G2'].forEach(() => {});
  return {els};
}
const fth = () => FTH[E.id.replace(/[a-z]$/, '')] || FTH[E.id] || FTH.free;
if (window.XLABR) window.XLABR.use({
  id: 'fund', noIdx: true, eid: () => E.id, idx: () => EXPS.indexOf(E) + 1, title: () => E.t, aim: () => fth()[0], theory: () => (fth()[1][0] ? fth()[1] : E.n),
  steps: () => [E.n].concat(stepsFor(E).map(st => st.t)), conn: () => E.w.map(([a, b]) => `${jlab(a)} ↔ ${jlab(b)}`),
  cols: () => { const R0 = rows.find(r => r.e === E.id); return E.cols.map((c, k) => { const abs = (E.tolAbs || {})[c.k]; return {h: [c.ar, c.en], u: c.u || (R0 && R0.units[k]) || '', th: !!E.th && rows.some(r => r.e === E.id && r.th && r.th[k] != null), tol: abs !== undefined ? 0 : 0.05, ta: abs !== undefined ? abs * (c.src === 'meter' ? (U[c.u] || 1) : 1) : 0}; }); },
  rows: () => rows.filter(r => r.e === E.id).map(r => r.v.map((v, k) => [v, r.th ? r.th[k] : null])),
  tasks: () => [...document.querySelectorAll('#fchk li')].map(li => ({ok: li.classList.contains('ok'), t: li.textContent.replace(/^\s*\S+\s*/, '')})),
  circuit: () => fCircuit(E),
  parts: () => [$('fpanel')], step: () => (G.list && G.list[G.i - 1] ? G.list[G.i - 1].t : null)
});
if (!XM) window.FLAB = {fCircuit, gNext, gPrev, get G() { return G; }, on, MG, PS, EXPS, BOARD, J, SND, eqR, buildCirc, record, rowFrom, get S() { return S; }, get RES() { return RES; }, get cords() { return cords; }, set cords(v) { cords = v; dirty = true; }, get E() { return E; }, setE: id => { E = EXPS.find(x => x.id === id); renderAll(); }, get rows() { return rows; }, solveNow};
})();
