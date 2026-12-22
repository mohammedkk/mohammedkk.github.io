(()=>{
/* Communications virtual lab (Scientech trainers + UNI-T UTD2052CEX) — core engine
   Mohammed Hamzah Khudhur, University of Wasit. Signals are functions of time t (s). */
'use strict';
const TAU = 2 * Math.PI;
const G = { frame: 0, tA: 0, tB: 1e-3 };          // current evaluation window (set by the scope every frame)
const S = {};                                        // state of every trainer, keyed by trainer id
const T = {};                                        // trainer models
const lang = () => document.documentElement.dataset.lang || 'ar';
const L = (ar, en) => `<span lang="ar">${ar}</span><span lang="en">${en}</span>`;
const tx = o => (o ? (lang() === 'ar' ? o.ar : o.en) : '');
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/* ---------- signal helpers ---------- */
function sig(fn, fmax, extra) { fn.fmax = fmax || 1e3; if (extra) Object.assign(fn, extra); return fn; }
const ZERO = sig(() => 0, 1, { zero: true });
function noise(t, seed) {                            // deterministic pseudo-noise in [-1,1]
  const x = Math.sin(t * 12345.678 + seed * 78.233) * 43758.5453; return 2 * (x - Math.floor(x)) - 1;
}
/* components: [{f,a,p}] meaning a*cos(2*pi*f*t+p) */
function compSig(comps, extra) {
  const c = comps.filter(k => Math.abs(k.a) > 1e-6);
  let fmax = 1; for (const k of c) fmax = Math.max(fmax, k.f);
  return sig(t => { let v = 0; for (const k of c) v += k.a * Math.cos(TAU * k.f * t + k.p); return v; }, fmax, Object.assign({ comps: c }, extra || {}));
}
function mixComps(A, B, keep) {                      // product of two component lists; keep(f) -> gain
  const out = [];
  for (const a of A) for (const b of B) {
    const fs = a.f + b.f, fd = a.f - b.f;
    const gs = keep(fs); if (gs) out.push({ f: fs, a: a.a * b.a / 2 * gs, p: a.p + b.p });
    const gd = keep(Math.abs(fd)); if (gd) out.push({ f: Math.abs(fd), a: a.a * b.a / 2 * gd, p: fd >= 0 ? a.p - b.p : b.p - a.p });
  }
  return out;
}
const scaleComps = (C, g) => C.map(k => ({ f: k.f, a: k.a * (typeof g === 'function' ? g(k.f) : g), p: k.p }));

/* window-cached numeric signal: build(tA,tB) -> {t0, dt, v} */
function winSig(fmax, build, extra) {
  let c = null, cf = -1;
  const f = t => {
    if (!c || cf !== G.frame || t < c.t0 || t > c.t0 + c.dt * (c.v.length - 1)) {
      c = build(Math.min(G.tA, t), Math.max(G.tB, t)); cf = G.frame;
    }
    const x = (t - c.t0) / c.dt, i = Math.floor(x);
    if (i <= 0) return c.v[0];
    if (i >= c.v.length - 1) return c.v[c.v.length - 1];
    const r = x - i; return c.v[i] * (1 - r) + c.v[i + 1] * r;
  };
  return sig(f, fmax, extra);
}
/* average of a signal over [t, t+dt] using a few sub-samples (anti-alias before a filter) */
function boxAvg(src, t, dt, K) { let s = 0; for (let j = 0; j < K; j++) s += src(t + dt * (j + .5) / K); return s / K; }
/* Butterworth low-pass (order 2 or 4) computed numerically over the window */
function lpf(src, fc, order, gain, hp) {
  order = order || 2; gain = gain == null ? 1 : gain;
  return winSig(Math.max(fc * 4, 50), (tA, tB) => {
    const warm = Math.max(6 / fc, 4e-4) + (hp ? 0.12 : 0);
    let dt = Math.min((tB - tA) / 3000, 1 / (fc * 25));
    let n = Math.ceil((tB - tA + warm) / dt) + 2;
    if (n > 160000) { n = 160000; dt = (tB - tA + warm) / (n - 2); }
    const t0 = tA - warm, K = clamp(Math.ceil((src.fmax || 1e3) * dt * 3), 1, 24);
    const v = new Float32Array(n);
    // bilinear biquads (Butterworth Q values)
    const Qs = order === 4 ? [0.5412, 1.3066] : [0.7071];
    const w = Math.tan(Math.PI * fc * dt);
    const st = Qs.map(Q => {
      const k = 1 / (1 + w / Q + w * w), b0 = w * w * k;
      return { b0, b1: 2 * b0, b2: b0, a1: 2 * (w * w - 1) * k, a2: (1 - w / Q + w * w) * k, x1: 0, x2: 0, y1: 0, y2: 0 };
    });
    let hpState = 0, hpY = 0; const ah = hp ? 1 / (1 + TAU * hp * dt) : 0;
    for (let i = 0; i < n; i++) {
      let x = boxAvg(src, t0 + (i - .5) * dt, dt, K);
      for (const s of st) {
        const y = s.b0 * x + s.b1 * s.x1 + s.b2 * s.x2 - s.a1 * s.y1 - s.a2 * s.y2;
        s.x2 = s.x1; s.x1 = x; s.y2 = s.y1; s.y1 = y; x = y;
      }
      if (hp) { const y = ah * (hpY + x - hpState); hpState = x; hpY = y; x = y; }
      v[i] = x * gain;
    }
    return { t0, dt, v };
  });
}
/* AC coupling by removing the mean over a long window */
function acCouple(src, span) {
  let m = 0, mf = -1;
  return sig(t => {
    if (mf !== G.frame) {
      const a = G.tA - (span || 0.01), b = G.tB, N = 1500; let s = 0;
      const K = clamp(Math.ceil((src.fmax || 1e3) * (b - a) / N * 3), 1, 12);
      for (let i = 0; i < N; i++) s += boxAvg(src, a + (b - a) * i / N, (b - a) / N, K);
      m = s / N; mf = G.frame;
    }
    return src(t) - m;
  }, src.fmax);
}
const PATTERNS = {
  8: '10110010', 16: '1011001110001011', 32: '10110011100010110100111101000110',
  64: '1011001110001011010011110100011011100101100100011101000110111001'
};

/* ---------- the trainer registry & probes ---------- */
const UI = { tr: null, tool: 'ch1', cordFrom: null, probes: [null, null], cords: {}, pow: {}, snd: true };
let DEPTH = 0;
function trSig(trId, pid) {
  const tr = T[trId]; if (!tr) return ZERO;
  if (UI.pow[trId] !== true) return ZERO;           // trainer off until the student switches it on
  if (DEPTH > 8) return ZERO;                       // a cord loop (output fed back to its own input) gives no signal
  DEPTH++;
  try { return tr.sig(pid) || ZERO; } catch (e) { console.error(e); return ZERO; } finally { DEPTH--; }
}
function resolveIn(trId, sock) {                    // signal arriving at an input socket through a cord
  const cs = UI.cords[trId] || [];
  for (const c of cs) {
    const o = c[0] === sock ? c[1] : c[1] === sock ? c[0] : null;
    if (o) { const p = T[trId].pt[o]; if (p && p.k === 'out') return trSig(trId, o); }
  }
  return null;
}
const isWired = (trId, a, b) => (UI.cords[trId] || []).some(c => (c[0] === a && c[1] === b) || (c[0] === b && c[1] === a));
/* ---------- UNI-T UTD2052CEX style oscilloscope ---------- */
const VDIV = [0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10];
const TDIV = [5e-7, 1e-6, 2e-6, 5e-6, 1e-5, 2e-5, 5e-5, 1e-4, 2e-4, 5e-4, 1e-3, 2e-3, 5e-3, 1e-2, 2e-2, 5e-2];
const SC = {
  ch: [{ on: true, v: 0.5, cpl: 'DC', pos: 1.5, auto: true }, { on: true, v: 0.5, cpl: 'DC', pos: -1.5, auto: true }], adv: false,
  tdiv: 2e-4, trig: { src: 0, level: 0, slope: 1, mode: 'AUTO' }, xy: false, run: true, hpos: 0, zoom: 1,
  last: null
};
const fmtV = v => { const a = Math.abs(v); return a >= 1 ? v.toFixed(2) + ' V' : a >= 1e-3 ? (v * 1e3).toFixed(a >= 0.1 ? 0 : 1) + ' mV' : (v * 1e3).toFixed(2) + ' mV'; };
const fmtT = s => s >= 1 ? s + ' s' : s >= 1e-3 ? +(s * 1e3).toPrecision(3) + ' ms' : s >= 1e-6 ? +(s * 1e6).toPrecision(3) + ' µs' : +(s * 1e9).toPrecision(3) + ' ns';
const fmtF = f => !isFinite(f) || f <= 0 ? '—' : f >= 1e6 ? (f / 1e6).toFixed(4) + ' MHz' : f >= 1e3 ? (f / 1e3).toFixed(f >= 1e5 ? 2 : 3) + ' kHz' : f.toFixed(1) + ' Hz';

function probeSig(i) {
  const p = UI.probes[i]; if (!p) return null;
  let s = trSig(p.tr, p.id);
  if (SC.ch[i].cpl === 'AC') s = acCouple(s);
  return s;
}
function findTrigger(s, t0, span) {
  if (!s || s.zero) return null;
  const lv = SC.trig.level, sl = SC.trig.slope;
  if (s.hold) t0 = Math.ceil(t0 / s.hold) * s.hold - Math.min(span * 0.02, s.hold * 0.01);   // trigger holdoff = pattern length
  const dt = Math.min(span / 1200, 1 / (s.fmax * 16));
  const maxN = 60000, search = Math.max(span * 2.2, 0.004);
  let N = Math.min(maxN, Math.ceil(search / dt));
  let prev = s(t0);
  for (let i = 1; i <= N; i++) {
    const t = t0 + i * dt, v = s(t);
    if ((sl > 0 && prev < lv && v >= lv) || (sl < 0 && prev > lv && v <= lv)) {
      const r = (lv - prev) / (v - prev || 1e-12); return t - dt + r * dt;
    }
    prev = v;
  }
  return null;
}
function measure(s, t0, span) {
  if (!s) return null;
  const N = 1600; let mx = -1e9, mn = 1e9, sum = 0, sq = 0;
  const K = clamp(Math.ceil(s.fmax * span / N * 2.5), 1, 24);
  for (let i = 0; i < N; i++) for (let j = 0; j < K; j++) {
    const v = s(t0 + span * (i + (j + .5) / K) / N); if (v > mx) mx = v; if (v < mn) mn = v; sum += v; sq += v * v;
  }
  const n = N * K, mean = sum / n;
  // frequency: count crossings of the mid level with hysteresis on a dense grid
  let fdt = 1 / (s.fmax * 24), win = Math.min(Math.max(span, 60 / s.fmax), 0.2);
  let M = Math.ceil(win / fdt); if (M > 40000) { M = 40000; fdt = win / M; }
  const mid = (mx + mn) / 2, h = (mx - mn) * 0.1; let st = 0, first = null, last = null, cnt = 0;
  for (let i = 0; i < M; i++) {
    const t = t0 + i * fdt, v = s(t);
    if (st <= 0 && v > mid + h) { if (st === -1) { if (first === null) first = t; else { last = t; cnt++; } } st = 1; }
    else if (st >= 0 && v < mid - h) st = -1;
  }
  let f = cnt > 0 && last > first ? cnt / (last - first) : NaN;
  let env = null;
  const C = s.comps;
  if (C && C.length) {                                   // counter locks on the strongest group of components (carrier)
    let pw = 0, pf = 0; for (const k of C) { pw += k.a * k.a; pf += k.a * k.a * k.f; }
    if (pw > 0 && (C.length > 1 || !isFinite(f))) f = pf / pw;
    const f0 = f;
    if (f0 > 2e4) {                                       // envelope (for AM measurements)
      let emx = 0, emn = 1e9; const M = 400;
      for (let i = 0; i < M; i++) {
        const t = t0 + span * i / M; let re = 0, im = 0;
        for (const k of C) { const ph = TAU * (k.f - f0) * t + k.p; re += k.a * Math.cos(ph); im += k.a * Math.sin(ph); }
        const e = Math.hypot(re, im); if (e > emx) emx = e; if (e < emn) emn = e;
      }
      env = { max: 2 * emx, min: 2 * emn, m: (emx - emn) / (emx + emn || 1) };
    }
  }
  return { vpp: mx - mn, vmax: mx, vmin: mn, mean, rms: Math.sqrt(sq / n), f, env };
}
function drawScope(cv, tNow) {
  const g = cv.getContext('2d'), W = cv.width, H = cv.height;
  const k = W / 1000, gx = 34 * k, gy = 36 * k, gw = W - 68 * k, gh = H - 84 * k;
  g.fillStyle = '#05090c'; g.fillRect(0, 0, W, H);
  // grid
  g.strokeStyle = 'rgba(150,170,180,.28)'; g.lineWidth = 1; g.beginPath();
  for (let i = 0; i <= 10; i++) { const x = gx + gw * i / 10; g.moveTo(x + .5, gy); g.lineTo(x + .5, gy + gh); }
  for (let j = 0; j <= 8; j++) { const y = gy + gh * j / 8; g.moveTo(gx, y + .5); g.lineTo(gx + gw, y + .5); }
  g.stroke();
  g.strokeStyle = 'rgba(190,210,220,.45)'; g.beginPath();
  for (let i = 0; i <= 50; i++) { const x = gx + gw * i / 50; g.moveTo(x, gy + gh / 2 - 3 * k); g.lineTo(x, gy + gh / 2 + 3 * k); }
  for (let j = 0; j <= 40; j++) { const y = gy + gh * j / 40; g.moveTo(gx + gw / 2 - 3 * k, y); g.lineTo(gx + gw / 2 + 3 * k, y); }
  g.stroke();
  const span = SC.tdiv * 10;
  const sigs = [0, 1].map(i => SC.ch[i].on ? probeSig(i) : null);
  G.frame++; G.tA = tNow; G.tB = tNow + span * 3.5 + 0.006;
  let t0 = tNow, trig = false;
  const ts = sigs[SC.trig.src] || sigs[1 - SC.trig.src];
  if (!SC.xy) {
    const tt = findTrigger(ts, tNow, span);
    if (tt != null) { t0 = tt - span / 2 + SC.hpos * SC.tdiv; trig = true; }
    else if (SC.trig.mode === 'NORMAL' && SC.last) t0 = SC.last;
  }
  G.tA = Math.min(G.tA, t0 - span * 0.1); G.tB = Math.max(G.tB, t0 + span * 1.1);
  SC.last = t0;
  const cols = ['#f5d10a', '#19c3f0'];
  const meas = [null, null];
  if (SC.xy) {
    for (let c = 0; c < 2; c++) if (sigs[c]) meas[c] = measure(sigs[c], t0, Math.max(span, 4e-3));
    if (sigs[0] && sigs[1]) {
      const N = 14000, sp = Math.max(span, 4e-3);
      g.fillStyle = 'rgba(25,195,240,.75)';
      for (let i = 0; i < N; i++) {
        const t = t0 + sp * Math.random(), x = sigs[0](t) / SC.ch[0].v + SC.ch[0].pos * 0, y = sigs[1](t) / SC.ch[1].v;
        const px = gx + gw / 2 + x * gw / 10, py = gy + gh / 2 - y * gh / 8;
        if (px > gx && px < gx + gw && py > gy && py < gy + gh) g.fillRect(px - k, py - k, 2.2 * k, 2.2 * k);
      }
    }
  } else {
    const NC = Math.round(gw);
    for (let c = 0; c < 2; c++) {
      const s = sigs[c]; if (!s) continue;
      const vd = SC.ch[c].v, pos = SC.ch[c].pos;
      const yOf = v => gy + gh / 2 - (v / vd + pos) * gh / 8;
      const K = clamp(Math.ceil(s.fmax * span / NC * 2.2), 1, 40), dense = K > 2 ? clamp(Math.ceil(s.fmax * span / NC * 9), K, 72) : K;
      g.strokeStyle = cols[c]; g.fillStyle = cols[c]; g.lineWidth = 1.8 * k;
      if (K <= 2) {
        g.beginPath();
        const N2 = NC * 2;
        for (let i = 0; i <= N2; i++) {
          const v = s(t0 + span * i / N2), x = gx + gw * i / N2, y = clamp(yOf(v), gy - 2, gy + gh + 2);
          i ? g.lineTo(x, y) : g.moveTo(x, y);
        }
        g.stroke();
      } else {
        g.lineWidth = 1.2 * k; g.beginPath();
        let py = null;
        for (let i = 0; i < NC; i++) {
          let mn = 1e9, mx = -1e9;
          let lastv = 0;
          for (let j = 0; j < dense; j++) { const v = s(t0 + span * (i + (j + Math.random()) / dense) / NC); if (v < mn) mn = v; if (v > mx) mx = v; lastv = v; }
          let y1 = clamp(yOf(mx), gy - 2, gy + gh + 2), y2 = clamp(yOf(mn), gy - 2, gy + gh + 2);
          if (py !== null) { y1 = Math.min(y1, py); y2 = Math.max(y2, py); }
          const x = gx + (i + .5) * gw / NC; g.moveTo(x, y1); g.lineTo(x, y2 + 0.8 * k);
          py = clamp(yOf(lastv), gy - 2, gy + gh + 2);
        }
        g.stroke();
      }
      // ground marker
      const y0 = gy + gh / 2 - pos * gh / 8;
      g.beginPath(); g.moveTo(gx - 16 * k, y0 - 8 * k); g.lineTo(gx - 3 * k, y0); g.lineTo(gx - 16 * k, y0 + 8 * k); g.closePath(); g.fill();
      g.fillStyle = '#000'; g.font = `bold ${12 * k}px sans-serif`; g.textBaseline = 'middle'; g.fillText(String(c + 1), gx - 15 * k, y0); g.textBaseline = 'alphabetic';
      meas[c] = measure(s, t0, span);
    }
    // trigger level marker
    const ts2 = SC.trig.src, yl = gy + gh / 2 - (SC.trig.level / SC.ch[ts2].v + SC.ch[ts2].pos) * gh / 8;
    g.fillStyle = '#ff9f1a'; g.beginPath(); g.moveTo(gx + gw + 16 * k, yl - 7 * k); g.lineTo(gx + gw + 3 * k, yl); g.lineTo(gx + gw + 16 * k, yl + 7 * k); g.fill();
  }
  // time cursors
  if (SC.cur && !SC.xy) {
    SC.curRead = { dt: (SC.cur[1] - SC.cur[0]) * span, v: [] };
    g.setLineDash([6 * k, 5 * k]); g.lineWidth = 1.6 * k; g.strokeStyle = '#ff7ad9';
    for (let q = 0; q < 2; q++) {
      const x = gx + gw * SC.cur[q]; g.beginPath(); g.moveTo(x, gy); g.lineTo(x, gy + gh); g.stroke();
      g.fillStyle = '#ff7ad9'; g.font = `bold ${17 * W / 1000}px sans-serif`; g.fillText(q ? 'B' : 'A', x + 5 * W / 1000, gy + 18 * W / 1000);
      SC.curRead.v[q] = sigs.map(sg => sg ? sg(t0 + span * SC.cur[q]) : null);
    }
    g.setLineDash([]);
  } else SC.curRead = null;
  SC.geo = { gx, gw };
  // status bar
  const F = n => `${Math.round(n * k)}px ui-monospace,Consolas,monospace`;
  g.font = F(18); g.textBaseline = 'middle';
  g.fillStyle = trig || SC.xy ? '#2ee66b' : '#ff5d5d'; g.fillText(SC.run ? (trig || SC.xy ? 'Trig\'d' : 'Auto') : 'STOP', 10 * k, 18 * k);
  g.fillStyle = '#d8e2e8'; g.textAlign = 'center'; g.fillText(SC.xy ? 'X-Y' : 'M ' + fmtT(SC.tdiv) + '/div', W / 2, 18 * k);
  g.textAlign = 'right'; g.fillStyle = '#8da2ae'; g.fillText('UNI-T UTD2052CEX', W - 10 * k, 18 * k); g.textAlign = 'left';
  g.font = F(17);
  for (let c = 0; c < 2; c++) {
    g.fillStyle = SC.ch[c].on ? cols[c] : '#555';
    const p = UI.probes[c]; const nm = p ? (T[p.tr].short + ' ' + T[p.tr].pt[p.id].n) : '—';
    g.fillText(`CH${c + 1} ${fmtV(SC.ch[c].v)}/div ${SC.ch[c].cpl}  ${nm}`, 10 * k + c * W * 0.37, H - 24 * k);
  }
  g.fillStyle = '#ff9f1a'; g.textAlign = 'right'; g.fillText(`T CH${SC.trig.src + 1} ${SC.trig.slope > 0 ? '↑' : '↓'} ${fmtV(SC.trig.level)}`, W - 10 * k, H - 24 * k); g.textAlign = 'left';
  // on-screen readout: the two numbers students read most, large, inside the graticule
  if (SC.readout !== false) {
    g.font = `bold ${Math.round(20 * k)}px ui-monospace,Consolas,monospace`;
    let y = gy + 22 * k;
    for (let c = 0; c < 2; c++) {
      const m = meas[c]; if (!m || !sigs[c]) continue;
      const txt = `CH${c + 1}  ${fmtV(m.vpp)}p-p  ${fmtF(m.f)}` + (m.env && !SC.xy ? `  m=${m.env.m.toFixed(2)}` : '');
      const w = g.measureText(txt).width;
      g.fillStyle = 'rgba(0,0,0,.72)'; g.fillRect(gx + gw - w - 18 * k, y - 15 * k, w + 12 * k, 30 * k);
      g.fillStyle = cols[c]; g.textAlign = 'right'; g.fillText(txt, gx + gw - 12 * k, y); g.textAlign = 'left';
      y += 34 * k;
    }
  }
  g.textBaseline = 'alphabetic';
  return meas;
}
function autoScope() {
  const span0 = SC.tdiv * 10;
  for (let c = 0; c < 2; c++) {
    const s = probeSig(c); if (!s) continue;
    G.frame++; G.tA = 1; G.tB = 1.25;
    const m = measure(s, 1, Math.max(span0, 5e-3)); if (!m) continue;
    const need = Math.max(m.vpp, 1e-3) / 6;
    SC.ch[c].v = VDIV.find(v => v >= need) || 10;
    SC.ch[c].pos = UI.probes[1 - c] ? (c ? -2 : 2) : 0;
    if (Math.abs(m.mean) / SC.ch[c].v > 2 && SC.ch[c].cpl === 'DC') SC.ch[c].pos -= m.mean / SC.ch[c].v;
  }
  const src = SC.trig.src, s = probeSig(src) || probeSig(1 - src);
  if (s && s.tdiv) SC.tdiv = s.tdiv;
  else if (s) {
    G.frame++; G.tA = 1; G.tB = 1.3;
    const m = measure(s, 1, 0.02);
    if (m && isFinite(m.f)) { const want = 2.5 / m.f / 10; SC.tdiv = TDIV.find(x => x >= want) || 5e-2; }
  }
  if (s) { G.frame++; G.tA = 1; G.tB = 1.3; const m = measure(s, 1, SC.tdiv * 10); if (m) SC.trig.level = +(m.mean).toFixed(3); }
}
/* ---------- ST2201 DSB/SSB AM transmitter & ST2202 receiver ---------- */
S.st2201 = { aFreq: 1000, aAmp: 0.75, src: 'INT', mode: 'DSB', bal1: 1, bal2: 0.3, gain: 1, txo: 'SKT', spk: 'OFF' };
S.st2202 = { cable: false, rxin: 'SKT', tuned: 'INT', dial: 0.42, rf: 0.6, agc: 'IN', det: 'DIODE', bfo: 'OFF', bfoT: 0.5, r45: 0.3, vol: 0.5, out: 'SPK', station: true };
const F2 = 453e3;                                   // balanced-modulator carrier (panel: 455 kHz, measured about 453 kHz)
function txAudioComps() {
  const s = S.st2201, A = s.aAmp;
  if (s.src === 'EXT') return [{ f: 310, a: .42 * A, p: 0 }, { f: 313, a: .2 * A, p: 2 }, { f: 720, a: .3 * A, p: 1 }, { f: 724, a: .15 * A, p: 3 }, { f: 1150, a: .2 * A, p: 2 }, { f: 2300, a: .08 * A, p: .5 }];
  return [{ f: s.aFreq, a: A, p: -Math.PI / 2 }];
}
function txParts() {
  const s = S.st2201, au = txAudioComps();
  const C = 0.02 + 0.18 * s.bal1, Sx = 0.13;
  const dsb = [{ f: 1e6, a: C, p: 0 }];
  for (const k of au) { dsb.push({ f: 1e6 + k.f, a: Sx * k.a / 2, p: k.p }); dsb.push({ f: 1e6 - k.f, a: Sx * k.a / 2, p: -k.p }); }
  const L = 1.2 * (s.bal2 - 0.62) + 0.004;          // carrier leak: null near 62 %, never perfect
  const bm = [{ f: F2, a: L, p: 0 }];
  for (const k of au) { bm.push({ f: F2 + k.f, a: 0.5 * k.a / 2, p: k.p }); bm.push({ f: F2 - k.f, a: 0.5 * k.a / 2, p: -k.p }); }
  const Hc = f => 1 / Math.sqrt(1 + Math.pow((f - 455.5e3) / 1.0e3, 4));
  const cer = scaleComps(bm, Hc).map(k => ({ ...k, a: k.a * 1.6 }));
  const ssb = mixComps(cer, [{ f: 1e6, a: 1, p: 0 }], f => f > 1.3e6 ? 0.8 : 0.02).concat([{ f: 1e6, a: 0.004, p: 0 }]);
  const g = 1 + 5 * s.gain;
  const out = scaleComps(s.mode === 'DSB' ? dsb : ssb, g);
  const m = Sx * s.aAmp / C;
  return { au, dsb, bm, cer, ssb, out, m };
}
T.st2201 = {
  id: 'st2201', short: 'TX', img: 'st2201.webp', w: 1500, h: 700, power: { x: 102, y: 55 }, exps: [1, 3],
  name: { ar: 'ST2201 — مرسل DSB/SSB', en: 'ST2201 — DSB/SSB transmitter' },
  pt: {
    fm1: { x: 478, y: 118, n: 'fm→BM1', ar: 'الإشارة الصوتية fm الداخلة إلى المضمِّن المتوازن 1', en: 'audio fm into balanced modulator 1' },
    car1: { x: 1030, y: 362, n: '1MHz', ar: 'خرج مولّد الحامل 1 (1 MHz)', en: 'carrier generator 1 output (1 MHz)' },
    dsb: { x: 985, y: 113, n: 'DSB out', ar: 'خرج DSB (المضمِّن المتوازن ومرشح 1)', en: 'DSB output (BM & BPF 1)' },
    car2: { x: 622, y: 365, n: '455k', ar: 'خرج مولّد الحامل 2 (455 kHz)', en: 'carrier generator 2 output (455 kHz)' },
    fm2: { x: 410, y: 515, n: 'fm→BM', ar: 'الإشارة الصوتية fm الداخلة إلى المضمِّن المتوازن', en: 'audio fm into the balanced modulator' },
    bm: { x: 686, y: 548, n: 'DSB-SC', ar: 'خرج DSB-SC للمضمِّن المتوازن (455 kHz)', en: 'balanced modulator DSB-SC output (455 kHz)' },
    cer: { x: 902, y: 575, n: 'SSB 455k', ar: 'خرج المرشح الخزفي (SSB عند 455 kHz)', en: 'ceramic filter output (SSB at 455 kHz)' },
    ssb: { x: 1215, y: 545, n: 'SSB 1.455M', ar: 'خرج SSB عند 1.455 MHz (المضمِّن والمرشح 2)', en: 'SSB output 1.455 MHz (BM & BPF 2)' },
    amp: { x: 1205, y: 315, n: 'Out amp', ar: 'خرج مكبّر الإخراج', en: 'output amplifier' },
    txo: { x: 1310, y: 452, n: 'TX OUT', ar: 'مقبس خرج المرسل TX OUTPUT', en: 'TX OUTPUT socket' }
  },
  ctrls: [
    { k: 'aFreq', t: 'range', min: 300, max: 3400, step: 10, x: 205, y: 130, ar: 'تردد الصوت', en: 'Audio FREQUENCY', f: v => v + ' Hz' },
    { k: 'aAmp', t: 'range', min: 0, max: 1, step: .01, x: 310, y: 130, ar: 'سعة الصوت', en: 'Audio AMPLITUDE', f: v => (2 * v).toFixed(2) + ' Vp-p' },
    { k: 'src', t: 'sel', o: ['INT', 'EXT'], x: 262, y: 320, ar: 'مصدر الصوت (EXT = مايكروفون)', en: 'Audio input select (EXT = microphone)' },
    { k: 'mode', t: 'sel', o: ['DSB', 'SSB'], x: 1085, y: 258, ar: 'مفتاح MODE', en: 'MODE switch' },
    { k: 'bal1', t: 'range', min: 0, max: 1, step: .01, x: 530, y: 100, ar: 'BALANCE (المضمِّن 1) — يحدد m', en: 'BALANCE (BM 1) — sets m', f: v => (v * 100).toFixed(0) + '%' },
    { k: 'bal2', t: 'range', min: 0, max: 1, step: .005, x: 552, y: 492, ar: 'BALANCE (المضمِّن 455 kHz) — إخماد الحامل', en: 'BALANCE (455 kHz BM) — carrier null', f: v => (v * 100).toFixed(1) + '%' },
    { k: 'gain', t: 'range', min: 0, max: 1, step: .01, x: 1212, y: 215, ar: 'كسب مكبّر الإخراج GAIN', en: 'Output amplifier GAIN', f: v => (v * 100).toFixed(0) + '%' },
    { k: 'txo', t: 'sel', o: ['SKT', 'ANT'], x: 1335, y: 252, ar: 'خرج المرسل: مقبس / هوائي', en: 'TX output: socket / antenna' },
    { k: 'spk', t: 'sel', o: ['OFF', 'ON'], x: 222, y: 585, ar: 'السماعة', en: 'Speaker' }
  ],
  sig(id) {
    const P = txParts(), au = compSig(P.au, { tdiv: 2e-4 });
    switch (id) {
      case 'fm1': case 'fm2': return au;
      case 'car1': return compSig([{ f: 1e6, a: .05, p: 0 }], { tdiv: 5e-7 });
      case 'dsb': return compSig(P.dsb, { tdiv: 2e-4 });
      case 'car2': return compSig([{ f: F2, a: .2, p: 0 }], { tdiv: 1e-6 });
      case 'bm': return compSig(P.bm, { tdiv: 2e-4 });
      case 'cer': return compSig(P.cer, { tdiv: 2e-4 });
      case 'ssb': return compSig(P.ssb, { tdiv: 2e-4 });
      case 'amp': case 'txo': return compSig(P.out, { tdiv: 2e-4 });
    }
  },
  info() {
    const P = txParts();
    return S.st2201.mode === 'DSB' ? L(`معامل التضمين الحالي m ≈ ${P.m.toFixed(2)}`, `Present modulation index m ≈ ${P.m.toFixed(2)}`) : L('النمط SSB: الخرج تردد واحد ≈ ' + ((1e6 + F2 + S.st2201.aFreq) / 1e6).toFixed(4) + ' MHz', 'SSB mode: single tone at ≈ ' + ((1e6 + F2 + S.st2201.aFreq) / 1e6).toFixed(4) + ' MHz');
  },
  audio() { return S.st2201.spk === 'ON' ? compSig(txAudioComps()) : null; }
};

/* receiver */
function rxParts() {
  const r = S.st2202, P = txParts();
  const fLO = 980e3 + r.dial * 1080e3, fRF0 = fLO - 455e3;
  let inp = [];
  if (r.rxin === 'SKT' && r.cable && S.st2201.txo === 'SKT') inp = P.out.map(k => ({ ...k, a: k.a * 0.02 }));
  if (r.rxin === 'ANT') {
    if (S.st2201.txo === 'ANT') inp = P.out.map(k => ({ ...k, a: k.a * 0.01 }));
    if (r.station) inp = inp.concat([{ f: 1206e3, a: .004, p: 0 }, { f: 1206.4e3, a: .0012, p: 0 }, { f: 1205.6e3, a: .0012, p: 0 }]);
  }
  const Hrf = f => 1 / Math.sqrt(1 + Math.pow((f - fRF0) / (fRF0 / (r.tuned === 'INT' ? 25 : 6)), 2));
  let g = 0.6 + 9 * r.rf;
  const Hif = f => 1 / Math.sqrt(1 + Math.pow((f - 455e3) / 5e3, 4));
  let rfo = scaleComps(inp, f => Hrf(f) * g);
  let ifc = [];
  for (const k of rfo) { const fd = Math.abs(fLO - k.f); if (fd > 1e3) ifc.push({ f: fd, a: k.a * 0.5, p: fLO > k.f ? -k.p : k.p }); }   // includes the image (LO + 455 kHz)
  let if1 = scaleComps(ifc, f => Hif(f) * 12), if2 = scaleComps(if1, f => Hif(f) * 10);
  let agcK = 1;
  if (r.agc === 'IN') { const car = if2.reduce((m, k) => Math.max(m, Math.abs(k.a)), 0); if (car > 1.0) agcK = Math.pow(1.0 / car, 0.85); }   // real AGC: output still rises a little
  rfo = scaleComps(rfo, agcK); if1 = scaleComps(if1, agcK); if2 = scaleComps(if2, agcK); ifc = scaleComps(ifc, agcK);
  const fbfo = 455e3 + (r.bfoT - 0.5) * 6e3;
  return { fLO, fRF0, inp, rfo, ifc, if1, if2, fbfo };
}
function diodeDet(if2, RC) {                          // peak follower with RC discharge (ripple, diagonal clipping)
  const Tc = 1 / 455e3, dec = Math.exp(-Tc / RC);
  const env = t => { let re = 0, im = 0; for (const k of if2) { const ph = TAU * (k.f - 455e3) * t + k.p; re += k.a * Math.cos(ph); im += k.a * Math.sin(ph); } return 2.8 * Math.tanh(Math.hypot(re, im) / 2.8); };
  let c = null, cf = -1;
  const build = (tA, tB) => {
    const k0 = Math.floor((tA - 8 * RC) / Tc), k1 = Math.ceil(tB / Tc) + 1, n = k1 - k0 + 1;
    const v = new Float32Array(n); let prev = 0;
    for (let i = 0; i < n; i++) { const e = Math.max(0, env((k0 + i) * Tc) - 0.12); prev = Math.max(e, prev * dec); v[i] = prev; }
    return { k0, v };
  };
  const f = t => {
    if (!c || cf !== G.frame || t < c.k0 * Tc || t > (c.k0 + c.v.length - 1) * Tc) { c = build(Math.min(G.tA, t), Math.max(G.tB, t)); cf = G.frame; }
    const k = Math.floor(t / Tc), i = clamp(k - c.k0, 0, c.v.length - 1);
    return c.v[i] * Math.exp(-(t - k * Tc) / RC);
  };
  const smooth = t => {                                 // the detector output seen after the audio low-pass
    if (!c || cf !== G.frame) f(t);
    const x = t / Tc - c.k0, i = clamp(Math.floor(x), 0, c.v.length - 2), r = x - Math.floor(x);
    return (c.v[i] * (1 - r) + c.v[i + 1] * r) * (1 - 0.5 * Tc / RC);
  };
  return { out: sig(f, 455e3 * 6, { tdiv: 2e-4 }), smooth: sig(smooth, 8e3), env };
}
T.st2202 = {
  id: 'st2202', short: 'RX', img: 'st2202.webp', w: 1500, h: 735, power: { x: 131, y: 55 }, exps: [2, 3],
  name: { ar: 'ST2202 — مستقبل DSB/SSB', en: 'ST2202 — DSB/SSB receiver' },
  pt: {
    tp1: { x: 150, y: 160, n: 'TP1', ar: 'TP1 الهوائي', en: 'TP1 antenna' },
    rxin: { x: 140, y: 410, n: 'RX IN', ar: 'مقبس دخل المستقبل RECEIVER INPUT', en: 'RECEIVER INPUT socket' },
    tp2: { x: 237, y: 275, n: 'TP2', ar: 'TP2 دخل مكبّر RF', en: 'TP2 RF amplifier input' },
    tp3: { x: 330, y: 275, n: 'TP3', ar: 'TP3 خرج مكبّر RF', en: 'TP3 RF amplifier output' },
    tp4: { x: 420, y: 275, n: 'TP4', ar: 'TP4 دخل الخالط', en: 'TP4 mixer input' },
    tp5: { x: 518, y: 275, n: 'TP5', ar: 'TP5 خرج الخالط', en: 'TP5 mixer output' },
    tp6: { x: 608, y: 275, n: 'TP6', ar: 'TP6 خرج مكبّر IF 1', en: 'TP6 IF amplifier 1 output' },
    tp7: { x: 795, y: 275, n: 'TP7', ar: 'TP7 خرج مكبّر IF 2', en: 'TP7 IF amplifier 2 output' },
    tp8: { x: 1015, y: 185, n: 'TP8', ar: 'TP8 خرج كاشف الدايود', en: 'TP8 diode detector output' },
    tp9: { x: 1000, y: 470, n: 'TP9', ar: 'TP9 دخل كاشف الضرب (IF)', en: 'TP9 product detector input (IF)' },
    tp10: { x: 1070, y: 470, n: 'TP10', ar: 'TP10 خرج كاشف الضرب', en: 'TP10 product detector output' },
    tp11: { x: 730, y: 565, n: 'TP11', ar: 'TP11 خرج مذبذب النبض BFO', en: 'TP11 BFO output' },
    tp12: { x: 585, y: 568, n: 'TP12', ar: 'TP12 خرج المذبذب المحلي LO', en: 'TP12 local oscillator output' },
    tp14: { x: 1330, y: 205, n: 'TP14', ar: 'TP14 خرج مكبّر الصوت', en: 'TP14 audio amplifier output' },
    tp15: { x: 1335, y: 440, n: 'TP15', ar: 'TP15 إلى السماعة', en: 'TP15 to the speaker' }
  },
  ctrls: [
    { k: 'cable', t: 'chk', x: 140, y: 440, ar: 'سلك الربط من TX OUTPUT إلى RECEIVER INPUT', en: 'Link cable TX OUTPUT → RECEIVER INPUT' },
    { k: 'rxin', t: 'sel', o: ['SKT', 'ANT'], x: 140, y: 318, ar: 'اختيار دخل المستقبل RX INPUT', en: 'RX INPUT select' },
    { k: 'station', t: 'chk', x: 120, y: 120, ar: 'محطة بث محلية على 1206 kHz (مع الهوائي)', en: 'Local broadcast station at 1206 kHz (antenna)' },
    { k: 'tuned', t: 'sel', o: ['INT', 'EXT'], x: 275, y: 465, ar: 'الدائرة الرنينية TUNED CIRCUIT', en: 'TUNED CIRCUIT select' },
    { k: 'dial', t: 'range', min: 0, max: 1, step: .0005, x: 270, y: 605, ar: 'قرص التوليف TUNING', en: 'TUNING dial', f: v => 'LO ' + ((980 + v * 1080)).toFixed(1) + ' kHz' },
    { k: 'rf', t: 'range', min: 0, max: 1, step: .01, x: 280, y: 310, ar: 'كسب RF GAIN', en: 'RF GAIN', f: v => (v * 100).toFixed(0) + '%' },
    { k: 'agc', t: 'sel', o: ['IN', 'OUT'], x: 490, y: 85, ar: 'التحكم الآلي بالكسب AGC', en: 'AGC' },
    { k: 'det', t: 'sel', o: ['DIODE', 'PRODUCT'], x: 1125, y: 320, ar: 'اختيار الكاشف DETECTOR SELECT', en: 'DETECTOR SELECT' },
    { k: 'r45', t: 'range', min: 0, max: 1, step: .01, x: 985, y: 150, ar: 'المقاومة R45 (ثابت الزمن RC)', en: 'Preset R45 (RC time constant)', f: v => 'RC ≈ ' + Math.round(9.4 + v * 211) + ' µs' },
    { k: 'bfo', t: 'sel', o: ['OFF', 'ON'], x: 840, y: 550, ar: 'مذبذب النبض BFO', en: 'BFO' },
    { k: 'bfoT', t: 'range', min: 0, max: 1, step: .005, x: 770, y: 545, ar: 'ضبط تردد BFO', en: 'BFO frequency trim', f: v => (455 + (v - .5) * 6).toFixed(2) + ' kHz' },
    { k: 'vol', t: 'range', min: 0, max: 1, step: .01, x: 1232, y: 262, ar: 'مستوى الصوت VOLUME', en: 'VOLUME', f: v => (v * 100).toFixed(0) + '%' },
    { k: 'out', t: 'sel', o: ['SPK', 'HP'], x: 1335, y: 320, ar: 'اختيار الخرج (سماعة / رأس)', en: 'OUTPUT SELECT (speaker / headphone)' }
  ],
  sig(id) {
    const P = rxParts(), r = S.st2202;
    const lo = compSig([{ f: P.fLO, a: .5, p: 0 }], { tdiv: 5e-7 });
    switch (id) {
      case 'tp1': case 'rxin': case 'tp2': return sig(t => compSig(P.inp)(t) + 0.002 * noise(t, 1), Math.max(2e6, P.fLO), { tdiv: 2e-4 });
      case 'tp3': case 'tp4': return sig(t => compSig(P.rfo)(t) + 0.01 * noise(t, 2), 2.2e6, { tdiv: 2e-4 });
      case 'tp5': { const a = compSig(P.ifc), b = compSig(P.rfo); return sig(t => 0.25 * lo(t) * 2 + a(t) + 0.3 * b(t), 2.2e6, { tdiv: 2e-4 }); }
      case 'tp6': return compSig(P.if1, { tdiv: 2e-4 });
      case 'tp7': case 'tp9': { const c = compSig(P.if2); return sig(t => 2.8 * Math.tanh(c(t) / 2.8), c.fmax, { tdiv: 2e-4, comps: P.if2 }); }
      case 'tp12': return lo;
      case 'tp11': return r.bfo === 'ON' ? compSig([{ f: P.fbfo, a: .6, p: 0 }], { tdiv: 1e-6 }) : ZERO;
      case 'tp8': return diodeDet(P.if2, (9.4 + r.r45 * 211) * 1e-6).out;
      case 'tp10': return this.prod(P);
      case 'tp14': case 'tp15': { if (id === 'tp15' && r.out !== 'SPK') return ZERO; return this.audioOut(P); }
    }
  },
  prod(P) {
    if (S.st2202.bfo !== 'ON') return sig(t => 0.004 * noise(t, 4), 2e4);
    const c = mixComps(P.if2, [{ f: P.fbfo, a: 1.2, p: 0 }], f => f < 20e3 ? 1 / Math.sqrt(1 + Math.pow(f / 4e3, 4)) : 0);
    return compSig(c, { tdiv: 5e-4 });
  },
  audioOut(P) {
    const r = S.st2202, g = -3 * r.vol;
    let o;
    if (r.det === 'DIODE') { const d = diodeDet(P.if2, (9.4 + r.r45 * 211) * 1e-6); o = lpf(acCouple(d.smooth, 0.01), 4e3, 2, g); }
    else { const p = this.prod(P); o = sig(t => g * p(t), p.fmax); }
    return sig(t => 4.5 * Math.tanh(o(t) / 4.5), o.fmax, { tdiv: 5e-4 });
  },
  info() {
    const P = rxParts();
    return L(`LO = ${(P.fLO / 1e3).toFixed(1)} kHz → المحطة المستقبَلة RF = LO − 455 = ${(P.fRF0 / 1e3).toFixed(1)} kHz، والصورة ${((P.fLO + 455e3) / 1e3).toFixed(1)} kHz`,
      `LO = ${(P.fLO / 1e3).toFixed(1)} kHz → tuned RF = LO − 455 = ${(P.fRF0 / 1e3).toFixed(1)} kHz, image ${((P.fLO + 455e3) / 1e3).toFixed(1)} kHz`);
  },
  audio() {                                             // what you hear from the speaker (1.5 s)
    const P = rxParts(), r = S.st2202;
    if (r.det === 'DIODE') { const d = diodeDet(P.if2, (9.4 + r.r45 * 211) * 1e-6); return sig(t => d.env(t), 8e3); }
    return this.prod(P);
  }
};
/* ---------- ST2203 FM modulators and detectors (patch-cord panel TP1–TP78) ---------- */
S.st2203 = { aAmp: 0.0, aFreq: 1000, mod: 'VARACTOR', vc: 0.5, rc: 0.5, mix: 1, fsr: 'RATIO', pll: 0.46, lpg: 0.5, ng: false, ngA: 0.1, ngF: 2000 };
function fmAudio() { const s = S.st2203, A = 2.5 * s.aAmp; return sig(t => A * Math.sin(TAU * s.aFreq * t), s.aFreq, { sine: { A, f: s.aFreq }, tdiv: 2e-4, base: null }); }
function fmMod() {                                    // FM output of the mixer/amplifier (TP34)
  const s = S.st2203, inp = resolveIn('st2203', 'ain');
  const var_ = s.mod === 'VARACTOR';
  const fc = var_ ? 430e3 + 50e3 * s.vc : 453e3 + 7e3 * s.rc;
  const kf = var_ ? 3.2e3 * (1.3 - 0.6 * s.vc) : 1.3e3;   // Hz per volt (varactor sensitivity falls as fc rises)
  const sn = inp && inp.sine ? inp.sine : null;
  const dev = sn ? kf * sn.A : 0, fa = sn ? sn.f : 1000;
  const nz = s.ng && resolveIn('st2203', 'nin') === null ? s.ngA / 2 : 0;
  const A = 0.04 + 0.56 * s.mix;                        // TP34 about 1.2 Vp-p at full amplitude
  const am = t => 1 + (nz ? 1.6 * nz * Math.sin(TAU * s.ngF * t) : 0);
  const ph = t => TAU * fc * t - (dev ? dev / fa * Math.cos(TAU * fa * t) : 0);   // f(t) = fc + dev·sin, in phase with the audio
  const fn = sig(t => A * am(t) * Math.cos(ph(t)), fc + dev, { tdiv: 2e-4 });
  fn.fm = { fc, dev, fa, A, am, ph, d: t => dev * Math.sin(TAU * fa * t) };
  return fn;
}
function fmDet(kind) {
  const inSock = { quad: 'qin', det: 'din', fs: 'fsin', pll: 'pin', lim: 'lin' }[kind];
  const x = resolveIn('st2203', inSock);
  if (!x || !x.fm) return sig(t => 0.01 * noise(t, 7), 1e4);
  const F = x.fm, s = S.st2203, Ae = t => F.A * F.am(t);
  let base, rip = 0, rf = F.fc;
  const fi = t => F.fc + F.d(t), An = t => Ae(t) / 0.6;              // instantaneous frequency, normalised amplitude
  switch (kind) {
    case 'det': {                                                      // slope (detuned) detector: tank tuned to 465 kHz
      const fr = 465e3, B = 10e3;
      base = t => { const x = (fi(t) - fr) / B; return 0.9 * An(t) / Math.sqrt(1 + x * x); }; rip = .05; break;
    }
    case 'quad': base = t => { const x = clamp((fi(t) - 455e3) / 12e3, -1, 1); return 0.8 * (Math.pow(An(t), 0.5) * Math.sin(Math.PI * x / 2) + 0.03 * (An(t) - 1)); }; rip = .04; rf = 2 * F.fc; break;
    case 'fs': {
      const S2 = x => 2 * x / (1 + x * x);
      base = s.fsr === 'RATIO'
        ? (t => { const x = (fi(t) - 455e3) / 12e3; return 0.45 * Math.pow(An(t), 0.08) * S2(x) + 0.01 * (An(t) - 1); })
        : (t => { const x = (fi(t) - 455e3) / 12e3; return 0.9 * An(t) * (S2(x) + 0.06); });   // amplitude-sensitive, small imbalance
      rip = .03; break;
    }
    case 'pll': {
      const fp = 400e3 + 120e3 * s.pll, off = F.fc - fp;
      if (Math.abs(off) + Math.abs(F.dev) > 28e3 || F.A < 0.02) return sig(t => 0.6 * Math.sin(TAU * Math.abs(off) * t) + 0.05 * noise(t, 9), Math.abs(off) + 1, { tdiv: 1e-4 });
      base = t => (off + F.d(t)) / 12e3 + 0.01 * (An(t) - 1); rip = .02; break;
    }
    case 'lim': {
      const f = sig(t => 1.1 * Math.tanh(3.5 * Math.cos(F.ph(t))) * (1 + 0.04 * (F.am(t) - 1)), F.fc * 5, { tdiv: 2e-4 });
      f.fm = { ...F, A: 0.6, am: t => 1 + 0.04 * (F.am(t) - 1) }; return f;
    }
  }
  const out = sig(t => base(t) + rip * Ae(t) * Math.cos(TAU * rf * t), rf, { tdiv: 2e-4 });
  out.base = sig(base, 8e3);
  return out;
}
T.st2203 = {
  id: 'st2203', short: 'FM', img: 'st2203.webp', w: 1800, h: 1350, exps: [4], power: { x: 1592, y: 47 },
  name: { ar: 'ST2203 — تضمين وكشف FM', en: 'ST2203 — FM modulation & detection' },
  pt: {
    aout: { x: 109, y: 306, k: 'out', n: 'Audio out', ar: 'مقبس خرج مذبذب الصوت', en: 'audio oscillator output socket' },
    tp1: { x: 180, y: 307, n: 'TP1', ar: 'TP1 خرج مذبذب الصوت', en: 'TP1 audio oscillator output' },
    nin: { x: 109, y: 407, k: 'in', n: 'Noise in', ar: 'مقبس دخل الضوضاء NOISE INPUT', en: 'NOISE INPUT socket' },
    tp5: { x: 154, y: 431, n: 'TP5', ar: 'TP5 دخل الضوضاء', en: 'TP5 noise input' },
    ain: { x: 96, y: 825, k: 'in', n: 'Audio in', ar: 'مقبس دخل الصوت للمضمِّنات AUDIO INPUT', en: 'modulator AUDIO INPUT socket' },
    tp6: { x: 161, y: 585, n: 'TP6', ar: 'TP6 الصوت الداخل للمضمِّن الرادي', en: 'TP6 audio into the reactance modulator' },
    tp14: { x: 143, y: 1010, n: 'TP14', ar: 'TP14 الصوت الداخل لمضمِّن الفاراكتور', en: 'TP14 audio into the varactor modulator' },
    tp13: { x: 467, y: 538, n: 'TP13', ar: 'TP13 خرج المضمِّن الرادي', en: 'TP13 reactance modulator output' },
    tp24: { x: 467, y: 1054, n: 'TP24', ar: 'TP24 الدائرة الرنينية للفاراكتور (لا تحمّلها)', en: 'TP24 varactor tank (do not load)' },
    tp34: { x: 846, y: 729, n: 'TP34', ar: 'TP34 خرج FM', en: 'TP34 FM output' },
    fmo: { x: 846, y: 824, k: 'out', n: 'FM out', ar: 'مقبس خرج FM', en: 'FM OUTPUT socket' },
    qin: { x: 964, y: 302, k: 'in', n: 'Quad in', ar: 'دخل كاشف التربيع', en: 'quadrature detector input' },
    tp41: { x: 964, y: 180, n: 'TP41', ar: 'TP41 دخل كاشف التربيع', en: 'TP41 quadrature detector input' },
    qout: { x: 1324, y: 306, k: 'out', n: 'Quad out', ar: 'خرج كاشف التربيع', en: 'quadrature detector output' },
    tp46: { x: 1322, y: 208, n: 'TP46', ar: 'TP46 خرج كاشف التربيع', en: 'TP46 quadrature detector output' },
    din: { x: 1385, y: 306, k: 'in', n: 'Detuned in', ar: 'دخل كاشف الرنين المنزاح', en: 'detuned resonant detector input' },
    tp35: { x: 1384, y: 214, n: 'TP35', ar: 'TP35 دخل الكاشف المنزاح', en: 'TP35 detuned detector input' },
    dout: { x: 1719, y: 307, k: 'out', n: 'Detuned out', ar: 'خرج الكاشف المنزاح', en: 'detuned detector output' },
    tp40: { x: 1721, y: 202, n: 'TP40', ar: 'TP40 خرج الكاشف المنزاح', en: 'TP40 detuned detector output' },
    fsin: { x: 968, y: 620, k: 'in', n: 'FS/Ratio in', ar: 'دخل كاشف فوستر-سيلي/النسبة', en: 'Foster–Seeley/ratio input' },
    tp47: { x: 968, y: 450, n: 'TP47', ar: 'TP47 دخل فوستر-سيلي/النسبة', en: 'TP47 Foster–Seeley/ratio input' },
    fso: { x: 1328, y: 520, k: 'out', n: 'FS out', ar: 'خرج فوستر-سيلي', en: 'Foster–Seeley output' },
    tp52: { x: 1328, y: 450, n: 'TP52', ar: 'TP52 خرج فوستر-سيلي', en: 'TP52 Foster–Seeley output' },
    rto: { x: 1335, y: 726, k: 'out', n: 'Ratio out', ar: 'خرج كاشف النسبة', en: 'ratio detector output' },
    tp53: { x: 1334, y: 641, n: 'TP53', ar: 'TP53 خرج كاشف النسبة', en: 'TP53 ratio detector output' },
    pin: { x: 1378, y: 572, k: 'in', n: 'PLL in', ar: 'دخل كاشف PLL', en: 'PLL detector input' },
    tp54: { x: 1401, y: 448, n: 'TP54', ar: 'TP54 دخل PLL', en: 'TP54 PLL input' },
    pout: { x: 1721, y: 556, k: 'out', n: 'PLL out', ar: 'خرج PLL', en: 'PLL output' },
    tp60: { x: 1727, y: 459, n: 'TP60', ar: 'TP60 خرج PLL', en: 'TP60 PLL output' },
    lin: { x: 974, y: 1018, k: 'in', n: 'Lim in', ar: 'دخل المحدِّد', en: 'limiter input' },
    tp61: { x: 970, y: 855, n: 'TP61', ar: 'TP61 دخل المحدِّد', en: 'TP61 limiter input' },
    lout: { x: 1340, y: 1012, k: 'out', n: 'Lim out', ar: 'خرج المحدِّد', en: 'limiter output' },
    tp68: { x: 1336, y: 853, n: 'TP68', ar: 'TP68 خرج المحدِّد', en: 'TP68 limiter output' },
    fin: { x: 1404, y: 1012, k: 'in', n: 'LPF in', ar: 'دخل المرشح/المكبّر', en: 'LPF/amplifier input' },
    tp69: { x: 1401, y: 853, n: 'TP69', ar: 'TP69 دخل المرشح', en: 'TP69 LPF input' },
    fout: { x: 1771, y: 1005, k: 'out', n: 'LPF out', ar: 'خرج المرشح/المكبّر', en: 'LPF/amplifier output' },
    tp73: { x: 1768, y: 855, n: 'TP73', ar: 'TP73 الصوت المستعاد', en: 'TP73 recovered audio' },
    vin: { x: 576, y: 1217, k: 'in', n: 'VCO in', ar: 'دخل VCO', en: 'VCO modulator input' },
    vout: { x: 739, y: 1217, k: 'out', n: 'VCO out', ar: 'خرج VCO', en: 'VCO modulator output' }
  },
  ctrls: [
    { k: 'aAmp', t: 'range', min: 0, max: 1, step: .01, x: 253, y: 225, ar: 'سعة مذبذب الصوت', en: 'Audio AMPLITUDE', f: v => (5 * v).toFixed(2) + ' Vp-p' },
    { k: 'aFreq', t: 'range', min: 300, max: 3400, step: 10, x: 529, y: 214, ar: 'تردد مذبذب الصوت', en: 'Audio FREQUENCY', f: v => v + ' Hz' },
    { k: 'mod', t: 'sel', o: ['VARACTOR', 'REACTANCE'], x: 490, y: 812, ar: 'مفتاح المضمِّن', en: 'Modulator switch' },
    { k: 'vc', t: 'range', min: 0, max: 1, step: .005, x: 360, y: 1153, ar: 'تردد الحامل — الفاراكتور', en: 'Varactor CARRIER FREQUENCY', f: v => (430 + 50 * v).toFixed(1) + ' kHz' },
    { k: 'rc', t: 'range', min: 0, max: 1, step: .005, x: 264, y: 692, ar: 'تردد الحامل — الرادي', en: 'Reactance CARRIER FREQUENCY', f: v => (453 + 7 * v).toFixed(2) + ' kHz' },
    { k: 'mix', t: 'range', min: 0, max: 1, step: .01, x: 739, y: 945, ar: 'سعة الخالط/المكبّر', en: 'Mixer/amplifier AMPLITUDE', f: v => (2 * (0.04 + 0.56 * v)).toFixed(2) + ' Vp-p' },
    { k: 'fsr', t: 'sel', o: ['RATIO', 'FOSTER-SEELEY'], x: 1148, y: 709, ar: 'مفتاح فوستر-سيلي/النسبة', en: 'Foster–Seeley/ratio switch' },
    { k: 'pll', t: 'range', min: 0, max: 1, step: .005, x: 1676, y: 675, ar: 'ضبط تردد PLL', en: 'PLL FREQUENCY ADJUST', f: v => (400 + 120 * v).toFixed(1) + ' kHz' },
    { k: 'lpg', t: 'range', min: 0, max: 1, step: .01, x: 1598, y: 1142, ar: 'كسب المرشح/المكبّر GAIN', en: 'LPF/amplifier GAIN', f: v => '×' + (8 * v).toFixed(1) },
    { k: 'ng', t: 'chk', x: 68, y: 461, ar: 'مولّد الدوال الخارجي موصول إلى NOISE INPUT', en: 'External function generator on NOISE INPUT' },
    { k: 'ngA', t: 'range', min: 0, max: .5, step: .01, x: 68, y: 501, ar: 'سعة المولّد الخارجي', en: 'Generator level', f: v => (v * 1000).toFixed(0) + ' mVp-p' }
  ],
  sig(id) {
    const s = S.st2203, au = fmAudio(), get = sock => resolveIn('st2203', sock) || ZERO;
    switch (id) {
      case 'aout': case 'tp1': return au;
      case 'tp5': case 'nin': return s.ng ? sig(t => s.ngA / 2 * Math.sin(TAU * s.ngF * t), s.ngF) : ZERO;
      case 'ain': return get('ain');
      case 'tp6': return s.mod === 'REACTANCE' ? get('ain') : ZERO;
      case 'tp14': return s.mod === 'VARACTOR' ? get('ain') : ZERO;
      case 'tp34': case 'fmo': return fmMod();
      case 'tp13': { const f = fmMod(); return s.mod === 'REACTANCE' ? sig(t => .5 * f(t), f.fmax, { tdiv: f.tdiv }) : ZERO; }
      case 'tp24': { const f = fmMod(); return s.mod === 'VARACTOR' ? sig(t => .35 * f(t), f.fmax, { tdiv: f.tdiv }) : ZERO; }
      case 'qin': case 'tp41': return get('qin');
      case 'din': case 'tp35': return get('din');
      case 'fsin': case 'tp47': return get('fsin');
      case 'pin': case 'tp54': return get('pin');
      case 'lin': case 'tp61': return get('lin');
      case 'fin': case 'tp69': return get('fin');
      case 'vin': return get('vin');
      case 'qout': case 'tp46': return fmDet('quad');
      case 'dout': case 'tp40': return fmDet('det');
      case 'fso': case 'tp52': return s.fsr === 'FOSTER-SEELEY' ? fmDet('fs') : ZERO;
      case 'rto': case 'tp53': return s.fsr === 'RATIO' ? fmDet('fs') : ZERO;
      case 'pout': case 'tp60': return fmDet('pll');
      case 'lout': case 'tp68': return fmDet('lim');
      case 'fout': case 'tp73': {
        const x = resolveIn('st2203', 'fin'); if (!x) return ZERO;
        return lpf(acCouple(x.base || x, 0.02), 4.5e3, 2, 8 * s.lpg);
      }
      case 'vout': {
        const x = resolveIn('st2203', 'vin'), sn = x && x.sine, f0 = 12e3, kv = 1.6e3;
        const dev = sn ? kv * sn.A : 0, fa = sn ? sn.f : 1;
        return sig(t => 2.5 * Math.sign(Math.sin(TAU * f0 * t - (dev ? dev / fa * Math.cos(TAU * fa * t) : 0))), 2e5, { tdiv: 1e-4 });
      }
    }
  },
  info() {
    const f = fmMod().fm;
    return L(`الحامل fc ≈ ${(f.fc / 1e3).toFixed(2)} kHz، الانحراف Δf ≈ ${(f.dev / 1e3).toFixed(2)} kHz، β ≈ ${(f.dev / f.fa).toFixed(2)}${resolveIn('st2203', 'ain') ? '' : ' — مقبس AUDIO INPUT غير موصول'}`,
      `Carrier fc ≈ ${(f.fc / 1e3).toFixed(2)} kHz, deviation Δf ≈ ${(f.dev / 1e3).toFixed(2)} kHz, β ≈ ${(f.dev / f.fa).toFixed(2)}${resolveIn('st2203', 'ain') ? '' : ' — AUDIO INPUT not connected'}`);
  },
  audio() { const x = resolveIn('st2203', 'fin'); return x ? this.sig('tp73') : null; }
};
/* ---------- ST2110 PAM / PPM / PWM ---------- */
S.st2110 = { sw1: '1k', sinA: 0.5, dc: 0.4, acg: 0.3, mic: false };
function pulseSrc(fs) { const w = 0.25 / fs; return sig(t => (((t * fs) % 1) + 1) % 1 < 0.25 ? 5 : 0, fs * 40, { pulse: { fs, w }, tdiv: 0.5 / fs }); }
function p10Sig(id) {
  const s = S.st2110, fa = s.sw1 === '1k' ? 1000 : 2000;
  switch (id) {
    case 'p8': return pulseSrc(8e3); case 'p16': return pulseSrc(16e3); case 'p32': return pulseSrc(32e3); case 'p64': return pulseSrc(64e3);
    case 'sq1': case 'sq2': case 'tp16': return sig(t => (((t * fa) % 1) < .5 ? 2.5 : -2.5), fa * 40, { pulse: { fs: fa, w: .5 / fa }, tdiv: 2e-4 });
    case 'sin1': case 'sin2': case 'tp15': { const A = 4 * s.sinA; return sig(t => A * Math.sin(TAU * fa * t), fa, { sine: { A, f: fa }, tdiv: 2e-4 }); }
    case 'dc1': case 'dc2': { const v = 4 * s.dc; return sig(() => v, 1, { dcv: v }); }
    case 'mic': return s.mic ? sig(t => .8 * (Math.sin(TAU * 310 * t) * (.6 + .4 * Math.sin(TAU * 3 * t)) + .5 * Math.sin(TAU * 720 * t + 1) + .25 * Math.sin(TAU * 1250 * t)), 1500, { tdiv: 2e-3 }) : sig(t => .01 * noise(t, 3), 5e3);
  }
  return null;
}
function inOf(sock) { return resolveIn('st2110', sock); }
function pamOut(kind) {
  const P = inOf('pamP'), M = inOf('pamM');
  if (!P || !P.pulse || !M) return ZERO;
  const { fs, w } = P.pulse, T0 = 1 / fs;
  const ph = t => { const x = t * fs; return x - Math.floor(x); };
  const gate = t => ph(t) * T0 < w;
  const held = t => M(Math.floor(t * fs) / fs);
  const fm = Math.max(fs * 40, M.fmax);
  if (kind === 'nat') return sig(t => gate(t) ? M(t) : 0, fm, { tdiv: 2e-4 });
  if (kind === 'sh') return sig(t => held(t), fm, { tdiv: 2e-4 });
  return sig(t => gate(t) ? held(t) : 0, fm, { tdiv: 2e-4 });
}
function ppmOut() {
  const M = inOf('ppmM'); const fs = 8e3, T0 = 1 / fs, w = 6e-6;
  if (!M) return sig(t => 0, 1);
  return sig(t => {
    const n = Math.floor(t * fs), d = clamp(0.40 + 0.08 * M(n * T0), 0.05, 0.9) * T0, x = t - n * T0;   // 50 µs at 0 V, 10 µs/V
    return x >= d && x < d + w ? 5 : 0;
  }, 1.2e6, { tdiv: 5e-4 });
}
function pwmOut() {
  const P = inOf('pwmP'), M = inOf('pwmM');
  if (!P || !P.pulse) return ZERO;
  const fs = P.pulse.fs, T0 = 1 / fs;
  return sig(t => {
    const n = Math.floor(t * fs), m = M ? M(n * T0) : 0, d = clamp(0.5 + 0.09 * m, 0.04, 0.96) * T0;
    return t - n * T0 < d ? 5 : 0;
  }, fs * 60, { tdiv: 1e-4 });
}
T.st2110 = {
  id: 'st2110', short: 'PULSE', img: 'st2110.webp', w: 2019, h: 1534, exps: [5], power: { x: 125, y: 111 },
  name: { ar: 'ST2110 — PAM و PPM و PWM', en: 'ST2110 — PAM, PPM and PWM' },
  pt: {
    p8: { x: 176, y: 293, k: 'out', n: '8 kHz', ar: 'نبضات 8 kHz', en: '8 kHz pulses' }, p16: { x: 285, y: 293, k: 'out', n: '16 kHz', ar: 'نبضات 16 kHz', en: '16 kHz pulses' },
    p32: { x: 176, y: 376, k: 'out', n: '32 kHz', ar: 'نبضات 32 kHz', en: '32 kHz pulses' }, p64: { x: 285, y: 376, k: 'out', n: '64 kHz', ar: 'نبضات 64 kHz', en: '64 kHz pulses' },
    tp16: { x: 170, y: 593, n: 'TP16', ar: 'TP16 الموجة المربعة', en: 'TP16 square wave' },
    sq1: { x: 285, y: 597, k: 'out', n: 'Square', ar: 'خرج الموجة المربعة', en: 'square-wave output' }, sq2: { x: 285, y: 713, k: 'out', n: 'Square', ar: 'خرج الموجة المربعة', en: 'square-wave output' },
    tp15: { x: 170, y: 856, n: 'TP15', ar: 'TP15 الموجة الجيبية', en: 'TP15 sine wave' },
    sin1: { x: 285, y: 859, k: 'out', n: 'Sine', ar: 'خرج الموجة الجيبية', en: 'sine-wave output' }, sin2: { x: 285, y: 978, k: 'out', n: 'Sine', ar: 'خرج الموجة الجيبية', en: 'sine-wave output' },
    pamP: { x: 439, y: 449, k: 'in', n: 'PAM pulse in', ar: 'دخل النبضات PAM', en: 'PAM pulse input' }, pamM: { x: 439, y: 624, k: 'in', n: 'PAM mod in', ar: 'دخل إشارة التضمين PAM', en: 'PAM modulation input' },
    tp1: { x: 481, y: 388, n: 'TP1', ar: 'TP1 نبضات المعاينة', en: 'TP1 sampling pulses' }, tp2: { x: 481, y: 563, n: 'TP2', ar: 'TP2 إشارة التضمين', en: 'TP2 modulating signal' },
    tp3: { x: 740, y: 275, n: 'TP3', ar: 'TP3 خرج المعاينة الطبيعية', en: 'TP3 natural sample output' }, pamS: { x: 790, y: 338, k: 'out', n: 'Sample out', ar: 'مقبس خرج المعاينة', en: 'sample output socket' },
    tp4: { x: 740, y: 475, n: 'TP4', ar: 'TP4 خرج المعاينة والإمساك', en: 'TP4 sample & hold output' }, pamH: { x: 790, y: 535, k: 'out', n: 'S&H out', ar: 'مقبس خرج المعاينة والإمساك', en: 'sample & hold socket' },
    tp5: { x: 743, y: 688, n: 'TP5', ar: 'TP5 خرج القمة المسطحة', en: 'TP5 flat-top output' }, pamF: { x: 790, y: 745, k: 'out', n: 'Flat out', ar: 'مقبس خرج القمة المسطحة', en: 'flat-top socket' },
    ppmM: { x: 926, y: 400, k: 'in', n: 'PPM in', ar: 'دخل إشارة PPM', en: 'PPM modulation input' }, tp6: { x: 925, y: 279, n: 'TP6', ar: 'TP6 دخل PPM', en: 'TP6 PPM input' },
    tp7: { x: 1165, y: 278, n: 'TP7', ar: 'TP7 خرج PPM', en: 'TP7 PPM output' }, ppmO: { x: 1165, y: 400, k: 'out', n: 'PPM out', ar: 'مقبس خرج PPM', en: 'PPM output socket' },
    pwmP: { x: 1287, y: 286, k: 'in', n: 'PWM pulse in', ar: 'دخل النبضات PWM', en: 'PWM pulse input' }, pwmM: { x: 1287, y: 458, k: 'in', n: 'PWM mod in', ar: 'دخل إشارة PWM', en: 'PWM modulation input' },
    tp8: { x: 1338, y: 276, n: 'TP8', ar: 'TP8 نبضات PWM', en: 'TP8 PWM pulse input' }, tp9: { x: 1339, y: 450, n: 'TP9', ar: 'TP9 إشارة PWM', en: 'TP9 PWM modulating signal' },
    tp10: { x: 1485, y: 307, n: 'TP10', ar: 'TP10 خرج PWM', en: 'TP10 PWM output' }, pwmO: { x: 1525, y: 370, k: 'out', n: 'PWM out', ar: 'مقبس خرج PWM', en: 'PWM output socket' },
    lpfI: { x: 1640, y: 369, k: 'in', n: 'LPF in', ar: 'دخل المرشح', en: 'LPF input' }, tp11: { x: 1690, y: 307, n: 'TP11', ar: 'TP11 دخل المرشح', en: 'TP11 LPF input' },
    tp12: { x: 1846, y: 307, n: 'TP12', ar: 'TP12 خرج المرشح', en: 'TP12 LPF output' }, lpfO: { x: 1881, y: 369, k: 'out', n: 'LPF out', ar: 'خرج المرشح', en: 'LPF output' },
    acI: { x: 1640, y: 764, k: 'in', n: 'AC amp in', ar: 'دخل المكبّر AC', en: 'AC amplifier input' }, tp13: { x: 1699, y: 709, n: 'TP13', ar: 'TP13 دخل المكبّر', en: 'TP13 amplifier input' },
    tp14: { x: 1850, y: 709, n: 'TP14', ar: 'TP14 خرج المكبّر', en: 'TP14 amplifier output' }, acO: { x: 1881, y: 764, k: 'out', n: 'AC amp out', ar: 'خرج المكبّر AC', en: 'AC amplifier output' },
    dc1: { x: 681, y: 1175, k: 'out', n: 'DC out', ar: 'خرج DC', en: 'DC output' }, dc2: { x: 800, y: 1175, k: 'out', n: 'DC out', ar: 'خرج DC', en: 'DC output' },
    mic: { x: 1167, y: 1175, k: 'out', n: 'Audio in out', ar: 'خرج مكبّر المايكروفون', en: 'microphone amplifier output' },
    spk: { x: 1293, y: 1175, k: 'in', n: 'Audio out in', ar: 'دخل مكبّر السماعة', en: 'audio output (headphone) input' }
  },
  ctrls: [
    { k: 'sw1', t: 'sel', o: ['1k', '2k'], x: 174, y: 712, ar: 'المفتاح SW1 (تردد الدالة)', en: 'SW1 (function frequency)' },
    { k: 'sinA', t: 'range', min: 0, max: 1, step: .01, x: 153, y: 975, ar: 'سعة الموجة الجيبية', en: 'Sine AMPLITUDE', f: v => (8 * v).toFixed(2) + ' Vp-p' },
    { k: 'dc', t: 'range', min: 0, max: 1, step: .01, x: 506, y: 1178, ar: 'مستوى DC', en: 'DC level', f: v => (4 * v).toFixed(2) + ' V' },
    { k: 'acg', t: 'range', min: 0, max: 1, step: .01, x: 1654, y: 611, ar: 'كسب المكبّر AC', en: 'AC amplifier GAIN', f: v => '×' + (1 + 9 * v).toFixed(1) },
    { k: 'mic', t: 'chk', x: 923, y: 1178, ar: 'تكلّم في المايكروفون', en: 'Speak into the microphone' }
  ],
  sig(id) {
    const s = S.st2110, src = p10Sig(id); if (src) return src;
    const g = k => inOf(k) || ZERO;
    switch (id) {
      case 'tp1': return g('pamP'); case 'tp2': return g('pamM');
      case 'tp3': case 'pamS': return pamOut('nat');
      case 'tp4': case 'pamH': return pamOut('sh');
      case 'tp5': case 'pamF': return pamOut('flat');
      case 'tp6': case 'ppmM': return g('ppmM');
      case 'tp7': case 'ppmO': return ppmOut();
      case 'tp8': case 'pwmP': return g('pwmP'); case 'tp9': case 'pwmM': return g('pwmM');
      case 'tp10': case 'pwmO': return pwmOut();
      case 'tp11': case 'lpfI': return g('lpfI');
      case 'tp12': case 'lpfO': { const x = inOf('lpfI'); if (!x) return ZERO; const y = lpf(x, 3.4e3, 4, 1.4); return sig(t => clamp(y(t), -10.5, 10.5), y.fmax, { tdiv: 2e-4 }); }
      case 'tp13': case 'acI': return g('acI');
      case 'tp14': case 'acO': { const x = inOf('acI'); if (!x) return ZERO; const y = lpf(x, 2e4, 2, 1 + 9 * s.acg, 8); return sig(t => clamp(y(t), -10.5, 10.5), y.fmax, { tdiv: 2e-4 }); }
      case 'spk': return g('spk');
    }
  },
  info() { return L('النبضات: عرضها ربع الدورة، سعتها 5 V. مرشح الاستعادة: باترورث من الرتبة الرابعة، قطع 3.4 kHz.', 'Pulses: quarter-period wide, 5 V high. Reconstruction filter: 4th-order Butterworth, 3.4 kHz.'); },
  audio() { const x = inOf('spk'); return x || null; }
};
/* ---------- ST2803 Delta / Adaptive Delta / Sigma-Delta ---------- */
S.st2803 = { tech: 'DM', mode: 'INT', type: 'Sine', freq: 500, fs: 64e3, step: 1, chan: 'None', att: '7.7', amp: 'ON', nl: 1 };
const DMSTEP = [0.08, 0.16, 0.32];
function dmGen() {
  const s = S.st2803, f = s.freq, A = 1.0;
  const w = {
    Sine: t => A * Math.sin(TAU * f * t),
    Square: t => ((t * f) % 1) < .5 ? A * .8 : -A * .8,
    Triangular: t => { const x = (t * f) % 1; return A * (x < .5 ? 4 * x - 1 : 3 - 4 * x); },
    'Arbitrary 1': t => A * (.65 * Math.sin(TAU * f * t) + .35 * Math.sin(3 * TAU * f * t)),
    'Arbitrary 2': t => A * (((t * f) % 1) * 2 - 1)
  }[s.type];
  return sig(w, f * 30, { tdiv: 0.25 / f });
}
/* run the selected modulators clock by clock over the evaluation window */
function dmSim() {
  const s = S.st2803, fs = s.fs, Tc = 1 / fs, g = dmGen(), D = DMSTEP[s.step];
  let c = null, cf = -1;
  const build = (tA, tB) => {
    const k0 = Math.floor(tA * fs) - 400, k1 = Math.ceil(tB * fs) + 2, n = k1 - k0;
    const A = { smp: new Float32Array(n), dm: new Float32Array(n), dmb: new Uint8Array(n), adm: new Float32Array(n), admb: new Uint8Array(n), admst: new Float32Array(n),
      s1: new Float32Array(n), i1: new Float32Array(n), b1: new Uint8Array(n), s2: new Float32Array(n), i2: new Float32Array(n), i2b: new Float32Array(n), b2: new Uint8Array(n),
      rx: new Float32Array(n), rxb: new Uint8Array(n) };
    let x = 0, xa = 0, st = D, lastb = -1, run = 0, i1 = 0, y1 = 0, a1 = 0, a2 = 0, y2 = 0, rxi = 0;
    for (let i = 0; i < n; i++) {
      const t = (k0 + i) * Tc, m = g(t);
      A.smp[i] = m;
      const b = m >= x ? 1 : 0; x = 0.995 * x + (b ? D : -D); x = clamp(x, -2, 2); A.dm[i] = x; A.dmb[i] = b;
      const ba = m >= xa ? 1 : 0;
      if (ba === lastb) { run++; st = Math.min(st * 1.5, D * 8); } else { run = 0; st = Math.max(st / 1.5, D); }
      lastb = ba; xa = 0.995 * xa + (ba ? st : -st); xa = clamp(xa, -2, 2); A.adm[i] = xa; A.admb[i] = ba; A.admst[i] = st;
      const e1 = 0.8 * m - y1; i1 += e1 * 0.5; y1 = i1 >= 0 ? 1 : -1; A.s1[i] = e1; A.i1[i] = i1; A.b1[i] = y1 > 0 ? 1 : 0;
      const e2 = 0.8 * m - y2; a1 += e2 * 0.5; a2 += (a1 - y2) * 0.5; y2 = a2 >= 0 ? 1 : -1; A.s2[i] = e2; A.i2[i] = a1; A.i2b[i] = a2; A.b2[i] = y2 > 0 ? 1 : 0;
      // bit stream actually sent through the channel
      const bits = s.tech === 'DM' ? b : s.tech === 'ADM' ? ba : s.tech === 'SD1' ? A.b1[i] : A.b2[i];
      A.rxb[i] = bits;
    }
    return { k0, n, A };
  };
  const get = (key, t) => {
    if (!c || cf !== G.frame || t < c.k0 * Tc || t > (c.k0 + c.n - 1) * Tc) { c = build(Math.min(G.tA, t), Math.max(G.tB, t)); cf = G.frame; }
    return c.A[key][clamp(Math.floor(t * fs) - c.k0, 0, c.n - 1)];
  };
  return { get, g, fs, D };
}
function chanSig(bitFn, fs) {                         // the channel between modulator and demodulator
  const s = S.st2803, b = t => bitFn(t) ? 2.5 : -2.5;
  if (s.chan === 'Attenuator') { const k = s.att === '7.7' ? 0.41 : 0.25; return sig(t => k * b(t) * (s.amp === 'ON' ? 2.2 : 1), fs * 30); }
  if (s.chan === 'LPF') return lpf(sig(b, fs * 30), fs * 0.6, 2, 1);
  if (s.chan === 'Noise') { const nA = [0, .5, 1.1, 1.6][s.nl]; return sig(t => { const u = Math.floor(t * fs * 7) / (fs * 7); return b(t) + nA * (noise(u, 11) + noise(u, 12) + noise(u, 13)) / 1.73; }, fs * 40); }
  return sig(b, fs * 30);
}
T.st2803 = {
  id: 'st2803', short: 'DM', img: 'st2803.webp', w: 1800, h: 1282, power: { x: 92, y: 30 }, exps: [6],
  name: { ar: 'ST2803 — دلتا ودلتا المتكيّف وسيجما-دلتا', en: 'ST2803 — Delta, adaptive delta, sigma–delta' },
  pt: {
    tp1: { x: 333, y: 230, n: 'TP1', ar: 'TP1 خرج مولّد الإشارة', en: 'TP1 signal generator output' },
    tp2: { x: 411, y: 85, n: 'TP2', ar: 'TP2 دخل مضمِّن دلتا', en: 'TP2 delta modulator input' },
    tp3: { x: 483, y: 188, n: 'TP3', ar: 'TP3 ساعة المعاينة', en: 'TP3 sampling clock' },
    tp4: { x: 545, y: 85, n: 'TP4', ar: 'TP4 الإشارة المعاينة', en: 'TP4 sampled signal' },
    tp5: { x: 667, y: 158, n: 'TP5', ar: 'TP5 خرج المكامل (السلّم)', en: 'TP5 integrator output (staircase)' },
    tp6: { x: 1071, y: 105, n: 'TP6', ar: 'TP6 سلسلة بتات DM', en: 'TP6 DM bit stream' },
    tp7: { x: 1171, y: 162, n: 'TP7', ar: 'TP7 دخل القناة', en: 'TP7 channel input' },
    tp8: { x: 1275, y: 293, n: 'TP8', ar: 'TP8 خرج المخفِّف', en: 'TP8 attenuator output' },
    tp9: { x: 1370, y: 448, n: 'TP9', ar: 'TP9 خرج المكبّر', en: 'TP9 amplifier output' },
    tp10: { x: 1197, y: 612, n: 'TP10', ar: 'TP10 دخل مرشح القناة', en: 'TP10 channel LPF input' },
    tp11: { x: 1388, y: 608, n: 'TP11', ar: 'TP11 خرج مرشح القناة', en: 'TP11 channel LPF output' },
    tp14: { x: 1388, y: 727, n: 'TP14', ar: 'TP14 القناة مع الضوضاء', en: 'TP14 noisy channel' },
    tp15: { x: 1213, y: 1135, n: 'TP15', ar: 'TP15 دخل استعادة الساعة', en: 'TP15 CDR input' },
    tp16: { x: 1405, y: 1130, n: 'TP16', ar: 'TP16 الساعة المستعادة', en: 'TP16 recovered clock' },
    tp17: { x: 1452, y: 146, n: 'TP17', ar: 'TP17 دخل مكامل المستقبل', en: 'TP17 receiver integrator input' },
    tp18: { x: 1636, y: 146, n: 'TP18', ar: 'TP18 خرج مكامل المستقبل', en: 'TP18 receiver integrator output' },
    tp19: { x: 412, y: 340, n: 'TP19', ar: 'TP19 دخل ADM', en: 'TP19 ADM input' },
    tp22: { x: 590, y: 440, n: 'TP22', ar: 'TP22 المجمِّع (السلّم المتكيّف)', en: 'TP22 accumulator (adaptive staircase)' },
    tp23: { x: 823, y: 440, n: 'TP23', ar: 'TP23 حجم الخطوة', en: 'TP23 step size' },
    tp24: { x: 1083, y: 350, n: 'TP24', ar: 'TP24 بتات ADM', en: 'TP24 ADM bit stream' },
    tp27: { x: 1640, y: 428, n: 'TP27', ar: 'TP27 خرج مفكِّك ADM', en: 'TP27 ADM demodulator output' },
    tp28: { x: 422, y: 605, n: 'TP28', ar: 'TP28 دخل ΣΔ الأول', en: 'TP28 first-order ΣΔ input' },
    tp31: { x: 649, y: 600, n: 'TP31', ar: 'TP31 نقطة الجمع', en: 'TP31 summing junction' },
    tp32: { x: 752, y: 600, n: 'TP32', ar: 'TP32 خرج المكامل', en: 'TP32 integrator output' },
    tp33: { x: 1090, y: 590, n: 'TP33', ar: 'TP33 بتات ΣΔ', en: 'TP33 ΣΔ bit stream' },
    tp35: { x: 1656, y: 642, n: 'TP35', ar: 'TP35 خرج المفكِّك (Decimator)', en: 'TP35 decimator output' },
    tp36: { x: 424, y: 875, n: 'TP36', ar: 'TP36 دخل ΣΔ الثاني', en: 'TP36 second-order ΣΔ input' },
    tp39: { x: 649, y: 870, n: 'TP39', ar: 'TP39 الجمع الأول', en: 'TP39 first sum' },
    tp40: { x: 853, y: 862, n: 'TP40', ar: 'TP40 المكامل الأول', en: 'TP40 first integrator' },
    tp41: { x: 958, y: 860, n: 'TP41', ar: 'TP41 المكامل الثاني', en: 'TP41 second integrator' },
    tp42: { x: 1100, y: 965, n: 'TP42', ar: 'TP42 بتات ΣΔ الثاني', en: 'TP42 second-order bit stream' },
    tp44: { x: 1688, y: 915, n: 'TP44', ar: 'TP44 خرج المفكِّك الثاني', en: 'TP44 decimator output' },
    tp46: { x: 1693, y: 1115, n: 'TP46', ar: 'TP46 الإشارة المستعادة (المرشح النهائي)', en: 'TP46 recovered signal (final LPF)' }
  },
  ctrls: [
    { k: 'tech', t: 'sel', o: ['DM', 'ADM', 'SD1', 'SD2'], x: 260, y: 44, ar: 'اختيار التقنية MODULATION TECHNIQUE', en: 'MODULATION TECHNIQUE SELECTION' },
    { k: 'type', t: 'sel', o: ['Sine', 'Square', 'Triangular', 'Arbitrary 1', 'Arbitrary 2'], x: 144, y: 354, ar: 'نوع الإشارة SIGNAL TYPE', en: 'SIGNAL TYPE' },
    { k: 'freq', t: 'sel', o: [500, 1000, 1500, 2000, 3000], x: 144, y: 724, ar: 'تردد الإشارة (Hz)', en: 'SIGNAL FREQUENCY (Hz)' },
    { k: 'fs', t: 'sel', o: [16e3, 32e3, 64e3, 128e3, 256e3], x: 420, y: 1144, ar: 'تردد المعاينة (Hz)', en: 'SAMPLING FREQUENCY (Hz)' },
    { k: 'step', t: 'sel', o: [0, 1, 2], x: 976, y: 190, ar: 'حجم الخطوة GAIN CONTROL (صغيرة / متوسطة / كبيرة)', en: 'GAIN CONTROL step size (small / medium / large)' },
    { k: 'chan', t: 'sel', o: ['None', 'Attenuator', 'LPF', 'Noise'], x: 1184, y: 34, ar: 'اختيار القناة CHANNEL SELECTION', en: 'CHANNEL SELECTION' },
    { k: 'att', t: 'sel', o: ['7.7', '12'], x: 1272, y: 158, ar: 'المخفِّف S1 (dB)', en: 'Attenuator S1 (dB)' },
    { k: 'amp', t: 'sel', o: ['ON', 'OFF'], x: 1286, y: 486, ar: 'المكبّر S2', en: 'Amplifier S2' },
    { k: 'nl', t: 'sel', o: [1, 2, 3], x: 1194, y: 870, ar: 'مستوى الضوضاء NOISE GAIN', en: 'NOISE GAIN level' }
  ],
  sig(id) {
    const s = S.st2803, M = dmSim(), fs = M.fs, g = M.g;
    const st = (key, k) => sig(t => (k ? k * M.get(key, t) : M.get(key, t)), fs * 30, { tdiv: 0.25 / s.freq });
    const bits = key => sig(t => M.get(key, t) ? 2.5 : -2.5, fs * 30, { tdiv: 0.25 / s.freq });
    const ch = chanSig(t => M.get('rxb', t), fs);
    const rxBit = t => ch(Math.floor(t * fs) / fs + 0.5 / fs) > 0 ? 1 : 0;      // decision on the received (noisy) channel signal
    const rxStair = () => {                                                       // receiver integrator driven by the received bits
      const D = M.D, adm = s.tech === 'ADM';
      return winSig(fs * 30, (tA, tB) => {
        const k0 = Math.floor(tA * fs) - 400, n = Math.ceil(tB * fs) + 2 - k0, v = new Float32Array(n);
        let x = 0, st = D, last = -1;
        for (let i = 0; i < n; i++) {
          const b = rxBit((k0 + i + .5) / fs);
          if (adm) { if (b === last) st = Math.min(st * 1.5, D * 8); else st = Math.max(st / 1.5, D); last = b; x = 0.995 * x + (b ? st : -st); }
          else x = 0.995 * x + (b ? D : -D);
          v[i] = x = clamp(x, -2, 2);
        }
        return { t0: k0 / fs, dt: 1 / fs, v };
      });
    };
    const demod = () => {
      if (s.tech === 'DM' || s.tech === 'ADM') { const stair = rxStair(); return { stair, out: lpf(stair, 3.4e3, 4, 1) }; }
      const b = sig(t => rxBit(t) ? 1 : -1, fs * 30);
      return { stair: b, out: lpf(b, 3.4e3, 4, 1.25) };
    };
    switch (id) {
      case 'tp1': return g;
      case 'tp2': case 'tp19': case 'tp28': case 'tp36': return g;
      case 'tp3': return sig(t => ((t * fs) % 1) < .5 ? 2.5 : 0, fs * 30, { tdiv: 2 / fs });
      case 'tp4': return st('smp');
      case 'tp5': return st('dm');
      case 'tp6': return bits('dmb');
      case 'tp22': return st('adm');
      case 'tp23': return st('admst', 5);
      case 'tp24': return bits('admb');
      case 'tp31': return st('s1');
      case 'tp32': return st('i1');
      case 'tp33': return bits('b1');
      case 'tp39': return st('s2');
      case 'tp40': return st('i2');
      case 'tp41': return st('i2b');
      case 'tp42': return bits('b2');
      case 'tp7': return sig(t => M.get('rxb', t) ? 2.5 : -2.5, fs * 30, { tdiv: 0.25 / s.freq });
      case 'tp8': return s.chan === 'Attenuator' ? sig(t => (s.att === '7.7' ? 0.41 : 0.25) * (M.get('rxb', t) ? 2.5 : -2.5), fs * 30) : ZERO;
      case 'tp9': return s.chan === 'Attenuator' ? ch : ZERO;
      case 'tp10': return s.chan === 'LPF' ? sig(t => M.get('rxb', t) ? 2.5 : -2.5, fs * 30) : ZERO;
      case 'tp11': return s.chan === 'LPF' ? ch : ZERO;
      case 'tp14': return s.chan === 'Noise' ? ch : ZERO;
      case 'tp15': return ch;
      case 'tp16': return sig(t => ((t * fs + .25) % 1) < .5 ? 2.5 : 0, fs * 30, { tdiv: 2 / fs });
      case 'tp17': return sig(t => rxBit(t) ? 2.5 : -2.5, fs * 30, { tdiv: 0.25 / s.freq });
      case 'tp18': case 'tp27': return (s.tech === 'DM' && id === 'tp18') || (s.tech === 'ADM' && id === 'tp27') ? demod().stair : ZERO;
      case 'tp35': return s.tech === 'SD1' ? demod().out : ZERO;
      case 'tp44': return s.tech === 'SD2' ? demod().out : ZERO;
      case 'tp46': return demod().out;
    }
  },
  info() { const s = S.st2803, slope = TAU * s.freq * 1.0, lim = DMSTEP[s.step] * s.fs; return L(`شرط عدم التحميل الزائد للميل: Δ·fs = ${(lim / 1e3).toFixed(1)} kV/s ≥ 2π·f·A = ${(slope / 1e3).toFixed(1)} kV/s → ${lim >= slope ? 'لا يوجد تحميل زائد' : 'يوجد تحميل زائد للميل'}`, `No-overload condition: Δ·fs = ${(lim / 1e3).toFixed(1)} kV/s ≥ 2π·f·A = ${(slope / 1e3).toFixed(1)} kV/s → ${lim >= slope ? 'no slope overload' : 'slope overload'}`); }
};
/* ---------- ST2808 QPSK / OQPSK / DQPSK ---------- */
S.st2808 = { bits: 8, clk: 2e3, tech: 'QPSK' };
function qp() {
  const s = S.st2808, pat = PATTERNS[s.bits], N = pat.length, rb = s.clk, Tb = 1 / rb, Ts = 2 * Tb, fc = rb;
  const bit = k => pat.charCodeAt(((k % N) + N) % N) - 48;
  const b = t => bit(Math.floor(t * rb));
  const sym = t => Math.floor(t / Ts);
  const I = t => bit(2 * (sym(t) - 1)) ? 1 : -1, Q = t => bit(2 * (sym(t) - 1) + 1) ? 1 : -1;   // I/Q latched after the dibit has arrived
  const Qo = t => bit(2 * (Math.floor((t - Tb) / Ts) - 1) + 1) ? 1 : -1;          // OQPSK: Q delayed by one bit
  // DQPSK: accumulate phase over symbols (pattern repeats so the phase sequence is periodic over 4N symbols)
  const dphi = (d1, d2) => ({ '00': 0, '01': 1, '11': 2, '10': 3 })['' + d1 + d2];
  const dq = k => { let ph = 0; const kk = ((k % (2 * N)) + 2 * N) % (2 * N); for (let j = 0; j <= kk; j++) ph = (ph + dphi(bit(2 * j), bit(2 * j + 1))) % 4; return ph; };
  const dqCache = new Map(); const DQ = k => { const key = ((k % (2 * N)) + 2 * N) % (2 * N); if (!dqCache.has(key)) dqCache.set(key, dq(key)); return dqCache.get(key); };
  const dI = t => [1, -1, -1, 1][DQ(sym(t) - 1)], dQ_ = t => [1, 1, -1, -1][DQ(sym(t) - 1)];
  const c = t => Math.cos(TAU * fc * t), sn = t => Math.sin(TAU * fc * t);
  return { rb, Tb, Ts, fc, b, I, Q, Qo, dI, dQ: dQ_, c, sn, sym, N };
}
const lvl = f => t => f(t) > 0 ? 2.5 : -2.5;
function integW(prod, Ts, off) {                    // integrate-and-dump, reset at every symbol boundary (offset off)
  off = off || 0;
  return winSig(1 / Ts * 40, (tA, tB) => {
    const k0 = Math.floor((tA - off) / Ts) - 1, t0 = k0 * Ts + off, M = 80, dt = Ts / M;
    const n = Math.ceil((tB - t0) / dt) + 2, v = new Float32Array(n); let acc = 0;
    for (let i = 0; i < n; i++) { if (i % M === 0) acc = 0; acc += prod(t0 + (i + .5) * dt) * dt; v[i] = acc / Ts * 2.4; }
    return { t0, dt, v };
  });
}
function decW(iw, Ts, off) { off = off || 0; return t => { const k = Math.floor((t - off) / Ts); return iw(k * Ts + off - Ts / 200) > 0 ? 2.5 : -2.5; }; }
T.st2808 = {
  id: 'st2808', short: 'QPSK', img: 'st2808.webp', w: 959, h: 728, power: { x: 48, y: 42 }, exps: [7],
  name: { ar: 'ST2808 — QPSK و OQPSK و DQPSK', en: 'ST2808 — QPSK, OQPSK, DQPSK' },
  pt: (() => {
    const raw = { 1: [755, 440], 2: [785, 388], 3: [887, 152], 4: [888, 197], 5: [976, 107], 6: [976, 212], 7: [1024, 140], 8: [1024, 182], 9: [1101, 172], 10: [1246, 107], 11: [1246, 212], 12: [1283, 140], 13: [1283, 182], 14: [1356, 140], 15: [1356, 182], 16: [1428, 140], 17: [1428, 182], 18: [1543, 172], 19: [906, 352], 20: [870, 398], 21: [944, 384], 22: [976, 307], 23: [976, 404], 24: [1024, 338], 25: [1024, 384], 26: [1101, 375], 27: [1222, 307], 28: [1222, 404], 29: [1255, 338], 30: [1255, 384], 31: [1320, 338], 32: [1320, 384], 33: [1371, 338], 34: [1371, 384], 35: [1443, 338], 36: [1443, 384], 37: [1543, 370], 38: [855, 560], 39: [848, 583], 40: [935, 541], 41: [935, 586], 42: [976, 510], 43: [976, 606], 44: [1024, 541], 45: [1024, 586], 46: [1101, 578], 47: [1222, 510], 48: [1222, 606], 49: [1255, 541], 50: [1255, 586], 51: [1320, 541], 52: [1320, 586], 53: [1371, 541], 54: [1371, 586], 55: [1443, 541], 56: [1443, 586], 57: [1543, 573] };
    const nm = { 1: ['ساعة البيانات', 'data clock'], 2: ['نمط البيانات', 'data pattern'], 3: ['سلسلة I (البتات الزوجية)', 'I stream (even bits)'], 4: ['سلسلة Q (البتات الفردية)', 'Q stream (odd bits)'], 5: ['حامل cos', 'cos carrier'], 6: ['حامل sin', 'sin carrier'], 7: ['I·cos (BPSK)', 'I·cos (BPSK)'], 8: ['Q·sin (BPSK)', 'Q·sin (BPSK)'], 9: ['خرج QPSK', 'QPSK output'], 10: ['cos المستقبل', 'receiver cos'], 11: ['sin المستقبل', 'receiver sin'], 12: ['خرج المضاعف I', 'I multiplier output'], 13: ['خرج المضاعف Q', 'Q multiplier output'], 14: ['خرج المكامل I', 'I integrator output'], 15: ['خرج المكامل Q', 'Q integrator output'], 16: ['قرار I', 'I comparator'], 17: ['قرار Q', 'Q comparator'], 18: ['البيانات المستعادة', 'recovered data'], 19: ['I (OQPSK)', 'I (OQPSK)'], 20: ['Q قبل الإزاحة', 'Q before offset'], 21: ['Q بعد الإزاحة بِت واحد', 'Q offset by one bit'], 22: ['cos', 'cos'], 23: ['sin', 'sin'], 24: ['I·cos', 'I·cos'], 25: ['Q·sin', 'Q·sin'], 26: ['خرج OQPSK', 'OQPSK output'], 27: ['cos المستقبل', 'receiver cos'], 28: ['sin المستقبل', 'receiver sin'], 29: ['مضاعف I', 'I multiplier'], 30: ['مضاعف Q', 'Q multiplier'], 31: ['مكامل I', 'I integrator'], 32: ['مكامل Q', 'Q integrator'], 33: ['قرار I', 'I comparator'], 34: ['قرار Q', 'Q comparator'], 35: ['فك الإزاحة I', 'offset decoding I'], 36: ['فك الإزاحة Q', 'offset decoding Q'], 37: ['البيانات المستعادة', 'recovered data'], 38: ['d1 قبل الترميز التفاضلي', 'd1 before differential encoding'], 39: ['d2 قبل الترميز التفاضلي', 'd2 before differential encoding'], 40: ['I التفاضلي', 'differential I'], 41: ['Q التفاضلي', 'differential Q'], 42: ['cos', 'cos'], 43: ['sin', 'sin'], 44: ['I·cos', 'I·cos'], 45: ['Q·sin', 'Q·sin'], 46: ['خرج DQPSK', 'DQPSK output'], 47: ['cos المستقبل', 'receiver cos'], 48: ['sin المستقبل', 'receiver sin'], 49: ['مضاعف I', 'I multiplier'], 50: ['مضاعف Q', 'Q multiplier'], 51: ['مكامل I', 'I integrator'], 52: ['مكامل Q', 'Q integrator'], 53: ['قرار I', 'I comparator'], 54: ['قرار Q', 'Q comparator'], 55: ['فك التفاضل d1', 'differential decoding d1'], 56: ['فك التفاضل d2', 'differential decoding d2'], 57: ['البيانات المستعادة', 'recovered data'] };
    const o = {}; for (const k in raw) o['tp' + k] = { x: raw[k][0] - 640, y: raw[k][1], n: 'TP' + k, ar: 'TP' + k + ' ' + nm[k][0], en: 'TP' + k + ' ' + nm[k][1] }; return o;
  })(),
  ctrls: [
    { k: 'bits', t: 'sel', o: [8, 16, 32, 64], x: 68, y: 152, ar: 'طول النمط DATA (بت)', en: 'DATA pattern length (bits)' },
    { k: 'clk', t: 'sel', o: [2e3, 4e3, 8e3, 16e3], x: 68, y: 483, ar: 'ساعة البيانات DATA CLOCK (Hz)', en: 'DATA CLOCK (Hz)' },
    { k: 'tech', t: 'sel', o: ['QPSK', 'OQPSK', 'DQPSK'], x: 193, y: 68, ar: 'اختيار التقنية', en: 'MODULATION TECHNIQUE SELECTION' }
  ],
  sig(id) {
    const q = qp(), s = S.st2808, n = +id.slice(2), fm = q.rb * 40, td = { tdiv: q.Tb };
    const on = s.tech === 'QPSK' ? n <= 18 : s.tech === 'OQPSK' ? (n >= 19 && n <= 37) || n <= 2 : n >= 38 || n <= 2;
    if (!on) return ZERO;
    const F = (f, x) => sig(f, x || fm, Object.assign({ hold: q.N / q.rb }, td));
    const A = 1.25;
    let Ii = q.I, Qi = q.Q, delayQ = false;
    if (s.tech === 'OQPSK') { Qi = q.Qo; delayQ = true; }
    if (s.tech === 'DQPSK') { Ii = q.dI; Qi = q.dQ; }
    const mod = t => A * (Ii(t) * q.c(t) - Qi(t) * q.sn(t));
    const pI = t => mod(t) * q.c(t), pQ = t => -mod(t) * q.sn(t);
    const iI = integW(pI, q.Ts, 0), iQ = integW(pQ, q.Ts, delayQ ? q.Tb : 0);
    const intI = iI, intQd = iQ, decI = decW(iI, q.Ts, 0), decQ = decW(iQ, q.Ts, delayQ ? q.Tb : 0);
    const out = t => q.b(t - 3 * q.Ts);
    const gr = { // generic role per technique
      clock: F(t => ((t * q.rb) % 1) < .5 ? 2.5 : 0), data: F(t => q.b(t) ? 2.5 : -2.5),
      I: F(lvl(Ii)), Q: F(lvl(Qi)), cos: F(t => A * q.c(t), q.fc * 3), sin: F(t => A * q.sn(t), q.fc * 3),
      Ic: F(t => A * Ii(t) * q.c(t)), Qs: F(t => -A * Qi(t) * q.sn(t)), mod: F(mod),
      pI: F(pI), pQ: F(pQ), iI: F(intI), iQ: F(intQd), dI: F(decI), dQ: F(decQ), out: F(t => out(t) ? 2.5 : -2.5)
    };
    const map = {
      1: 'clock', 2: 'data', 3: 'I', 4: 'Q', 5: 'cos', 6: 'sin', 7: 'Ic', 8: 'Qs', 9: 'mod', 10: 'cos', 11: 'sin', 12: 'pI', 13: 'pQ', 14: 'iI', 15: 'iQ', 16: 'dI', 17: 'dQ', 18: 'out',
      19: 'I', 20: 'Qpre', 21: 'Q', 22: 'cos', 23: 'sin', 24: 'Ic', 25: 'Qs', 26: 'mod', 27: 'cos', 28: 'sin', 29: 'pI', 30: 'pQ', 31: 'iI', 32: 'iQ', 33: 'dI', 34: 'dQ', 35: 'dI', 36: 'dQ', 37: 'out',
      38: 'd1', 39: 'd2', 40: 'I', 41: 'Q', 42: 'cos', 43: 'sin', 44: 'Ic', 45: 'Qs', 46: 'mod', 47: 'cos', 48: 'sin', 49: 'pI', 50: 'pQ', 51: 'iI', 52: 'iQ', 53: 'dI', 54: 'dQ', 55: 'd1r', 56: 'd2r', 57: 'out'
    };
    const r = map[n];
    if (r === 'Qpre') return F(lvl(q.Q));
    if (r === 'd1') return F(lvl(q.I)); if (r === 'd2') return F(lvl(q.Q));
    if (r === 'd1r') return F(t => lvl(q.I)(t - 2 * q.Ts)); if (r === 'd2r') return F(t => lvl(q.Q)(t - 2 * q.Ts));
    return gr[r] || ZERO;
  },
  info() { const q = qp(); return L(`معدل البت ${q.rb / 1e3} kb/s، معدل الرمز ${q.rb / 2e3} kbaud، الحامل ≈ ${q.fc / 1e3} kHz (قيمة تقريبية)`, `Bit rate ${q.rb / 1e3} kb/s, symbol rate ${q.rb / 2e3} kbaud, carrier ≈ ${q.fc / 1e3} kHz (approximate)`); }
};

/* ---------- ST2137 ASK / FSK / BPSK ---------- */
S.st2137 = { sch: 'ASK', rate: 2e3, bits: 16 };
function dg() {
  const s = S.st2137, pat = PATTERNS[s.bits], N = pat.length, rb = s.rate, Tb = 1 / rb;
  const bit = k => pat.charCodeAt(((k % N) + N) % N) - 48, b = t => bit(Math.floor(t * rb));
  const fc = 8 * rb, f1 = 8 * rb, f0 = 4 * rb;
  let phase = null;
  const mod = t => {
    if (s.sch === 'ASK') return b(t) ? 2 * Math.sin(TAU * fc * t) : 0;
    if (s.sch === 'BPSK') return (b(t) ? 2 : -2) * Math.sin(TAU * fc * t);
    return 2 * Math.sin(TAU * (b(t) ? f1 : f0) * (t - Math.floor(t * rb) * Tb));   // continuous within each bit (integer cycles per bit)
  };
  return { rb, Tb, fc, f1, f0, b, mod };
}
T.st2137 = {
  id: 'st2137', short: 'BIN', svg: true, w: 1200, h: 560, power: { x: 1150, y: 42 }, exps: [8],
  name: { ar: 'ST2137 — ASK و FSK و BPSK', en: 'ST2137 — ASK, FSK, BPSK' },
  pt: {
    tp1: { x: 120, y: 170, n: 'TP1', ar: 'TP1 البيانات المرسلة', en: 'TP1 serial data' },
    tp2: { x: 120, y: 300, n: 'TP2', ar: 'TP2 ساعة البت', en: 'TP2 bit clock' },
    tp11: { x: 330, y: 420, n: 'TP11', ar: 'TP11 الحامل', en: 'TP11 carrier' },
    tp17: { x: 470, y: 235, n: 'TP17', ar: 'TP17 الإشارة المضمَّنة', en: 'TP17 modulated signal' },
    tp18: { x: 660, y: 420, n: 'TP18', ar: 'TP18 مذبذب المستقبل NCO', en: 'TP18 receiver NCO' },
    tp22: { x: 760, y: 235, n: 'TP22', ar: 'TP22 خرج المضاعف', en: 'TP22 multiplier output' },
    tp23: { x: 900, y: 235, n: 'TP23', ar: 'TP23 خرج المرشح', en: 'TP23 low-pass filter output' },
    tp32: { x: 1080, y: 330, n: 'TP32', ar: 'TP32 ساعة المستقبل', en: 'TP32 receiver bit clock' },
    tp33: { x: 1080, y: 235, n: 'TP33', ar: 'TP33 البيانات المستعادة', en: 'TP33 recovered data' },
    tp6: { x: 600, y: 500, n: 'TP6', ar: 'TP6 (X لمخطط الكوكبة)', en: 'TP6 (X for the constellation)' },
    tp10: { x: 760, y: 500, n: 'TP10', ar: 'TP10 (Y لمخطط الكوكبة)', en: 'TP10 (Y for the constellation)' }
  },
  ctrls: [
    { k: 'sch', t: 'sel', o: ['ASK', 'FSK', 'BPSK'], x: 300, y: 60, ar: 'التضمين من الشاشة الرئيسية', en: 'Scheme (home window)' },
    { k: 'rate', t: 'sel', o: [1e3, 2e3, 4e3], x: 120, y: 380, ar: 'معدل البت (b/s)', en: 'Bit rate (b/s)' },
    { k: 'bits', t: 'sel', o: [8, 16, 32], x: 120, y: 100, ar: 'طول نمط البيانات', en: 'Data pattern length' }
  ],
  sig(id) {
    const d = dg(), s = S.st2137, fm = d.fc * 6, td = { tdiv: 2e-4, hold: PATTERNS[S.st2137.bits].length / d.rb };
    const nco = t => Math.sin(TAU * d.fc * t);
    const mult = t => {
      if (s.sch === 'FSK') { const a = d.mod(t); return a * Math.sin(TAU * d.f1 * (t - Math.floor(t * d.rb) * d.Tb)); }
      return d.mod(t) * nco(t);
    };
    const lp = lpf(sig(mult, fm), d.rb * 1.2, 2, 1.6);
    const outBit = t => d.b(t - 1.5 * d.Tb);
    switch (id) {
      case 'tp1': return sig(t => d.b(t) ? 5 : 0, d.rb * 40, td);
      case 'tp2': return sig(t => ((t * d.rb) % 1) < .5 ? 5 : 0, d.rb * 40, td);
      case 'tp11': return sig(t => 2 * Math.sin(TAU * d.fc * t), d.fc * 2, { tdiv: 1e-4 });
      case 'tp17': return sig(d.mod, fm, td);
      case 'tp18': return sig(t => 2 * nco(t), d.fc * 2, { tdiv: 1e-4 });
      case 'tp22': return sig(mult, fm, td);
      case 'tp23': return lp;
      case 'tp32': return sig(t => ((t * d.rb - .5) % 1 + 1) % 1 < .5 ? 5 : 0, d.rb * 40, td);
      case 'tp33': return sig(t => outBit(t) ? 5 : 0, d.rb * 40, td);
      case 'tp6': return sig(t => (s.sch === 'BPSK' ? (d.b(t) ? 1 : -1) : s.sch === 'ASK' ? d.b(t) : (d.b(t) ? 1 : 0)) * 1.5 + 0.03 * noise(t, 2), d.rb * 40, td);
      case 'tp10': return sig(t => (s.sch === 'FSK' ? (d.b(t) ? 0 : 1) * 1.5 : 0) + 0.03 * noise(t, 6), d.rb * 40, td);
    }
  },
  info() { const d = dg(); return L(`معدل البت ${d.rb / 1e3} kb/s؛ ASK/BPSK: الحامل ${d.fc / 1e3} kHz؛ FSK: f1 = ${d.f1 / 1e3} kHz و f0 = ${d.f0 / 1e3} kHz (قيم تقريبية لأغراض المحاكاة)`, `Bit rate ${d.rb / 1e3} kb/s; ASK/BPSK carrier ${d.fc / 1e3} kHz; FSK f1 = ${d.f1 / 1e3} kHz, f0 = ${d.f0 / 1e3} kHz (approximate simulation values)`); }
};

/* ---------- ST2804 4-channel TDM-PCM ---------- */
S.st2804 = { g: [{ type: 'Sine', f: 500 }, { type: 'Square', f: 1000 }, { type: 'Sine', f: 1500 }, { type: 'Sine', f: 2000 }], fs: 8e3, nch: 2 };
function pcmGen(i) {
  const g = S.st2804.g[i], f = g.f;
  const w = { Sine: t => 2 * Math.sin(TAU * f * t), Square: t => ((t * f) % 1) < .5 ? 1.6 : -1.6, Arbitrary: t => 1.4 * Math.sin(TAU * f * t) + .6 * Math.sin(TAU * 2 * f * t + 1) }[g.type];
  return sig(w, f * 20, { tdiv: 0.25 / f });
}
function pcm() {
  const s = S.st2804, fs = s.fs, Ts = 1 / fs, n = s.nch, bitsPerFrame = 1 + 8 * n, rb = fs * bitsPerFrame, Tb = 1 / rb;
  const q = (i, k) => clamp(Math.round((pcmGen(i)(k * Ts) + 2.5) / 5 * 255), 0, 255);   // 8-bit code of sample k
  const chBit = (i, t) => { const k = Math.floor(t / Ts), j = Math.floor((t - k * Ts) / Ts * 8); return (q(i, k) >> (7 - clamp(j, 0, 7))) & 1; };
  const frameBit = t => { const k = Math.floor(t / Ts), j = Math.floor((t - k * Ts) / Tb); if (j === 0) return 1; const c = Math.floor((j - 1) / 8), b = (j - 1) % 8; return c < n ? (q(c, k) >> (7 - b)) & 1 : 0; };
  return { fs, Ts, rb, Tb, n, q, chBit, frameBit };
}
T.st2804 = {
  id: 'st2804', short: 'PCM', img: 'st2804.webp', w: 904, h: 687, power: { x: 48, y: 35 }, exps: [9],
  name: { ar: 'ST2804 — مرسل ومستقبل TDM-PCM رباعي القنوات', en: 'ST2804 — 4-channel TDM-PCM transmitter & receiver' },
  pt: (() => {
    const o = {}; const add = (id, x, y, ar, en) => o[id] = { x: x - 620, y, n: id.toUpperCase().replace('TP', 'TP'), ar, en };
    const rows = [[82, 118, 77], [190, 230, 190], [303, 343, 303], [416, 456, 416]];
    for (let c = 0; c < 4; c++) {
      const b = 5 + c * 5, y = rows[c];
      add('tp' + b, 676, y[0], `TP${b} دخل القناة ${c + 1}`, `TP${b} channel ${c + 1} input`);
      add('tp' + (b + 1), 707, y[1], `TP${b + 1} ساعة المعاينة للقناة ${c + 1}`, `TP${b + 1} channel ${c + 1} sampling clock`);
      add('tp' + (b + 2), 733, y[2], `TP${b + 2} الإشارة المعاينة للقناة ${c + 1}`, `TP${b + 2} channel ${c + 1} sampled signal`);
      add('tp' + (b + 3), 822, y[1], `TP${b + 3} ساعة الخط للقناة ${c + 1}`, `TP${b + 3} channel ${c + 1} line-speed clock`);
      add('tp' + (b + 4), 864, y[2], `TP${b + 4} خرج PCM للقناة ${c + 1}`, `TP${b + 4} channel ${c + 1} PCM output`);
      const r = 29 + c * 3, yy = [84, 197, 310, 423][c];
      add('tp' + r, 1293, yy, `TP${r} PCM القناة ${c + 1} بعد الفصل`, `TP${r} channel ${c + 1} demultiplexed PCM`);
      add('tp' + (r + 1), 1415, yy, `TP${r + 1} خرج DAC للقناة ${c + 1}`, `TP${r + 1} channel ${c + 1} DAC output`);
      add('tp' + (r + 2), 1478, yy, `TP${r + 2} الخرج التناظري للقناة ${c + 1}`, `TP${r + 2} channel ${c + 1} analog output`);
    }
    add('tp25', 922, 460, 'TP25 ساعة المضاعِف', 'TP25 multiplexer clock');
    add('tp26', 1078, 250, 'TP26 الإطار المضاعَف TDM', 'TP26 multiplexed TDM frame');
    add('clk1', 1016, 330, 'CLOCK1 ساعة الإطار', 'CLOCK1 frame clock');
    add('tp27', 1190, 250, 'TP27 بعد كشف بت الإطار', 'TP27 after framing-bit detection');
    add('clk2', 1142, 330, 'CLOCK2', 'CLOCK2');
    add('tp28', 1233, 460, 'TP28 ساعة الفاصل', 'TP28 demultiplexer clock');
    o.clk1.n = 'CLOCK1'; o.clk2.n = 'CLOCK2';
    const gx = [101, 227, 352, 477]; for (let c = 0; c < 4; c++) o['tp' + (c + 1)] = { x: gx[c], y: 506, n: 'TP' + (c + 1), ar: `TP${c + 1} خرج المولّد ${c + 1}`, en: `TP${c + 1} generator ${c + 1} output` };
    return o;
  })(),
  ctrls: [
    { k: 'g0', t: 'gen', i: 0, x: 102, y: 520, ar: 'المولّد 1', en: 'Signal generator 1' },
    { k: 'g1', t: 'gen', i: 1, x: 227, y: 520, ar: 'المولّد 2', en: 'Signal generator 2' },
    { k: 'g2', t: 'gen', i: 2, x: 352, y: 520, ar: 'المولّد 3', en: 'Signal generator 3' },
    { k: 'g3', t: 'gen', i: 3, x: 477, y: 520, ar: 'المولّد 4', en: 'Signal generator 4' },
    { k: 'fs', t: 'sel', o: [8e3, 16e3, 32e3], x: 584, y: 548, ar: 'تردد المعاينة FREQUENCY SELECTION (Hz)', en: 'FREQUENCY SELECTION (Hz)' },
    { k: 'nch', t: 'sel', o: [2, 4], x: 675, y: 548, ar: 'عدد القنوات CHANNEL MODE', en: 'CHANNEL MODE SELECTION' }
  ],
  sig(id) {
    const P = pcm(), s = S.st2804, td = { tdiv: 2e-4 }, fmB = P.rb * 30;
    if (id === 'clk1') return sig(t => ((t * P.fs) % 1) < 1 / (1 + 8 * P.n) ? 5 : 0, fmB, { tdiv: P.Ts / 2 });
    if (id === 'clk2') return sig(t => (((t - P.Tb) * P.fs) % 1 + 1) % 1 < 1 / (1 + 8 * P.n) ? 5 : 0, fmB, { tdiv: P.Ts / 2 });
    if (id === 'tp25') return sig(t => ((t * P.rb) % 1) < .5 ? 5 : 0, fmB, { tdiv: P.Ts / 2 });
    if (id === 'tp28') return sig(t => (((t - P.Tb) * P.rb) % 1 + 1) % 1 < .5 ? 5 : 0, fmB, { tdiv: P.Ts / 2 });
    if (id === 'tp26') return sig(t => P.frameBit(t) ? 5 : 0, fmB, { tdiv: P.Ts / 4 });
    if (id === 'tp27') return sig(t => { const tt = t - P.Tb, k = Math.floor(tt / P.Ts), j = Math.floor((tt - k * P.Ts) / P.Tb); return j === 0 ? 0 : P.frameBit(tt) ? 5 : 0; }, fmB, { tdiv: P.Ts / 4 });
    const n = +id.slice(2);
    if (n >= 1 && n <= 4) return pcmGen(n - 1);
    if (n >= 5 && n <= 24) {
      const c = Math.floor((n - 5) / 5), r = (n - 5) % 5; if (c >= P.n) return ZERO;
      const g = pcmGen(c);
      if (r === 0) return g;
      if (r === 1) return sig(t => ((t * P.fs) % 1) < .1 ? 5 : 0, P.fs * 200, { tdiv: P.Ts / 2 });
      if (r === 2) return sig(t => g(Math.floor(t * P.fs) / P.fs), g.fmax + P.fs * 20, { tdiv: g.tdiv });
      if (r === 3) return sig(t => ((t * P.fs * 8) % 1) < .5 ? 5 : 0, P.fs * 300, { tdiv: P.Ts / 4 });
      return sig(t => P.chBit(c, t) ? 5 : 0, P.fs * 300, { tdiv: P.Ts / 4 });
    }
    if (n >= 29 && n <= 40) {
      const c = Math.floor((n - 29) / 3), r = (n - 29) % 3; if (c >= P.n) return ZERO;
      const D = P.Ts * 2;                               // pipeline delay through the receiver
      if (r === 0) return sig(t => { const tt = t - D, k = Math.floor(tt / P.Ts), j = Math.floor((tt - k * P.Ts) / P.Tb) - 1 - 8 * c; return j >= 0 && j < 8 ? ((P.q(c, k) >> (7 - j)) & 1) * 5 : 0; }, fmB, { tdiv: P.Ts / 4 });
      const dac = sig(t => { const k = Math.floor((t - D) / P.Ts); return P.q(c, k) / 255 * 5 - 2.5; }, P.fs * 20, { tdiv: 0.25 / s.g[c].f });
      if (r === 1) return dac;
      return lpf(dac, 3.4e3, 4, 1);
    }
    return ZERO;
  },
  info() { const P = pcm(); return L(`الإطار: 1 + 8×${P.n} = ${1 + 8 * P.n} بت لكل فترة معاينة ${(P.Ts * 1e6).toFixed(1)} µs → معدل الخط ${(P.rb / 1e3).toFixed(0)} kb/s`, `Frame: 1 + 8×${P.n} = ${1 + 8 * P.n} bits per sampling period ${(P.Ts * 1e6).toFixed(1)} µs → line rate ${(P.rb / 1e3).toFixed(0)} kb/s`); }
};
/* ---------- guided experiments (follow the laboratory manual) ---------- */
const P_ = (a, b) => [a, b];
const EXPS = [
  { n: 1, tr: 'st2201', ar: 'التجربة 1: توليد وإرسال DSB-AM', en: 'Experiment 1: DSB-AM generation and transmission', steps: [
    { ar: 'الإعداد الابتدائي: INT، MODE على DSB، الكسب أقصى، السماعة مطفأة، الخرج SKT. افحص الإشارة الصوتية على CH1 وحرّك مقبضَي التردد والسعة.', en: 'Initial set-up: INT, MODE on DSB, gain maximum, speaker off, output on SKT. Look at the audio on CH1 and turn the frequency and amplitude knobs.',
      set: { st2201: { src: 'INT', mode: 'DSB', gain: 1, spk: 'OFF', txo: 'SKT', aFreq: 1000, aAmp: .75, bal1: 1 }, probes: [['st2201', 'fm1'], null], scope: { tdiv: 2e-4, ch: [{ v: .5, pos: 0 }, { on: false }], trig: { src: 0, level: 0 } } },
      chk: { ar: 'جيبية بين 0 و2 Vp-p تقريباً، والتردد من 300 Hz إلى 3.4 kHz.', en: 'A sine of about 0–2 Vp-p, 300 Hz to 3.4 kHz.' } },
    { ar: 'اضبط الصوت على 1 kHz و1.5 Vp-p. انقل CH2 إلى خرج مولّد الحامل 1 وقِس سعته وتردده.', en: 'Set the audio to 1 kHz, 1.5 Vp-p. Move CH2 to carrier generator 1 and measure it.',
      set: { st2201: { aFreq: 1000, aAmp: .75 }, probes: [['st2201', 'fm1'], ['st2201', 'car1']], scope: { tdiv: 5e-7, ch: [{ v: .5, pos: 2 }, { on: true, v: .02, pos: -1 }], trig: { src: 1, level: 0 } } },
      chk: { ar: '1 MHz وحوالي 100 mVp-p.', en: '1 MHz, about 100 mVp-p.' } },
    { ar: 'انقل CH2 إلى خرج DSB (المضمِّن المتوازن ومرشح 1)، والتزامن على CH1، و BALANCE بأقصى اتجاه عقارب الساعة. قِس Vmax و Vmin واحسب m.', en: 'Move CH2 to the DSB output (BM & BPF 1), trigger on CH1, BALANCE fully clockwise. Measure Vmax and Vmin and calculate m.',
      set: { st2201: { bal1: 1 }, probes: [['st2201', 'fm1'], ['st2201', 'dsb']], scope: { tdiv: 2e-4, ch: [{ v: .5, pos: 2.5 }, { on: true, v: .1, pos: -1.5 }], trig: { src: 0, level: 0 } } },
      chk: { ar: 'غلاف يتبع الصوت و m ≈ 0.5.', en: 'Envelope follows the audio, m ≈ 0.5.' } },
    { ar: 'الحالة m<1: BALANCE بأقصى اتجاه عقارب الساعة. سجّل Vmax و Vmin و m في الجدول 1.3.', en: 'Case m<1: BALANCE fully clockwise. Record Vmax, Vmin and m in Table 1.3.',
      set: { st2201: { bal1: 1 }, probes: [['st2201', 'fm1'], ['st2201', 'dsb']], scope: { tdiv: 2e-4, ch: [{ v: .5, pos: 2.5 }, { on: true, v: .2, pos: -1.5 }], trig: { src: 0, level: 0 } } },
      chk: { ar: 'سطر «الغلاف» تحت راسم الإشارة يعطي m ≈ 0.49.', en: 'The “Envelope” row under the scope gives m ≈ 0.49.' } },
    { ar: 'الحالة m>1: أدر BALANCE كثيراً عكس عقارب الساعة حتى يعبر الغلاف الصفر.', en: 'Case m>1: turn BALANCE well anticlockwise until the envelope crosses zero.',
      set: { st2201: { bal1: .25 }, probes: [['st2201', 'fm1'], ['st2201', 'dsb']], scope: { tdiv: 2e-4, ch: [{ v: .5, pos: 2.5 }, { on: true, v: .2, pos: -1.5 }], trig: { src: 0, level: 0 } } },
      chk: { ar: 'عند m>1 تنعكس طور الحامل في المنطقة التي يعبر فيها الغلاف الصفر.', en: 'For m>1 the carrier phase reverses where the envelope crosses zero.' } },
    { ar: 'الحالة m=1: أعد BALANCE ببطء حتى يلامس الغلاف الصفر فقط.', en: 'Case m=1: bring BALANCE back slowly until the envelope just touches zero.',
      set: { st2201: { bal1: .42 }, probes: [['st2201', 'fm1'], ['st2201', 'dsb']], scope: { tdiv: 2e-4, ch: [{ v: .5, pos: 2.5 }, { on: true, v: .05, pos: -1.5 }], trig: { src: 0, level: 0 } } },
      chk: { ar: 'الغلاف يلامس الصفر و m ≈ 1.0.', en: 'The envelope just touches zero, m ≈ 1.0.' } },
    { ar: 'شبه المنحرف: الوضع X–Y (CH1 = X، CH2 = Y). قِس A و B واحسب m = (A−B)/(A+B).', en: 'Trapezoid: X–Y mode (CH1 = X, CH2 = Y). Measure A and B, m = (A−B)/(A+B).',
      set: { st2201: { bal1: 1 }, probes: [['st2201', 'fm1'], ['st2201', 'dsb']], scope: { xy: true, ch: [{ v: .2, pos: 0 }, { on: true, v: .05, pos: 0 }] } },
      chk: { ar: 'شبه منحرف عند m<1، ومثلث عند m=1، وعند m>1 يعبر الرأس إلى مثلث ثانٍ مقلوب (شكل ربطة العنق) لأن المضمِّن متوازن.', en: 'Trapezoid for m<1, triangle at m=1; for m>1 the apex crosses into a second, inverted triangle (a bow-tie), because the modulator is balanced.' } },
    { ar: 'خرج مكبّر الإخراج: نفس موجة DSB-AM بعد التكبير.', en: 'Output amplifier: the same DSB-AM wave, amplified.',
      set: { probes: [['st2201', 'fm1'], ['st2201', 'amp']], scope: { xy: false, tdiv: 2e-4, ch: [{ v: .5, pos: 2.5 }, { on: true, v: 1, pos: -1.5 }], trig: { src: 0, level: 0 } } } },
    { ar: 'الصوت: مصدر الصوت EXT (المايكروفون) ثم اضغط «استمع» ولاحظ الغلاف غير المنتظم.', en: 'Voice: audio input EXT (microphone), then press “Listen”; note the irregular envelope.',
      set: { st2201: { src: 'EXT', spk: 'ON' }, probes: [['st2201', 'fm1'], ['st2201', 'dsb']], scope: { tdiv: 2e-3, ch: [{ v: .5, pos: 2.5 }, { on: true, v: .2, pos: -1.5 }], trig: { src: 0, level: 0 } } } }
  ] },
  { n: 2, tr: 'st2202', ar: 'التجربة 2: استقبال DSB-AM بالمستقبل السوبرهيتروداين', en: 'Experiment 2: DSB-AM reception (superheterodyne)', steps: [
    { ar: 'على المرسل: اعرض خرج المرسل TX OUTPUT مع الصوت (الشكل a).', en: 'On the transmitter: display the TX OUTPUT with the audio (grid a).',
      set: { st2201: { mode: 'DSB', txo: 'SKT', bal1: 1, aAmp: .75, aFreq: 1000, gain: 1, src: 'INT' }, probes: [['st2201', 'fm1'], ['st2201', 'txo']], scope: { tdiv: 2e-4, ch: [{ v: .5, pos: 2.5 }, { on: true, v: 1, pos: -1.5 }], trig: { src: 0, level: 0 } } } },
    { ar: 'صِل سلك الربط <bdi>TX OUTPUT → RECEIVER INPUT</bdi> واجعل كلا المقبسين على SKT. CH1 على صوت المرسل (للتزامن).', en: 'Connect the link cable TX OUTPUT → RECEIVER INPUT, both on SKT. CH1 on the transmitter audio (trigger).',
      set: { st2201: { mode: 'DSB', txo: 'SKT', bal1: 1, aAmp: .75, aFreq: 1000, gain: 1 }, st2202: { cable: true, rxin: 'SKT', agc: 'IN', det: 'DIODE', bfo: 'OFF', dial: .42, rf: .6 }, probes: [['st2201', 'fm1'], ['st2202', 'tp7']], scope: { tdiv: 2e-4, ch: [{ v: .5, pos: 2.5 }, { on: true, v: .5, pos: -1.5 }], trig: { src: 0, level: 0 } } },
      chk: { ar: 'قبل التوليف يكون خرج IF2 (TP7) ضعيفاً.', en: 'Before tuning, the IF2 output (TP7) is weak.' } },
    { ar: 'دوّر قرص التوليف حتى يظهر الغلاف بوضوح على TP7 (LO ≈ 1455 kHz).', en: 'Turn the TUNING dial until the envelope is clear on TP7 (LO ≈ 1455 kHz).',
      set: { st2202: { dial: .4398 }, probes: [['st2201', 'fm1'], ['st2202', 'tp7']] }, chk: { ar: 'تردد TP7 = 455 kHz مهما كانت المحطة.', en: 'TP7 is at 455 kHz whatever the station.' } },
    { ar: 'مكبّر RF (TP3): سعة صغيرة وغلاف ضعيف.', en: 'RF amplifier (TP3): small amplitude, weak envelope.', set: { probes: [['st2201', 'fm1'], ['st2202', 'tp3']], scope: { ch: [{ v: .5, pos: 2.5 }, { on: true, v: .2, pos: -1.5, cpl: 'AC' }] } } },
    { ar: 'المذبذب المحلي (TP12): قِس التردد في ثلاثة مواضع للقرص واحسب f_LO − 455 kHz.', en: 'Local oscillator (TP12): measure at three dial positions; compute f_LO − 455 kHz.', set: { probes: [['st2202', 'tp12'], null], scope: { tdiv: 5e-7, ch: [{ v: .2, pos: 0, cpl: 'DC' }, { on: false }], trig: { src: 0, level: 0 } } } },
    { ar: 'الخالط (TP5): يغلب عليه تسرب LO.', en: 'Mixer (TP5): the LO leakage dominates.', set: { probes: [['st2201', 'fm1'], ['st2202', 'tp5']], scope: { tdiv: 2e-4, ch: [{ v: .5, pos: 2.5 }, { on: true, v: .2, pos: -1.5, cpl: 'DC' }], trig: { src: 0, level: 0 } } } },
    { ar: 'مكبّرا IF (TP6 ثم TP7): قِس السعتين وتأكد من أن التردد 455 kHz.', en: 'IF amplifiers (TP6, then TP7): measure both; frequency 455 kHz.', set: { probes: [['st2201', 'fm1'], ['st2202', 'tp6']], scope: { ch: [{ v: .5, pos: 2.5 }, { on: true, v: .2, pos: -1.5 }] } } },
    { ar: 'كاشف الدايود: TP7 مع TP8 (اقتران DC). ميّز مستوى DC والصوت وتموّج 455 kHz.', en: 'Diode detector: TP7 with TP8 (DC coupling). Identify the DC level, the audio and the 455 kHz ripple.',
      set: { probes: [['st2202', 'tp7'], ['st2202', 'tp8']], scope: { tdiv: 2e-4, ch: [{ v: 1, pos: 2, cpl: 'DC' }, { on: true, v: .5, pos: -3, cpl: 'DC' }], trig: { src: 1, level: .9 } } } },
    { ar: 'ثابت الزمن: غيّر R45 من الأدنى إلى الأعلى ولاحظ التموّج وتقطيع الغلاف القطري.', en: 'Time constant: vary R45 from minimum to maximum; watch the ripple and diagonal clipping.', set: { st2202: { r45: .95 }, st2201: { aFreq: 3000 }, probes: [['st2201', 'fm1'], ['st2202', 'tp8']], scope: { tdiv: 1e-4, ch: [{ v: .5, pos: 2.5 }, { on: true, v: .5, pos: -3, cpl: 'DC' }], trig: { src: 0, level: 0 } } } },
    { ar: 'مكبّر الصوت (TP14): اختفى التموّج و DC، والإشارة مقلوبة.', en: 'Audio amplifier (TP14): ripple and DC gone, signal inverted.', set: { st2202: { r45: .3 }, st2201: { aFreq: 1000 }, probes: [['st2201', 'fm1'], ['st2202', 'tp14']], scope: { tdiv: 2e-4, ch: [{ v: .5, pos: 2 }, { on: true, v: .5, pos: -2, cpl: 'DC' }], trig: { src: 0, level: 0 } } } },
    { ar: 'AGC: اجعله OUT وقلّل كسب المرسل؛ لاحظ تغيّر مستوى الصوت. أعده IN.', en: 'AGC: switch OUT and reduce the TX gain; watch the audio level change. Return it IN.', set: { st2202: { agc: 'OUT' }, st2201: { gain: .3 }, probes: [['st2201', 'fm1'], ['st2202', 'tp14']] } }
  ] },
  { n: 3, tr: 'st2201', ar: 'التجربة 3: توليد واستقبال SSB', en: 'Experiment 3: SSB generation and reception', steps: [
    { ar: 'الجزء A: MODE على SSB. افحص دخلَي المضمِّن المتوازن: الصوت (CH1) وحامل 455 kHz (CH2).', en: 'Part A: MODE on SSB. Look at the two balanced-modulator inputs: audio (CH1) and the 455 kHz carrier (CH2).',
      set: { st2201: { mode: 'SSB', src: 'INT', aAmp: .75, aFreq: 2000, bal2: .3 }, probes: [['st2201', 'fm2'], ['st2201', 'car2']], scope: { tdiv: 1e-6, ch: [{ v: .5, pos: 2.5 }, { on: true, v: .1, pos: -1.5 }], trig: { src: 1, level: 0 } } } },
    { ar: 'BALANCE على الحد الأدنى: خرج المضمِّن يشبه AM مع حامل كبير.', en: 'BALANCE at minimum: the modulator output looks like AM with a large carrier.', set: { st2201: { bal2: 0 }, probes: [['st2201', 'fm2'], ['st2201', 'bm']], scope: { tdiv: 2e-4, ch: [{ v: .5, pos: 2.5 }, { on: true, v: .2, pos: -1.5 }], trig: { src: 0, level: 0 } } } },
    { ar: 'اجعل سعة الصوت صفراً واضبط BALANCE حتى يختفي الحامل تقريباً.', en: 'Set the audio amplitude to zero and adjust BALANCE until the carrier almost disappears.', set: { st2201: { aAmp: 0 }, probes: [['st2201', 'fm2'], ['st2201', 'bm']] }, chk: { ar: 'ابحث عن أصغر سعة ممكنة؛ يبقى تسرّب صغير جداً كما في الجهاز.', en: 'Look for the smallest amplitude; a very small leak remains, as on the trainer.' } },
    { ar: 'ارفع الصوت ثانية: الخرج DSB-SC؛ القمم A و B و C متساوية والموجة تمر بالصفر عند X و Y و Z.', en: 'Raise the audio again: DSB-SC; peaks A, B, C equal, zeros at X, Y, Z.', set: { st2201: { aAmp: .75, bal2: .62 }, probes: [['st2201', 'fm2'], ['st2201', 'bm']] } },
    { ar: 'المرشح الخزفي: غلاف شبه ثابت (موجة جيبية واحدة عند fc + fm). غيّر تردد الصوت وسجّل السعة.', en: 'Ceramic filter: nearly constant envelope (one sinusoid at fc + fm). Vary the audio frequency and record the amplitude.', set: { probes: [['st2201', 'fm2'], ['st2201', 'cer']] } },
    { ar: 'إزاحة التردد: خرج المضمِّن والمرشح 2 عند 1.455 MHz تقريباً.', en: 'Frequency translation: BM & BPF 2 output near 1.455 MHz.', set: { probes: [['st2201', 'fm2'], ['st2201', 'ssb']], scope: { tdiv: 5e-7, ch: [{ v: .5, pos: 2.5 }, { on: true, v: .1, pos: -1.5 }], trig: { src: 1, level: 0 } } } },
    { ar: 'الجزء B: المستقبل على PRODUCT و BFO ON و AGC OUT. وفّق القرص حتى يقرأ TP10 نفس تردد صوت المرسل (2 kHz)، واجعل RF GAIN بحيث يكون TP7 حوالي 2 Vp-p.', en: 'Part B: receiver on PRODUCT, BFO ON, AGC OUT. Tune until TP10 reads the transmitter tone (2 kHz), and set RF GAIN so that TP7 is about 2 Vp-p.',
      set: { st2201: { mode: 'SSB', gain: .6, txo: 'SKT' }, st2202: { cable: true, rxin: 'SKT', det: 'PRODUCT', bfo: 'ON', agc: 'OUT', rf: .06, dial: .85926, bfoT: .5 }, probes: [['st2201', 'fm2'], ['st2202', 'tp7']], scope: { tdiv: 2e-4, ch: [{ v: .5, pos: 2.5 }, { on: true, v: .5, pos: -1.5 }], trig: { src: 0, level: 0 } } } },
    { ar: 'BFO (TP11): جيبية عند 455 kHz تقريباً.', en: 'BFO (TP11): a sine near 455 kHz.', set: { probes: [['st2202', 'tp11'], null], scope: { tdiv: 1e-6, ch: [{ v: .2, pos: 0 }, { on: false }], trig: { src: 0, level: 0 } } } },
    { ar: 'كاشف الضرب (TP10) مع مكبّر الصوت (TP14). دوّر القرص قليلاً: نغمة المستقبِل تتغير. استمع.', en: 'Product detector (TP10) with the audio amplifier (TP14). Turn the dial slightly: the received tone changes. Listen.', set: { probes: [['st2202', 'tp10'], ['st2202', 'tp14']], scope: { tdiv: 5e-4, ch: [{ v: 1, pos: 2 }, { on: true, v: 2, pos: -2 }], trig: { src: 0, level: 0 } } } }
  ] },
  { n: 4, tr: 'st2203', ar: 'التجربة 4: التضمين الترددي وكواشفه', en: 'Experiment 4: FM modulators and detectors', steps: [
    { ar: 'الجزء A: صِل خرج مذبذب الصوت إلى AUDIO INPUT، المفتاح على VARACTOR. افحص TP34 وقِس تردد الحامل.', en: 'Part A: connect the audio oscillator output to AUDIO INPUT, switch on VARACTOR. Look at TP34 and measure the carrier.',
      set: { st2203: { mod: 'VARACTOR', vc: .5, mix: 1, aAmp: 0, aFreq: 1000, ng: false }, cords: [['aout', 'ain']], probes: [['st2203', 'tp14'], ['st2203', 'tp34']], scope: { tdiv: 1e-6, ch: [{ v: 1, pos: 2.5 }, { on: true, v: .5, pos: -1.5 }], trig: { src: 1, level: 0 } } } },
    { ar: 'ارفع سعة الصوت: سعة FM ثابتة، لكن الدورات بعد نقطة القدح بـ 30 µs تتحرك يميناً ويساراً (اهتزاز) لأن ترددها يتغير مع الصوت. القدح على TP34 نفسه.', en: 'Raise the audio amplitude: the FM amplitude stays constant, but the cycles 30 µs after the trigger move to and fro (jitter) because their frequency follows the audio. Trigger on TP34 itself.', set: { st2203: { aAmp: .8 }, probes: [['st2203', 'tp14'], ['st2203', 'tp34']], scope: { tdiv: 1e-6, hpos: 30, ch: [{ on: false, v: 2, pos: 2 }, { on: true, v: .2, pos: 0 }], trig: { src: 1, level: 0 } } } },
    { ar: 'VCO: صِل الصوت إلى Modulator Input وافحص Modulator Output.', en: 'VCO: connect the audio to the Modulator Input and look at the Modulator Output.', set: { st2203: { aAmp: .8, aFreq: 2000 }, cords: [['aout', 'vin']], probes: [['st2203', 'tp1'], ['st2203', 'vout']], scope: { tdiv: 1e-4, ch: [{ v: 2, pos: 2.5 }, { on: true, v: 2, pos: -1.5 }], trig: { src: 0, level: 0 } } } },
    { ar: 'الجزء C: <bdi>TP34 → TP35</bdi> (الكاشف المنزاح). افحص TP40: مستوى DC وصوت وتموّج.', en: 'Part C: TP34 → TP35 (detuned detector). Look at TP40: DC level, audio and ripple.', set: { st2203: { aFreq: 500, aAmp: 1 }, cords: [['aout', 'ain'], ['fmo', 'din']], probes: [['st2203', 'tp14'], ['st2203', 'tp40']], scope: { tdiv: 5e-4, ch: [{ v: 2, pos: 2 }, { on: true, v: .2, pos: -3.5, cpl: 'DC' }], trig: { src: 0, level: 0 } } } },
    { ar: 'صِل TP40 إلى دخل المرشح (TP69) واضبط GAIN حتى يتساوى TP73 مع TP14.', en: 'Connect TP40 to the LPF input (TP69); adjust GAIN until TP73 equals TP14.', set: { st2203: { lpg: .8 }, cords: [['aout', 'ain'], ['fmo', 'din'], ['dout', 'fin']], probes: [['st2203', 'tp14'], ['st2203', 'tp73']], scope: { ch: [{ v: 1, pos: 2 }, { on: true, v: 1, pos: -2, cpl: 'DC' }] } } },
    { ar: 'الضوضاء: مولّد 100 mVp-p على NOISE INPUT. صوت الدخل على الصفر وقِس الضوضاء على TP73.', en: 'Noise: a 100 mVp-p generator on NOISE INPUT. Audio to zero; measure the noise at TP73.', set: { st2203: { ng: true, ngA: .1, aAmp: 0 }, probes: [['st2203', 'tp34'], ['st2203', 'tp73']], scope: { tdiv: 5e-4, ch: [{ v: 1, pos: 2 }, { on: true, v: 1, pos: -2 }], trig: { src: 1, level: 0 } } } },
    { ar: 'أدخل المحدِّد: <bdi>TP34 → TP61</bdi>، <bdi>TP68 → TP35</bdi>. لاحظ ثبات سعة TP68 وانخفاض الضوضاء على TP73.', en: 'Insert the limiter: TP34 → TP61, TP68 → TP35. TP68 has constant amplitude and the noise at TP73 falls.', set: { cords: [['aout', 'ain'], ['fmo', 'lin'], ['lout', 'din'], ['dout', 'fin']], probes: [['st2203', 'tp68'], ['st2203', 'tp73']], scope: { ch: [{ v: .5, pos: 2 }, { on: true, v: .2, pos: -2 }] } } },
    { ar: 'مع المحدِّد: ارفع الصوت ثانية وتأكد أن الصوت المستعاد على TP73 ما زال موجوداً بينما الضوضاء صغيرة.', en: 'With the limiter: raise the audio again and check that the recovered audio at TP73 is still there while the noise stays small.', set: { st2203: { aAmp: .6 }, probes: [['st2203', 'tp14'], ['st2203', 'tp73']], scope: { tdiv: 5e-4, ch: [{ v: 1, pos: 2 }, { on: true, v: 1, pos: -2 }], trig: { src: 0, level: 0 } } } },
    { ar: 'الأجزاء D–G: كاشف التربيع <bdi>TP34 → TP41</bdi> و <bdi>TP46 → TP69</bdi>. قارن TP73 مع TP14.', en: 'Parts D–G: quadrature detector, TP34 → TP41 and TP46 → TP69. Compare TP73 with TP14.', set: { st2203: { ng: false, aAmp: .6, aFreq: 1000, lpg: .3 }, cords: [['aout', 'ain'], ['fmo', 'qin'], ['qout', 'fin']], probes: [['st2203', 'tp14'], ['st2203', 'tp73']], scope: { tdiv: 2e-4, ch: [{ v: 1, pos: 2 }, { on: true, v: 1, pos: -2 }], trig: { src: 0, level: 0 } } } },
    { ar: 'كاشف النسبة: <bdi>TP34 → TP47</bdi> و <bdi>TP53 → TP69</bdi> (المفتاح على RATIO).', en: 'Ratio detector: TP34 → TP47 and TP53 → TP69 (switch on RATIO).', set: { st2203: { fsr: 'RATIO' }, cords: [['aout', 'ain'], ['fmo', 'fsin'], ['rto', 'fin']], probes: [['st2203', 'tp14'], ['st2203', 'tp73']] } },
    { ar: 'كاشف PLL: <bdi>TP34 → TP54</bdi> و <bdi>TP60 → TP69</bdi>. يبدأ غير مقفل (نغمة ضربات). ارفع FREQUENCY ADJUST حتى يقفل (قرب 427 kHz) ثم حتى يصبح مستوى DC على TP60 قرب الصفر (حوالي 455 kHz).', en: 'PLL detector: TP34 → TP54 and TP60 → TP69. It starts unlocked (a beat note). Raise FREQUENCY ADJUST until it locks (near 427 kHz), then until the DC at TP60 is near zero (about 455 kHz).', set: { st2203: { pll: .15 }, cords: [['aout', 'ain'], ['fmo', 'pin'], ['pout', 'fin']], probes: [['st2203', 'tp14'], ['st2203', 'tp60']], scope: { ch: [{ v: 1, pos: 2 }, { on: true, v: .5, pos: -2, cpl: 'DC' }] } } }
  ] },
  { n: 5, tr: 'st2110', ar: 'التجربة 5: PAM و PPM و PWM', en: 'Experiment 5: PAM, PPM and PWM', steps: [
    { ar: 'الجزء A: صِل الجيبية إلى <bdi>Modulation Signal Input</bdi>، ونبضات <bdi>8 kHz</bdi> إلى <bdi>Pulse Input</bdi>. اعرض الجيبية (CH1) ثم TP3.', en: 'Part A: sine → Modulation Signal Input, 8 kHz → Pulse Input. Display the sine (CH1) and TP3.',
      set: { st2110: { sw1: '1k', sinA: .5 }, cords: [['sin1', 'pamM'], ['p8', 'pamP']], probes: [['st2110', 'tp15'], ['st2110', 'tp3']], scope: { tdiv: 2e-4, ch: [{ v: 1, pos: 2 }, { on: true, v: 1, pos: -2 }], trig: { src: 0, level: 0 } } } },
    { ar: 'المعاينة والإمساك TP4.', en: 'Sample and hold TP4.', set: { probes: [['st2110', 'tp15'], ['st2110', 'tp4']] } },
    { ar: 'القمة المسطحة TP5.', en: 'Flat top TP5.', set: { probes: [['st2110', 'tp15'], ['st2110', 'tp5']] } },
    { ar: 'غيّر نبضات المعاينة إلى 16 ثم 32 ثم 64 kHz وعدّ العينات في الدورة.', en: 'Change the sampling pulses to 16, 32, 64 kHz and count the samples per cycle.', set: { cords: [['sin1', 'pamM'], ['p32', 'pamP']], probes: [['st2110', 'tp15'], ['st2110', 'tp3']] } },
    { ar: 'الاستعادة: صِل TP3 إلى دخل المرشح، وخرج المرشح إلى دخل مكبّر AC. اعرض الجيبية مع TP14 وارفع الكسب.', en: 'Demodulation: TP3 → LPF, LPF → AC amplifier. Display the sine and TP14; raise the gain.', set: { st2110: { acg: .15 }, cords: [['sin1', 'pamM'], ['p8', 'pamP'], ['pamS', 'lpfI'], ['lpfO', 'acI']], probes: [['st2110', 'tp15'], ['st2110', 'tp14']], scope: { tdiv: 2e-4, ch: [{ v: 1, pos: 2 }, { on: true, v: 1, pos: -1.5 }] } } },
    { ar: 'الجزء B (PPM): صِل <bdi>DC Output</bdi> إلى دخل PPM. راقب TP7 وحرّك مستوى DC.', en: 'Part B (PPM): DC Output → PPM input. Watch TP7 while turning the DC level.', set: { st2110: { dc: .2 }, cords: [['dc1', 'ppmM']], probes: [['st2110', 'p8'], ['st2110', 'tp7']], scope: { tdiv: 1e-5, hpos: 4, ch: [{ v: 5, pos: 1.5 }, { on: true, v: 5, pos: -2.5 }], trig: { src: 0, level: 2.5 } } },
      chk: { ar: 'نبضة 8 kHz على CH1 هي المرجع؛ التأخير ≈ 50 µs + 10 µs لكل فولت.', en: 'The 8 kHz pulse on CH1 is the reference; delay ≈ 50 µs + 10 µs per volt.' } },
    { ar: 'استبدل DC بالجيبية 1 kHz: النبضات تتقدم وتتأخر مع الجيبية (0.5 ms/div).', en: 'Replace the DC by the 1 kHz sine: the pulses move back and forth (0.5 ms/div).', set: { cords: [['sin1', 'ppmM']], probes: [['st2110', 'tp15'], ['st2110', 'tp7']], scope: { tdiv: 5e-5, ch: [{ v: 2, pos: 1.5 }, { on: true, v: 5, pos: -2.5 }], trig: { src: 0, level: 0 } } } },
    { ar: 'الجزء C (PWM): صِل الجيبية إلى <bdi>Modulation Signal Input</bdi>، ونبضات <bdi>64 kHz</bdi> إلى <bdi>Pulse Input</bdi>. راقب TP10.', en: 'Part C (PWM): sine → Modulation Signal Input, 64 kHz → Pulse Input. Watch TP10.', set: { cords: [['sin1', 'pwmM'], ['p64', 'pwmP']], probes: [['st2110', 'tp15'], ['st2110', 'tp10']], scope: { tdiv: 1e-4, ch: [{ v: 1, pos: 2 }, { on: true, v: 5, pos: -3.5 }], trig: { src: 0, level: 0 } } } },
    { ar: 'الاستعادة: صِل TP10 إلى المرشح، والمرشح إلى مكبّر AC. قارن TP14 بالجيبية.', en: 'Demodulation: TP10 → LPF → AC amplifier. Compare TP14 with the sine.', set: { st2110: { acg: .05 }, cords: [['sin1', 'pwmM'], ['p64', 'pwmP'], ['pwmO', 'lpfI'], ['lpfO', 'acI']], probes: [['st2110', 'tp15'], ['st2110', 'tp14']], scope: { tdiv: 2e-4, ch: [{ v: 1, pos: 2 }, { on: true, v: 1, pos: -2 }] } } }
  ] },
  { n: 6, tr: 'st2803', ar: 'التجربة 6: دلتا ودلتا المتكيّف وسيجما-دلتا', en: 'Experiment 6: delta, adaptive delta and sigma–delta', steps: [
    { ar: 'الجزء A: جيبية 500 Hz، INT. اعرض TP1 ثم TP2.', en: 'Part A: 500 Hz sine, INT. Display TP1 then TP2.', set: { st2803: { tech: 'DM', type: 'Sine', freq: 500, fs: 64e3, step: 1, chan: 'None' }, probes: [['st2803', 'tp2'], null], scope: { tdiv: 2e-4, ch: [{ v: .5, pos: 0 }, { on: false }], trig: { src: 0, level: 0 } } } },
    { ar: 'ساعة المعاينة TP3 مع الإشارة المعاينة TP4.', en: 'Sampling clock TP3 with the sampled signal TP4.', set: { probes: [['st2803', 'tp3'], ['st2803', 'tp4']], scope: { tdiv: 5e-5, ch: [{ v: 2, pos: 1 }, { on: true, v: .5, pos: -2 }], trig: { src: 1, level: 0 } } } },
    { ar: 'TP2 (CH1) مع خرج المكامل TP5 (CH2). غيّر GAIN CONTROL (حجم الخطوة).', en: 'TP2 (CH1) with the integrator TP5 (CH2). Change GAIN CONTROL (step size).', set: { probes: [['st2803', 'tp2'], ['st2803', 'tp5']], scope: { tdiv: 2e-4, ch: [{ v: .5, pos: 0 }, { on: true, v: .5, pos: 0 }], trig: { src: 0, level: 0 } } } },
    { ar: 'سلسلة البتات TP6 مع TP2.', en: 'Bit stream TP6 with TP2.', set: { probes: [['st2803', 'tp2'], ['st2803', 'tp6']], scope: { tdiv: 2e-4, ch: [{ v: .5, pos: 2 }, { on: true, v: 2, pos: -2 }] } } },
    { ar: 'التحميل الزائد للميل: أصغر خطوة، fs = 64 kHz، تردد 2 kHz. قارن TP2 و TP5 (جرّب أيضاً 16 kHz و 3 kHz).', en: 'Slope overload: smallest step, fs = 64 kHz, 2 kHz signal. Compare TP2 and TP5 (also try 16 kHz and 3 kHz).', set: { st2803: { step: 0, fs: 64e3, freq: 2000 }, probes: [['st2803', 'tp2'], ['st2803', 'tp5']], scope: { tdiv: 1e-4, ch: [{ v: .5, pos: 0 }, { on: true, v: .5, pos: 0 }] } } },
    { ar: 'ضوضاء الحبيبات: موجة مربعة؛ السلّم يتذبذب ±Δ على الأجزاء المستوية.', en: 'Granular noise: square wave; the staircase hunts ±Δ on the flat parts.', set: { st2803: { type: 'Square', freq: 500, fs: 64e3, step: 2 }, probes: [['st2803', 'tp2'], ['st2803', 'tp5']], scope: { tdiv: 2e-4 } } },
    { ar: 'الاستعادة بلا قناة: TP16 و TP18 و TP46. قارن TP46 بـ TP2.', en: 'Demodulation without channel: TP16, TP18 and TP46. Compare TP46 with TP2.', set: { st2803: { type: 'Sine', step: 1, chan: 'None' }, probes: [['st2803', 'tp2'], ['st2803', 'tp46']], scope: { tdiv: 2e-4, ch: [{ v: .5, pos: 1.5 }, { on: true, v: .5, pos: -1.5 }] } } },
    { ar: 'الجزء B: المخفِّف. CHANNEL SELECTION على Attenuator، والمفتاح S1 على 7.7 dB ثم 12 dB؛ قِس TP8 ثم خرج المكبّر TP9 (S2).', en: 'Part B: attenuator. CHANNEL SELECTION on Attenuator, S1 on 7.7 dB then 12 dB; measure TP8, then the amplifier output TP9 (S2).', set: { st2803: { tech: 'DM', chan: 'Attenuator', att: '7.7', amp: 'ON', type: 'Sine', freq: 500, fs: 64e3, step: 1 }, probes: [['st2803', 'tp7'], ['st2803', 'tp8']], scope: { tdiv: 1e-4, ch: [{ v: 2, pos: 2 }, { on: true, v: 1, pos: -2 }], trig: { src: 0, level: 0 } } } },
    { ar: 'قناة المرشح LPF: TP10 مع TP11؛ الحواف الحادة تصبح مدوّرة.', en: 'LPF channel: TP10 with TP11; the sharp edges are rounded.', set: { st2803: { chan: 'LPF' }, probes: [['st2803', 'tp10'], ['st2803', 'tp11']], scope: { tdiv: 5e-5, ch: [{ v: 2, pos: 2 }, { on: true, v: 2, pos: -2 }], trig: { src: 0, level: 0 } } } },
    { ar: 'الجزء B: القناة ضوضاء بمستوى 3. لاحظ أخطاء البتات وتشوّه TP46.', en: 'Part B: noise channel, level 3. Note the bit errors and the distorted TP46.', set: { st2803: { chan: 'Noise', nl: 3 }, probes: [['st2803', 'tp14'], ['st2803', 'tp46']], scope: { tdiv: 2e-4, ch: [{ v: 2, pos: 2 }, { on: true, v: .5, pos: -1.5 }], trig: { src: 1, level: 0 } } } },
    { ar: 'قارن البتات المرسلة TP7 مع البتات المستلمة TP17 لترى الأخطاء، وجرّب مستويات الضوضاء 1 و 2 و 3.', en: 'Compare the sent bits TP7 with the received bits TP17 to see the errors; try noise levels 1, 2 and 3.', set: { probes: [['st2803', 'tp7'], ['st2803', 'tp17']], scope: { tdiv: 5e-5, ch: [{ v: 2, pos: 2 }, { on: true, v: 2, pos: -2 }], trig: { src: 0, level: 0 } } } },
    { ar: 'الجزء C: ADM. TP19 مع المجمِّع TP22 عند 3 kHz وأصغر خطوة و fs = 64 kHz. بدّل التقنية إلى DM لتقارن: DM يتخلف و ADM يتبع.', en: 'Part C: ADM. TP19 with the accumulator TP22 at 3 kHz, smallest step, fs = 64 kHz. Switch the technique to DM to compare: DM falls behind, ADM follows.', set: { st2803: { tech: 'ADM', chan: 'None', freq: 3000, fs: 64e3, step: 0 }, probes: [['st2803', 'tp19'], ['st2803', 'tp22']], scope: { tdiv: 1e-4, ch: [{ v: .5, pos: 0 }, { on: true, v: .5, pos: 0 }], trig: { src: 0, level: 0 } } } },
    { ar: 'مفكِّك ADM: TP27 مع الخرج النهائي TP46.', en: 'ADM demodulator: TP27 with the final output TP46.', set: { probes: [['st2803', 'tp27'], ['st2803', 'tp46']], scope: { tdiv: 1e-4, ch: [{ v: .5, pos: 1.5 }, { on: true, v: .5, pos: -1.5 }], trig: { src: 1, level: 0 } } } },
    { ar: 'ΣΔ من الرتبة الأولى: TP28 مع البتات TP33 (كثافة الواحدات تتبع الدخل) ثم المفكِّك TP35.', en: 'First-order ΣΔ: TP28 with the bits TP33 (density of 1s follows the input), then the decimator TP35.', set: { st2803: { tech: 'SD1', freq: 500, fs: 64e3 }, probes: [['st2803', 'tp28'], ['st2803', 'tp33']], scope: { tdiv: 2e-4, ch: [{ v: .5, pos: 2 }, { on: true, v: 2, pos: -2 }] } } },
    { ar: 'مخرج المفكِّك TP35 مقابل الدخل TP28.', en: 'Decimator output TP35 against the input TP28.', set: { probes: [['st2803', 'tp28'], ['st2803', 'tp35']], scope: { tdiv: 2e-4, ch: [{ v: .5, pos: 1.5 }, { on: true, v: .5, pos: -1.5 }], trig: { src: 0, level: 0 } } } },
    { ar: 'ΣΔ من الرتبة الثانية: TP41 مع البتات TP42 ثم المفكِّك TP44. أطفئ الجهاز.', en: 'Second-order ΣΔ: TP41 with the bits TP42, then the decimator TP44. Switch off.', set: { st2803: { tech: 'SD2' }, probes: [['st2803', 'tp36'], ['st2803', 'tp44']], scope: { tdiv: 2e-4, ch: [{ v: .5, pos: 1.5 }, { on: true, v: .5, pos: -1.5 }], trig: { src: 0, level: 0 } } } }
  ] },
  { n: 7, tr: 'st2808', ar: 'التجربة 7: QPSK و OQPSK و DQPSK', en: 'Experiment 7: QPSK, OQPSK and DQPSK', steps: [
    { ar: 'نمط 8 بت و 2 kHz. TP1 (الساعة) مع TP2 (البيانات). اكتب النمط.', en: '8-bit pattern, 2 kHz. TP1 (clock) with TP2 (data). Write down the pattern.', set: { st2808: { bits: 8, clk: 2e3, tech: 'QPSK' }, probes: [['st2808', 'tp1'], ['st2808', 'tp2']], scope: { tdiv: 5e-4, ch: [{ v: 2, pos: 1.5 }, { on: true, v: 2, pos: -2.5 }], trig: { src: 1, level: 1 } } } },
    { ar: 'TP2 مع TP3 ثم TP2 مع TP4: البتات الزوجية والفردية، كل منها لمدة بتّين.', en: 'TP2 with TP3, then TP2 with TP4: even and odd bits, each held two bit periods.', set: { probes: [['st2808', 'tp2'], ['st2808', 'tp3']] } },
    { ar: 'الحاملان cos (TP5) و sin (TP6): فرق 90°.', en: 'Carriers cos (TP5) and sin (TP6): 90° apart.', set: { probes: [['st2808', 'tp5'], ['st2808', 'tp6']], scope: { tdiv: 1e-4, ch: [{ v: .5, pos: 0 }, { on: true, v: .5, pos: 0 }], trig: { src: 0, level: 0 } } } },
    { ar: 'TP3 مع خرج QPSK (TP9): حدّد لحظات قفز الطور وقفزة 180°.', en: 'TP3 with the QPSK output TP9: mark the phase jumps and a 180° jump.', set: { probes: [['st2808', 'tp3'], ['st2808', 'tp9']], scope: { tdiv: 5e-4, ch: [{ v: 2, pos: 2 }, { on: true, v: 1, pos: -2 }], trig: { src: 0, level: 0 } } } },
    { ar: 'المستقبل: خرج المكاملات TP14 و TP15.', en: 'Receiver: integrator outputs TP14 and TP15.', set: { probes: [['st2808', 'tp14'], ['st2808', 'tp15']], scope: { tdiv: 5e-4, ch: [{ v: 1, pos: 2 }, { on: true, v: 1, pos: -2 }] } } },
    { ar: 'TP2 مع TP18: البيانات المستعادة مع تأخير؛ قِسه.', en: 'TP2 with TP18: the recovered data, delayed; measure the delay.', set: { probes: [['st2808', 'tp2'], ['st2808', 'tp18']], scope: { tdiv: 5e-4, ch: [{ v: 2, pos: 1.5 }, { on: true, v: 2, pos: -2.5 }], trig: { src: 0, level: 0 } } } },
    { ar: 'الجزء B: OQPSK. TP20 مع TP21 (إزاحة بت واحد)، ثم TP26 بلا قفزات 180°.', en: 'Part B: OQPSK. TP20 with TP21 (one-bit offset), then TP26 with no 180° jumps.', set: { st2808: { tech: 'OQPSK' }, probes: [['st2808', 'tp20'], ['st2808', 'tp21']], scope: { tdiv: 5e-4, ch: [{ v: 2, pos: 1.5 }, { on: true, v: 2, pos: -2.5 }], trig: { src: 0, level: 0 } } } },
    { ar: 'خرج OQPSK على TP26 مع TP20: لا توجد قفزة 180°؛ كل قفزة ±90°.', en: 'OQPSK output TP26 with TP20: no 180° jump; every jump is ±90°.', set: { probes: [['st2808', 'tp20'], ['st2808', 'tp26']], scope: { tdiv: 5e-4, ch: [{ v: 2, pos: 2 }, { on: true, v: 1, pos: -2 }], trig: { src: 0, level: 0 } } } },
    { ar: 'DQPSK: TP38 مع TP40 و TP39 مع TP41؛ تحقق من الترميز التفاضلي.', en: 'DQPSK: TP38 with TP40 and TP39 with TP41; check the differential encoding.', set: { st2808: { tech: 'DQPSK' }, probes: [['st2808', 'tp38'], ['st2808', 'tp40']] } }
  ] },
  { n: 8, tr: 'st2137', ar: 'التجربة 8: ASK و FSK و BPSK', en: 'Experiment 8: ASK, FSK and BPSK', steps: [
    { ar: 'ASK: TP1 (البيانات) مع TP17 (الإشارة المضمَّنة). عدّ دورات الحامل في البت.', en: 'ASK: TP1 (data) with TP17 (modulated). Count carrier cycles per bit.', set: { st2137: { sch: 'ASK', rate: 2e3 }, probes: [['st2137', 'tp1'], ['st2137', 'tp17']], scope: { tdiv: 5e-4, ch: [{ v: 5, pos: 1.5 }, { on: true, v: 1, pos: -2 }], trig: { src: 0, level: 2.5 } } } },
    { ar: 'المستقبل: TP22 (خرج المضاعف، تموّج بضعف التردد) و TP23 (بعد المرشح).', en: 'Receiver: TP22 (multiplier, double-frequency ripple) and TP23 (after the LPF).', set: { probes: [['st2137', 'tp22'], ['st2137', 'tp23']], scope: { ch: [{ v: 1, pos: 2 }, { on: true, v: 1, pos: -2 }], trig: { src: 1, level: .8 } } } },
    { ar: 'TP1 مع TP33: البيانات المستعادة وتأخيرها.', en: 'TP1 with TP33: the recovered data and its delay.', set: { probes: [['st2137', 'tp1'], ['st2137', 'tp33']], scope: { ch: [{ v: 5, pos: 1.5 }, { on: true, v: 5, pos: -2.5 }] } } },
    { ar: 'FSK: قِس f1 و f0 على TP17.', en: 'FSK: measure f1 and f0 on TP17.', set: { st2137: { sch: 'FSK' }, probes: [['st2137', 'tp1'], ['st2137', 'tp17']], scope: { ch: [{ v: 5, pos: 1.5 }, { on: true, v: 1, pos: -2 }] } } },
    { ar: 'BPSK: كبّر حول انتقال بت لترى انعكاس الطور 180°.', en: 'BPSK: zoom around a bit transition to see the 180° phase reversal.', set: { st2137: { sch: 'BPSK' }, probes: [['st2137', 'tp1'], ['st2137', 'tp17']], scope: { tdiv: 2e-4, ch: [{ v: 5, pos: 1.5 }, { on: true, v: 1, pos: -2 }] } } },
    { ar: 'الكوكبة: X–Y على TP6 (X) و TP10 (Y): نقطتان متقابلتان.', en: 'Constellation: X–Y on TP6 (X) and TP10 (Y): two opposite points.', set: { probes: [['st2137', 'tp6'], ['st2137', 'tp10']], scope: { xy: true, ch: [{ v: .5, pos: 0 }, { on: true, v: .5, pos: 0 }] } } }
  ] },
  { n: 9, tr: 'st2804', ar: 'التجربة 9: TDM-PCM', en: 'Experiment 9: TDM-PCM', steps: [
    { ar: 'الجزء A (قناتان): المولّد 1 جيبية 500 Hz والمولّد 2 مربعة 1 kHz. TP5 و TP10.', en: 'Part A (two channels): generator 1 sine 500 Hz, generator 2 square 1 kHz. TP5 and TP10.', set: { st2804: { nch: 2, fs: 8e3, g: [{ type: 'Sine', f: 500 }, { type: 'Square', f: 1000 }, { type: 'Sine', f: 1500 }, { type: 'Sine', f: 2000 }] }, probes: [['st2804', 'tp5'], ['st2804', 'tp10']], scope: { tdiv: 5e-4, ch: [{ v: 1, pos: 2 }, { on: true, v: 1, pos: -2 }], trig: { src: 0, level: 0 } } } },
    { ar: 'fs = 8 kHz: ساعة المعاينة TP6 مع الإشارة المعاينة TP7.', en: 'fs = 8 kHz: sampling clock TP6 with the sampled signal TP7.', set: { probes: [['st2804', 'tp6'], ['st2804', 'tp7']], scope: { tdiv: 2e-4, ch: [{ v: 5, pos: 1 }, { on: true, v: 1, pos: -2 }], trig: { src: 1, level: 0 } } } },
    { ar: 'ساعة المعاينة TP6 (للتزامن) مع خرج PCM على TP9: اقرأ كلمة من 8 بتات. يُظهر TP8 ثماني نبضات لكل عينة.', en: 'Sampling clock TP6 (trigger) with the PCM output TP9: read one 8-bit word. TP8 shows eight pulses per sample.', set: { probes: [['st2804', 'tp6'], ['st2804', 'tp9']], scope: { tdiv: 2e-5, hpos: 4, ch: [{ v: 5, pos: 1.5 }, { on: true, v: 5, pos: -2.5 }], trig: { src: 0, level: 2.5 } } } },
    { ar: 'الإطار TP26 مع CLOCK1: بت الإطار ثم كلمتان (17 بتاً).', en: 'Frame TP26 with CLOCK1: framing bit then two words (17 bits).', set: { probes: [['st2804', 'clk1'], ['st2804', 'tp26']], scope: { tdiv: 2e-5, hpos: 4, ch: [{ v: 5, pos: 1.5 }, { on: true, v: 5, pos: -2.5 }], trig: { src: 0, level: 2.5 } } } },
    { ar: 'كاشف الإطار: TP27 مع CLOCK2؛ الإطار بعد إزالة بت الإطار (16 بتاً).', en: 'Frame detector: TP27 with CLOCK2; the frame after the framing bit is removed (16 bits).', set: { probes: [['st2804', 'clk2'], ['st2804', 'tp27']], scope: { tdiv: 2e-5, hpos: 4, ch: [{ v: 5, pos: 1.5 }, { on: true, v: 5, pos: -2.5 }], trig: { src: 0, level: 2.5 } } } },
    { ar: 'المستقبل: قارن TP31 مع TP5 و TP34 مع TP10.', en: 'Receiver: compare TP31 with TP5 and TP34 with TP10.', set: { probes: [['st2804', 'tp5'], ['st2804', 'tp31']], scope: { tdiv: 5e-4, ch: [{ v: 1, pos: 2 }, { on: true, v: 1, pos: -2 }], trig: { src: 0, level: 0 } } } },
    { ar: 'الجزء B: أربع قنوات؛ عدّ 33 بتاً في الإطار على TP26.', en: 'Part B: four channels; count 33 bits per frame on TP26.', set: { st2804: { nch: 4 }, probes: [['st2804', 'clk1'], ['st2804', 'tp26']], scope: { tdiv: 2e-5, hpos: 4, ch: [{ v: 5, pos: 1.5 }, { on: true, v: 5, pos: -2.5 }], trig: { src: 0, level: 2.5 } } } }
  ] }
];
/* ---------- user interface ---------- */
const ORDER = ['st2201', 'st2202', 'st2203', 'st2110', 'st2803', 'st2808', 'st2137', 'st2804'];
const IMG_BASE = (window.CLAB_IMG || '/vlab/img/comm/');
const DEF = {};
UI.step = -1;
const $ = (s, r) => (r || document).querySelector(s);
const el = (tag, attrs, html) => { const e = document.createElement(tag); if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]); if (html != null) e.innerHTML = html; return e; };
const SV = 'http://www.w3.org/2000/svg';
const sv = (tag, attrs) => { const e = document.createElementNS(SV, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };

function saveState() { try { localStorage.setItem('clab-state', JSON.stringify({ S, cords: UI.cords, probes: UI.probes, tr: UI.tr, ex: ($('#clExp') || {}).value, step: UI.step, pow: UI.pow, snd: UI.snd, sc: { ch: SC.ch, tdiv: SC.tdiv, trig: SC.trig, xy: SC.xy, adv: SC.adv } })); } catch (e) { } }
function loadState() {
  try {
    const j = JSON.parse(localStorage.getItem('clab-state') || 'null'); if (!j) return;
    for (const k in j.S) if (S[k]) Object.assign(S[k], j.S[k]);
    UI.cords = j.cords || {}; UI.probes = (j.probes || [null, null]).map(p => p && T[p.tr] && T[p.tr].pt[p.id] ? p : null);
    if (j.tr && T[j.tr]) UI.tr = j.tr;
    UI.savedEx = j.ex; UI.savedStep = j.step == null ? -1 : j.step;
    if (j.sc) { SC.ch = j.sc.ch.map(c => Object.assign({ auto: true }, c)); SC.tdiv = j.sc.tdiv; SC.trig = j.sc.trig; SC.xy = j.sc.xy; SC.adv = !!j.sc.adv; }
    if (j.pow) UI.pow = j.pow; if (j.snd != null) UI.snd = j.snd;
  } catch (e) { }
}

function build(root) {
  root.innerHTML = `
  <div class="cl-rot" id="clRot" hidden><div><b>📱↻ ${L('لُفّ الموبايل بالعرض', 'Turn your phone sideways')}</b>
    <p>${L('الجهاز وراسم الإشارة يظهران كاملين ومتجاورين عندما تمسك الموبايل بالعرض. اضغط «ملء الشاشة» للحصول على أكبر مساحة.', 'The trainer and the oscilloscope fit side by side when you hold the phone sideways. Tap “Full screen” for the most room.')}</p>
    <button type="button" class="cl-t hi" id="clRotFs">⛶ ${L('ملء الشاشة', 'Full screen')}</button> <button type="button" class="cl-t" id="clRotNo">${L('متابعة بالطول', 'Continue upright')}</button></div></div>
  <div class="cl-tabs" id="clTabs"></div>
  <div class="cl-row">
    <label class="cl-exp">🧪 ${L('التجربة', 'Experiment')} <select id="clExp"></select></label>
    <button type="button" class="cl-t cl-pow" id="clPow"></button>
    <button type="button" class="cl-t" id="clSnd"></button>
    <button type="button" class="cl-t hi" id="clAuto" title="">⚡ ${L('توصيل تلقائي', 'Auto-wire')}</button>
    <button type="button" class="cl-t" id="clClear">🗑️ ${L('إزالة الأسلاك', 'Remove cords')}</button>
    <button type="button" class="cl-t" id="clCheck">✔ ${L('تحقق من توصيلي', 'Check my wiring')}</button>
    <button type="button" class="cl-t" id="clUndo">↶ ${L('تراجع', 'Undo')}</button>
    <button type="button" class="cl-t" id="clReset">↺ ${L('إعادة ضبط الجهاز', 'Reset trainer')}</button>
  </div>
  <div class="cl-info" id="clInfo"></div>
  <details class="cl-proc" id="clProc" open><summary>📋 ${L('الإجراءات (Procedure)', 'Procedure')} <span id="clProg"></span></summary>
    <div class="cl-steps" id="clSteps"></div>
    <div class="cl-nav"><button type="button" class="cl-t" id="clPrev">${L('▶ السابقة', '◀ Previous')}</button><span id="clDid"></span><button type="button" class="cl-t hi" id="clNext">${L('التالية ◀', 'Next ▶')}</button></div>
  </details>
  <div class="cl-tools" id="clTools">
    <button type="button" data-tool="ch1" class="cl-t ch1">🟡 ${L('مجس CH1', 'CH1 probe')}</button>
    <button type="button" data-tool="ch2" class="cl-t ch2">🔵 ${L('مجس CH2', 'CH2 probe')}</button>
    <button type="button" data-tool="cord" class="cl-t cord">🔴 ${L('سلك توصيل', 'Patch cord')}</button>
    <button type="button" data-tool="del" class="cl-t">✖ ${L('إزالة', 'Remove')}</button>
    <button type="button" id="clListen" class="cl-t">🔊 ${L('استمع', 'Listen')}</button>
    <span class="cl-hint" id="clHint"></span>
  </div>
  <div class="cl-work">
    <div class="cl-frame" id="clFrame">
      <div class="cl-zoom">
        <button type="button" data-z="in" title="Zoom in" aria-label="Zoom in">＋</button>
        <button type="button" data-z="out" title="Zoom out" aria-label="Zoom out">－</button>
        <button type="button" data-z="fit" title="Fit" aria-label="Fit">⤢</button>
        <button type="button" data-z="fs" title="Full screen" aria-label="Full screen">⛶</button>
        <i id="clZv"></i><span class="cl-zt">${L('اسحب بإصبعين للتكبير · Ctrl + عجلة الفأرة', 'Pinch or Ctrl + wheel to zoom')}</span>
      </div>
      <div class="cl-stage" id="clStage"><svg id="clPanel"></svg></div><div class="cl-tip" id="clTip"></div>
      <section class="cl-ctl"><h3>🎛️ ${L('أدوات الجهاز', 'Trainer controls')} <small>${L('— غيّر وشاهد الأثر على اللوحة والأوسيلوسكوب مباشرة', '— change and watch the panel and the oscilloscope react')}</small></h3><div id="clCtrls"></div></section>
    </div>
    <section class="cl-card cl-scope">
      <div class="cl-pb" id="clPb"></div>
      <canvas id="clScope" width="1000" height="560"></canvas>
      <div class="cl-sauto" id="clSauto"></div>
      <div class="cl-sctl" id="clSctl" hidden></div>
      <table class="cl-meas" id="clMeas"></table>
      <div class="cl-rec"><button type="button" class="cl-t hi" id="clRec">➕ ${L('سجّل قياس هذه الخطوة', 'Record this step')}</button><button type="button" class="cl-t" data-xr="snap">📸 ${L('لقطة', 'Snapshot')} <small class="xshotn"></small></button><button type="button" class="cl-t" data-xr="xls">📊 Excel</button><button type="button" class="cl-t hi" data-xr="rep" style="background:#1f7a4d;color:#fff">📄 ${L('تقرير التجربة', 'Experiment report')}</button><button type="button" class="cl-t" id="clRecClr">↺ ${L('مسح القياسات', 'Clear readings')}</button></div>
      <table class="cl-meas" id="clRows"></table>
    </section>
  </div>`;
  const tabs = $('#clTabs');
  for (const id of ORDER) {
    const b = el('button', { type: 'button', 'data-tr': id, class: 'cl-tab' }, `${L(T[id].name.ar, T[id].name.en)}<small>${L('تجربة ', 'Exp. ')}${T[id].exps.join('، ')}</small>`);
    b.onclick = () => { setTrainer(id); }; tabs.appendChild(b);
  }
  const ex = $('#clExp');
  fillExp();
  ex.onchange = () => { UI.step = -1; const e = EXPS.find(x => x.n == ex.value); if (e) { setTrainer(e.tr); goStep(0); } else renderSteps(); };
  $('#clTools').addEventListener('click', ev => {
    const b = ev.target.closest('[data-tool]'); if (!b) return;
    UI.tool = b.dataset.tool; UI.cordFrom = null; renderTools(); renderPanel();
  });
  $('#clClear').onclick = () => { pushUndo(); UI.cords[UI.tr] = []; saveState(); renderPanel(); refreshInfo(); };
  $('#clAuto').onclick = autoWire;
  $('#clPow').onclick = () => setPower(UI.tr, !isOn(UI.tr));
  $('#clSnd').onclick = () => { UI.snd = !UI.snd; renderPowBtns(); saveState(); if (UI.snd) sfx('click'); };
  $('#clReset').onclick = () => { pushUndo(); if (DEF[UI.tr]) Object.assign(S[UI.tr], JSON.parse(DEF[UI.tr])); UI.cords[UI.tr] = []; UI.probes = UI.probes.map(p => p && p.tr === UI.tr ? null : p); UI.step = -1; saveState(); renderPanel(); renderCtrls(); renderSteps(); };
  $('#clPrev').onclick = () => goStep(Math.max(0, UI.step - 1));
  $('#clNext').onclick = () => { const e = curExp(); if (e) goStep(Math.min(e.steps.length - 1, UI.step + 1)); };
  $('#clListen').onclick = listen;
  root.querySelector('.cl-zoom').addEventListener('click', ev => { const b = ev.target.closest('[data-z]'); if (b) zoomCmd(b.dataset.z); });
  $('#clRotNo').onclick = () => { UI.rotOff = true; checkRotate(); };
  $('#clRotFs').onclick = () => { UI.rotOff = true; goFull(); checkRotate(); };
  addEventListener('resize', () => { checkRotate(); fitZoom(true); });
  document.addEventListener('fullscreenchange', () => { root.classList.toggle('cl-fs', document.fullscreenElement === root); setTimeout(() => fitZoom(), 60); });
  setupPinch();
  { const cv = $('#clScope'); let drag = -1;
    const fx = e => { const r = cv.getBoundingClientRect(), g = SC.geo || { gx: 30, gw: cv.width - 60 }; return clamp(((e.clientX - r.left) * cv.width / r.width - g.gx) / g.gw, 0, 1); };
    cv.addEventListener('pointerdown', e => { if (!SC.cur) return; const x = fx(e); drag = Math.abs(x - SC.cur[0]) < Math.abs(x - SC.cur[1]) ? 0 : 1; SC.cur[drag] = x; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', e => { if (drag >= 0) SC.cur[drag] = fx(e); });
    cv.addEventListener('pointerup', () => { drag = -1; }); }
  $('#clPanel').addEventListener('click', panelTap);
  addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); doUndo(); } });
  $('#clUndo').onclick = doUndo; $('#clCheck').onclick = checkWiring;
  addEventListener('keydown', e => { if (e.key === 'Escape' && SC.big) setBig(false); });
  buildScopeCtl();
  $('#clSauto').onclick = ev => {
    const a = ev.target.closest('[data-s]'); if (!a) return; const k = a.dataset.s;
    if (k === 'son') {
      SON.ch = SON.ch === -1 ? 0 : SON.ch === 0 ? 1 : -1;
      if (SON.ch >= 0) { try { sonNodes(); SON.next = 0; sonUpdate(); } catch (e) { SON.ch = -1; } if (!UI.sonTold) { UI.sonTold = 1; flashHint(L('صوت الإشارة: الحِدّة تتبع التردد، والعلوّ يتبع السعة، والوشيش يتبع الضوضاء، والارتجاف يتبع التضمين. إشارات الصوت (أقل من 5 kHz) تُسمع كما هي.', 'Signal sound: pitch follows frequency, loudness follows amplitude, hiss follows noise, wobble follows modulation. Audio-band signals (below 5 kHz) play as they are.')); } }
      else sonStop();
      sonButton(); return;
    }
    if (k === 'big') { setBig(!SC.big); return; }
    if (k === 'adv') { SC.adv = !SC.adv; setTimeout(() => fitZoom(true), 0); }
    else { const i = +k.slice(1); SC.ch[i].auto = !SC.ch[i].auto; if (SC.ch[i].auto) { SC.ch[i].on = true; autoV(i); } }
    renderSauto(); updScopeCtl(); saveState();
  };
  renderSauto(); renderPowBtns();
  setTrainer(UI.tr || 'st2201');
  checkRotate();
  if (innerHeight < 520) $('#clProc').open = false;
}
function fillExp() { const ex = $('#clExp'), v = ex.value; ex.innerHTML = ''; ex.appendChild(el('option', { value: '' }, '—')); for (const e of EXPS) ex.appendChild(el('option', { value: e.n }, lang() === 'ar' ? e.ar : e.en)); ex.value = v; }
const curExp = () => EXPS.find(x => x.n == $('#clExp').value);
/* auto-wire: perform the selected procedure step (or the first one) in full */
function autoWire() {
  const e = curExp() || EXPS.find(x => x.tr === UI.tr || T[UI.tr].exps.includes(x.n));
  if (!e) return;
  if ($('#clExp').value != e.n) { $('#clExp').value = e.n; }
  goStep(UI.step >= 0 ? UI.step : 0);
}
function goStep(i) {
  const e = curExp(); if (!e) return;
  const used = new Set([e.tr]); for (let k = 0; k <= i; k++) { const p = (e.steps[k].set || {}).probes; if (p) p.forEach(q => q && used.add(q[0])); }
  let woke = false; used.forEach(id => { if (!isOn(id)) { UI.pow[id] = true; woke = true; } });
  if (woke) { sfx('on'); renderPowBtns(); }
  for (let k = 0; k < i; k++) applyStep(e.steps[k], true);
  UI.step = i; applyStep(e.steps[i]); renderSteps();
  const li = document.querySelectorAll('#clSteps li')[i]; if (li) li.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
/* ----- zoom, full screen, rotate prompt ----- */
const Z = { z: 1, fitZ: 1, user: false };
function fitZoom(keep) {
  const st = $('#clStage'), tr = T[UI.tr]; if (!st || !tr) return;
  const W = st.clientWidth, nat = W * tr.h / tr.w, root = $('#clab') || document.body;
  const big = root.classList.contains('cl-fs') || (matchMedia('(orientation:landscape) and (max-height:520px)').matches);
  const maxH = big ? innerHeight - 70 - 110 : Math.max(240, innerHeight * 0.62);
  const H = Math.min(nat, maxH); st.style.height = Math.round(H) + 'px';
  Z.fitZ = Math.min(1, H / nat);
  if (!keep || !Z.user) { Z.z = Z.fitZ; Z.user = false; }
  applyZoom();
}
function applyZoom(cx, cy) {
  const st = $('#clStage'), svg = $('#clPanel'); if (!st || !svg) return;
  const old = svg.getBoundingClientRect().width || 1;
  svg.style.width = (Z.z * 100) + '%';
  const nw = svg.getBoundingClientRect().width || 1;
  if (cx != null) { const r = nw / old; st.scrollLeft = (st.scrollLeft + cx) * r - cx; st.scrollTop = (st.scrollTop + cy) * r - cy; }
  const zv = $('#clZv'); if (zv) zv.textContent = Math.round(Z.z / Z.fitZ * 100) + '%';
}
function zoomCmd(c) {
  const st = $('#clStage');
  if (c === 'in') { Z.z = Math.min(Z.z * 1.3, 5); Z.user = true; applyZoom(st.clientWidth / 2, st.clientHeight / 2); }
  else if (c === 'out') { Z.z = Math.max(Z.z / 1.3, Z.fitZ * 0.6); Z.user = true; applyZoom(st.clientWidth / 2, st.clientHeight / 2); }
  else if (c === 'fit') { Z.user = false; fitZoom(); }
  else if (c === 'fs') goFull();
}
function goFull() {
  const root = $('#clab');
  try {
    if (document.fullscreenElement) { document.exitFullscreen(); return; }
    const p = root.requestFullscreen ? root.requestFullscreen() : root.webkitRequestFullscreen ? root.webkitRequestFullscreen() : null;
    if (!p) { root.classList.toggle('cl-fs'); setTimeout(fitZoom, 60); return; }
    Promise.resolve(p).then(() => { try { screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => { }); } catch (e) { } }).catch(() => { root.classList.toggle('cl-fs'); setTimeout(fitZoom, 60); });
  } catch (e) { root.classList.toggle('cl-fs'); setTimeout(fitZoom, 60); }
}
function checkRotate() {
  const r = $('#clRot'); if (!r) return;
  const phone = Math.min(screen.width, screen.height) < 600 && (matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window);
  r.hidden = !(phone && innerHeight > innerWidth && !UI.rotOff);
}
function setupPinch() {
  const st = $('#clStage'), pts = new Map(); let d0 = 0, z0 = 1;
  st.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') pts.set(e.pointerId, e); if (pts.size === 2) { const [a, b] = [...pts.values()]; d0 = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); z0 = Z.z; } });
  st.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, e);
    if (pts.size === 2 && d0 > 0) {
      const [a, b] = [...pts.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), r = st.getBoundingClientRect();
      Z.z = clamp(z0 * d / d0, Z.fitZ * 0.6, 5); Z.user = true; applyZoom((a.clientX + b.clientX) / 2 - r.left, (a.clientY + b.clientY) / 2 - r.top); e.preventDefault();
    }
  }, { passive: false });
  const up = e => { pts.delete(e.pointerId); if (pts.size < 2) d0 = 0; };
  st.addEventListener('pointerup', up); st.addEventListener('pointercancel', up);
  st.addEventListener('wheel', e => { if (!e.ctrlKey) return; e.preventDefault(); const r = st.getBoundingClientRect(); Z.z = clamp(Z.z * (e.deltaY < 0 ? 1.12 : 1 / 1.12), Z.fitZ * 0.6, 5); Z.user = true; applyZoom(e.clientX - r.left, e.clientY - r.top); }, { passive: false });
}
function renderTools() {
  document.querySelectorAll('#clTools [data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === UI.tool));
  const tr = T[UI.tr], hasSock = Object.values(tr.pt).some(p => p.k);
  $('#clTools [data-tool=cord]').style.display = hasSock ? '' : 'none';
  $('#clClear').style.display = hasSock ? '' : 'none';
  $('#clListen').style.display = tr.audio ? '' : 'none';
  const h = { ch1: L('اضغط على نقطة فحص لوضع مجس CH1 عليها.', 'Tap a test point to put the CH1 probe on it.'), ch2: L('اضغط على نقطة فحص لوضع مجس CH2 عليها.', 'Tap a test point to put the CH2 probe on it.'),
    cord: UI.cordFrom ? L('اضغط على المقبس الثاني.', 'Tap the second socket.') : L('اضغط على مقبس (معيّن) ثم على مقبس آخر.', 'Tap a socket (diamond), then another socket.'), del: L('اضغط على سلك أو مجس لإزالته.', 'Tap a cord or a probe to remove it.') }[UI.tool];
  $('#clHint').innerHTML = h;
}
function setTrainer(id) {
  UI.tr = id; UI.cordFrom = null;
  document.querySelectorAll('.cl-tab').forEach(b => b.classList.toggle('on', b.dataset.tr === id));
  const ex = $('#clExp'); const cur = EXPS.find(x => x.n == ex.value);
  if (!cur || (cur.tr !== id && !(cur.n === 2 && id === 'st2201') && !(cur.n === 3 && id === 'st2202'))) { const e = EXPS.find(x => x.tr === id) || EXPS.find(x => T[id].exps.includes(x.n)); ex.value = e ? e.n : ''; }
  Z.user = false; renderTools(); renderPowBtns(); renderPanel(); renderCtrls(); renderSteps(); refreshInfo(); saveState(); setTimeout(() => fitZoom(), 0);
}
function renderSteps() {
  const box = $('#clSteps'), e = curExp();
  box.innerHTML = '';
  if (!e) { $('#clProg').innerHTML = ''; return; }
  $('#clProg').innerHTML = UI.step >= 0 ? L(`— الخطوة ${UI.step + 1} من ${e.steps.length}`, `— step ${UI.step + 1} of ${e.steps.length}`) : L(`— ${e.steps.length} خطوات`, `— ${e.steps.length} steps`);
  const ol = el('ol', { class: 'cl-ol' });
  e.steps.forEach((s, i) => {
    const li = el('li', { class: i === UI.step ? 'cur' : i < UI.step ? 'done' : '' }, `<span class="cl-sn">${i + 1}</span><div>${L(s.ar, s.en)}${s.chk ? `<div class="cl-chk">✔ ${L(s.chk.ar, s.chk.en)}</div>` : ''}</div>`);
    const b = el('button', { type: 'button', class: 'cl-go' }, `▶ ${L('طبّق', 'Apply')}`);
    b.onclick = () => goStep(i);
    li.prepend(b); ol.appendChild(li);
  });
  box.appendChild(ol);
}
function applyStep(s, quiet) {
  const st = s.set || {};
  const prevC = JSON.stringify(UI.cords), prevP = JSON.stringify(UI.probes);
  for (const k in st) if (S[k]) Object.assign(S[k], JSON.parse(JSON.stringify(st[k])));
  let tr = null;
  if (st.probes) { UI.probes = st.probes.map(p => p ? { tr: p[0], id: p[1] } : null); tr = (st.probes.find(p => p) || [])[0]; }
  if (st.cords) { const trc = Object.keys(T).find(k => Object.values(st.cords).flat().every(sk => T[k].pt[sk])); if (trc) UI.cords[trc] = st.cords.map(c => [c[0], c[1]]); }
  if (st.scope) {
    const o = st.scope;
    if (o.tdiv) SC.tdiv = o.tdiv; if (o.xy != null) SC.xy = o.xy; else if (o.tdiv) SC.xy = false;
    SC.hpos = o.hpos || 0;
    if (o.ch) o.ch.forEach((c, i) => Object.assign(SC.ch[i], { on: true, cpl: 'DC' }, c));
    if (o.trig) Object.assign(SC.trig, o.trig);
  }
  if (quiet) return;
  UI.fresh = { cords: JSON.stringify(UI.cords) !== prevC, probes: JSON.stringify(UI.probes) !== prevP, t: Date.now() };
  const did = []; if (st.cords) did.push(L(`🔴 ${st.cords.length} أسلاك`, `🔴 ${st.cords.length} cords`)); UI.probes.forEach((p, i) => { if (p) did.push(`${i ? '🔵' : '🟡'} CH${i + 1} → ${T[p.tr].pt[p.id].n}`); });
  const dd = $('#clDid'); if (dd) dd.innerHTML = did.join(' · ');
  const targetTr = (st.probes && st.probes[1] && st.probes[1][0]) || tr || UI.tr;
  if (targetTr !== UI.tr) setTrainer(targetTr); else { renderPanel(); renderCtrls(); }
  fitChannels(st.scope);
  UI.pkey = probeKey(); renderSauto();
  updScopeCtl(); saveState();
}
/* keep a guided step's traces on the screen */
function fitChannels(o) {
  const span = SC.tdiv * 10, both = SC.ch[0].on && SC.ch[1].on && UI.probes[0] && UI.probes[1];
  for (let c = 0; c < 2; c++) {
    if (!SC.ch[c].on || !UI.probes[c]) continue;
    const s = probeSig(c); if (!s) continue;
    G.frame++; G.tA = 3; G.tB = 3 + span * 1.2 + 0.006;
    const m = measure(s, 3, Math.max(span, 1e-3)); if (!m || !isFinite(m.vpp)) continue;
    const room = SC.xy ? 7.6 : both ? 3.6 : 7.2, top = SC.xy ? 3.8 : 3.9;
    const ok = v => (m.vmax / v + SC.ch[c].pos) <= top && (m.vmin / v + SC.ch[c].pos) >= -top;
    if (ok(SC.ch[c].v)) continue;
    SC.ch[c].v = VDIV.find(v => m.vpp / v <= room) || 10;
    if (SC.xy) SC.ch[c].pos = 0; else { const ctr = both ? (c ? -2 : 2) : 0; SC.ch[c].pos = +(ctr - (m.vmax + m.vmin) / 2 / SC.ch[c].v).toFixed(1); }
  }
}
/* ----- power switch & sounds ----- */
const isOn = id => UI.pow[id] === true;            // every trainer starts switched off
function renderPowBtns() {
  const b = $('#clPow'), on = isOn(UI.tr); if (!b) return;
  b.innerHTML = on ? `⏻ ${L('مشغّل', 'ON')}` : `⏻ ${L('مطفأ', 'OFF')}`; b.classList.toggle('off', !on);
  b.title = on ? L('اضغط لإطفاء الجهاز', 'Switch the trainer off') : L('اضغط لتشغيل الجهاز', 'Switch the trainer on');
  const s = $('#clSnd'); if (s) { s.innerHTML = UI.snd ? '🔈' : '🔇'; s.title = UI.snd ? L('أصوات الجهاز: تعمل', 'Trainer sounds: on') : L('أصوات الجهاز: مكتومة', 'Trainer sounds: muted'); }
}
function setPower(id, on, quiet) {
  if (isOn(id) === on) return;
  UI.pow[id] = on;
  if (!quiet) sfx(on ? 'on' : 'off');
  if (id === UI.tr) { renderPanel(); refreshInfo(); }
  renderPowBtns(); saveState();
}
function sfx(kind) {
  if (!UI.snd) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    const t = actx.currentTime, out = actx.createGain(); out.gain.value = 0.9; out.connect(actx.destination);
    const env = (node, a, d, at = 0, peak = 1) => { const g = actx.createGain(); g.gain.setValueAtTime(0.0001, t + at); g.gain.exponentialRampToValueAtTime(peak, t + at + a); g.gain.exponentialRampToValueAtTime(0.0001, t + at + a + d); node.connect(g); g.connect(out); return g; };
    // rocker-switch click: a short filtered noise burst plus a low thump
    const n = actx.createBuffer(1, actx.sampleRate * 0.04 | 0, actx.sampleRate), d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (d.length * 0.12));
    const ns = actx.createBufferSource(); ns.buffer = n; const hp = actx.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 2600; hp.Q.value = 0.9; ns.connect(hp); env(hp, 0.002, 0.05, 0, 0.7); ns.start(t);
    const th = actx.createOscillator(); th.type = 'sine'; th.frequency.setValueAtTime(140, t); th.frequency.exponentialRampToValueAtTime(60, t + 0.08); env(th, 0.003, 0.09, 0, 0.45); th.start(t); th.stop(t + 0.15);
    if (kind === 'on') {
      // mains transformer energising: 100 Hz hum that swells and settles, then a short ready beep
      const h = actx.createOscillator(); h.type = 'sawtooth'; h.frequency.value = 100; const lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420; h.connect(lp);
      env(lp, 0.12, 0.9, 0.04, 0.16); h.start(t + 0.04); h.stop(t + 1.2);
      const b = actx.createOscillator(); b.type = 'sine'; b.frequency.value = 1320; env(b, 0.01, 0.12, 0.32, 0.18); b.start(t + 0.32); b.stop(t + 0.5);
    } else if (kind === 'off') {
      // supply collapsing: hum that slides down and fades
      const h = actx.createOscillator(); h.type = 'triangle'; h.frequency.setValueAtTime(320, t + 0.03); h.frequency.exponentialRampToValueAtTime(55, t + 0.55);
      env(h, 0.02, 0.55, 0.03, 0.14); h.start(t + 0.03); h.stop(t + 0.7);
    }
  } catch (e) { }
}
/* ----- oscilloscope: automatic mode ----- */
const probeKey = () => JSON.stringify(UI.probes);
function autoV(c) {
  if (SC.xy) { if (c === 0) autoXY(); return; }
  const ch = SC.ch[c]; if (!ch.auto || !ch.on || !UI.probes[c]) return;
  const s = probeSig(c); if (!s) return;
  // peak-to-peak over at least 10 ms, so a slow signal seen on a fast time base keeps a steady scale
  const win = Math.max(SC.tdiv * 10, 0.01);
  G.frame++; G.tA = 3; G.tB = 3 + win + 0.006;
  let mx = -1e9, mn = 1e9; for (let i = 0; i < 3000; i++) { const v = s(3 + win * (i + Math.random()) / 3000); if (v > mx) mx = v; if (v < mn) mn = v; }
  if (!isFinite(mx - mn)) return;
  const m = { vpp: mx - mn, vmax: mx, vmin: mn };
  const both = SC.ch[0].on && SC.ch[1].on && UI.probes[0] && UI.probes[1];
  const room = SC.xy ? 7.6 : both ? 3.6 : 7.2, vpp = Math.max(m.vpp, 0.008);
  let v = ch.v; const r = vpp / v;
  if (r > room || r < room * 0.3) v = VDIV.find(x => vpp / x <= room) || 10;
  const mid = ch.cpl === 'AC' ? 0 : (m.vmax + m.vmin) / 2, ctr = SC.xy || !both ? 0 : (c ? -2 : 2);
  const pos = +(ctr - mid / v).toFixed(1);
  if (v !== ch.v || Math.abs(pos - ch.pos) > 0.6) { ch.v = v; ch.pos = pos; }
}
// X-Y: each axis fits its own signal (trapezoid), but an axis carrying almost nothing
// (the Q axis of a BPSK constellation) keeps the other axis' scale instead of blowing up its noise
function autoXY() {
  if (!(SC.ch[0].auto || SC.ch[1].auto)) return;
  const win = Math.max(SC.tdiv * 10, 0.01); G.frame++; G.tA = 3; G.tB = 3 + win + 0.006;
  const pk = [0, 0];
  for (let c = 0; c < 2; c++) { const s = UI.probes[c] && probeSig(c); if (!s) continue;
    for (let i = 0; i < 2000; i++) { const v = Math.abs(s(3 + win * (i + Math.random()) / 2000)); if (v > pk[c]) pk[c] = v; } }
  const big = Math.max(pk[0], pk[1]); if (!big || !isFinite(big)) return;
  const need = p => VDIV.find(x => 2 * p / x <= 7.2) || 10;
  const v = pk.map(p => need(p < 0.15 * big ? big : p));
  [0, 1].forEach(c => { const ch = SC.ch[c]; if (ch.auto && (ch.v !== v[c] || ch.pos)) { ch.v = v[c]; ch.pos = 0; } });
}
function renderSauto() {
  const b = $('#clSauto'); if (!b) return;
  const chB = i => `<button type="button" data-s="a${i}" class="ch${i + 1}${SC.ch[i].auto ? ' on' : ''}">CH${i + 1} · ${SC.ch[i].auto ? L('تلقائي ✓', 'Automatic ✓') : L('يدوي', 'Manual')}</button>`;
  b.innerHTML = chB(0) + chB(1) + `<button type="button" data-s="big" class="big">${SC.big ? '✕ ' + L('إغلاق الشاشة الكبيرة', 'Close big screen') : '🔍 ' + L('شاشة كبيرة', 'Big screen')}</button><button type="button" id="clSon" data-s="son"></button><button type="button" data-s="adv" class="adv${SC.adv ? ' on' : ''}">⚙ ${L('ضبط متقدم', 'Advanced settings')} ${SC.adv ? '▴' : '▾'}</button>`;
  $('#clSctl').hidden = !SC.adv; sonButton();
}
/* ----- live signal sound (sonification of the probed channel) -----
   audio-band signals are played as they are; RF and pulse signals become a tone whose
   pitch follows the frequency (log scale), loudness follows the amplitude, timbre follows the
   wave shape, AM depth gives a tremolo, FM deviation a vibrato, and noise a hiss. */
const SON = { ch: -1 };
function sonNodes() {
  actx = actx || new (window.AudioContext || window.webkitAudioContext)();
  if (actx.state === 'suspended') actx.resume();
  if (SON.master) return;
  const A = actx, mk = g => { const n = A.createGain(); n.gain.value = g; return n; };
  SON.master = mk(0.8); SON.master.connect(A.destination);
  SON.osc = A.createOscillator(); SON.oscG = mk(0); SON.osc.connect(SON.oscG); SON.oscG.connect(SON.master); SON.osc.start();
  SON.trem = A.createOscillator(); SON.tremG = mk(0); SON.trem.connect(SON.tremG); SON.tremG.connect(SON.oscG.gain); SON.trem.start();
  SON.vib = A.createOscillator(); SON.vibG = mk(0); SON.vib.connect(SON.vibG); SON.vibG.connect(SON.osc.detune); SON.vib.start();
  const nb = A.createBuffer(1, A.sampleRate * 2, A.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  SON.nz = A.createBufferSource(); SON.nz.buffer = nb; SON.nz.loop = true; const bp = A.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3500; bp.Q.value = 0.6;
  SON.nzG = mk(0); SON.nz.connect(bp); bp.connect(SON.nzG); SON.nzG.connect(SON.master); SON.nz.start();
  SON.bufG = mk(1); SON.bufG.connect(SON.master); SON.next = 0; SON.ts = 2;
}
function sonSet(p, v, tc) { p.setTargetAtTime(v, actx.currentTime, tc || 0.08); }
function sonStop() { if (!SON.master) return; [SON.oscG.gain, SON.tremG.gain, SON.vibG.gain, SON.nzG.gain].forEach(p => sonSet(p, 0, 0.05)); }
function sonUpdate() {
  if (SON.ch < 0 || !SON.master) return;
  const s = probeSig(SON.ch);
  if (!s || s.zero || !SC.ch[SON.ch].on) { sonStop(); SON.mode = 'off'; return; }
  const span = Math.min(Math.max(SC.tdiv * 10, 0.02), 0.05);
  G.frame++; G.tA = 5; G.tB = 5 + span + 0.05;
  const m = measure(s, 5, span); if (!m || !isFinite(m.vpp)) { sonStop(); return; }
  const loud = v => clamp(20 * Math.log10(Math.max(v, 1e-6) / 0.01) / 60, 0, 1);   // 10 mVp-p = silent … 10 Vp-p = full, in dB
  const f = m.f;
  if (isFinite(f) && f >= 40 && f < 5000) {                    // audio band: play the real waveform
    [SON.oscG.gain, SON.tremG.gain, SON.vibG.gain, SON.nzG.gain].forEach(p => sonSet(p, 0, 0.03));
    SON.mode = 'audio'; if (SON.next - actx.currentTime > 0.3) return;
    const sr = 24000, dur = 0.45, N = sr * dur | 0, buf = actx.createBuffer(1, N, sr), b = buf.getChannelData(0);
    G.frame++; G.tA = SON.ts; G.tB = SON.ts + dur + 0.01;
    let mean = 0; for (let i = 0; i < N; i++) { b[i] = s(SON.ts + i / sr); mean += b[i]; } mean /= N;
    let pk = 1e-9; for (let i = 0; i < N; i++) { b[i] -= mean; pk = Math.max(pk, Math.abs(b[i])); }
    const g = 0.85 * loud(2 * pk) / pk; for (let i = 0; i < N; i++) b[i] *= g;
    SON.ts += dur; if (SON.ts > 60) SON.ts = 2;
    const src = actx.createBufferSource(); src.buffer = buf; src.connect(SON.bufG);
    const at = Math.max(SON.next, actx.currentTime + 0.04); src.start(at); SON.next = at + dur;
    SON.mode = 'audio'; return;
  }
  SON.next = 0; SON.mode = 'tone';
  // noise: whatever does not repeat after one period
  const P = s.hold || (isFinite(f) && f > 0 ? 1 / f : 0);
  G.frame++; G.tA = 5; G.tB = 5 + span + P + 0.01;
  let nq = 0, n = 0;
  for (let i = 0; i < 700; i++) { const t = 5 + span * Math.random(), a = s(t), d = P ? a - s(t + P) : a - m.mean; nq += d * d; n++; }
  const nz = P ? Math.sqrt(nq / n / 2) : Math.sqrt(nq / n);
  sonSet(SON.nzG.gain, 0.3 * loud(2 * nz));
  if (!isFinite(f) || f <= 0) { sonSet(SON.oscG.gain, 0); sonSet(SON.tremG.gain, 0); return; }
  const pitch = 180 * Math.pow(9, clamp((Math.log10(f) - 2.5) / 4.5, 0, 1));   // 300 Hz … 10 MHz  →  180 … 1620 Hz
  sonSet(SON.osc.frequency, pitch, 0.05);
  const fill = m.rms / Math.max(m.vpp / 2, 1e-9);                             // sine ≈ .71, square ≈ 1, narrow pulses < .6
  const type = s.pulse || fill > 0.9 || fill < 0.55 ? 'square' : fill > 0.8 ? 'triangle' : 'sine';
  if (SON.osc.type !== type) SON.osc.type = type;
  const L = 0.42 * loud(m.vpp - 2 * nz) * (type === 'square' ? 0.45 : 1);
  // AM: tremolo as deep as the modulation index, rate from the side-band spacing
  let am = 0, fm = 0;
  if (m.env && m.env.m > 0.04) {
    am = Math.min(m.env.m, 1);
    if (s.comps && s.comps.length > 1) { const fs = s.comps.map(k => k.f).sort((a, b) => a - b); let dmin = 1e9; for (let i = 1; i < fs.length; i++) { const d = fs[i] - fs[i - 1]; if (d > 1 && d < dmin) dmin = d; } fm = dmin < 1e9 ? dmin : 0; }
  }
  sonSet(SON.trem.frequency, 2.5 + 9 * clamp((fm || 1000) / 3400, 0, 1));
  sonSet(SON.oscG.gain, L * (1 - am * 0.5)); sonSet(SON.tremG.gain, L * am * 0.5);
  // FM: vibrato as wide as the deviation
  const F = s.fm;
  if (F && F.dev > 0) { sonSet(SON.vib.frequency, 2.5 + 9 * clamp(F.fa / 3400, 0, 1)); sonSet(SON.vibG.gain, 30 + 400 * clamp(F.dev / 10e3, 0, 1)); }
  else sonSet(SON.vibG.gain, 0);
}
function sonButton() {
  const b = $('#clSon'); if (!b) return;
  b.innerHTML = SON.ch < 0 ? `🎧 ${L('صوت الإشارة: مطفأ', 'Signal sound: off')}` : `🎧 ${L('صوت الإشارة', 'Signal sound')}: CH${SON.ch + 1}`;
  b.className = 'son' + (SON.ch < 0 ? '' : ' on ch' + (SON.ch + 1));
}
function setBig(on) {
  SC.big = on; const sc = $('#clab .cl-scope'), cv = $('#clScope');
  sc.classList.toggle('big', on); $('#clab').classList.toggle('cl-bigon', on);
  cv.width = on ? 1800 : 1000; cv.height = on ? 1008 : 560;
  renderSauto();
}
/* ----- panel ----- */
function renderPanel() {
  const tr = T[UI.tr], svg = $('#clPanel');
  svg.innerHTML = ''; svg.setAttribute('viewBox', `0 0 ${tr.w} ${tr.h}`);
  if (tr.svg) drawBlocks(svg, tr); else svg.appendChild(sv('image', { href: (window.CLAB_IMGS && window.CLAB_IMGS[tr.img]) || (IMG_BASE + tr.img), x: 0, y: 0, width: tr.w, height: tr.h }));
  const R = tr.w / 120, light = tr.light, on = isOn(UI.tr);
  if (!on) svg.appendChild(sv('rect', { x: 0, y: 0, width: tr.w, height: tr.h, fill: '#000', opacity: .55, 'pointer-events': 'none' }));
  { // POWER switch
    const P = tr.power || { x: tr.w - R * 3, y: R * 3 };
    const g = sv('g', { class: 'cl-pw' + (on ? ' on' : ''), role: 'button', 'aria-label': 'Power' });
    if (on) g.appendChild(sv('circle', { cx: P.x, cy: P.y, r: R * 2.6, fill: 'url(#clGlow)' }));
    g.appendChild(sv('circle', { cx: P.x, cy: P.y, r: R * 1.7, fill: on ? 'rgba(40,220,90,.22)' : 'rgba(0,0,0,.55)', stroke: on ? '#38e27a' : '#ff5a4a', 'stroke-width': R * .32 }));
    const t = sv('text', { x: P.x, y: P.y + R * .55, 'text-anchor': 'middle', 'font-size': R * 1.7, 'font-weight': 700, fill: on ? '#7dffad' : '#ff8a7d' }); t.textContent = '⏻'; g.appendChild(t);
    const lb = sv('text', { x: P.x, y: P.y + R * 3.4, 'text-anchor': 'middle', 'font-size': R * 1.05, 'font-weight': 700, fill: on ? '#7dffad' : '#ffb0a8', stroke: '#000', 'stroke-width': R * .25, 'paint-order': 'stroke' }); lb.textContent = on ? 'ON' : 'OFF'; g.appendChild(lb);
    g.appendChild(sv('circle', { cx: P.x, cy: P.y, r: R * 2.8, fill: 'transparent' }));
    g.appendChild(sv('title', {})).textContent = on ? L('مفتاح التشغيل — اضغط للإطفاء', 'Power switch — tap to switch off') : L('مفتاح التشغيل — اضغط للتشغيل', 'Power switch — tap to switch on');
    g.addEventListener('click', ev => { ev.stopPropagation(); setPower(UI.tr, !on); });
    const defs = sv('defs', {}), rg = sv('radialGradient', { id: 'clGlow' });
    rg.appendChild(sv('stop', { offset: '0', 'stop-color': '#5dff95', 'stop-opacity': '.65' })); rg.appendChild(sv('stop', { offset: '1', 'stop-color': '#5dff95', 'stop-opacity': '0' }));
    defs.appendChild(rg); svg.appendChild(defs); UI.pwG = g;
  }
  // controls
  tr.ctrls.forEach((c, i) => {
    const g = sv('g', { class: 'cl-cm', 'data-c': c.k });
    g.appendChild(sv('circle', { cx: c.x, cy: c.y, r: R * 1.15, fill: '#d29a22', stroke: '#000', 'stroke-width': R * .12, opacity: .92 }));
    const t = sv('text', { x: c.x, y: c.y + R * .42, 'text-anchor': 'middle', 'font-size': R * 1.25, 'font-weight': 700, fill: '#000' }); t.textContent = i + 1; g.appendChild(t);
    g.addEventListener('click', ev => { ev.stopPropagation(); showPop(c, i, ev); });
    g.appendChild(sv('title', {})).textContent = tx(c);
    svg.appendChild(g);
  });
  // cords
  for (const c of (UI.cords[UI.tr] || [])) {
    const a = tr.pt[c[0]], b = tr.pt[c[1]]; if (!a || !b) continue;
    const d = Math.hypot(b.x - a.x, b.y - a.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2 + d * .22 + R * 2;
    const p = sv('path', { d: `M${a.x},${a.y} Q${mx},${my} ${b.x},${b.y}`, fill: 'none', stroke: '#e0301e', 'stroke-width': R * .55, 'stroke-linecap': 'round', class: 'cl-cord' + (UI.fresh && UI.fresh.cords && Date.now() - UI.fresh.t < 1500 ? ' cl-new' : ''), opacity: .93, pathLength: 100 });
    p.addEventListener('click', ev => { if (UI.tool === 'del') { pushUndo(); UI.cords[UI.tr] = UI.cords[UI.tr].filter(x => x !== c); saveState(); renderPanel(); ev.stopPropagation(); } });
    svg.appendChild(p);
    for (const q of [a, b]) svg.appendChild(sv('circle', { cx: q.x, cy: q.y, r: R * .55, fill: '#e0301e', 'pointer-events': 'none' }));
  }
  // test points and sockets
  for (const id in tr.pt) {
    const p = tr.pt[id], sock = !!p.k;
    const g = sv('g', { class: 'cl-pt' + (sock ? ' sk' : ''), 'data-id': id });
    if (sock) g.appendChild(sv('rect', { x: p.x - R * .9, y: p.y - R * .9, width: R * 1.8, height: R * 1.8, transform: `rotate(45 ${p.x} ${p.y})`, fill: 'rgba(255,140,0,.18)', stroke: light ? '#b85c00' : '#ffb347', 'stroke-width': R * .22 }));
    else g.appendChild(sv('circle', { cx: p.x, cy: p.y, r: R * .8, fill: 'rgba(255,255,255,.08)', stroke: light ? '#1f6fb5' : '#9fe0ff', 'stroke-width': R * .2 }));
    g.appendChild(sv('circle', { cx: p.x, cy: p.y, r: R * 1.6, fill: 'transparent' }));
    if (UI.cordFrom === id) g.appendChild(sv('circle', { cx: p.x, cy: p.y, r: R * 1.4, fill: 'none', stroke: '#e0301e', 'stroke-width': R * .35, 'stroke-dasharray': R * .6 }));
    g.addEventListener('pointerenter', ev => showTip(ev, p)); g.addEventListener('pointerleave', () => { $('#clTip').style.display = 'none'; });
    svg.appendChild(g);
  }
  // probes
  UI.probes.forEach((pr, i) => {
    if (!pr || pr.tr !== UI.tr) return; const p = tr.pt[pr.id]; if (!p) return;
    const col = i ? '#19c3f0' : '#f5d10a';
    svg.appendChild(sv('circle', { cx: p.x, cy: p.y, r: R * 1.35, fill: 'none', stroke: '#000', 'stroke-width': R * .65, 'pointer-events': 'none' }));
    svg.appendChild(sv('circle', { cx: p.x, cy: p.y, r: R * 1.35, fill: 'none', stroke: col, 'stroke-width': R * .42, 'pointer-events': 'none', class: UI.fresh && UI.fresh.probes && Date.now() - UI.fresh.t < 1500 ? 'cl-pulse' : '' }));
    const lx = p.x + R * 1.6, ly = p.y - R * 1.6 - i * 0;
    const bg = sv('rect', { x: lx, y: ly - R * 1.5, width: R * 5.2, height: R * 1.9, rx: R * .4, fill: col, stroke: '#000', 'stroke-width': R * .1, 'pointer-events': 'none' }); svg.appendChild(bg);
    const t = sv('text', { x: lx + R * 2.6, y: ly - R * .12, 'text-anchor': 'middle', 'font-size': R * 1.35, 'font-weight': 700, fill: '#000', 'pointer-events': 'none' }); t.textContent = 'CH' + (i + 1); svg.appendChild(t);
  });
  svg.appendChild(UI.pwG);
}
function showTip(ev, p, ms) {
  const tip = $('#clTip'), st = $('#clFrame').getBoundingClientRect();
  tip.innerHTML = `<b>${p.n}</b> · ${tx(p)}${p.k ? ' — ' + (p.k === 'out' ? L('مقبس خرج', 'output socket') : L('مقبس دخل', 'input socket')) : ''}`;
  tip.style.display = 'block'; clearTimeout(UI.tipT); if (ms) UI.tipT = setTimeout(() => { tip.style.display = 'none'; }, ms); tip.style.left = Math.min(ev.clientX - st.left + 12, st.width - 240) + 'px'; tip.style.top = (ev.clientY - st.top + 14) + 'px';
}
function panelTap(ev) {
  const svg = $('#clPanel'), tr = T[UI.tr], m = svg.getScreenCTM(); if (!m) return;
  const pt = svg.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY; const q = pt.matrixTransform(m.inverse());
  const lim = 24 / m.a; let best = null, bd = lim;
  for (const id in tr.pt) { const p = tr.pt[id], d = Math.hypot(p.x - q.x, p.y - q.y); if (d < bd) { bd = d; best = id; } }
  if (best) { clickPt(best); showTip(ev, tr.pt[best], 1800); }
}
function clickPt(id) {
  const tr = T[UI.tr], p = tr.pt[id];
  pushUndo();
  if (UI.tool === 'ch1' || UI.tool === 'ch2') { UI.probes[UI.tool === 'ch1' ? 0 : 1] = { tr: UI.tr, id }; SC.ch[UI.tool === 'ch1' ? 0 : 1].on = true; updScopeCtl(); }
  else if (UI.tool === 'del') { UI.probes = UI.probes.map(q => q && q.tr === UI.tr && q.id === id ? null : q); UI.cords[UI.tr] = (UI.cords[UI.tr] || []).filter(c => c[0] !== id && c[1] !== id); }
  else if (UI.tool === 'cord') {
    if (!p.k) { flashHint(L('هذه نقطة فحص وليست مقبساً؛ الأسلاك توصل بين المقابس (المعيّنات).', 'This is a test point, not a socket; cords go between sockets (diamonds).')); return; }
    if (!UI.cordFrom) UI.cordFrom = id;
    else if (UI.cordFrom === id) UI.cordFrom = null;
    else {
      const a = tr.pt[UI.cordFrom];
      const dup = (UI.cords[UI.tr] || []).some(c => (c[0] === UI.cordFrom && c[1] === id) || (c[1] === UI.cordFrom && c[0] === id));
      if (a.k === 'out' && p.k === 'out') flashHint(L('لا توصل خرجين ببعضهما.', 'Do not connect two outputs together.'));
      else if (a.k === 'in' && p.k === 'in') flashHint(L('صِل خرجاً إلى دخل؛ هذان مقبسا دخل.', 'Connect an output to an input; both of these are inputs.'));
      else if (dup) flashHint(L('هذا السلك موجود.', 'This cord is already there.'));
      else { (UI.cords[UI.tr] = UI.cords[UI.tr] || []).push([UI.cordFrom, id]); }
      UI.cordFrom = null;
    }
    renderTools();
  }
  saveState(); renderPanel();
}
function flashHint(h) { const e = $('#clHint'); e.innerHTML = '⚠️ ' + h; e.classList.add('warn'); setTimeout(() => { e.classList.remove('warn'); renderTools(); }, Math.max(2600, h.length * 45)); }
function drawBlocks(svg, tr) {
  svg.appendChild(sv('rect', { x: 0, y: 0, width: tr.w, height: tr.h, rx: 18, fill: '#101820' }));
  const box = (x, y, w, h, t, sub) => { svg.appendChild(sv('rect', { x, y, width: w, height: h, rx: 8, fill: '#16263a', stroke: '#cfe3f3', 'stroke-width': 2 })); const e = sv('text', { x: x + w / 2, y: y + h / 2 + (sub ? -4 : 6), 'text-anchor': 'middle', 'font-size': 19, fill: '#eaf4fb', 'font-weight': 700 }); e.textContent = t; svg.appendChild(e); if (sub) { const f = sv('text', { x: x + w / 2, y: y + h / 2 + 20, 'text-anchor': 'middle', 'font-size': 14, fill: '#9fc3dc' }); f.textContent = sub; svg.appendChild(f); } };
  const ar = (x1, y1, x2, y2) => svg.appendChild(sv('path', { d: `M${x1},${y1} L${x2},${y2}`, stroke: '#cfe3f3', 'stroke-width': 2.4, fill: 'none', 'marker-end': 'url(#ah)' }));
  const defs = sv('defs', {}); const m = sv('marker', { id: 'ah', markerWidth: 10, markerHeight: 10, refX: 8, refY: 5, orient: 'auto' }); m.appendChild(sv('path', { d: 'M0,0 L10,5 L0,10 z', fill: '#cfe3f3' })); defs.appendChild(m); svg.appendChild(defs);
  const ttl = sv('text', { x: 30, y: 42, 'font-size': 24, fill: '#fff', 'font-weight': 700 }); ttl.textContent = 'Scientech ST2137 — ' + S.st2137.sch + (lang() === 'ar' ? ' (عرض شاشة اللمس)' : ' (touch-screen view)'); svg.appendChild(ttl);
  box(50, 120, 160, 230, 'Data', 'generator'); box(270, 180, 140, 110, S.st2137.sch, 'modulator'); box(250, 380, 170, 80, 'Carrier', 'DDS');
  box(680, 180, 120, 110, '×', 'multiplier'); box(600, 380, 140, 80, 'NCO', ''); box(830, 180, 130, 110, 'LPF', ''); box(990, 160, 170, 150, 'Decision', '& clock rec.');
  box(560, 470, 260, 70, 'I / Q', 'constellation (TP6, TP10)');
  ar(210, 235, 268, 235); ar(335, 380, 335, 292); ar(410, 235, 678, 235); ar(670, 380, 715, 292); ar(800, 235, 828, 235); ar(960, 235, 988, 235); ar(1160, 235, 1190, 235);
  const ch = sv('text', { x: 540, y: 220, 'text-anchor': 'middle', 'font-size': 15, fill: '#9fc3dc' }); ch.textContent = 'channel'; svg.appendChild(ch);
}
/* ----- controls ----- */
function ctrlRow(c, i, pop) {
  const tr = T[UI.tr], s = S[UI.tr];
  const row = el('div', { class: 'cl-c', 'data-c': c.k }); row.appendChild(el('span', { class: 'cl-n' }, i + 1));
  row.appendChild(el('label', null, L(c.ar, c.en)));
  const out = el('b', { class: 'cl-v' });
  const after = () => { refreshInfo(); saveState(); if (pop) renderCtrls(); };
  if (c.t === 'range') {
    const inp = el('input', { type: 'range', min: c.min, max: c.max, step: c.step, value: s[c.k] });
    const upd = () => { out.textContent = c.f ? c.f(+inp.value) : inp.value; };
    inp.oninput = () => { s[c.k] = +inp.value; upd(); refreshInfo(); saveState(); };
    inp.onchange = () => { pushUndo(); if (pop) renderCtrls(); };
    inp.onpointerdown = () => pushUndo();
    upd(); row.append(inp, out);
  } else if (c.t === 'sel') {
    const g = el('span', { class: 'cl-seg' });
    for (const o of c.o) { const b = el('button', { type: 'button' }, fmtOpt(c.k, o)); if (s[c.k] === o) b.className = 'on'; b.onclick = () => { pushUndo(); s[c.k] = o; renderCtrls(); refreshInfo(); if (tr.svg) renderPanel(); saveState(); if (pop) showPop(c, i); }; g.appendChild(b); }
    row.appendChild(g);
  } else if (c.t === 'chk') {
    const inp = el('input', { type: 'checkbox' }); inp.checked = !!s[c.k]; inp.onchange = () => { pushUndo(); s[c.k] = inp.checked; after(); }; row.appendChild(inp);
  } else if (c.t === 'gen') {
    const gg = s.g[c.i], g = el('span', { class: 'cl-seg' });
    for (const o of ['Sine', 'Square', 'Arbitrary']) { const b = el('button', { type: 'button' }, o); if (gg.type === o) b.className = 'on'; b.onclick = () => { pushUndo(); gg.type = o; renderCtrls(); saveState(); if (pop) showPop(c, i); }; g.appendChild(b); }
    const g2 = el('span', { class: 'cl-seg' });
    for (const o of [500, 1000, 1500, 2000, 3000]) { const b = el('button', { type: 'button' }, o >= 1000 ? o / 1000 + 'k' : o); if (gg.f === o) b.className = 'on'; b.onclick = () => { pushUndo(); gg.f = o; renderCtrls(); saveState(); if (pop) showPop(c, i); }; g2.appendChild(b); }
    row.append(g, g2);
  }
  return row;
}
function renderCtrls() {
  const tr = T[UI.tr], box = $('#clCtrls'); box.innerHTML = '';
  tr.ctrls.forEach((c, i) => box.appendChild(ctrlRow(c, i)));
  refreshInfo();
}
/* tapping a gold number on the panel opens that control right there */
function showPop(c, i, ev) {
  let pop = $('#clPop');
  if (!pop) { pop = el('div', { id: 'clPop', class: 'cl-pop' }); $('#clFrame').appendChild(pop); }
  pop.innerHTML = ''; pop.appendChild(ctrlRow(c, i, true));
  const x = el('button', { type: 'button', class: 'cl-popx', 'aria-label': 'Close' }, '✕'); x.onclick = () => pop.remove(); pop.prepend(x);
  if (ev) { const fr = $('#clFrame').getBoundingClientRect(); pop.style.left = clamp(ev.clientX - fr.left - 150, 6, fr.width - 312) + 'px'; pop.style.top = clamp(ev.clientY - fr.top + 16, 50, fr.height - 120) + 'px'; }
}
/* undo */
function pushUndo() { UI.undo = UI.undo || []; UI.undo.push(JSON.stringify({ S, cords: UI.cords, probes: UI.probes })); if (UI.undo.length > 60) UI.undo.shift(); }
function doUndo() {
  if (!UI.undo || !UI.undo.length) { flashHint(L('لا يوجد ما يُتراجع عنه.', 'Nothing to undo.')); return; }
  const j = JSON.parse(UI.undo.pop()); for (const k in j.S) Object.assign(S[k], j.S[k]); UI.cords = j.cords; UI.probes = j.probes;
  saveState(); renderPanel(); renderCtrls(); updScopeCtl();
}
/* check the student's own wiring against the selected procedure step */
function checkWiring() {
  const e = curExp(); if (!e) return;
  let want = null, pr = null;
  const upto = UI.step >= 0 ? UI.step : 0;
  for (let k = 0; k <= upto; k++) { const st = e.steps[k].set || {}; if (st.cords) want = st.cords; if (st.probes) pr = st.probes; }
  const have = UI.cords[UI.tr] || [], key = c => [c[0], c[1]].sort().join('|');
  const H = new Set(have.map(key)), W = new Set((want || []).map(key));
  const miss = (want || []).filter(c => !H.has(key(c))), extra = have.filter(c => !W.has(key(c)));
  const nm = id => (T[UI.tr].pt[id] || {}).n || id;
  const out = [];
  if (want) {
    if (!miss.length && !extra.length) out.push(L('✔ التوصيل صحيح.', '✔ Wiring is correct.'));
    miss.forEach(c => out.push(L(`✖ ينقص سلك: <bdi>${nm(c[0])} → ${nm(c[1])}</bdi>`, `✖ Missing cord: ${nm(c[0])} → ${nm(c[1])}`)));
    extra.forEach(c => out.push(L(`⚠ سلك زائد: <bdi>${nm(c[0])} → ${nm(c[1])}</bdi>`, `⚠ Extra cord: ${nm(c[0])} → ${nm(c[1])}`)));
  } else out.push(L('هذه الخطوة لا تحتاج أسلاكاً.', 'This step needs no cords.'));
  if (pr) pr.forEach((q, i) => { if (!q) return; const u = UI.probes[i]; const ok = u && u.tr === q[0] && u.id === q[1]; out.push(ok ? L(`✔ CH${i + 1} في مكانه.`, `✔ CH${i + 1} is in place.`) : L(`✖ ضع CH${i + 1} على <bdi>${T[q[0]].pt[q[1]].n}</bdi>.`, `✖ Put CH${i + 1} on ${T[q[0]].pt[q[1]].n}.`)); });
  $('#clDid').innerHTML = out.join(' · ');
  const h = $('#clHint'); h.innerHTML = out.join(' · '); h.classList.add('res'); clearTimeout(UI.hT); UI.hT = setTimeout(() => { h.classList.remove('res'); renderTools(); }, 7000);
}
function fmtOpt(k, o) { if (typeof o === 'number') { if (k === 'step') return ['S', 'M', 'L'][o]; return o >= 1000 ? (o / 1000) + 'k' : String(o); } return o; }
function refreshInfo() { const tr = T[UI.tr]; $('#clInfo').innerHTML = !isOn(UI.tr) ? '⏻ ' + L('الجهاز مطفأ — اضغط زر Power على اللوحة (أو زر ⏻ في الأعلى) لتشغيله.', 'The trainer is off — tap the Power switch on the panel (or ⏻ above) to switch it on.') : tr.info ? 'ℹ️ ' + tr.info() : ''; }
/* ----- scope controls ----- */
function buildScopeCtl() {
  const c = $('#clSctl');
  const chRow = i => `<div class="cl-sr ch${i + 1}"><b>CH${i + 1}</b>
    <button type="button" data-a="on${i}"></button>
    <span>V/div</span><button type="button" data-a="vd${i}">−</button><i data-v="v${i}"></i><button type="button" data-a="vu${i}">+</button>
    <button type="button" data-a="cp${i}"></button>
    <span>${L('الموضع', 'Pos')}</span><button type="button" data-a="pd${i}">▼</button><button type="button" data-a="pu${i}">▲</button></div>`;
  c.innerHTML = chRow(0) + chRow(1) + `<div class="cl-sr"><b>${L('الأفقي', 'Horiz.')}</b><span>Time/div</span><button type="button" data-a="td">−</button><i data-v="t"></i><button type="button" data-a="tu">+</button>
    <button type="button" data-a="hl">◀</button><button type="button" data-a="hr">▶</button><button type="button" data-a="xy"></button><button type="button" data-a="cur"></button></div>
    <div class="cl-sr"><b>${L('القدح', 'Trigger')}</b><button type="button" data-a="ts"></button><button type="button" data-a="tsl"></button><span>${L('المستوى', 'Level')}</span><button type="button" data-a="ld">−</button><i data-v="lv"></i><button type="button" data-a="lu">+</button><button type="button" data-a="l0">50%</button>
    <button type="button" data-a="auto" class="hi">AUTO</button><button type="button" data-a="run"></button></div>`;
  c.onclick = ev => {
    const a = ev.target.closest('[data-a]'); if (!a) return; const k = a.dataset.a, i = +k.slice(-1);
    const step = (arr, v, d) => arr[clamp(arr.indexOf(arr.reduce((p, x) => Math.abs(x - v) < Math.abs(p - v) ? x : p)) + d, 0, arr.length - 1)];
    if (/^(vd|vu|pd|pu)\d$/.test(k)) SC.ch[i].auto = false;
    if (k.startsWith('on')) SC.ch[i].on = !SC.ch[i].on;
    else if (k.startsWith('vd')) SC.ch[i].v = step(VDIV, SC.ch[i].v, -1);
    else if (k.startsWith('vu')) SC.ch[i].v = step(VDIV, SC.ch[i].v, 1);
    else if (k.startsWith('cp')) SC.ch[i].cpl = SC.ch[i].cpl === 'DC' ? 'AC' : 'DC';
    else if (k.startsWith('pd')) SC.ch[i].pos -= .5;
    else if (k.startsWith('pu')) SC.ch[i].pos += .5;
    else if (k === 'td') SC.tdiv = step(TDIV, SC.tdiv, -1);
    else if (k === 'tu') SC.tdiv = step(TDIV, SC.tdiv, 1);
    else if (k === 'hl') SC.hpos -= 1; else if (k === 'hr') SC.hpos += 1;
    else if (k === 'xy') SC.xy = !SC.xy;
    else if (k === 'cur') SC.cur = SC.cur ? null : [0.3, 0.7];
    else if (k === 'ts') SC.trig.src = 1 - SC.trig.src;
    else if (k === 'tsl') SC.trig.slope = -SC.trig.slope;
    else if (k === 'ld') SC.trig.level -= SC.ch[SC.trig.src].v / 5;
    else if (k === 'lu') SC.trig.level += SC.ch[SC.trig.src].v / 5;
    else if (k === 'l0') { const m = SC.meas && SC.meas[SC.trig.src]; SC.trig.level = m ? (m.vmax + m.vmin) / 2 : 0; }
    else if (k === 'auto') { SC.xy = false; SC.hpos = 0; SC.ch[0].auto = SC.ch[1].auto = true; autoScope(); }
    else if (k === 'run') SC.run = !SC.run;
    updScopeCtl(); renderSauto(); saveState();
  };
  updScopeCtl();
}
function updScopeCtl() {
  const c = $('#clSctl'); if (!c) return;
  for (let i = 0; i < 2; i++) {
    c.querySelector(`[data-a=on${i}]`).textContent = SC.ch[i].on ? 'ON' : 'OFF';
    c.querySelector(`[data-v=v${i}]`).textContent = fmtV(SC.ch[i].v);
    c.querySelector(`[data-a=cp${i}]`).textContent = SC.ch[i].cpl;
  }
  c.querySelector('[data-v=t]').textContent = fmtT(SC.tdiv);
  c.querySelector('[data-a=xy]').textContent = SC.xy ? 'X-Y' : 'Y-T';
  c.querySelector('[data-a=cur]').textContent = lang() === 'ar' ? (SC.cur ? 'إخفاء المؤشرات' : 'مؤشرات الزمن') : (SC.cur ? 'Cursors off' : 'Time cursors');
  c.querySelector('[data-a=ts]').textContent = 'CH' + (SC.trig.src + 1);
  c.querySelector('[data-a=tsl]').textContent = SC.trig.slope > 0 ? '↑' : '↓';
  c.querySelector('[data-v=lv]').textContent = fmtV(SC.trig.level);
  c.querySelector('[data-a=run]').textContent = SC.run ? 'RUN' : 'STOP';
}
function renderPb() {
  const b = $('#clPb'); if (!b) return;
  const h = UI.probes.map((p, i) => {
    const col = i ? 'ch2' : 'ch1';
    if (!p) return `<span class="${col}">CH${i + 1}: —</span>`;
    const other = p.tr !== UI.tr ? ` <button type="button" data-go="${p.tr}">${L('اعرض', 'show')}</button>` : '';
    return `<span class="${col}">CH${i + 1} · <bdi>${fmtV(SC.ch[i].v)}/div ${SC.ch[i].cpl}</bdi> · <bdi>${T[p.tr].short} ${T[p.tr].pt[p.id].n}</bdi>${other}</span>`;
  }).join('') + `<span class="tb"><bdi>${SC.xy ? 'X-Y' : fmtT(SC.tdiv) + '/div'}</bdi></span>`;
  if (b.dataset.h !== h) { b.dataset.h = h; b.innerHTML = h; b.querySelectorAll('[data-go]').forEach(x => x.onclick = () => setTrainer(x.dataset.go)); }
}
function renderMeas(m) {
  UI.lastM = m;
  const t = $('#clMeas'); if (!t) return;
  const row = (i) => { const x = m[i]; if (!x) return `<tr class="ch${i + 1}"><th>CH${i + 1}</th><td colspan="5">—</td></tr>`; return `<tr class="ch${i + 1}"><th>CH${i + 1}</th><td>Vpp ${fmtV(x.vpp)}</td><td>Max ${fmtV(x.vmax)}</td><td>Min ${fmtV(x.vmin)}</td><td>Mean ${fmtV(x.mean)}</td><td>Freq ${fmtF(x.f)}</td></tr>` + (x.env ? `<tr class="ch${i + 1} env"><th></th><td colspan="5">${L('الغلاف', 'Envelope')}: Vmax(p-p) ${fmtV(x.env.max)} · Vmin(p-p) ${fmtV(x.env.min)} · m = ${x.env.m.toFixed(2)}</td></tr>` : ''); };
  let cr = '';
  if (SC.curRead) {
    const R = SC.curRead, f = v => v == null ? '—' : fmtV(v);
    cr = `<tr class="cur"><th>A↔B</th><td colspan="5">ΔT = <bdi>${fmtT(Math.abs(R.dt))}</bdi> · 1/ΔT = <bdi>${fmtF(1 / Math.abs(R.dt || 1e-12))}</bdi> · CH1: <bdi>${f(R.v[0][0])} → ${f(R.v[1][0])}</bdi> · CH2: <bdi>${f(R.v[0][1])} → ${f(R.v[1][1])}</bdi></td></tr>`;
  }
  t.innerHTML = row(0) + row(1) + cr;
}
/* ----- sound ----- */
let actx = null;
function listen() {
  const tr = T[UI.tr]; if (!tr.audio) return;
  if (!isOn(UI.tr)) { flashHint(L('الجهاز مطفأ — شغّله أولاً من زر Power.', 'The trainer is off — switch it on first.')); return; }
  const s = tr.audio(); if (!s) { flashHint(L('لا توجد إشارة صوتية في هذا التوصيل.', 'No audio signal in this set-up.')); return; }
  const sr = 24000, N = sr * 1.5, buf = new Float32Array(N);
  G.frame++; G.tA = 0.2; G.tB = 0.2 + 1.5;
  let mean = 0; for (let i = 0; i < N; i++) { buf[i] = s(0.2 + i / sr); mean += buf[i]; } mean /= N;
  let pk = 1e-6; for (let i = 0; i < N; i++) { buf[i] -= mean; pk = Math.max(pk, Math.abs(buf[i])); }
  const vol = pk < 0.01 ? pk / 0.01 : 1;
  for (let i = 0; i < N; i++) buf[i] = buf[i] / pk * 0.6 * vol * Math.min(1, i / 600, (N - i) / 600);
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const ab = actx.createBuffer(1, N, sr); ab.copyToChannel(buf, 0);
    const src = actx.createBufferSource(); src.buffer = ab; src.connect(actx.destination); src.start();
  } catch (e) { flashHint('Audio not available'); }
}
/* ----- main loop ----- */
let lastT = 0, fc = 0, t0wall = performance.now();
function loop(ts) {
  requestAnimationFrame(loop);
  if (document.hidden || ts - lastT < 55) return; lastT = ts;
  const cv = $('#clScope'); if (!cv) return;
  if (!SC.run) return;
  const tNow = 1 + (ts - t0wall) / 1000;
  if (SC.ch[0].auto || SC.ch[1].auto) {
    const k = probeKey();
    if (k !== UI.pkey) { UI.pkey = k; const keep = [0, 1].map(c => !SC.ch[c].auto && { ...SC.ch[c] }); autoScope(); keep.forEach((o, c) => { if (o) SC.ch[c] = o; }); updScopeCtl(); }
    else if (fc % 16 === 0) { autoV(0); autoV(1); }
  }
  if (SON.ch >= 0 && (fc % 7 === 0 || (SON.mode === 'audio' && actx && SON.next - actx.currentTime < 0.25))) sonUpdate();
  const m = drawScope(cv, tNow); SC.meas = m;
  if (++fc % 4 === 0) { renderMeas(m); renderPb(); }
}

/* ----- recorded readings and the experiment report (assets/xlab-report.js) ----- */
const CTH = {
  1: ['DSB-AM: s(t) = Ac [1 + m cos(2π fm t)] cos(2π fc t). معامل التضمين m = (Vmax − Vmin) / (Vmax + Vmin) يُقاس من الغلاف. عندما m > 1 يحدث تضمين زائد ويتشوه الغلاف فلا يصلح كاشف الغلاف. عرض النطاق 2 fm، والقدرة الكلية Pc (1 + m²/2).', 'DSB-AM: s(t) = Ac [1 + m cos(2π fm t)] cos(2π fc t). The modulation index m = (Vmax − Vmin) / (Vmax + Vmin) is read from the envelope. With m > 1 the signal is over-modulated and the envelope distorts, so an envelope detector fails. Bandwidth is 2 fm and total power Pc (1 + m²/2).'],
  2: ['المستقبل السوبرهيتروداين يخلط إشارة RF مع مذبذب محلي fLO = fc + fIF فينقلها إلى تردد وسيط ثابت 455 kHz يُضخَّم ويُرشَّح بانتقائية عالية، ثم يكشف الغلاف الصوت. التردد الصوري fc + 2 fIF يُرفض بمرشح RF قبل الخالط.', 'The superheterodyne receiver mixes RF with a local oscillator fLO = fc + fIF to move it to a fixed 455 kHz IF that is amplified and filtered sharply; an envelope detector then recovers the audio. The image at fc + 2 fIF is rejected by the RF filter before the mixer.'],
  3: ['SSB يحذف الحامل ونطاقاً جانبياً واحداً فيحتاج عرض نطاق fm فقط ويوفر القدرة. يُولَّد بالمرشح أو بطريقة الطور، ويُستقبل بكاشف حاصل الضرب مع مذبذب BFO بتردد الحامل.', 'SSB removes the carrier and one sideband, so it needs only fm of bandwidth and saves power. It is made with a filter or by the phasing method and received with a product detector and a BFO at the carrier frequency.'],
  4: ['FM: انحراف التردد Δf = kf Am، ومعامل التضمين β = Δf / fm، وعرض النطاق بقاعدة كارسون BW ≈ 2 (Δf + fm). السعة ثابتة فالضوضاء على السعة تُزال بالمحدد، ويُكشف بالمميز أو PLL أو الكاشف التربيعي.', 'FM: frequency deviation Δf = kf Am, index β = Δf / fm, and Carson bandwidth BW ≈ 2 (Δf + fm). The amplitude is constant, so a limiter removes amplitude noise; detection uses a discriminator, a PLL or a quadrature detector.'],
  5: ['التضمين النبضي: تؤخذ عينات بتردد fs ≥ 2 fm (نايكويست). PAM تتغير سعة النبضة مع العينة، وPWM يتغير عرضها، وPPM يتغير موقعها. الاسترجاع بمرشح تمرير منخفض.', 'Pulse modulation samples at fs ≥ 2 fm (Nyquist). PAM varies the pulse amplitude with the sample, PWM its width and PPM its position. A low-pass filter recovers the message.'],
  6: ['تضمين دلتا يرسل بتاً واحداً لكل عينة يبين صعود أو هبوط الإشارة بخطوة Δ. يحدث تحميل الميل الزائد إذا كان Δ·fs أصغر من أقصى ميل للإشارة، وضوضاء حبيبية إذا كانت Δ كبيرة. دلتا المتكيّف يغيّر الخطوة، وسيجما-دلتا يكامل الإشارة قبل المكمّم.', 'Delta modulation sends one bit per sample saying whether the signal rose or fell by a step Δ. Slope overload appears when Δ·fs is below the steepest slope of the signal; granular noise when Δ is large. Adaptive delta changes the step; sigma-delta integrates before the quantiser.'],
  7: ['QPSK يحمل بتين لكل رمز بأربع أطوار (45° و135° و225° و315°) فيضاعف معدل البيانات بنفس عرض النطاق. OQPSK يؤخر القناة Q بزمن بت واحد فيمنع قفزات 180°، وDQPSK يرمّز فرق الطور فلا يحتاج طوراً مرجعياً مطلقاً.', 'QPSK carries two bits per symbol on four phases (45°, 135°, 225°, 315°), doubling the data rate in the same bandwidth. OQPSK delays Q by one bit to avoid 180° jumps; DQPSK codes the phase difference, so no absolute phase reference is needed.'],
  8: ['ASK يفتح ويغلق الحامل، وFSK يستعمل ترددين للصفر والواحد، وBPSK يقلب طور الحامل 180°. BPSK أقل احتمال خطأ بنفس طاقة البت، وFSK أقوى أمام تغير السعة.', 'ASK keys the carrier on and off, FSK uses two frequencies for 0 and 1, and BPSK flips the carrier phase by 180°. BPSK has the lowest error rate for a given bit energy; FSK copes best with amplitude changes.'],
  9: ['PCM: أخذ عينات ثم تكميم إلى 2ⁿ مستوى ثم ترميز n بت. معدل البت = n · fs · عدد القنوات في TDM، ونسبة إشارة التكميم ≈ 6.02 n + 1.76 dB. إشارة تزامن الإطار تفصل القنوات عند المستقبل.', 'PCM samples, quantises to 2ⁿ levels and codes n bits. Bit rate = n · fs · number of channels in TDM, and the quantisation SNR ≈ 6.02 n + 1.76 dB. A frame-sync word lets the receiver separate the channels.']
};
const CROWS = (() => { try { return JSON.parse(localStorage.getItem('clab-rows') || '{}'); } catch (e) { return {}; } })();
const crows = () => { const e = curExp(); return e ? (CROWS[e.n] = CROWS[e.n] || []) : []; };
const csave = () => { try { localStorage.setItem('clab-rows', JSON.stringify(CROWS)); } catch (e) { } };
const cpick = x => x ? { vpp: x.vpp, f: x.f, m: x.env ? x.env.m : null } : null;
function cRecord() {
  const e = curExp(), m = UI.lastM; if (!e || !m) return;
  const st = e.steps[UI.step] || null;
  crows().push({ st: UI.step + 1, a: cpick(m[0]), b: cpick(m[1]), chk: st && st.chk ? [st.chk.ar, st.chk.en] : null });
  csave(); cTable(); if (window.XLABR) window.XLABR.onRecord(crows().length);
}
const nfmt = (v, k) => v == null || !isFinite(v) ? '—' : (k ? +(+v).toPrecision(4) : +(+v).toFixed(3));
function cTable() {
  const t = $('#clRows'); if (!t) return; const R = crows();
  t.innerHTML = `<tr><th>#</th><th>${L('الخطوة', 'Step')}</th><th>CH1 Vpp</th><th>CH1 f (Hz)</th><th>CH2 Vpp</th><th>CH2 f (Hz)</th><th>m</th><th>${L('المتوقع', 'Expected')}</th></tr>` + (R.map((r, i) => `<tr><td>${i + 1}</td><td>${r.st}</td><td>${nfmt(r.a && r.a.vpp)}</td><td>${nfmt(r.a && r.a.f, 1)}</td><td>${nfmt(r.b && r.b.vpp)}</td><td>${nfmt(r.b && r.b.f, 1)}</td><td>${nfmt((r.b && r.b.m) ?? (r.a && r.a.m))}</td><td style="font-family:inherit">${r.chk ? L(r.chk[0], r.chk[1]) : '—'}</td></tr>`).join('') || `<tr><td colspan="8">${L('سجّل قياس الخطوة لتبني جدول النتائج.', 'Record a step to build the results table.')}</td></tr>`);
}
function cAdapter() {
  if (!window.XLABR) return;
  window.XLABR.use({
    id: 'comm', noIdx: true, noChart: true, eid: () => { const e = curExp(); return e ? 'e' + e.n : 'none'; }, idx: () => { const e = curExp(); return e ? e.n : 0; }, title: () => { const e = curExp(); return e ? [e.ar, e.en] : ''; },
    urlq: () => '',
    aim: () => { const e = curExp(); return e ? [`تنفيذ «${e.ar}» على جهاز التدريب، وقياس الإشارات بالأوسيلوسكوب في كل مرحلة ومقارنتها بالقيم المتوقعة.`, `Carry out "${e.en}" on the trainer, measure the signals with the oscilloscope at each stage and compare them with the expected values.`] : ''; },
    theory: () => { const e = curExp(); return e && CTH[e.n] ? CTH[e.n] : ''; },
    steps: () => { const e = curExp(); return e ? e.steps.map(s => [s.ar + (s.chk ? ` (المتوقع: ${s.chk.ar})` : ''), s.en + (s.chk ? ` (expected: ${s.chk.en})` : '')]) : []; },
    cols: () => [{ h: ['الخطوة', 'Step'], d: 0 }, { h: 'CH1 Vpp', u: 'V', d: 3 }, { h: 'CH1 f', u: 'Hz' }, { h: 'CH2 Vpp', u: 'V', d: 3 }, { h: 'CH2 f', u: 'Hz' }, { h: 'm', d: 3 }, { h: ['المتوقع', 'Expected'] }],
    rows: () => crows().map(r => [[r.st, null], [r.a ? r.a.vpp : null, null], [r.a ? +(+r.a.f).toPrecision(5) : null, null], [r.b ? r.b.vpp : null, null], [r.b ? +(+r.b.f).toPrecision(5) : null, null], [(r.b && r.b.m) ?? (r.a && r.a.m) ?? null, null], [r.chk || '—', null]]),
    tasks: () => { const e = curExp(); return e ? e.steps.map((s, i) => ({ ok: i <= UI.step, t: [s.ar, s.en] })) : []; },
    parts: () => [$('#clPanel'), $('#clScope')],
    step: () => { const e = curExp(); const s = e && e.steps[UI.step]; return s ? [s.ar, s.en] : null; }
  });
}
function clabInit(root) {
  for (const k in S) DEF[k] = JSON.stringify(S[k]);
  loadState();
  build(root);
  UI.pkey = probeKey();
  const qe = +(new URLSearchParams(location.search).get('e') || 0), ex = EXPS.find(x => x.n === qe);
  if (ex) { UI.probes = [null, null]; $('#clExp').value = ex.n; setTrainer(ex.tr); goStep(0); }
  else if (UI.savedEx && EXPS.find(x => x.n == UI.savedEx)) { $('#clExp').value = UI.savedEx; UI.step = UI.savedStep; renderSteps(); }
  else if (!UI.probes[0] && !UI.probes[1]) goStep(0);
  document.getElementById('lng') && document.getElementById('lng').addEventListener('click', () => setTimeout(() => { fillExp(); renderPanel(); renderSteps(); cTable(); }, 0));
  $('#clRec').onclick = cRecord;
  $('#clRecClr').onclick = () => { const e = curExp(); if (!e) return; CROWS[e.n] = []; csave(); cTable(); if (window.XLABR) window.XLABR.onClear(); };
  $('#clExp').addEventListener('change', () => { cTable(); if (window.XLABR) window.XLABR.onExp(); });
  cAdapter(); cTable();
  requestAnimationFrame(loop);
}
window.clabInit=clabInit;if(window.CLAB_DEBUG)window.__clab={SON,UI,SC,S,measure,probeSig,G,sonUpdate,T,EXPS,goStep,setTrainer,renderPanel};})();
