/* Engineering Topic & Title Lab — local draft templates plus a user-controlled AI handoff. */
(function(){
"use strict";
const e=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const types={
  graduate:["مشروع تخرج","Graduation project"],paper:["بحث علمي (Paper)","Research paper"],master:["رسالة ماجستير (Thesis)","Master's thesis"],phd:["أطروحة دكتوراه (Dissertation)","Doctoral dissertation"],experiment:["تجربة مختبرية","Laboratory experiment"],report:["تقرير هندسي","Technical report"],course:["مشروع مقرر أو مادة","Course project"]
};
const stages={first:"المرحلة الأولى",second:"المرحلة الثانية",third:"المرحلة الثالثة",fourth:"المرحلة الرابعة",master:"دراسات عليا — ماجستير",phd:"دراسات عليا — دكتوراه",researcher:"باحث / تدريسي / مهندس"};
const methods={
  sim:["المحاكاة والنمذجة","Simulation and modeling","MATLAB/Simulink أو Python أو المحاكي الملائم"],
  lab:["التجارب والقياسات","Laboratory experiments","مختبر تعليمي وأجهزة قياس مناسبة"],
  data:["تحليل البيانات المتاحة","Data analysis","بيانات عامة مرخصة أو بيانات متاحة بإذن"],
  prototype:["تصميم نموذج أولي","Prototyping","مكونات مناسبة وبيئة اختبار آمنة"],
  review:["مراجعة الأدبيات","Literature review","قواعد بيانات علمية ومراجع موثقة"]
};
const fields={
 power:{name:["القدرة والشبكات الكهربائية","Power systems"],topics:[
 ["تشخيص أعطال شبكات التوزيع","Fault diagnosis in distribution networks","اكتشاف صحيح، الإنذارات الخاطئة، زمن الكشف","detection accuracy, false alarms and detection time"],
 ["جودة الجهد والقدرة","Voltage and power quality","انحراف الجهد، التشوه التوافقي، الفواقد","voltage deviation, harmonic distortion and losses"],
 ["التنبؤ بالأحمال الكهربائية","Electrical load forecasting","MAE، RMSE، زمن التنبؤ","MAE, RMSE and forecast time"]]},
 control:{name:["السيطرة والأتمتة","Control and automation"],topics:[
 ["التحكم بسرعة محرك التيار المستمر","DC motor speed control","زمن الاستقرار، التجاوز، الخطأ المستقر","settling time, overshoot and steady-state error"],
 ["استجابة منظومات التحكم PID","PID control system response","زمن النهوض، التجاوز، الخطأ","rise time, overshoot and error"],
 ["كشف الأعطال في منظومات السيطرة","Fault detection in control systems","نسبة الكشف، الإنذارات الخاطئة، التأخير","detection rate, false alarms and delay"]]},
 electronics:{name:["الإلكترونيك والدوائر","Electronics and circuits"],topics:[
 ["مرشحات الإشارات التماثلية","Analog signal filters","الكسب، تردد القطع، عرض الحزمة","gain, cutoff frequency and bandwidth"],
 ["دوائر التقويم والتنعيم","Rectifier and smoothing circuits","تموج الجهد، الكفاءة، تنظيم الجهد","voltage ripple, efficiency and regulation"],
 ["مكبرات العمليات","Operational amplifiers","الكسب، التشوه، عرض الحزمة","gain, distortion and bandwidth"]]},
 machines:{name:["المكائن الكهربائية","Electrical machines"],topics:[
 ["أداء المحرك الحثي","Induction motor performance","الكفاءة، الانزلاق، عزم الدوران","efficiency, slip and torque"],
 ["تشخيص أعطال المحركات","Electrical motor fault diagnosis","الدقة، الحساسية، زمن الكشف","accuracy, sensitivity and detection time"],
 ["مراقبة الحالة الحرارية والكهربائية لمحركات PMSM","Thermal and electrical condition monitoring of PMSMs","خطأ التقدير، درجة الحرارة، قابلية التعميم","estimation error, temperature and generalizability"]]},
 comm:{name:["الاتصالات والشبكات","Communications and networks"],topics:[
 ["أداء أنظمة OFDM","OFDM system performance","BER، SNR، الكفاءة الطيفية","BER, SNR and spectral efficiency"],
 ["خصائص الهوائيات","Antenna characteristics","الكسب، عرض الحزمة، نمط الإشعاع","gain, bandwidth and radiation pattern"],
 ["نقل البيانات في الشبكات الصناعية","Data transmission in industrial networks","التأخير، معدل الفقد، الاعتمادية","latency, packet loss and reliability"]]},
 energy:{name:["الطاقة المتجددة والتخزين","Renewable energy and storage"],topics:[
 ["أداء الأنظمة الكهروضوئية","Photovoltaic system performance","إنتاج الطاقة، الكفاءة، تغير الإشعاع","energy yield, efficiency and irradiance variation"],
 ["التنبؤ بإنتاج الطاقة الشمسية","Solar energy generation forecasting","MAE، RMSE، دقة التنبؤ","MAE, RMSE and prediction accuracy"],
 ["إدارة الطاقة في الأنظمة الهجينة","Energy management in hybrid systems","الفواقد، استهلاك الطاقة، الاستجابة","losses, energy consumption and response"]]},
 embedded:{name:["الأنظمة المضمنة وإنترنت الأشياء","Embedded systems and IoT"],topics:[
 ["مراقبة المتغيرات البيئية بالحساسات","Sensor-based environmental monitoring","دقة القياس، زمن الاستجابة، استهلاك الطاقة","measurement accuracy, response time and energy consumption"],
 ["مراقبة الاستهلاك الكهربائي","Electrical energy consumption monitoring","خطأ القياس، معدل التحديث، استهلاك الطاقة","measurement error, update rate and energy consumption"],
 ["اتصالات الحساسات في إنترنت الأشياء","IoT sensor communications","زمن الاستجابة، فقد البيانات، استهلاك الطاقة","latency, data loss and energy consumption"]]},
 ai:{name:["الذكاء الاصطناعي وتطبيقاته الكهربائية","AI in electrical engineering"],topics:[
 ["تصنيف الأعطال الكهربائية باستخدام بيانات القياس","Electrical fault classification using measurement data","الدقة، F1، التحقق على بيانات مستقلة","accuracy, F1 and independent validation"],
 ["التنبؤ بالسلوك الكهربائي من السلاسل الزمنية","Electrical behavior prediction from time series","MAE، RMSE، تعميم النتائج","MAE, RMSE and generalization"],
 ["الكشف عن الشذوذ في بيانات الحساسات","Anomaly detection in sensor data","الاستدعاء، الإنذارات الخاطئة، زمن الكشف","recall, false alarms and detection time"]]}
};
const initial=()=>({type:"",stage:"",field:"",topic:"",method:"",custom:"",resources:"",duration:"",results:[],selected:-1,step:1});
let state=initial(),msg="";
const typeMatch=(t,s)=>!(t==="master"&&s!=="master"&&s!=="researcher"||t==="phd"&&s!=="phd"&&s!=="researcher");
const stagesFor=t=>Object.entries(stages).filter(([k])=>typeMatch(t,k));
const availableMethods=t=>Object.entries(methods).filter(([k])=>t!=="experiment"||["sim","lab"].includes(k)).filter(([k])=>t!=="graduate"&&t!=="course"||k!=="review");
const opts=(entries,val,placeholder="اختر من القائمة")=>'<option value="">'+e(placeholder)+'</option>'+entries.map(([key,lab])=>'<option value="'+e(key)+'"'+(String(val)===String(key)?" selected":"")+'>'+e(Array.isArray(lab)?lab[0]:lab)+'</option>').join("");
const topicOptions=(f)=>f?fields[f].topics.map((x,i)=>[String(i),x[0]]):[];
const label=(n,content)=>'<label>'+e(n)+content+'</label>';
const select=(name,entries,val,p)=>'<select id="tl-'+name+'" name="'+name+'" required>'+opts(entries,val,p)+'</select>';
const button=(cmd,t,cls="btn secondary",disabled=false)=>'<button type="button" class="'+cls+'" data-tl-action="'+cmd+'"'+(disabled?" disabled":"")+'>'+t+'</button>';
const progress=()=>'<ol class="tl-steps" aria-label="مراحل إعداد العنوان">'+["نوع العمل والمستوى","التخصص والموضوع","المنهج والإمكانات","مقترحات العناوين"].map((x,i)=>'<li class="'+(state.step===i+1?"current":state.step>i+1?"done":"")+'"><span>'+(state.step>i+1?"✓":i+1)+'</span><b>'+e(x)+'</b></li>').join("")+'</ol>';
const basics=()=>'<h2>ما العمل الذي تريد اختيار عنوان له؟</h2><p class="muted">حدد نوع العمل ثم مستواك العلمي، ليتناسب نطاق العنوان مع متطلباته.</p><div class="tl-types">'+Object.entries(types).map(([k,a])=>'<label class="tl-type'+(state.type===k?' chosen':'')+'"><input type="radio" name="type" value="'+k+'"'+(state.type===k?' checked':'')+' required><span><b>'+e(a[0])+'</b><small dir="ltr">'+e(a[1])+'</small></span></label>').join("")+'</div>'+label("المرحلة أو المستوى العلمي",select("stage",stagesFor(state.type),state.stage,"حدد مستواك العلمي"));
const focus=()=>'<h2>أي مجال هندسي تريد دراسته؟</h2><div class="tl-forms">'+label("التخصص",select("field",Object.entries(fields).map(([k,f])=>[k,f.name]),state.field,"اختر الاختصاص"))+label("الموضوع المقترح",select("topic",topicOptions(state.field),state.topic,"اختر محوراً من التخصص"))+'</div>'+label("اهتمامك الخاص أو المشكلة التي تريد دراستها (اختياري)",'<textarea name="custom" id="tl-custom" maxlength="300" rows="3" placeholder="مثال: كشف أخطاء محركات PMSM باستخدام ميزات حرارية وكهربائية، دون توفر مختبر متقدم">'+e(state.custom)+'</textarea>')+'<p class="small muted">الموضوع المحدد يوجّه المقترحات المحلية؛ يمكنك وصف مشكلة مختلفة بالتفصيل لطلب توليد مخصص من الذكاء الاصطناعي.</p>';
const methodology=()=>'<h2>كيف ستنفذ العمل؟</h2><div class="tl-forms">'+label("المنهج المتاح",select("method",availableMethods(state.type),state.method,"اختر طريقة التنفيذ"))+label("الفترة المتاحة (اختياري)",'<input type="text" name="duration" maxlength="60" value="'+e(state.duration)+'" placeholder="مثال: 3 أشهر / فصل دراسي">')+'</div>'+label("المكونات، البرمجيات، البيانات والقيود المتاحة (اختياري)",'<textarea name="resources" maxlength="320" rows="3" placeholder="مثال: MATLAB، Arduino، بيانات عامة، لا توجد أجهزة قياس متخصصة">'+e(state.resources)+'</textarea>')+'<p class="small muted">لا تذكر أسماء الطلبة أو بيانات حساسة أو أسرار أبحاث غير منشورة. الإمكانات المكتوبة تُستخدم في الطلب المخصص للذكاء الاصطناعي.</p>';
function summarize(s){const topic=fields[s.field]?.topics?.[Number(s.topic)];return {type:types[s.type]?.[0]||"",stage:stages[s.stage]||"",field:fields[s.field]?.name[0]||"",topic:topic?.[0]||"",method:methods[s.method]?.[0]||""}}
function generate(s){
  if(!types[s.type]||!stages[s.stage]||!typeMatch(s.type,s.stage)||!fields[s.field]||s.topic===""||!methods[s.method]||!availableMethods(s.type).some(([k])=>k===s.method))throw Error("أكمل نوع العمل والمستوى والتخصص والموضوع والمنهج.");
  const t=fields[s.field].topics[Number(s.topic)],m=methods[s.method];if(!t)throw Error("اختر موضوعاً صالحاً.");
  const [ar,en,metrics,metricsEn]=t,[ma,me,tool]=m;
  const advanced=s.type==="master"||s.type==="phd"||s.stage==="master"||s.stage==="phd"||s.stage==="researcher";
  const scope=advanced?"ضمن نطاق بحثي محدد ومقارنة بمنهج مرجعي":"ضمن نطاق تعليمي محدود وبقيم اختبار قابلة للتكرار";
  const scopeEn=advanced?"Within a defined research scope, compared with a reference approach":"Within a bounded educational scope and repeatable test cases";
  let entries;
  if(s.type==="experiment")entries=[
   ["قياس خصائص "+ar+": دراسة "+ma,"Measuring Characteristics of "+en+": A "+me+" Study","تحديد متغير مستقل واحد وقياس الاستجابة."],
   ["دراسة تأثير ظروف التشغيل في "+ar,"Investigation of Operating Conditions in "+en,"تغيير شرط تشغيل واحد في كل مرة ومقارنة القياسات."],
   ["التحقق التجريبي من نموذج "+ar,"Experimental Verification of a Model for "+en,"مقارنة النموذج النظري بالبيانات أو نواتج المحاكاة."],
   ["تقييم قابلية تكرار نتائج "+ar,"Repeatability Assessment for "+en,"تكرار القياسات وتوثيق عدم اليقين."]];
  else if(s.type==="report")entries=[
   ["تقرير هندسي عن "+ar+" باستخدام "+ma,"Technical Report on "+en+" Using "+me,"توثيق المشكلة وطريقة القياس والنتائج."],
   ["تحليل مؤشرات أداء "+ar,"Performance Indicator Analysis for "+en,"تلخيص مؤشرات الأداء وشروط الاختبار."],
   ["دراسة تقييمية لـ "+ar+" وتوصيات التحسين","Evaluation of "+en+" and Improvement Recommendations","تفسير النتائج وتقديم توصيات مدعومة بالقياسات."],
   ["مقارنة نتائج "+ar+" مع القيم المرجعية","Comparison of "+en+" Results Against Reference Values","تحديد مصدر القيم المرجعية وبيان حدود المقارنة."]];
  else if(s.type==="graduate"||s.type==="course")entries=[
   ["تنفيذ نموذج تعليمي لدراسة "+ar+" باستخدام "+ma,"Implementation of an Educational Model for "+en+" Using "+me,"تصميم نطاق صغير قابل للاختبار وعرض النتائج."],
   ["تقييم أداء "+ar+" في ظروف تشغيل مختلفة","Performance Evaluation of "+en+" under Different Operating Conditions","تحديد سيناريوهات اختبار محدودة ومقارنتها."],
   ["مقارنة نهجين لتطبيق "+ar+" باستخدام "+ma,"Comparison of Two Approaches to "+en+" Using "+me,"اختيار طريقتين أساسيتين قابلة للتنفيذ واختبارهما بظروف متساوية."],
   ["دراسة وتحليل حدود "+ar,"Study and Analysis of the Limitations of "+en,"توثيق عوامل التأثير وحدود التطبيق."]];
  else if(s.type==="phd")entries=[
   ["إطار قابل للتحقق لدراسة "+ar+" عبر ظروف تشغيل متعددة باستخدام "+ma,"A Verifiable Framework for "+en+" across Multiple Operating Conditions Using "+me,"صياغة فجوة محددة، وبناء خط أساس، والتحقق المستقل دون افتراض التفوق."],
   ["تحليل قابلية التعميم وعدم اليقين في "+ar,"Generalization and Uncertainty Analysis in "+en,"تحديد مصادر عدم اليقين وقياس الاستقرار عبر بيئات منفصلة."],
   ["دراسة المتانة والمفاضلات متعددة المعايير في "+ar,"Robustness and Multi-Criteria Trade-offs in "+en,"تحديد أكثر من معيار وتحليل المفاضلة مع مناهج مرجعية."],
   ["منهجية تقييم مقارنة لـ "+ar+" تحت تغير ظروف التشغيل","A Comparative Evaluation Methodology for "+en+" under Changing Operating Conditions","تصميم بروتوكول تحقق واضح وقابل لإعادة الإنتاج."]];
  else entries=[
   ["تقييم أداء "+ar+" باستخدام "+ma,"Performance Evaluation of "+en+" Using "+me,"تحديد حالة مرجعية ومؤشرات أداء قابلة للقياس."],
   ["تحليل أثر ظروف التشغيل في "+ar,"Analysis of Operating Condition Effects on "+en,"دراسة أثر متغيرات محددة مع تثبيت بقية العوامل."],
   ["دراسة مقارنة لأساليب "+ar+" باستخدام "+ma,"Comparative Study of Approaches to "+en+" Using "+me,"اختيار منهج مرجعي وطريقة بديلة وإجراء مقارنة عادلة."],
   ["تحليل الحساسية وحدود التعميم في "+ar,"Sensitivity and Generalizability Analysis in "+en,"دراسة حساسية النتائج، وبيان حدود البيانات والفرضيات."]];
  if(s.method==="review")entries=[
   ["مراجعة منظمة للأدبيات حول "+ar,"A Structured Literature Review of "+en,"تحديد سؤال مراجعة ومعايير إدراج واستبعاد."],
   ["تحليل الاتجاهات والفجوات البحثية في "+ar,"Analysis of Research Trends and Gaps in "+en,"استخراج الاتجاهات من مراجع محكّمة دون افتراض جدّة الموضوع."],
   ["مقارنة نقدية لمناهج "+ar+": مراجعة الأدبيات","Critical Comparison of Approaches to "+en+": A Literature Review","مقارنة المناهج والمقاييس والسياقات وحدود الدراسات."],
   ["المقاييس والتحديات البحثية في "+ar+": مراجعة منظمة","Metrics and Research Challenges in "+en+": A Structured Review","تحليل المقاييس وحدود قابلية المقارنة عبر الدراسات."]];
  return entries.map(([titleAr,titleEn,goal],i)=>({titleAr,titleEn,goal,approach:ma,tool,metric:metrics,metricsEn,scope,scopeEn,variant:i+1,verification:"افحص الدراسات السابقة وتوفر البيانات أو الأدوات قبل اختيار العنوان، ولا تفترض الأصالة أو نجاح النتائج."}));
}
function promptFor(s){const d=summarize(s),t=fields[s.field]?.topics?.[Number(s.topic)],m=methods[s.method];return [
 "أنت مرشد أكاديمي متخصص في الهندسة الكهربائية. ساعدني في اختيار عنوان واقعـي وقابل للتنفيذ. لا تكتب البحث كاملاً.",
 "نوع العمل: "+d.type,"المستوى: "+d.stage,"التخصص: "+d.field,"الموضوع الأولي: "+d.topic,"المنهج المتاح: "+d.method,
 "الاهتمام الخاص: "+(s.custom.trim()||"لم يحدد"),"الأدوات والبيانات والقيود: "+(s.resources.trim()||"لم تحدد؛ اذكر افتراضاتك واطلب المعلومات الناقصة"),"الفترة: "+(s.duration.trim()||"لم تحدد"),
 "اقترح 8 عناوين متميزة تتناسب مع المستوى ونوع العمل، بالعربية والإنجليزية الأكاديمية. لكل عنوان اذكر سؤال البحث أو الهدف، المتغيرات، منهجية قابلة للتنفيذ، مقياسين مناسبين للتحقق، المتطلبات والبيانات المطلوبة، مستوى الصعوبة وسبب الاختيار، والحدود والفجوة المحتملة بوصفها فرضية لا حقيقة مثبتة.",
 "إذا كانت البيانات أو الأجهزة غير متوفرة، اقترح بدائل بالمحاكاة أو بيانات عامة موثقة، من دون اختلاق بيانات. إذا كانت إمكاناتي غير كافية اذكر ذلك. لا تدّع أن العنوان جديد أو صالح للنشر ولا تختلق مراجع أو DOI. اطلب مني التحقق من الأدبيات الحديثة عبر الناشر وقواعد البيانات قبل اعتماد العنوان.",
 "اعرض 3 خيارات مرشحة بعد مقارنة وضوح السؤال وقابلية التنفيذ والقياس واحتمال الإضافة العلمية، ثم اطرح أسئلة توضيحية. "+(t?"أمثلة لمؤشرات ممكنة إن كانت ملائمة: "+t[2]+". ":"")+(m?"أدوات ممكنة إذا كانت متاحة: "+m[2]+".":"")
 ].join("\n");
}
const renderSummary=()=>{const d=summarize(state);return '<dl class="tl-summary">'+Object.entries({"نوع العمل":d.type,"المستوى":d.stage,"التخصص":d.field,"الموضوع":d.topic,"المنهج":d.method}).map(([k,v])=>'<div><dt>'+e(k)+'</dt><dd>'+e(v)+'</dd></div>').join("")+'</dl>'};
function resultView(){let chosen=state.results[state.selected];return '<div class="tl-result-header"><div><h2>مقترحات عناوين أولية</h2><p>هذه مسودات مبنية على قوالب أكاديمية محلية، وليست ناتجة عن نموذج ذكاء اصطناعي أو تحقق من الأصالة.</p></div>'+button("edit","تعديل المدخلات")+'</div>'+renderSummary()+'<div class="tl-result-grid">'+state.results.map((x,i)=>'<article class="card tl-result'+(state.selected===i?' selected':'')+'"><div class="row"><span class="tag">'+e(types[state.type][0])+'</span><span class="tag">'+e(methods[state.method][0])+'</span></div><h3>'+e(x.titleAr)+'</h3><p class="tl-en" dir="ltr" lang="en">'+e(x.titleEn)+'</p><dl><div><dt>الهدف الأولي</dt><dd>'+e(x.goal)+'</dd></div><div><dt>مؤشرات تحقق محتملة</dt><dd>'+e(x.metric)+'</dd></div><div><dt>المتطلبات المقترحة</dt><dd>'+e(x.tool)+'</dd></div><div><dt>النطاق</dt><dd>'+e(x.scope)+'</dd></div></dl><div class="actions">'+button("select-"+i,state.selected===i?"تم اختيار المسودة":"اختيار هذا العنوان",state.selected===i?"btn":"btn secondary")+button("copy-"+i,"نسخ العنوان")+'</div></article>').join("")+'</div>'+(chosen?'<section class="card tl-selected"><h3>العنوان المختار كمسودة</h3><p><b>'+e(chosen.titleAr)+'</b></p><p dir="ltr">'+e(chosen.titleEn)+'</p><p class="notice">العنوان ليس اعتماداً أكاديمياً. ناقشه مع المشرف بعد التأكد من قابلية التنفيذ والفجوة البحثية.</p><div class="actions">'+button("export","تنزيل مسودة العنوان","btn")+button("copy-selected","نسخ")+'<a class="btn secondary" href="#research">التحقق من الأدبيات في البحث العلمي</a></div></section>':"")+
 '<section class="card tl-ai"><div><span class="tag">توليد مخصص</span><h2>اقتراح عناوين بالذكاء الاصطناعي</h2><p>أعددنا طلباً خاصاً بنوع العمل ومستواك وموضوعك وإمكاناتك. انسخه وافتح ChatGPT لتحصل على مقترحات أكثر تنوعاً. يمكن أيضاً تجربة Gemini داخل البوابة بحساب المالك البالغ بعد الموافقة. لن يُرسل شيء تلقائياً.</p></div><details><summary>معاينة الطلب المخصص</summary><pre dir="auto" id="tl-ai-prompt">'+e(promptFor(state))+'</pre></details><div class="actions">'+button("gemini","تجربة Gemini (المالك)","btn")+button("copy-prompt","نسخ الطلب المخصص","btn secondary")+'<a class="btn secondary" href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">فتح ChatGPT</a>'+button("export-prompt","تنزيل الطلب")+'</div><div id="tl-gemini-result" role="status" aria-live="polite"></div><p class="small muted">الصق الطلب داخل ChatGPT وأرسله بنفسك. لا تدخل معلومات شخصية أو سرية. النتائج تحتاج مراجعة علمية، ولا تثبت الجِدّة.</p></section><section class="card tl-check"><h3>كيف أتأكد من أن العنوان مناسب؟</h3><ul><li>واضح ومحدد لمشكلة أو هدف واحد، مع نطاق معروف.</li><li>يناسب مستواك والمدة والأجهزة والبيانات المتوفرة.</li><li>يتيح قياس النتائج واختبارها ومقارنتها بمنهج مرجعي.</li><li>تحقق من الأدبيات الحديثة وتجنب ادعاء الأصالة دون دليل.</li><li>متسق بالعربية والإنجليزية، ثم اعتمده مع المشرف.</li></ul></section>'
}
function render(){return '<section id="title-lab" class="tl"><div class="tl-intro"><div><h2>مولّد العناوين والأفكار الهندسية</h2><p>من الفكرة الأولية إلى عنوان مناسب لنوع عملك ومستواك العلمي.</p></div>'+button("reset","بدء اختيار جديد")+'</div>'+progress()+(msg?'<p class="notice warn" role="status">'+e(msg)+'</p>':"")+(state.step===4?resultView():'<form class="card tl-form" id="tl-form">'+(state.step===1?basics():state.step===2?focus():methodology())+'<div class="tl-form-actions">'+(state.step>1?button("back","السابق"):'<span></span>')+'<button class="btn" type="submit">'+(state.step===3?"اقترح عناوين أولية":"التالي")+'</button></div></form>')+'</section>'}
function titleText(x){return x.titleAr+"\n"+x.titleEn+"\n\nالهدف الأولي: "+x.goal+"\nالمنهج: "+x.approach+"\nمؤشرات تحقق: "+x.metric+"\nالمتطلبات: "+x.tool+"\nالنطاق: "+x.scope+"\nتنبيه: "+x.verification}
function download(filename,text){const a=document.createElement("a"),url=URL.createObjectURL(new Blob(["\ufeff"+text],{type:"text/plain;charset=utf-8"}));a.href=url;a.download=filename;document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(url);a.remove()},1000)}
async function copy(value){try{await navigator.clipboard.writeText(value);msg="تم النسخ إلى الحافظة."}catch{const input=document.createElement("textarea");input.value=value;input.style.position="fixed";input.style.opacity="0";document.body.append(input);input.select();let ok=false;try{ok=document.execCommand("copy")}catch{}input.remove();msg=ok?"تم النسخ إلى الحافظة.":"تعذّر النسخ. استخدم زر التنزيل أو حدد النص يدوياً."}}
function bind(container){
 const root=container.querySelector("#title-lab");if(!root)return;
 const redraw=()=>{root.outerHTML=render();bind(container)};
 const form=root.querySelector("#tl-form");
 if(form){
   form.addEventListener("input",ev=>{const n=ev.target.name;if(["custom","resources","duration"].includes(n))state[n]=ev.target.value});
   form.addEventListener("change",ev=>{const n=ev.target.name;if(n==="type"){state.type=ev.target.value;if(!typeMatch(state.type,state.stage))state.stage="";if(state.type==="master"&&!state.stage)state.stage="master";if(state.type==="phd"&&!state.stage)state.stage="phd";if(!availableMethods(state.type).some(([k])=>k===state.method))state.method="";msg="";redraw()}else if(n==="field"){state.field=ev.target.value;state.topic="";msg="";redraw()}else if(["stage","topic","method"].includes(n)){state[n]=ev.target.value;msg=""}});
   form.addEventListener("submit",ev=>{ev.preventDefault();const obj=Object.fromEntries(new FormData(form));for(const [k,v] of Object.entries(obj))if(Object.hasOwn(state,k))state[k]=String(v).trim();msg="";try{if(state.step===1&&(!types[state.type]||!stages[state.stage]||!typeMatch(state.type,state.stage)))throw Error("حدد نوع العمل والمستوى المناسب.");if(state.step===2&&(!fields[state.field]||state.topic===""||!fields[state.field].topics[Number(state.topic)]))throw Error("حدد التخصص والموضوع.");if(state.step===3){state.results=generate(state);state.selected=-1}state.step++;redraw();container.querySelector(".tl h2")?.scrollIntoView({block:"nearest"})}catch(err){msg=err.message;redraw()}});
 }
 root.addEventListener("click",async ev=>{const b=ev.target.closest("[data-tl-action]");if(!b)return;const k=b.dataset.tlAction;msg="";if(k==="reset"){state=initial();redraw();return}if(k==="back"){state.step=Math.max(state.step-1,1);redraw();return}if(k==="edit"){state.step=1;redraw();return}if(k.startsWith("select-")){state.selected=Number(k.slice(7));redraw();return}const item=state.results[state.selected];if(k==="gemini"){const panel=root.querySelector("#tl-gemini-result"), ai=window.HubAI;if(!panel)return;if(!ai){panel.textContent="المساعد غير جاهز. استخدم القوالب المحلية.";return}b.disabled=true;panel.textContent="بانتظار الموافقة / توليد المسودات…";try{const d=summarize(state);const q="اقترح 5 عناوين هندسية بالعربية والإنجليزية مع الهدف والمنهج ومؤشر التحقق والتجهيزات. هذه مسودات تحتاج تحققاً من الأدبيات.\n"+Object.entries(d).map(([key,val])=>key+": "+String(val).slice(0,120)).join("\n");const result=await ai.ask(q,[],null,"titles");if(root.isConnected){panel.innerHTML="<h3>مسودات Gemini — تحتاج مراجعة علمية</h3>"+ai.md(result.text)}}catch(err){if(root.isConnected)panel.innerHTML=ai.why(err.message)}finally{b.disabled=false}return}if(k==="copy-prompt")await copy(promptFor(state));else if(k==="export-prompt"){download("engineering-ai-title-prompt.txt",promptFor(state));return}else if(k==="copy-selected"&&item)await copy(titleText(item));else if(k==="export"&&item){download("engineering-title-draft.txt",titleText(item));return}else if(/^copy-\d+$/.test(k)){const p=state.results[Number(k.slice(5))];if(p)await copy(p.titleAr+"\n"+p.titleEn)}redraw()});
}
window.HubTitleLab={render,bind,generate,promptFor,types,stages,fields,methods};
})();
