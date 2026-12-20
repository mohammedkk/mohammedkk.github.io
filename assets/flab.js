/* Electrical measurements (fundamentals) lab simulator — University of Wasit.
   The bench is the lab's own kit: a UNI-T UTP3315TFL-II triple-output supply, a UT801 bench multimeter (real photo),
   a UNI-T UT60B hand-held meter, and the department's component board (real photo, every banana jack live).
   Circuits are solved by vlab-engine.js (nodal analysis with real meter shunts, 10 MΩ inputs, fuses and CV/CC supplies).
   Designed by Mohammed Hamzah Khudhur. */
(function () {
'use strict';
const $ = id => document.getElementById(id);
const L = () => (document.documentElement.dataset.lang === 'en' ? 1 : 0);
const bi = (a, e) => `<span lang="ar">${a}</span><span lang="en">${e}</span>`;
const tx = (a, e) => (L() ? e : a);
const VL = window.VLAB;
const store = {get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }};
const xesc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/* ---------------- bench geometry (viewBox 2000 × 1450) ---------------- */
const SUP = {x: 20, y: 20};                 // UTP3315TFL-II, 760 × 420
const M1G = {x: 800, y: 40, k: 0.6};        // UT801 photo (1200 × 461) scaled
const M2G = {x: 1250, y: 470};              // UT60B drawing, 340 × 670
const BRD = {x: 20, y: 460};                // component board photo 1200 × 971
const SWG = {x: 1560, y: 36};               // stopwatch

/* component board, traced from the photo: [id, value, left jack, right jack, kind] — photo pixels */
const RV = v => v >= 1e6 ? (v / 1e6) + 'M' : v >= 1e3 ? (v / 1e3) + 'k' : String(v);
const BOARD = [];
(function () {
  const add = (id, kind, val, a, b, extra) => BOARD.push(Object.assign({id, kind, val, a, b}, extra || {}));
  const c1y = [93, 130, 167, 230, 288, 340, 400, 457, 514, 567, 628, 680, 742, 798, 858, 896];
  const c1L = [117, 110, 108, 112, 118, 110, 110, 113, 118, 110, 112, 108, 107, 110, 110, 100];
  const c1R = [214, 207, 203, 201, 207, 203, 200, 202, 212, 212, 207, 207, 217, 210, 207, 200];
  const c1v = [100, 100, 220, 500, 1000, 1000, 1000, 1000, 1200, 1200, 1800, 1800, 2000, 2000, 3300, 25000];
  c1y.forEach((y, k) => add('A' + (k + 1), 'res', c1v[k], [c1L[k], y], [c1R[k], y], (k === 4 || k === 8) ? {noA: 1} : null));
  const c2y = [103, 138, 173, 228, 288, 340, 390, 454, 508, 568, 626, 676, 737, 797, 855, 892, 937];
  const c2L = [268, 265, 265, 271, 268, 271, 265, 259, 251, 242, 259, 261, 273, 270, 268, 265, 272];
  const c2R = [361, 355, 361, 363, 365, 367, 349, 350, 351, 340, 351, 351, 349, 358, 353, 355, 355];
  const c2v = [4000, 5000, 6800, 6800, 6800, 6800, 8000, 8000, 10000, 10000, 10000, 12000, 15000, 15000, 18000, 47000, 56000];
  c2y.forEach((y, k) => add('B' + (k + 1), 'res', c2v[k], [c2L[k], y], [c2R[k], y]));
  const c3 = [[97, 'res', 100e3], [131, 'res', 100e3], [167, 'res', 560e3], [233, 'cap', 10e-9], [291, 'cap', 10e-9], [340, 'cap', 22e-9], [396, 'cap', 22e-9], [452, 'cap', 22e-9],
    [507, 'cap', 100e-9], [563, 'cap', 100e-9], [624, 'cap', 100e-9], [683, 'cap', 220e-9], [740, 'cap', 400e-9], [798, 'cap', 1e-6], [854, 'cap', 1e-6], [891, 'res', 100e3], [937, 'res', 100e3]];
  c3.forEach(([y, kind, v], k) => add('C' + (k + 1), kind, v, [426, y], [519, y]));
  const c4 = [[102, 'cap', 1e-6, 0], [172, 'cap', 2.2e-6, 0], [226, 'cap', 10e-6, 1], [286, 'cap', 32e-6, 1], [341, 'cap', 47e-9, 0], [391, 'dio', 0, 0], [463, 'dio', 0, 0], [517, 'zen', 6.2, 0], [574, 'zen', 9.1, 0], [902, 'res', 33e3, 0], [934, 'res', 33e3, 0]];
  c4.forEach(([y, kind, v, pol], k) => add('D' + (k + 1), kind, v, [578, y], [670, y], pol ? {pol: 1} : null));
  add('P10', 'pot', 10e3, [890, 660], [990, 657], {knob: [940, 712]});
  add('P500', 'pot', 500e3, [737, 852], [840, 852], {knob: [785, 893]});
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
const ORDER60 = ['dca10', 'dca200m', 'dca20m', 'dca2m', 'dca200u', 'hz', 'dio', 'ohm20M', 'ohm2M', 'ohm200k', 'ohm20k', 'ohm2k', 'ohm200', 'dcv200m', 'dcv2', 'dcv20', 'dcv200', 'dcv1000',
  'acv750', 'acv200', 'acv20', 'acv2', 'cap200u', 'cap2u', 'cap20n', 'aca2m', 'aca20m', 'aca200m', 'aca10'];
const DSHORT = id => id === 'dio' ? '→|' : id === 'hz' ? 'Hz' : id.replace(/^ohm|^dcv|^dca|^acv|^aca|^cap/, '').replace('u', 'µ');
const DNAME = id => { const d = VL.DIALS[id]; return `${DSHORT(id)} ${({ohm: 'Ω', dcv: 'V⎓', dca: 'A⎓', acv: 'V~', aca: 'A~', cap: 'F', dio: '', hz: ''})[d.m]}`.trim(); };

/* ---------------- jacks ---------------- */
function jacks() {
  const J = [];
  const s = (id, x, y, c, lab) => J.push({id, x: SUP.x + x, y: SUP.y + y, c, r: 15, lab});
  s('S1+', 290, 392, 'r', '+'); s('S1-', 345, 392, 'b', '−'); s('GND', 425, 392, 'g', '⏚'); s('S2+', 505, 392, 'r', '+'); s('S2-', 560, 392, 'b', '−'); s('S3+', 655, 392, 'r', '+'); s('S3-', 710, 392, 'b', '−');
  [['A', 433], ['mA', 528], ['COM', 627], ['V', 724]].forEach(([k, x]) => J.push({id: 'M1.' + k, x: M1G.x + x * M1G.k, y: M1G.y + 407 * M1G.k, c: k === 'COM' ? 'b' : 'r', r: 17, photo: 1}));
  [['A', 1300], ['mA', 1370], ['COM', 1450], ['V', 1530]].forEach(([k, x]) => J.push({id: 'M2.' + k, x, y: M2G.y + 610, c: k === 'COM' ? 'b' : 'r', r: 15}));
  BOARD.forEach(b => {
    if (!b.noA) J.push({id: b.id + '.a', x: BRD.x + b.a[0], y: BRD.y + b.a[1], r: 18, photo: 1, b: b.id});
    J.push({id: b.id + '.b', x: BRD.x + b.b[0], y: BRD.y + b.b[1], r: 18, photo: 1, b: b.id});
  });
  return J;
}
const J = jacks(), JX = Object.fromEntries(J.map(j => [j.id, j]));
// jack -> engine terminal
const TERM = id => {
  if (/^S[123][+-]$/.test(id)) return ['S' + id[1], id[2] === '+' ? 0 : 1];
  if (id === 'GND') return ['GND', 0];
  const m = /^M([12])\.(A|mA|COM|V)$/.exec(id); if (m) return ['M' + m[1], {A: 0, mA: 1, COM: 2, V: 3}[m[2]]];
  const [b, e] = id.split('.'), B = BMAP[b];
  if (B && B.pol) return [b, e === 'b' ? 0 : 1];   // electrolytic: right (red) jack is +
  return [b, e === 'a' ? 0 : 1];
};
const jlab = id => {
  if (/^S[123][+-]$/.test(id)) return `CH${id[1]} ${id[2] === '+' ? '+' : '−'}` + (id[1] === '3' ? ' (5V)' : '');
  if (id === 'GND') return 'GND';
  const m = /^M([12])\.(A|mA|COM|V)$/.exec(id); if (m) return `${m[1] === '1' ? 'UT801' : 'UT60B'} ${{A: '10A', mA: 'mA', COM: 'COM', V: 'VΩ'}[m[2]]}`;
  const [b, e] = id.split('.'), B = BMAP[b]; if (!B) return id;
  const v = B.kind === 'res' ? RV(B.val) + 'Ω' : B.kind === 'cap' ? fmtC(B.val) : B.kind === 'pot' ? '0–' + RV(B.val) + 'Ω' : B.kind === 'dio' ? tx('دايود', 'Diode') : 'Zener ' + B.val + 'V';
  return `${v} [${b}] ${B.pol ? (e === 'b' ? '+' : '−') : (e === 'a' ? tx('يسار', 'L') : tx('يمين', 'R'))}`;
};
const fmtC = v => v >= 1e-6 ? +(v * 1e6).toPrecision(3) + 'µF' : +(v * 1e9).toPrecision(3) + 'nF';

/* ---------------- state ---------------- */
const init = () => ({pwr: 0, out: 0, V1: 0, I1: 0.5, V2: 0, I2: 0.5, M1: 'dcv20', M2: 'dcv20', f1: 0, f2: 0, P10: 50, P500: 50, sw: {run: 0, t: 0, v0: 0}});
let S = init(), E, cords = [], pick = null, selCord = -1, rows = [], RES = null, dirty = true, TS = {}, viewK = 1, lastT = 0, sigPrev = '';

/* ---------------- circuit ---------------- */
function buildCirc(ideal) {
  const used = new Set(); cords.forEach(c => c.forEach(id => used.add(TERM(id)[0])));
  const comps = [], wires = [];
  if (!ideal && S.pwr && S.out) {
    if (used.has('S1')) comps.push({id: 'S1', type: 'supply', val: S.V1, ilim: S.I1});
    if (used.has('S2')) comps.push({id: 'S2', type: 'supply', val: S.V2, ilim: S.I2});
    if (used.has('S3')) comps.push({id: 'S3', type: 'supply', val: 5, ilim: 3});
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
  comps.push({id: 'GND', type: 'node'});
  // every source and meter sits a gigaohm from the bench earth, so separate loops never float numerically
  comps.push({id: 'E0', type: 'node'});
  ['S1', 'S2', 'S3', 'M1', 'M2'].forEach(k => { if (comps.some(c => c.id === k)) { comps.push({id: 'lk' + k, type: 'resistor', val: 1e9}); wires.push({a: {c: 'lk' + k, t: 0}, b: {c: k, t: k[0] === 'S' ? 1 : 2}}, {a: {c: 'lk' + k, t: 1}, b: {c: 'E0', t: 0}}); } });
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
X('e01a', ['1-أ قياس الجهد بالفولتميتر', '1a Measuring voltage'], ['صِل مخرج CH1 بالملتيميتر UT60B على تدريج 20V⎓ (المجس الأحمر في VΩ والأسود في COM). شغّل المجهز واضغط OUTPUT، ثم غيّر جهد CH1 (2، 4، 6، 8، 10V) وسجّل قراءة الملتيميتر مقابل قراءة شاشة المجهز.', 'Connect CH1 to the UT60B on the 20 V⎓ range (red lead in VΩ, black in COM). Switch the supply on and press OUTPUT, then set CH1 to 2, 4, 6, 8, 10 V and record the meter against the supply display.'],
  [['S1+', 'M2.V'], ['S1-', 'M2.COM']], {M2: 'dcv20', V1: 2, I1: 0.5}, [col('V1', 'جهد المجهز', 'Supply set', 'V', 'V1'), mcol('M2', 'قراءة الفولتميتر', 'Voltmeter', 'V')], c => ({M2: c.V1}));
X('e01b', ['1-ب قياس المقاومة بالأوميتر', '1b Measuring resistance'], ['صِل الملتيميتر UT60B على طرفي المقاومة 1kΩ [A6] من لوحة القطع، والدائرة غير موصولة بأي مصدر. اختر تدريج 2k Ω. انقل المجسين إلى مقاومات أخرى وقارن القراءة بقيمة الترميز اللوني.', 'Put the UT60B across the 1 kΩ resistor [A6] on the component board, with no source connected. Use the 2k Ω range. Move the leads to other resistors and compare with the colour code.'],
  [['M2.V', R1 + '.a'], ['M2.COM', R1 + '.b']], {M2: 'ohm2k'}, [mcol('M2', 'المقاومة المقاسة', 'Measured R', 'kΩ')], () => ({M2: eqR('M2.V', 'M2.COM')}), {rmeas: 'M2'});
X('e01c', ['1-ج قياس التيار بالأميتر', '1c Measuring current'], ['الأميتر يُربط على التوالي: من CH1+ إلى مقبس mA في UT801، ومن COM إلى المقاومة 1kΩ، ومن طرفها الآخر إلى CH1−. اختر تدريج 20mA⎓. لا تضع المجس في mA وأنت تقيس جهداً: هذا قصر يحرق المصهر.', 'The ammeter goes in series: CH1+ to the UT801 mA jack, COM to the 1 kΩ resistor, its other end to CH1−. Use 20 mA⎓. Never leave the lead in mA while measuring voltage: it is a short that blows the fuse.'],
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
X('e03', ['3 قانون أوم', "3 Ohm's law"], ['المجهز CH1 ← أميتر UT801 (20mA⎓) ← المقاومة 1kΩ ← CH1−، والفولتميتر UT60B على طرفي المقاومة. غيّر الجهد من 0 إلى 10V بخطوة 2V وسجّل V وI، ثم ارسم V مقابل I: الميل = R.', 'CH1 → UT801 ammeter (20 mA⎓) → 1 kΩ → CH1−, with the UT60B across the resistor. Step the voltage 0–10 V in 2 V steps, record V and I and plot V against I: the slope is R.'],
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
X('e05a', ['5-أ قانون كيرشوف للجهد', "5a Kirchhoff's voltage law"], ['R1 = 1kΩ على التوالي مع (R2 = 2kΩ ∥ R3 = 3.3kΩ) على CH1 = 12V. UT60B يقيس جهد R1 وUT801 (على 20V⎓) يقيس جهد R2. مجموع الجهدين = جهد المصدر.', 'R1 = 1 kΩ in series with (R2 = 2 kΩ ∥ R3 = 3.3 kΩ) on CH1 = 12 V. The UT60B reads V(R1) and the UT801 (20 V⎓) reads V(R2). The two drops add up to the source.'],
  [['S1+', R1 + '.a'], [R1 + '.b', R2 + '.a'], [R1 + '.b', R3 + '.a'], [R2 + '.b', 'S1-'], [R3 + '.b', 'S1-'], ['M2.V', R1 + '.a'], ['M2.COM', R1 + '.b'], ['M1.V', R2 + '.a'], ['M1.COM', R2 + '.b']],
  {M1: 'dcv20', M2: 'dcv20', V1: 12, I1: 0.5}, [col('V1', 'E', 'E', 'V', 'V1'), mcol('M2', 'V(R1)', 'V(R1)', 'V'), mcol('M1', 'V(R2)', 'V(R2)', 'V'), col('sum', 'V(R1)+V(R2)', 'V(R1)+V(R2)', 'V', c => c.M1 + c.M2)],
  c => { const k = kir(c.V1); return {M2: k.v1, M1: k.v2, sum: c.V1}; });
X('e05b', ['5-ب قانون كيرشوف للتيار', "5b Kirchhoff's current law"], ['UT801 (20mA⎓) يقيس التيار الكلي I، وUT60B (20mA⎓) يقيس تيار فرع R2. تيار R3 = I − I2. مجموع تياري الفرعين = التيار الداخل للعقدة.', 'The UT801 (20 mA⎓) reads the total current I and the UT60B (20 mA⎓) the R2 branch. I3 = I − I2: the branch currents add up to the current entering the node.'],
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
X('e09', ['9 قنطرة ويتستون', '9 Wheatstone bridge'], ['الذراعان R1 = 1kΩ وR2 = 2kΩ، والمقاومة المجهولة Rx (الـ 1.8kΩ [A11])، والذراع المتغير Rv هو المقاومة 0–10kΩ. الكاشف UT801 على 200mV⎓ بين C وD. غيّر Rv حتى تصبح القراءة صفراً (اتزان)، فتكون Rx = Rv·R1/R2.', 'Ratio arms R1 = 1 kΩ and R2 = 2 kΩ, the unknown Rx (the 1.8 kΩ [A11]) and the 0–10 kΩ pot as Rv. The UT801 on 200 mV⎓ is the detector between C and D. Turn Rv until it reads zero (balance): Rx = Rv·R1/R2.'],
  [['S1+', R1 + '.a'], ['S1+', R2 + '.a'], [R1 + '.b', R18 + '.a'], [R2 + '.b', 'P10.a'], [R18 + '.b', 'S1-'], ['P10.b', 'S1-'], ['M1.V', R1 + '.b'], ['M1.COM', R2 + '.b']],
  {M1: 'dcv200m', V1: 5, I1: 0.5}, [mcol('M1', 'V(CD)', 'V(CD)', 'mV'), col('Rv', 'Rv (بالأوميتر)', 'Rv (ohmmeter)', 'kΩ', c => c.P10), col('Rx', 'Rx = Rv·R1/R2', 'Rx = Rv·R1/R2', 'kΩ', c => c.P10 * NOM(R1) / NOM(R2))],
  c => ({M1: 0, Rx: NOM(R18)}), {tolAbs: {M1: 0.005}});
// 10 — nodal analysis
const nodal = (V1, V2) => { const a = NOM(R1), b = NOM(R2), d = NOM(R3), e = NOM(R4), f = NOM(R5);
  const g11 = 1 / a + 1 / b + 1 / d, g12 = -1 / d, g22 = 1 / d + 1 / e + 1 / f, i1 = V1 / a, i2 = V2 / f, det = g11 * g22 - g12 * g12;
  return {va: (i1 * g22 - g12 * i2) / det, vb: (g11 * i2 - g12 * i1) / det}; };
X('e10', ['10 تحليل العُقد', '10 Nodal analysis'], ['CH1 = 12V عبر R1 = 1kΩ إلى العقدة A، R2 = 2kΩ من A للأرضي، R3 = 3.3kΩ بين A وB، R4 = 4kΩ من B للأرضي، وCH2 = 6V عبر R5 = 5kΩ إلى B. UT801 يقيس VA وUT60B يقيس VB. اكتب معادلتي العقدتين وقارن.', 'CH1 = 12 V through R1 = 1 kΩ to node A, R2 = 2 kΩ A–common, R3 = 3.3 kΩ A–B, R4 = 4 kΩ B–common, CH2 = 6 V through R5 = 5 kΩ to B. The UT801 reads VA and the UT60B VB. Write both node equations and compare.'],
  [['S1+', R1 + '.a'], [R1 + '.b', R2 + '.a'], [R2 + '.b', 'S1-'], [R1 + '.b', R3 + '.a'], [R3 + '.b', R4 + '.a'], [R4 + '.b', 'S1-'], [R3 + '.b', R5 + '.a'], [R5 + '.b', 'S2+'], ['S2-', 'S1-'], ['M1.V', R1 + '.b'], ['M1.COM', 'S1-'], ['M2.V', R3 + '.b'], ['M2.COM', 'S1-']],
  {M1: 'dcv20', M2: 'dcv20', V1: 12, I1: 0.5, V2: 6, I2: 0.5}, [col('V1', 'E1', 'E1', 'V', 'V1'), col('V2', 'E2', 'E2', 'V', 'V2'), mcol('M1', 'VA', 'VA', 'V'), mcol('M2', 'VB', 'VB', 'V')], c => { const n = nodal(c.V1, c.V2); return {M1: n.va, M2: n.vb}; });
// 11 — Millman
const mill = (V1, V2) => { const a = NOM(R1), b = NOM(R2), d = NOM(R3), l = NOM(R10); return (V1 / a + V2 / b + 5 / d) / (1 / a + 1 / b + 1 / d + 1 / l); };
X('e11', ['11 نظرية ملمان', "11 Millman's theorem"], ['ثلاثة مصادر على التوازي: CH1 = 10V عبر 1kΩ، CH2 = 6V عبر 2kΩ، والمخرج الثابت CH3 = 5V عبر 3.3kΩ، والحمل 10kΩ. Vm = (ΣE/R)/(Σ1/R).', 'Three sources in parallel: CH1 = 10 V through 1 kΩ, CH2 = 6 V through 2 kΩ and the fixed CH3 = 5 V through 3.3 kΩ, with a 10 kΩ load. Vm = (ΣE/R)/(Σ1/R).'],
  [['S1+', R1 + '.a'], ['S2+', R2 + '.a'], ['S3+', R3 + '.a'], [R1 + '.b', R2 + '.b'], [R2 + '.b', R3 + '.b'], [R3 + '.b', R10 + '.a'], [R10 + '.b', 'S1-'], ['S2-', 'S1-'], ['S3-', 'S1-'], ['M2.V', R10 + '.a'], ['M2.COM', R10 + '.b']],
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
  [[R100k + '.a', C32 + '.a'], [R100k + '.b', C32 + '.b'], ['M2.V', C32 + '.b'], ['M2.COM', C32 + '.a']], {M2: 'dcv20'},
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
X('free', ['تجربة حرة', 'Free bench'], ['منضدة حرة: صِل ما تشاء من القطع والأجهزة. القراءات تُحسب فعلاً، وأخطاء التوصيل لها عواقب (المصهر، حد التيار، الأوميتر على دائرة حية).', 'A free bench: wire anything. Readings are really computed and wiring mistakes have consequences (fuse, current limit, ohmmeter on a live circuit).'],
  [], {}, [col('V1', 'CH1', 'CH1', 'V', 'V1'), mcol('M1', 'UT801', 'UT801', ''), mcol('M2', 'UT60B', 'UT60B', '')], null);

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
  const col = {r: '#d32f2f', b: '#181818', g: '#2e8b3e'}[j.c] || 'none';
  return `<g class="fj" data-j="${j.id}" style="cursor:pointer"><circle cx="${j.x}" cy="${j.y}" r="${j.r + 8}" fill="transparent"/>${j.photo ? '' : `<circle cx="${j.x}" cy="${j.y}" r="${j.r}" fill="${col}" stroke="#000" stroke-width="2"/><circle cx="${j.x}" cy="${j.y}" r="${j.r * .45}" fill="#0b0b0b" stroke="#888" stroke-width="1.5"/>`}
    ${hot ? `<circle cx="${j.x}" cy="${j.y}" r="${j.r + 7}" fill="none" stroke="#18c8ff" stroke-width="5"/>` : ''}</g>`;
};
const U = {V: 1, mV: 1e3, A: 1, mA: 1e3, 'µA': 1e6, 'Ω': 1, 'kΩ': 1e-3, 'MΩ': 1e-6, s: 1, mW: 1e3, W: 1, nF: 1e9, 'µF': 1e6, Hz: 1, kHz: 1e-3, '': 1};

/* ---------------- device drawings ---------------- */
function supplySvg() {
  const x = SUP.x, y = SUP.y, on = S.pwr;
  let s = `<rect x="${x}" y="${y}" width="760" height="420" rx="16" fill="#d9dbd6" stroke="#8b8f8a" stroke-width="3"/><rect x="${x + 8}" y="${y + 8}" width="744" height="404" rx="12" fill="#e9eae6"/>
   <rect x="${x + 26}" y="${y + 22}" width="82" height="30" rx="4" fill="#c8102e"/>${T(x + 67, y + 44, 'UNI-T', 20, 'middle', 900, '#fff')}${T(x + 122, y + 44, 'UTP3315TFL-II', 22, 'start', 800, '#2a2a2a')}${T(x + 736, y + 44, 'DC POWER SUPPLY', 17, 'end', 700, '#3a3a3a')}`;
  [1, 2].forEach(ch => {
    const ox = x + (ch === 1 ? 26 : 404), oy = y + 64, V = S['V' + ch], I = S['I' + ch], live = on && S.out, vv = live ? (supV('S' + ch) ?? V) : V, ii = live ? (supI('S' + ch) ?? 0) : I;
    const cc = live && cvcc('S' + ch);
    s += `<rect x="${ox}" y="${oy}" width="330" height="132" rx="8" fill="#16191b" stroke="#000" stroke-width="2"/>${T(ox + 10, oy + 20, 'CH' + ch, 15, 'start', 800, '#9aa0a4')}
      <g class="disp" data-k="V${ch}" style="cursor:pointer"><rect x="${ox + 8}" y="${oy + 28}" width="150" height="80" fill="transparent"/>${on ? seg7(Math.abs(vv).toFixed(2).padStart(5, ' '), ox + 150, oy + 44, 48, '#ff3a2a', '#3a1210', true) : seg7('88.88', ox + 150, oy + 44, 48, '#2a1110', null, true)}</g>${T(ox + 156, oy + 122, 'V', 16, 'end', 800, '#ff6a5a')}
      <g class="disp" data-k="I${ch}" style="cursor:pointer"><rect x="${ox + 170}" y="${oy + 28}" width="150" height="80" fill="transparent"/>${on ? seg7(Math.abs(ii).toFixed(3).padStart(5, ' '), ox + 318, oy + 44, 48, '#33ff66', '#0f2a14', true) : seg7('8.888', ox + 318, oy + 44, 48, '#0f2410', null, true)}</g>${T(ox + 318, oy + 122, 'A', 16, 'end', 800, '#66ff88')}
      <circle cx="${ox + 30}" cy="${oy + 150}" r="7" fill="${on && S.out && !cc ? '#3cff6a' : '#1d4a26'}"/>${T(ox + 42, oy + 155, 'C.V', 13, 'start', 700, '#333')}<circle cx="${ox + 100}" cy="${oy + 150}" r="7" fill="${cc ? '#ff3b2f' : '#4a1d1a'}"/>${T(ox + 112, oy + 155, 'C.C', 13, 'start', 700, '#333')}
      ${knob(ox + 80, y + 270, 36, (V / 30) * 5 - 2.5, 'knob', 'V' + ch)}${arrows(ox + 124, y + 270, 'V' + ch)}${T(ox + 80, y + 330, 'VOLTAGE', 13, 'middle', 800, '#333')}
      ${knob(ox + 250, y + 270, 36, (I / 5) * 5 - 2.5, 'knob', 'I' + ch)}${arrows(ox + 294, y + 270, 'I' + ch)}${T(ox + 250, y + 330, 'CURRENT', 13, 'middle', 800, '#333')}`;
  });
  // bottom: power, output, terminals
  s += `<g class="pwr" style="cursor:pointer"><rect x="${x + 22}" y="${y + 356}" width="86" height="54" rx="6" fill="#2a2d30"/><rect x="${x + 30}" y="${y + 362}" width="70" height="42" rx="4" fill="${on ? '#c62828' : '#555'}"/>${T(x + 65, y + 390, on ? 'I' : 'O', 22, 'middle', 900, '#fff')}</g>${T(x + 65, y + 350, 'POWER', 13, 'middle', 800, '#333')}
   <g class="outb" style="cursor:pointer"><rect x="${x + 130}" y="${y + 364}" width="100" height="40" rx="8" fill="#3b4045"/>${T(x + 180, y + 390, 'OUTPUT', 15, 'middle', 800, '#fff')}<circle cx="${x + 180}" cy="${y + 352}" r="7" fill="${on && S.out ? '#3cff6a' : '#1d4a26'}"/></g>
   ${T(x + 317, y + 362, 'CH1', 14, 'middle', 800, '#333')}${T(x + 532, y + 362, 'CH2', 14, 'middle', 800, '#333')}${T(x + 682, y + 362, '5V/3A', 14, 'middle', 800, '#333')}${T(x + 425, y + 362, 'GND', 13, 'middle', 800, '#2e8b3e')}`;
  return s;
}
function m1Svg() {
  const k = M1G.k, g = (a, b) => [M1G.x + a * k, M1G.y + b * k], r = meter('M1'), d = VL.DIALS[S.M1];
  const [cx, cy] = g(K801[0], K801[1]), [px, py] = g(...D801[S.M1]), ang = Math.atan2(px - cx, -(py - cy));
  let s = '';
  // LCD
  const [lx, ly] = g(130, 112), txt = r ? (S.f1 && (d.m === 'dca' || d.m === 'aca') && d.jack === 1 ? 'FUSE' : VL.dmmText(r)) : '';
  s += `<rect x="${lx}" y="${ly}" width="${600 * k}" height="${180 * k}" fill="#b9c3ab" opacity=".55"/>`;
  s += txt === 'FUSE' ? T(lx + 300 * k, ly + 120 * k, 'FUSE', 64 * k, 'middle', 900, '#1d1f1a') : seg7((txt || '').padStart(5, ' '), lx + 560 * k, ly + 30 * k, 120 * k, '#1b1d18', 'rgba(0,0,0,.05)', true);
  s += T(lx + 588 * k, ly + 168 * k, xesc(VL.hzUnit(r) || d.u), 30 * k, 'end', 800, '#1b1d18') + T(lx + 14 * k, ly + 44 * k, {dcv: 'DC', dca: 'DC', acv: 'AC', aca: 'AC', ohm: '', cap: '', dio: '→|', hz: ''}[d.m] || '', 28 * k, 'start', 900, '#1b1d18');
  if (r && r.live) s += T(lx + 14 * k, ly + 168 * k, '⚠ LIVE', 26 * k, 'start', 900, '#7a1010');
  // dial knob overlay and clickable range dots
  s += `<g class="kn1" style="cursor:pointer"><circle cx="${cx}" cy="${cy}" r="${104 * k}" fill="#1e2022" stroke="#000"/><line x1="${cx - Math.sin(ang) * 60 * k}" y1="${cy + Math.cos(ang) * 60 * k}" x2="${cx + Math.sin(ang) * 96 * k}" y2="${cy - Math.cos(ang) * 96 * k}" stroke="#3a3d40" stroke-width="${44 * k}" stroke-linecap="round"/><line x1="${cx}" y1="${cy}" x2="${cx + Math.sin(ang) * 92 * k}" y2="${cy - Math.cos(ang) * 92 * k}" stroke="#e9eaea" stroke-width="${7 * k}" stroke-linecap="round"/></g>`;
  Object.entries(D801).forEach(([id, p]) => { const [qx, qy] = g(...p); s += `<g class="dpos" data-m="M1" data-d="${id}" style="cursor:pointer"><circle cx="${qx}" cy="${qy}" r="11" fill="transparent"/>${id === S.M1 ? `<circle cx="${qx}" cy="${qy}" r="7" fill="none" stroke="#ffd400" stroke-width="3"/>` : ''}</g>`; });
  s += `<g class="mstep" data-m="M1" data-d="-1" style="cursor:pointer"><circle cx="${M1G.x + 728}" cy="${M1G.y + 60}" r="18" fill="#3b4045"/>${T(M1G.x + 728, M1G.y + 67, '↺', 20, 'middle', 900, '#fff')}</g><g class="mstep" data-m="M1" data-d="1" style="cursor:pointer"><circle cx="${M1G.x + 728}" cy="${M1G.y + 110}" r="18" fill="#3b4045"/>${T(M1G.x + 728, M1G.y + 117, '↻', 20, 'middle', 900, '#fff')}</g>`;
  s += T(M1G.x + 360, M1G.y - 10, `UT801 · ${xesc(DNAME(S.M1))}`, 18, 'middle', 800, '#cfe9ff');
  return s;
}
function m2Svg() {
  const x = M2G.x, y = M2G.y, r = meter('M2'), d = VL.DIALS[S.M2], cx = x + 170, cy = y + 400;
  let s = `<rect x="${x}" y="${y}" width="340" height="670" rx="46" fill="#c62f2f" stroke="#7a1414" stroke-width="3"/><rect x="${x + 18}" y="${y + 18}" width="304" height="634" rx="30" fill="#45494e"/>
   ${T(x + 40, y + 56, 'UNI-T', 20, 'start', 900, '#fff')}${T(x + 300, y + 56, 'UT60B', 20, 'end', 800, '#e7e7e7')}<rect x="${x + 40}" y="${y + 72}" width="260" height="128" rx="8" fill="#a9b597" stroke="#222" stroke-width="3"/>`;
  const txt = r ? (S.f2 && (d.m === 'dca' || d.m === 'aca') && d.jack === 1 ? 'FUSE' : VL.dmmText(r)) : '';
  s += txt === 'FUSE' ? T(x + 170, y + 150, 'FUSE', 40, 'middle', 900, '#151712') : seg7((txt || '').padStart(5, ' '), x + 280, y + 92, 70, '#151712', 'rgba(0,0,0,.05)', true);
  s += T(x + 290, y + 192, xesc(VL.hzUnit(r) || d.u), 18, 'end', 800, '#151712') + T(x + 50, y + 96, {dcv: 'DC', dca: 'DC', acv: 'AC', aca: 'AC', dio: '→|'}[d.m] || '', 16, 'start', 900, '#151712');
  if (r && r.live) s += T(x + 50, y + 192, '⚠ LIVE', 15, 'start', 900, '#7a1010');
  const n = ORDER60.length, A = k => (-150 + 300 * k / (n - 1)) * Math.PI / 180, ksel = ORDER60.indexOf(S.M2);
  ORDER60.forEach((id, k) => { const a = A(k), rx = cx + Math.sin(a) * 118, ry = cy - Math.cos(a) * 118, lx = cx + Math.sin(a) * 140, ly = cy - Math.cos(a) * 140;
    s += `<g class="dpos" data-m="M2" data-d="${id}" style="cursor:pointer"><circle cx="${rx}" cy="${ry}" r="11" fill="transparent"/><circle cx="${rx}" cy="${ry}" r="${id === S.M2 ? 6 : 3.5}" fill="${id === S.M2 ? '#ffd400' : '#e8e8e8'}"/>${T(lx, ly + 4, xesc(DSHORT(id)), 11, 'middle', 700, '#f2f2f2')}</g>`; });
  [['Ω', -60], ['V⎓', 30], ['V~', 80], ['F', 112], ['A~', 150], ['A⎓', -128]].forEach(([t, a]) => { const r0 = a === 150 ? 168 : 172; s += T(cx + Math.sin(a * Math.PI / 180) * r0, cy - Math.cos(a * Math.PI / 180) * r0 + 5, t, 15, 'middle', 900, '#ffd36a'); });
  const a = A(ksel);
  s += `<g class="kn2" style="cursor:pointer"><circle cx="${cx}" cy="${cy}" r="96" fill="#2b2e31" stroke="#111" stroke-width="3"/><circle cx="${cx}" cy="${cy}" r="84" fill="#36393d"/>
   <line x1="${cx - Math.sin(a) * 70}" y1="${cy + Math.cos(a) * 70}" x2="${cx + Math.sin(a) * 80}" y2="${cy - Math.cos(a) * 80}" stroke="#202224" stroke-width="34" stroke-linecap="round"/><line x1="${cx}" y1="${cy}" x2="${cx + Math.sin(a) * 78}" y2="${cy - Math.cos(a) * 78}" stroke="#f0f0f0" stroke-width="6" stroke-linecap="round"/></g>`;
  s += `<g class="mstep" data-m="M2" data-d="-1" style="cursor:pointer"><circle cx="${x + 46}" cy="${y + 540}" r="18" fill="#2a2d30"/>${T(x + 46, y + 547, '↺', 20, 'middle', 900, '#fff')}</g><g class="mstep" data-m="M2" data-d="1" style="cursor:pointer"><circle cx="${x + 294}" cy="${y + 540}" r="18" fill="#2a2d30"/>${T(x + 294, y + 547, '↻', 20, 'middle', 900, '#fff')}</g>`;
  [['10A', 1300], ['mAµA', 1370], ['COM', 1450], ['VΩHz', 1530]].forEach(([t, jx]) => { s += T(jx, y + 586, t, 12, 'middle', 800, '#f2f2f2'); });
  s += T(x + 170, y + 700, `UT60B · ${xesc(DNAME(S.M2))}`, 20, 'middle', 800, '#cfe9ff');
  return s;
}
function boardSvg() {
  let s = '';
  ['P10', 'P500'].forEach(k => {
    const b = BMAP[k], x = BRD.x + b.knob[0], y = BRD.y + b.knob[1], ang = (S[k] / 100) * 5 - 2.5;
    s += knob(x, y, 20, ang, 'pknob', k) + arrows(x + 30, y, k) + T(x, y + 44, `${S[k].toFixed(1)}%`, 13, 'middle', 800, '#173a6a');
  });
  BOARD.forEach(b => { if (b.noA) s += `<g pointer-events="none"><circle cx="${BRD.x + b.a[0]}" cy="${BRD.y + b.a[1]}" r="13" fill="none" stroke="#c62828" stroke-width="3" stroke-dasharray="4 3"/></g>`; });
  return s;
}
function stopwatchSvg() {
  const x = SWG.x, y = SWG.y, t = S.sw.t;
  const mm = Math.floor(t / 60), ss = (t % 60).toFixed(1).padStart(4, '0');
  return `<rect x="${x}" y="${y}" width="420" height="170" rx="18" fill="#22272b" stroke="#0d0f10" stroke-width="3"/>${T(x + 20, y + 32, '⏱ STOPWATCH', 17, 'start', 800, '#9fb2bf')}
   <rect x="${x + 20}" y="${y + 44}" width="250" height="80" rx="8" fill="#0d1a12"/>${seg7(`${String(mm).padStart(2, '0')}${ss.replace('.', '.')}`.replace(/^(\d\d)/, '$1-'), x + 262, y + 56, 56, '#3cff7a', '#10301a', true)}
   <g class="swst" style="cursor:pointer"><rect x="${x + 284}" y="${y + 44}" width="118" height="36" rx="8" fill="${S.sw.run ? '#c62828' : '#2e7d32'}"/>${T(x + 343, y + 68, S.sw.run ? 'STOP' : 'START', 15, 'middle', 800, '#fff')}</g>
   <g class="swrs" style="cursor:pointer"><rect x="${x + 284}" y="${y + 88}" width="118" height="36" rx="8" fill="#455a64"/>${T(x + 343, y + 112, 'RESET', 15, 'middle', 800, '#fff')}</g>
   ${T(x + 20, y + 152, tx('دقيقة - ثانية', 'min - s'), 13, 'start', 600, '#8aa')}`;
}
function infoSvg() {
  // live summary under the stopwatch, easy to read on small screens
  const x = SWG.x, y = SWG.y + 190, m1 = meter('M1'), m2 = meter('M2');
  const mtxt = (r, k) => r ? `${S[k === 'M1' ? 'f1' : 'f2'] && r.dial.jack === 1 && (r.m === 'dca' || r.m === 'aca') ? 'FUSE' : VL.dmmText(r)} ${VL.hzUnit(r)}` : '—';
  const sv = k => S.pwr && S.out && supV(k) !== null ? `${supV(k).toFixed(2)} V · ${(supI(k) * 1e3).toFixed(2)} mA${cvcc(k) ? ' · CC' : ''}` : tx('مطفأ', 'off');
  const lines = [['UT801', mtxt(m1, 'M1')], ['UT60B', mtxt(m2, 'M2')], ['CH1', sv('S1')], ['CH2', sv('S2')]];
  return `<rect x="${x}" y="${y}" width="420" height="${40 + lines.length * 40}" rx="14" fill="#10202b" stroke="#1f5068" stroke-width="2"/>` + lines.map(([a, b], k) => T(x + 22, y + 46 + k * 40, a, 18, 'start', 800, '#8fd3ff') + T(x + 400, y + 46 + k * 40, xesc(b), 20, 'end', 800, '#ffffff', ' direction="ltr"')).join('');
}
const CC = ['#d62f2f', '#1b1b1b', '#e6b400', '#2563eb', '#16a37a', '#8e44ad', '#e67e22'];
function cordPath(a, b) { const A = JX[a], B = JX[b]; const sag = 50 + Math.hypot(A.x - B.x, A.y - B.y) * .2; return `M${A.x} ${A.y} C ${A.x} ${A.y + sag}, ${B.x} ${B.y + sag}, ${B.x} ${B.y}`; }
function draw() {
  // the two photos are static layers: drawn once, never recreated (re-creating <image> every frame stops it from ever painting)
  if (!$('fdyn')) $('fpanel').innerHTML = `<rect x="0" y="0" width="2000" height="1480" fill="#0e1d27"/><image href="/vlab/img/board.webp" x="${BRD.x}" y="${BRD.y}" width="1200" height="971" preserveAspectRatio="none"/><image href="/vlab/img/dmm.webp" x="${M1G.x}" y="${M1G.y}" width="${1200 * M1G.k}" height="${461 * M1G.k}" preserveAspectRatio="none"/><g id="fdyn"></g>`;
  let s = boardSvg() + supplySvg() + m1Svg() + m2Svg() + stopwatchSvg() + infoSvg();
  s += cords.map(([a, b], k) => { const d = cordPath(a, b); return `<path d="${d}" fill="none" stroke="#000" stroke-opacity=".3" stroke-width="10" stroke-linecap="round"/><path class="fcord${k === selCord ? ' sel' : ''}" data-k="${k}" d="${d}" fill="none" stroke="${CC[k % CC.length]}" stroke-width="6" stroke-linecap="round"/>`; }).join('');
  s += J.map(j => jackG(j, pick === j.id)).join('');
  s += cords.map(([a, b], k) => [a, b].map(id => { const q = JX[id]; return `<circle cx="${q.x}" cy="${q.y}" r="9" fill="${CC[k % CC.length]}" stroke="#000" stroke-width="2" pointer-events="none"/>`; }).join('')).join('');
  s += T(1000, 1468, 'Designed by Mohammed Hamzah Khudhur', 26, 'middle', 700, '#cfe9ff');
  $('fdyn').innerHTML = s;
  status(); checklist();
}

/* ---------------- checklist, status, readings ---------------- */
function setItems() {
  const it = [];
  const st = E.set || {};
  if (st.M1) it.push([tx('ضع UT801 على ', 'Set the UT801 to ') + DNAME(st.M1), S.M1 === st.M1]);
  if (st.M2) it.push([tx('ضع UT60B على ', 'Set the UT60B to ') + DNAME(st.M2), S.M2 === st.M2]);
  if (st.V1 !== undefined) it.push([`CH1 = ${st.V1} V`, Math.abs(S.V1 - st.V1) < 0.051]);
  if (st.V2 !== undefined) it.push([`CH2 = ${st.V2} V`, Math.abs(S.V2 - st.V2) < 0.051]);
  if (st.I2 !== undefined && st.I2 < 0.1) it.push([tx(`حد تيار CH2 = ${st.I2 * 1e3} mA`, `CH2 current limit = ${st.I2 * 1e3} mA`), Math.abs(S.I2 - st.I2) < 0.0006]);
  return it;
}
function checklist() {
  const f = nets(), ok = E.w.map(([a, b]) => f(a) === f(b)), it = setItems();
  $('fchk').innerHTML = E.w.map(([a, b], k) => `<li class="${ok[k] ? 'ok' : ''}">${ok[k] ? '✅' : '⬜'} <b>${xesc(jlab(a))}</b> ↔ <b>${xesc(jlab(b))}</b></li>`).join('') + it.map(([t, o]) => `<li class="${o ? 'ok' : ''}">${o ? '✅' : '⚙️'} ${xesc(t)}</li>`).join('');
  $('fprog').textContent = `${ok.filter(Boolean).length + it.filter(x => x[1]).length}/${ok.length + it.length}`;
}
function status() {
  const st = [];
  if (!S.pwr) st.push(tx('شغّل POWER ثم OUTPUT ليعطي المجهز جهداً. الملتيميترات تعمل دائماً.', 'Switch POWER on, then OUTPUT, for the supply to deliver. The meters are always on.'));
  else if (!S.out) st.push(tx('المجهز يعرض القيم المضبوطة؛ اضغط OUTPUT لتوصيل الجهد للمقابس.', 'The supply shows the set values; press OUTPUT to put them on the terminals.'));
  ['M1', 'M2'].forEach(k => {
    const d = VL.DIALS[S[k]], used = j => cords.some(c => c.includes(k + '.' + j)), nm = k === 'M1' ? 'UT801' : 'UT60B';
    if ((d.m === 'dca' || d.m === 'aca') && used('V') && !used('mA') && !used('A')) st.push('⚠️ ' + tx(`${nm} على تدريج تيار لكن المجس في VΩ: لن يقرأ تياراً.`, `${nm} is on a current range but the lead is in VΩ: it will read no current.`));
    if (d.m !== 'dca' && d.m !== 'aca' && (used('mA') || used('A'))) st.push('⚠️ ' + tx(`${nm}: المجس في مقبس التيار والتدريج ليس تياراً — مقبس التيار قصر تقريباً!`, `${nm}: a lead is in a current jack but the dial is not on current — that jack is almost a short!`));
    if (d.jack === 0 && used('mA') && !used('A')) st.push('⚠️ ' + tx(`${nm} على 10A والمجس في mA.`, `${nm} is on 10 A but the lead is in mA.`));
    if (d.jack === 1 && used('A') && !used('mA')) st.push('⚠️ ' + tx(`${nm} على تدريج mA والمجس في 10A.`, `${nm} is on a mA range but the lead is in 10 A.`));
    const r = meter(k); if (r && r.live) st.push('⚠️ ' + tx(`${nm}: الأوميتر على دائرة فيها جهد — أطفئ المصدر قبل قياس المقاومة.`, `${nm}: ohmmeter on a live circuit — switch the source off before measuring resistance.`));
    if (S[k === 'M1' ? 'f1' : 'f2']) st.push(`<button type="button" class="vb fuse" data-k="${k}">🔧 ${tx(`استبدل مصهر ${nm}`, `Replace the ${nm} fuse`)}</button> ` + tx('احترق مصهر mA: تيار أكبر من 200mA مرّ في مقبس mA.', 'The mA fuse blew: more than 200 mA went through the mA jack.'));
  });
  ['S1', 'S2'].forEach(k => { if (S.pwr && S.out && cvcc(k)) st.push('ℹ️ ' + tx(`${k.replace('S', 'CH')} في وضع التيار الثابت C.C (وصل حد التيار).`, `${k.replace('S', 'CH')} is in constant-current C.C mode (at its limit).`)); });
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
  const h = `<thead><tr><th>#</th>${E.cols.map(c => `<th>${xesc(tx(c.ar, c.en))}${c.u ? ` (${c.u})` : ''}</th>`).join('')}${E.th ? `<th>${tx('النظري', 'Theory')}</th>` : ''}</tr></thead>`;
  const R = rows.filter(r => r.e === E.id);
  const b = R.map((r, i) => `<tr><td>${i + 1}</td>${r.v.map((v, k) => `<td>${fmtN(v)}${E.cols[k].u ? '' : ' ' + xesc(r.units[k] || '')}</td>`).join('')}${E.th ? `<td>${E.cols.map((c, k) => judge(r, k) ? `<div>${xesc(tx(c.ar, c.en))}: ${judge(r, k)}</div>` : '').join('')}</td>` : ''}</tr>`).join('');
  $('ftab').innerHTML = h + `<tbody>${b || `<tr><td colspan="${E.cols.length + 2}">${tx('لا توجد قراءات بعد', 'No readings yet')}</td></tr>`}</tbody>`;
}
function record() { rows.push(rowFrom()); save(); table(); snd('rec'); }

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
    case 'pwrOff': burst(t, {dur: .035, f: 1300, q: 1, vol: .8, tone: 110, tdur: .1}); humStop(); break;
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
const LIM = {V1: [0, 30, 0.1], V2: [0, 30, 0.1], I1: [0, 5, 0.01], I2: [0, 5, 0.001], P10: [0, 100, 0.1], P500: [0, 100, 0.1]};
function setVal(k, v) { const [a, b] = LIM[k]; const nv = Math.min(b, Math.max(a, Math.round(v * 1000) / 1000)); if (nv !== S[k]) { S[k] = nv; dirty = true; snd('tick'); save(); } }
const save = () => store.set('mhk-flab', {cords, e: E.id, rows, S: Object.assign({}, S, {pwr: 0, out: 0, sw: {run: 0, t: 0, v0: 0}})});
function capV() { const b = BOARD.find(x => x.pol && cords.some(c => c.some(id => id.startsWith(x.id + '.')))) || BMAP[C32]; return TS.vc ? (TS.vc[b.id] || 0) : 0; }
function swStart() { S.sw = {run: 1, t: 0, v0: capV()}; }
let capSig = '', lastDraw = 0;
function tick(now) {
  const dt = Math.min(0.1, (now - (lastT || now)) / 1000); lastT = now;
  if (S.sw.run) S.sw.t += dt;
  // capacitor experiments: the stopwatch restarts by itself whenever the RC loop changes (switching on, or closing the discharge loop)
  if (E.cap) { const sig = JSON.stringify([cords, S.pwr && S.out]); if (sig !== capSig) { if (capSig) swStart(); capSig = sig; } }
  solveNow(dt); if (now - lastDraw > 50) { lastDraw = now; draw(); } requestAnimationFrame(tick);
}
function renderAll() {
  $('fexp').innerHTML = EXPS.map(x => `<option value="${x.id}"${x === E ? ' selected' : ''}>${xesc(tx(x.t[0], x.t[1]))}</option>`).join('');
  $('fnote').textContent = tx(E.n[0], E.n[1]); table(); draw();
}
document.addEventListener('DOMContentLoaded', () => {
  if (!$('fpanel')) return;
  const d = store.get('mhk-flab', {}); E = EXPS.find(x => x.id === d.e) || EXPS[0]; rows = d.rows || []; if (d.S) Object.assign(S, d.S, {pwr: 0, out: 0, f1: 0, f2: 0, sw: {run: 0, t: 0, v0: 0}});
  cords = (d.cords || []).filter(([a, b]) => JX[a] && JX[b]);
  const qe = new URLSearchParams(location.search).get('e'); if (qe) { const m = EXPS.find(x => x.id === qe) || EXPS.find(x => x.id.startsWith(qe)); if (m) E = m; }
  const warn = () => { snd('warn'); $('fstat').insertAdjacentHTML('afterbegin', `<span class="chip bad">🔒 ${tx('أطفئ OUTPUT قبل تغيير الأسلاك', 'Switch OUTPUT off before changing cords')}</span>`); };
  const live = () => S.pwr && S.out;
  let drag = null;
  const P = $('fpanel');
  const svgPt = e => { const r = P.getBoundingClientRect(); return {k: 2000 / r.width}; };
  P.addEventListener('pointerdown', e => {
    sndInit(); const t = e.target;
    if (t.closest('.pwr')) { S.pwr ^= 1; if (!S.pwr) S.out = 0; snd(S.pwr ? 'pwrOn' : 'pwrOff'); dirty = true; return; }
    if (t.closest('.outb')) { if (!S.pwr) return; S.out ^= 1; snd(S.out ? 'outOn' : 'outOff'); dirty = true; return; }
    const kb = t.closest('.kb'); if (kb) { const k = kb.dataset.k; setVal(k, S[k] + LIM[k][2] * +kb.dataset.d); return; }
    const kn = t.closest('.knob,.pknob'); if (kn) { drag = {k: kn.dataset.k, y: e.clientY, x: e.clientX, v: S[kn.dataset.k], s: svgPt(e).k}; P.setPointerCapture(e.pointerId); return; }
    const ds = t.closest('.disp'); if (ds) { const k = ds.dataset.k, u = k[0] === 'V' ? 'V' : 'A'; const v = prompt(tx(`القيمة الجديدة (${u})`, `New value (${u})`), S[k]); if (v !== null && v.trim() !== '' && isFinite(+v)) { setVal(k, +v); } return; }
    const dp = t.closest('.dpos'); if (dp) { const k = dp.dataset.m; if (S[k] !== dp.dataset.d) { S[k] = dp.dataset.d; snd('dial'); dirty = true; save(); } return; }
    const ms = t.closest('.mstep'); if (ms) { const k = ms.dataset.m, L2 = k === 'M1' ? Object.keys(D801).sort((a, b) => { const A = D801[a], B = D801[b], f = p => Math.atan2(p[0] - K801[0], -(p[1] - K801[1])); return f(A) - f(B); }) : ORDER60, i = L2.indexOf(S[k]); S[k] = L2[(i + +ms.dataset.d + L2.length) % L2.length]; snd('dial'); dirty = true; save(); return; }
    if (t.closest('.kn1,.kn2')) return;
    if (t.closest('.swst')) { if (S.sw.run) S.sw.run = 0; else { S.sw.run = 1; S.sw.v0 = capV(); } snd('btn'); return; }
    if (t.closest('.swrs')) { S.sw = {run: 0, t: 0, v0: capV()}; snd('btn'); return; }
    const cd = t.closest('.fcord'); if (cd) { selCord = +cd.dataset.k; pick = null; $('fdel').hidden = false; return; }
    const j = t.closest('.fj'); if (!j) { pick = null; selCord = -1; $('fdel').hidden = true; return; }
    if (live()) return warn();
    const id = j.dataset.j; if (!pick) { pick = id; snd('pick'); return; }
    if (pick !== id) { const f0 = nets(), b0 = E.w.filter(([a, c]) => f0(a) === f0(c)).length; cords.push([pick, id]); save(); dirty = true;
      const f1 = nets(), b1 = E.w.filter(([a, c]) => f1(a) === f1(c)).length; snd(E.w.length && b1 === E.w.length && b1 > b0 ? 'done' : b1 > b0 ? 'ok' : 'plug'); }
    pick = null;
  });
  P.addEventListener('pointermove', e => { if (!drag) return; const dy = (drag.y - e.clientY) * drag.s, dx = (e.clientX - drag.x) * drag.s, d = (Math.abs(dy) > Math.abs(dx) ? dy : dx); const k = drag.k, span = LIM[k][1] - LIM[k][0]; setVal(k, drag.v + d / 400 * span); });
  const end = () => { drag = null; }; P.addEventListener('pointerup', end); P.addEventListener('pointercancel', end);
  P.addEventListener('wheel', e => { const kn = e.target.closest('.knob,.pknob'); if (!kn) return; e.preventDefault(); const k = kn.dataset.k; setVal(k, S[k] - Math.sign(e.deltaY) * LIM[k][2]); }, {passive: false});
  $('fstat').addEventListener('click', e => { const b = e.target.closest('.fuse'); if (b) { S[b.dataset.k === 'M1' ? 'f1' : 'f2'] = 0; dirty = true; snd('btn'); } });
  $('fdel').onclick = () => { if (live()) return warn(); if (selCord >= 0) { cords.splice(selCord, 1); snd('unplug'); selCord = -1; $('fdel').hidden = true; dirty = true; save(); } };
  $('fexp').onchange = e => { E = EXPS.find(x => x.id === e.target.value); capSig = ''; save(); renderAll(); };
  $('fauto').onclick = () => { if (live()) return warn(); const st = E.set || {}; Object.entries(st).forEach(([k, v]) => { S[k] = v; }); cords = E.w.map(p => p.slice()); if (!E.keepCap) TS = {}; capSig = E.cap ? '#' : ''; dirty = true; snd('plug'); setTimeout(() => snd('plug'), 90); save(); renderAll(); };
  $('fclear').onclick = () => { if (live()) return warn(); if (!cords.length || !confirm(tx('إزالة كل الأسلاك؟', 'Remove all cords?'))) return; cords = []; snd('unplug'); dirty = true; save(); draw(); };
  $('frec').onclick = record;
  $('frst').onclick = () => { rows = rows.filter(r => r.e !== E.id); save(); table(); };
  $('fcsv').onclick = () => { const R2 = rows.filter(r => r.e === E.id), head = E.cols.map(c => `${tx(c.ar, c.en)}${c.u ? ' (' + c.u + ')' : ''}`).concat(E.th ? E.cols.map(c => tx('نظري ', 'theory ') + tx(c.ar, c.en)) : []);
    const csv = [head.join(',')].concat(R2.map(r => r.v.map(fmtN).concat(E.th ? (r.th || []).map(fmtN) : []).join(','))).join('\n'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], {type: 'text/csv'})); a.download = 'measurements-' + E.id + '.csv'; a.click(); };
  const sb = () => { $('fsnd').innerHTML = (SND.on ? '🔊 ' : '🔇 ') + bi('الصوت', 'Sound'); }; sb();
  $('fsnd').onclick = () => { SND.on = SND.on ? 0 : 1; store.set('mhk-flab-snd', SND.on); if (SND.on) { sndInit(); if (S.pwr) humStart(); snd('btn'); } else humStop(); sb(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) humStop(); else if (S.pwr && SND.on && SND.ac) humStart(); });
  $('fzin').onclick = () => { viewK = Math.min(2.5, viewK * 1.25); P.style.width = (100 * viewK) + '%'; };
  $('fzout').onclick = () => { viewK = Math.max(1, viewK / 1.25); P.style.width = (100 * viewK) + '%'; };
  new MutationObserver(renderAll).observe(document.documentElement, {attributes: true, attributeFilter: ['data-lang']});
  renderAll(); requestAnimationFrame(tick);
});
window.FLAB = {EXPS, BOARD, J, SND, eqR, buildCirc, record, rowFrom, get S() { return S; }, get RES() { return RES; }, get cords() { return cords; }, set cords(v) { cords = v; dirty = true; }, get E() { return E; }, setE: id => { E = EXPS.find(x => x.id === id); renderAll(); }, get rows() { return rows; }, solveNow};
})();
