/* Virtual lab circuit engine: DC nodal analysis with piecewise-linear diodes, LEDs and Zeners,
   a CV/CC bench supply and a 4-jack bench multimeter. Pure functions, no DOM, so the same file
   runs in the browser and in node tests. */
(function (root) {
const PARTS = {
  supply:   {ar: 'مجهز قدرة UTP3313', en: 'DC supply UTP3313', unit: 'V', val: 12, min: 0, max: 30, ilim: 1},
  dmm:      {ar: 'ملتيميتر UT801', en: 'Multimeter UT801', unit: '', val: 'dcv20'},
  battery:  {ar: 'بطارية', en: 'Battery', unit: 'V', val: 9, min: 1.5, max: 24},
  resistor: {ar: 'مقاومة', en: 'Resistor', unit: 'Ω', val: 1000, min: 1, max: 1e7},
  pot:      {ar: 'مقاومة متغيرة', en: 'Potentiometer', unit: 'Ω', val: 470, min: 1, max: 1e6},
  led:      {ar: 'ثنائي ضوئي LED', en: 'LED', unit: '', val: 'red'},
  diode:    {ar: 'دايود', en: 'Diode', unit: '', val: 0},
  zener:    {ar: 'دايود زينر', en: 'Zener diode', unit: 'V', val: 6.2, min: 2, max: 30},
  lamp:     {ar: 'مصباح 12V', en: 'Lamp 12 V', unit: 'Ω', val: 24, min: 1, max: 1e4},
  switch:   {ar: 'مفتاح', en: 'Switch', unit: '', val: 1},
  ammeter:  {ar: 'أميتر', en: 'Ammeter', unit: 'A', val: 0},
  voltmeter:{ar: 'فولتميتر', en: 'Voltmeter', unit: 'V', val: 0},
  cap:      {ar: 'متسعة', en: 'Capacitor', unit: 'F', val: 1e-5, min: 1e-12, max: 1},
  npn:      {ar: 'ترانزستور NPN', en: 'NPN transistor', unit: '', val: '2N2222', beta: 150},
  pnp:      {ar: 'ترانزستور PNP', en: 'PNP transistor', unit: '', val: '2N2907', beta: 150},
  opamp:    {ar: 'مضخم عمليات 741', en: 'Op-amp 741', unit: '', val: '741'},
  bb:       {ar: 'لوحة توصيل (بريدبورد)', en: 'Breadboard', unit: '', val: 0},
  ind:      {ar: 'ملف (محاثة)', en: 'Inductor', unit: 'H', val: 0.01, min: 1e-6, max: 100},
  fgen:     {ar: 'مولّد الإشارات', en: 'Function generator', unit: '', val: 0, freq: 1000, vpp: 5, off: 0, wave: 'sine'},
  xfmr:     {ar: 'محولة 12V×2', en: 'Transformer 12 V × 2', unit: 'V', val: 12, min: 1, max: 48, freq: 50},
  scope:    {ar: 'راسم الإشارة (أوسيلوسكوب)', en: 'Oscilloscope', unit: '', val: 0},
  watt:     {ar: 'واطميتر', en: 'Wattmeter', unit: '', val: 0},
  megger:   {ar: 'ميجر (فاحص العزل)', en: 'Megger (insulation tester)', unit: 'V', val: 500},
  ins:      {ar: 'عزل ملف أو كابل', en: 'Winding / cable insulation', unit: 'MΩ', val: 500, min: 0.01, max: 1e5},
  lcr:      {ar: 'جهاز LCR', en: 'LCR meter', unit: '', val: 0}
};
/* transistor models: pin order left to right as seen from the flat face, and a typical hFE */
const BJT = {
  '2N2222': {pol: 1, pins: 'EBC', beta: 150}, 'BC547': {pol: 1, pins: 'CBE', beta: 200}, 'BC107': {pol: 1, pins: 'EBC', beta: 180}, 'BD131': {pol: 1, pins: 'ECB', beta: 60}, 'BCY72': {pol: -1, pins: 'EBC', beta: 120},
  '2N2907': {pol: -1, pins: 'EBC', beta: 150}, 'BC557': {pol: -1, pins: 'CBE', beta: 200}, '2N3906': {pol: -1, pins: 'EBC', beta: 180}
};
/* multimeter dial: m = function, r = full-scale range in base units, u = display unit, k = factor to display unit.
   Jacks: 0 = 10A, 1 = mA µA, 2 = COM, 3 = VΩ */
const DIAL = [
  {id: 'ohm20M', m: 'ohm', r: 20e6, u: 'MΩ', k: 1e-6, a: -80}, {id: 'ohm2M', m: 'ohm', r: 2e6, u: 'MΩ', k: 1e-6, a: -68},
  {id: 'ohm200k', m: 'ohm', r: 2e5, u: 'kΩ', k: 1e-3, a: -56}, {id: 'ohm20k', m: 'ohm', r: 2e4, u: 'kΩ', k: 1e-3, a: -44},
  {id: 'ohm2k', m: 'ohm', r: 2e3, u: 'kΩ', k: 1e-3, a: -32}, {id: 'ohm200', m: 'ohm', r: 200, u: 'Ω', k: 1, a: -20},
  {id: 'dio', m: 'dio', r: 2, u: 'V', k: 1, a: -8},
  {id: 'dcv200m', m: 'dcv', r: 0.2, u: 'mV', k: 1e3, a: 8}, {id: 'dcv2', m: 'dcv', r: 2, u: 'V', k: 1, a: 20},
  {id: 'dcv20', m: 'dcv', r: 20, u: 'V', k: 1, a: 32}, {id: 'dcv200', m: 'dcv', r: 200, u: 'V', k: 1, a: 44}, {id: 'dcv1000', m: 'dcv', r: 1000, u: 'V', k: 1, a: 56},
  {id: 'acv750', m: 'acv', r: 750, u: 'V', k: 1, a: 70}, {id: 'acv200', m: 'acv', r: 200, u: 'V', k: 1, a: 82}, {id: 'acv20', m: 'acv', r: 20, u: 'V', k: 1, a: 94}, {id: 'acv2', m: 'acv', r: 2, u: 'V', k: 1, a: 106},
  {id: 'cap200u', m: 'cap', r: 2e-4, u: 'µF', k: 1e6, a: 120}, {id: 'cap2u', m: 'cap', r: 2e-6, u: 'µF', k: 1e6, a: 132}, {id: 'cap20n', m: 'cap', r: 2e-8, u: 'nF', k: 1e9, a: 144},
  {id: 'aca2m', m: 'aca', r: 0.002, u: 'mA', k: 1e3, a: 158, jack: 1}, {id: 'aca20m', m: 'aca', r: 0.02, u: 'mA', k: 1e3, a: 170, jack: 1},
  {id: 'aca200m', m: 'aca', r: 0.2, u: 'mA', k: 1e3, a: 182, jack: 1}, {id: 'aca10', m: 'aca', r: 10, u: 'A', k: 1, a: 194, jack: 0},
  {id: 'dca10', m: 'dca', r: 10, u: 'A', k: 1, a: -154, jack: 0}, {id: 'dca200m', m: 'dca', r: 0.2, u: 'mA', k: 1e3, a: -142, jack: 1},
  {id: 'dca20m', m: 'dca', r: 0.02, u: 'mA', k: 1e3, a: -130, jack: 1}, {id: 'dca2m', m: 'dca', r: 0.002, u: 'mA', k: 1e3, a: -118, jack: 1},
  {id: 'dca200u', m: 'dca', r: 2e-4, u: 'µA', k: 1e6, a: -106, jack: 1},
  {id: 'hz', m: 'hz', r: 2e5, u: 'kHz', k: 1e-3, a: -93}
];
const DIALS = Object.fromEntries(DIAL.map(d => [d.id, d]));
const LED_VF = {red: 1.8, yellow: 2.0, green: 2.1, blue: 3.0, white: 3.0};
const R_SRC = 0.05, R_AMM = 0.01, R_VM = 1e7, R_SW = 1e-3, G_LEAK = 1e-12, LED_MAX = 0.04, SRC_MAX = 5;
const R_FG = 50, R_XF = 0.5, MEG_RI = c => (+c.val || 500) / 0.002;
const R_10A = 0.01, OHM_VOC = 3, FUSE_MA = 0.2, VD = 0.7, RS_D = 0.5, RZ = 5;
const VBE = 0.7, RBE = 50, VCESAT = 0.2, R_SAT = 2, R_OUT = 75, A_OL = 2e5;
const beta = c => +(c.beta || (BJT[c.val] || {}).beta || 150);
const NT = {dmm: 4, npn: 3, pnp: 3, opamp: 8, scope: 3, watt: 4, xfmr: 3};
let pinsHook = null, linksHook = null;
const nT = c => (pinsHook && pinsHook(c)) || NT[c.type] || 2;
const shuntMA = d => (d && (d.m === 'dca' || d.m === 'aca') && d.jack === 1 ? {0.0002: 1000, 0.002: 100, 0.02: 10, 0.2: 1}[d.r] : 1);

function nodesOf(circ) {
  // union-find over terminals "id:t"
  const par = {}, f = k => (par[k] === undefined ? (par[k] = k) : par[k] === k ? k : (par[k] = f(par[k])));
  const u = (a, b) => { a = f(a); b = f(b); if (a !== b) par[a] = b; };
  circ.comps.forEach(c => { for (let t = 0; t < nT(c); t++) f(c.id + ':' + t); });
  if (linksHook) circ.comps.forEach(c => { const L = linksHook(c); if (L) L.forEach(([a, b]) => u(c.id + ':' + a, c.id + ':' + b)); });
  circ.wires.forEach(w => u(w.a.c + ':' + w.a.t, w.b.c + ':' + w.b.t));
  const idx = {}; let n = 0;
  Object.keys(par).forEach(k => { const r = f(k); if (idx[r] === undefined) idx[r] = n++; });
  const node = k => idx[f(k)];
  return {node, count: n};
}

function solveLinear(A, b) {
  const n = b.length;
  for (let i = 0; i < n; i++) {
    let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
    if (Math.abs(A[p][i]) < 1e-18) continue;
    [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]];
    for (let r = i + 1; r < n; r++) { const k = A[r][i] / A[i][i]; if (!k) continue; for (let c = i; c < n; c++) A[r][c] -= k * A[i][c]; b[r] -= k * b[i]; }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let c = i + 1; c < n; c++) s -= A[i][c] * x[c]; x[i] = Math.abs(A[i][i]) < 1e-18 ? 0 : s / A[i][i]; }
  return x;
}

const ACTIVE_SKIP = {bb: 1, node: 1, lsw: 1, lled: 1, probe: 1, clk: 1, pulse: 1, seg: 1, ic: 1, lcr: 1};
const wave = (c, t) => { const f = +c.freq || 1000, ph = (t * f) % 1, a = (+c.vpp || 0) / 2, o = +c.off || 0;
  const w = c.wave === 'square' ? (ph < 0.5 ? 1 : -1) : c.wave === 'tri' ? (ph < 0.5 ? 4 * ph - 1 : 3 - 4 * ph) : Math.sin(2 * Math.PI * ph);
  return o + a * w; };
const xfV = (c, t) => (+c.val || 12) * Math.SQRT2 * Math.sin(2 * Math.PI * (+c.freq || 50) * t);

function prep(circ) {
  const {node, count} = nodesOf(circ);
  const comps = circ.comps.filter(c => !(c.type === 'led' && c.burnt) && !ACTIVE_SKIP[c.type]);
  const used = new Set(); comps.forEach(c => { for (let t = 0; t < nT(c); t++) used.add(node(c.id + ':' + t)); });
  const src = comps.find(c => c.type === 'supply' || c.type === 'battery' || c.type === 'fgen' || c.type === 'xfmr');
  const ref = src ? node(src.id + ':' + (src.type === 'fgen' || src.type === 'supply' || src.type === 'battery' ? 1 : 1)) : (used.size ? [...used][0] : 0);
  const map = []; let m = 0; for (let i = 0; i < count; i++) map[i] = i === ref || !used.has(i) ? -1 : m++;
  const R = (c, ch) => { const md = BJT[c.val] || BJT[c.type === 'pnp' ? '2N2907' : '2N2222']; return md.pins.indexOf(ch); };
  const N = (c, t) => node(c.id + ':' + t);
  return {circ, node, count, comps, map, m, R, N};
}
const ilim = c => Math.max(0, +(c.ilim ?? PARTS.supply.ilim));
function initState(P) {
  const st = {};
  P.comps.forEach(c => { if (c.type === 'led' || c.type === 'diode') st[c.id] = false; if (c.type === 'zener') st[c.id] = 'off'; if (c.type === 'supply') st[c.id] = false; if (c.type === 'npn' || c.type === 'pnp') st[c.id] = 'off'; if (c.type === 'opamp') st[c.id] = 'lin'; });
  return st;
}
/* one operating point. tc = null for DC, or {t, dt, vc, il} for a transient step (backward Euler) */
function iterate(P, st, tc) {
  const {comps, map, m, R, N, count} = P;
  let v = new Array(count).fill(0);
  for (let it = 0; it < 80; it++) {
    const A = Array.from({length: m}, () => new Array(m).fill(0)), b = new Array(m).fill(0);
    const G = (a, k, g) => { a = map[a]; k = map[k]; if (a >= 0) A[a][a] += g; if (k >= 0) A[k][k] += g; if (a >= 0 && k >= 0) { A[a][k] -= g; A[k][a] -= g; } };
    const I = (a, k, i) => { a = map[a]; k = map[k]; if (a >= 0) b[a] -= i; if (k >= 0) b[k] += i; }; // current i flowing a -> k inside the element
    const VC = (p, q, x, y, gm, off) => { p = map[p]; q = map[q]; x = map[x]; y = map[y];
      if (p >= 0) { if (x >= 0) A[p][x] += gm; if (y >= 0) A[p][y] -= gm; b[p] += off; }
      if (q >= 0) { if (x >= 0) A[q][x] -= gm; if (y >= 0) A[q][y] += gm; b[q] -= off; } };
    for (let i = 0; i < m; i++) A[i][i] += G_LEAK;
    comps.forEach(c => {
      const a = N(c, 0), k = N(c, 1);
      switch (c.type) {
        case 'supply': if (st[c.id]) I(a, k, -ilim(c)); else { G(a, k, 1 / R_SRC); I(a, k, -(+c.val) / R_SRC); } break;
        case 'battery': G(a, k, 1 / R_SRC); I(a, k, -(+c.val) / R_SRC); break;
        case 'resistor': case 'lamp': G(a, k, 1 / Math.max(+c.val, 1e-3)); break;
        case 'ins': G(a, k, 1 / Math.max(+c.val * 1e6, 1)); break;
        case 'pot': G(a, k, 1 / Math.max(+c.val * ((c.pos ?? 50) / 100), 1)); break;
        case 'switch': if (+c.val) G(a, k, 1 / R_SW); break;
        case 'ammeter': G(a, k, 1 / R_AMM); break;
        case 'voltmeter': G(a, k, 1 / R_VM); break;
        case 'led': case 'diode': {
          const vf = c.type === 'led' ? (LED_VF[c.val] || 2) : VD, rs = c.type === 'led' ? 15 : RS_D;
          if (st[c.id]) { G(a, k, 1 / rs); I(a, k, -vf / rs); } else G(a, k, 1e-9); break;
        }
        case 'zener': {
          const vz = +c.val || 6.2;
          if (st[c.id] === 'f') { G(a, k, 1 / RS_D); I(a, k, -VD / RS_D); }
          else if (st[c.id] === 'r') { G(a, k, 1 / RZ); I(a, k, vz / RZ); }
          else G(a, k, 1e-9); break;
        }
        case 'cap': if (tc) { const g = (+c.val) / tc.dt; G(a, k, g); I(a, k, -g * (tc.vc[c.id] || 0)); } G(a, k, 1e-12); break;
        case 'ind': if (tc) { const g = tc.dt / Math.max(+c.val, 1e-9); G(a, k, g); I(a, k, tc.il[c.id] || 0); } else G(a, k, 1e3); G(a, k, 1e-9); break;
        case 'fgen': { const vs = tc ? wave(c, tc.t) : (+c.off || 0); G(a, k, 1 / R_FG); I(a, k, -vs / R_FG); break; }
        case 'xfmr': { const vs = tc ? xfV(c, tc.t) : 0, ct = N(c, 1), bo = N(c, 2); G(a, ct, 1 / R_XF); I(a, ct, -vs / R_XF); G(ct, bo, 1 / R_XF); I(ct, bo, -vs / R_XF); break; }
        case 'scope': { const gn = N(c, 2); G(N(c, 0), gn, 1e-6); G(N(c, 1), gn, 1e-6); break; }
        case 'watt': G(a, k, 1 / R_AMM); G(N(c, 2), N(c, 3), 1e-6); break;
        case 'megger': if (c.test) { const ri = MEG_RI(c); G(a, k, 1 / ri); I(a, k, -(+c.val || 500) / ri); } else G(a, k, 1e-9); break;
        case 'npn': case 'pnp': {
          const e = N(c, R(c, 'E')), bb = N(c, R(c, 'B')), co = N(c, R(c, 'C')), gd = 1 / RBE, gm = beta(c) / RBE;
          const [an, ca] = c.type === 'npn' ? [bb, e] : [e, bb], [hi, lo] = c.type === 'npn' ? [co, e] : [e, co];
          G(co, e, 1e-7);
          if (st[c.id] === 'off') { G(an, ca, 1e-9); break; }
          G(an, ca, gd); I(an, ca, -VBE * gd);
          if (st[c.id] === 'act') VC(hi, lo, an, ca, gm, gm * VBE); else { G(hi, lo, 1 / R_SAT); I(hi, lo, -VCESAT / R_SAT); }
          break;
        }
        case 'opamp': {
          const vn = N(c, 1), vp = N(c, 2), vm = N(c, 3), o = N(c, 5), vpl = N(c, 6), g = 1 / R_OUT;
          if (st[c.id] === 'hi') { G(o, vpl, g); I(o, vpl, 1.5 * g); }
          else if (st[c.id] === 'lo') { G(o, vm, g); I(o, vm, -1.5 * g); }
          else { const mo = map[o]; if (mo >= 0) { A[mo][mo] += g; [[vpl, -0.5 * g], [vm, -0.5 * g], [vp, -A_OL * g], [vn, A_OL * g]].forEach(([n, x]) => { const k2 = map[n]; if (k2 >= 0) A[mo][k2] += x; }); } }
          break;
        }
        case 'dmm': {
          const d = DIALS[c.val] || DIALS.dcv20, j10 = N(c, 0), jm = N(c, 1), jc = N(c, 2), jv = N(c, 3);
          G(j10, jc, 1 / R_10A);
          if (!c.fuse) G(jm, jc, 1 / shuntMA(d));
          if (d.m === 'ohm') { const ri = d.r / 2; G(jv, jc, 1 / ri); I(jv, jc, -OHM_VOC / ri); }
          else if (d.m === 'dio') { G(jv, jc, 1 / 2300); I(jv, jc, -OHM_VOC / 2300); }
          else G(jv, jc, 1 / R_VM);
        }
      }
    });
    const x = solveLinear(A, b);
    v = map.map(i => (i < 0 ? 0 : x[i]));
    let changed = false;
    comps.forEach(c => {
      if (st[c.id] === undefined) return;
      const d = v[N(c, 0)] - v[N(c, 1)];
      let want = st[c.id];
      if (c.type === 'led' || c.type === 'diode') { const vf = c.type === 'led' ? (LED_VF[c.val] || 2) : VD; want = st[c.id] ? d > vf - 1e-6 : d > vf; }
      else if (c.type === 'zener') { const vz = +c.val || 6.2; want = d > VD ? 'f' : d < -vz ? 'r' : (st[c.id] === 'f' && d > VD - 1e-6) ? 'f' : (st[c.id] === 'r' && d < -vz + 1e-6) ? 'r' : 'off'; }
      else if (c.type === 'supply') { if (st[c.id]) want = !(d > +c.val + 1e-6); else want = (+c.val - d) / R_SRC > ilim(c) + 1e-9; }
      else if (c.type === 'npn' || c.type === 'pnp') {
        const s = c.type === 'npn' ? 1 : -1, V = t => v[N(c, R(c, t))], vbe = s * (V('B') - V('E')), vce = s * (V('C') - V('E'));
        const ib = (vbe - VBE) / RBE, icsat = (vce - VCESAT) / R_SAT;
        if (st[c.id] === 'off') want = vbe > VBE ? (vce < VCESAT ? 'sat' : 'act') : 'off';
        else if (vbe < VBE - 1e-6) want = 'off';
        else if (st[c.id] === 'act') want = vce < VCESAT - 1e-6 ? 'sat' : 'act';
        else want = icsat > beta(c) * ib + 1e-9 ? 'act' : 'sat';
      }
      else if (c.type === 'opamp') {
        const V = t => v[N(c, t)], vpl = V(6), vm = V(3), lin = (vpl + vm) / 2 + A_OL * (V(2) - V(1));
        if (st[c.id] === 'lin') want = lin > vpl - 1.5 ? 'hi' : lin < vm + 1.5 ? 'lo' : 'lin';
        else if (st[c.id] === 'hi') want = lin < vpl - 1.5 - 1e-6 ? 'lin' : 'hi';
        else want = lin > vm + 1.5 + 1e-6 ? 'lin' : 'lo';
      }
      if (want !== st[c.id]) { st[c.id] = want; changed = true; }
    });
    if (!changed) break;
  }
  return v;
}
/* per-part currents and readings at one solution */
function measure(P, v, st, tc) {
  const {N, R} = P, o = {};
  P.circ.comps.forEach(c => {
    if (ACTIVE_SKIP[c.type]) return;
    const a = N(c, 0), k = N(c, 1), d = v[a] - v[k]; let i = 0, out = null, x = null;
    if (c.type === 'led' && c.burnt) i = 0;
    else switch (c.type) {
      case 'supply': i = st[c.id] ? -ilim(c) : (d - +c.val) / R_SRC; x = {cc: !!st[c.id]}; break;
      case 'battery': i = (d - +c.val) / R_SRC; break;
      case 'resistor': case 'lamp': i = d / Math.max(+c.val, 1e-3); break;
      case 'ins': i = d / Math.max(+c.val * 1e6, 1); break;
      case 'pot': i = d / Math.max(+c.val * ((c.pos ?? 50) / 100), 1); break;
      case 'switch': i = +c.val ? d / R_SW : 0; break;
      case 'ammeter': i = d / R_AMM; break;
      case 'voltmeter': i = d / R_VM; break;
      case 'led': case 'diode': { const vf = c.type === 'led' ? (LED_VF[c.val] || 2) : VD, rs = c.type === 'led' ? 15 : RS_D; i = st[c.id] ? (d - vf) / rs : 0; break; }
      case 'zener': { const vz = +c.val || 6.2; i = st[c.id] === 'f' ? (d - VD) / RS_D : st[c.id] === 'r' ? (d + vz) / RZ : 0; break; }
      case 'cap': i = tc ? (+c.val) / tc.dt * (d - (tc.vc[c.id] || 0)) : 0; break;
      case 'ind': i = tc ? (tc.il[c.id] || 0) + tc.dt / Math.max(+c.val, 1e-9) * d : d * 1e3; break;
      case 'fgen': i = (d - (tc ? wave(c, tc.t) : (+c.off || 0))) / R_FG; break;
      case 'xfmr': { const vs = tc ? xfV(c, tc.t) : 0, V = t => v[N(c, t)], i1 = (V(0) - V(1) - vs) / R_XF, i2 = (V(1) - V(2) - vs) / R_XF; out = [-i1, i1 - i2, i2]; i = i1; break; }
      case 'scope': { const V = t => v[N(c, t)]; x = {c1: V(0) - V(2), c2: V(1) - V(2)}; out = [-(V(0) - V(2)) * 1e-6, -(V(1) - V(2)) * 1e-6, (V(0) + V(1) - 2 * V(2)) * 1e-6]; break; }
      case 'watt': { const V = t => v[N(c, t)], ic = d / R_AMM, vv = V(2) - V(3); i = ic; x = {p: vv * ic, vv, ic}; out = [-ic, ic, -vv * 1e-6, vv * 1e-6]; break; }
      case 'megger': { const ri = MEG_RI(c); i = c.test ? (d - (+c.val || 500)) / ri : d * 1e-9; x = {r: c.test && -i > 1e-12 ? d / -i : Infinity, v: d}; break; }
      case 'npn': case 'pnp': {
        const s = c.type === 'npn' ? 1 : -1, ie_ = R(c, 'E'), ib_ = R(c, 'B'), ic_ = R(c, 'C'), V = t => v[N(c, t)];
        const vbe = s * (V(ib_) - V(ie_)), vce = s * (V(ic_) - V(ie_)), on = st[c.id] !== 'off';
        const ib = on ? (vbe - VBE) / RBE : 0, ic = st[c.id] === 'act' ? beta(c) * ib : st[c.id] === 'sat' ? (vce - VCESAT) / R_SAT : 0;
        x = {ib, ic, ie: ib + ic, vbe, vce, state: st[c.id]}; out = [0, 0, 0]; out[ib_] = -s * ib; out[ic_] = -s * ic; out[ie_] = s * (ib + ic); i = ic; break;
      }
      case 'opamp': {
        const V = t => v[N(c, t)], io = st[c.id] === 'hi' ? (V(5) - V(6) + 1.5) / R_OUT : st[c.id] === 'lo' ? (V(5) - V(3) - 1.5) / R_OUT : (V(5) - ((V(6) + V(3)) / 2 + A_OL * (V(2) - V(1)))) / R_OUT;
        x = {vo: V(5), vd: V(2) - V(1), state: st[c.id]}; out = new Array(8).fill(0); out[5] = -io; break;
      }
      case 'dmm': {
        const dl = DIALS[c.val] || DIALS.dcv20, V = t => v[N(c, t)];
        const i10 = (V(0) - V(2)) / R_10A, im = c.fuse ? 0 : (V(1) - V(2)) / shuntMA(dl), vv = V(3) - V(2);
        const iv = dl.m === 'ohm' ? (vv - OHM_VOC) / (dl.r / 2) : dl.m === 'dio' ? (vv - OHM_VOC) / 2300 : vv / R_VM;
        x = {i10, im, vv, iv}; out = [-i10, -im, i10 + im + iv, -iv]; break;
      }
    }
    if (!out) out = new Array(nT(c)).fill(0).map((_, t) => (t === 0 ? -i : t === 1 ? i : 0));
    o[c.id] = {i, d, out, x};
  });
  return o;
}
/* build the result object from one measurement (DC) or from averages over a transient window */
function finalize(P, M, agg) {
  const res = {v: agg ? agg.v : M.v, node: P.node, cur: {}, vd: {}, out: {}, cc: {}, dmm: {}, bjt: {}, op: {}, watt: {}, meg: {}, scope: {}, irms: {}, warn: [], tran: !!agg};
  P.circ.comps.forEach(c => {
    const q = M[c.id]; if (!q) { if (ACTIVE_SKIP[c.type]) return; res.cur[c.id] = 0; res.vd[c.id] = 0; return; }
    const i = q.i, d = q.d; res.cur[c.id] = i; res.vd[c.id] = d; res.out[c.id] = q.out; res.irms[c.id] = q.irms ?? Math.abs(i);
    if (c.type === 'supply') res.cc[c.id] = q.x.cc;
    if (c.type === 'npn' || c.type === 'pnp') res.bjt[c.id] = q.x;
    if (c.type === 'opamp') res.op[c.id] = q.x;
    if (c.type === 'watt') res.watt[c.id] = {p: agg ? agg.x[c.id].p : q.x.p, vr: agg ? agg.x[c.id].vr : Math.abs(q.x.vv), ir: agg ? agg.x[c.id].ir : Math.abs(q.x.ic)};
    if (c.type === 'megger') res.meg[c.id] = q.x;
    if (c.type === 'scope' && agg) res.scope[c.id] = agg.scope[c.id];
    if (c.type === 'dmm') {
      const dl = DIALS[c.val] || DIALS.dcv20, g = agg ? agg.x[c.id] : null, X = q.x;
      let read = 0, ol = false;
      const pick = k => (g ? g[k] : X[k]), rmsOf = k => (g ? g[k + 'R'] : 0);
      if (dl.m === 'ohm') { const iout = -X.iv; read = iout > 1e-15 ? X.vv / iout : Infinity; ol = !(read < dl.r * 0.9995); }
      else if (dl.m === 'dio') { read = X.vv; ol = X.vv > 1.999; }
      else if (dl.m === 'dcv') { read = pick('vv'); ol = Math.abs(read) > (dl.r >= 1000 ? 1000 : dl.r * 0.9995); }
      else if (dl.m === 'acv') { read = rmsOf('vv'); ol = read > (dl.r >= 750 ? 750 : dl.r * 0.9995); }
      else if (dl.m === 'dca') { read = pick(dl.jack === 0 ? 'i10' : 'im'); ol = Math.abs(read) > dl.r * 0.9995; }
      else if (dl.m === 'aca') { read = rmsOf(dl.jack === 0 ? 'i10' : 'im'); ol = read > dl.r * 0.9995; }
      else if (dl.m === 'hz') { read = g ? g.hz : 0; ol = read > 2e5; }
      res.dmm[c.id] = {read, ol, m: dl.m, dial: dl, live: dl.m === 'ohm' && Math.abs(X.vv) > OHM_VOC * 1.02};
      const imax = g ? g.imMax : Math.abs(X.im);
      if (!c.fuse && imax > FUSE_MA) res.warn.push({id: c.id, kind: 'fuse'});
      if (Math.abs(pick('i10')) > 10) res.warn.push({id: c.id, kind: 'over10'});
    }
    if (c.type === 'battery' && Math.abs(i) > SRC_MAX) res.warn.push({id: c.id, kind: 'short'});
    if (c.type === 'led' && !c.burnt && i > LED_MAX) res.warn.push({id: c.id, kind: 'burn'});
    if (c.type === 'ammeter' && Math.abs(i) > 2) res.warn.push({id: c.id, kind: 'ammeter'});
  });
  return res;
}
function solve(circ) {
  const P = prep(circ), st = initState(P), v = iterate(P, st, null), M = measure(P, v, st, null); M.v = v;
  return finalize(P, M, null);
}
const needsTran = circ => circ.comps.some(c => c.type === 'cap' || c.type === 'ind' || c.type === 'fgen' || c.type === 'xfmr' || c.type === 'scope' || c.type === 'watt');
/* transient: advance the persistent state S by `span` seconds in steps of at most dtMax; returns a result built from
   averages over the window, plus oscilloscope traces (time from the window start) */
function tran(circ, S, span, dtMax, maxSteps) {
  const P = prep(circ);
  if (!S.st) { S.st = initState(P); S.t = S.t || 0; S.vc = S.vc || {}; S.il = S.il || {}; }
  P.comps.forEach(c => { if (S.st[c.id] === undefined) Object.assign(S.st, initState({comps: [c]})); });
  let n = Math.max(1, Math.ceil(span / dtMax)); if (maxSteps && n > maxSteps) n = maxSteps; const dt = span / n;
  const acc = {}, scope = {}, cross = {}, sum = {};
  P.circ.comps.forEach(c => { if (c.type === 'scope') scope[c.id] = {t: [], c1: [], c2: [], dt}; });
  let last = null, lastV = null;
  for (let s = 0; s < n; s++) {
    const t = S.t + dt, tc = {t, dt, vc: S.vc, il: S.il};
    const v = iterate(P, S.st, tc), M = measure(P, v, S.st, tc);
    P.comps.forEach(c => { if (c.type === 'cap') S.vc[c.id] = M[c.id].d; if (c.type === 'ind') S.il[c.id] = M[c.id].i; });
    Object.entries(M).forEach(([id, q]) => {
      const a = sum[id] || (sum[id] = {i: 0, i2: 0, d: 0, out: q.out.map(() => 0), x: {}});
      a.i += q.i; a.i2 += q.i * q.i; a.d += q.d; q.out.forEach((u, k) => { a.out[k] += u; });
      if (q.x) Object.entries(q.x).forEach(([k, u]) => { if (typeof u === 'number') { a.x[k] = (a.x[k] || 0) + u; a.x[k + '2'] = (a.x[k + '2'] || 0) + u * u; a.x[k + 'M'] = Math.max(a.x[k + 'M'] || 0, Math.abs(u)); } });
      if (scope[id]) { scope[id].t.push(s * dt); scope[id].c1.push(q.x.c1); scope[id].c2.push(q.x.c2); }
      if (q.x && q.x.vv !== undefined) { const cr = cross[id] || (cross[id] = {prev: null, n: 0, first: null, lastT: null}); const pv = cr.prev; cr.prev = q.x.vv; cr.vals = cr.vals || []; cr.vals.push(q.x.vv); }
    });
    S.t = t; last = M; lastV = v;
  }
  const avg = {}, aggx = {};
  Object.entries(sum).forEach(([id, a]) => {
    const q = last[id]; avg[id] = {i: a.i / n, irms: Math.sqrt(a.i2 / n), d: a.d / n, out: a.out.map(u => u / n), x: q.x};
    const g = {}; Object.keys(a.x).forEach(k => { if (!/[2M]$/.test(k)) { const mu = a.x[k] / n, ms = a.x[k + '2'] / n; g[k] = mu; g[k + 'R'] = Math.sqrt(Math.max(0, ms - mu * mu)); g[k + 'Max'] = a.x[k + 'M']; } });
    if (cross[id]) { const vals = cross[id].vals, mu = g.vv || 0; let cnt = 0, firstI = -1, lastI = -1; for (let k = 1; k < vals.length; k++) if (vals[k - 1] < mu && vals[k] >= mu) { cnt++; if (firstI < 0) firstI = k; lastI = k; } g.hz = cnt >= 2 ? (cnt - 1) / ((lastI - firstI) * dt) : 0; }
    if (g.imMax === undefined && a.x.imM !== undefined) g.imMax = a.x.imM;
    if (a.x.p !== undefined) { g.p = a.x.p / n; g.vr = Math.sqrt(a.x.vv2 / n); g.ir = Math.sqrt(a.x.ic2 / n); }
    aggx[id] = g;
  });
  avg.v = lastV;
  Object.values(scope).forEach(sc => {
    const m1 = sc.c1.reduce((p, u) => p + u, 0) / sc.c1.length, m2 = sc.c2.reduce((p, u) => p + u, 0) / sc.c2.length;
    const stat = (arr, mu) => ({mean: mu, max: Math.max(...arr), min: Math.min(...arr), rms: Math.sqrt(arr.reduce((p, u) => p + u * u, 0) / arr.length)});
    sc.s1 = stat(sc.c1, m1); sc.s2 = stat(sc.c2, m2);
    const fr = (arr, mu) => { let cnt = 0, f0 = -1, f1 = -1; const hy = (Math.max(...arr) - Math.min(...arr)) * 0.05; let arm = false; for (let k = 1; k < arr.length; k++) { if (arr[k] < mu - hy) arm = true; if (arm && arr[k] >= mu + hy) { arm = false; cnt++; if (f0 < 0) f0 = k; f1 = k; } } return cnt >= 2 ? (cnt - 1) / ((f1 - f0) * sc.dt) : 0; };
    sc.s1.f = fr(sc.c1, m1); sc.s2.f = fr(sc.c2, m2);
  });
  const res = finalize(P, Object.assign(avg, {v: lastV}), {v: lastV, x: aggx, scope});
  // waveform-shaped parts (LEDs, lamps) use the average current already; bipolar devices keep their last state
  return res;
}

/* 2000-count display text for a multimeter reading */
function dmmText(r) {
  if (!r) return '';
  const d = r.dial; if (r.ol) return 'OL';
  if (d.m === 'hz') { const f = r.read; return f < 2000 ? f.toFixed(f < 200 ? 1 : 0) : (f / 1000).toFixed(f < 2e4 ? 3 : 2); }
  const full = d.r * d.k, dec = full >= 750 ? 0 : Math.max(0, 3 - Math.floor(Math.log10(full) + 1e-9));
  const x = r.read * d.k; return (x < 0 ? '-' : '') + Math.abs(x).toFixed(dec);
}

const hzUnit = r => (r && r.dial.m === 'hz' ? (r.read < 2000 ? 'Hz' : 'kHz') : r ? r.dial.u : '');
const api = {hzUnit, PARTS, LED_VF, DIAL, DIALS, BJT, solve, tran, needsTran, wave, nodesOf, nT, dmmText, LED_MAX, setPins: f => { pinsHook = f; }, setLinks: f => { linksHook = f; }};
if (typeof module !== 'undefined') module.exports = api; else root.VLAB = api;
})(this);

/* Questions asked inside the page. In an exam a browser dialog (confirm, prompt) closes the full screen, and the exam page
   counts that as leaving the exam; these boxes do not. LABASK.yes(text, cb) and LABASK.value(label, current, cb). */
if (typeof window !== 'undefined') window.LABASK = (() => {
  const T = (a, e) => (document.documentElement.dataset.lang === 'en' ? e : a);
  const open = (html, done) => {
    const d = document.createElement('div'); d.className = 'xlock labask'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true');
    d.innerHTML = `<form style="background:#12303d;color:#fff;border-radius:16px;padding:18px;max-width:420px;font-size:17px;line-height:1.7">${html}<div style="display:flex;gap:10px;margin-top:14px"><button type="submit" style="flex:1;font:inherit;font-weight:700;min-height:46px;border:0;border-radius:10px;background:#1f7a4d;color:#fff;cursor:pointer">${T('موافق', 'OK')}</button><button type="button" data-no style="flex:1;font:inherit;font-weight:700;min-height:46px;border:1px solid #7a93a3;border-radius:10px;background:transparent;color:#fff;cursor:pointer">${T('رجوع', 'Back')}</button></div></form>`;
    const close = () => d.remove(); d.querySelector('[data-no]').onclick = close; d.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    d.querySelector('form').onsubmit = e => { e.preventDefault(); const i = d.querySelector('input'), v = i && i.value; close(); done(v); };
    document.body.appendChild(d); const f = d.querySelector('input') || d.querySelector('[type=submit]'); f.focus(); if (f.select) f.select();
  };
  const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  return {yes: (text, cb) => open(`<div>${esc(text)}</div>`, cb),
    value: (label, cur, cb) => open(`<label>${esc(label)}<input type="text" inputmode="decimal" dir="ltr" autocomplete="off" value="${+cur}" style="display:block;width:100%;box-sizing:border-box;margin-top:8px;font:inherit;font-size:22px;padding:8px;border-radius:8px;border:1px solid #7a93a3;background:#0c2530;color:#fff"></label>`,
      v => { v = String(v).replace(/[\u0660-\u0669]/g, c => c.charCodeAt(0) - 0x660).replace(/[,\u066B]/g, '.').trim(); if (v !== '' && isFinite(+v)) cb(+v); })};
})();
