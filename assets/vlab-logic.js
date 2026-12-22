/* Virtual lab: TTL logic layer for the Digital Techniques lab (DEL 003 trainer).
   In the DEL 003 trainer (dlab.js) a chip works only when its VCC and GND are patched; solve() below, for the simplified general board, takes chips as supplied. An unconnected TTL input reads as 1.
   Pure functions, no DOM: runs in the browser (after vlab-engine.js) and in node tests. */
(function (root) {
const E = (typeof module !== 'undefined') ? require('./vlab-engine.js') : root.VLAB;

const g2 = (name, ar, en, op, gates, extra) => {
  const lbl = {}; gates.forEach((g, k) => { lbl[g[0]] = (k + 1) + 'A'; lbl[g[1]] = (k + 1) + 'B'; lbl[g[2]] = (k + 1) + 'Y'; });
  return Object.assign({pins: 14, vcc: 14, gnd: 7, name, ar, en, lbl, outs: gates.map(g => g[2]),
    f: I => { const o = {}; gates.forEach(([a, b, y]) => { o[y] = op(I(a), I(b)); }); return o; }}, extra || {});
};
const g3 = (name, ar, en, op) => {
  const gates = [[1, 2, 13, 12], [3, 4, 5, 6], [9, 10, 11, 8]], lbl = {};
  gates.forEach((g, k) => { lbl[g[0]] = (k + 1) + 'A'; lbl[g[1]] = (k + 1) + 'B'; lbl[g[2]] = (k + 1) + 'C'; lbl[g[3]] = (k + 1) + 'Y'; });
  return {pins: 14, vcc: 14, gnd: 7, name, ar, en, lbl, outs: gates.map(g => g[3]),
    f: I => { const o = {}; gates.forEach(([a, b, c, y]) => { o[y] = op(I(a), I(b), I(c)); }); return o; }};
};
const STD = [[1, 2, 3], [4, 5, 6], [9, 10, 8], [12, 13, 11]];
const bits = (I, pins) => pins.reduce((v, p, k) => v | (I(p) << k), 0);

const ICS = {
  '7408': g2('7408', 'أربع بوابات AND ثنائية المداخل', 'Quad 2-input AND', (a, b) => a & b, STD),
  '7432': g2('7432', 'أربع بوابات OR ثنائية المداخل', 'Quad 2-input OR', (a, b) => a | b, STD),
  '7400': g2('7400', 'أربع بوابات NAND ثنائية المداخل', 'Quad 2-input NAND', (a, b) => 1 - (a & b), STD),
  '7486': g2('7486', 'أربع بوابات XOR ثنائية المداخل', 'Quad 2-input XOR', (a, b) => a ^ b, STD),
  '7402': g2('7402', 'أربع بوابات NOR ثنائية المداخل (المخرج أولاً)', 'Quad 2-input NOR (output pin first)', (a, b) => 1 - (a | b), [[2, 3, 1], [5, 6, 4], [8, 9, 10], [11, 12, 13]]),
  '74266': g2('74266', 'أربع بوابات XNOR ثنائية المداخل', 'Quad 2-input XNOR', (a, b) => 1 - (a ^ b), [[1, 2, 3], [5, 6, 4], [8, 9, 10], [12, 13, 11]]),
  '7404': (() => { const inv = [[1, 2], [3, 4], [5, 6], [9, 8], [11, 10], [13, 12]], lbl = {};
    inv.forEach(([a, y], k) => { lbl[a] = (k + 1) + 'A'; lbl[y] = (k + 1) + 'Y'; });
    return {pins: 14, vcc: 14, gnd: 7, name: '7404', ar: 'ست بوابات NOT (عاكس)', en: 'Hex inverter (NOT)', lbl, outs: inv.map(g => g[1]),
      f: I => { const o = {}; inv.forEach(([a, y]) => { o[y] = 1 - I(a); }); return o; }}; })(),
  '7410': g3('7410', 'ثلاث بوابات NAND ثلاثية المداخل', 'Triple 3-input NAND', (a, b, c) => 1 - (a & b & c)),
  '7411': g3('7411', 'ثلاث بوابات AND ثلاثية المداخل', 'Triple 3-input AND', (a, b, c) => a & b & c),
  '7427': g3('7427', 'ثلاث بوابات NOR ثلاثية المداخل', 'Triple 3-input NOR', (a, b, c) => 1 - (a | b | c)),
  '7483': {pins: 16, vcc: 5, gnd: 12, name: '7483', ar: 'جامع ثنائي كامل بأربعة بتات', en: '4-bit binary full adder',
    lbl: {1: 'A4', 2: 'Σ3', 3: 'A3', 4: 'B3', 6: 'Σ2', 7: 'B2', 8: 'A2', 9: 'Σ1', 10: 'A1', 11: 'B1', 13: 'C0', 14: 'C4', 15: 'Σ4', 16: 'B4'}, outs: [9, 6, 2, 15, 14],
    f: I => { const s = bits(I, [10, 8, 3, 1]) + bits(I, [11, 7, 4, 16]) + I(13); return {9: s & 1, 6: (s >> 1) & 1, 2: (s >> 2) & 1, 15: (s >> 3) & 1, 14: (s >> 4) & 1}; }},
  '7485': {pins: 16, vcc: 16, gnd: 8, name: '7485', ar: 'مقارن مقادير بأربعة بتات', en: '4-bit magnitude comparator',
    lbl: {1: 'B3', 2: 'I<', 3: 'I=', 4: 'I>', 5: 'A>B', 6: 'A=B', 7: 'A<B', 9: 'B0', 10: 'A0', 11: 'B1', 12: 'A1', 13: 'A2', 14: 'B2', 15: 'A3'}, outs: [5, 6, 7],
    f: I => { const a = bits(I, [10, 12, 13, 15]), b = bits(I, [9, 11, 14, 1]);
      if (a > b) return {5: 1, 6: 0, 7: 0}; if (a < b) return {5: 0, 6: 0, 7: 1};
      const gt = I(4), lt = I(2), eq = I(3);
      if (eq) return {5: 0, 6: 1, 7: 0}; if (gt && !lt) return {5: 1, 6: 0, 7: 0}; if (lt && !gt) return {5: 0, 6: 0, 7: 1};
      return gt ? {5: 0, 6: 0, 7: 0} : {5: 1, 6: 0, 7: 1}; }},
  '7442': {pins: 16, vcc: 16, gnd: 8, name: '7442', ar: 'مفكك BCD إلى عشري (مخارج فعّالة بالصفر)', en: 'BCD-to-decimal decoder (active-low)',
    lbl: {1: '0', 2: '1', 3: '2', 4: '3', 5: '4', 6: '5', 7: '6', 9: '7', 10: '8', 11: '9', 12: 'D', 13: 'C', 14: 'B', 15: 'A'}, outs: [1, 2, 3, 4, 5, 6, 7, 9, 10, 11],
    f: I => { const n = bits(I, [15, 14, 13, 12]), o = {}; [1, 2, 3, 4, 5, 6, 7, 9, 10, 11].forEach((p, k) => { o[p] = k === n ? 0 : 1; }); return o; }},
  '74147': {pins: 16, vcc: 16, gnd: 8, name: '74147', ar: 'مشفر أولوية عشري إلى BCD (فعّال بالصفر)', en: 'Decimal-to-BCD priority encoder (active-low)',
    lbl: {1: '4', 2: '5', 3: '6', 4: '7', 5: '8', 6: 'C', 7: 'B', 9: 'A', 10: '9', 11: '1', 12: '2', 13: '3', 14: 'D', 15: 'NC'}, outs: [9, 7, 6, 14],
    f: I => { const inp = {1: 11, 2: 12, 3: 13, 4: 1, 5: 2, 6: 3, 7: 4, 8: 5, 9: 10}; let n = 0;
      for (let d = 9; d >= 1; d--) if (!I(inp[d])) { n = d; break; }
      const v = 15 - n; return {9: v & 1, 7: (v >> 1) & 1, 6: (v >> 2) & 1, 14: (v >> 3) & 1}; }},
  '74153': {pins: 16, vcc: 16, gnd: 8, name: '74153', ar: 'مجمّع مزدوج 4 إلى 1', en: 'Dual 4-to-1 multiplexer',
    lbl: {1: '1G', 2: 'B', 3: '1C3', 4: '1C2', 5: '1C1', 6: '1C0', 7: '1Y', 9: '2Y', 10: '2C0', 11: '2C1', 12: '2C2', 13: '2C3', 14: 'A', 15: '2G'}, outs: [7, 9],
    f: I => { const s = I(14) | (I(2) << 1); return {7: I(1) ? 0 : I([6, 5, 4, 3][s]), 9: I(15) ? 0 : I([10, 11, 12, 13][s])}; }},
  '74138': {pins: 16, vcc: 16, gnd: 8, name: '74138', ar: 'مفكك/موزّع 3 إلى 8 (فعّال بالصفر)', en: '3-to-8 decoder/demultiplexer (active-low)',
    lbl: {1: 'A', 2: 'B', 3: 'C', 4: 'G2A', 5: 'G2B', 6: 'G1', 7: 'Y7', 9: 'Y6', 10: 'Y5', 11: 'Y4', 12: 'Y3', 13: 'Y2', 14: 'Y1', 15: 'Y0'}, outs: [15, 14, 13, 12, 11, 10, 9, 7],
    f: I => { const en = I(6) && !I(4) && !I(5), n = bits(I, [1, 2, 3]), o = {}; [15, 14, 13, 12, 11, 10, 9, 7].forEach((p, k) => { o[p] = en && k === n ? 0 : 1; }); return o; }},
  '74151': {pins: 16, vcc: 16, gnd: 8, name: '74151', ar: 'مجمّع 8 إلى 1', en: '8-to-1 multiplexer',
    lbl: {1: 'D3', 2: 'D2', 3: 'D1', 4: 'D0', 5: 'Y', 6: 'W', 7: 'G', 9: 'C', 10: 'B', 11: 'A', 12: 'D7', 13: 'D6', 14: 'D5', 15: 'D4'}, outs: [5, 6],
    f: I => { const y = I(7) ? 0 : I([4, 3, 2, 1, 15, 14, 13, 12][bits(I, [11, 10, 9])]); return {5: y, 6: 1 - y}; }},
  '7474': {pins: 14, vcc: 14, gnd: 7, name: '7474', ar: 'قلابان D يعملان على الحافة الصاعدة', en: 'Dual D flip-flop, rising edge', seq: true,
    lbl: {1: '1CLR', 2: '1D', 3: '1CLK', 4: '1PRE', 5: '1Q', 6: '1Q̄', 8: '2Q̄', 9: '2Q', 10: '2PRE', 11: '2CLK', 12: '2D', 13: '2CLR'}, outs: [5, 6, 8, 9],
    ff: [{clr: 1, d: 2, clk: 3, pre: 4, q: 5, qn: 6}, {clr: 13, d: 12, clk: 11, pre: 10, q: 9, qn: 8}], edge: 1},
  '7476': {pins: 16, vcc: 5, gnd: 13, name: '7476', ar: 'قلابان J-K يعملان على الحافة الهابطة', en: 'Dual J-K flip-flop, falling edge', seq: true,
    lbl: {1: '1CLK', 2: '1PRE', 3: '1CLR', 4: '1J', 6: '2CLK', 7: '2PRE', 8: '2CLR', 9: '2J', 10: '2Q̄', 11: '2Q', 12: '2K', 14: '1Q̄', 15: '1Q', 16: '1K'}, outs: [15, 14, 11, 10],
    ff: [{clk: 1, pre: 2, clr: 3, j: 4, k: 16, q: 15, qn: 14}, {clk: 6, pre: 7, clr: 8, j: 9, k: 12, q: 11, qn: 10}], edge: 0},
  '7490': {pins: 14, vcc: 5, gnd: 10, name: '7490', ar: 'عداد عشري (2 × 5)، الحافة الهابطة', en: 'Decade counter (÷2 and ÷5), falling edge', seq: true,
    lbl: {1: 'CKB', 2: 'R0(1)', 3: 'R0(2)', 4: 'NC', 6: 'R9(1)', 7: 'R9(2)', 8: 'QC', 9: 'QB', 11: 'QD', 12: 'QA', 13: 'NC', 14: 'CKA'}, outs: [12, 9, 8, 11], counter: true}
};
// supply pins are labelled too
Object.values(ICS).forEach(ic => { ic.lbl[ic.vcc] = 'VCC'; ic.lbl[ic.gnd] = 'GND'; });
const ON_BOARD = ['7408', '7432', '7404', '7400', '7402', '7486', '7483', '7485', '7442', '74147', '7474', '7476'];
const EXTRA = ['7410', '7411', '7427', '74266', '74153', '74138', '74151', '7490'];

const LPARTS = {
  lsw:   {ar: 'مفتاح منطقي', en: 'Logic switch', pins: 1},
  lled:  {ar: 'مؤشر LED', en: 'LED indicator', pins: 1},
  probe: {ar: 'فاحص منطقي', en: 'Logic probe', pins: 1},
  clk:   {ar: 'مولّد النبضات', en: 'Clock generator', pins: 1},
  pulse: {ar: 'زر نبضة', en: 'Pulse button', pins: 1},
  seg:   {ar: 'شاشة سباعية BCD', en: '7-segment (BCD)', pins: 4},
  ic:    {ar: 'رقاقة', en: 'Chip'}
};
const pinsOf = c => (c.type === 'ic' ? (ICS[c.val] || {pins: 14}).pins : LPARTS[c.type] ? LPARTS[c.type].pins : 0);
E.setPins(c => pinsOf(c) || 0);
const isLogic = c => !!LPARTS[c.type];

/* state: runtime per-part memory (flip-flops, counters, previous clock levels), kept between calls while running */
function solve(circ, prevNet, state) {
  const {node, count} = E.nodesOf(circ);
  const parts = circ.comps.filter(isLogic);
  let net = prevNet && prevNet.length === count ? prevNet.slice() : new Array(count).fill(null);
  const warn = [];
  const N = (c, p) => node(c.id + ':' + p); // p = terminal index
  const pinT = p => p - 1;                  // chip pin number -> terminal index
  const rd = v => (v === null || v === 'X' ? 1 : v);
  const reader = (c, n) => p => rd(n[N(c, pinT(p))]);
  const S = id => state[id] || (state[id] = {});
  // sequential parts: compute outputs from stored state and asynchronous inputs
  function seqOut(c, I) {
    const ic = ICS[c.val], st = S(c.id), o = {};
    if (ic.counter) {
      st.a = st.a || 0; st.b = st.b || 0;
      if (I(6) && I(7)) { st.a = 1; st.b = 4; } else if (I(2) && I(3)) { st.a = 0; st.b = 0; }
      o[12] = st.a; o[9] = st.b & 1; o[8] = (st.b >> 1) & 1; o[11] = (st.b >> 2) & 1; return o;
    }
    st.q = st.q || [0, 0];
    ic.ff.forEach((f, k) => {
      const pre = I(f.pre), clr = I(f.clr);
      if (!pre && !clr) { o[f.q] = 1; o[f.qn] = 1; return; }
      if (!pre) st.q[k] = 1; else if (!clr) st.q[k] = 0;
      o[f.q] = st.q[k]; o[f.qn] = 1 - st.q[k];
    });
    return o;
  }
  function clockEdges(c, I) {
    const ic = ICS[c.val], st = S(c.id); let ch = false;
    st.pc = st.pc || {};
    const edge = (pin, rising) => { const v = I(pin), was = st.pc[pin]; st.pc[pin] = v; return was !== undefined && (rising ? (was === 0 && v === 1) : (was === 1 && v === 0)); };
    if (ic.counter) {
      const reset = (I(2) && I(3)) || (I(6) && I(7));
      if (edge(14, false) && !reset) { st.a = (st.a || 0) ^ 1; ch = true; }
      if (edge(1, false) && !reset) { st.b = ((st.b || 0) + 1) % 5; ch = true; }
      return ch;
    }
    st.q = st.q || [0, 0];
    ic.ff.forEach((f, k) => {
      if (!edge(f.clk, ic.edge === 1)) return;
      if (!I(f.pre) || !I(f.clr)) return;
      const q = st.q[k];
      const nq = f.d ? I(f.d) : (I(f.j) && I(f.k) ? 1 - q : I(f.j) ? 1 : I(f.k) ? 0 : q);
      if (nq !== q) { st.q[k] = nq; ch = true; }
    });
    return ch;
  }
  function settle() {
    for (let it = 0; it < 60; it++) {
      const drv = new Array(count).fill(null);
      const put = (n, v) => { if (drv[n] === null) drv[n] = v; else if (drv[n] !== v) drv[n] = 'X'; };
      parts.forEach(c => {
        if (c.type === 'lsw' || c.type === 'clk' || c.type === 'pulse') put(N(c, 0), c.type === 'lsw' ? (+c.val ? 1 : 0) : (S(c.id).lv ? 1 : 0));
        else if (c.type === 'ic') {
          const ic = ICS[c.val]; if (!ic) return;
          const I = reader(c, net), o = ic.seq ? seqOut(c, I) : ic.f(I);
          Object.entries(o).forEach(([p, v]) => put(N(c, pinT(+p)), v));
        }
      });
      let ch = false; for (let i = 0; i < count; i++) if (drv[i] !== net[i]) { net[i] = drv[i]; ch = true; }
      if (!ch) return true;
    }
    return false;
  }
  let stable = true;
  for (let round = 0; round < 8; round++) {
    stable = settle();
    let ch = false;
    parts.forEach(c => { if (c.type === 'ic' && ICS[c.val] && ICS[c.val].seq) ch = clockEdges(c, reader(c, net)) || ch; });
    if (!ch) break;
  }
  if (!stable) warn.push({kind: 'osc'});
  if (net.some(v => v === 'X')) warn.push({kind: 'clash'});
  const lvl = (c, t) => net[N(c, t)];
  return {net, node, lvl, warn};
}

const api = {ICS, ON_BOARD, EXTRA, LPARTS, pinsOf, isLogic, solve};
if (typeof module !== 'undefined') module.exports = api; else root.VLOGIC = api;
})(this);
