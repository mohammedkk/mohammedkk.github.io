/* Virtual lab circuit engine: DC nodal analysis with piecewise-linear diodes/LEDs.
   Pure functions, no DOM, so the same file runs in the browser and in node tests. */
(function (root) {
const PARTS = {
  supply:   {ar: 'مجهز قدرة', en: 'DC supply', unit: 'V', val: 12, min: 0, max: 30},
  battery:  {ar: 'بطارية', en: 'Battery', unit: 'V', val: 9, min: 1.5, max: 24},
  resistor: {ar: 'مقاومة', en: 'Resistor', unit: 'Ω', val: 1000, min: 1, max: 1e7},
  pot:      {ar: 'مقاومة متغيرة', en: 'Potentiometer', unit: 'Ω', val: 470, min: 1, max: 1e6},
  led:      {ar: 'ثنائي ضوئي LED', en: 'LED', unit: '', val: 'red'},
  diode:    {ar: 'دايود 1N4007', en: 'Diode 1N4007', unit: '', val: 0},
  lamp:     {ar: 'مصباح 12V', en: 'Lamp 12 V', unit: 'Ω', val: 24, min: 1, max: 1e4},
  switch:   {ar: 'مفتاح', en: 'Switch', unit: '', val: 1},
  ammeter:  {ar: 'أميتر', en: 'Ammeter', unit: 'A', val: 0},
  voltmeter:{ar: 'فولتميتر', en: 'Voltmeter', unit: 'V', val: 0}
};
const LED_VF = {red: 1.8, yellow: 2.0, green: 2.1, blue: 3.0, white: 3.0};
const R_SRC = 0.05, R_AMM = 0.01, R_VM = 1e7, R_SW = 1e-3, G_LEAK = 1e-9, LED_MAX = 0.04, SRC_MAX = 5;

function nodesOf(circ) {
  // union-find over terminals "id:t"
  const par = {}, f = k => (par[k] === undefined ? (par[k] = k) : par[k] === k ? k : (par[k] = f(par[k])));
  const u = (a, b) => { a = f(a); b = f(b); if (a !== b) par[a] = b; };
  circ.comps.forEach(c => { f(c.id + ':0'); f(c.id + ':1'); });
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
  // reference node: negative of the first source, else node 0
  const src = comps.find(c => c.type === 'supply' || c.type === 'battery');
  const ref = src ? node(src.id + ':1') : 0;
  const map = []; let m = 0; for (let i = 0; i < count; i++) map[i] = i === ref ? -1 : m++;
  const on = {}; comps.forEach(c => { if (c.type === 'led' || c.type === 'diode') on[c.id] = false; });
  let v = new Array(count).fill(0);
  for (let it = 0; it < 30; it++) {
    const A = Array.from({length: m}, () => new Array(m).fill(0)), b = new Array(m).fill(0);
    const G = (a, k, g) => { a = map[a]; k = map[k]; if (a >= 0) A[a][a] += g; if (k >= 0) A[k][k] += g; if (a >= 0 && k >= 0) { A[a][k] -= g; A[k][a] -= g; } };
    const I = (a, k, i) => { a = map[a]; k = map[k]; if (a >= 0) b[a] -= i; if (k >= 0) b[k] += i; }; // current i flowing a -> k inside the element
    for (let i = 0; i < m; i++) A[i][i] += G_LEAK;
    comps.forEach(c => {
      const a = node(c.id + ':0'), k = node(c.id + ':1');
      switch (c.type) {
        case 'supply': case 'battery': G(a, k, 1 / R_SRC); I(a, k, -(+c.val) / R_SRC); break; // terminal 0 = +
        case 'resistor': case 'lamp': G(a, k, 1 / Math.max(+c.val, 1e-3)); break;
        case 'pot': G(a, k, 1 / Math.max(+c.val * ((c.pos ?? 50) / 100), 1)); break;
        case 'switch': if (+c.val) G(a, k, 1 / R_SW); break;
        case 'ammeter': G(a, k, 1 / R_AMM); break;
        case 'voltmeter': G(a, k, 1 / R_VM); break;
        case 'led': case 'diode': {
          const vf = c.type === 'led' ? (LED_VF[c.val] || 2) : 0.7, rs = c.type === 'led' ? 15 : 0.5;
          if (on[c.id]) { G(a, k, 1 / rs); I(a, k, -vf / rs); } else G(a, k, 1e-9);
        }
      }
    });
    const x = solveLinear(A, b);
    v = map.map(i => (i < 0 ? 0 : x[i]));
    let changed = false;
    comps.forEach(c => {
      if (on[c.id] === undefined) return;
      const vf = c.type === 'led' ? (LED_VF[c.val] || 2) : 0.7, d = v[node(c.id + ':0')] - v[node(c.id + ':1')];
      const want = on[c.id] ? d > vf - 1e-6 : d > vf;
      if (want !== on[c.id]) { on[c.id] = want; changed = true; }
    });
    if (!changed) break;
  }
  // element currents (from terminal 0 to terminal 1 inside the element) and voltages
  const res = {v, node, cur: {}, vd: {}, warn: []};
  circ.comps.forEach(c => {
    const a = node(c.id + ':0'), k = node(c.id + ':1'), d = v[a] - v[k]; let i = 0;
    if (c.type === 'led' && c.burnt) i = 0;
    else switch (c.type) {
      case 'supply': case 'battery': i = (d - +c.val) / R_SRC; break;
      case 'resistor': case 'lamp': i = d / Math.max(+c.val, 1e-3); break;
      case 'pot': i = d / Math.max(+c.val * ((c.pos ?? 50) / 100), 1); break;
      case 'switch': i = +c.val ? d / R_SW : 0; break;
      case 'ammeter': i = d / R_AMM; break;
      case 'voltmeter': i = d / R_VM; break;
      case 'led': case 'diode': { const vf = c.type === 'led' ? (LED_VF[c.val] || 2) : 0.7, rs = c.type === 'led' ? 15 : 0.5; i = on[c.id] ? (d - vf) / rs : 0; }
    }
    res.cur[c.id] = i; res.vd[c.id] = d;
    if ((c.type === 'supply' || c.type === 'battery') && Math.abs(i) > SRC_MAX) res.warn.push({id: c.id, kind: 'short'});
    if (c.type === 'led' && !c.burnt && i > LED_MAX) res.warn.push({id: c.id, kind: 'burn'});
    if (c.type === 'ammeter' && Math.abs(i) > 2) res.warn.push({id: c.id, kind: 'ammeter'});
  });
  return res;
}

const api = {PARTS, LED_VF, solve, nodesOf, LED_MAX};
if (typeof module !== 'undefined') module.exports = api; else root.VLAB = api;
})(this);
