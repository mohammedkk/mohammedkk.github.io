/* Antennas lab — University of Wasit EE portal (advanced labs series, lab 11).
   An antenna range: a transmitting horn, the antenna under test on a turntable, a power meter, and a vector network analyser.
   3D radiation patterns (dipole of any length, monopole, folded dipole, small loop, Yagi-Uda, linear arrays with phase steering,
   pyramidal horn, microstrip patch), numerical directivity, input-impedance models (dipole, folded dipole, monopole, patch with inset feed,
   small loop), quarter-wave transformer matching, Friis link, polarisation loss and the near-field gain error.
   Designed by Mohammed Hamzah Khudhur. */
(function () {
'use strict';
const {UI, G} = window.XLAB;
const T = UI.T;
const PI = Math.PI, Z0 = 50, GT = 15;                    // tx horn gain dBi
const lam = S => 300 / S.f;                                // m (f in MHz)
const C = (r, i) => [r, i || 0], cadd = (a, b) => [a[0] + b[0], a[1] + b[1]], cmul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const cdiv = (a, b) => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; }, cab = a => Math.hypot(a[0], a[1]);
const sinc = x => (Math.abs(x) < 1e-6 ? 1 : Math.sin(x) / x);
const ANT = {dip: ['ثنائي القطب', 'Dipole'], fold: ['ثنائي مطوي', 'Folded dipole'], mono: ['أحادي القطب', 'Monopole'], loop: ['حلقة صغيرة', 'Small loop'], yagi: ['ياغي-أودا', 'Yagi-Uda'], arr: ['مصفوفة خطية', 'Linear array'], horn: ['بوق', 'Horn'], patch: ['رقعة شريطية', 'Patch']};
/* field pattern F(u) for a unit direction u = [ux, uy, uz]; beam towards +x, E polarised along z */
function dipF(l, uz) { const s = Math.sqrt(Math.max(1e-9, 1 - uz * uz)); return Math.abs((Math.cos(PI * l * uz) - Math.cos(PI * l)) / s); }
function F(S, u) {
  const [ux, uy, uz] = u, l = S.L / 100 / lam(S);
  switch (S.ant) {
    case 'dip': return dipF(l, uz);
    case 'fold': return dipF(0.5, uz);
    case 'mono': return uz < 0 ? 0 : dipF(2 * S.h / 100 / lam(S), uz);
    case 'loop': return Math.sqrt(Math.max(0, 1 - uz * uz));
    case 'yagi': { const N = S.nd + 2, d = 0.25, b = -(2 * PI * d + PI / N); let re = 0, im = 0; for (let n = 0; n < N; n++) { const p = n * (2 * PI * d * ux + b); re += Math.cos(p); im += Math.sin(p); } return Math.hypot(Math.hypot(re, im), 0.16 * N) * dipF(0.5, uz); }
    case 'arr': { const b = S.beta * PI / 180; let re = 0, im = 0; for (let n = 0; n < S.N; n++) { const p = n * (2 * PI * S.d * uy + b); re += Math.cos(p); im += Math.sin(p); } return Math.hypot(re, im) * dipF(0.5, uz); }
    case 'horn': { const a = S.ap, b = S.ap * 0.8, h = Math.abs(1 - 4 * a * a * uy * uy) < 1e-4 ? PI / 4 : Math.cos(PI * a * uy) / (1 - 4 * a * a * uy * uy); return Math.abs(h * sinc(PI * b * uz)) * (1 + ux) / 2; }
    case 'patch': return ux < -0.2 ? 0.05 * ((1 + ux) / 0.8) : Math.pow((1 + ux) / 2, 1.6) * Math.abs(Math.cos(PI / 2 * 0.5 * uy));
  }
  return 0;
}
const dirU = (th, ph) => [Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph), Math.cos(th)];
const dkey = S => [S.ant, S.L, S.h, S.f, S.nd, S.N, S.d, S.beta, S.ap].join('|');
const dCache = {};
function directivity(S) {                                  // numerical 4π Umax / ∫U dΩ
  const k = dkey(S); if (dCache[k]) return dCache[k];
  let sum = 0, mx = 0, best = [1, 0, 0]; const nt = 90, np = 180;
  for (let i = 0; i < nt; i++) { const th = (i + 0.5) * PI / nt, st = Math.sin(th); for (let j = 0; j < np; j++) { const ph = (j + 0.5) * 2 * PI / np, u = dirU(th, ph), U = F(S, u) ** 2; sum += U * st; if (U > mx) { mx = U; best = u; } } }
  sum *= (PI / nt) * (2 * PI / np);
  return (dCache[k] = {D: 4 * PI * mx / sum, Fm: Math.sqrt(mx), best});
}
const dBi = S => 10 * Math.log10(directivity(S).D);
/* cut direction for turntable angle a (deg) */
function cutU(S, a) { const r = a * PI / 180; return S.plane === 'E' ? [Math.cos(r), 0, Math.sin(r)] : [Math.cos(r), Math.sin(r), 0]; }
const gainAt = (S, a) => { const d = directivity(S), v = F(S, cutU(S, a)) / d.Fm; return 10 * Math.log10(Math.max(1e-6, d.D * v * v)); };
/* input impedance */
function Zin(S, f) {
  let Z;
  if (S.ant === 'dip' || S.ant === 'fold' || S.ant === 'arr' || S.ant === 'yagi') {
    const L = S.ant === 'dip' ? S.L / 100 : 0.476 * 300 / S.f0, fh = 150 / L, x = f / fh;
    Z = C(73 * x * x, 42.5 + 430 * (x - 1 / x));
    if (S.ant === 'fold') Z = [Z[0] * 4, Z[1] * 4];
    if (S.ant === 'yagi') Z = [Z[0] * 0.35, Z[1] * 0.6];
    if (S.ant === 'arr') Z = C(52, 8 * (x - 1 / x) * 10);
  } else if (S.ant === 'mono') { const fh = 75 / (S.h / 100), x = f / fh; Z = C(36.5 * x * x, 21.25 + 215 * (x - 1 / x)); }
  else if (S.ant === 'loop') { const Cl = S.lc / 100 * f / 300, Rr = 20 * PI * PI * Cl ** 4, Lh = 2e-7 * S.lc / 100 * Math.log(S.lc / 100 / (2 * PI * 0.001)) * 1.1; Z = C(Rr + 0.08, 2 * PI * f * 1e6 * Lh); }
  else if (S.ant === 'patch') { const fr = patchFr(S), R = 240 * Math.cos(PI * S.yi / S.Lp) ** 2, q = 28 * (f / fr - fr / f); Z = cdiv(C(R), C(1, q)); }
  else Z = C(Z0 * 1.1, 2);                                // horn: waveguide-transition match
  if (S.match) { const Zt = S.zt, bl = PI / 2 * f / S.fm, t = Math.tan(bl); Z = cmul(C(Zt), cdiv(cadd(Z, C(0, Zt * t)), cadd(C(Zt), cmul(C(0, t), Z)))); }
  return Z;
}
function patchFr(S) { const h = 1.6, W = 1.5 * S.Lp, ee = (S.er + 1) / 2 + (S.er - 1) / 2 / Math.sqrt(1 + 12 * h / W), dL = 0.412 * h * ((ee + 0.3) * (W / h + 0.264)) / ((ee - 0.258) * (W / h + 0.8)); return 300000 / (2 * (S.Lp + 2 * dL) * Math.sqrt(ee)); }
const gam = (S, f) => { const z = Zin(S, f); return cab(cdiv(cadd(z, C(-Z0)), cadd(z, C(Z0)))); };
const vswr = g => (1 + g) / (1 - Math.min(0.9999, g));
function fres(S) { let best = 1e9, fb = S.f; for (let i = 0; i <= 400; i++) { const f = S.f * (0.5 + i / 400); const g = gam(S, f); if (g < best) { best = g; fb = f; } } for (let k = 0; k < 30; k++) { const s = S.f * 0.0025 / (k + 1); [fb - s, fb + s].forEach(f => { const g = gam(S, f); if (g < best) { best = g; fb = f; } }); } return fb; }
/* received power on the power meter */
function nearLoss(S) { if (S.ant !== 'horn') return 0; const Dm = S.ap * lam(S) * 1.0, dl = PI * Dm * Dm / (4 * lam(S) * S.R) / 2; return 20 * Math.log10(Math.abs(sinc(dl))); }
function Pr(S, a) {
  const fspl = 20 * Math.log10(4 * PI * S.R / lam(S)), g = gam(S, S.f), mm = 10 * Math.log10(1 - g * g);
  const plf = 20 * Math.log10(Math.max(1e-4, Math.abs(Math.cos(S.pol * PI / 180))));
  return S.pt + GT + gainAt(S, a) - fspl + mm + plf + nearLoss(S);
}
function hpbw(S) { const pk = gainAt(S, S.pk || 0); let a1 = 0, a2 = 0; for (let a = 0; a < 180; a += 0.25) if (gainAt(S, (S.pk || 0) + a) < pk - 3) { a1 = a; break; } for (let a = 0; a < 180; a += 0.25) if (gainAt(S, (S.pk || 0) - a) < pk - 3) { a2 = a; break; } return a1 + a2; }

function init() {
  return {ant: 'dip', f: 1000, f0: 1000, L: 15, h: 7.5, lc: 3, nd: 3, N: 2, d: 0.5, beta: 0, ap: 2, Lp: 70, er: 4.4, yi: 0, plane: 'E', ang: 0, R: 5, pt: 0, pol: 0, match: false, zt: 50, fm: 1000, sweep: false};
}
const jl = id => [id, id];

/* ---------------- drawing ---------------- */
function stat() {
  let s = `<rect width="2000" height="1330" fill="#122634"/>`;
  s += UI.panel(20, 20, 980, 1290, ['ميدان الهوائيات', 'Antenna range']);
  s += UI.panel(1020, 20, 960, 700, ['نمط الإشعاع (مقياس dB)', 'Radiation pattern (dB scale)']);
  s += UI.panel(1020, 740, 960, 570, ['محلل الشبكات VNA: معامل الانعكاس S11', 'Network analyser: reflection S11']);
  return s;
}
function antIcon(S, cx, cy, sc, rot) {
  const ext = S.ant === 'yagi' ? 0.25 * S.nd + 0.6 : S.ant === 'arr' ? (S.N - 1) * S.d + 0.2 : 0.6; sc = Math.min(sc, 190 / ext);
  const r = rot * PI / 180, R = (x, y) => [cx + (x * Math.cos(r) - y * Math.sin(r)) * sc, cy + (x * Math.sin(r) + y * Math.cos(r)) * sc];
  const ln = (a, b, w, col) => { const p = R(...a), q = R(...b); return `<line x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}" stroke="${col || '#c87533'}" stroke-width="${w || 6}" stroke-linecap="round"/>`; };
  let s = '';
  if (S.ant === 'yagi') { s += ln([-0.25, -0.26], [-0.25, 0.26]) + ln([0, -0.24], [0, 0.24], 7, '#d63a2f'); for (let i = 1; i <= S.nd; i++) s += ln([0.25 * i, -0.21], [0.25 * i, 0.21]); s += ln([-0.3, 0], [0.25 * S.nd + 0.05, 0], 3, '#888'); }
  else if (S.ant === 'arr') { for (let i = 0; i < S.N; i++) { const y = (i - (S.N - 1) / 2) * S.d; s += `<circle cx="${R(0, y)[0]}" cy="${R(0, y)[1]}" r="${Math.min(9, sc * S.d * 0.3)}" fill="#c87533"/>`; } }
  else if (S.ant === 'horn') { const p = [R(-0.3, -0.04), R(0.2, -0.25), R(0.2, 0.25), R(-0.3, 0.04)]; s += `<path d="M${p.map(q => q.join(' ')).join(' L')} Z" fill="#b9c2c9" stroke="#555" stroke-width="3"/>`; }
  else if (S.ant === 'patch') { const p = [R(-0.02, -0.3), R(0.02, -0.3), R(0.02, 0.3), R(-0.02, 0.3)]; s += `<path d="M${p.map(q => q.join(' ')).join(' L')} Z" fill="#c87533" stroke="#7a4a1e" stroke-width="3"/>`; }
  else s += `<circle cx="${cx}" cy="${cy}" r="12" fill="#c87533" stroke="#7a4a1e" stroke-width="3"/>`;
  return s;
}
function range(S, R) {
  let s = '';
  Object.keys(ANT).forEach((k, i) => { s += UI.btn(40 + (i % 4) * 238, 70 + Math.floor(i / 4) * 50, 228, 42, `set:ant:${k}`, ANT[k], {on: S.ant === k, fs: 14}); });
  /* top view of the range */
  const y = 380, xt = 120, xr = 820;
  s += `<rect x="40" y="190" width="940" height="380" rx="10" fill="#0d1e29"/>` + T(510, 215, ['منظر علوي: البوق المرسل يضيء الهوائي المختبَر على القرص الدوّار', 'Top view: the transmit horn illuminates the antenna under test on the turntable'], {fs: 13, c: '#cfe'});
  s += `<path d="M${xt - 40} ${y - 18} L${xt + 40} ${y - 60} L${xt + 40} ${y + 60} L${xt - 40} ${y + 18} Z" fill="#9aa5ae"/>` + T(xt, y + 95, [`مرسل ${S.pt} dBm · ${GT} dBi`, `Tx ${S.pt} dBm · ${GT} dBi`], {fs: 13, c: '#fff'});
  s += `<g transform="rotate(${S.pol} ${xt} ${y})"><line x1="${xt}" y1="${y - 45}" x2="${xt}" y2="${y + 45}" stroke="#ffd21f" stroke-width="3" stroke-dasharray="6 4"/></g>` + T(xt + 60, y - 70, [`استقطاب ${S.pol}°`, `pol. ${S.pol}°`], {fs: 12, c: '#ffd21f'});
  for (let i = 1; i <= 6; i++) s += `<path d="M${xt + 40 + i * 90} ${y - 40 - i * 6} q20 ${40 + i * 6} 0 ${80 + i * 12}" stroke="#2d6fd6" stroke-width="2" fill="none" opacity="${1 - i * 0.12}"/>`;
  s += `<circle cx="${xr}" cy="${y}" r="110" fill="#22313b" stroke="#566069" stroke-width="4"/>` + antIcon(S, xr, y, 170, 180 - S.ang);
  s += `<line x1="${xr}" y1="${y}" x2="${xr - 125 * Math.cos(S.ang * PI / 180)}" y2="${y + 125 * Math.sin(S.ang * PI / 180)}" stroke="#4cd964" stroke-width="3"/>` + T(xr, y + 140, [`زاوية القرص ${S.ang}° · مستوى ${S.plane}`, `turntable ${S.ang}° · ${S.plane}-plane`], {fs: 14, c: '#fff', w: 700});
  s += `<line x1="${xt + 50}" y1="${y + 120}" x2="${xr - 120}" y2="${y + 120}" stroke="#aaa" stroke-width="2" marker-end="none"/>` + T((xt + xr) / 2, y + 112, `R = ${S.R} m`, {fs: 14, c: '#ddd', ltr: 1});
  /* power meter */
  const p = Pr(S, S.ang);
  s += UI.seg(60, 600, 260, 70, p.toFixed(2), '#4cd964', {unit: 'dBm', fs: 36, label: ['قدرة الاستقبال', 'Received power']});
  s += T(500, 615, [`الكسب المحسوب D = ${dBi(S).toFixed(2)} dBi`, `computed D = ${dBi(S).toFixed(2)} dBi`], {fs: 15, w: 700}) + T(500, 645, [`الطول الموجي λ = ${(lam(S) * 100).toFixed(1)} cm`, `wavelength λ = ${(lam(S) * 100).toFixed(1)} cm`], {fs: 14});
  s += T(500, 675, [`عرض الحزمة −3 dB ≈ ${hpbw(S).toFixed(1)}°`, `−3 dB beamwidth ≈ ${hpbw(S).toFixed(1)}°`], {fs: 14});
  /* common controls */
  const k = (x, y, key, v, mn, mx, l, o) => UI.knob(x, y, 30, key, v, mn, mx, l, o);
  s += k(110, 770, 'ang', S.ang, -180, 180, [`زاوية القرص ${S.ang}°`, `turntable ${S.ang}°`]) + k(290, 770, 'f', S.f, 300, 3000, [`التردد ${S.f} MHz`, `frequency ${S.f} MHz`]) + k(470, 770, 'R', S.R, 1, 40, [`المسافة ${S.R} m`, `distance ${S.R} m`]) + k(650, 770, 'pol', S.pol, 0, 90, [`زاوية الاستقطاب ${S.pol}°`, `pol. angle ${S.pol}°`]);
  s += UI.btn(760, 740, 100, 40, 'set:plane:E', ['مستوى E', 'E-plane'], {on: S.plane === 'E', fs: 13}) + UI.btn(870, 740, 100, 40, 'set:plane:H', ['مستوى H', 'H-plane'], {on: S.plane === 'H', fs: 13});
  s += UI.btn(760, 790, 210, 40, 'act:sweep:1', S.sweep ? ['جارٍ المسح…', 'sweeping…'] : ['مسح القرص 360°', 'sweep 360°'], {on: S.sweep, fs: 13, fill: '#2d6fd6'});
  /* antenna-specific controls */
  const y2 = 940;
  s += T(510, 880, ['إعدادات الهوائي', 'Antenna settings'], {fs: 15, w: 800});
  if (S.ant === 'dip') s += k(150, y2, 'L', S.L, 3, 45, [`الطول ${S.L} cm = ${(S.L / 100 / lam(S)).toFixed(3)} λ`, `length ${S.L} cm = ${(S.L / 100 / lam(S)).toFixed(3)} λ`]);
  if (S.ant === 'mono') s += k(150, y2, 'h', S.h, 2, 20, [`الارتفاع ${S.h} cm`, `height ${S.h} cm`]);
  if (S.ant === 'loop') s += k(150, y2, 'lc', S.lc, 1, 15, [`محيط الحلقة ${S.lc} cm = ${(S.lc / 100 / lam(S)).toFixed(3)} λ`, `circumference ${S.lc} cm = ${(S.lc / 100 / lam(S)).toFixed(3)} λ`]);
  if (S.ant === 'yagi') s += k(150, y2, 'nd', S.nd, 0, 10, [`عدد الموجهات ${S.nd}`, `${S.nd} directors`]);
  if (S.ant === 'arr') s += k(150, y2, 'N', S.N, 2, 12, [`العناصر N = ${S.N}`, `elements N = ${S.N}`]) + k(330, y2, 'd', S.d, 0.1, 1.2, [`التباعد d = ${S.d} λ`, `spacing d = ${S.d} λ`]) + k(510, y2, 'beta', S.beta, -180, 180, [`فرق الطور β = ${S.beta}°`, `phase β = ${S.beta}°`]);
  if (S.ant === 'horn') s += k(150, y2, 'ap', S.ap, 0.5, 6, [`عرض الفتحة ${S.ap} λ`, `aperture ${S.ap} λ`]);
  if (S.ant === 'patch') s += k(150, y2, 'Lp', S.Lp, 30, 120, [`طول الرقعة ${S.Lp} mm`, `patch length ${S.Lp} mm`]) + k(330, y2, 'er', S.er, 1, 10.2, [`εr = ${S.er}`, `εr = ${S.er}`]) + k(510, y2, 'yi', S.yi, 0, Math.round(S.Lp / 2), [`عمق التغذية ${S.yi} mm`, `inset ${S.yi} mm`]);
  s += UI.btn(680, y2 - 25, 290, 44, 'act:match:1', S.match ? [`محوّل ربع موجة ${S.zt.toFixed(0)} Ω (مفعّل)`, `λ/4 transformer ${S.zt.toFixed(0)} Ω (on)`] : ['أضف محوّل ربع موجة للمطابقة', 'add a λ/4 matching transformer'], {on: S.match, fs: 13});
  s += UI.panel(40, 1020, 940, 270, ['علاقات مفيدة', 'Useful relations'], {tfs: 13});
  [['Friis: Pr = Pt + Gt + Gr − 20 log(4πR/λ)', 'Friis: Pr = Pt + Gt + Gr − 20 log(4πR/λ)'], ['VSWR = (1 + |Γ|)/(1 − |Γ|) ، Γ = (Z − 50)/(Z + 50)', 'VSWR = (1 + |Γ|)/(1 − |Γ|), Γ = (Z − 50)/(Z + 50)'], ['المجال البعيد بعد R > 2D²/λ ، فقد الاستقطاب = 20 log|cos ψ|', 'Far field beyond R > 2D²/λ, polarisation loss = 20 log|cos ψ|'], ['المصفوفة: الحزمة عند sin φ = −β/(2π d/λ)', 'Array: beam where sin φ = −β/(2π d/λ)']].forEach((t, i) => { s += T(510, 1080 + i * 50, t[1], {fs: 16, ltr: 1}); });
  return s;
}
function polar(S, R) {
  let s = '';
  const cx = 1500, cy = 395, rr = 290, db = 40;
  const rad = g => rr * Math.max(0, (g + db) / db);
  for (let i = 0; i <= 4; i++) s += `<circle cx="${cx}" cy="${cy}" r="${rr * i / 4}" fill="none" stroke="#c3ccd3" stroke-width="1"/>` + (i ? T(cx + 4, cy - rr * i / 4 + 14, `${-db + 10 * i}`, {fs: 11, c: '#777', a: 'start', ltr: 1}) : '');
  for (let a = 0; a < 360; a += 30) { const r = a * PI / 180; s += `<line x1="${cx}" y1="${cy}" x2="${cx + rr * Math.cos(r)}" y2="${cy - rr * Math.sin(r)}" stroke="#c3ccd3"/>` + T(cx + (rr + 22) * Math.cos(r), cy - (rr + 22) * Math.sin(r) + 5, `${a > 180 ? a - 360 : a}°`, {fs: 12, c: '#555', ltr: 1}); }
  const Dm = dBi(S);
  let d = ''; for (let a = -180; a <= 180; a += 1.5) { const g = gainAt(S, a) - Dm, r = rad(g), t = a * PI / 180; d += (a > -180 ? 'L' : 'M') + (cx + r * Math.cos(t)).toFixed(1) + ' ' + (cy - r * Math.sin(t)).toFixed(1); }
  s += `<path d="${d}Z" fill="rgba(45,111,214,.12)" stroke="#2d6fd6" stroke-width="2"/>`;
  const ref = Pr(S, S.pk || 0);
  Object.keys(R.pts || {}).forEach(a => { const g = R.pts[a] - ref, r = rad(g), t = a * PI / 180; s += `<circle cx="${cx + r * Math.cos(t)}" cy="${cy - r * Math.sin(t)}" r="3.5" fill="#d63a2f"/>`; });
  const t = S.ang * PI / 180; s += `<line x1="${cx}" y1="${cy}" x2="${cx + rr * Math.cos(t)}" y2="${cy - rr * Math.sin(t)}" stroke="#1f9d55" stroke-width="2.5"/>`;
  s += T(1040, 80, ['الأزرق: النظري · النقاط الحمراء: القياس', 'blue: theory · red dots: measured'], {fs: 12, a: 'start', c: '#555'}) + T(1960, 80, `${ANT[S.ant][1]} · ${S.plane}-plane · ${Dm.toFixed(2)} dBi`, {fs: 13, a: 'end', ltr: 1, w: 700});
  return s;
}
function vna(S, R) {
  let s = '';
  const x0 = 1100, y0 = 800, w = 840, h = 330, f1 = S.f * 0.5, f2 = S.f * 1.5;
  s += `<rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="#08141b"/>`;
  for (let i = 0; i <= 4; i++) s += `<line x1="${x0}" y1="${y0 + h * i / 4}" x2="${x0 + w}" y2="${y0 + h * i / 4}" stroke="#203540"/>` + T(x0 - 8, y0 + h * i / 4 + 5, `${-10 * i}`, {fs: 12, a: 'end', ltr: 1, c: '#ccc'});
  let d = ''; for (let i = 0; i <= 300; i++) { const f = f1 + (f2 - f1) * i / 300, g = Math.max(1e-3, gam(S, f)), v = 20 * Math.log10(g); d += (i ? 'L' : 'M') + (x0 + w * i / 300).toFixed(1) + ' ' + (y0 + h * Math.min(1, -v / 40)).toFixed(1); }
  s += `<path d="${d}" stroke="#ffd21f" stroke-width="2.5" fill="none"/>` + `<line x1="${x0 + w / 2}" y1="${y0}" x2="${x0 + w / 2}" y2="${y0 + h}" stroke="#4cd964" stroke-dasharray="5 4"/>`;
  s += T(x0, y0 + h + 24, `${f1.toFixed(0)} MHz`, {fs: 12, a: 'start', ltr: 1, c: '#ccc'}) + T(x0 + w, y0 + h + 24, `${f2.toFixed(0)} MHz`, {fs: 12, a: 'end', ltr: 1, c: '#ccc'}) + T(x0 + w / 2, y0 + h + 24, `${S.f} MHz`, {fs: 12, ltr: 1, c: '#4cd964'});
  const z = Zin(S, S.f), g = gam(S, S.f);
  s += T(1500, 1200, `Zin = ${z[0].toFixed(1)} ${z[1] < 0 ? '−' : '+'} j${Math.abs(z[1]).toFixed(1)} Ω   ·   |S11| = ${(20 * Math.log10(Math.max(1e-4, g))).toFixed(2)} dB   ·   VSWR = ${vswr(g).toFixed(2)}`, {fs: 17, w: 700, ltr: 1});
  s += T(1500, 1240, [`أدنى انعكاس (الرنين) عند ${(R.fr || fres(S)).toFixed(1)} MHz`, `minimum reflection (resonance) at ${(R.fr || fres(S)).toFixed(1)} MHz`], {fs: 15});
  return s;
}
function dyn(S, R) { return range(S, R) + polar(S, R) + vna(S, R); }

function tick(S, R, dt, X) {
  if (!R || R.t == null) R = {t: 0};
  R.t += dt; R.pts = R.pts || {};
  const key = dkey(S) + S.plane + S.R + S.pol + S.match + S.yi + S.Lp + S.er + S.lc;
  if (key !== R.key) { R.key = key; R.pts = {}; R.fr = fres(S); S.pk = peakAng(S); }
  if (S.sweep) { S.ang = Math.round(Math.min(180, S.ang + dt * 120)); if (S.ang >= 180) { S.sweep = false; X.SND.play('done'); } }
  R.pts[S.ang] = Pr(S, S.ang);
  X.SND.hum('tt', S.sweep ? 0.15 : 0, 90);
  return R;
}
function peakAng(S) { let b = 0, bv = -1e9; for (let i = 0; i <= 360; i++) { const a = (i % 2 ? 1 : -1) * Math.ceil(i / 2); if (a <= -180 || a > 180) continue; const v = gainAt(S, a); if (v > bv + 1e-6) { bv = v; b = a; } } return b; }
function act(k, S, X) {
  if (k === 'sweep') { S.sweep = !S.sweep; if (S.sweep) { S.ang = -180; X.R.pts = {}; } X.SND.play('btn'); }
  if (k === 'match') { if (S.match) S.match = false; else { S.match = true; S.fm = S.f; const z = Zin(Object.assign({}, S, {match: false}), S.f); S.zt = Math.sqrt(Z0 * Math.max(1, z[0])); } X.R.key = null; X.SND.play('tog'); }
}
function chips(S, R) {
  const c = [], g = gam(S, S.f);
  if (vswr(g) > 3) c.push({t: [`مطابقة سيئة: VSWR = ${vswr(g).toFixed(1)}، أغلب القدرة ترتد`, `Poor match: VSWR = ${vswr(g).toFixed(1)}, most power reflects`], bad: 1});
  if (S.ant === 'horn') { const ff = 2 * (S.ap * lam(S)) ** 2 / lam(S); if (S.R < ff) c.push({t: [`المسافة أقل من المجال البعيد ${ff.toFixed(1)} m`, `Distance is inside the far-field limit ${ff.toFixed(1)} m`], bad: 1}); }
  if (S.ant === 'arr' && S.d > 0.5 + 1e-9 && Math.abs(S.beta) > 0) c.push({t: ['انتبه: تباعد أكبر من λ/2 مع التوجيه قد يظهر فصوص شبكية', 'Spacing above λ/2 with steering can raise grating lobes'], bad: 1});
  return c;
}

/* ---------------- experiments ---------------- */
const set = (t, o, hl) => G.do(t, (S, X) => { Object.assign(S, o); if (X.R) X.R.t = 0; }, hl, 'tog');
const rec = G.rec(['سجّل', 'Record']);
const settle = G.wait(['انتظر', 'Wait'], (S, R) => R.t > 0.2);
const sweepS = [G.do(['امسح القرص 360°', 'Sweep the turntable 360°'], (S, X) => { if (!S.sweep) act('sweep', S, X); }, ['c:act:sweep:1']), G.wait(['انتظر انتهاء المسح', 'Wait for the sweep'], S => !S.sweep)];
const angs = (list) => list.map(a => [set([`القرص على ${a}°`, `Turntable at ${a}°`], {ang: a}, ['c:ang']), settle, rec]).flat();
const ex = (id, t, aim, note, setup, g, more) => Object.assign({id, t, aim, note, w: [], setup: S => Object.assign(S, init(), setup), g: () => [G.reset()].concat(g)}, more || {});
const cPr = {h: 'Pr', u: 'dBm', d: 2, v: S => Pr(S, S.ang)};
const cNorm = {h: ['المعاير', 'Normalised'], u: 'dB', d: 2, v: S => Pr(S, S.ang) - Pr(S, S.pk || 0), th: S => gainAt(S, S.ang) - dBi(S), ta: 0.05};
const cG = {h: ['الكسب المقاس', 'Measured gain'], u: 'dBi', d: 2, v: S => { const g = gam(S, S.f); return Pr(S, S.ang) - S.pt - GT + 20 * Math.log10(4 * PI * S.R / lam(S)) - 10 * Math.log10(1 - g * g); }, th: S => gainAt(S, S.ang), ta: 0.05};

const EXPS = [
  ex('e01', ['نمط الإشعاع لثنائي القطب نصف الموجي (المستوى E)', 'Half-wave dipole radiation pattern (E-plane)'],
    ['رسم نمط الإشعاع لثنائي قطب طوله λ/2 في المستوى الذي يحتوي محوره وقياس عرض الحزمة.', 'Plot the pattern of a λ/2 dipole in the plane that contains its axis and measure the beamwidth.'],
    ['النمط على شكل 8: أقصى إشعاع عمودياً على السلك، وصفر على امتداده. F(θ) = cos(π/2 cos θ)/sin θ، عرض الحزمة ≈ 78° والكسب 2.15 dBi.', 'A figure-of-eight: maximum broadside, nulls along the wire. F(θ) = cos(π/2 cos θ)/sin θ, beamwidth ≈ 78°, gain 2.15 dBi.'],
    {ant: 'dip', L: 15, f: 1000, plane: 'E'}, [...sweepS, ...angs([0, 20, 39, 60, 90])],
    {tol: 0.01, cols: [{h: 'α', u: '°', d: 0, v: S => S.ang}, cPr, cNorm],
     chk: [{t: ['انخفضت القدرة 3 dB عند 39° تقريباً', 'Power falls 3 dB near 39°'], ok: (S, R, X) => X.rows().length >= 3}, {t: ['الصفر على محور السلك (90°)', 'Null on the wire axis (90°)'], ok: S => S.ang === 90 && S.plane === 'E'}]}),
  ex('e02', ['نمط ثنائي القطب في المستوى H', 'Dipole pattern in the H-plane'],
    ['قياس النمط في المستوى العمودي على السلك.', 'Measure the pattern in the plane perpendicular to the wire.'],
    ['في المستوى H يشع ثنائي القطب بالتساوي في كل الاتجاهات (Omni)، لذلك يستعمل في البث والراوترات.', 'In the H-plane a dipole radiates equally in every direction (omni), which is why broadcast and router antennas use it.'],
    {ant: 'dip', L: 15, f: 1000, plane: 'H'}, [...sweepS, ...angs([0, 60, 120, 180])],
    {tol: 0.01, cols: [{h: 'α', u: '°', d: 0, v: S => S.ang}, cPr, cNorm],
     chk: [{t: ['القراءات متساوية بكل الزوايا', 'Equal readings at every angle'], ok: (S, R, X) => X.rows().length >= 4}]}),
  ex('e03', ['طول ثنائي القطب وتردد الرنين', 'Dipole length and resonant frequency'],
    ['قياس تردد الرنين ومقاومة الإشعاع بجهاز VNA لأطوال مختلفة.', 'Measure resonant frequency and radiation resistance with the VNA for several lengths.'],
    ['ثنائي القطب يرن عندما يكون أقصر قليلاً من λ/2 (نحو 0.476 λ) فتلغى المفاعلة 42.5 Ω، ومقاومته عندها نحو 66 Ω.', 'A dipole resonates slightly shorter than λ/2 (about 0.476 λ), where the 42.5 Ω reactance cancels; its resistance there is about 66 Ω.'],
    {ant: 'dip', f: 1000, L: 15}, [12, 15, 18].map(L => [set([`الطول ${L} cm`, `Length ${L} cm`], {L}, ['c:L']), settle, set(['حرّك التردد إلى الرنين', 'Tune to resonance'], {}, ['c:f']), G.do(['ضع المؤشر على الرنين', 'Put the marker on resonance'], (S, X) => { S.f = Math.round(X.R.fr); }, ['c:f'], 'knob'), settle, rec]).flat(),
    {tol: 0.005, cols: [{h: 'L', u: 'cm', d: 0, v: S => S.L}, {h: 'fres', u: 'MHz', d: 0, v: (S, R) => R.fr, th: S => { const r = -42.5 / 430, x = (r + Math.sqrt(r * r + 4)) / 2; return x * 150 / (S.L / 100); }}, {h: 'L/λ', d: 3, v: (S, R) => S.L / 100 / (300 / R.fr)}, {h: 'Rin', u: 'Ω', d: 1, v: S => Zin(S, S.f)[0]}],
     chk: [{t: ['الهوائي الأطول يرن بتردد أقل', 'Longer antenna resonates lower'], ok: (S, R, X) => X.rows().length >= 3}]}),
  ex('e04', ['المطابقة بمحوّل ربع الموجة', 'Matching with a quarter-wave transformer'],
    ['قياس VSWR لثنائي قطب مطوي (نحو 290 Ω) على خط 50 Ω ثم مطابقته.', 'Measure VSWR of a folded dipole (about 290 Ω) on a 50 Ω line, then match it.'],
    ['الثنائي المطوي ممانعته 4 أضعاف العادي. محوّل λ/4 بممانعة Zt = √(50 × RL) يحول الحمل إلى 50 Ω عند تردد التصميم فقط، ويضيق النطاق حوله.', 'The folded dipole has four times the impedance. A λ/4 section of Zt = √(50 × RL) turns the load into 50 Ω at the design frequency only, with a limited band around it.'],
    {ant: 'fold', f: 1000, f0: 1000}, [settle, rec, G.do(['أضف المحوّل', 'Add the transformer'], (S, X) => { if (!S.match) act('match', S, X); }, ['c:act:match:1']), settle, rec, set(['ابتعد عن التصميم 15%', 'Move 15 % off design'], {f: 1150}, ['c:f']), settle, rec],
    {tol: 0.01, cols: [{h: 'f', u: 'MHz', d: 0, v: S => S.f}, {h: ['محوّل', 'Transformer'], v: S => (S.match ? `${S.zt.toFixed(0)} Ω` : '—')}, {h: 'Re Zin', u: 'Ω', d: 1, v: S => Zin(S, S.f)[0]}, {h: 'VSWR', d: 2, v: S => vswr(gam(S, S.f))}, {h: ['القدرة المرتدة', 'Reflected'], u: '%', d: 1, v: S => 100 * gam(S, S.f) ** 2}],
     chk: [{t: ['VSWR قريب من 1 بعد المطابقة', 'VSWR near 1 after matching'], ok: S => S.match && vswr(gam(S, S.f)) < 1.1}]}),
  ex('e05', ['أحادي القطب فوق مستوى أرضي', 'Monopole over a ground plane'],
    ['مقارنة ممانعة ونمط وكسب أحادي القطب λ/4 مع ثنائي القطب λ/2.', 'Compare the impedance, pattern and gain of a λ/4 monopole with a λ/2 dipole.'],
    ['الأرضية تعمل كمرآة فتكمل نصف الهوائي. الممانعة نصف ثنائي القطب (≈ 36 Ω) والكسب أعلى 3 dB لأن القدرة تشع في نصف الفراغ فقط.', 'The ground acts as a mirror completing the other half. Impedance is half the dipole (≈ 36 Ω) and gain is 3 dB higher because power fills only half of space.'],
    {ant: 'dip', L: 15, f: 1000, plane: 'E'}, [settle, rec, set(['أحادي قطب 7.5 cm', 'Monopole 7.5 cm'], {ant: 'mono', h: 7.5}, ['c:set:ant:mono']), settle, rec, ...sweepS],
    {tol: 0.01, cols: [{h: ['الهوائي', 'Antenna'], v: S => ANT[S.ant]}, {h: 'Rin', u: 'Ω', d: 1, v: S => Zin(S, S.f)[0]}, {h: 'D', u: 'dBi', d: 2, v: S => dBi(S), th: S => (S.ant === 'mono' ? 5.16 : 2.15), ta: 0.05}],
     chk: [{t: ['كسب أحادي القطب أعلى بنحو 3 dB', 'Monopole gain about 3 dB higher'], ok: S => S.ant === 'mono' && dBi(S) > 4.9}]}),
  ex('e06', ['هوائي ياغي-أودا: الموجهات والكسب', 'Yagi-Uda: directors and gain'],
    ['قياس الكسب ونسبة الأمام للخلف مع زيادة عدد الموجهات.', 'Measure gain and front-to-back ratio as directors are added.'],
    ['العاكس خلف العنصر المغذى والموجهات أمامه تجعل التيارات بطور يقوي الإشعاع للأمام. كل موجه إضافي يزيد الكسب بمقدار يتناقص.', 'A reflector behind the driven element and directors in front set current phases that reinforce forward radiation. Each extra director adds less gain.'],
    {ant: 'yagi', f: 1000, plane: 'H', nd: 1}, [1, 3, 6].map(n => [set([`${n} موجهات`, `${n} directors`], {nd: n, ang: 0}, ['c:nd']), settle, G.do(['اقرأ الخلف (180°)', 'Read the back (180°)'], (S, X) => { X.R.back = Pr(S, 180); }, ['c:ang']), rec]).flat(),
    {tol: 0.02, cols: [{h: ['الموجهات', 'Directors'], d: 0, v: S => S.nd}, cG, {h: 'F/B', u: 'dB', d: 1, v: (S, R) => Pr(S, 0) - R.back, th: S => gainAt(S, 0) - gainAt(S, 180)}],
     chk: [{t: ['الكسب زاد مع الموجهات', 'Gain rose with directors'], ok: (S, R, X) => X.rows().length >= 3}]}),
  ex('e07', ['قياس الكسب بطريقة الاستبدال', 'Gain measurement by substitution'],
    ['قياس كسب هوائي بوق بمقارنته مع ثنائي قطب مرجعي معروف الكسب.', 'Measure a horn gain by comparing it with a reference dipole of known gain.'],
    ['G_AUT = G_ref + (P_AUT − P_ref) عند نفس المسافة والمرسل. لا نحتاج معرفة قدرة المرسل أو خسارة المسار.', 'G_AUT = G_ref + (P_AUT − P_ref) at the same distance and transmitter. Neither the transmit power nor the path loss needs to be known.'],
    {ant: 'dip', L: 14.3, f: 1000, plane: 'H', ap: 2}, [settle, G.do(['سجّل قراءة المرجع', 'Store the reference reading'], (S, X) => { X.R.pref = Pr(S, 0); X.R.gref = dBi(S) + 10 * Math.log10(1 - gam(S, S.f) ** 2); }), rec, set(['ضع البوق', 'Mount the horn'], {ant: 'horn'}, ['c:set:ant:horn']), settle, rec],
    {tol: 0.01, cols: [{h: ['الهوائي', 'Antenna'], v: S => ANT[S.ant]}, cPr, {h: 'G = Gref + ΔP', u: 'dBi', d: 2, v: (S, R) => R.gref + Pr(S, 0) - R.pref, th: S => dBi(S) + 10 * Math.log10(1 - gam(S, S.f) ** 2) + nearLoss(S), ta: 0.05}],
     chk: [{t: ['قيس كسب البوق', 'Horn gain measured'], ok: (S, R, X) => S.ant === 'horn' && X.rows().length >= 2}]}),
  ex('e08', ['معادلة فريس وخسارة المسار', 'Friis equation and path loss'],
    ['قياس القدرة المستلمة على مسافات مختلفة.', 'Measure received power at several distances.'],
    ['خسارة الفضاء الحر 20 log(4πR/λ): مضاعفة المسافة تنقص القدرة 6 dB (قانون التربيع العكسي)، ومضاعفة التردد تنقصها 6 dB أيضاً لهوائيات ثابتة الكسب.', 'Free-space loss is 20 log(4πR/λ): doubling the distance costs 6 dB (inverse square), and doubling the frequency costs 6 dB too for fixed-gain antennas.'],
    {ant: 'dip', L: 14.3, f: 1000, plane: 'H'}, [2, 4, 8, 16, 32].map(r => [set([`R = ${r} m`, `R = ${r} m`], {R: r}, ['c:R']), settle, rec]).flat(),
    {tol: 0.001, cols: [{h: 'R', u: 'm', d: 0, v: S => S.R}, {h: 'FSPL', u: 'dB', d: 2, v: S => 20 * Math.log10(4 * PI * S.R / lam(S))}, {h: 'Pr', u: 'dBm', d: 2, v: S => Pr(S, 0), th: S => S.pt + GT + dBi(S) + 10 * Math.log10(1 - gam(S, S.f) ** 2) - 20 * Math.log10(4 * PI * S.R / lam(S))}],
     chk: [{t: ['نقصت 6 dB لكل مضاعفة', '6 dB per doubling'], ok: (S, R, X) => X.rows().length >= 5}]}),
  ex('e09', ['فقد عدم تطابق الاستقطاب', 'Polarisation mismatch loss'],
    ['تدوير استقطاب المرسل وقياس هبوط القدرة.', 'Rotate the transmit polarisation and measure the power drop.'],
    ['معامل فقد الاستقطاب PLF = cos²ψ. عند 45° نفقد 3 dB، وعند 90° (أفقي مقابل عمودي) ينقطع الاستقبال نظرياً.', 'Polarisation loss factor PLF = cos²ψ. At 45° we lose 3 dB; at 90° (horizontal against vertical) reception ideally vanishes.'],
    {ant: 'dip', L: 14.3, f: 1000, plane: 'H'}, [0, 30, 45, 60, 80].map(p => [set([`الاستقطاب ${p}°`, `Polarisation ${p}°`], {pol: p}, ['c:pol']), settle, rec]).flat(),
    {tol: 0.001, cols: [{h: 'ψ', u: '°', d: 0, v: S => S.pol}, cPr, {h: ['الفقد', 'Loss'], u: 'dB', d: 2, v: S => Pr(Object.assign({}, S, {pol: 0}), 0) - Pr(S, 0), th: S => -20 * Math.log10(Math.cos(S.pol * PI / 180))}],
     chk: [{t: ['3 dB عند 45°', '3 dB at 45°'], ok: (S, R, X) => X.rows().length >= 3}]}),
  ex('e10', ['مصفوفة من عنصرين: عرضية وطولية', 'Two-element array: broadside and endfire'],
    ['تغيير فرق الطور بين عنصرين متباعدين λ/2 ومراقبة اتجاه الإشعاع.', 'Change the phase between two elements spaced λ/2 and watch where they radiate.'],
    ['β = 0: الموجتان تتجمعان عمودياً على خط المصفوفة (عرضي). β = 180°: تتجمعان على امتداد الخط (طولي) وتلغيان بعضهما عمودياً.', 'β = 0: the waves add perpendicular to the array line (broadside). β = 180°: they add along the line (endfire) and cancel broadside.'],
    {ant: 'arr', N: 2, d: 0.5, beta: 0, f: 1000, plane: 'H'}, [0, 90, 180].map(b => [set([`β = ${b}°`, `β = ${b}°`], {beta: b}, ['c:beta']), ...sweepS, G.do(['اقرأ 90°', 'Read 90°'], (S, X) => { X.R.p90 = Pr(S, 90); }), set(['القرص على 0°', 'Turntable 0°'], {ang: 0}, ['c:ang']), rec]).flat(),
    {tol: 0.02, cols: [{h: 'β', u: '°', d: 0, v: S => S.beta}, {h: 'Pr(0°)', u: 'dBm', d: 1, v: S => Pr(S, 0)}, {h: 'Pr(90°)', u: 'dBm', d: 1, v: (S, R) => R.p90}, {h: ['اتجاه الذروة', 'Peak at'], u: '°', d: 0, v: S => Math.abs(S.pk || 0), th: S => Math.abs(Math.asin(Math.min(1, S.beta / 180 / (2 * S.d))) * 180 / PI), ta: 1.5}],
     chk: [{t: ['انقلب الإشعاع من عرضي إلى طولي', 'Radiation switched from broadside to endfire'], ok: S => S.beta === 180 && Math.abs(Math.abs(S.pk) - 90) < 2}]}),
  ex('e11', ['مصفوفة خطية: عدد العناصر وتوجيه الحزمة', 'Linear array: element count and beam steering'],
    ['قياس الكسب وعرض الحزمة لـ 2 و4 و8 عناصر، ثم توجيه الحزمة إلكترونياً.', 'Measure gain and beamwidth for 2, 4 and 8 elements, then steer the beam electronically.'],
    ['زيادة N تضيق الحزمة (≈ 102°/N) وتزيد الكسب ≈ 10 log N. فرق طور متدرج β يوجه الحزمة إلى sin φ = −β/(2π d/λ) بلا تحريك ميكانيكي، وهو مبدأ رادار المصفوفة الطورية و5G.', 'More elements narrow the beam (≈ 102°/N) and add ≈ 10 log N of gain. A progressive phase β steers the beam to sin φ = −β/(2π d/λ) with no moving parts, the principle behind phased-array radar and 5G.'],
    {ant: 'arr', N: 2, d: 0.5, beta: 0, f: 1000, plane: 'H'}, [...[2, 4, 8].map(n => [set([`N = ${n}`, `N = ${n}`], {N: n, ang: 0}, ['c:N']), settle, rec]).flat(), set(['وجّه الحزمة: β = −90°', 'Steer: β = −90°'], {beta: -90}, ['c:beta']), ...sweepS, set(['القرص على اتجاه الذروة', 'Turntable on the peak'], {}, ['c:ang']), G.do(['ضع القرص على الذروة', 'Put the turntable on the peak'], S => { S.ang = S.pk; }), rec],
    {tol: 0.02, cols: [{h: 'N', d: 0, v: S => S.N}, {h: 'β', u: '°', d: 0, v: S => S.beta}, {h: ['اتجاه الحزمة', 'Beam'], u: '°', d: 1, v: S => S.ang, th: S => Math.asin(-S.beta / 180 / (2 * S.d)) * 180 / PI, ta: 1}, cG, {h: 'HPBW', u: '°', d: 1, v: S => hpbw(S)}],
     chk: [{t: ['الحزمة توجهت إلى 30°', 'Beam steered to 30°'], ok: S => S.beta === -90 && Math.abs(S.ang - 30) <= 1}]}),
  ex('e12', ['هوائي البوق: الفتحة والكسب', 'Horn antenna: aperture and gain'],
    ['قياس كسب البوق وعرض حزمته لفتحات مختلفة.', 'Measure horn gain and beamwidth for several apertures.'],
    ['الكسب يتناسب مع مساحة الفتحة: G ≈ 4π A ε / λ² بكفاءة فتحة ε بين 0.5 و0.9 حسب تصميم البوق. مضاعفة البعدين ترفع الكسب 6 dB وتضيق الحزمة للنصف.', 'Gain follows aperture area: G ≈ 4π A ε / λ² with aperture efficiency ε between 0.5 and 0.9 depending on the horn design. Doubling both sides adds 6 dB and halves the beamwidth.'],
    {ant: 'horn', f: 1000, plane: 'H', R: 40}, [1, 2, 4].map(a => [set([`الفتحة ${a} λ`, `Aperture ${a} λ`], {ap: a, ang: 0}, ['c:ap']), settle, rec]).flat(),
    {tol: 0.02, cols: [{h: 'a', u: 'λ', d: 1, v: S => S.ap}, cG, {h: ['كفاءة الفتحة', 'Aperture eff.'], u: '%', d: 0, v: S => 100 * directivity(S).D / (4 * PI * S.ap * S.ap * 0.8)}, {h: 'HPBW', u: '°', d: 1, v: S => hpbw(S)}],
     chk: [{t: ['الكسب زاد مع الفتحة', 'Gain grew with aperture'], ok: (S, R, X) => X.rows().length >= 3}]}),
  ex('e13', ['الهوائي الرقعي: الطول والعازل والتغذية الداخلة', 'Patch antenna: length, substrate and inset feed'],
    ['قياس تردد رنين الرقعة لعازلين، ثم إيجاد عمق التغذية الذي يطابق 50 Ω.', 'Measure patch resonance for two substrates, then find the inset depth that matches 50 Ω.'],
    ['f ≈ c / (2 (L + 2ΔL) √εeff). ممانعة الحافة نحو 240 Ω وتقل بالتغذية الداخلة: R(y) = Redge cos²(π y / L)، فالمطابقة عند y ≈ 0.35 L.', 'f ≈ c / (2 (L + 2ΔL) √εeff). Edge resistance is about 240 Ω and falls with an inset: R(y) = Redge cos²(π y / L), so 50 Ω sits near y ≈ 0.35 L.'],
    {ant: 'patch', Lp: 70, er: 4.4, yi: 0, f: 1000, plane: 'E'}, [G.do(['ضع المؤشر على الرنين', 'Marker on resonance'], (S, X) => { S.f = Math.round(X.R.fr); }, ['c:f'], 'knob'), settle, rec, set(['عازل εr = 2.2', 'Substrate εr = 2.2'], {er: 2.2}, ['c:er']), settle, G.do(['ضع المؤشر على الرنين', 'Marker on resonance'], (S, X) => { S.f = Math.round(X.R.fr); }, ['c:f'], 'knob'), settle, rec, G.do(['عمق التغذية للمطابقة', 'Inset depth for a match'], S => { S.yi = Math.round(S.Lp / PI * Math.acos(Math.sqrt(50 / 240))); }, ['c:yi'], 'knob'), settle, rec],
    {tol: 0.01, cols: [{h: 'εr', d: 1, v: S => S.er}, {h: 'y', u: 'mm', d: 0, v: S => S.yi}, {h: 'fres', u: 'MHz', d: 0, v: (S, R) => R.fr, th: S => patchFr(S)}, {h: 'Rin', u: 'Ω', d: 1, v: S => Zin(S, S.f)[0]}, {h: 'VSWR', d: 2, v: S => vswr(gam(S, S.f))}],
     chk: [{t: ['الرقعة تطابقت (VSWR < 1.3)', 'Patch matched (VSWR < 1.3)'], ok: S => S.ant === 'patch' && S.yi > 0 && vswr(gam(S, S.f)) < 1.3}]}),
  ex('e14', ['الحلقة الصغيرة ومقاومة الإشعاع', 'Small loop and radiation resistance'],
    ['قياس ممانعة حلقة صغيرة لمحيطات مختلفة ومقارنة مقاومة إشعاعها بمقاومة الفقد.', 'Measure a small loop for several circumferences and compare radiation resistance with loss resistance.'],
    ['Rr = 20π² (C/λ)⁴: حلقة محيطها 0.1 λ مقاومتها نحو 0.02 Ω فقط، أصغر من فقد النحاس، فكفاءتها ضعيفة ومفاعلتها الحثية كبيرة. لهذا تستخدم للاستقبال (راديو AM ومحددات الاتجاه).', 'Rr = 20π² (C/λ)⁴: a 0.1 λ loop has only about 0.02 Ω, less than its copper loss, so efficiency is poor and reactance large. That is why small loops are used for reception (AM radios, direction finders).'],
    {ant: 'loop', f: 1000, lc: 3, plane: 'E'}, [3, 6, 9].map(c => [set([`المحيط ${c} cm`, `Circumference ${c} cm`], {lc: c}, ['c:lc']), settle, rec]).flat(),
    {tol: 0.01, cols: [{h: 'C/λ', d: 2, v: S => S.lc / 100 / lam(S)}, {h: 'Rr', u: 'Ω', d: 3, v: S => Zin(S, S.f)[0] - 0.08, th: S => 20 * PI * PI * (S.lc / 100 / lam(S)) ** 4}, {h: ['الكفاءة', 'Efficiency'], u: '%', d: 1, v: S => { const r = Zin(S, S.f)[0] - 0.08; return 100 * r / (r + 0.08); }}, {h: 'VSWR', d: 0, v: S => vswr(gam(S, S.f))}],
     chk: [{t: ['الكفاءة تحسنت مع كبر الحلقة', 'Efficiency improved with size'], ok: (S, R, X) => X.rows().length >= 3}]}),
  ex('e15', ['المجال القريب والبعيد', 'Near field and far field'],
    ['قياس كسب بوق كبير على مسافات مختلفة ومقارنته بفريس.', 'Measure a large horn gain at several distances and compare with Friis.'],
    ['قبل المسافة 2D²/λ تصل الموجة من أطراف الفتحة بطور مختلف عن مركزها فيظهر الكسب أقل من الحقيقي. لذلك تقاس الهوائيات في المجال البعيد أو في غرف مضادة للانعكاس بمسافة كافية.', 'Inside 2D²/λ, waves from the aperture edges arrive out of phase with the centre, so the gain reads low. Antennas are therefore measured in the far field, or in anechoic chambers with enough distance.'],
    {ant: 'horn', ap: 4, f: 1000, plane: 'H'}, [1, 2, 4, 10, 20].map(r => [set([`R = ${r} m`, `R = ${r} m`], {R: r}, ['c:R']), settle, rec]).flat(),
    {tol: 0.01, cols: [{h: 'R', u: 'm', d: 0, v: S => S.R}, {h: '2D²/λ', u: 'm', d: 1, v: S => 2 * (S.ap * lam(S)) ** 2 / lam(S)}, {h: ['خطأ الكسب', 'Gain error'], u: 'dB', d: 2, v: S => cG.v(S) - gainAt(S, 0), th: S => nearLoss(S), ta: 0.02}],
     chk: [{t: ['الخطأ صغير بعد 2D²/λ', 'Small error beyond 2D²/λ'], ok: S => S.R >= 20 && Math.abs(nearLoss(S)) < 0.1}]})
];

window.XLAB.run({
  id: 'antenna', vb: [2000, 1330], init, exps: EXPS, jl, sub: 1,
  lims: {ang: {min: -180, max: 180, step: 1}, f: {min: 300, max: 3000, step: 1}, R: {min: 1, max: 40, step: 1}, pol: {min: 0, max: 90, step: 5}, L: {min: 3, max: 45, step: 0.1}, h: {min: 2, max: 20, step: 0.1}, lc: {min: 1, max: 15, step: 0.5}, nd: {min: 0, max: 10, step: 1}, N: {min: 2, max: 12, step: 1}, d: {min: 0.1, max: 1.2, step: 0.05}, beta: {min: -180, max: 180, step: 5}, ap: {min: 0.5, max: 6, step: 0.5}, Lp: {min: 30, max: 120, step: 1}, er: {min: 1, max: 10.2, step: 0.1}, yi: {min: 0, max: 60, step: 1}},
  stat, dyn, chips, act,
  tick: (S, R, dt, X) => tick(S, R, dt, X),
  onReset: (S, X) => { const R = X.R; if (R) Object.keys(R).forEach(k => delete R[k]); }
});
})();
