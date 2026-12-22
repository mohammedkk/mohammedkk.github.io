/* Local technical support catalogue. No account data or question is transmitted by this module. */
(function (root) {
  "use strict";
  const topics = {
    login: {label:"تسجيل الدخول والحساب", steps:["تأكد من الاتصال بالإنترنت ومن كتابة البريد الصحيح، واستخدم طريقة الدخول التي سجلت بها.","إذا نسيت كلمة المرور استخدم استعادة كلمة المرور من صفحة الدخول، ولا تشارك رمز التحقق مع أي شخص.","إذا كان الحساب قيد التوثيق أو صلاحية القسم غير متاحة، راجع حالة حسابك ثم تواصل مع الإدارة."], links:[["صفحة الدخول","/login.html"],["حسابي","/account.html"]]},
    update: {label:"التحديث أو تثبيت التطبيق",steps:["من القائمة افتح «حول التطبيق» وقارن إصدار جهازك بآخر إصدار منشور.","احفظ عملك وأنهِ أي امتحان أولاً، ثم اضغط «تحديث الآن» عندما يتوفر إصدار جديد.","إذا لم تعمل النسخة المثبتة، افتح الموقع في المتصفح مباشرة وراجع تعليمات تثبيت التطبيق."],links:[["تثبيت التطبيق وحالة العمل دون إنترنت","/app.html"]]},
    offline: {label:"الإنترنت أو صفحة لا تعمل",steps:["تحقق من الاتصال وافتح الصفحة مرة أخرى بعد حفظ عملك.","إذا كنت غير متصل، فالملفات المحفوظة محلياً تعمل حسب جاهزية التطبيق، بينما الخدمات التي تحتاج خادماً تتطلب الاتصال.","إن استمر العطل، سجّل اسم الصفحة ورسالة الخطأ ونوع الجهاز. لا تمسح بيانات التطبيق قبل حفظ عملك."],links:[["حالة جاهزية التطبيق","/app.html"],["الصفحة الرئيسية","/"]]},
    lab: {label:"المختبرات والمحاكيات",steps:["اختر المختبر والتجربة الصحيحة من دليل المختبرات وتأكد من قراءة تعليمات التشغيل.","إذا لم تظهر النتيجة، راجع توصيلات الدائرة الافتراضية وإعدادات الأجهزة ووحدات القياس ثم جرّب مثال الدليل.","اذكر اسم المحاكي والتجربة والقيم المستخدمة ورسالة الخطأ إن بقيت المشكلة. لا تستخدم المحاكاة وحدها للتحقق من سلامة دائرة حقيقية."],links:[["دليل المختبرات","/hub/#labs"],["المختبرات الافتراضية","/vlab/"],["الحاسبات","/hub/#calculators"]]},
    access: {label:"الصلاحيات أو الوصول إلى المختبر والامتحان",steps:["تأكد من تسجيل الدخول بالحساب الصحيح ومن حالة التوثيق والدور في حسابك.","راجع المدرّس أو المسؤول عن المجموعة إن كان القسم مقيداً بصلاحية أو رمز، ولا تحاول تجاوزها.","إذا كنت داخل امتحان فعلي، تواصل مع المراقب أولاً ولا تغادر الامتحان أو تحدّث الصفحة قبل تعليماته."],links:[["حسابي","/account.html"],["صفحتي المختبرية","/exam/me.html"]]},
    files: {label:"الملفات والملازم والتنزيل",steps:["افتح الملف من المكتبة أو قسم الملازم الأصلي، وتحقق من الاتصال عند تنزيل ملف جديد.","استخدم تطبيقاً يدعم نوع الملف، مثل قارئ PDF، وتحقق من مساحة التخزين.","إن تعذر التنزيل، ذكر اسم الملف والصفحة ونوع الجهاز في البلاغ."],links:[["المكتبة","/library.html"],["الملازم الأصلية","/#teaching"]]},
    project: {label:"الأفكار وخطة المشروع الهندسي",steps:["حدد تخصصك ومستواك والوقت والميزانية والمعدات أو البرمجيات المتوفرة.","قارن الأفكار الموجودة مع المشكلة التي تريد حلها، ثم حدد هدفاً قابلاً للقياس ونطاقاً واقعياً.","استخدم مولّد الأفكار أو خطة المشروع الجاهزة، ثم راجع المتطلبات وخطوات التنفيذ والاختبار مع المشرف."],links:[["مولّد العناوين والأفكار","/hub/#projects?mode=titles"],["خطط المشاريع","/hub/#projects?mode=plans"],["أفكار الفيديوهات","/hub/#projects?mode=video"]]},
    title: {label:"اختيار عنوان بحث أو مشروع تخرج",steps:["حدد المجال والمشكلة والفجوة والبيانات أو الأجهزة المتاحة.","صغ عنواناً يوضح المنهج والتطبيق دون ادعاء نتائج لم تتحقق، وقارن مع الأدبيات الحديثة.","ولّد عدداً من المقترحات، وتحقق من حداثتها وقابلية تنفيذها واختيار المشرف قبل الاعتماد."],links:[["مولّد العناوين والأفكار","/hub/#projects?mode=titles"],["دليل اختيار العنوان","/writing/#title"],["البحث العلمي","/hub/#research"]]},
    report: {label:"كتابة البحث أو تقرير التجربة",steps:["اختر قالب الكتابة بحسب نوع العمل: تقرير مختبر أو بحث علمي.","رتب الهدف والمنهج والنتائج والمناقشة والمراجع، واستخدم نتائجك الفعلية دون اختلاق بيانات.","راجع توثيق المصادر ووضوح الأشكال واطلب ملاحظات المدرّس أو المشرف."],links:[["كتابة البحث","/writing/#paper"],["تقرير التجربة","/writing/#report"],["مركز البحث العلمي","/hub/#research"]]},
    other: {label:"مشكلة أخرى أو استفسار",steps:["حدد ما تحاول إنجازه والصفحة التي تستخدمها وما يظهر بدلاً من النتيجة المتوقعة.","اذكر الخطوات التي جرّبتها ونوع الجهاز أو المتصفح ورسالة الخطأ إن وجدت.","إذا لم تُحل المشكلة، جهّز وصفاً مختصراً للتواصل مع المطور أو استخدم ChatGPT اختيارياً بعد إزالة البيانات الخاصة."],links:[["البحث في البوابة","/hub/#search"],["التواصل مع المطور","/#contact"]]}
  };
  const hasTopic = key => Object.prototype.hasOwnProperty.call(topics, key);
  const esc = x => String(x ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const supportUrl = topic => "/hub/#assistant?mode=support" + (hasTopic(topic) ? "&topic=" + encodeURIComponent(topic) : "");
  let selected = "other", description = "";
  function configure(topic) { if (hasTopic(topic)) selected = topic; }
  function guide(key) {
    const t = topics[hasTopic(key) ? key : "other"];
    return '<h2>خطوات مقترحة للحل</h2><h3>'+esc(t.label)+'</h3><ol class="support-steps">'+t.steps.map(s=>'<li>'+esc(s)+'</li>').join("")+'</ol><div class="actions">'+t.links.map(([label,url])=>'<a class="btn secondary" href="'+esc(url)+'">'+esc(label)+'</a>').join("")+'</div>';
  }
  function composer(key, text, forAI=false) {
    const t=topics[hasTopic(key)?key:"other"];
    const body=String(text??"").trim().slice(0,800) || "لم أضف وصفاً بعد.";
    const base="القسم: "+t.label+"\nالوصف: "+body;
    return forAI ? "أحتاج مساعدة في بوابة الهندسة الكهربائية (https://mohammedkk.github.io/). اقترح خطوات آمنة لحل المشكلة أو تنفيذ المهمة، واسألني عن التفاصيل الناقصة. لا تفترض الوصول إلى حسابي أو قاعدة بيانات الموقع. لا تطلب كلمات المرور أو مفاتيح الدخول أو بيانات الطلاب.\n"+base : "السلام عليكم،\nأحتاج مساعدة في بوابة الهندسة الكهربائية.\n"+base+"\nيرجى إرشادي إلى الحل. شكراً.";
  }
  function render() {
    return '<div class="support-page"><div class="support-intro card"><div class="support-kicker">المساعد الهندسي / الدعم التقني</div><h1>كيف يمكنني مساعدتك؟</h1><p>اختر نوع المشكلة لتحصل على خطوات إرشادية وروابط داخل البوابة. إذا لم تجد حلاً، يمكنك تجهيز بلاغ للمطور أو استخدام ChatGPT خارج الموقع.</p><div class="actions"><a class="btn secondary" href="/hub/#assistant">العودة إلى المساعد المعرفي</a><a class="btn secondary" href="/hub/#projects?mode=titles">مولّد عناوين المشاريع</a></div></div><div class="support-layout"><section class="card"><h2>صف مشكلتك</h2><form id="support-form" class="stack"><label for="support-topic">نوع المساعدة</label><select id="support-topic" name="topic">'+Object.entries(topics).map(([key,t])=>'<option value="'+key+'"'+(key===selected?' selected':'')+'>'+esc(t.label)+'</option>').join("")+'</select><label for="support-description">التفاصيل (اختياري)</label><textarea id="support-description" name="description" rows="5" maxlength="800" placeholder="اسم الصفحة أو الجهاز، رسالة الخطأ، وما جرّبته…">'+esc(description)+'</textarea><p class="small">لا تكتب كلمة المرور أو رمز التحقق أو بيانات شخصية للطلبة. الوصف يبقى في هذه الصفحة إلى أن تختار نسخه أو فتح صفحة التواصل.</p><button class="btn" type="submit">عرض خطوات المساعدة</button></form></section><section class="card" id="support-guide" aria-live="polite">'+guide(selected)+'</section></div><section class="card support-escalate"><h2>ما زلت بحاجة إلى المساعدة؟</h2><p>انسخ البلاغ، ثم افتح صفحة التواصل الرسمية وأرسله إلى المطور عبر القناة المناسبة. أو استخدام ChatGPT اختيارياً للحصول على شرح إضافي؛ لا يوجد اتصال آلي معه ولا يجري إرسال سؤالك إليه من الموقع.</p><div class="actions"><a class="btn" href="/#contact" target="_blank" rel="noopener noreferrer">التواصل مع المطور ↗</a><button class="btn secondary" type="button" id="support-copy-report">نسخ البلاغ</button><button class="btn secondary" type="button" id="support-copy-ai">نسخ سؤال لـ ChatGPT</button><a class="btn secondary" href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer nofollow">فتح ChatGPT ↗</a></div><label id="support-preview-wrap" hidden>النص الجاهز للنسخ<textarea id="support-preview" rows="5" readonly></textarea></label><p id="support-status" class="small" role="status" aria-live="polite"></p></section></div>';
  }
  function bind(main) {
    const form=main.querySelector("#support-form"); if(!form)return;
    const sel=form.querySelector("#support-topic"), field=form.querySelector("#support-description"), status=main.querySelector("#support-status");
    const read=()=>{selected=hasTopic(sel.value)?sel.value:"other";description=field.value.slice(0,800);};
    field.addEventListener("input",read);
    const show=()=>{read();main.querySelector("#support-guide").innerHTML=guide(selected);};
    sel.addEventListener("change",show);
    form.addEventListener("submit",ev=>{ev.preventDefault();show();main.querySelector("#support-guide").scrollIntoView({block:"nearest",behavior:"auto"});});
    async function copy(forAI) {read();const value=composer(selected,description,forAI), wrap=main.querySelector("#support-preview-wrap"), preview=main.querySelector("#support-preview");wrap.hidden=false;preview.value=value;
      try { await navigator.clipboard.writeText(value);status.textContent=forAI?"تم النسخ. راجع النص قبل لصقه في ChatGPT.":"تم نسخ البلاغ؛ لم يُرسل بعد."; }
      catch { preview.focus();preview.select();status.textContent="تعذّر النسخ التلقائي؛ انسخ النص المحدد يدوياً."; }
    }
    main.querySelector("#support-copy-report").addEventListener("click",()=>copy(false));
    main.querySelector("#support-copy-ai").addEventListener("click",()=>copy(true));
  }
  function projectBanner() {
    return '<section class="support-promo" aria-label="خدمات المساعد الهندسي للمشاريع"><div><div class="support-kicker">المساعد الهندسي • دعم المشاريع</div><h2>محتار باختيار مشروعك؟</h2><p>أساعدك في اختيار فكرة وعنوان مناسبين، وتحديد المتطلبات، ووضع خطة للتنفيذ والاختبار وكتابة التقرير.</p><div class="actions"><a class="btn" href="/hub/#projects?mode=titles">اختر عنواناً وفكرة</a><a class="btn secondary" href="'+esc(supportUrl("project"))+'">اطلب إرشاداً للمشروع</a><a class="btn secondary" href="/writing/#report">كتابة التقرير</a></div></div><div class="support-promo-symbol" aria-hidden="true">⚙</div></section>';
  }
  const api={topics,configure,guide,composer,render,bind,projectBanner,supportUrl};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  if(root)root.HubSupport=api;
})(typeof window!=="undefined"?window:null);
