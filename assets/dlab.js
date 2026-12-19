/* DEL 003 digital trainer simulator: chip blocks with every pin on a jack, logic switches, LEDs, 7-segment displays,
   clock generator, debounced pulse buttons, logic tester, +5 V / GND rails and two test sockets.
   TTL behaviour: an unconnected input reads 1; two outputs tied together give a clash. Chips come from vlab-logic.js. */
(function () {
'use strict';
const $ = id => document.getElementById(id);
const L = () => (document.documentElement.dataset.lang === 'en' ? 1 : 0);
const bi = (a, e) => `<span lang="ar">${a}</span><span lang="en">${e}</span>`;
const tx = (a, e) => (L() ? e : a);
const ICS = window.VLOGIC.ICS;
const store = {get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }};

/* ---------------- board layout (2000 × 1120) ---------------- */
const BW = 286, BH = 250;
const BLOCKS = [
  ['jk1', '7476', 'J-K FLIP-FLOP', 40, 56], ['jk2', '7476', 'J-K FLIP-FLOP', 336, 56], ['d', '7474', 'D FLIP-FLOP', 632, 56], ['and', '7408', 'AND', 928, 56], ['or', '7432', 'OR', 1224, 56],
  ['cmp', '7485', 'COMPARATOR', 40, 318], ['add', '7483', '4-BIT FULL ADDER', 336, 318], ['nand', '7400', 'NAND', 632, 318], ['nor', '7402', 'NOR', 928, 318], ['xor', '7486', 'XOR', 1224, 318],
  ['dec', '7442', 'BCD TO DECIMAL DECODER', 40, 580], ['enc', '74147', 'DECIMAL TO BCD ENCODER', 336, 580], ['not1', '7404', 'NOT', 632, 580], ['not2', '7404', 'NOT', 928, 580], ['tb14', '', 'TEST BOARD 14 PIN', 1224, 580],
  ['tb16', '', 'TEST BOARD 16 PIN', 40, 842]
].map(([id, chip, title, x, y]) => ({id, chip, title, x, y}));
const TB = {tb14: ['7410', '7411', '7427', '74266', '7490', '7408', '7432', '7400', '7402', '7486', '7404', '7474'], tb16: ['74153', '74138', '74151', '7483', '7485', '7442', '74147', '7476']};
function blockPins(b, chip) {
  const ic = ICS[chip]; if (!ic) return [];
  const n = ic.pins, half = n / 2, sp = (BW - 40) / (half - 1), out = [];
  for (let p = 1; p <= n; p++) {
    if (p === ic.vcc || p === ic.gnd) continue;
    const bottom = p <= half, k = bottom ? p - 1 : n - p;
    out.push({id: `${b.id}.${p}`, x: b.x + 20 + k * sp, y: bottom ? b.y + BH - 66 : b.y + 64, c: ic.outs.includes(p) ? 'r' : 'b', lab: ic.lbl[p] || p, ly: bottom ? 27 : -18, fs: 13, r: 11, pin: p, blk: b.id});
  }
  return out;
}
function jacksFor(S) {
  const J = [];
  BLOCKS.forEach(b => J.push(...blockPins(b, b.chip || S.tb[b.id])));
  for (let i = 1; i <= 12; i++) {
    J.push({id: 'L' + i, x: 1555 + ((i - 1) % 6) * 70, y: (i <= 6 ? 610 : 700), c: 'b', lab: 'L' + i, ly: 30, fs: 13, r: 11});
    J.push({id: 'S' + i, x: 1555 + ((i - 1) % 6) * 70, y: (i <= 6 ? 860 : 960), c: 'r', lab: 'S' + i, ly: 30, fs: 13, r: 11});
  }
  ['A', 'B', 'C', 'D'].forEach((q, k) => { J.push({id: 'D1' + q, x: 1560 + k * 44, y: 1085, c: 'b', lab: q, ly: -16, fs: 12, r: 10}); J.push({id: 'D2' + q, x: 1770 + k * 44, y: 1085, c: 'b', lab: q, ly: -16, fs: 12, r: 10}); });
  J.push({id: 'PRB', x: 1600, y: 300, c: 'y', lab: 'INPUT', ly: 30, fs: 12, r: 12});
  J.push({id: 'CLK', x: 1790, y: 300, c: 'r', lab: 'CLK', ly: 30, fs: 12, r: 12}, {id: 'CLKn', x: 1860, y: 300, c: 'b', lab: '/CLK', ly: 30, fs: 12, r: 12});
  J.push({id: 'P1', x: 1745, y: 470, c: 'r', lab: 'P1', ly: 28, fs: 12, r: 11}, {id: 'P1n', x: 1800, y: 470, c: 'b', lab: '/P1', ly: 28, fs: 12, r: 11}, {id: 'P2', x: 1880, y: 470, c: 'r', lab: 'P2', ly: 28, fs: 12, r: 11}, {id: 'P2n', x: 1935, y: 470, c: 'b', lab: '/P2', ly: 28, fs: 12, r: 11});
  for (let i = 0; i < 6; i++) { J.push({id: 'V' + i, n: 'VCC', x: 370 + i * 52, y: 905, c: 'r', r: 11}); J.push({id: 'G' + i, n: 'GND', x: 370 + i * 52, y: 1030, c: 'b', r: 11}); }
  return J;
}

/* ---------------- logic solver ---------------- */
function nets(J, cords) {
  const par = {}, f = k => (par[k] === undefined ? (par[k] = k) : par[k] === k ? k : (par[k] = f(par[k])));
  J.forEach(j => { const x = f(j.id); if (j.n) { const y = f(j.n); if (x !== y) par[x] = y; } }); f('VCC'); f('GND');
  cords.forEach(([a, b]) => { const x = f(a), y = f(b); if (x !== y) par[x] = y; });
  return f;
}
const FFST = {};
function evaluate(S, J, cords) {
  const f = nets(J, cords), on = S.power;
  const pinsOf = {}; J.forEach(j => { if (j.blk) (pinsOf[j.blk] = pinsOf[j.blk] || {})[j.pin] = j.id; });
  const chipOf = b => b.chip || S.tb[b.id];
  // drivers: node -> list of values
  let out = S.out || {};
  const read = (drv, id) => { const r = f(id), d = drv[r]; if (!d || !d.length) return null; if (d.some(v => v !== d[0])) return 'X'; return d[0]; };
  const lvlIn = (drv, id) => { const v = read(drv, id); return v === null ? 1 : v === 'X' ? 1 : v; };   // floating TTL input = 1
  const build = () => {
    const drv = {}; const put = (id, v) => { const r = f(id); (drv[r] = drv[r] || []).push(v); };
    if (on) {
      put('VCC', 1); put('GND', 0);
      for (let i = 1; i <= 12; i++) put('S' + i, S.sw[i - 1]);
      put('CLK', S.clk); put('CLKn', 1 - S.clk); put('P1', S.p1); put('P1n', 1 - S.p1); put('P2', S.p2); put('P2n', 1 - S.p2);
      BLOCKS.forEach(b => { const ic = ICS[chipOf(b)], o = out[b.id]; if (!ic || !o) return; ic.outs.forEach(p => { if (o[p] !== undefined && pinsOf[b.id] && pinsOf[b.id][p]) put(pinsOf[b.id][p], o[p]); }); });
    }
    return drv;
  };
  const comb = (drv) => {
    const no = {};
    BLOCKS.forEach(b => {
      const ic = ICS[chipOf(b)]; if (!ic || !pinsOf[b.id]) return;
      const I = p => (pinsOf[b.id][p] ? lvlIn(drv, pinsOf[b.id][p]) : 1);
      if (ic.ff) { const st = FFST[b.id] = FFST[b.id] || {q: ic.ff.map(() => 0), last: {}}; const o = {};
        ic.ff.forEach((ff, k) => { if (!I(ff.clr)) st.q[k] = 0; else if (!I(ff.pre)) st.q[k] = 1; const pq = !I(ff.pre) && !I(ff.clr) ? 1 : st.q[k]; o[ff.q] = pq; o[ff.qn] = !I(ff.pre) && !I(ff.clr) ? 1 : 1 - st.q[k]; });
        no[b.id] = o; }
      else if (ic.counter) { const st = FFST[b.id] = FFST[b.id] || {a: 0, b: 0, last: {}}; if (I(2) && I(3)) { st.a = 0; st.b = 0; } if (I(6) && I(7)) { st.a = 1; st.b = 4; } no[b.id] = {12: st.a, 9: st.b & 1, 8: (st.b >> 1) & 1, 11: (st.b >> 2) & 1}; }
      else no[b.id] = ic.f(I);
    });
    return no;
  };
  const edges = (drv) => {   // clock edges on sequential chips; returns true when a state changed
    let ch = false;
    BLOCKS.forEach(b => {
      const ic = ICS[chipOf(b)]; if (!ic || !pinsOf[b.id] || !(ic.ff || ic.counter)) return;
      const I = p => (pinsOf[b.id][p] ? lvlIn(drv, pinsOf[b.id][p]) : 1), st = FFST[b.id] = FFST[b.id] || {q: ic.ff ? ic.ff.map(() => 0) : [], a: 0, b: 0, last: {}};
      if (ic.ff) ic.ff.forEach((ff, k) => {
        const c = I(ff.clk), was = st.last[k]; st.last[k] = c;
        if (was === undefined || was === c) return;
        const hit = ic.edge ? (was === 0 && c === 1) : (was === 1 && c === 0);
        if (!hit || !I(ff.clr) || !I(ff.pre)) return;
        const q0 = st.q[k];
        if (ff.d) st.q[k] = I(ff.d); else { const j = I(ff.j), kk = I(ff.k); st.q[k] = j && kk ? 1 - q0 : j ? 1 : kk ? 0 : q0; }
        if (st.q[k] !== q0) ch = true;
      });
      else { const ca = I(14), cb = I(1), wa = st.last.a, wb = st.last.b; st.last.a = ca; st.last.b = cb;
        if (wa === 1 && ca === 0) { st.a ^= 1; ch = true; } if (wb === 1 && cb === 0) { st.b = (st.b + 1) % 5; ch = true; } }
    });
    return ch;
  };
  let drv = build(), osc = false;
  for (let round = 0; round < 6; round++) {
    let k = 0;
    for (; k < 40; k++) { const no = comb(drv), same = JSON.stringify(no) === JSON.stringify(out); out = no; S.out = out; drv = build(); if (same) break; }
    if (k >= 40) osc = true;
    if (!edges(drv)) break;
    out = comb(drv); S.out = out; drv = build();
  }
  const val = id => (on ? read(drv, id) : null);
  const clash = on && Object.values(drv).some(d => d.length > 1 && d.some(v => v !== d[0]));
  return {val, lvl: id => (on ? lvlIn(drv, id) : 0), clash, osc, f};
}

/* ---------------- drawing ---------------- */
const JC = {r: '#d8263a', b: '#1a1a1a', y: '#e3b505'};
const T = (x, y, t, fs = 15, a = 'middle', w = 700, c = '#10233a') => `<text x="${x}" y="${y}" font-size="${fs}" text-anchor="${a}" font-weight="${w}" fill="${c}">${t}</text>`;
function jackSvg(j, hot) {
  const r = j.r || 11;
  return `<g class="dj" data-j="${j.id}"><circle cx="${j.x}" cy="${j.y}" r="${r + 8}" fill="transparent"/><circle cx="${j.x}" cy="${j.y}" r="${r}" fill="${JC[j.c] || '#1a1a1a'}" stroke="#000" stroke-width="1.4"/><circle cx="${j.x}" cy="${j.y}" r="${r * .5}" fill="#cfd4d8"/><circle cx="${j.x}" cy="${j.y}" r="${r * .26}" fill="#161616"/>
    ${hot ? `<circle cx="${j.x}" cy="${j.y}" r="${r + 6}" fill="none" stroke="#18c8ff" stroke-width="3.5"/>` : ''}${j.lab ? `<text x="${j.x}" y="${j.y + (j.ly || -18)}" font-size="${j.fs || 12}" font-weight="700" text-anchor="middle" fill="#10233a">${j.lab}</text>` : ''}</g>`;
}
function dip(cx, cy, chip, n) {
  const w = n === 16 ? 176 : 156, h = 64;
  let s = `<rect x="${cx - w / 2}" y="${cy - h / 2}" width="${w}" height="${h}" rx="4" fill="#1f2124"/><path d="M${cx - w / 2} ${cy - 9} a9 9 0 0 1 0 18" fill="#3a3d41"/>`;
  for (let i = 0; i < n / 2; i++) { const x = cx - w / 2 + 12 + i * (w - 24) / (n / 2 - 1); s += `<rect x="${x - 4}" y="${cy - h / 2 - 8}" width="8" height="8" fill="#b9bec3"/><rect x="${x - 4}" y="${cy + h / 2}" width="8" height="8" fill="#b9bec3"/>`; }
  return s + `<text x="${cx}" y="${cy + 7}" font-size="20" font-weight="700" text-anchor="middle" fill="#e8e8e8" font-family="ui-monospace,Consolas,monospace">${chip || '—'}</text>`;
}
function seg7(x, y, v, on) {
  const segs = {a: [10, 0, 40, 8], b: [50, 6, 8, 40], c: [50, 52, 8, 40], d: [10, 90, 40, 8], e: [0, 52, 8, 40], f: [0, 6, 8, 40], g: [10, 45, 40, 8]};
  const map = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg'], lit = on && v >= 0 && v <= 9 ? map[v] : '';
  return `<rect x="${x - 14}" y="${y - 14}" width="96" height="128" rx="6" fill="#140707"/>` + Object.entries(segs).map(([k, [a, b, w, h]]) => `<rect x="${x + a + 6}" y="${y + b}" width="${w}" height="${h}" rx="3" fill="${lit.includes(k) ? '#ff3020' : '#3a1010'}"/>`).join('');
}
function boardSvg(S, R, J) {
  const on = S.power;
  let s = `<rect x="8" y="8" width="1984" height="1104" rx="14" fill="#cfd8de" stroke="#5d6b75" stroke-width="5"/>
    ${T(760, 46, 'DIGITAL ELECTRONIC LAB · DEL 003', 30, 'middle', 800, '#0c2a4a')}`;
  BLOCKS.forEach(b => {
    const chip = b.chip || S.tb[b.id], ic = ICS[chip];
    s += `<rect x="${b.x}" y="${b.y}" width="${BW - 10}" height="${BH - 10}" rx="8" fill="#eef2f5" stroke="#3b6c94" stroke-width="2.5"/><rect x="${b.x}" y="${b.y}" width="${BW - 10}" height="30" rx="8" fill="#3b6c94"/>${T(b.x + (BW - 10) / 2, b.y + 21, b.title, 14, 'middle', 800, '#fff')}`;
    s += dip(b.x + (BW - 10) / 2, b.y + BH / 2 - 2, chip, ic ? ic.pins : (b.id === 'tb16' ? 16 : 14));
    if (!b.chip) s += `<g class="tbsel" data-tb="${b.id}" style="cursor:pointer"><rect x="${b.x + BW - 92}" y="${b.y + 4}" width="76" height="22" rx="5" fill="#ffd166"/>${T(b.x + BW - 54, b.y + 20, tx('اختر ▾', 'Pick ▾'), 13, 'middle', 800, '#3a2a00')}</g>`;
    if (ic) s += T(b.x + 12, b.y + BH / 2 - 28, 'VCC ' + ic.vcc, 11, 'start', 600, '#666') + T(b.x + BW - 22, b.y + BH / 2 - 28, 'GND ' + ic.gnd, 11, 'end', 600, '#666');
  });
  // rails
  s += `<rect x="340" y="852" width="330" height="232" rx="8" fill="#eef2f5" stroke="#3b6c94" stroke-width="2.5"/>${T(505, 878, '+5V', 16, 'middle', 800, '#c4161c')}${T(505, 1070, 'GND', 16, 'middle', 800, '#111')}<line x1="370" y1="905" x2="630" y2="905" stroke="#c4161c" stroke-width="3"/><line x1="370" y1="1030" x2="630" y2="1030" stroke="#111" stroke-width="3"/>`;
  // right side: tester, clock, power, pulses
  const probe = R && on ? R.val('PRB') : null;
  s += `<rect x="1530" y="70" width="440" height="270" rx="8" fill="#eef2f5" stroke="#3b6c94" stroke-width="2.5"/>${T(1600, 100, 'LOGIC TESTER', 15, 'middle', 800)}${T(1825, 100, 'CLOCK GENERATOR', 15, 'middle', 800)}
    ${[['HI', '#ff2a1f', probe === 1], ['LO', '#20c04a', probe === 0], ['X', '#ffb000', probe === 'X']].map(([t, c, l], k) => `<circle cx="${1560 + k * 40}" cy="150" r="13" fill="${l ? c : '#444'}" stroke="#111"/>${T(1560 + k * 40, 182, t, 12)}`).join('')}
    <circle cx="1825" cy="190" r="48" fill="#141414" stroke="#888" stroke-width="3"/><line x1="1825" y1="190" x2="${1825 + 40 * Math.sin((S.fk / 7 * 270 - 135) * Math.PI / 180)}" y2="${190 - 40 * Math.cos((S.fk / 7 * 270 - 135) * Math.PI / 180)}" stroke="#fff" stroke-width="5" stroke-linecap="round"/>
    ${T(1825, 262, FREQ[S.fk][1], 15, 'middle', 800, '#0c2a4a')}<g class="fsel" style="cursor:pointer"><rect x="1890" y="140" width="66" height="26" rx="5" fill="#ffd166"/>${T(1923, 158, 'Hz ▸', 13, 'middle', 800, '#3a2a00')}</g>
    <circle cx="1918" cy="232" r="10" fill="${on && S.clk ? '#ff2a1f' : '#552'}"/>`;
  s += `<rect x="1530" y="355" width="440" height="160" rx="8" fill="#eef2f5" stroke="#3b6c94" stroke-width="2.5"/>${T(1610, 380, 'POWER', 15, 'middle', 800)}${T(1840, 380, 'CLOCK PULSE', 15, 'middle', 800)}
    <g class="pwr" style="cursor:pointer"><rect x="1570" y="395" width="80" height="100" rx="8" fill="#1b1c1e"/><rect x="1584" y="${on ? 402 : 446}" width="52" height="42" rx="5" fill="${on ? '#e33' : '#555'}"/>${T(1610, 492, on ? 'ON' : 'OFF', 13, 'middle', 800, '#fff')}</g>
    <circle cx="1665" cy="410" r="9" fill="${on ? '#ff2a1f' : '#552'}"/>
    ${[['p1', 1772], ['p2', 1907]].map(([k, x]) => `<g class="pbtn" data-p="${k}" style="cursor:pointer"><circle cx="${x}" cy="420" r="24" fill="#c9ccd0" stroke="#333" stroke-width="2"/><circle cx="${x}" cy="420" r="17" fill="${S[k] ? '#ffcf3a' : '#2b6bd8'}"/></g>`).join('')}`;
  // LEDs and switches
  s += `<rect x="1530" y="530" width="440" height="215" rx="8" fill="#eef2f5" stroke="#3b6c94" stroke-width="2.5"/>${T(1750, 556, 'LED INDICATORS', 15, 'middle', 800)}`;
  for (let i = 1; i <= 12; i++) { const x = 1555 + ((i - 1) % 6) * 70, y = i <= 6 ? 584 : 674, v = R && on ? R.val('L' + i) : null, lit = v === 1;
    s += `${lit ? `<circle cx="${x}" cy="${y}" r="20" fill="#ff3b2f" opacity=".35"/>` : ''}<circle cx="${x}" cy="${y}" r="11" fill="${lit ? '#ff3b2f' : v === 'X' ? '#ffb000' : '#5a1a14'}" stroke="#111"/>`; }
  s += `<rect x="1530" y="760" width="440" height="235" rx="8" fill="#eef2f5" stroke="#3b6c94" stroke-width="2.5"/>${T(1750, 786, 'LOGIC SWITCHES', 15, 'middle', 800)}`;
  for (let i = 1; i <= 12; i++) { const x = 1555 + ((i - 1) % 6) * 70, y = i <= 6 ? 822 : 922, v = S.sw[i - 1];
    s += `<g class="sw" data-s="${i - 1}" style="cursor:pointer"><rect x="${x - 13}" y="${y - 22}" width="26" height="44" rx="5" fill="#2a2c2f"/><rect x="${x - 9}" y="${v ? y - 18 : y}" width="18" height="18" rx="3" fill="${v ? '#e8e8e4' : '#6b6e72'}"/>${T(x + 22, y - 10, v ? '1' : '0', 13, 'start', 800, v ? '#c4161c' : '#555')}</g>`; }
  // 7-segment displays
  s += `<rect x="1530" y="1005" width="440" height="100" rx="8" fill="#eef2f5" stroke="#3b6c94" stroke-width="2.5"/>`;
  const dv = k => { if (!R || !on) return -1; const b = ['A', 'B', 'C', 'D'].map((q, n) => R.lvl(`D${k}${q}`) << n).reduce((a, c) => a + c, 0); return b; };
  s += `<g transform="translate(1720 1012) scale(.66)">${seg7(0, 0, dv(1), on)}</g><g transform="translate(1930 1012) scale(.66)">${seg7(0, 0, dv(2), on)}</g>`;
  return s;
}
const FREQ = [[1, '1 Hz'], [2, '2 Hz'], [5, '5 Hz'], [10, '10 Hz'], [100, '100 Hz'], [1e3, '1 kHz'], [1e5, '100 kHz'], [1e6, '1 MHz']];

/* ---------------- experiments ---------------- */
const g = (blk, k) => { const nor = blk === 'nor', p = nor ? [[2, 3, 1], [5, 6, 4], [8, 9, 10], [11, 12, 13]][k] : [[1, 2, 3], [4, 5, 6], [9, 10, 8], [12, 13, 11]][k]; return {a: `${blk}.${p[0]}`, b: `${blk}.${p[1]}`, y: `${blk}.${p[2]}`}; };
const nt = (blk, k) => { const p = [[1, 2], [3, 4], [5, 6], [9, 8], [11, 10], [13, 12]][k]; return {a: `${blk}.${p[0]}`, y: `${blk}.${p[1]}`}; };
const G2 = (blk, k, A, B, Y) => { const q = g(blk, k), w = [[A, q.a], [B, q.b]]; if (Y) w.push([q.y, Y]); return w; };
const ADD = {A: [10, 8, 3, 1], B: [11, 7, 4, 16], S: [9, 6, 2, 15], C0: 13, C4: 14};
const bitsOf = (v, n) => Array.from({length: n}, (_, k) => (v >> k) & 1);
const num = a => a.reduce((s, b, k) => s + (b << k), 0);
const EXPS = [
  {id: 'e01', t: ['التعرّف على جهاز التدريب والمستويات المنطقية', 'Trainer & logic levels'], ins: ['S1', 'S2'], outs: ['L1', 'L2'], w: [['S1', 'L1'], ['S2', 'L2'], ['S3', 'PRB']], fx: ([a, b]) => [a, b],
    note: ['وصّل S1 بـ L1 وS2 بـ L2 وS3 بمدخل الفاحص المنطقي. غيّر المفاتيح ولاحظ أن الـ LED يضيء عند 1، والفاحص يعطي HI أو LO. جرّب أيضاً توصيل CLK بأي LED.', 'Wire S1 to L1, S2 to L2 and S3 to the logic tester. Flip the switches: an LED lights for 1 and the tester shows HI or LO. Try CLK on an LED too.']},
  {id: 'e02', t: ['البوابة AND (7408)', 'AND gate (7408)'], ins: ['S1', 'S2'], outs: ['L1'], w: G2('and', 0, 'S1', 'S2', 'L1'), fx: ([a, b]) => [a & b], note: ['A = S1، B = S2، Y = L1. المخرج 1 فقط عندما يكون المدخلان 1.', 'A = S1, B = S2, Y = L1. The output is 1 only when both inputs are 1.']},
  {id: 'e03', t: ['البوابة OR (7432)', 'OR gate (7432)'], ins: ['S1', 'S2'], outs: ['L1'], w: G2('or', 0, 'S1', 'S2', 'L1'), fx: ([a, b]) => [a | b], note: ['المخرج 1 إذا كان أي مدخل 1.', 'The output is 1 when any input is 1.']},
  {id: 'e04', t: ['البوابة NOT (7404)', 'NOT gate (7404)'], ins: ['S1'], outs: ['L1'], w: [['S1', nt('not1', 0).a], [nt('not1', 0).y, 'L1']], fx: ([a]) => [1 - a], note: ['المخرج عكس المدخل.', 'The output is the inverse of the input.']},
  {id: 'e05', t: ['البوابة NAND (7400)', 'NAND gate (7400)'], ins: ['S1', 'S2'], outs: ['L1'], w: G2('nand', 0, 'S1', 'S2', 'L1'), fx: ([a, b]) => [1 - (a & b)], note: ['المخرج 0 فقط عندما يكون المدخلان 1.', 'The output is 0 only when both inputs are 1.']},
  {id: 'e06', t: ['البوابة NOR (7402)', 'NOR gate (7402)'], ins: ['S1', 'S2'], outs: ['L1'], w: G2('nor', 0, 'S1', 'S2', 'L1'), fx: ([a, b]) => [1 - (a | b)], note: ['انتبه: في 7402 طرف المخرج يأتي أولاً (1Y = الطرف 1، والمدخلان 2 و3).', 'Note: on the 7402 the output pin comes first (1Y = pin 1, inputs on pins 2 and 3).']},
  {id: 'e07', t: ['البوابة XOR (7486)', 'XOR gate (7486)'], ins: ['S1', 'S2'], outs: ['L1'], w: G2('xor', 0, 'S1', 'S2', 'L1'), fx: ([a, b]) => [a ^ b], note: ['المخرج 1 عندما يختلف المدخلان.', 'The output is 1 when the inputs differ.']},
  {id: 'e08', t: ['البوابة XNOR (7486 + 7404)', 'XNOR gate (7486 + 7404)'], ins: ['S1', 'S2'], outs: ['L1'], w: [...G2('xor', 0, 'S1', 'S2'), [g('xor', 0).y, nt('not1', 0).a], [nt('not1', 0).y, 'L1']], fx: ([a, b]) => [1 - (a ^ b)], note: ['خرج XOR يمر بعاكس: المخرج 1 عندما يتساوى المدخلان.', 'The XOR output goes through an inverter: the output is 1 when the inputs are equal.']},
  {id: 'e09', t: ['البوابة NAND كبوابة عامة', 'NAND as a universal gate'], ins: ['S1', 'S2'], outs: ['L1', 'L2'],
    w: [['S1', g('nand', 0).a], [g('nand', 0).a, g('nand', 0).b], [g('nand', 0).y, 'L1'], ...G2('nand', 1, 'S1', 'S2'), [g('nand', 1).y, g('nand', 2).a], [g('nand', 2).a, g('nand', 2).b], [g('nand', 2).y, 'L2']], fx: ([a, b]) => [1 - a, a & b],
    note: ['L1: بوابة NAND بمدخلين مربوطين = NOT. L2: بوابة NAND يتبعها NAND كعاكس = AND.', 'L1: a NAND with its inputs tied = NOT. L2: a NAND followed by a NAND inverter = AND.']},
  {id: 'e10', t: ['البوابة NOR كبوابة عامة', 'NOR as a universal gate'], ins: ['S1', 'S2'], outs: ['L1', 'L2'],
    w: [['S1', g('nor', 0).a], [g('nor', 0).a, g('nor', 0).b], [g('nor', 0).y, 'L1'], ...G2('nor', 1, 'S1', 'S2'), [g('nor', 1).y, g('nor', 2).a], [g('nor', 2).a, g('nor', 2).b], [g('nor', 2).y, 'L2']], fx: ([a, b]) => [1 - a, a | b],
    note: ['L1: NOR بمدخلين مربوطين = NOT. L2: NOR يتبعه NOR كعاكس = OR.', 'L1: a NOR with its inputs tied = NOT. L2: a NOR followed by a NOR inverter = OR.']},
  {id: 'e11', t: ['قوانين الجبر البولياني (الامتصاص A + AB = A)', 'Boolean algebra laws (absorption A + AB = A)'], ins: ['S1', 'S2'], outs: ['L1', 'L2'], w: [...G2('and', 0, 'S1', 'S2'), [g('and', 0).y, g('or', 0).a], ['S1', g('or', 0).b], [g('or', 0).y, 'L1'], ['S1', 'L2']], fx: ([a]) => [a, a],
    note: ['L1 = A + AB وL2 = A. يجب أن يتطابقا في كل الحالات.', 'L1 = A + AB and L2 = A. They must match for every input.']},
  {id: 'e12', t: ['نظريتا دي مورغان', "De Morgan's theorems"], ins: ['S1', 'S2'], outs: ['L1', 'L2'], w: [...G2('nand', 0, 'S1', 'S2', 'L1'), ['S1', nt('not1', 0).a], ['S2', nt('not1', 1).a], [nt('not1', 0).y, g('or', 0).a], [nt('not1', 1).y, g('or', 0).b], [g('or', 0).y, 'L2']], fx: ([a, b]) => [1 - (a & b), 1 - (a & b)],
    note: ["L1 = (AB)' وL2 = A' + B'. يتطابقان دائماً.", "L1 = (AB)' and L2 = A' + B'. They always match."]},
  {id: 'e13', t: ['صيغة مجموع النواتج SOP: F = AB\' + BC', "Sum of products: F = AB' + BC"], ins: ['S1', 'S2', 'S3'], outs: ['L1'],
    w: [['S2', nt('not1', 0).a], ['S1', g('and', 0).a], [nt('not1', 0).y, g('and', 0).b], ...G2('and', 1, 'S2', 'S3'), [g('and', 0).y, g('or', 0).a], [g('and', 1).y, g('or', 0).b], [g('or', 0).y, 'L1']], fx: ([a, b, c]) => [(a & (1 - b)) | (b & c)],
    note: ['A = S1، B = S2، C = S3.', 'A = S1, B = S2, C = S3.']},
  {id: 'e14', t: ["صيغة ناتج المجاميع POS: F = (A + B)(A' + C)", "Product of sums: F = (A + B)(A' + C)"], ins: ['S1', 'S2', 'S3'], outs: ['L1'],
    w: [...G2('or', 0, 'S1', 'S2'), ['S1', nt('not1', 0).a], [nt('not1', 0).y, g('or', 1).a], ['S3', g('or', 1).b], [g('or', 0).y, g('and', 0).a], [g('or', 1).y, g('and', 0).b], [g('and', 0).y, 'L1']], fx: ([a, b, c]) => [(a | b) & ((1 - a) | c)],
    note: ['A = S1، B = S2، C = S3.', 'A = S1, B = S2, C = S3.']},
  {id: 'e15', t: ["خرائط كارنو: F = Σ(1,3,6,7) = A'C + AB", "Karnaugh map: F = Σ(1,3,6,7) = A'C + AB"], ins: ['S1', 'S2', 'S3'], outs: ['L1'],
    w: [['S1', nt('not1', 0).a], [nt('not1', 0).y, g('and', 0).a], ['S3', g('and', 0).b], ...G2('and', 1, 'S1', 'S2'), [g('and', 0).y, g('or', 0).a], [g('and', 1).y, g('or', 0).b], [g('or', 0).y, 'L1']], fx: ([a, b, c]) => [((1 - a) & c) | (a & b)],
    note: ['A = S1 هو البت الأعلى. بسّطنا الدالة بخريطة كارنو إلى A\'C + AB.', 'A = S1 is the most significant bit. The map simplifies F to A\'C + AB.']},
  {id: 'e16', t: ['الجامع النصفي', 'Half adder'], ins: ['S1', 'S2'], outs: ['L1', 'L2'], w: [...G2('xor', 0, 'S1', 'S2', 'L1'), ...G2('and', 0, 'S1', 'S2', 'L2')], fx: ([a, b]) => [a ^ b, a & b], note: ['المجموع S = L1، والمحمول C = L2.', 'Sum S = L1, carry C = L2.']},
  {id: 'e17', t: ['الجامع الكامل', 'Full adder'], ins: ['S1', 'S2', 'S3'], outs: ['L1', 'L2'],
    w: [...G2('xor', 0, 'S1', 'S2'), [g('xor', 0).y, g('xor', 1).a], ['S3', g('xor', 1).b], [g('xor', 1).y, 'L1'], ...G2('and', 0, 'S1', 'S2'), [g('xor', 0).y, g('and', 1).a], ['S3', g('and', 1).b], [g('and', 0).y, g('or', 0).a], [g('and', 1).y, g('or', 0).b], [g('or', 0).y, 'L2']],
    fx: ([a, b, c]) => [a ^ b ^ c, (a & b) | ((a ^ b) & c)], note: ['A = S1، B = S2، Cin = S3. المجموع L1، والمحمول Cout = L2.', 'A = S1, B = S2, Cin = S3. Sum on L1, Cout on L2.']},
  {id: 'e18', t: ['الطارح النصفي', 'Half subtractor'], ins: ['S1', 'S2'], outs: ['L1', 'L2'], w: [...G2('xor', 0, 'S1', 'S2', 'L1'), ['S1', nt('not1', 0).a], [nt('not1', 0).y, g('and', 0).a], ['S2', g('and', 0).b], [g('and', 0).y, 'L2']], fx: ([a, b]) => [a ^ b, (1 - a) & b], note: ["الفرق D = A ⊕ B على L1، والاستلاف B = A'B على L2.", "Difference D = A ⊕ B on L1, borrow = A'B on L2."]},
  {id: 'e19', t: ['الطارح الكامل', 'Full subtractor'], ins: ['S1', 'S2', 'S3'], outs: ['L1', 'L2'],
    w: [...G2('xor', 0, 'S1', 'S2'), [g('xor', 0).y, g('xor', 1).a], ['S3', g('xor', 1).b], [g('xor', 1).y, 'L1'], ['S1', nt('not1', 0).a], [nt('not1', 0).y, g('and', 0).a], ['S2', g('and', 0).b], [g('xor', 0).y, nt('not1', 1).a], [nt('not1', 1).y, g('and', 1).a], ['S3', g('and', 1).b], [g('and', 0).y, g('or', 0).a], [g('and', 1).y, g('or', 0).b], [g('or', 0).y, 'L2']],
    fx: ([a, b, c]) => [a ^ b ^ c, ((1 - a) & b) | ((1 - (a ^ b)) & c)], note: ["A = S1، B = S2، Bin = S3. D = L1، Bout = A'B + (A ⊕ B)'Bin على L2.", "A = S1, B = S2, Bin = S3. D on L1, Bout = A'B + (A ⊕ B)'Bin on L2."]},
  {id: 'e20', t: ['الجامع الثنائي 7483', '7483 4-bit binary adder'], ins: ['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8', 'S9'], outs: ['L1', 'L2', 'L3', 'L4', 'L5'],
    w: [...ADD.A.map((p, k) => ['S' + (k + 1), 'add.' + p]), ...ADD.B.map((p, k) => ['S' + (k + 5), 'add.' + p]), ['S9', 'add.13'], ...ADD.S.map((p, k) => ['add.' + p, 'L' + (k + 1)]), ['add.14', 'L5'], ...ADD.S.map((p, k) => ['add.' + p, 'D1' + 'ABCD'[k]])],
    fx: x => { const s = num(x.slice(0, 4)) + num(x.slice(4, 8)) + x[8]; return bitsOf(s, 5); }, note: ['A = S4..S1 (S1 أصغر بت)، B = S8..S5، C0 = S9. المجموع على L4..L1 والمحمول C4 على L5، ويظهر المجموع على الشاشة السباعية.', 'A = S4..S1 (S1 is the LSB), B = S8..S5, C0 = S9. The sum is on L4..L1 and C4 on L5; the sum also shows on the 7-segment display.']},
  {id: 'e21', t: ['دائرة الجمع والطرح (7483 + 7486)', '4-bit adder-subtractor (7483 + 7486)'], ins: ['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8', 'S9'], outs: ['L1', 'L2', 'L3', 'L4', 'L5'],
    w: [...ADD.A.map((p, k) => ['S' + (k + 1), 'add.' + p]), ...[0, 1, 2, 3].map(k => ['S' + (k + 5), g('xor', k).a]), ['S9', g('xor', 0).b], [g('xor', 0).b, g('xor', 1).b], [g('xor', 1).b, g('xor', 2).b], [g('xor', 2).b, g('xor', 3).b], ['S9', 'add.13'], ...ADD.B.map((p, k) => [g('xor', k).y, 'add.' + p]), ...ADD.S.map((p, k) => ['add.' + p, 'L' + (k + 1)]), ['add.14', 'L5']],
    fx: x => { const m = x[8], b = num(x.slice(4, 8)), s = num(x.slice(0, 4)) + (m ? (~b & 15) : b) + m; return bitsOf(s, 5); }, note: ['M = S9: صفر للجمع، وواحد للطرح A − B بالمتمم الثاني. عند الطرح يعني C4 = 1 أن النتيجة موجبة.', 'M = S9: 0 adds, 1 subtracts A − B in two\'s complement. When subtracting, C4 = 1 means the result is positive.']},
  {id: 'e22', t: ['جامع BCD (7483 + 7483 على لوحة الاختبار)', 'BCD adder (7483 + a second 7483 on the test board)'], ins: ['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8', 'S9'], outs: ['L1', 'L2', 'L3', 'L4', 'L5'], setup: {tb16: '7483'},
    w: [...ADD.A.map((p, k) => ['S' + (k + 1), 'add.' + p]), ...ADD.B.map((p, k) => ['S' + (k + 5), 'add.' + p]), ['S9', 'add.13'],
      ['add.15', g('and', 0).a], ['add.2', g('and', 0).b], ['add.15', g('and', 1).a], ['add.6', g('and', 1).b], [g('and', 0).y, g('or', 0).a], [g('and', 1).y, g('or', 0).b], [g('or', 0).y, g('or', 1).a], ['add.14', g('or', 1).b], [g('or', 1).y, 'L5'],
      ...ADD.S.map((p, k) => ['add.' + p, 'tb16.' + ADD.A[k]]), ['G0', 'tb16.11'], [g('or', 1).y, 'tb16.7'], [g('or', 1).y, 'tb16.4'], ['G1', 'tb16.16'], ['G2', 'tb16.13'],
      ...ADD.S.map((p, k) => ['tb16.' + p, 'L' + (k + 1)]), ...ADD.S.map((p, k) => ['tb16.' + p, 'D1' + 'ABCD'[k]]), [g('or', 1).y, 'D2A'], ['G3', 'D2B'], ['G4', 'D2C'], ['G5', 'D2D']],
    fx: x => { const s = num(x.slice(0, 4)) + num(x.slice(4, 8)) + x[8], K = s > 9 ? 1 : 0, r = K ? (s + 6) & 15 : s; return [...bitsOf(r, 4), K]; },
    note: ['أدخل رقمين BCD (0–9) على S4..S1 وS8..S5. إذا تجاوز المجموع 9 يضيف الجامع الثاني 0110، ويظهر الناتج رقمين على الشاشتين. الجامع الثاني 7483 في لوحة الاختبار ذات 16 طرفاً.', 'Enter two BCD digits (0–9) on S4..S1 and S8..S5. When the sum passes 9 the second adder adds 0110 and the result shows as two digits. The second 7483 sits in the 16-pin test board.']},
  {id: 'e23', t: ['المقارن أحادي البت', '1-bit comparator'], ins: ['S1', 'S2'], outs: ['L1', 'L2', 'L3'],
    w: [['S2', nt('not1', 0).a], ['S1', g('and', 0).a], [nt('not1', 0).y, g('and', 0).b], [g('and', 0).y, 'L1'], ...G2('xor', 0, 'S1', 'S2'), [g('xor', 0).y, nt('not1', 1).a], [nt('not1', 1).y, 'L2'], ['S1', nt('not1', 2).a], [nt('not1', 2).y, g('and', 1).a], ['S2', g('and', 1).b], [g('and', 1).y, 'L3']],
    fx: ([a, b]) => [a > b ? 1 : 0, a === b ? 1 : 0, a < b ? 1 : 0], note: ['L1: A > B، L2: A = B، L3: A < B.', 'L1: A > B, L2: A = B, L3: A < B.']},
  {id: 'e24', t: ['المقارن 7485', '7485 4-bit comparator'], ins: ['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8'], outs: ['L1', 'L2', 'L3'],
    w: [...[10, 12, 13, 15].map((p, k) => ['S' + (k + 1), 'cmp.' + p]), ...[9, 11, 14, 1].map((p, k) => ['S' + (k + 5), 'cmp.' + p]), ['V0', 'cmp.3'], ['G0', 'cmp.2'], ['G1', 'cmp.4'], ['cmp.5', 'L1'], ['cmp.6', 'L2'], ['cmp.7', 'L3']],
    fx: x => { const a = num(x.slice(0, 4)), b = num(x.slice(4, 8)); return [a > b ? 1 : 0, a === b ? 1 : 0, a < b ? 1 : 0]; }, note: ['A = S4..S1، B = S8..S5. مدخل التتابع I(A=B) على +5V وI(A<B) وI(A>B) على الأرضي.', 'A = S4..S1, B = S8..S5. Cascade input I(A=B) on +5 V, I(A<B) and I(A>B) on ground.']},
  {id: 'e25', t: ['مولّد التماثل (زوجي لثلاثة بتات)', 'Parity generator (even, 3 bits)'], ins: ['S1', 'S2', 'S3'], outs: ['L1'], w: [...G2('xor', 0, 'S1', 'S2'), [g('xor', 0).y, g('xor', 1).a], ['S3', g('xor', 1).b], [g('xor', 1).y, 'L1']], fx: ([a, b, c]) => [a ^ b ^ c], note: ['بت التماثل P = A ⊕ B ⊕ C يجعل عدد الآحاد زوجياً.', 'The parity bit P = A ⊕ B ⊕ C makes the number of 1s even.']},
  {id: 'e26', t: ['فاحص التماثل (أربعة بتات)', 'Parity checker (4 bits)'], ins: ['S1', 'S2', 'S3', 'S4'], outs: ['L1'], w: [...G2('xor', 0, 'S1', 'S2'), ...G2('xor', 1, 'S3', 'S4'), [g('xor', 0).y, g('xor', 2).a], [g('xor', 1).y, g('xor', 2).b], [g('xor', 2).y, 'L1']], fx: ([a, b, c, d]) => [a ^ b ^ c ^ d], note: ['S4 هو بت التماثل المستلم. L1 = 1 يعني وجود خطأ.', 'S4 is the received parity bit. L1 = 1 means an error.']},
  {id: 'e27', t: ['تحويل الثنائي إلى شفرة غراي', 'Binary to Gray code'], ins: ['S1', 'S2', 'S3', 'S4'], outs: ['L1', 'L2', 'L3', 'L4'], w: [['S4', 'L4'], ...G2('xor', 0, 'S4', 'S3', 'L3'), ...G2('xor', 1, 'S3', 'S2', 'L2'), ...G2('xor', 2, 'S2', 'S1', 'L1')], fx: ([b0, b1, b2, b3]) => [b0 ^ b1, b1 ^ b2, b2 ^ b3, b3], note: ['B3 = S4 هو البت الأعلى. G3 = B3 وGi = Bi+1 ⊕ Bi.', 'B3 = S4 is the MSB. G3 = B3 and Gi = Bi+1 ⊕ Bi.']},
  {id: 'e28', t: ['إضافي: القلّاب D (7474)', 'Extra: D flip-flop (7474)'], ins: ['S1'], outs: ['L1', 'L2'], seq: 1, w: [['S1', 'd.2'], ['P1', 'd.3'], ['d.5', 'L1'], ['d.6', 'L2']],
    note: ['D = S1، النبضة من زر P1 (حافة صاعدة). Q على L1 وQ̄ على L2: Q يأخذ قيمة D عند كل ضغطة فقط.', 'D = S1, clock from button P1 (rising edge). Q on L1 and Q̄ on L2: Q takes D only at each press.']},
  {id: 'e29', t: ['إضافي: القلّاب J-K (7476)', 'Extra: J-K flip-flop (7476)'], ins: ['S1', 'S2'], outs: ['L1', 'L2'], seq: 1, w: [['S1', 'jk1.4'], ['S2', 'jk1.16'], ['P1n', 'jk1.1'], ['jk1.15', 'L1'], ['jk1.14', 'L2']],
    note: ['J = S1، K = S2، والنبضة من P̄1 (الحافة الهابطة عند ترك الزر). J = K = 1 يقلب الحالة في كل نبضة.', 'J = S1, K = S2, clock from P̄1 (falling edge when the button is released). J = K = 1 toggles on every pulse.']},
  {id: 'e30', t: ['إضافي: عداد تموجي بأربعة بتات (7476 × 2)', 'Extra: 4-bit ripple counter (7476 × 2)'], ins: [], outs: ['L1', 'L2', 'L3', 'L4'], seq: 1,
    w: [['CLK', 'jk1.1'], ['jk1.15', 'jk1.6'], ['jk1.11', 'jk2.1'], ['jk2.15', 'jk2.6'], ['jk1.15', 'L1'], ['jk1.11', 'L2'], ['jk2.15', 'L3'], ['jk2.11', 'L4'], ['jk1.15', 'D1A'], ['jk1.11', 'D1B'], ['jk2.15', 'D1C'], ['jk2.11', 'D1D']],
    note: ['J وK غير موصولة فتقرأ 1، فكل قلّاب يقلب حالته. اجعل المولّد على 1 أو 2 Hz وشاهد العدّ من 0 إلى 15 على الـ LED، ومن 0 إلى 9 على الشاشة.', 'J and K are left open so they read 1 and each flip-flop toggles. Set the clock to 1 or 2 Hz and watch the count 0–15 on the LEDs and 0–9 on the display.']}
];

/* ---------------- UI ---------------- */
let S, E, cords = [], pick = null, selCord = -1, rows = [], R = null, last = 0, clkAcc = 0, viewK = 1, J = [];
const init = () => ({power: 0, sw: Array(12).fill(0), clk: 0, p1: 0, p2: 0, fk: 0, tb: {tb14: '7410', tb16: '74153'}, out: {}});
const save = () => store.set('mhk-dlab', {cords, e: E.id, rows, tb: S.tb, fk: S.fk});
const jackXY = id => J.find(j => j.id === id);
const lab = id => { const j = jackXY(id); if (!j) return id; if (j.blk) { const b = BLOCKS.find(x => x.id === j.blk); return `${b.title.split(' ')[0]} ${j.lab}`; } return j.n || j.lab || id; };
function autoCords(pairs) { return pairs.map(p => p.slice()); }
function cordPath(a, b) { const A = jackXY(a), B = jackXY(b); if (!A || !B) return ''; const sag = 40 + Math.hypot(A.x - B.x, A.y - B.y) * .18; return `M${A.x} ${A.y} C ${A.x} ${A.y + sag}, ${B.x} ${B.y + sag}, ${B.x} ${B.y}`; }
const CC = ['#d62f2f', '#1b1b1b', '#e6b400', '#2563eb', '#16a37a', '#8e44ad'];
function draw() {
  J = jacksFor(S);
  let s = boardSvg(S, R, J);
  s += cords.map(([a, b], k) => { const d = cordPath(a, b); return `<path d="${d}" fill="none" stroke="#000" stroke-opacity=".25" stroke-width="8" stroke-linecap="round"/><path class="dcord${k === selCord ? ' sel' : ''}" data-k="${k}" d="${d}" fill="none" stroke="${CC[k % 6]}" stroke-width="5" stroke-linecap="round"/>`; }).join('');
  s += J.map(j => jackSvg(j, pick === j.id)).join('');
  s += cords.map(([a, b], k) => [a, b].map(id => { const q = jackXY(id); return q ? `<circle cx="${q.x}" cy="${q.y}" r="7" fill="${CC[k % 6]}" stroke="#000" stroke-width="1.5" pointer-events="none"/>` : ''; }).join('')).join('');
  s += `<text x="1000" y="1150" font-size="26" font-weight="700" text-anchor="middle" fill="#cfe9ff" stroke="#06131c" stroke-width="6" paint-order="stroke">Designed by Mohammed Hamzah Khudhur</text>`;
  $('dpanel').innerHTML = s;
  const f = nets(J, cords), ok = E.w.map(([a, b]) => f(a) === f(b));
  $('dchk').innerHTML = E.w.map(([a, b], k) => `<li class="${ok[k] ? 'ok' : ''}">${ok[k] ? '✅' : '⬜'} <b dir="ltr">${lab(a)} ↔ ${lab(b)}</b></li>`).join('');
  $('dprog').textContent = `${ok.filter(Boolean).length}/${ok.length}`;
  const st = [];
  if (!S.power) st.push(tx('شغّل POWER لتعمل اللوحة. غيّر الأسلاك والقدرة مطفأة.', 'Switch POWER on to run the board. Change cords with the power off.'));
  if (R && R.clash) st.push('⚠️ ' + tx('مخرجان موصولان معاً بقيمتين مختلفتين (تعارض).', 'Two outputs with different levels are tied together (clash).'));
  if (R && R.osc) st.push('⚠️ ' + tx('الدائرة تتذبذب ولا تستقر.', 'The circuit oscillates and does not settle.'));
  if (S.power) st.push(`<span dir="ltr">${E.ins.map(i => `${i}=${S.sw[+i.slice(1) - 1]}`).join(' ')} → ${E.outs.map(o => `${o}=${R ? R.val(o) ?? '·' : '·'}`).join(' ')}</span>`);
  $('dstat').innerHTML = st.map(x => `<span class="chip">${x}</span>`).join('');
}
function table() {
  const h = `<thead><tr><th>#</th>${E.ins.map(i => `<th>${i}</th>`).join('')}${E.outs.map(o => `<th>${o}</th>`).join('')}${E.fx ? `<th>${tx('النظري', 'Theory')}</th>` : ''}</tr></thead>`;
  const b = rows.filter(r => r.e === E.id).map((r, k) => `<tr><td>${k + 1}</td>${r.i.map(v => `<td>${v}</td>`).join('')}${r.o.map(v => `<td>${v}</td>`).join('')}${E.fx ? `<td>${r.ok ? '✅' : '❌ ' + r.th.join('')}</td>` : ''}</tr>`).join('');
  $('dtab').innerHTML = h + `<tbody>${b || `<tr><td colspan="${E.ins.length + E.outs.length + 2}">${tx('لا توجد قراءات بعد', 'No readings yet')}</td></tr>`}</tbody>`;
}
function record() {
  if (!S.power || !R) return;
  const i = E.ins.map(x => S.sw[+x.slice(1) - 1]), o = E.outs.map(x => (R.val(x) === 1 ? 1 : 0)), th = E.fx ? E.fx(i) : null;
  rows.push({e: E.id, i, o, th, ok: th ? th.every((v, k) => v === o[k]) : true}); save(); table();
}
function renderAll() {
  $('dexp').innerHTML = EXPS.map(x => `<option value="${x.id}"${x === E ? ' selected' : ''}>${(L() ? x.t[1] : x.t[0])}</option>`).join('');
  $('dnote').innerHTML = bi(E.note[0], E.note[1]); $('dfreq').textContent = FREQ[S.fk][1];
  $('dall').hidden = !E.fx || E.ins.length > 4;
  table(); draw();
}
function tick(now) {
  const dt = Math.min(.1, (now - (last || now)) / 1000); last = now;
  if (S.power) { const fr = FREQ[S.fk][0], half = .5 / fr; clkAcc += dt; let n = 0; while (clkAcc >= half && n < 60) { clkAcc -= half; S.clk = 1 - S.clk; R = evaluate(S, J, cords); n++; } if (clkAcc >= half) clkAcc = 0; }
  R = evaluate(S, J, cords); draw(); requestAnimationFrame(tick);
}
document.addEventListener('DOMContentLoaded', () => {
  if (!$('dpanel')) return;
  S = init(); const d = store.get('mhk-dlab', {}); E = EXPS.find(x => x.id === d.e) || EXPS[0]; rows = d.rows || []; if (d.tb) S.tb = d.tb; if (d.fk !== undefined) S.fk = d.fk;
  J = jacksFor(S); cords = (d.cords || []).filter(([a, b]) => jackXY(a) && jackXY(b));
  const qe = new URLSearchParams(location.search).get('e'); if (qe && EXPS.find(x => x.id === qe)) E = EXPS.find(x => x.id === qe);
  const warn = () => { $('dstat').insertAdjacentHTML('afterbegin', `<span class="chip bad">🔒 ${tx('أطفئ POWER قبل تغيير الأسلاك أو الشرائح', 'Switch POWER off before changing cords or chips')}</span>`); };
  $('dpanel').addEventListener('pointerdown', e => {
    const t = e.target;
    if (t.closest('.pwr')) { S.power = S.power ? 0 : 1; if (!S.power) { Object.keys(FFST).forEach(k => delete FFST[k]); S.out = {}; } return; }
    const sw = t.closest('.sw'); if (sw) { S.sw[+sw.dataset.s] ^= 1; return; }
    const pb = t.closest('.pbtn'); if (pb) { const k = pb.dataset.p; S[k] = 1; const up = () => { S[k] = 0; window.removeEventListener('pointerup', up); }; window.addEventListener('pointerup', up); return; }
    if (t.closest('.fsel')) { S.fk = (S.fk + 1) % FREQ.length; save(); renderAll(); return; }
    const tb = t.closest('.tbsel'); if (tb) { if (S.power) return warn(); const L2 = TB[tb.dataset.tb], i = L2.indexOf(S.tb[tb.dataset.tb]); S.tb[tb.dataset.tb] = L2[(i + 1) % L2.length]; delete FFST[tb.dataset.tb]; J = jacksFor(S); cords = cords.filter(([a, b]) => jackXY(a) && jackXY(b)); save(); draw(); return; }
    const cd = t.closest('.dcord'); if (cd) { selCord = +cd.dataset.k; pick = null; $('ddel').hidden = false; return; }
    const j = t.closest('.dj'); if (!j) { pick = null; selCord = -1; $('ddel').hidden = true; return; }
    if (S.power) return warn();
    const id = j.dataset.j; if (!pick) { pick = id; return; }
    if (pick !== id) { cords.push([pick, id]); save(); } pick = null;
  });
  $('ddel').onclick = () => { if (S.power) return warn(); if (selCord >= 0) { cords.splice(selCord, 1); selCord = -1; $('ddel').hidden = true; save(); } };
  $('dexp').onchange = e => { E = EXPS.find(x => x.id === e.target.value); save(); renderAll(); };
  $('dauto').onclick = () => { if (S.power) return warn(); if (E.setup) Object.assign(S.tb, E.setup); Object.keys(FFST).forEach(k => delete FFST[k]); J = jacksFor(S); cords = autoCords(E.w); save(); renderAll(); };
  $('dclear').onclick = () => { if (S.power) return warn(); if (!cords.length || !confirm(tx('إزالة كل الأسلاك؟', 'Remove all cords?'))) return; cords = []; save(); draw(); };
  $('drec').onclick = record;
  $('dall').onclick = () => { if (!S.power) return; const n = E.ins.length, keep = S.sw.slice(); for (let v = 0; v < (1 << n); v++) { E.ins.forEach((x, k) => { S.sw[+x.slice(1) - 1] = (v >> (n - 1 - k)) & 1; }); R = evaluate(S, J, cords); R = evaluate(S, J, cords); record(); } S.sw = keep; };
  $('drst').onclick = () => { rows = rows.filter(r => r.e !== E.id); save(); table(); };
  $('dcsv').onclick = () => { const R2 = rows.filter(r => r.e === E.id), csv = [[...E.ins, ...E.outs, 'theory'].join(',')].concat(R2.map(r => [...r.i, ...r.o, r.th ? r.th.join('') : ''].join(','))).join('\n'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], {type: 'text/csv'})); a.download = 'del003-' + E.id + '.csv'; a.click(); };
  $('dzin').onclick = () => { viewK = Math.min(2.5, viewK * 1.25); $('dpanel').style.width = (100 * viewK) + '%'; };
  $('dzout').onclick = () => { viewK = Math.max(1, viewK / 1.25); $('dpanel').style.width = (100 * viewK) + '%'; };
  new MutationObserver(renderAll).observe(document.documentElement, {attributes: true, attributeFilter: ['data-lang']});
  renderAll(); requestAnimationFrame(tick);
});
window.DLAB = {EXPS, BLOCKS, evaluate, jacksFor, nets, get S() { return S; }, get R() { return R; }, get cords() { return cords; }};
})();
