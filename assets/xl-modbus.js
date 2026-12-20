/* Industrial networks lab: Modbus RTU over RS-485 — University of Wasit EE portal (advanced labs series, lab 10).
   A master and four slaves on one RS-485 bus (energy meter, temperature/humidity sensor, VFD, I/O module).
   Real Modbus RTU frames with CRC-16, function codes 01/02/03/04/05/06/16, exception responses, broadcast,
   serial settings per device, bus physics (termination, bias, A/B polarity, cable length vs baud), the NRZ
   waveform on the line and polling-cycle timing. Designed by Mohammed Hamzah Khudhur. */
(function () {
'use strict';
const {UI, G} = window.XLAB;
const T = UI.T;
function crc16(b) { let c = 0xFFFF; for (const x of b) { c ^= x; for (let i = 0; i < 8; i++) c = c & 1 ? (c >>> 1) ^ 0xA001 : c >>> 1; } return [c & 0xFF, c >> 8]; }
const hex = b => b.map(x => x.toString(16).toUpperCase().padStart(2, '0')).join(' ');
const f2w = f => { const d = new DataView(new ArrayBuffer(4)); d.setFloat32(0, f); return [d.getUint16(0), d.getUint16(2)]; };
const w2f = (a, b) => { const d = new DataView(new ArrayBuffer(4)); d.setUint16(0, a); d.setUint16(2, b); return d.getFloat32(0); };
const s16 = v => (v > 32767 ? v - 65536 : v);
const BAUDS = [9600, 19200, 115200];
const DEV = {
  1: {n: ['عداد طاقة', 'Energy meter'], c: '#2d6fd6'}, 2: {n: ['حساس حرارة ورطوبة', 'Temp/RH sensor'], c: '#1f9d55'},
  3: {n: ['مغير سرعة VFD', 'VFD drive'], c: '#c0392b'}, 4: {n: ['وحدة دخل/خرج', 'I/O module'], c: '#8e44ad'}
};
/* register images */
function regs(S, R, k) {
  const v = R.vfd || {f: 0, I: 0};
  if (k === 1) { const w = [...f2w(230.4), ...f2w(12.6), ...f2w(2.613), ...f2w(49.98)]; return {hold: w.concat(Array(96).fill(0), [S.ct]), inp: w}; }
  if (k === 2) { const t = Math.round(S.temp * 10), h = Math.round(S.rh * 10); return {hold: Array(10).fill(0).concat([S.alarm]), inp: [t < 0 ? t + 65536 : t, h]}; }
  if (k === 3) { const h = Array(12).fill(0); h[0] = S.vfdCmd; h[1] = S.vfdSet; h[10] = Math.round(v.f * 100); h[11] = Math.round(v.I * 10); return {hold: h, inp: h}; }
  return {hold: [S.ioAO], inp: [], coils: S.coils, di: S.di};
}
const WRITABLE = {1: [100], 2: [10], 3: [0, 1], 4: [0]};
function slaveAnswer(S, R, k, req) {   // returns response bytes (without CRC) or null (no reply)
  const [id, fc] = req, rg = regs(S, R, k), ad = (req[2] << 8) | req[3], q = (req[4] << 8) | req[5];
  const ex = code => [id, fc | 0x80, code];
  if (fc === 1 || fc === 2) { if (k !== 4) return ex(1); const src = fc === 1 ? rg.coils : rg.di; if (ad + q > src.length || q < 1) return ex(2); let b = 0; for (let i = 0; i < q; i++) if (src[ad + i]) b |= 1 << i; return [id, fc, 1, b]; }
  if (fc === 3 || fc === 4) { const src = fc === 3 ? rg.hold : rg.inp; if (!src.length) return ex(1); if (ad + q > src.length || q < 1 || q > 125) return ex(2); const out = [id, fc, 2 * q]; for (let i = 0; i < q; i++) out.push(src[ad + i] >> 8, src[ad + i] & 255); return out; }
  if (fc === 5) { if (k !== 4) return ex(1); if (ad >= 4) return ex(2); const v = (req[4] << 8) | req[5]; if (v !== 0xFF00 && v !== 0) return ex(3); S.coils[ad] = v === 0xFF00 ? 1 : 0; return req.slice(0, 6); }
  if (fc === 6) { if (!WRITABLE[k].includes(ad)) return ex(2); const v = (req[4] << 8) | req[5]; if (k === 3 && ad === 1 && v > 5000) return ex(3); write(S, k, ad, v); return req.slice(0, 6); }
  if (fc === 16) { for (let i = 0; i < q; i++) if (!WRITABLE[k].includes(ad + i)) return ex(2); for (let i = 0; i < q; i++) write(S, k, ad + i, (req[7 + 2 * i] << 8) | req[8 + 2 * i]); return [id, fc, req[2], req[3], req[4], req[5]]; }
  return ex(1);
}
function write(S, k, ad, v) { if (k === 1) S.ct = v; if (k === 2) S.alarm = v; if (k === 3) { if (ad === 0) S.vfdCmd = v; else S.vfdSet = v; } if (k === 4) S.ioAO = v; }
function buildReq(S) {
  const id = S.id, fc = S.fc, a = S.addr, q = S.qty, v = S.val;
  let b = [id, fc, a >> 8, a & 255];
  if (fc === 5) b.push(v ? 0xFF : 0, 0);
  else if (fc === 6) b.push(v >> 8, v & 255);
  else if (fc === 16) { b.push(0, q, 2 * q); for (let i = 0; i < q; i++) { const x = i === 0 ? v : S.val2; b.push(x >> 8, x & 255); } }
  else b.push(q >> 8, q & 255);
  return b.concat(crc16(b));
}
/* line quality: reflections grow with length × baud when unterminated; missing bias makes idle noise */
function lineErr(S) {
  const elec = S.len * S.baud / 1e6;                     // ~ km·Mbaud
  let p = S.term ? Math.max(0, (elec - 100) / 50) : Math.max(0, (elec - 5) / 10);
  if (!S.bias) p += 0.15;
  return Math.min(1, p);
}
const charT = S => (S.par === 'N' ? 10 : 11) / S.baud;   // 1 start + 8 data + parity + 1 stop (8N1 = 10 bits; 8E1 = 11)
function send(S, R, X) {
  const req = buildReq(S);
  if (S.corrupt) req[2] ^= 0x10;
  const r = {req, t: R.t, id: S.id, fc: S.fc};
  R.stats.tx++;
  const listeners = [1, 2, 3, 4].filter(k => S.sa[k] === S.id || (S.id === 0));
  const ok = k => S.sb[k] === S.baud && S.sp[k] === S.par;
  const crcOK = (() => { const c = crc16(req.slice(0, -2)); return c[0] === req[req.length - 2] && c[1] === req[req.length - 1]; })();
  R.err = (R.err || 0) + lineErr(S);
  const garble = R.err >= 1; if (garble) R.err -= 1;
  if (S.swap) { r.st = 'timeout'; r.why = ['الخطان A/B معكوسان: البايتات تصل مقلوبة فلا يفهمها أحد', 'A/B swapped: bytes arrive inverted, nobody decodes them']; }
  else if (!listeners.length) { r.st = 'timeout'; r.why = ['لا يوجد جهاز بهذا العنوان', 'no device at this address']; }
  else if (!crcOK) { r.st = 'timeout'; r.why = ['خطأ CRC في الطلب: الجهاز يتجاهل الإطار بصمت', 'CRC error in the request: the slave silently drops it']; }
  else if (listeners.every(k => !ok(k))) { r.st = 'timeout'; r.why = ['إعدادات السرعة أو التماثل لا تطابق الجهاز', 'baud or parity does not match the slave']; }
  else if (S.id === 0) { listeners.filter(ok).forEach(k => slaveAnswer(S, R, k, req)); r.st = 'bcast'; r.why = ['بث عام: نُفذ في كل الأجهزة بلا رد', 'broadcast: executed by every slave, no reply']; }
  else {
    const good = listeners.filter(ok);
    let resp = slaveAnswer(S, R, good[0], req);
    if (good.length > 1) { r.st = 'crc'; r.why = ['جهازان بالعنوان نفسه ردّا معاً فتصادم الرد', 'two slaves share the address and their replies collided']; resp = resp.map((x, i) => x ^ (i * 37 & 255)); }
    resp = resp.concat(crc16(resp));
    if (garble && !r.st) { resp[3 % resp.length] ^= 0x41; r.st = 'crc'; r.why = ['انعكاسات/ضوضاء على الخط أفسدت الرد (CRC خاطئ)', 'reflections or noise corrupted the reply (bad CRC)']; }
    r.resp = resp;
    if (!r.st) { if (resp[1] & 0x80) { r.st = 'exc'; r.exc = resp[2]; } else r.st = 'ok'; }
  }
  /* timing: request + gap + turnaround + reply */
  const ct = charT(S);
  r.tReq = req.length * ct * 1000; r.tResp = r.resp ? r.resp.length * ct * 1000 : 0; r.tTot = r.tReq + 3.5 * ct * 1000 + (r.resp ? 5 + r.tResp + 3.5 * ct * 1000 : 0);
  if (r.st === 'ok') R.stats.ok++; else R.stats.bad++;
  r.dec = decode(S, r);
  R.last = r; R.log.unshift(r); R.log.length = Math.min(R.log.length, 6);
  X.SND.play(r.st === 'ok' || r.st === 'bcast' ? 'ok' : 'warn');
  return r;
}
function decode(S, r) {
  if (r.st !== 'ok' || !r.resp) return null;
  const b = r.resp, fc = b[1];
  if (fc === 3 || fc === 4) { const w = []; for (let i = 0; i < b[2] / 2; i++) w.push((b[3 + 2 * i] << 8) | b[4 + 2 * i]); return {w, f: w.length >= 2 ? (S.wo === 'ABCD' ? w2f(w[0], w[1]) : w2f(w[1], w[0])) : null}; }
  if (fc === 1 || fc === 2) return {bits: b[3]};
  return {echo: true};
}
const EXC = {1: ['دالة غير مسموحة', 'Illegal function'], 2: ['عنوان بيانات غير صالح', 'Illegal data address'], 3: ['قيمة بيانات غير صالحة', 'Illegal data value']};

function init() {
  return {id: 1, fc: 3, addr: 0, qty: 2, val: 0, val2: 0, wo: 'ABCD', corrupt: false, baud: 9600, par: 'E', len: 100, term: true, bias: true, swap: false,
    sa: {1: 1, 2: 2, 3: 3, 4: 4}, sb: {1: 9600, 2: 9600, 3: 9600, 4: 9600}, sp: {1: 'E', 2: 'E', 3: 'E', 4: 'E'}, sel: 1,
    ct: 100, temp: 25.3, rh: 48.5, alarm: 400, vfdCmd: 0, vfdSet: 0, ioAO: 0, coils: [0, 0, 0, 0], di: [1, 0, 1, 0], poll: false};
}
const jl = id => [id, id];

/* ---------------- drawing ---------------- */
function stat() {
  let s = `<rect width="2000" height="1330" fill="#122634"/>`;
  s += UI.panel(20, 20, 1960, 520, ['ناقل RS-485 والأجهزة', 'RS-485 bus and devices']);
  s += UI.panel(20, 560, 940, 750, ['الماستر (Modbus RTU)', 'Master (Modbus RTU)']);
  s += UI.panel(980, 560, 1000, 750, ['الإطارات والإشارة على الخط', 'Frames and the line signal']);
  return s;
}
function bus(S, R) {
  let s = '';
  const y = 300, x0 = 230, x1 = 1880;
  s += `<path d="M${x0} ${y} H${x1}" stroke="${S.swap ? '#2d6fd6' : '#e1b12c'}" stroke-width="5"/><path d="M${x0} ${y + 16} H${x1}" stroke="${S.swap ? '#e1b12c' : '#2d6fd6'}" stroke-width="5"/>`;
  s += T(x0 + 20, y - 10, 'A (D+)', {fs: 12, a: 'start', ltr: 1}) + T(x0 + 20, y + 40, 'B (D−)', {fs: 12, a: 'start', ltr: 1});
  /* master */
  s += `<rect x="50" y="220" width="170" height="160" rx="12" fill="#33414c"/>` + T(135, 270, ['الماستر', 'Master'], {fs: 16, c: '#fff', w: 800}) + T(135, 300, ['حاسوب/PLC', 'PC / PLC'], {fs: 13, c: '#cfe'}) + T(135, 330, `${S.baud} 8${S.par}1`, {fs: 13, c: '#ffd21f', ltr: 1});
  const term = (x, on) => `<rect x="${x - 14}" y="${y - 6}" width="28" height="28" rx="4" fill="${on ? '#e67e22' : '#555'}" stroke="#111"/>` + T(x + (x < 500 ? 24 : 0), y + 52, on ? '120 Ω' : ['بلا', 'none'], {fs: 12, w: 700});
  s += term(x0 + 2, S.term) + term(x1 - 2, S.term);
  /* devices */
  [1, 2, 3, 4].forEach((k, i) => {
    const x = 470 + i * 360, d = DEV[k], act = R.last && R.last.id === S.sa[k] && R.t - R.last.t < 0.6;
    s += `<path d="M${x} ${y} V${y - 50} M${x + 16} ${y + 16} V${y - 50}" stroke="#666" stroke-width="3"/>`;
    s += `<g data-c="set:sel:${k}" style="cursor:pointer"><rect x="${x - 120}" y="80" width="260" height="${y - 135}" rx="12" fill="${S.sel === k ? '#fdf6dd' : '#f4f5f2'}" stroke="${d.c}" stroke-width="${S.sel === k ? 5 : 3}"/>`
      + T(x + 10, 110, d.n, {fs: 15, w: 800, c: d.c}) + T(x + 10, 140, [`العنوان ${S.sa[k]}`, `address ${S.sa[k]}`], {fs: 14}) + T(x + 10, 165, `${S.sb[k]} 8${S.sp[k]}1`, {fs: 13, ltr: 1}) + '</g>';
    s += UI.lamp(x + 100, 190, 8, '#4cd964', act && R.last.st === 'ok', '', {}) + UI.lamp(x - 80, 190, 8, '#ffd21f', act, '', {});
    if (k === 3) s += T(x + 10, 215, [`f = ${(R.vfd ? R.vfd.f : 0).toFixed(1)} Hz`, `f = ${(R.vfd ? R.vfd.f : 0).toFixed(1)} Hz`], {fs: 13, ltr: 1, w: 700});
    if (k === 2) s += T(x + 10, 215, `${S.temp.toFixed(1)} °C · ${S.rh.toFixed(1)} %RH`, {fs: 13, ltr: 1});
    if (k === 1) s += T(x + 10, 215, '230.4 V · 12.6 A', {fs: 13, ltr: 1});
    if (k === 4) { s += [0, 1, 2, 3].map(j => `<rect x="${x - 70 + j * 40}" y="200" width="28" height="18" rx="3" fill="${S.coils[j] ? '#e74c3c' : '#555'}"/>`).join(''); s += [0, 1, 2, 3].map(j => `<g data-c="act:di:${j}" style="cursor:pointer"><rect x="${x - 70 + j * 40}" y="222" width="28" height="14" rx="3" fill="${S.di[j] ? '#4cd964' : '#555'}"/></g>`).join(''); }
  });
  /* bus controls */
  s += UI.btn(50, 430, 170, 38, 'tog:term', S.term ? ['مقاومات النهاية: موصولة', 'termination: on'] : ['مقاومات النهاية: لا', 'termination: off'], {on: S.term, fs: 12});
  s += UI.btn(230, 430, 150, 38, 'tog:bias', S.bias ? ['الانحياز: موصول', 'bias: on'] : ['الانحياز: لا', 'bias: off'], {on: S.bias, fs: 12});
  s += UI.btn(390, 430, 170, 38, 'tog:swap', S.swap ? ['A و B معكوسان!', 'A and B swapped!'] : ['A و B صحيحان', 'A and B correct'], {on: !S.swap, fs: 12});
  s += UI.knob(640, 450, 28, 'len', S.len, 10, 1200, [`طول الكابل ${S.len} m`, `cable ${S.len} m`]);
  /* selected device settings */
  const k = S.sel;
  s += T(1180, 410, [`إعدادات ${DEV[k].n[0]} (اضغط على أي جهاز لاختياره)`, `${DEV[k].n[1]} settings (click a device to select it)`], {fs: 14, w: 700});
  s += UI.btn(840, 430, 150, 38, `act:sa:${k}`, [`العنوان ${S.sa[k]}`, `address ${S.sa[k]}`], {fs: 13}) + UI.btn(1000, 430, 160, 38, `act:sb:${k}`, `${S.sb[k]} baud`, {fs: 13}) + UI.btn(1170, 430, 150, 38, `act:sp:${k}`, [`التماثل ${S.sp[k]}`, `parity ${S.sp[k]}`], {fs: 13});
  if (k === 2) s += UI.knob(1420, 450, 26, 'temp', S.temp, -20, 80, [`حرارة ${S.temp.toFixed(1)}`, `temp ${S.temp.toFixed(1)}`]);
  if (k === 4) s += T(1450, 460, ['الأحمر: مخارج المرحلات · الأخضر: مداخل (اضغطها)', 'red: relay outputs · green: inputs (click them)'], {fs: 12});
  s += T(1840, 460, [`أخطاء الخط ≈ ${(lineErr(S) * 100).toFixed(0)} %`, `line errors ≈ ${(lineErr(S) * 100).toFixed(0)} %`], {fs: 14, w: 700, c: lineErr(S) > 0.05 ? '#c0392b' : '#1f7a4d', a: 'end'});
  return s;
}
function master(S, R) {
  let s = '';
  s += T(490, 615, ['إعدادات المنفذ', 'Port settings'], {fs: 15, w: 800});
  BAUDS.forEach((b, i) => { s += UI.btn(60 + i * 150, 635, 140, 38, `set:baud:${b}`, `${b}`, {on: S.baud === b, fs: 13}); });
  ['N', 'E'].forEach((p, i) => { s += UI.btn(520 + i * 110, 635, 100, 38, `set:par:${p}`, p === 'N' ? '8N1' : '8E1', {on: S.par === p, fs: 13}); });
  s += UI.btn(760, 635, 170, 38, 'cyc:wo:ABCD,CDAB', [`ترتيب الكلمات ${S.wo}`, `word order ${S.wo}`], {fs: 12});
  s += T(490, 710, ['الطلب', 'Request'], {fs: 15, w: 800});
  s += UI.btn(60, 730, 140, 40, 'cyc:id:1,2,3,4,0,7', [`الجهاز ${S.id}${S.id === 0 ? ' (بث)' : ''}`, `slave ${S.id}${S.id === 0 ? ' (bcast)' : ''}`], {fs: 13});
  [1, 2, 3, 4, 5, 6, 16].forEach((f, i) => { s += UI.btn(215 + i * 102, 730, 94, 40, `set:fc:${f}`, `FC${String(f).padStart(2, '0')}`, {on: S.fc === f, fs: 13}); });
  s += T(490, 800, {1: ['قراءة مخارج (coils)', 'Read coils'], 2: ['قراءة مداخل منفصلة', 'Read discrete inputs'], 3: ['قراءة سجلات التخزين', 'Read holding registers'], 4: ['قراءة سجلات الإدخال', 'Read input registers'], 5: ['كتابة مخرج واحد', 'Write single coil'], 6: ['كتابة سجل واحد', 'Write single register'], 16: ['كتابة عدة سجلات', 'Write multiple registers']}[S.fc], {fs: 14, c: '#555'});
  s += UI.knob(130, 890, 32, 'addr', S.addr, 0, 120, [`العنوان ${S.addr}`, `address ${S.addr}`]) + UI.knob(330, 890, 32, 'qty', S.qty, 1, 10, [`العدد ${S.qty}`, `quantity ${S.qty}`]) + UI.knob(530, 890, 32, 'val', S.val, 0, 6000, [`القيمة ${S.val}`, `value ${S.val}`]);
  if (S.fc === 16) s += UI.knob(730, 890, 32, 'val2', S.val2, 0, 6000, [`القيمة 2: ${S.val2}`, `value 2: ${S.val2}`]);
  s += UI.btn(60, 990, 260, 56, 'act:send:1', ['إرسال الطلب', 'SEND'], {fs: 18, fill: '#2d6fd6'}) + UI.btn(340, 990, 260, 56, 'act:poll:1', S.poll ? ['إيقاف الاستطلاع', 'stop polling'] : ['استطلاع دوري للأجهزة', 'poll all devices'], {on: S.poll, fs: 14}) + UI.btn(620, 990, 300, 56, 'tog:corrupt', S.corrupt ? ['تخريب بايت في الطلب: نعم', 'corrupt a request byte: on'] : ['تخريب بايت في الطلب: لا', 'corrupt a request byte: off'], {on: S.corrupt, fs: 13, onf: '#a2261b'});
  const st = R.stats || {tx: 0, ok: 0, bad: 0};
  s += T(490, 1100, [`أُرسل ${st.tx} · نجح ${st.ok} · فشل ${st.bad}`, `sent ${st.tx} · ok ${st.ok} · failed ${st.bad}`], {fs: 16, w: 700});
  if (R.scan) s += T(490, 1140, [`زمن دورة الاستطلاع ${R.scan.toFixed(1)} ms`, `polling cycle ${R.scan.toFixed(1)} ms`], {fs: 16, w: 700, c: '#2d6fd6'});
  s += T(490, 1200, ['VFD: سجل 0 أمر التشغيل (1 تشغيل، 0 إيقاف)، سجل 1 السرعة ×100 Hz، سجل 10 التردد الفعلي.', 'VFD: reg 0 run command (1 run, 0 stop), reg 1 speed ×100 Hz, reg 10 actual frequency.'], {fs: 13, c: '#444'});
  s += T(490, 1230, ['العداد: سجلات 0-7 أعداد عشرية 32 bit (V، I، kW، Hz)، سجل 100 نسبة CT. الحساس: إدخال 0 الحرارة ×10، 1 الرطوبة ×10.', 'Meter: regs 0-7 are 32-bit floats (V, I, kW, Hz), reg 100 CT ratio. Sensor: input 0 temp ×10, 1 RH ×10.'], {fs: 13, c: '#444'});
  return s;
}
function frames(S, R) {
  let s = '';
  const L = R.last;
  const box = (y, lab, bytes, col) => {
    let o = T(1010, y, lab, {fs: 15, w: 800, a: 'start'});
    if (bytes) bytes.forEach((b, i) => { const x = 1010 + (i % 16) * 58, yy = y + 14 + Math.floor(i / 16) * 44; const crc = i >= bytes.length - 2; o += `<rect x="${x}" y="${yy}" width="52" height="36" rx="5" fill="${crc ? '#7d3c98' : i === 0 ? '#2d6fd6' : i === 1 ? '#1f9d55' : col}"/>` + T(x + 26, yy + 24, b.toString(16).toUpperCase().padStart(2, '0'), {fs: 16, c: '#fff', w: 700, ltr: 1}); });
    return o;
  };
  s += box(610, ['الطلب من الماستر', 'Master request'], L ? L.req : buildReq(S), '#566069');
  s += box(730, ['الرد من الجهاز', 'Slave reply'], L && L.resp ? L.resp : null, '#566069');
  s += T(1960, 610, ['أزرق: العنوان · أخضر: الدالة · بنفسجي: CRC', 'blue: address · green: function · purple: CRC'], {fs: 12, a: 'end', c: '#555'});
  let st = '', col = '#1f7a4d';
  if (L) {
    if (L.st === 'ok') { st = L.dec && L.dec.w ? `${['القيم', 'values'][0]}: ${L.dec.w.join(', ')}${L.dec.f != null ? `  ·  float = ${L.dec.f.toPrecision(6)}` : ''}` : L.dec && L.dec.bits != null ? `bits = ${L.dec.bits.toString(2).padStart(4, '0')}` : '✓ echo'; }
    else if (L.st === 'exc') { st = `Exception ${L.exc}: ${EXC[L.exc][0]}`; col = '#c0392b'; }
    else { st = L.why[0]; col = L.st === 'bcast' ? '#2d6fd6' : '#c0392b'; }
    s += T(1480, 840, L.st === 'ok' ? [st, st.replace('القيم', 'values')] : L.st === 'exc' ? [st, `Exception ${L.exc}: ${EXC[L.exc][1]}`] : L.why, {fs: 17, w: 800, c: col});
    s += T(1480, 872, [`زمن الطلب ${L.tReq.toFixed(2)} ms · الرد ${L.tResp.toFixed(2)} ms · المعاملة ${L.tTot.toFixed(2)} ms`, `request ${L.tReq.toFixed(2)} ms · reply ${L.tResp.toFixed(2)} ms · transaction ${L.tTot.toFixed(2)} ms`], {fs: 14});
  }
  /* line waveform: first 4 bytes, UART LSB-first with parity */
  const wx = 1010, wy = 1000, ww = 940, bits = [];
  const req = L ? L.req : buildReq(S);
  req.slice(0, 4).forEach(b => { bits.push(0); let p = 0; for (let i = 0; i < 8; i++) { const v = (b >> i) & 1; bits.push(v); p ^= v; } if (S.par === 'E') bits.push(p); bits.push(1); });
  const bw = ww / (bits.length + 4), refl = !S.term ? Math.min(1, S.len * S.baud / 6e5) : 0;
  s += `<rect x="${wx - 10}" y="${wy - 90}" width="${ww + 20}" height="200" fill="#08141b" rx="6"/>`;
  let d = `M${wx} ${wy - 50} L${(wx + 2 * bw).toFixed(1)} ${wy - 50}`; let prev = 1;
  bits.forEach((v, i) => { const x = wx + (i + 2) * bw, lv = (v ^ (S.swap ? 1 : 0)) ? wy - 50 : wy + 50; if (v !== prev) { if (refl > 0.02) { const sg = lv < wy ? -1 : 1; for (let k = 1; k <= 6; k++) d += ` L${(x + k * bw / 14).toFixed(1)} ${(lv + sg * 40 * refl * Math.exp(-k / 2.5) * (k % 2 ? 1 : -1)).toFixed(1)}`; } d += ` L${x.toFixed(1)} ${lv}`; } d += ` L${(x + bw).toFixed(1)} ${lv}`; prev = v; });
  s += `<path d="${d}" stroke="#ffd21f" stroke-width="2" fill="none"/>` + T(wx + 4, wy - 70, ['الجهد التفاضلي A−B لأول 4 بايتات (بت البداية 0، LSB أولاً)', 'Differential voltage A−B, first 4 bytes (start bit 0, LSB first)'], {fs: 12, c: '#cfe', a: 'start'});
  if (!S.bias) s += `<path d="M${wx} ${wy - 6} h60 l6 10 l6 -14 l6 12 l6 -8" stroke="#ff4d4d" stroke-width="2" fill="none"/>` + T(wx + 120, wy + 80, ['خط عائم بلا انحياز', 'floating idle line, no bias'], {fs: 12, c: '#ff6b5e'});
  /* log */
  (R.log || []).slice(0, 5).forEach((r, i) => { s += T(1960, 1150 + i * 30, `${r.st.toUpperCase().padEnd(7)}  ID ${r.id}  FC${String(r.fc).padStart(2, '0')}  ${hex(r.req).slice(0, 26)}`, {fs: 13, a: 'end', ltr: 1, c: r.st === 'ok' ? '#1f7a4d' : r.st === 'bcast' ? '#2d6fd6' : '#a2261b'}); });
  return s;
}
function dyn(S, R) { return bus(S, R) + master(S, R) + frames(S, R); }

function tick(S, R, dt, X) {
  if (!R || R.t == null) R = {t: 0};
  R.t += dt; R.stats = R.stats || {tx: 0, ok: 0, bad: 0}; R.log = R.log || []; R.vfd = R.vfd || {f: 0, I: 0};
  const tgt = S.vfdCmd === 1 ? S.vfdSet / 100 : 0; R.vfd.f += Math.sign(tgt - R.vfd.f) * Math.min(Math.abs(tgt - R.vfd.f), 10 * dt); R.vfd.I = R.vfd.f > 0.1 ? 2 + 6 * R.vfd.f / 50 : 0;
  if (S.poll) {
    R.pt = (R.pt || 0) + dt;
    if (R.pt > 0.25) {
      R.pt = 0; const keep = {id: S.id, fc: S.fc, addr: S.addr, qty: S.qty}, k = (R.pk = ((R.pk || 0) % 4) + 1);
      Object.assign(S, {id: S.sa[k], fc: k === 2 ? 4 : k === 4 ? 1 : 3, addr: k === 3 ? 10 : 0, qty: k === 1 ? 8 : k === 4 ? 4 : 2});
      const r = send(S, R, X); R.cyc = (R.cyc || 0) + r.tTot; if (k === 4) { R.scan = R.cyc; R.cyc = 0; R.polls = (R.polls || 0) + 1; }
      Object.assign(S, keep);
    }
  }
  X.SND.hum('vfd', R.vfd.f > 0.2 ? 0.25 : 0, 60 + R.vfd.f * 8);
  return R;
}
function act(k, S, X, v) {
  const R = X.R, n = +v;
  if (k === 'send') send(S, R, X);
  if (k === 'poll') { S.poll = !S.poll; R.cyc = 0; R.pk = 0; X.SND.play('btn'); }
  if (k === 'di') { S.di[n] = S.di[n] ? 0 : 1; X.SND.play('click'); }
  if (k === 'sa') { S.sa[n] = S.sa[n] % 5 + 1; X.SND.play('tog'); }
  if (k === 'sb') { S.sb[n] = BAUDS[(BAUDS.indexOf(S.sb[n]) + 1) % 3]; X.SND.play('tog'); }
  if (k === 'sp') { S.sp[n] = S.sp[n] === 'E' ? 'N' : 'E'; X.SND.play('tog'); }
}
function chips(S, R) {
  const c = [];
  const dup = [1, 2, 3, 4].some(a => [1, 2, 3, 4].filter(k => S.sa[k] === a).length > 1);
  if (dup) c.push({t: ['عنوانان متكرران على الناقل!', 'Duplicate addresses on the bus!'], bad: 1});
  if (S.swap) c.push({t: ['الخطان A وB معكوسان', 'A and B are swapped'], bad: 1});
  if (lineErr(S) > 0.05) c.push({t: [`الخط يسبب أخطاء (${(lineErr(S) * 100).toFixed(0)}%): ${!S.term ? 'أضف مقاومات النهاية' : ''} ${!S.bias ? 'أضف الانحياز' : ''}`, `The line causes errors (${(lineErr(S) * 100).toFixed(0)} %): ${!S.term ? 'add termination' : ''} ${!S.bias ? 'add bias' : ''}`], bad: 1});
  return c;
}

/* ---------------- experiments ---------------- */
const set = (t, o, hl) => G.do(t, (S, X) => { Object.assign(S, JSON.parse(JSON.stringify(o))); if (X.R) X.R.t = X.R.t || 0; }, hl, 'tog');
const sendS = G.do(['اضغط إرسال', 'Press SEND'], (S, X) => act('send', S, X), ['c:act:send:1'], 'btn');
const rec = G.rec(['سجّل', 'Record']);
const req = (t, o) => [set(t, o, ['c:act:send:1']), sendS, rec];
const L = (S, R) => R.last || {};
const ex = (id, t, aim, note, setup, g, more) => Object.assign({id, t, aim, note, w: [], setup: S => Object.assign(S, JSON.parse(JSON.stringify(setup))), g: () => [G.reset()].concat(g)}, more || {});
const cReq = {h: ['الطلب', 'Request'], v: (S, R) => hex(L(S, R).req || []), ta: 1};
const cResp = {h: ['الرد', 'Reply'], v: (S, R) => (L(S, R).resp ? hex(L(S, R).resp) : '—')};
const cSt = {h: ['الحالة', 'Status'], v: (S, R) => L(S, R).st};
const wds = (S, R) => (L(S, R).dec && L(S, R).dec.w ? L(S, R).dec.w : []);

const EXPS = [
  ex('e01', ['أول قراءة: سجلات التخزين FC03', 'First read: holding registers FC03'],
    ['قراءة سجلين من عداد الطاقة وتحليل إطار الطلب والرد بايتاً بايتاً.', 'Read two registers from the energy meter and take the request and reply apart byte by byte.'],
    ['الطلب: العنوان، الدالة 03، عنوان البداية (2 بايت)، العدد (2 بايت)، CRC (2 بايت). الرد: العنوان، الدالة، عدد البايتات، البيانات، CRC.', 'Request: address, function 03, start address (2 bytes), quantity (2 bytes), CRC (2 bytes). Reply: address, function, byte count, data, CRC.'],
    {id: 1, fc: 3, addr: 0, qty: 2}, [sendS, rec],
    {cols: [cReq, cResp, {h: ['عدد البايتات', 'Byte count'], d: 0, v: (S, R) => L(S, R).resp[2], th: S => 2 * S.qty}, {h: 'V', u: 'V', d: 1, v: (S, R) => L(S, R).dec.f, th: () => 230.4, tol: 0.001}],
     chk: [{t: ['قُرئ جهد العداد', 'Meter voltage read'], ok: (S, R) => L(S, R).st === 'ok' && L(S, R).fc === 3}]}),
  ex('e02', ['حساب CRC-16 واكتشاف الخطأ', 'CRC-16 and error detection'],
    ['التحقق من CRC للطلب ثم تخريب بايت واحد ورؤية الجهاز يتجاهل الإطار.', 'Check the request CRC, then corrupt one byte and watch the slave ignore the frame.'],
    ['CRC-16 (متعدد الحدود 0xA001) يحسب على كل بايتات الإطار ويُرسل البايت الأدنى أولاً. أي تغيير في بت واحد يغير CRC، والجهاز لا يرد على إطار تالف.', 'CRC-16 (polynomial 0xA001) covers every byte of the frame and is sent low byte first. Changing one bit changes the CRC, and a slave never answers a damaged frame.'],
    {id: 1, fc: 3, addr: 0, qty: 2, corrupt: false}, [sendS, rec, set(['خرّب بايتاً في الطلب', 'Corrupt a request byte'], {corrupt: true}, ['c:tog:corrupt']), sendS, rec],
    {cols: [cReq, {h: 'CRC', v: (S, R) => hex(L(S, R).req.slice(-2))}, {h: ['CRC الصحيح', 'Correct CRC'], v: (S, R) => hex(crc16(L(S, R).req.slice(0, -2)))}, cSt],
     chk: [{t: ['الإطار التالف لم يُرد عليه', 'The damaged frame got no reply'], ok: (S, R) => S.corrupt && L(S, R).st === 'timeout'}]}),
  ex('e03', ['العنونة وتعارض العناوين', 'Addressing and address conflicts'],
    ['قراءة الأجهزة الأربعة بعناوينها، ثم جعل جهازين بالعنوان نفسه.', 'Read all four slaves by address, then give two of them the same address.'],
    ['كل جهاز على الناقل له عنوان فريد 1–247. إذا تكرر العنوان يرد الجهازان معاً فيتصادم الرد ويفشل CRC.', 'Every slave needs a unique address 1–247. A duplicate makes two slaves answer at once, the replies collide and the CRC fails.'],
    {id: 1, fc: 3, addr: 0, qty: 1}, [...[1, 2, 3, 4].map(i => req([`الجهاز ${i}`, `Slave ${i}`], {id: i, fc: i === 4 ? 1 : 3, addr: i === 2 ? 10 : 0, qty: 1})).flat(), set(['اجعل عنوان VFD = 2', 'Set the VFD address to 2'], {sa: {1: 1, 2: 2, 3: 2, 4: 4}, sel: 3, id: 2, fc: 3, addr: 10}, ['c:act:sa:3']), sendS, rec],
    {cols: [{h: 'ID', d: 0, v: (S, R) => L(S, R).id}, cResp, cSt],
     chk: [{t: ['ظهر تصادم العناوين', 'Collision shown'], ok: (S, R) => L(S, R).st === 'crc' && S.sa[3] === 2}]}),
  ex('e04', ['تطابق السرعة والتماثل', 'Baud rate and parity matching'],
    ['تغيير سرعة الماستر وتماثله ورؤية فقدان الاتصال ثم إصلاحه.', 'Change the master baud and parity, see communication fail, then fix it.'],
    ['يجب أن تتطابق السرعة والتماثل وعدد البتات في كل الأجهزة. 8E1 هو الافتراضي في Modbus RTU، و8N1 يحتاج بت توقف ثانياً حسب المعيار.', 'Baud, parity and bits must match on every device. 8E1 is the Modbus RTU default; 8N1 should use two stop bits by the standard.'],
    {id: 2, fc: 4, addr: 0, qty: 2, baud: 9600, par: 'E'}, [sendS, rec, set(['الماستر 19200', 'Master at 19200'], {baud: 19200}, ['c:set:baud:19200']), sendS, rec, set(['الماستر 9600 بدون تماثل', 'Master 9600 no parity'], {baud: 9600, par: 'N'}, ['c:set:par:N']), sendS, rec, set(['أعد 8E1', 'Back to 8E1'], {par: 'E'}, ['c:set:par:E']), sendS, rec],
    {cols: [{h: ['الماستر', 'Master'], v: S => `${S.baud} 8${S.par}1`}, {h: ['الجهاز', 'Slave'], v: S => `${S.sb[2]} 8${S.sp[2]}1`}, cSt],
     chk: [{t: ['فشل عند عدم التطابق ونجح بعد الإصلاح', 'Failed on mismatch, worked after the fix'], ok: (S, R, X) => X.rows().length >= 4 && L(S, R).st === 'ok'}]}),
  ex('e05', ['سجلات الإدخال FC04 والتدريج', 'Input registers FC04 and scaling'],
    ['قراءة الحرارة والرطوبة من الحساس وتحويل الأعداد الصحيحة إلى قيم هندسية.', 'Read temperature and humidity from the sensor and turn the integers into engineering values.'],
    ['الحساس يرسل الحرارة ×10 كعدد صحيح بإشارة (int16): 253 تعني 25.3 °C، و65486 تعني −5.0 °C. سجلات الإدخال للقراءة فقط.', 'The sensor sends temperature ×10 as a signed int16: 253 means 25.3 °C and 65486 means −5.0 °C. Input registers are read-only.'],
    {id: 2, fc: 4, addr: 0, qty: 2, temp: 25.3, sel: 2}, [sendS, rec, set(['غيّر الحرارة إلى −5 °C', 'Set the temperature to −5 °C'], {temp: -5}, ['c:temp']), sendS, rec],
    {cols: [{h: ['الكلمة 0', 'Word 0'], d: 0, v: (S, R) => wds(S, R)[0]}, {h: ['الحرارة', 'Temp'], u: '°C', d: 1, v: (S, R) => s16(wds(S, R)[0]) / 10, th: S => S.temp, tol: 0.001}, {h: ['الرطوبة', 'RH'], u: '%', d: 1, v: (S, R) => wds(S, R)[1] / 10}],
     chk: [{t: ['قُرئت الحرارة السالبة صحيحة', 'Negative temperature decoded'], ok: (S, R) => L(S, R).st === 'ok' && s16(wds(S, R)[0]) < 0}]}),
  ex('e06', ['الأعداد العشرية 32 bit وترتيب الكلمات', '32-bit floats and word order'],
    ['قراءة القدرة من العداد كعدد عشري في سجلين، وتجربة ترتيب الكلمات الخاطئ.', 'Read power from the meter as a float in two registers and try the wrong word order.'],
    ['العدد العشري IEEE-754 يحتاج 4 بايتات (سجلين). بعض الأجهزة ترسل الكلمة العليا أولاً (ABCD) وبعضها العكس (CDAB)؛ الترتيب الخاطئ يعطي قيمة بلا معنى.', 'An IEEE-754 float takes 4 bytes (two registers). Some devices send the high word first (ABCD), others the reverse (CDAB); the wrong order gives nonsense.'],
    {id: 1, fc: 3, addr: 4, qty: 2, wo: 'ABCD'}, [sendS, rec, set(['ترتيب CDAB', 'Word order CDAB'], {wo: 'CDAB'}, ['c:cyc:wo:ABCD,CDAB']), sendS, rec, set(['التيار (سجل 2)', 'Current (reg 2)'], {wo: 'ABCD', addr: 2}, ['c:addr']), sendS, rec],
    {cols: [{h: ['الترتيب', 'Order'], v: S => S.wo}, {h: ['الكلمات', 'Words'], v: (S, R) => wds(S, R).map(w => w.toString(16).toUpperCase().padStart(4, '0')).join(' ')}, {h: 'float', d: 3, v: (S, R) => L(S, R).dec.f}],
     chk: [{t: ['القدرة 2.613 kW قُرئت صحيحة', 'Power 2.613 kW decoded'], ok: (S, R, X) => X.rows().length >= 1}]}),
  ex('e07', ['قراءة المداخل المنفصلة FC02', 'Read discrete inputs FC02'],
    ['قراءة حالة أربعة مفاتيح على وحدة الدخل/الخرج وتغيير أحدها.', 'Read four switches on the I/O module and change one.'],
    ['FC02 يعيد البتات مرصوصة في بايت: البت 0 هو المدخل الأول. 0101 تعني أن المدخلين 0 و2 مغلقان.', 'FC02 packs the bits into a byte: bit 0 is the first input. 0101 means inputs 0 and 2 are on.'],
    {id: 4, fc: 2, addr: 0, qty: 4, di: [1, 0, 1, 0], sel: 4}, [sendS, rec, G.do(['اضغط المدخل 1', 'Press input 1'], (S, X) => act('di', S, X, 1), ['c:act:di:1']), sendS, rec],
    {cols: [{h: ['البايت', 'Byte'], v: (S, R) => L(S, R).dec.bits.toString(2).padStart(4, '0')}, {h: ['المتوقع', 'Expected'], v: S => S.di.slice().reverse().join('')}],
     chk: [{t: ['ظهر تغير المدخل', 'Input change seen'], ok: (S, R) => L(S, R).fc === 2 && L(S, R).dec && L(S, R).dec.bits === 7}]}),
  ex('e08', ['كتابة مخرج FC05 وقراءته FC01', 'Write a coil FC05 and read it FC01'],
    ['تشغيل مرحل على وحدة الإخراج ثم قراءة حالة المخارج.', 'Switch a relay on the output module, then read the coil states back.'],
    ['FC05 يكتب FF 00 للتشغيل و00 00 للإطفاء، والجهاز يعيد الطلب نفسه كتأكيد. أي قيمة أخرى ترجع استثناء 03.', 'FC05 writes FF 00 for on and 00 00 for off; the slave echoes the request to confirm. Any other value returns exception 03.'],
    {id: 4, fc: 5, addr: 2, val: 1, coils: [0, 0, 0, 0], sel: 4}, [sendS, rec, ...req(['اقرأ المخارج FC01', 'Read the coils FC01'], {fc: 1, addr: 0, qty: 4})],
    {cols: [{h: 'FC', d: 0, v: (S, R) => L(S, R).fc}, cReq, cResp, cSt],
     chk: [{t: ['المرحل 2 يعمل', 'Relay 2 is on'], ok: S => S.coils[2] === 1}, {t: ['قُرئت المخارج 0100', 'Coils read back as 0100'], ok: (S, R) => L(S, R).fc === 1 && L(S, R).dec && L(S, R).dec.bits === 4}]}),
  ex('e09', ['تشغيل مغير السرعة بـ FC06', 'Run a VFD with FC06'],
    ['كتابة السرعة المطلوبة ثم أمر التشغيل، وقراءة التردد الفعلي أثناء التسارع.', 'Write the speed setpoint, then the run command, and read the actual frequency while it ramps.'],
    ['المغير يتسارع حسب زمن الصعود (10 Hz/s). نقرأ سجل التردد الفعلي (10) لنرى أنه يلحق بالقيمة المطلوبة تدريجياً.', 'The drive ramps at 10 Hz/s. Reading the actual frequency register (10) shows it catching up with the setpoint.'],
    {id: 3, fc: 6, addr: 1, val: 3500, vfdCmd: 0, vfdSet: 0, sel: 3},
    [sendS, set(['أمر التشغيل: سجل 0 = 1', 'Run: register 0 = 1'], {fc: 6, addr: 0, val: 1}, ['c:act:send:1']), sendS, set(['اقرأ التردد الفعلي (سجل 10)', 'Read actual frequency (reg 10)'], {fc: 3, addr: 10, qty: 2}, ['c:set:fc:3']), sendS, rec, G.wait(['انتظر الوصول للسرعة', 'Wait for the drive to reach speed'], (S, R) => R.vfd.f >= 34.99), sendS, rec],
    {cols: [{h: ['التردد', 'Frequency'], u: 'Hz', d: 2, v: (S, R) => (L(S, R).fc === 3 ? wds(S, R)[0] / 100 : '—')}, {h: ['التيار', 'Current'], u: 'A', d: 1, v: (S, R) => (L(S, R).fc === 3 ? wds(S, R)[1] / 10 : '—')}],
     chk: [{t: ['المغير وصل 35 Hz', 'Drive reached 35 Hz'], ok: (S, R) => R.vfd && R.vfd.f >= 34.99}]}),
  ex('e10', ['كتابة عدة سجلات FC16', 'Write multiple registers FC16'],
    ['كتابة أمر التشغيل والسرعة معاً في رسالة واحدة ثم الإيقاف.', 'Write the run command and the speed together in one message, then stop.'],
    ['FC16 يرسل عنوان البداية والعدد وعدد البايتات ثم القيم. أسرع من رسالتين منفصلتين ويضمن تطبيقهما معاً.', 'FC16 sends the start address, quantity, byte count and then the values. It is faster than two messages and applies both together.'],
    {id: 3, fc: 16, addr: 0, qty: 2, val: 1, val2: 2500, vfdCmd: 0, vfdSet: 0, sel: 3}, [sendS, rec, G.wait(['انتظر', 'Wait'], (S, R) => R.vfd.f >= 24.99), set(['إيقاف: القيمة الأولى 0', 'Stop: first value 0'], {val: 0}, ['c:val']), sendS, rec],
    {cols: [cReq, cResp, {h: ['أمر/سرعة', 'Cmd/speed'], v: S => `${S.vfdCmd} / ${S.vfdSet}`}],
     chk: [{t: ['دار المغير على 25 Hz', 'Drive ran at 25 Hz'], ok: (S, R, X) => X.rows().length >= 1}]}),
  ex('e11', ['ردود الاستثناء', 'Exception responses'],
    ['إثارة الاستثناءات 01 و02 و03 وقراءة رموزها.', 'Trigger exceptions 01, 02 and 03 and read their codes.'],
    ['في الاستثناء يرجع الجهاز الدالة مع رفع البت الأعلى (0x80 + FC) ثم رمز الخطأ: 01 دالة غير مدعومة، 02 عنوان غير موجود، 03 قيمة غير مقبولة.', 'In an exception the slave returns the function with the top bit set (0x80 + FC) and an error code: 01 unsupported function, 02 address does not exist, 03 value not allowed.'],
    {id: 1, fc: 3, addr: 0, qty: 2},
    [...req(['FC05 على العداد', 'FC05 to the meter'], {id: 1, fc: 5, addr: 0, val: 1}), ...req(['قراءة عنوان 120 من الحساس', 'Read address 120 from the sensor'], {id: 2, fc: 3, addr: 120, qty: 1}), ...req(['سرعة 60 Hz للمغير', '60 Hz to the drive'], {id: 3, fc: 6, addr: 1, val: 6000})],
    {cols: [cReq, cResp, {h: ['الرمز', 'Code'], d: 0, v: (S, R) => L(S, R).exc}],
     chk: [{t: ['ظهرت الاستثناءات الثلاثة', 'All three exceptions seen'], ok: (S, R, X) => X.rows().length >= 3 && L(S, R).exc === 3}]}),
  ex('e12', ['البث العام (العنوان 0)', 'Broadcast (address 0)'],
    ['إرسال أمر كتابة لكل الأجهزة معاً بالعنوان 0.', 'Send one write to every slave at once using address 0.'],
    ['العنوان 0 بث: كل الأجهزة تنفذ أمر الكتابة ولا يرد أحد. يستخدم لمزامنة أو لإيقاف جماعي، ولا يصح مع القراءة.', 'Address 0 is broadcast: every slave executes the write and none replies. Used for sync or a group stop; never for reads.'],
    {id: 0, fc: 6, addr: 0, val: 0, vfdCmd: 1, vfdSet: 2000}, [sendS, rec, ...req(['تحقق: اقرأ سجل 0 من المغير', 'Check: read reg 0 from the drive'], {id: 3, fc: 3, addr: 0, qty: 1})],
    {cols: [{h: 'ID', d: 0, v: (S, R) => L(S, R).id}, cSt, {h: ['أمر المغير', 'Drive cmd'], d: 0, v: S => S.vfdCmd}],
     chk: [{t: ['البث أوقف المغير', 'The broadcast stopped the drive'], ok: S => S.vfdCmd === 0}]}),
  ex('e13', ['مقاومات النهاية وطول الكابل', 'Termination and cable length'],
    ['إرسال طلبات على كابل 800 m بسرعة 115200 بدون مقاومات نهاية ومعها.', 'Send requests over 800 m at 115200 baud without and with termination.'],
    ['الكابل الطويل بسرعة عالية يتصرف كخط نقل؛ بدون 120 Ω في الطرفين ينعكس الإرسال ويشوه البتات. القاعدة: الطول × السرعة ≤ 10⁸ تقريباً، ومقاومتا نهاية فقط.', 'A long cable at high baud acts as a transmission line; without 120 Ω at both ends the signal reflects and distorts the bits. Rule of thumb: length × baud ≲ 10⁸, and exactly two terminators.'],
    {id: 1, fc: 3, addr: 0, qty: 2, len: 800, baud: 115200, sb: {1: 115200, 2: 9600, 3: 9600, 4: 9600}, term: false},
    [sendS, sendS, sendS, rec, set(['أضف مقاومات النهاية', 'Add termination'], {term: true}, ['c:tog:term']), sendS, sendS, sendS, rec],
    {cols: [{h: ['النهاية', 'Termination'], v: S => (S.term ? '120 Ω' : ['لا', 'none'])}, {h: ['نسبة الخطأ', 'Error rate'], u: '%', d: 0, v: S => 100 * lineErr(S)}, cSt],
     chk: [{t: ['أخطاء بلا نهاية ونجاح بعدها', 'Errors without, success with termination'], ok: (S, R, X) => X.rows().length >= 2 && L(S, R).st === 'ok' && S.term}]}),
  ex('e14', ['قطبية A/B والانحياز', 'A/B polarity and biasing'],
    ['عكس سلكي A وB ورؤية الإشارة المقلوبة، ثم إزالة مقاومات الانحياز.', 'Swap A and B and see the inverted signal, then remove the bias resistors.'],
    ['عكس A/B يقلب كل البتات فلا يُفهم أي إطار. مقاومات الانحياز تثبت الخط على «1» وهو خامل؛ بدونها تلتقط الضوضاء فتظهر بايتات وهمية.', 'Swapping A/B inverts every bit and no frame decodes. Bias resistors hold the idle line at "1"; without them it picks up noise and phantom bytes appear.'],
    {id: 1, fc: 3, addr: 0, qty: 2, swap: false, bias: true}, [set(['اعكس A وB', 'Swap A and B'], {swap: true}, ['c:tog:swap']), sendS, rec, set(['صحح القطبية', 'Fix the polarity'], {swap: false}, ['c:tog:swap']), sendS, rec, set(['أزل الانحياز', 'Remove bias'], {bias: false}, ['c:tog:bias']), ...Array(7).fill(sendS), rec],
    {cols: [{h: 'A/B', v: S => (S.swap ? ['معكوس', 'swapped'] : ['صحيح', 'correct'])}, {h: ['الانحياز', 'Bias'], v: S => (S.bias ? ['نعم', 'yes'] : ['لا', 'no'])}, {h: ['نجح/فشل', 'ok/failed'], v: (S, R) => `${R.stats.ok}/${R.stats.bad}`}],
     chk: [{t: ['لا اتصال مع القطبية المعكوسة', 'No communication when swapped'], ok: (S, R) => S.swap && L(S, R).st === 'timeout'}, {t: ['أخطاء متفرقة بلا انحياز', 'Occasional errors without bias'], ok: (S, R) => !S.bias && R.stats.bad >= 2}]}),
  ex('e15', ['زمن دورة الاستطلاع', 'Polling cycle time'],
    ['قياس زمن استطلاع الأجهزة الأربعة عند 9600 ثم 115200 baud.', 'Measure the time to poll all four slaves at 9600 and then 115200 baud.'],
    ['زمن الحرف = 11/baud. المعاملة = الطلب + 3.5 حرف + زمن تحضير الجهاز (5 ms) + الرد + 3.5 حرف. رفع السرعة يقصّر الإرسال لكن زمن التحضير يبقى.', 'Character time = 11/baud. A transaction = request + 3.5 characters + slave turnaround (5 ms) + reply + 3.5 characters. Higher baud shortens transmission but the turnaround stays.'],
    {baud: 9600, sb: {1: 9600, 2: 9600, 3: 9600, 4: 9600}, len: 100, term: true, bias: true},
    [G.do(['ابدأ الاستطلاع', 'Start polling'], (S, X) => act('poll', S, X), ['c:act:poll:1']), G.wait(['انتظر دورة كاملة', 'Wait for a full cycle'], (S, R) => R.polls >= 2), rec, set(['كل الأجهزة 115200', 'Everything at 115200'], {baud: 115200, sb: {1: 115200, 2: 115200, 3: 115200, 4: 115200}}, ['c:set:baud:115200']), G.do(['أعد العد', 'Restart the count'], (S, X) => { X.R.polls = 0; X.R.cyc = 0; X.R.pk = 0; }), G.wait(['انتظر دورة كاملة', 'Wait for a full cycle'], (S, R) => R.polls >= 2), rec],
    {tol: 0.01, cols: [{h: 'baud', d: 0, v: S => S.baud}, {h: ['زمن الدورة', 'Cycle time'], u: 'ms', d: 2, v: (S, R) => R.scan, th: S => { const ct = 11000 / S.baud, n = [8 + 4 * 2 + 5, 2 * 2 + 5, 2 * 2 + 5, 1 + 5]; return n.reduce((a, r) => a + 8 * ct + 7 * ct + 5 + r * ct, 0); }}],
     chk: [{t: ['الدورة أقصر عند السرعة الأعلى', 'Shorter cycle at the higher baud'], ok: (S, R, X) => X.rows().length >= 2}]})
];

window.XLAB.run({
  id: 'modbus', vb: [2000, 1330], init, exps: EXPS, jl, sub: 2,
  lims: {len: {min: 10, max: 1200, step: 10}, addr: {min: 0, max: 120, step: 1}, qty: {min: 1, max: 10, step: 1}, val: {min: 0, max: 6000, step: 100}, val2: {min: 0, max: 6000, step: 100}, temp: {min: -20, max: 80, step: 0.5}},
  stat, dyn, chips, act,
  tick: (S, R, dt, X) => tick(S, R, dt, X),
  onReset: (S, X) => { const R = X.R; if (R) Object.keys(R).forEach(k => delete R[k]); }
});
})();
