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
  bb:       {ar: 'لوحة توصيل (بريدبورد)', en: 'Breadboard', unit: '', val: 0}
};
/* transistor models: pin order left to right as seen from the flat face, and a typical hFE */
const BJT = {
  '2N2222': {pol: 1, pins: 'EBC', beta: 150}, 'BC547': {pol: 1, pins: 'CBE', beta: 200}, 'BC107': {pol: 1, pins: 'EBC', beta: 180}, 'BD131': {pol: 1, pins: 'ECB', beta: 60}, 'BCY72': {pol: -1, pins: 'EBC', beta: 120},
  '2N2907': {pol: -1, pins: 'EBC', beta: 150}, 'BC557': {pol: -1, pins: 'CBE', beta: 200}, '2N3906': {pol: -1, pins: 'EBC', beta: 180}
};
/* multimeter dial: m = function, r = full-scale range in base units, u = display unit, k = factor to display unit.
   Jacks: 0 = 10A, 1 = mA µA, 2 = COM, 3 = VΩ */
const DIAL = [
  {id: 'ohm20M', m: 'ohm', r: 20e6, u: 'MΩ', k: 1e-6, a: -80}, {id: 'ohm2M', m: 'ohm', r: 2e6, u: 'MΩ', k: 1e-6, a: -65},
  {id: 'ohm200k', m: 'ohm', r: 2e5, u: 'kΩ', k: 1e-3, a: -50}, {id: 'ohm20k', m: 'ohm', r: 2e4, u: 'kΩ', k: 1e-3, a: -35},
  {id: 'ohm2k', m: 'ohm', r: 2e3, u: 'kΩ', k: 1e-3, a: -20}, {id: 'ohm200', m: 'ohm', r: 200, u: 'Ω', k: 1, a: -5},
  {id: 'dcv200m', m: 'dcv', r: 0.2, u: 'mV', k: 1e3, a: 25}, {id: 'dcv2', m: 'dcv', r: 2, u: 'V', k: 1, a: 40},
  {id: 'dcv20', m: 'dcv', r: 20, u: 'V', k: 1, a: 55}, {id: 'dcv200', m: 'dcv', r: 200, u: 'V', k: 1, a: 70},
  {id: 'dcv1000', m: 'dcv', r: 1000, u: 'V', k: 1, a: 85},
  {id: 'dca10', m: 'dca', r: 10, u: 'A', k: 1, a: -160, jack: 0}, {id: 'dca200m', m: 'dca', r: 0.2, u: 'mA', k: 1e3, a: -145, jack: 1},
  {id: 'dca20m', m: 'dca', r: 0.02, u: 'mA', k: 1e3, a: -130, jack: 1}, {id: 'dca2m', m: 'dca', r: 0.002, u: 'mA', k: 1e3, a: -115, jack: 1},
  {id: 'dca200u', m: 'dca', r: 2e-4, u: 'µA', k: 1e6, a: -100, jack: 1}
];
const DIALS = Object.fromEntries(DIAL.map(d => [d.id, d]));
const LED_VF = {red: 1.8, yellow: 2.0, green: 2.1, blue: 3.0, white: 3.0};
const R_SRC = 0.05, R_AMM = 0.01, R_VM = 1e7, R_SW = 1e-3, G_LEAK = 1e-9, LED_MAX = 0.04, SRC_MAX = 5;
const R_10A = 0.01, OHM_VOC = 3, FUSE_MA = 0.2, VD = 0.7, RS_D = 0.5, RZ = 5;
const VBE = 0.7, RBE = 50, VCESAT = 0.2, R_SAT = 2, R_OUT = 75, A_OL = 2e5;
const beta = c => +(c.beta || (BJT[c.val] || {}).beta || 150);
const NT = {dmm: 4, npn: 3, pnp: 3, opamp: 8};
let pinsHook = null, linksHook = null;
const nT = c => (pinsHook && pinsHook(c)) || NT[c.type] || 2;
const shuntMA = d => (d && d.m === 'dca' && d.jack === 1 ? {0.0002: 1000, 0.002: 100, 0.02: 10, 0.2: 1}[d.r] : 1);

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

function solve(circ) {
  const {node, count} = nodesOf(circ);
  const comps = circ.comps.filter(c => !(c.type === 'led' && c.burnt));
  const src = comps.find(c => c.type === 'supply' || c.type === 'battery');
  const ref = src ? node(src.id + ':1') : 0;
  const map = []; let m = 0; for (let i = 0; i < count; i++) map[i] = i === ref ? -1 : m++;
  const st = {}; // piecewise state: diode/led on, zener 'off'|'f'|'r', supply cc
  comps.forEach(c => { if (c.type === 'led' || c.type === 'diode') st[c.id] = false; if (c.type === 'zener') st[c.id] = 'off'; if (c.type === 'supply') st[c.id] = false; if (c.type === 'npn' || c.type === 'pnp') st[c.id] = 'off'; if (c.type === 'opamp') st[c.id] = 'lin'; });
  const R = (c, ch) => { const m = BJT[c.val] || BJT[c.type === 'pnp' ? '2N2907' : '2N2222']; return m.pins.indexOf(ch); };
  const N = (c, t) => node(c.id + ':' + t);
  const ilim = c => Math.max(0, +(c.ilim ?? PARTS.supply.ilim));
  let v = new Array(count).fill(0);
  for (let it = 0; it < 80; it++) {
    const A = Array.from({length: m}, () => new Array(m).fill(0)), b = new Array(m).fill(0);
    const G = (a, k, g) => { a = map[a]; k = map[k]; if (a >= 0) A[a][a] += g; if (k >= 0) A[k][k] += g; if (a >= 0 && k >= 0) { A[a][k] -= g; A[k][a] -= g; } };
    const I = (a, k, i) => { a = map[a]; k = map[k]; if (a >= 0) b[a] -= i; if (k >= 0) b[k] += i; }; // current i flowing a -> k inside the element
    // current leaving node p through the element to node q = gm*(v(x)-v(y)) - off
    const VC = (p, q, x, y, gm, off) => { p = map[p]; q = map[q]; x = map[x]; y = map[y];
      if (p >= 0) { if (x >= 0) A[p][x] += gm; if (y >= 0) A[p][y] -= gm; b[p] += off; }
      if (q >= 0) { if (x >= 0) A[q][x] -= gm; if (y >= 0) A[q][y] += gm; b[q] -= off; } };
    for (let i = 0; i < m; i++) A[i][i] += G_LEAK;
    comps.forEach(c => {
      const a = N(c, 0), k = N(c, 1);
      switch (c.type) {
        case 'supply': if (st[c.id]) I(a, k, -ilim(c)); else { G(a, k, 1 / R_SRC); I(a, k, -(+c.val) / R_SRC); } break; // terminal 0 = +
        case 'battery': G(a, k, 1 / R_SRC); I(a, k, -(+c.val) / R_SRC); break;
        case 'resistor': case 'lamp': G(a, k, 1 / Math.max(+c.val, 1e-3)); break;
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
        case 'cap': G(a, k, 1e-12); break;
        case 'npn': case 'pnp': {
          const e = N(c, R(c, 'E')), bb = N(c, R(c, 'B')), co = N(c, R(c, 'C')), be = beta(c), gd = 1 / RBE, gm = be / RBE;
          const [an, ca] = c.type === 'npn' ? [bb, e] : [e, bb];       // base-emitter diode anode/cathode
          const [hi, lo] = c.type === 'npn' ? [co, e] : [e, co];       // collector current flows hi -> lo
          G(co, e, 1e-7);
          if (st[c.id] === 'off') { G(an, ca, 1e-9); break; }
          G(an, ca, gd); I(an, ca, -VBE * gd);
          if (st[c.id] === 'act') VC(hi, lo, an, ca, gm, gm * VBE);
          else { G(hi, lo, 1 / R_SAT); I(hi, lo, -VCESAT / R_SAT); }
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
        const V = t => v[N(c, t)], vpl = V(6), vm = V(3), lin = (vpl + vm) / 2 + A_OL * (V(2) - V(1)), vo = V(5);
        if (st[c.id] === 'lin') want = lin > vpl - 1.5 ? 'hi' : lin < vm + 1.5 ? 'lo' : 'lin';
        else if (st[c.id] === 'hi') want = lin < vpl - 1.5 - 1e-6 ? 'lin' : 'hi';
        else want = lin > vm + 1.5 + 1e-6 ? 'lin' : 'lo';
      }
      if (want !== st[c.id]) { st[c.id] = want; changed = true; }
    });
    if (!changed) break;
  }
  // element currents (from terminal 0 to terminal 1 inside the element), voltages, and current leaving each terminal into its wires
  const res = {v, node, cur: {}, vd: {}, out: {}, cc: {}, dmm: {}, bjt: {}, op: {}, warn: []};
  circ.comps.forEach(c => {
    const a = N(c, 0), k = N(c, 1), d = v[a] - v[k]; let i = 0;
    if (c.type === 'led' && c.burnt) i = 0;
    else switch (c.type) {
      case 'supply': i = st[c.id] ? -ilim(c) : (d - +c.val) / R_SRC; res.cc[c.id] = !!st[c.id]; break;
      case 'battery': i = (d - +c.val) / R_SRC; break;
      case 'resistor': case 'lamp': i = d / Math.max(+c.val, 1e-3); break;
      case 'pot': i = d / Math.max(+c.val * ((c.pos ?? 50) / 100), 1); break;
      case 'switch': i = +c.val ? d / R_SW : 0; break;
      case 'ammeter': i = d / R_AMM; break;
      case 'voltmeter': i = d / R_VM; break;
      case 'led': case 'diode': { const vf = c.type === 'led' ? (LED_VF[c.val] || 2) : VD, rs = c.type === 'led' ? 15 : RS_D; i = st[c.id] ? (d - vf) / rs : 0; break; }
      case 'zener': { const vz = +c.val || 6.2; i = st[c.id] === 'f' ? (d - VD) / RS_D : st[c.id] === 'r' ? (d + vz) / RZ : 0; break; }
      case 'cap': i = 0; break;
      case 'npn': case 'pnp': {
        const s = c.type === 'npn' ? 1 : -1, ie_ = R(c, 'E'), ib_ = R(c, 'B'), ic_ = R(c, 'C'), V = t => v[N(c, t)];
        const vbe = s * (V(ib_) - V(ie_)), vce = s * (V(ic_) - V(ie_)), on = st[c.id] !== 'off';
        const ib = on ? (vbe - VBE) / RBE : 0, ic = st[c.id] === 'act' ? beta(c) * ib : st[c.id] === 'sat' ? (vce - VCESAT) / R_SAT : 0;
        res.bjt[c.id] = {ib, ic, ie: ib + ic, vbe, vce, state: st[c.id]};
        const out = [0, 0, 0]; out[ib_] = -s * ib; out[ic_] = -s * ic; out[ie_] = s * (ib + ic); res.out[c.id] = out; i = ic; break;
      }
      case 'opamp': {
        const V = t => v[N(c, t)], io = st[c.id] === 'hi' ? (V(5) - V(6) + 1.5) / R_OUT : st[c.id] === 'lo' ? (V(5) - V(3) - 1.5) / R_OUT : (V(5) - ((V(6) + V(3)) / 2 + A_OL * (V(2) - V(1)))) / R_OUT;
        res.op[c.id] = {vo: V(5), vd: V(2) - V(1), state: st[c.id]}; const out = new Array(8).fill(0); out[5] = -io; res.out[c.id] = out; i = 0; break;
      }
      case 'dmm': {
        const dl = DIALS[c.val] || DIALS.dcv20, V = t => v[N(c, t)];
        const i10 = (V(0) - V(2)) / R_10A, im = c.fuse ? 0 : (V(1) - V(2)) / shuntMA(dl), vv = V(3) - V(2);
        let iv = vv / R_VM, read = 0, ol = false;
        if (dl.m === 'ohm') { const ri = dl.r / 2; iv = (vv - OHM_VOC) / ri; const iout = -iv; read = iout > 1e-15 ? vv / iout : Infinity; ol = !(read < dl.r * 0.9995); }
        else if (dl.m === 'dcv') { read = vv; ol = Math.abs(vv) > (dl.r >= 1000 ? 1000 : dl.r * 0.9995); }
        else { read = dl.jack === 0 ? i10 : im; ol = Math.abs(read) > dl.r * 0.9995; }
        res.dmm[c.id] = {read, ol, m: dl.m, dial: dl, live: dl.m === 'ohm' && Math.abs(vv) > OHM_VOC * 1.02};
        res.out[c.id] = [-i10, -im, i10 + im + iv, -iv];
        if (!c.fuse && Math.abs(im) > FUSE_MA) res.warn.push({id: c.id, kind: 'fuse'});
        if (Math.abs(i10) > 10) res.warn.push({id: c.id, kind: 'over10'});
        i = 0;
      }
    }
    res.cur[c.id] = i; res.vd[c.id] = d;
    if (!res.out[c.id]) res.out[c.id] = [-i, i];
    if (c.type === 'battery' && Math.abs(i) > SRC_MAX) res.warn.push({id: c.id, kind: 'short'});
    if (c.type === 'led' && !c.burnt && i > LED_MAX) res.warn.push({id: c.id, kind: 'burn'});
    if (c.type === 'ammeter' && Math.abs(i) > 2) res.warn.push({id: c.id, kind: 'ammeter'});
  });
  return res;
}

/* 2000-count display text for a multimeter reading */
function dmmText(r) {
  if (!r) return '';
  const d = r.dial; if (r.ol) return 'OL';
  const full = d.r * d.k, dec = Math.max(0, 3 - Math.floor(Math.log10(full) + 1e-9));
  const x = r.read * d.k; return (x < 0 ? '-' : '') + Math.abs(x).toFixed(dec);
}

const api = {PARTS, LED_VF, DIAL, DIALS, BJT, solve, nodesOf, nT, dmmText, LED_MAX, setPins: f => { pinsHook = f; }, setLinks: f => { linksHook = f; }};
if (typeof module !== 'undefined') module.exports = api; else root.VLAB = api;
})(this);
