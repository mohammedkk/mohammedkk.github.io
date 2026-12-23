/* دليل الكتابة العلمية — existing lessons plus manuscript formats, citations, indexes and publishers:
   1) choosing a research title (with a title builder and checker), 2) writing a paper (IMRaD and the abstract),
   3) writing an experiment report (full worked example with numbers and percentage error, plus a report skeleton). */
(() => {
  const root = document.getElementById("wg-root"); if (!root) return;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
  const st = document.createElement("style");
  st.textContent = `.wg-tabs{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0 18px}.wg-tabs button{font:inherit;font-weight:700;padding:9px 16px;border-radius:999px;border:1.5px solid var(--line,rgba(127,127,127,.4));background:transparent;color:inherit;cursor:pointer}
.wg-tabs button:focus-visible{outline:3px solid #3293ba;outline-offset:2px}.wg-tabs button.on{background:#0b4f6c;border-color:#0b4f6c;color:#fff}
.wg h2{margin:26px 0 8px;font-size:21px}.wg h3{margin:18px 0 6px;font-size:17.5px}.wg p,.wg li{line-height:1.85}
.wg .box{border:1px solid var(--line,rgba(127,127,127,.3));border-radius:14px;padding:14px 16px;margin:12px 0;background:var(--bg,transparent)}
.wg .good{border-inline-start:5px solid #16a34a}.wg .bad{border-inline-start:5px solid #d32f2f}.wg .tip{border-inline-start:5px solid #b8571f}
.wg .ex{font-family:inherit;white-space:pre-wrap;background:rgba(11,79,108,.08);border-radius:10px;padding:12px 14px;line-height:1.9}
.wg table{border-collapse:collapse;width:100%;margin:8px 0}.wg th,.wg td{border:1px solid rgba(127,127,127,.35);padding:7px 9px;text-align:center}.wg th{background:rgba(11,79,108,.12)}
.wg .tool{border:2px solid #0b4f6c;border-radius:16px;padding:16px;margin:16px 0}.wg .tool label{display:block;margin:8px 0 4px;font-weight:700}
.wg .tool input,.wg .tool textarea,.wg .tool select{width:100%;box-sizing:border-box;font:inherit;font-size:16px;padding:9px 11px;border-radius:10px;border:1px solid rgba(127,127,127,.45);background:transparent;color:inherit}
.wg .out{margin-top:12px}.wg .out li{margin:6px 0}.wg .ok{color:#16a34a;font-weight:700}.wg .no{color:#d32f2f;font-weight:700}
.wg .steps{counter-reset:s;list-style:none;padding:0}.wg .steps li{counter-increment:s;position:relative;padding-inline-start:44px;margin:12px 0}
.wg .steps li::before{content:counter(s);position:absolute;inset-inline-start:0;top:2px;width:30px;height:30px;border-radius:50%;background:#0b4f6c;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:800}`;
  document.head.appendChild(st);

  // ---------- lesson 1: the title ----------
  const L1 = `<div class="wg">
<h2>🎯 كيف تختار عنوان بحثك</h2>
<p>العنوان أول ما يقرؤه المحكّم ومحرّك البحث. العنوان الجيد يخبر القارئ في سطر واحد: <b>ما المشكلة، وبأي طريقة عالجتها، وعلى أي نظام أو بيانات، وأحياناً ما النتيجة</b>. إذا لم يعرف القارئ من العنوان ماذا فعلت بالضبط، فالعنوان ضعيف.</p>
<h3>من أين تأتي فكرة البحث؟</h3>
<ol class="steps">
<li><b>من مشكلة تراها بعينك:</b> انقطاع الكهرباء وضعف الفولتية في منطقتك، أعطال المحرّكات في معمل، فقدان الطاقة في الأسلاك، حرارة الألواح الشمسية في صيف العراق.</li>
<li><b>من فجوة في الأبحاث:</b> اقرأ قسم «Future work» و«Limitations» في آخر 5–10 أبحاث حديثة في موضوعك؛ الباحثون يكتبون هناك ما لم يُحل بعد.</li>
<li><b>من أداة جديدة على مشكلة قديمة:</b> تعلم آلي على تشخيص الأعطال، إنترنت الأشياء على مراقبة المحوّلات، متحكم جديد على محرّك معروف.</li>
<li><b>من بيانات متوفرة لديك:</b> قراءات مختبر، سجلات محطة، قاعدة بيانات مفتوحة (Kaggle، IEEE DataPort). البحث الذي تملك بياناته أسهل إنجازاً.</li>
</ol>
<h3>اختبر الفكرة قبل أن تصوغ العنوان (5 أسئلة)</h3>
<div class="box tip"><ol>
<li>هل المشكلة محددة يمكن قياسها؟ (نسبة خطأ، كفاءة، زمن استجابة، كلفة…)</li>
<li>هل تستطيع إنجازها بالأجهزة والوقت المتوفر لك؟</li>
<li>هل بحث فيها أحد؟ ابحث في Google Scholar وIEEE Xplore: إن وجدت عشرات الأبحاث المطابقة تماماً، غيّر الزاوية.</li>
<li>ما الجديد الذي ستضيفه؟ (طريقة، بيانات من بيئة العراق، مقارنة، كلفة أقل…)</li>
<li>هل لديك مشرف أو مرجع يفهم الموضوع؟</li>
</ol></div>
<h3>صيغة عملية للعنوان</h3>
<div class="ex">[الطريقة أو التقنية] + لـ [المهمة أو المشكلة] + في/لـ [النظام أو التطبيق] + (اختياري: باستعمال [البيانات/الأداة] أو [النتيجة الأبرز])</div>
<h3>أمثلة: ضعيف ← جيد</h3>
<div class="box bad"><b>❌ ضعيف:</b> دراسة عن الطاقة الشمسية<br><small>عام جداً؛ لا مشكلة ولا طريقة ولا نظام.</small></div>
<div class="box good"><b>✅ جيد:</b> تتبّع نقطة القدرة القصوى بخوارزمية الشبكة العصبية لمنظومة كهروضوئية 5 kW تحت ظروف حرارة وغبار مدينة الكوت<br><small dir="ltr">Neural-Network MPPT for a 5 kW PV System under the Heat and Dust Conditions of Kut, Iraq</small></div>
<div class="box bad"><b>❌ ضعيف:</b> استخدام الذكاء الاصطناعي في المحرّكات</div>
<div class="box good"><b>✅ جيد:</b> تشخيص أعطال المحامل في المحرّكات الحثية باستعمال الشبكات العصبية الالتفافية على صور التحويل المويجي لإشارات الاهتزاز<br><small dir="ltr">Bearing Fault Diagnosis in Induction Motors Using CNNs on Wavelet Scalograms of Vibration Signals</small></div>
<div class="box bad"><b>❌ ضعيف:</b> نظام ذكي للبيت</div>
<div class="box good"><b>✅ جيد:</b> نظام منخفض الكلفة لمراقبة استهلاك الكهرباء المنزلي وفصل الأحمال آلياً باستعمال ESP32 ومنصة سحابية<br><small dir="ltr">A Low-Cost ESP32-Based IoT System for Household Energy Monitoring and Automatic Load Shedding</small></div>
<h3>قواعد سريعة</h3>
<div class="box tip"><ul>
<li>الطول المناسب 10–20 كلمة بالإنكليزية.</li>
<li>تجنّب الكلمات الفارغة: «دراسة عن»، «بعض»، «حول»، «A study on»، «Some aspects of»، «Novel» بلا دليل.</li>
<li>ضع الكلمات المفتاحية التي يبحث بها الناس (MPPT، Fault Diagnosis، IoT) في أول العنوان.</li>
<li>لا تستعمل اختصاراً غير مشهور في العنوان.</li>
<li>العنوان يَعِد بما في البحث فقط: لا تكتب «Real-Time» إن لم تختبر الزمن الحقيقي.</li>
</ul></div>
<div class="tool"><h3 style="margin-top:0">🛠️ صانع العنوان ومدقّقه</h3>
<p style="margin:0">املأ الحقول بالإنكليزية (لغة النشر) وسأقترح صيغاً للعنوان وأفحصها.</p>
<label>الطريقة أو التقنية (Method)</label><input id="t-m" placeholder="e.g. Convolutional Neural Networks">
<label>المهمة أو المشكلة (Task)</label><input id="t-t" placeholder="e.g. Bearing Fault Diagnosis">
<label>النظام أو التطبيق (System)</label><input id="t-s" placeholder="e.g. Induction Motors">
<label>البيانات أو الأداة (اختياري)</label><input id="t-d" placeholder="e.g. Wavelet Scalograms of Vibration Signals">
<label>النتيجة الأبرز (اختياري)</label><input id="t-r" placeholder="e.g. 99.2% Accuracy">
<div class="out" id="t-out"></div>
<label style="margin-top:14px">أو الصق عنوانك لأفحصه</label><input id="t-own" placeholder="Paste your title"><div class="out" id="t-chk"></div></div>
</div>`;

  // ---------- lesson 2: the paper ----------
  const L2 = `<div class="wg">
<h2>📝 كيف تكتب بحثك</h2>
<div class="box good"><b>اختَر دليل الكتابة والنشر المناسب:</b> <a href="#formats" data-wg-go="formats">القوالب العالمية</a> · <a href="#references" data-wg-go="references">كتابة المراجع</a> · <a href="#indexes" data-wg-go="indexes">المستوعبات العلمية</a> · <a href="#publishers" data-wg-go="publishers">دور النشر</a>.</div>
<p>أغلب المجلات الهندسية تتبع بنية <b>IMRaD</b>: مقدمة، طرائق، نتائج، ومناقشة. اكتب بترتيب العمل لا بترتيب القراءة: ابدأ بالطرائق والنتائج (أنت تعرفها)، ثم المناقشة، ثم المقدمة، وأخيراً الملخص والعنوان.</p>
<table><tr><th>القسم</th><th>ماذا يجيب</th><th>الطول التقريبي</th></tr>
<tr><td>Abstract</td><td>كل البحث في 150–250 كلمة</td><td>فقرة واحدة</td></tr>
<tr><td>Introduction</td><td>لماذا المشكلة مهمة؟ ماذا فعل غيرك؟ ما الفجوة؟ ماذا أضفت؟</td><td>10–15%</td></tr>
<tr><td>Related Work</td><td>مقارنة منظمة لأقرب الأعمال (جدول مقارنة مفيد جداً)</td><td>10–15%</td></tr>
<tr><td>Methodology</td><td>النظام، الدائرة، الخوارزمية، البيانات، الإعدادات بحيث يستطيع غيرك إعادتها</td><td>25–30%</td></tr>
<tr><td>Results</td><td>الأرقام، الجداول، الأشكال، المقارنة مع طرق أخرى</td><td>20–25%</td></tr>
<tr><td>Discussion</td><td>ماذا تعني النتائج؟ لماذا؟ ما الحدود (Limitations)؟</td><td>10–15%</td></tr>
<tr><td>Conclusion</td><td>ما الذي ثبت، بالأرقام، وما العمل القادم</td><td>5%</td></tr></table>
<h3>الملخص بخمس جمل (قالب مجرَّب)</h3>
<ol class="steps"><li><b>السياق والمشكلة:</b> جملة تحدد المشكلة وأهميتها بالأرقام إن أمكن.</li>
<li><b>الفجوة:</b> ما الذي تعجز عنه الحلول الحالية.</li>
<li><b>ما فعلته:</b> الطريقة والنظام والبيانات.</li>
<li><b>النتائج:</b> أرقام محددة ومقارنة بخط أساس.</li>
<li><b>الأثر:</b> ماذا يعني ذلك عملياً.</li></ol>
<h3>مثال كامل لملخص</h3>
<div class="ex" dir="ltr">Bearing faults cause about 40–50% of induction-motor failures, and vibration-based diagnosis still depends on hand-crafted features that break down under changing load. This paper proposes a convolutional neural network that classifies continuous-wavelet scalograms of vibration signals into four classes: healthy, inner-race, outer-race and ball faults. The model was trained and tested on the CWRU bearing dataset at four load levels (0–3 hp) with load-wise cross-validation. It reached 99.2% test accuracy, 3.1 points above an SVM on statistical features, and kept 96.8% accuracy on a load it had not seen in training. The approach runs in 18 ms per sample on a laptop CPU, which makes on-site screening of workshop motors practical.</div>
<p><small>لاحظ: كل جملة تحمل معلومة محددة، والأرقام تقارن بخط أساس، ولا توجد عبارات عامة مثل «يقدّم هذا البحث مساهمة مهمة». (رقم 40–50% مثال؛ في بحثك ضع رقماً من مصدر توثّقه.)</small></p>
<h3>المقدمة: ترتيب القمع</h3>
<div class="box tip">من العام إلى الخاص: (1) أهمية المجال ← (2) المشكلة المحددة ← (3) ما قدّمته الأبحاث السابقة مع مراجعها ← (4) ما ينقصها (الفجوة) ← (5) مساهماتك في نقاط مرقّمة ← (6) تنظيم بقية البحث.</div>
<h3>قسم الطرائق: اكتب بحيث يعيد غيرك تجربتك</h3>
<ul><li>المخطط الكتلي للنظام ثم كل جزء.</li><li>قيم العناصر والأجهزة بأرقامها (ESP32-WROOM-32، حساس ACS712-20A، مقاومة 2 kΩ ±1%).</li>
<li>البيانات: مصدرها، عددها، تقسيمها (تدريب/تحقق/اختبار)، المعالجة المسبقة.</li><li>المعاملات الفائقة والبرمجيات وإصداراتها.</li><li>معادلات المقاييس (Accuracy, RMSE, Efficiency).</li></ul>
<h3>النتائج والمناقشة</h3>
<ul><li>كل شكل وجدول يُذكر في النص قبل ظهوره ويُشرح.</li><li>قارن مع طريقة أساس واحدة على الأقل في الظروف نفسها.</li>
<li>اكتب الحدود بصراحة: «اختُبر النظام في المختبر فقط»، «البيانات من محرّك واحد».</li><li>لا تبالغ: «أفضل» تحتاج مقارنة، و«زمن حقيقي» يحتاج قياس زمن.</li></ul>
<h3>أخطاء شائعة تؤدي إلى الرفض</h3>
<div class="box bad"><ul><li>عنوان أو ملخص لا يطابق ما في البحث.</li><li>نتائج بلا مقارنة، أو مقارنة بأبحاث قديمة جداً.</li><li>مراجع قليلة أو قديمة (أغلبها يجب أن يكون من آخر 5 سنوات).</li>
<li>أشكال غير مقروءة، محاور بلا وحدات.</li><li>نسبة تشابه عالية (Turnitin/iThenticate): أعد الصياغة بلغتك ووثّق كل فكرة.</li><li>نص مولّد آلياً بلا مراجعة: المحكّمون يكتشفونه بسهولة.</li></ul></div>
<h3>المراجع</h3>
<p>استعمل مدير مراجع (Zotero أو Mendeley) من اليوم الأول، والتزم بنمط المجلة (IEEE غالباً في الهندسة الكهربائية: [1], [2]…). تحقق من كل DOI ومن أن المرجع يقول فعلاً ما نسبته إليه.</p>
<h3>استعمال أدوات الذكاء الاصطناعي</h3>
<div class="box tip">مسموح غالباً لتحسين اللغة والتنظيم، بشرط أن تراجع كل جملة، وأن تفصح عن الاستعمال إذا طلبت المجلة ذلك، وألّا تنسب لها نتائج أو مراجع لم تتحقق منها بنفسك.</div>
</div>`;

  // ---------- lesson 3: the experiment report ----------
  const L3 = `<div class="wg">
<h2>🧪 كيف تكتب تقرير التجربة</h2>
<p>المحاكيات في البوابة تولّد تقريراً جاهزاً بالصور والجداول، لكن على المهندس أن يعرف كيف يكتب التقرير بنفسه: في المختبر الحقيقي، وفي التدريب، وفي العمل. التقرير الجيد يجيب: <b>ماذا أردنا أن نثبت؟ كيف قِسنا؟ ماذا وجدنا؟ هل يطابق النظرية؟ ولماذا يختلف؟</b></p>
<table><tr><th>#</th><th>القسم</th><th>ماذا تكتب فيه</th></tr>
<tr><td>1</td><td>الغلاف</td><td>الجامعة، القسم، المختبر، اسم التجربة ورقمها، الاسم الثلاثي، المرحلة والشعبة، التاريخ، اسم المشرف</td></tr>
<tr><td>2</td><td>الهدف</td><td>جملة أو جملتان: ماذا ستتحقق منه</td></tr>
<tr><td>3</td><td>النظرية</td><td>المعادلات التي ستقارن بها، باختصار ومع تعريف الرموز ووحداتها</td></tr>
<tr><td>4</td><td>الأجهزة والأدوات</td><td>قائمة بالأجهزة مع طرازها ومداها</td></tr>
<tr><td>5</td><td>مخطط الدائرة</td><td>رسم واضح بالرموز القياسية والقيم</td></tr>
<tr><td>6</td><td>خطوات العمل</td><td>بصيغة الماضي المبني للمجهول: «رُبطت الدائرة… قيس التيار…»</td></tr>
<tr><td>7</td><td>النتائج</td><td>جدول القراءات بالوحدات</td></tr>
<tr><td>8</td><td>الحسابات</td><td>مثال حسابي واحد كامل، ثم النتائج في جدول</td></tr>
<tr><td>9</td><td>الرسم البياني</td><td>محاور مع الوحدات، عنوان، نقاط القياس وخط النظري</td></tr>
<tr><td>10</td><td>المناقشة</td><td>مقارنة العملي بالنظري، نسبة الخطأ، أسبابها، وإجابة أسئلة المختبر</td></tr>
<tr><td>11</td><td>الاستنتاج</td><td>ما الذي ثبت، بالأرقام</td></tr></table>
<h3>مثال كامل: التحقق من قانون أوم</h3>
<div class="ex"><b>الهدف:</b> التحقق من أن التيار في مقاومة ثابتة يتناسب طردياً مع الجهد المسلّط عليها، وإيجاد قيمة المقاومة من ميل منحنى V–I.

<b>النظرية:</b> V = I·R ، حيث V الجهد بالفولت، I التيار بالأمبير، R المقاومة بالأوم. منحنى V مقابل I خط مستقيم يمر بنقطة الأصل وميله R.

<b>الأجهزة:</b> مجهز قدرة مستمر 0–30 V، مقاومة 2.2 kΩ ±5%، أميتر رقمي (مدى 20 mA)، فولتميتر رقمي (مدى 20 V)، أسلاك توصيل، لوحة توصيل.

<b>خطوات العمل:</b>
1. قيست المقاومة بالأوميتر قبل التوصيل فكانت 2.18 kΩ.
2. رُبطت المقاومة على التوالي مع الأميتر، والفولتميتر على التوازي مع المقاومة.
3. رُفع جهد المجهز من 2 V إلى 12 V بخطوات 2 V وسُجّلت قراءتا الجهد والتيار عند كل خطوة.</div>
<h3>جدول النتائج والحسابات</h3>
<table><tr><th>V (V)</th><th>I المقاس (mA)</th><th>I النظري = V/R (mA)</th><th>الخطأ %</th></tr>
<tr><td>2.0</td><td>0.93</td><td>0.917</td><td>1.4</td></tr><tr><td>4.0</td><td>1.85</td><td>1.835</td><td>0.8</td></tr>
<tr><td>6.0</td><td>2.78</td><td>2.752</td><td>1.0</td></tr><tr><td>8.0</td><td>3.70</td><td>3.670</td><td>0.8</td></tr>
<tr><td>10.0</td><td>4.62</td><td>4.587</td><td>0.7</td></tr><tr><td>12.0</td><td>5.55</td><td>5.505</td><td>0.8</td></tr></table>
<div class="ex"><b>مثال حسابي (عند V = 6 V):</b>
I النظري = V / R = 6 / 2180 = 0.002752 A = 2.752 mA
نسبة الخطأ = |المقاس − النظري| / النظري × 100 = |2.78 − 2.752| / 2.752 × 100 = 1.0 %

<b>المقاومة من الميل:</b> الخط الأنسب لنقاط V مقابل I ميله ≈ 2.17 kΩ، أي أقل بـ 0.7 % من قيمة الأوميتر (2.18 kΩ).

<b>المناقشة:</b> النقاط تقع على خط مستقيم يمر قرب نقطة الأصل، فالعلاقة خطية كما يتوقع قانون أوم. أكبر خطأ (1.4 %) عند أقل جهد، لأن قراءة 0.93 mA قريبة من دقة الأميتر (±0.01 mA) فيصبح الخطأ النسبي أكبر. بقية الأخطاء أقل من 1 % وتعود إلى سماحية المقاومة (±5 %)، ومقاومة الأميتر الداخلية، وارتفاع حرارة المقاومة قليلاً عند التيارات الأعلى.

<b>الاستنتاج:</b> تحقق قانون أوم ضمن خطأ أقصاه 1.4 %، وقيمة المقاومة من الميل 2.17 kΩ تطابق قيمة الأوميتر ضمن 1 %.</div>
<p><small>الأرقام أعلاه مثال تعليمي محسوب لتوضيح الطريقة؛ في تقريرك اكتب قراءاتك أنت.</small></p>
<h3>أخطاء تخسر عليها درجات</h3>
<div class="box bad"><ul><li>أرقام بلا وحدات، أو وحدات خاطئة (mA مكتوبة A).</li><li>نسخ النظرية من الملزمة كاملة بدل المعادلات اللازمة.</li><li>رسم بياني بنقاط موصولة بخط متعرّج بدل الخط الأنسب.</li>
<li>مناقشة عامة: «الخطأ بسبب الأجهزة». حدّد أي جهاز ولماذا وبكم تقريباً.</li><li>نسبة خطأ بلا قيمة مطلقة أو بقسمة على القيمة المقاسة بدل النظرية.</li><li>تقرير منسوخ من زميل: القراءات المتطابقة تماماً تكشف ذلك فوراً.</li></ul></div>
<div class="tool"><h3 style="margin-top:0">🛠️ حاسبة نسبة الخطأ</h3>
<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><div><label>القيمة المقاسة</label><input id="e-m" type="number" step="any"></div><div><label>القيمة النظرية</label><input id="e-t" type="number" step="any"></div></div>
<div class="out" id="e-out"></div></div>
<div class="tool"><h3 style="margin-top:0">🛠️ هيكل تقريرك جاهزاً للنسخ</h3>
<label>اسم التجربة</label><input id="r-name" placeholder="مثلاً: التحقق من قانون أوم">
<label>المختبر</label><input id="r-lab" placeholder="مثلاً: مختبر أسس الهندسة الكهربائية">
<p style="margin:8px 0 0"><button class="tbtn" type="button" id="r-go">📋 أنشئ الهيكل وانسخه</button> <small id="r-msg"></small></p>
<textarea id="r-out" rows="10" style="margin-top:10px" readonly></textarea></div>
</div>`;

  const academic = window.WritingAcademic;
  if (academic) academic.mountStyles(document);
  const TABS = [["title", "اختيار عنوان البحث", L1], ["paper", "كتابة البحث", L2], ...(academic ? academic.sections : []), ["report", "كتابة تقرير التجربة", L3]];
  const getKey = () => { const k = (location.hash || "").slice(1); return TABS.some(t => t[0] === k) ? k : "title"; };
  const first = getKey();
  root.innerHTML = `<nav class="wg-tabs" aria-label="أقسام دليل الكتابة العلمية">${TABS.map(([k, a]) => `<button type="button" data-k="${k}" aria-pressed="${k === first}"${k === first ? ' class="on"' : ""}>${a}</button>`).join("")}</nav><div id="wg-body"></div>`;
  let current = null;
  function show(k) {
    const section = TABS.find(t => t[0] === k);
    if (!section || current === k) return;
    current = k;
    const body = $("wg-body"); body.innerHTML = section[2];
    root.querySelectorAll("[data-k]").forEach(b => { const active = b.dataset.k === k; b.classList.toggle("on", active); b.setAttribute("aria-pressed", String(active)); });
    wire(); if (academic) academic.bind(body, go);
  }
  function go(k) {
    if (!TABS.some(t => t[0] === k)) return;
    if (location.hash !== "#" + k) history.pushState(null, "", "#" + k);
    show(k); root.scrollIntoView({behavior:"smooth", block:"start"});
  }
  root.querySelectorAll("[data-k]").forEach(b => b.onclick = () => go(b.dataset.k));
  window.addEventListener("hashchange", () => show(getKey()));
  window.addEventListener("popstate", () => show(getKey()));

  // ---------- the tools ----------
  const VAGUE = /\b(a study (?:on|of)|some aspects?|an investigation|towards?|novel|new approach|various|different|etc)\b/i;
  const tc = s => s.trim().replace(/\s+/g, " ").replace(/(^|\s)([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(Of|For|In|On|And|Using|With|Under|To|The|A|An|By|Via)\b/g, (w, x, i) => i ? w.toLowerCase() : w);
  function check(t) {
    const w = t.trim().split(/\s+/).filter(Boolean).length, out = [];
    out.push(w >= 8 && w <= 20 ? `<li class="ok">✅ الطول ${w} كلمة (المناسب 8–20).</li>` : `<li class="no">⚠️ الطول ${w} كلمة؛ المناسب 8–20.</li>`);
    out.push(VAGUE.test(t) ? `<li class="no">⚠️ فيه كلمة عامة (${esc(t.match(VAGUE)[0])}): احذفها أو استبدلها بشيء محدد.</li>` : `<li class="ok">✅ لا توجد عبارات فارغة.</li>`);
    out.push(/\b(using|based|with|via|by)\b/i.test(t) ? `<li class="ok">✅ يذكر الطريقة.</li>` : `<li class="no">⚠️ لا يظهر بأي طريقة عملت (using / based on …).</li>`);
    out.push(/\b(for|in|of)\b/i.test(t) ? `<li class="ok">✅ يذكر النظام أو التطبيق.</li>` : `<li class="no">⚠️ لا يظهر على أي نظام أو تطبيق.</li>`);
    out.push(/\b(real[- ]?time|optimal|best|first)\b/i.test(t) ? `<li class="no">⚠️ كلمة تَعِد بشيء يجب أن يثبته البحث (real-time / optimal / best / first).</li>` : "");
    return `<ul>${out.join("")}</ul>`;
  }
  function wire() {
    const tm = $("t-m"); if (tm) {
      const go = () => { const m = tc($("t-m").value), t = tc($("t-t").value), s = tc($("t-s").value), d = tc($("t-d").value), r = $("t-r").value.trim();
        if (!m || !t || !s) { $("t-out").innerHTML = `<p class="note">املأ الطريقة والمهمة والنظام على الأقل.</p>`; return; }
        const c = [`${t} in ${s} Using ${m}${d ? " on " + d : ""}`, `${m}-Based ${t} for ${s}${d ? " Using " + d : ""}`, `${t} of ${s} via ${m}${r ? ": " + r : ""}`];
        $("t-out").innerHTML = `<b>اقتراحات:</b>${c.map(x => `<div class="box good" dir="ltr" style="margin:8px 0">${esc(x)}${check(x).replace("<ul>", '<ul dir="rtl" style="font-size:.9em">')}</div>`).join("")}<p class="note">اختر الأقرب ثم عدّله بيدك؛ لا يوجد عنوان مثالي آلياً.</p>`; };
      ["t-m", "t-t", "t-s", "t-d", "t-r"].forEach(id => $(id).oninput = go);
      $("t-own").oninput = () => { const v = $("t-own").value; $("t-chk").innerHTML = v.trim() ? check(v) : ""; };
    }
    const em = $("e-m"); if (em) { const go = () => { const m = parseFloat($("e-m").value), t = parseFloat($("e-t").value);
        $("e-out").innerHTML = isFinite(m) && isFinite(t) && t !== 0 ? `<div class="ex">نسبة الخطأ = |${m} − ${t}| / |${t}| × 100 = <b>${(Math.abs(m - t) / Math.abs(t) * 100).toFixed(2)} %</b></div>` : ""; };
      $("e-m").oninput = $("e-t").oninput = go; }
    const rg = $("r-go"); if (rg) rg.onclick = async () => {
      let p = {}; try { p = JSON.parse(localStorage.getItem("mhk-prof") || "{}"); } catch (e) {}
      const txt = `${p.univ || "الجامعة: ……"}\n${p.dept || "القسم: ……"}\n${$("r-lab").value || "المختبر: ……"}\n\nتقرير التجربة: ${$("r-name").value || "……"}\nالاسم: ${p.name || "……"}\nالمرحلة: ${p.stage || "……"}    الرقم/الشعبة: ${p.id || "……"}\nالتاريخ: ${new Date().toLocaleDateString("ar-IQ")}    المشرف: ……\n\n1. الهدف:\n\n2. النظرية (المعادلات ورموزها ووحداتها):\n\n3. الأجهزة والأدوات (الطراز والمدى):\n\n4. مخطط الدائرة:\n\n5. خطوات العمل:\n\n6. جدول النتائج (مع الوحدات):\n\n7. الحسابات (مثال كامل ثم جدول):\n\n8. الرسم البياني:\n\n9. المناقشة (مقارنة بالنظري، نسبة الخطأ، الأسباب، إجابة الأسئلة):\n\n10. الاستنتاج:\n`;
      $("r-out").value = txt; try { await navigator.clipboard.writeText(txt); $("r-msg").textContent = "✅ نُسخ. الاسم والمرحلة من ملفك الشخصي."; } catch (e) { $("r-msg").textContent = "انسخه من المربع."; } };
  }
  if (!location.hash) history.replaceState(null, "", "#" + first);
  show(first);
})();
