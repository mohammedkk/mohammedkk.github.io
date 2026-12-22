/* Practical questions done on the simulator (online exams, the student at home).
   Each task names an experiment of the measurements bench (assets/flab.js) or of the DEL 003 trainer (assets/dlab.js),
   says what to build and, for the bench, which source values may be given; for the trainer the switches and lamps change.
   Every student gets their own task and values from the exam's seed, so the teacher's page can rebuild the same question.
   exam/sim.html runs the task with every aid off; exam/sim.js marks it on three points: circuit, settings, readings. */
(() => {
const X = window.EXAM, F = (x, e, ar, en, vary) => ({x, e, ar, en, vary});
const V1 = [[8, 9, 10, 12]];
X.SIM = {
  fund: {lab: "fund", name: ["محاكي مختبر الأسس والقياسات", "Measurements bench simulator"], tasks: [
    F(1, "e01a", "قِس جهد المجهز الأول CH1 بالفولتميتر UT801 ② بعد ضبطه على {V1} V، ثم سجّل القراءة.", "Set supply CH1 to {V1} V, measure it with the UT801 ② voltmeter and record the reading.", {V1: [3, 5, 6, 7, 9, 12]}),
    F(1, "e01c", "قِس بالأميتر UT801 ① التيار المار في مقاومة 1 kΩ يغذيها المجهز الأول CH1 بجهد {V1} V، ثم سجّل القراءة.", "With the UT801 ① ammeter measure the current in a 1 kΩ resistor fed by supply CH1 at {V1} V, and record it.", {V1: [3, 4, 6, 7, 8, 9]}),
    F(2, "e02b", "وصّل المقاومات 1 kΩ و2 kΩ و3.3 kΩ على التوالي، وقِس المقاومة الكلية بالأوميتر UT801 ②، ثم سجّل القراءة.", "Connect 1 kΩ, 2 kΩ and 3.3 kΩ in series, measure the total with the UT801 ② ohmmeter and record it."),
    F(2, "e02c", "وصّل المقاومات 1 kΩ و2 kΩ و3.3 kΩ على التوازي، وقِس المقاومة المكافئة بالأوميتر UT801 ②، ثم سجّل القراءة.", "Connect 1 kΩ, 2 kΩ and 3.3 kΩ in parallel, measure the equivalent with the UT801 ② ohmmeter and record it."),
    F(2, "e02d", "وصّل المقاومة 1 kΩ على التوالي مع توازي المقاومتين 2 kΩ و3.3 kΩ، وقِس المقاومة المكافئة بالأوميتر UT801 ②، ثم سجّل القراءة.", "Connect 1 kΩ in series with the parallel pair 2 kΩ and 3.3 kΩ, measure the equivalent with the UT801 ② ohmmeter and record it."),
    F(3, "e03", "حقّق قانون أوم على مقاومة 1 kΩ: اضبط المجهز الأول على {V1} V، وقِس تيار المقاومة بالأميتر UT801 ① والجهد على طرفيها بالفولتميتر UT801 ②، ثم سجّل القراءة.", "Verify Ohm's law on a 1 kΩ resistor: set CH1 to {V1} V, measure its current with the UT801 ① and its voltage with the UT801 ②, then record.", {V1: [3, 5, 6, 7, 8, 9]}),
    F(4, "e04", "نفّذ دائرة العروتين: المجهز الأول E1 = {V1} V مع R1 = 1 kΩ، والمجهز الثاني E2 = {V2} V مع R2 = 2 kΩ، والمقاومة المشتركة R3 = 3.3 kΩ. قِس تيار العروة الأولى بالأميتر UT801 ① وجهد R3 بالفولتميتر UT801 ②، ثم سجّل القراءة.", "Build the two-mesh circuit: E1 = {V1} V with R1 = 1 kΩ, E2 = {V2} V with R2 = 2 kΩ, sharing R3 = 3.3 kΩ. Measure the first mesh current (UT801 ①) and the voltage of R3 (UT801 ②), then record.", {V1: [9, 10, 12], V2: [4, 5, 6]}),
    F(5, "e05a", "حقّق قانون كيرشوف للجهد: R1 = 1 kΩ على التوالي مع توازي R2 = 2 kΩ وR3 = 3.3 kΩ على جهد {V1} V من المجهز الأول. قِس جهد R1 بالملتيميتر UT801 ② وجهد R2 بالملتيميتر UT801 ①، ثم سجّل القراءة.", "Verify Kirchhoff's voltage law: R1 = 1 kΩ in series with R2 = 2 kΩ ∥ R3 = 3.3 kΩ on {V1} V from CH1. Measure V(R1) with the UT801 ② and V(R2) with the UT801 ①, then record.", {V1: [9, 10, 12, 14]}),
    F(5, "e05b", "حقّق قانون كيرشوف للتيار: R1 = 1 kΩ على التوالي مع توازي R2 = 2 kΩ وR3 = 3.3 kΩ على جهد {V1} V من المجهز الأول. قِس التيار الكلي بالأميتر UT801 ① وتيار فرع R2 بالأميتر UT801 ②، ثم سجّل القراءة.", "Verify Kirchhoff's current law: R1 = 1 kΩ in series with R2 = 2 kΩ ∥ R3 = 3.3 kΩ on {V1} V from CH1. Measure the total current with the UT801 ① and the R2 branch current with the UT801 ②, then record.", {V1: [9, 10, 12, 14]}),
    F(6, "e06c", "الشبكة: المجهز الأول {V1} V ثم 5 kΩ إلى العقدة A، و10 kΩ من A إلى الطرف B. وصّل الحمل RL = 3.3 kΩ بين A وB، وقِس تيار الحمل بالأميتر UT801 ①، ثم سجّل القراءة.", "Network: CH1 = {V1} V, 5 kΩ to node A, 10 kΩ from A to B. Connect the load RL = 3.3 kΩ across A–B, measure the load current with the UT801 ① and record.", {V1: V1[0]}),
    F(7, "e07a", "الشبكة: المجهز الأول {V1} V ثم 5 kΩ إلى العقدة A، و10 kΩ من A إلى الطرف B. قِس جهد ثيفنن Vth بين A وB بلا حمل بالفولتميتر UT801 ②، ثم سجّل القراءة.", "Network: CH1 = {V1} V, 5 kΩ to node A, 10 kΩ from A to B. Measure the Thevenin voltage Vth across A–B with no load (UT801 ②) and record.", {V1: V1[0]}),
    F(8, "e08a", "نظرية التراكب والمصدران يعملان معاً: E1 = {V1} V مع 1 kΩ، وE2 = {V2} V مع 2 kΩ، ويلتقيان عند فرع R3 = 3.3 kΩ. قِس تيار فرع R3 بالأميتر UT801 ①، ثم سجّل القراءة.", "Superposition with both sources on: E1 = {V1} V with 1 kΩ and E2 = {V2} V with 2 kΩ meet at the R3 = 3.3 kΩ branch. Measure the R3 current with the UT801 ① and record.", {V1: [9, 10, 12], V2: [4, 5, 6]}),
    F(9, "e09", "نفّذ قنطرة ويتستون على جهد {V1} V: ذراعا النسبة R1 = 1 kΩ وR2 = 2 kΩ، والمقاومة المجهولة Rx = 1.8 kΩ، والمقاومة المتغيرة 0–10 kΩ. اضبط المقاومة المتغيرة حتى تتزن القنطرة على الملتيميتر UT801 ①، ثم سجّل القراءة.", "Build a Wheatstone bridge on {V1} V: ratio arms 1 kΩ and 2 kΩ, the unknown 1.8 kΩ and the 0–10 kΩ pot. Balance it on the UT801 ① and record.", {V1: [4, 5, 6]}),
    F(10, "e10", "نفّذ دائرة العقدتين: E1 = {V1} V مع R1 = 1 kΩ إلى العقدة A، وR2 = 2 kΩ من A إلى الأرضي، وR3 = 3.3 kΩ بين A وB، وR4 = 4 kΩ من B إلى الأرضي، وE2 = {V2} V مع R5 = 5 kΩ إلى B. قِس VA بالملتيميتر UT801 ① وVB بالملتيميتر UT801 ②، ثم سجّل القراءة.", "Build the two-node circuit: E1 = {V1} V with R1 = 1 kΩ to A, R2 = 2 kΩ A–common, R3 = 3.3 kΩ A–B, R4 = 4 kΩ B–common, E2 = {V2} V with R5 = 5 kΩ to B. Measure VA (UT801 ①) and VB (UT801 ②), then record.", {V1: [9, 10, 12], V2: [5, 6, 8]}),
    F(11, "e11", "نفّذ دائرة ميلمان: E1 = {V1} V مع 1 kΩ، وE2 = {V2} V مع 2 kΩ، وفرع 3.3 kΩ بلا مصدر، والحمل 10 kΩ، كلها على التوازي. قِس الجهد المشترك Vm بالفولتميتر UT801 ②، ثم سجّل القراءة.", "Build Millman's circuit: E1 = {V1} V with 1 kΩ, E2 = {V2} V with 2 kΩ, a 3.3 kΩ branch with no source and a 10 kΩ load, all in parallel. Measure Vm with the UT801 ② and record.", {V1: [9, 10, 12], V2: [5, 6, 8]}),
    F(12, "e12a", "نفّذ شبكة T: R1 = 1 kΩ ثم R2 = 2 kΩ إلى الأرضي ثم R3 = 3.3 kΩ. المصدر {V1} V عند المدخل، والأميتر UT801 ① عند المخرج. قِس تيار المخرج، ثم سجّل القراءة.", "Build the T network: R1 = 1 kΩ, R2 = 2 kΩ to common, R3 = 3.3 kΩ. The source is {V1} V at the input and the UT801 ① ammeter at the output. Measure the output current and record.", {V1: V1[0]}),
    F(13, "e13a", "مصدر جهد {V1} V من المجهز الأول مع مقاومة توالٍ 1 kΩ والحمل RL = 2 kΩ. قِس تيار الحمل بالأميتر UT801 ① وجهده بالفولتميتر UT801 ②، ثم سجّل القراءة.", "A {V1} V source (CH1) with 1 kΩ in series and a load RL = 2 kΩ. Measure the load current (UT801 ①) and voltage (UT801 ②), then record.", {V1: V1[0]}),
    F(14, "e14a", "اشحن المتسعة 32 µF عبر مقاومة 100 kΩ من المجهز الأول بجهد {V1} V، وقِس جهد المتسعة بالفولتميتر UT801 ②. ساعة الإيقاف تبدأ وحدها عند الضغط على OUTPUT. سجّل ثلاث قراءات على الأقل أثناء الشحن.", "Charge the 32 µF capacitor through 100 kΩ from CH1 at {V1} V, with the UT801 ② across the capacitor. The stopwatch starts when you press OUTPUT. Record at least three readings while it charges.", {V1: V1[0]}),
    F(15, "e15a", "المصدر 10 V من المجهز الأول عبر R1 = 1 kΩ إلى فرعين: R2 = 2 kΩ وR3 = 3.3 kΩ. قِس تيار فرع R2 بالأميتر UT801 ①، ثم سجّل القراءة.", "CH1 = 10 V through R1 = 1 kΩ into two branches, R2 = 2 kΩ and R3 = 3.3 kΩ. Measure the R2 current with the UT801 ① and record.")
  ]},
  del003: {lab: "dig", name: ["محاكي لوحة التقنيات الرقمية DEL 003", "DEL 003 digital trainer simulator"], tasks: [
    F(2, "e02", "نفّذ البوابة AND بالدائرة المتكاملة 7408: المدخلان {A} و{B}، والمخرج على {Y}.", "Build an AND gate with the 7408: inputs {A} and {B}, output on {Y}."),
    F(3, "e03", "نفّذ البوابة OR بالدائرة المتكاملة 7432: المدخلان {A} و{B}، والمخرج على {Y}.", "Build an OR gate with the 7432: inputs {A} and {B}, output on {Y}."),
    F(4, "e04", "نفّذ البوابة NOT بالدائرة المتكاملة 7404: المدخل {A}، والمخرج على {Y}.", "Build a NOT gate with the 7404: input {A}, output on {Y}."),
    F(5, "e05", "نفّذ البوابة NAND بالدائرة المتكاملة 7400: المدخلان {A} و{B}، والمخرج على {Y}.", "Build a NAND gate with the 7400: inputs {A} and {B}, output on {Y}."),
    F(6, "e06", "نفّذ البوابة NOR بالدائرة المتكاملة 7402: المدخلان {A} و{B}، والمخرج على {Y}.", "Build a NOR gate with the 7402: inputs {A} and {B}, output on {Y}."),
    F(7, "e07", "نفّذ البوابة XOR بالدائرة المتكاملة 7486: المدخلان {A} و{B}، والمخرج على {Y}.", "Build an XOR gate with the 7486: inputs {A} and {B}, output on {Y}."),
    F(8, "e08", "نفّذ البوابة XNOR بالدائرتين 7486 و7404: المدخلان {A} و{B}، والمخرج على {Y}.", "Build an XNOR gate with the 7486 and 7404: inputs {A} and {B}, output on {Y}."),
    F(9, "e09", "باستعمال بوابات NAND فقط (7400) نفّذ بوابتين: NOT مدخلها {A} ومخرجها على {Y}، وAND مدخلاها {A} و{B} ومخرجها على {Z}.", "Using NAND gates only (7400) build a NOT with input {A} and output on {Y}, and an AND with inputs {A} and {B} and output on {Z}."),
    F(10, "e10", "باستعمال بوابات NOR فقط (7402) نفّذ بوابتين: NOT مدخلها {A} ومخرجها على {Y}، وOR مدخلاها {A} و{B} ومخرجها على {Z}.", "Using NOR gates only (7402) build a NOT with input {A} and output on {Y}, and an OR with inputs {A} and {B} and output on {Z}."),
    F(11, "e11", "أثبت قانون الامتصاص A + AB = A بالدائرتين 7408 و7432: A = {A}، B = {B}. اعرض A + AB على {Y}، وA على {Z}.", "Prove absorption A + AB = A with the 7408 and 7432: A = {A}, B = {B}. Show A + AB on {Y} and A on {Z}."),
    F(12, "e12", "أثبت نظرية دي مورغان بالدوائر 7400 و7404 و7432: A = {A}، B = {B}. اعرض (AB)′ على {Y}، وA′ + B′ على {Z}.", "Prove De Morgan's theorem with the 7400, 7404 and 7432: A = {A}, B = {B}. Show (AB)′ on {Y} and A′ + B′ on {Z}."),
    F(13, "e13", "نفّذ الدالة F = AB′ + BC بالدوائر 7404 و7408 و7432: A = {A}، B = {B}، C = {C}، والمخرج F على {Y}.", "Build F = AB′ + BC with the 7404, 7408 and 7432: A = {A}, B = {B}, C = {C}, F on {Y}."),
    F(14, "e14", "نفّذ الدالة F = (A + B)(A′ + C) بالدوائر 7432 و7404 و7408: A = {A}، B = {B}، C = {C}، والمخرج F على {Y}.", "Build F = (A + B)(A′ + C) with the 7432, 7404 and 7408: A = {A}, B = {B}, C = {C}, F on {Y}."),
    F(15, "e15", "بسّط الدالة F(A,B,C) = Σ(1,3,6,7) بخريطة كارنو، ثم نفّذها بالدوائر 7404 و7408 و7432: A = {A} (البت الأعلى)، B = {B}، C = {C}، والمخرج F على {Y}.", "Simplify F(A,B,C) = Σ(1,3,6,7) with a Karnaugh map, then build it with the 7404, 7408 and 7432: A = {A} (MSB), B = {B}, C = {C}, F on {Y}."),
    F(16, "e16", "نفّذ الجامع النصفي بالدائرتين 7486 و7408: المدخلان {A} و{B}، والمجموع S على {Y}، والمحمول C على {Z}.", "Build a half adder with the 7486 and 7408: inputs {A} and {B}, sum S on {Y}, carry C on {Z}."),
    F(17, "e17", "نفّذ الجامع الكامل بالدوائر 7486 و7408 و7432: A = {A}، B = {B}، Cin = {C}، والمجموع S على {Y}، والمحمول Cout على {Z}.", "Build a full adder with the 7486, 7408 and 7432: A = {A}, B = {B}, Cin = {C}, S on {Y}, Cout on {Z}."),
    F(18, "e18", "نفّذ الطارح النصفي بالدوائر 7486 و7404 و7408: A = {A}، B = {B}، والفرق D على {Y}، والاستلاف على {Z}.", "Build a half subtractor with the 7486, 7404 and 7408: A = {A}, B = {B}, difference on {Y}, borrow on {Z}."),
    F(19, "e19", "نفّذ الطارح الكامل بالدوائر 7486 و7404 و7408 و7432: A = {A}، B = {B}، Bin = {C}، والفرق D على {Y}، والاستلاف Bout على {Z}.", "Build a full subtractor with the 7486, 7404, 7408 and 7432: A = {A}, B = {B}, Bin = {C}, D on {Y}, Bout on {Z}."),
    F(23, "e23", "نفّذ المقارن أحادي البت بالدوائر 7404 و7408 و7486: A = {A}، B = {B}، والمخارج: A > B على {Y}، وA = B على {Z}، وA < B على {W}.", "Build a 1-bit comparator with the 7404, 7408 and 7486: A = {A}, B = {B}; outputs A > B on {Y}, A = B on {Z}, A < B on {W}."),
    F(25, "e25", "نفّذ مولّد التماثل الزوجي لثلاثة بتات بالدائرة 7486: المداخل {A} و{B} و{C}، وبت التماثل P على {Y}.", "Build an even-parity generator for three bits with the 7486: inputs {A}, {B} and {C}, the parity bit P on {Y}.")
  ]}
};
X.mins = n => n === 1 ? "دقيقة واحدة" : n === 2 ? "دقيقتان" : n < 11 ? n + " دقائق" : n + " دقيقة";
X.SIM_PT = 3;   // one simulator question counts as three questions: circuit, settings, readings
X.simOfBank = bankLab => ({fundamentals: "fund", digital: "del003"})[bankLab] || "";
X.simPool = (lab, x) => { const S = X.SIM[lab]; if (!S) return []; const f = (x || []).map(Number); return S.tasks.filter(t => !f.length || f.includes(t.x)); };
// exams made with prac.sim = {v: 2, lab, k: questions, m: minutes for each, x: the chosen experiments}
// (without v they are the first version's single-reading tasks, in exam-core.js)
X.simTasks = (sim, seed) => {
  if (!sim || !X.SIM[sim.lab]) return [];
  const r = X.rng("sim:" + seed), S = X.SIM[sim.lab], pool = X.shuffle(X.simPool(sim.lab, sim.x), r), out = [], seen = new Set();
  // one task from each experiment first, then a second one from the same experiment if more are asked for
  for (const pass of [0, 1]) for (const t of pool) { if (out.length >= Math.min(12, sim.k)) break; if (out.includes(t) || (!pass && seen.has(t.x))) continue; out.push(t); seen.add(t.x); }
  return out.map((t, n) => {
    const q = {id: "sim-" + (n + 1), ty: "sim", v2: 1, c: "p", d: 2, x: t.x, pt: X.SIM_PT, lab: S.lab, e: t.e, m: sim.m || 8, set: {}, io: null}, V = {};
    Object.entries(t.vary || {}).forEach(([k, vs]) => { q.set[k] = V[k] = vs[Math.floor(r() * vs.length)]; });
    if (S.lab === "dig") { const pick = (p, n) => X.shuffle([1, 2, 3, 4, 5, 6, 7, 8], r).slice(0, n).sort((a, b) => a - b).map(i => p + i), I = pick("S", 3), O = pick("L", 3);
      q.io = {i: I, o: O}; Object.assign(V, {A: I[0], B: I[1], C: I[2], Y: O[0], Z: O[1], W: O[2]}); }
    const put = s => s.replace(/\{(\w+)\}/g, (_, k) => V[k]);
    const tail = S.lab === "dig" ? [" وصّل تغذية كل دائرة متكاملة، ثم سجّل كل حالات جدول الحقيقة.", " Wire the supply of every IC, then record every row of the truth table."] : ["", ""];
    q.t = put(t.ar) + tail[0]; q.te = put(t.en) + tail[1];
    return q;
  });
};
X.simAns = v => { try { const o = typeof v === "string" ? JSON.parse(v) : null; return o && Array.isArray(o.k) ? o : null; } catch (e) { return null; } };
X.SIM_K = {fund: [["بناء الدائرة", "Circuit"], ["ضبط الأجهزة", "Settings"], ["القراءات المسجّلة", "Recorded readings"]], dig: [["عمل الدائرة", "Circuit works"], ["الدوائر المتكاملة وتغذيتها", "ICs and their supply"], ["جدول الحقيقة المسجّل", "Recorded truth table"]]};
})();
