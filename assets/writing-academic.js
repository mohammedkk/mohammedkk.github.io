/* بوابة الهندسة الكهربائية — دليل النشر والتوثيق والفهرسة.
   Original educational explanations; publisher templates remain at official sources.
   Citation formatting stays local. Optional explicit DOI lookup sends only the entered public DOI to Crossref. */
(function (root) {
"use strict";
const LINKS = {
 ieeeJ:"https://journals.ieeeauthorcenter.ieee.org/create-your-ieee-journal-article/authoring-tools-and-templates/tools-for-ieee-authors/ieee-article-templates/",
 ieeeC:"https://conferences.ieeeauthorcenter.ieee.org/write-your-paper/authoring-tools-and-templates/",
 ieeeR:"https://journals.ieeeauthorcenter.ieee.org/your-role-in-article-production/ieee-editorial-style-manual/",
 aip:"https://pubs.aip.org/pages/author-instructions/",
 aipC:"https://www.overleaf.com/latex/templates/aip-conference-proceedings/fpznwrhxkkpp",
 elsevier:"https://www.elsevier.com/researcher/author/policies-and-guidelines",
 elsevierT:"https://www.elsevier.support/publishing/answer/is-there-a-template-available-for-my-manuscript-file",
 springer:"https://www.springernature.com/gp/authors/campaigns/latex-author-support",
 acm:"https://www.acm.org/binaries/content/assets/publications/taps/acm_layout_submission_template.pdf",
 acmT:"https://www.overleaf.com/latex/templates/association-for-computing-machinery-acm-sig-proceedings-template/bmvfhcdnxfty",
 iop:"https://publishingsupport.iopscience.iop.org/questions/templates-and-guidelines-for-proceedings-papers/",
 asme:"https://www.asme.org/publications-submissions/proceedings/author-guidelines/elements-of-a-paper/author-templates",
 wiley:"https://authors.wiley.com/help/submitting-your-manuscript.html",
 tf:"https://authorservices.taylorandfrancis.com/publishing-your-research/writing-your-paper/formatting-and-templates/",
 mdpi:"https://www.mdpi.com/authors",
 apa:"https://apastyle.apa.org/style-grammar-guidelines/references/examples/",
 harvard:"https://library.leeds.ac.uk/referencing-examples/9/leeds-harvard/11/journal-article",
 chicago:"https://www.chicagomanualofstyle.org/tools_citationguide.html",
 vancouver:"https://www.ncbi.nlm.nih.gov/books/NBK7256/",
 mla:"https://style.mla.org/works-cited/works-cited-a-quick-guide/",
 mlaIn:"https://style.mla.org/in-text-citations-overview/",
 chicago18:"https://uri.libguides.com/cite/chicagoad",
 doajGuide:"https://doaj.org/apply/guide/",
 jcrRank:"https://clarivate.com/academia-government/blog/journal-citation-reports-2024-simplifying-journal-evaluation/",
 pubmedNLM:"https://www.nlm.nih.gov/bsd/difference.html",
 diamond:"https://blog.doaj.org/ar/2024/12/12/diamond-journal-publishing-gems-from-australia/",
 scopus:"https://www.scopus.com/sources",
 citescore:"https://www.elsevier.support/scopus/answer/what-is-citescore",
 scopusCover:"https://supportcontent.elsevier.com/Support%20Hub/Scopus/Scopus_ContentCoverage_Guide_WEB.pdf",
 wos:"https://mjl.clarivate.com/",
 jcr:"https://jcr.clarivate.com/",
 jcrQ:"https://supportcenter.clarivate.com/s/article/Journal-Citation-Reports-Quartile-rankings-and-other-metrics?language=en_US",
 sjr:"https://www.scimagojr.com/",
 doaj:"https://doaj.org/",
 compendex:"https://www.elsevier.com/products/engineering-village/databases",
 pubmed:"https://pubmed.ncbi.nlm.nih.gov/about/",
 scholar:"https://scholar.google.com/",
 crossref:"https://search.crossref.org/",
 crossrefApi:"https://www.crossref.org/documentation/retrieve-metadata/rest-api/",
 doiResolver:"https://doi.org/",
 crossrefD:"https://www.crossref.org/documentation/member-setup/constructing-your-dois/",
 issn:"https://portal.issn.org/",
 orcid:"https://orcid.org/",
 think:"https://thinkchecksubmit.org/journals/",
 cope:"https://publicationethics.org/",
 zotero:"https://www.zotero.org/",
 mendeley:"https://www.mendeley.com/",
 ieeeAccess:"https://ieeeaccess.ieee.org/about/bibliometrics/",
 ijepes:"https://www.sciencedirect.com/journal/international-journal-of-electrical-power-and-energy-systems/publish/guide-for-authors",
 sciencedirect:"https://www.sciencedirect.com/",
 xplore:"https://ieeexplore.ieee.org/",
 springerLink:"https://link.springer.com/",
 wileyOnline:"https://onlinelibrary.wiley.com/",
 tfOnline:"https://www.tandfonline.com/",
 aipPub:"https://pubs.aip.org/",
 iopScience:"https://iopscience.iop.org/",
 acmDL:"https://dl.acm.org/",
 asmeDL:"https://asmedigitalcollection.asme.org/",
 mdpiJ:"https://www.mdpi.com/about/journals",
 sage:"https://journals.sagepub.com/",
 nature:"https://www.nature.com/nature/for-authors",
 oxford:"https://academic.oup.com/journals",
 cambridge:"https://www.cambridge.org/core/",
 emerald:"https://www.emerald.com/",
 iet:"https://ietresearch.onlinelibrary.wiley.com/"
};
const esc = str => String(str ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const link = (key,label) => '<a class="wa-link" href="'+esc(LINKS[key])+'" target="_blank" rel="noopener noreferrer">'+esc(label)+'</a>';
const source = (keys) => '<p class="wa-sources"><b>المصدر الرسمي / التحقق:</b> '+keys.map(([k,l])=>link(k,l)).join(" · ")+"</p>";
const wrap = html => '<div class="wg wa" dir="rtl">'+html+'</div>';
const table = (head, rows) => '<div class="wa-table" tabindex="0" role="region" aria-label="جدول المقارنة"><table><thead><tr>'+head.map(x=>'<th scope="col">'+x+'</th>').join("")+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(x=>'<td>'+x+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
const lesson = (title,body) => '<details class="wa-detail"><summary>'+title+'</summary><div class="wa-detail-body">'+body+'</div></details>';
const note = (body) => '<div class="box tip">'+body+'</div>';
const formats = [
 {id:"ieee",name:"IEEE",field:"الكهرباء والإلكترونيك والحاسوب",type:"مجلة أو مؤتمر",layout:"غالباً عمودان في قالب المؤتمر؛ قالب المجلة ونسخة التحكيم قد يختلفان.",structure:"Title · Authors · Abstract · Index Terms · Introduction · Method · Results · Conclusion · References",refs:"أرقام بين أقواس مربعة [1] حسب أول ظهور غالباً.",check:"حد الصفحات، نوع الورقة (Conference / Journal / Letter)، حجم A4 أو US Letter، إخفاء أسماء المؤلفين عند التحكيم المزدوج.",links:[["ieeeC","IEEE Conference — Word / LaTeX"],["ieeeJ","IEEE Journal — اختيار قالب المجلة"],["ieeeR","دليل التنسيق والمراجع"]]},
 {id:"aip",name:"AIP Publishing / AIP Conference Proceedings",field:"الفيزياء والهندسة التطبيقية",type:"مجلات ووقائع مؤتمرات",layout:"قالب Proceedings مستقل عن قوالب مجلات AIP؛ المقاسات، الأعمدة، وتنسيق PDF وفق تعليمات المؤتمر.",structure:"Title · Authors and affiliations · Abstract · Introduction · Methods · Results and discussion · Conclusion · References",refs:"يتبع نمط المراجع المطلوب في قالب AIP المحدد؛ لا تفترض أن IEEE صالح له.",check:"اختر قالب AIP Conference Proceedings وليس قالب مجلة AIP؛ راجع متطلبات المؤلفين وملف PDF والرسومات.",links:[["aipC","قالب AIP Conference Proceedings الرسمي المُعدّ من الناشر على Overleaf"],["aip","تعليمات مؤلفي مجلات AIP (Word / LaTeX)"]]},
 {id:"elsevier",name:"Elsevier",field:"الطاقة والسيطرة والذكاء الاصطناعي والتخصصات العلمية",type:"مجلات",layout:"تختلف متطلبات الإرسال باختلاف المجلة. قد تقبل بعض المجلات تنسيقاً مرناً في البداية ثم تطلب ملفات قابلة للتحرير.",structure:"Title · Abstract · Keywords · Introduction · Materials and Methods · Results · Discussion · Conclusion · Declarations · References",refs:"قد يكون رقمياً أو مؤلف–سنة وفق Guide for Authors.",check:"افتح صفحة المجلة نفسها؛ تحقق من قالبها، صيغة الملف، Highlights أو Graphical Abstract إن طلبت، والإفصاحات.",links:[["elsevier","دليل المؤلفين"],["elsevierT","اختيار القالب المطلوب للمجلة"]]},
 {id:"springer",name:"Springer Nature",field:"الهندسة والعلوم والحوسبة",type:"مجلات وكتب ووقائع",layout:"قالب LaTeX عام قابل للتخصيص حسب المجلة؛ LNCS مثلاً له تعليمات مستقلة للوقائع.",structure:"Title · Authors · Abstract · Keywords · Introduction · Methods · Results · Discussion · Declarations · References",refs:"نمط رقمي أو مؤلف–سنة حسب المجلة أو السلسلة.",check:"اختر المجلة أو سلسلة الوقائع أولاً؛ لا تستخدم قالب Springer العام عندما يطلب المؤتمر قالباً خاصاً.",links:[["springer","القالب ودعم LaTeX للمؤلفين"],["springerLink","ابحث عن تعليمات المجلة"]]},
 {id:"acm",name:"ACM",field:"علوم الحاسوب والذكاء الاصطناعي والشبكات",type:"مجلات ومؤتمرات",layout:"قالب إرسال للتحكيم وقوالب إنتاج نهائي؛ قد تختلف الأعمدة بين المرحلتين.",structure:"Title · Abstract · CCS Concepts · Keywords · Introduction · Method · Evaluation · Discussion · References",refs:"نمط ACM المطلوب؛ بعض السلاسل تستخدم رقماً وبعضها مؤلف–سنة.",check:"تأكد من نوع القالب ومرحلة الإرسال، ومتطلبات CCS Concepts والوصولية عند طلبها.",links:[["acm","قالب الإرسال ACM (PDF للإرشاد)"],["acmT","قالب ACM للمؤتمرات (LaTeX)"]]},
 {id:"iop",name:"IOP Publishing",field:"الفيزياء والهندسة والمواد",type:"مجلات ووقائع مؤتمرات",layout:"لـ IOP Conference Series قوالب Word وLaTeX، ثم PDF مطابق لتعليمات الوقائع.",structure:"Title · Authors · Abstract · Introduction · Method · Results and discussion · Conclusion · References",refs:"اتبع نمط السلسلة أو المجلة.",check:"تأكد من اكتمال نسخة PDF النهائية، قابلية قراءة المعادلات والرموز، وعدم تجاوز حدود المؤتمر.",links:[["iop","قوالب وإرشادات IOP Conference Series"]]},
 {id:"asme",name:"ASME",field:"الميكانيك والطاقة والموائع والحراريات",type:"مجلات ومؤتمرات",layout:"قوالب مؤتمر Word وLaTeX ومواصفات صفحات؛ للمجلات تعليماتها الخاصة.",structure:"Title · Abstract · Introduction · Nomenclature (when required) · Methods · Results · Conclusion · References",refs:"نمط المراجع المحدد لـ ASME حسب نوع المنشور.",check:"الوحدات، قائمة الرموز، القيم الهندسية، وجودة وأحجام الأشكال.",links:[["asme","قوالب مؤتمرات ASME (Word / LaTeX)"]]},
 {id:"wiley",name:"Wiley",field:"العلوم والهندسة والطاقة",type:"مجلات وكتب",layout:"متطلبات المجلة هي المرجع؛ بعض المجلات تسمح بإرسال أولي مرن.",structure:"Abstract · Keywords · Introduction · Methods · Results · Discussion · Statements · References",refs:"يتغير حسب المجلة.",check:"تحقق من نوع المقال، بيانات التمويل وتضارب المصالح وتوفر البيانات.",links:[["wiley","خدمات المؤلفين"],["wileyOnline","دليل المجلات"]]},
 {id:"tf",name:"Taylor & Francis / Routledge",field:"الهندسة التطبيقية والعلوم والإدارة",type:"مجلات وكتب",layout:"قوالب وتوجيهات للصفحة؛ التفاصيل تختلف من مجلة لأخرى.",structure:"Abstract · Keywords · Introduction · Method · Findings · Discussion · Conclusion · References",refs:"اتبع Instructions for Authors.",check:"طول الملخص، نوع المقال، التحكيم وإخفاء البيانات التعريفية عند الطلب.",links:[["tf","التنسيق والقوالب القابلة للتنزيل"],["tfOnline","البحث عن المجلة"]]},
 {id:"mdpi",name:"MDPI",field:"الطاقة والإلكترونيك والحساسات والعلوم",type:"مجلات وصول مفتوح",layout:"قالب Word أو LaTeX حسب تعليمات المجلة والإصدار.",structure:"Abstract · Keywords · Introduction · Materials and Methods · Results · Discussion · Conclusions · Statements · References",refs:"غالباً ترقيم، لكن تحقّق من المجلة.",check:"تحقق من رسوم APC، سياسة المجلة وإفصاحات المؤلفين والبيانات والتمويل.",links:[["mdpi","تعليمات المؤلفين والقوالب"],["mdpiJ","دليل المجلات"]]}
];
const formatCard = f => lesson('<span dir="ltr">'+esc(f.name)+'</span> <span class="wa-meta">'+esc(f.type)+'</span>',
 '<dl class="wa-dl"><div><dt>التخصص</dt><dd>'+esc(f.field)+'</dd></div><div><dt>تنسيق الصفحة</dt><dd>'+esc(f.layout)+'</dd></div><div><dt>توثيق المصادر</dt><dd>'+esc(f.refs)+'</dd></div><div><dt>قبل الإرسال</dt><dd>'+esc(f.check)+'</dd></div></dl><h4>هيكل شائع للتعلّم (وليس قالباً إلزامياً)</h4><p class="wa-example" dir="ltr">'+esc(f.structure)+'</p><div class="wa-actions">'+f.links.map(([k,l])=>link(k,l)).join("")+'</div>');
const formatSection = wrap(
 '<h2>القوالب العالمية لكتابة البحث <span class="wa-en">Manuscript templates</span></h2><p>القالب يحدد شكل البحث: حجم الورقة والهوامش والخط والأعمدة والعناوين والأشكال والجداول. ليس هو المستوعب ولا يحدد جودة البحث وحده. لا توجد صيغة واحدة إلزامية لكل المجلات.</p>'+
 note('<b>ابدأ من المجلة أو المؤتمر المستهدف.</b> قالب IEEE للأبحاث المؤتمرية ليس بالضرورة قالب IEEE Transactions، وقالب AIP Conference Proceedings ليس قالب Elsevier. التنسيق المعتمد هو آخر تعليمات الجهة التي ستستلم البحث. الروابط أدناه تقود إلى القوالب الأصلية التي يوفرها أصحابها؛ لا نعيد رفع نسخ قديمة أو غير مرخّصة.')+
 '<h3>قارن قبل تنزيل القالب</h3>'+table(["العائلة","نوع المنشور","مجال الاستخدام"],formats.map(f=>['<a href="#formats" data-wa-format="'+f.id+'" dir="ltr">'+esc(f.name)+'</a>',esc(f.type),esc(f.field)]))+
 '<h3>القوالب وتفاصيل كل عائلة</h3><div id="wa-format-list">'+formats.map(f=>'<div id="wa-format-'+f.id+'">'+formatCard(f)+'</div>').join("")+'</div>'+
 '<h3>كيف تبدأ بملف Word أو LaTeX؟</h3><ol><li>حدد المجلة بالاسم وISSN أو المؤتمر والسلسلة التي ستنشر وقائعه.</li><li>افتح Author Guidelines أو Guide for Authors واختَر نوع المقال: Original Research أو Review أو Conference Paper.</li><li>إذا طلبت الجهة قالباً محدداً، نزّل Word أو LaTeX من موقعها واحتفظ بالأصل. بعض المجلات تقبل الإرسال المرن؛ لا تفترض أن القالب إلزامي في كل مرحلة.</li><li>اكتب المحتوى العلمي أولاً وفق IMRaD، ثم طبّق أساليب عناوين القالب ومعادلاته وترقيم أشكاله وجداوله.</li><li>راجع شروط التحكيم (anonymous manuscript إن طُلب) والملفات المرافقة. اختبر PDF النهائي، وراجع النص والتطابق قبل الإرسال.</li></ol>'+
 '<h3>هيكل عمل عام قابل للنسخ</h3><p>هذا نموذج تحضيري من البوابة وليس قالب ناشر رسمياً. استعمله لتجميع محتوى البحث ثم انقله إلى القالب الرسمي.</p><div class="tool"><textarea id="wa-outline" rows="10" dir="ltr" readonly>Title\nAuthors and affiliations\nAbstract (problem, objective, method, key results, conclusion)\nKeywords\n1. Introduction and literature gap\n2. Materials and methods / System model\n3. Results and validation\n4. Discussion and limitations\n5. Conclusion and future work\nAcknowledgments; funding; conflicts; data availability (as required)\nReferences</textarea><div class="wa-actions"><button type="button" class="tbtn" id="wa-outline-copy">نسخ الهيكل</button><button type="button" class="tbtn" id="wa-outline-download">تنزيل هيكل TXT</button><span id="wa-outline-status" role="status"></span></div></div>'+
 '<div class="box good"><b>مهم للباحث:</b> القالب الصحيح يقلل خطر الرفض الشكلي، لكنه لا يعوض ضعف المنهج، أو غياب المقارنة، أو النتائج غير المثبتة. '+ '<a href="#paper" data-wg-go="paper">ارجع إلى درس كتابة البحث العلمي</a>.</div>');
const styles = [
 {id:"ieee",n:"IEEE",in:"[1]",kind:"رقمي، بحسب أول ظهور",area:"الهندسة والحوسبة",guide:"ieeeR"},
 {id:"apa",n:"APA (7th)",in:"(Ali & Hassan, 2025)",kind:"المؤلف والسنة؛ ترتيب هجائي",area:"التربية وعلم النفس والعلوم الاجتماعية",guide:"apa"},
 {id:"vancouver",n:"Vancouver / NLM",in:"(1) أو ¹ وفق المجلة",kind:"رقمي، بحسب أول ظهور",area:"الطب والعلوم الصحية",guide:"vancouver"},
 {id:"harvard",n:"Harvard (Leeds example)",in:"(Ali and Hassan, 2025)",kind:"المؤلف والسنة؛ ترتيب هجائي",area:"متعدد (له نسخ مؤسسية مختلفة)",guide:"harvard"},
 {id:"chicago",n:"Chicago (18th, Author–Date)",in:"(Ali and Hassan 2025)",kind:"المؤلف والسنة؛ ترتيب هجائي",area:"العلوم والعلوم الاجتماعية؛ له أيضاً Notes & Bibliography",guide:"chicago"},
 {id:"mla",n:"MLA (9th)",in:"(Ali and Hassan 15)",kind:"المؤلف ورقم الصفحة",area:"الآداب والإنسانيات",guide:"mla"}
];
// Educational two-author article examples: fields entered separately; output plain text intentionally.
// No fabricated DOI. No sent/stored user input.
const demo = {family:"Ali",initial:"Ahmad",family2:"Hassan",initial2:"Mariam",year:"2025",title:"Evaluation of PID controllers",journal:"Example Engineering Journal",volume:"12",issue:"2",pages:"12–20",doi:"",locator:"15",number:"1",accessed:"",url:""};
const clean = s => String(s??"").trim().replace(/\s+/g," ").slice(0,300);
const initials = s => clean(s).split(/[\s.]+/).filter(Boolean).map(x=>Array.from(x).find(c=>/\p{L}/u.test(c))?.toUpperCase()||"").filter(Boolean);
const initialsText = s => initials(s).map(c=>c+".").join(" ");
const titleCase = s => s.split(" ").map((w,i,a)=>i===0||i===a.length-1||!/^(a|an|and|as|at|but|by|for|in|of|on|or|the|to|via|with)$/i.test(w)?w.replace(/^\p{L}/u,c=>c.toUpperCase()):w.toLowerCase()).join(" ");
function cite(style,input){
 const d=Object.fromEntries(Object.keys(demo).map(k=>[k,clean(input[k])]));
 if(!d.family||!initials(d.initial).length||!d.title||!d.journal||!/^[1-9]\d{3}$/.test(d.year))throw Error("أدخل اسم المؤلف الأول واسمه المنشور والسنة والعنوان واسم المجلة.");
 if((d.family2&&!initials(d.initial2).length)||(!d.family2&&d.initial2))throw Error("أدخل اسم المؤلف الثاني واسمه المنشور معاً، أو اتركهما فارغين.");
 for(const k of ["volume","issue"])if(d[k]&&!/^[\w\p{L}\d .–—-]{1,30}$/u.test(d[k]))throw Error("راجع المجلد والعدد.");
 if(d.pages&&!/^\d{1,8}(?:\s*[-–—]\s*\d{1,8})?$/.test(d.pages))throw Error("أدخل رقم صفحة أو نطاق صفحات رقمي.");
 const pageNumbers=d.pages?d.pages.split(/\s*[-–—]\s*/).map(Number):[];
 if(pageNumbers.some(x=>x<1)||(pageNumbers.length===2&&pageNumbers[0]>pageNumbers[1]))throw Error("راجع ترتيب صفحات المقال.");
 if(d.locator&&(!/^\d{1,8}$/.test(d.locator)||Number(d.locator)<1))throw Error("أدخل رقم الصفحة المستشهد بها أو اتركه فارغاً.");
 if(d.locator&&pageNumbers.length&&(Number(d.locator)<pageNumbers[0]||Number(d.locator)>pageNumbers[pageNumbers.length-1]))throw Error("الصفحة المستشهد بها خارج نطاق صفحات المقال.");
 if(d.number&&!/^[1-9]\d{0,7}$/.test(d.number))throw Error("رقم المرجع يجب أن يكون عدداً صحيحاً موجباً.");
 const num=d.number||"1",n1=initialsText(d.initial),n2=initialsText(d.initial2),two=!!d.family2;
 const doi=d.doi.replace(/^https?:\/\/(?:dx\.)?doi\.org\//i,"").replace(/^doi:\s*/i,"");
 if(doi&&(!/^10\.\d{4,9}\/[^\s<>]+$/i.test(doi)||doi.length>200))throw Error("أدخل DOI صحيح الصيغة أو اتركه فارغاً.");
 let url=d.url;
 if(url){try{const parsed=new URL(url);if(!["http:","https:"].includes(parsed.protocol)||parsed.username||parsed.password)throw Error();}catch{throw Error("أدخل رابطاً صحيحاً للمقال (HTTP أو HTTPS).");}}
 const doiUrl=doi?"https://doi.org/"+doi:"",online=doiUrl||url;
 let access="";
 if(d.accessed){const date=new Date(d.accessed+"T00:00:00Z");if(!/^\d{4}-\d{2}-\d{2}$/.test(d.accessed)||Number.isNaN(date.getTime())||date.toISOString().slice(0,10)!==d.accessed)throw Error("اكتب تاريخ اطلاع صحيحاً بصيغة YYYY-MM-DD.");access=new Intl.DateTimeFormat("en-GB",{day:"numeric",month:"long",year:"numeric",timeZone:"UTC"}).format(date);}
 const pg=pageNumbers.join("–"),np=pg?(pageNumbers.length===2?"pp. ":"p. ")+pg:"";
 const vi=d.volume?(d.volume+(d.issue?"("+d.issue+")":"")):(d.issue?"("+d.issue+")":"");
 const vComma=d.volume?", vol. "+d.volume:"",iComma=d.issue?", no. "+d.issue:"",pComma=np?", "+np:"";
 const authorShort=d.family+(two?" and "+d.family2:"");
 const fullName=x=>x.replace(/\.+$/,"");
 const prettyTitle=titleCase(d.title.replace(/[.]+$/,"")),plainTitle=d.title.replace(/[.]+$/,"");
 let inline,ref;
 switch(style){
 case "ieee":inline="["+num+"]";ref=inline+" "+n1+" "+d.family+(two?" and "+n2+" "+d.family2:"")+', “'+plainTitle+',” '+d.journal+vComma+iComma+pComma+", "+d.year+(doi?", doi: "+doi:"")+".";break;
 case "apa":inline="("+d.family+(two?" & "+d.family2:"")+", "+d.year+(d.locator?", p. "+d.locator:"")+")";ref=d.family+", "+n1+(two?", & "+d.family2+", "+n2:"")+" ("+d.year+"). "+plainTitle+". "+d.journal+(vi?", "+vi:"")+(pg?", "+pg:"")+"."+(doiUrl?" "+doiUrl:"");break;
 case "vancouver":inline="("+num+")";ref=d.family+" "+initials(d.initial).join("")+(two?", "+d.family2+" "+initials(d.initial2).join(""):"")+". "+plainTitle+". "+d.journal+". "+d.year+(vi?";"+vi:"")+(pg?":"+pg:"")+"."+(doi?" doi: "+doi+".":"");break;
 case "harvard":
  if((online&&!access)||(!online&&access))throw Error("Leeds Harvard للمقال الإلكتروني يحتاج DOI أو رابطاً وتاريخ الاطلاع معاً.");
  inline="("+authorShort+", "+d.year+(d.locator?", p."+d.locator:"")+")";ref=d.family+", "+n1+(two?" and "+d.family2+", "+n2:"")+" "+d.year+". "+plainTitle+". "+d.journal+". "+(online?"[Online]. ":"")+(vi?vi:"")+(np?(vi?", ":"")+np.replace(". ","."):"")+"."+(online?" [Accessed "+access+"]. Available from: "+online:"");break;
 case "chicago":inline="("+authorShort+" "+d.year+(d.locator?", "+d.locator:"")+")";ref=d.family+", "+fullName(d.initial)+(two?", and "+d.initial2+" "+d.family2:"")+". "+d.year+'. “'+prettyTitle+'.” '+d.journal+(d.volume?" "+d.volume:"")+(d.issue?" ("+d.issue+")":"")+(pg?": "+pg:"")+"."+(online?" "+online+".":"");break;
 case "mla":inline="("+authorShort+(d.locator?" "+d.locator:"")+")";ref=d.family+", "+fullName(d.initial)+(two?", and "+d.initial2+" "+d.family2:"")+'. “'+prettyTitle+'.” '+d.journal+vComma+iComma+", "+d.year+pComma+(online?", "+online:"")+".";break;
 default:throw Error("نظام توثيق غير معروف.");
 }
 return {inline,ref};
}
const styleOptions=styles.map(s=>'<option value="'+s.id+'">'+esc(s.n)+'</option>').join("");
// DOI syntax alone does not establish registration or citation accuracy.
function normalizeLookupDoi(value){
 let doi=String(value??"").trim();
 if(/^https?:\/\//i.test(doi)){
  let url;
  try{url=new URL(doi);}catch{}
  if(!url||!["doi.org","dx.doi.org"].includes(url.hostname)||url.username||url.password||url.port||url.search||url.hash)throw Error("أدخل DOI أو رابط doi.org فقط، من دون إضافات.");
  try{doi=decodeURIComponent(url.pathname.slice(1));}catch{throw Error("رابط DOI غير صالح.");}
 }else doi=doi.replace(/^doi:\s*/i,"");
 if(!/^10\.\d{4,9}\/[^\s<>"\\\x00-\x1F\x7F]+$/iu.test(doi)||doi.length>200||doi.split("/").some(s=>s==="."||s===".."))throw Error("أدخل DOI صحيح الصيغة (مثلاً 10.1234/example).");
 try{encodeURIComponent(doi);}catch{throw Error("معرّف DOI غير صالح.");}
 return doi;
}
const encodeDoi=doi=>doi.split("/").map(encodeURIComponent).join("/");
function crossrefMetadata(message,requested){
 if(!message||typeof message.DOI!=="string"||message.DOI.toLowerCase()!==requested.toLowerCase())throw Error("لم يتضمن الرد سجلاً مطابقاً للمعرّف المطلوب.");
 const str=v=>typeof v==="string"?v.trim().slice(0,2000):"";
 const first=v=>Array.isArray(v)?str(v[0]):"";
 const year=v=>{const y=v?.["date-parts"]?.[0]?.[0];return Number.isInteger(y)&&y>0&&y<10000?String(y):"";};
 const authors=Array.isArray(message.author)?message.author.map(x=>str(x?.name)||[str(x?.given),str(x?.family)].filter(Boolean).join(" ")).filter(Boolean):[];
 return {doi:message.DOI,title:first(message.title),authors:authors.slice(0,30),moreAuthors:Math.max(0,authors.length-30),journal:first(message["container-title"]),publisher:str(message.publisher),year:year(message.published)||year(message.issued)||year(message["published-print"])||year(message["published-online"]),type:str(message.type)};
}
async function lookupDoi(value,fetcher=root.fetch?.bind(root),timeoutMs=10000){
 const doi=normalizeLookupDoi(value);
 if(typeof fetcher!=="function")throw Error("الاتصال غير متاح في هذا المتصفح.");
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),timeoutMs);
 try{
  const res=await fetcher("https://api.crossref.org/works/"+encodeDoi(doi),{method:"GET",credentials:"omit",referrerPolicy:"no-referrer",redirect:"error",cache:"no-store",signal:controller.signal,headers:{Accept:"application/json"}});
  if(res.status===404)return {kind:"notfound",doi};
  if(res.status===429)return {kind:"limited",doi};
  if(!res.ok)return {kind:"unavailable",doi};
  const payload=await res.json();
  return {kind:"found",doi,metadata:crossrefMetadata(payload.message,doi)};
 }catch(e){return {kind:controller.signal.aborted?"timeout":"unavailable",doi};}
 finally{clearTimeout(timer);}
}
const fields = [["family","اسم العائلة للمؤلف الأول","Ali"],["initial","الاسم الأول ووسطه كما نُشر","Ahmad"],["family2","اسم عائلة المؤلف الثاني (اختياري)","Hassan"],["initial2","الاسم الأول ووسطه للمؤلف الثاني","Mariam"],["year","سنة النشر","2025"],["title","عنوان المقال (كما نُشر)","Evaluation of PID controllers"],["journal","اسم المجلة الكامل أو الاختصار المعياري للنمط","Example Engineering Journal"],["volume","المجلد Volume","12"],["issue","العدد Issue","2"],["pages","نطاق صفحات المقال (إن وجد)","12–20"],["locator","الصفحة المستشهد بها تحديداً (اختياري)","15"],["number","رقم المرجع في النظام الرقمي (إن لم يكن الأول)","1"],["doi","DOI (إن وجد)","10.xxxx/…"],["url","رابط المقال الإلكتروني (عند غياب DOI)","https://..."],["accessed","تاريخ الاطلاع (Leeds Harvard للمصدر الإلكتروني)","2026-12-23"]];
const formatExample=styles.map(s=>{let c=cite(s.id,demo);return [esc(s.n),'<span dir="ltr">'+esc(c.inline)+'</span>','<span dir="ltr" class="wa-ref">'+esc(c.ref)+'</span>',link(s.guide,"الدليل")]});
const refsSection=wrap('<h2>كيفية كتابة المصادر والمراجع <span class="wa-en">Citation &amp; references</span></h2><p>التوثيق داخل النص يبين من أين جاءت الفكرة أو البيانات، وقائمة المراجع في النهاية تعطي البيانات الكافية للوصول إلى المصدر. تحتاج لكل فكرة منقولة توثيقاً حتى لو أعدت صياغتها بكلماتك.</p>'+
 '<div class="wa-grid"><div class="box"><h3>النظام الرقمي</h3><p>ضع رقماً عند أول ظهور للمصدر؛ أعد الرقم نفسه عند الاستشهاد بالمصدر ذاته. رتّب القائمة بالأرقام (IEEE أو Vancouver).</p><div class="wa-example" dir="ltr">The controller was evaluated in [1].</div></div><div class="box"><h3>المؤلف والسنة</h3><p>اذكر اسم العائلة وسنة النشر، ورتّب القائمة هجائياً. أمثلة: APA، Harvard وChicago Author–Date.</p><div class="wa-example" dir="ltr">The controller was evaluated (Ali &amp; Hassan, 2025).</div></div></div>'+
 '<h3>الأنماط الأكثر شيوعاً</h3>'+table(["النمط","داخل النص","ترتيب القائمة","تخصص شائع"],styles.map(s=>[link(s.guide,s.n),'<span dir="ltr">'+esc(s.in)+'</span>',esc(s.kind),esc(s.area)]))+
 note('ليس Harvard نظاماً واحداً موحداً عالمياً؛ توجد نسخ مختلفة. وChicago له نظام الحواشي والببليوغرافيا أيضاً. توجد أيضاً أنماط خاصة مثل AIP وACS وAMA، وتحدد الجهة طريقة الأرقام أو المؤلف والسنة. لا تخلط الأنماط في البحث نفسه، واتبع دليل المجلة أولاً.')+
 '<h3>نفس المقال بست طرق للتوثيق</h3><p class="wa-muted">الأسماء والعنوان والمجلة أدناه مثال افتراضي للتعلّم وليست ورقة منشورة. المثال لمقال مطبوع صفحاته 12–20، والاستشهاد المحدد بالصفحة 15. لا DOI وهمي؛ يُراجع الخط المائل واختصارات المجلات وفق الدليل الرسمي.</p>'+table(["النمط","داخل النص","قائمة المراجع (نموذج نصي)","المرجع"],formatExample)+
 '<h3>ما البيانات التي تجمعها لكل نوع مصدر؟</h3>'+table(["نوع المصدر","البيانات الأساسية","مثال بنية مرجع (IEEE للتعلّم)"],[
 ["بحث مجلة","المؤلفون، العنوان، المجلة، السنة، المجلد، العدد، الصفحات/رقم المقال، DOI عند توفره.",'<span dir="ltr">[1] A. Author, “Article title,” Journal, vol. X, no. Y, pp. X–Y, Year, doi: …</span>'],
 ["بحث مؤتمر","المؤلفون، عنوان البحث، اسم المؤتمر/الوقائع، المكان عند الحاجة، السنة، الصفحات، DOI.",'<span dir="ltr">[2] A. Author, “Paper title,” in Proc. Conference Name, Year, pp. X–Y.</span>'],
 ["كتاب","المؤلف، عنوان الكتاب، الطبعة، الناشر، سنة النشر، المدينة إن طلب النمط.",'<span dir="ltr">[3] A. Author, Book Title, 2nd ed. Publisher, Year.</span>'],
 ["رسالة أو أطروحة","الباحث، العنوان، نوع الدرجة، القسم/الجامعة، البلد عند الحاجة، السنة، الرابط إن وجد.",'<span dir="ltr">[4] A. Author, “Thesis title,” M.S. thesis, Dept., Univ., Year.</span>'],
 ["مواصفة قياسية","اسم ورقم المواصفة، الجهة المصدرة، السنة أو الإصدار.",'<span dir="ltr">[5] Standard Title, Standard No., Year.</span>'],
 ["صفحة رسمية أو تقرير","المؤلف أو المؤسسة، العنوان، التاريخ، الرابط، تاريخ الاطلاع عند الحاجة.",'<span dir="ltr">[6] Organization, “Page title,” Year. [Online]. Available: URL. [Accessed: date].</span>']
 ])+
 '<div class="tool"><h3 style="margin-top:0">أداة تدريب: تنسيق مقال مجلة</h3><p>أدخل البيانات الأصلية للمقال. التنسيق محلي ولا يحفظ البيانات أو يرسلها. التحقق الاختياري أدناه يرسل فقط معرّف DOI الذي تختاره إلى Crossref. تدعم مقالاً بمؤلف واحد أو اثنين وصفحات رقمية، ورقم المرجع حسب أول ظهور والصفحة المستشهد بها مستقلة عن مدى صفحات المقال. في MLA وChicago أدخل الاسم كما نُشر، وفي Leeds Harvard أدخل رابطاً أو DOI مع تاريخ الاطلاع إذا قرأت المقال إلكترونياً. التنسيق وحده لا يثبت صحة البيانات. لا تنتج الأداة الخط المائل أو تعالج أرقام المقالات والحالات المعقدة؛ استخدم الدليل الرسمي أو مدير المراجع.</p><label for="wa-style">نظام التوثيق</label><select id="wa-style">'+styleOptions+'</select><div class="wa-grid wa-fields">'+fields.map(([k,l,p])=>'<div><label for="wa-r-'+k+'">'+esc(l)+'</label><input id="wa-r-'+k+'" dir="ltr" maxlength="300" placeholder="'+esc(p)+'"></div>').join("")+'</div><div class="wa-actions"><button class="tbtn" type="button" id="wa-demo">تعبئة المثال التعليمي</button><button class="tbtn" type="button" id="wa-make">تنسيق المرجع</button><button class="tbtn" type="button" id="wa-ref-copy" disabled>نسخ المرجع</button></div><div id="wa-ref-status" role="status"></div><label for="wa-intext">داخل النص</label><input id="wa-intext" dir="ltr" readonly><label for="wa-ref-text">قائمة المراجع</label><textarea id="wa-ref-text" dir="ltr" rows="4" readonly></textarea><div class="box" style="margin-top:16px"><h3>التحقق من DOI عبر Crossref</h3><p>أدخل المعرّف في خانة DOI أعلاه، ثم اضغط التحقق. يرسل المتصفح المعرّف العام فقط إلى Crossref (قد تسجّل الخدمة عنوان IP المعتاد للاتصال)؛ لا ترسل أسماء الطلبة أو البريد أو المسودات. لا حفظ ولا إرسال تلقائي من هذه الأداة.</p><div class="wa-actions"><button class="tbtn" type="button" id="wa-doi-verify">تحقق من DOI</button><a id="wa-doi-open" hidden target="_blank" rel="noopener noreferrer">افتح صفحة المعرّف الرسمية</a></div><div id="wa-doi-status" role="status" aria-live="polite"></div><pre id="wa-doi-details" hidden dir="auto" style="white-space:pre-wrap;overflow-wrap:anywhere;font:inherit"></pre><p class="wa-muted">قارن البيانات أدناه مع المقال الأصلي قبل اعتماد المرجع؛ قد تكون البيانات ناقصة. وجود DOI لا يعني أن البحث مفهرس أو محكّم. إذا تعذّر الاتصال، جرّب '+link("crossref","بحث Crossref اليدوي")+' أو '+link("doiResolver","DOI.org")+'.</p>'+source([["crossrefApi","توثيق Crossref REST API"]])+'</div></div>'+
 '<h3>تدقيق المصادر قبل تسليم البحث</h3><ul><li>طابق كل مرجع مع الاستشهاد داخل النص؛ لا تدرج مصدراً لم تقرأه ولم تستعمله.</li><li>تحقق من صحة عنوان المقال والمؤلفين والسنة والمجلة/المؤتمر والـ DOI (لا تخترعه).</li><li>استخرج البيانات من صفحة الناشر الأصلية أو '+link("crossref","Crossref")+'؛ وجود DOI ليس دليلاً على الفهرسة أو جودة التحكيم.</li><li>استخدم '+link("zotero","Zotero")+' أو '+link("mendeley","Mendeley")+' مع نمط المجلة، ثم راجع النتائج يدوياً.</li><li>لا تعتمد على الذكاء الاصطناعي لاختلاق المراجع أو ضمان صحتها؛ افتح المصدر وتحقق بنفسك.</li></ul>'+source([["ieeeR","IEEE Reference Guide"],["apa","APA Reference Examples"],["vancouver","NLM Citing Medicine"],["harvard","Leeds Harvard"],["chicago","Chicago"],["chicago18","Chicago 18 — دليل جامعي"],["mla","MLA"],["mlaIn","MLA — داخل النص"]]));
const quartileRows=[
 ["Q1","أعلى ربع تقريباً","75–99","1–25 من 100"],
 ["Q2","الربع الثاني","50–74","26–50 من 100"],
 ["Q3","الربع الثالث","25–49","51–75 من 100"],
 ["Q4","الربع الرابع","0–24","76–100 من 100"]
];
function approximateQuartile(rank,total){
 const r=Number(rank),n=Number(total);
 if(!Number.isInteger(r)||!Number.isInteger(n)||r<1||n<1||r>n) throw Error("أدخل ترتيباً صحيحاً بين 1 وعدد المجلات.");
 return "Q"+Math.ceil(4*r/n);
}
const scopusLesson = '<h3>ما هو Scopus؟</h3><p>قاعدة بيانات للفهرسة والاستشهادات تديرها Elsevier. تجمع سجلات المجلات وسلاسل الكتب ووقائع المؤتمرات وغيرها من مصادر ناشرين مختلفين. ليست مجلة ولا دار نشر، ولا تعني الفهرسة أن كل بحث متاح مجاناً. قد تكون مجلة مدرجة في Scopus وغير مدرجة في Web of Science أو العكس.</p>'+
 '<h3>كيف أقرأ صفحة المصدر؟</h3>'+table(["المعلومة","معناها للباحث"],[
 ["Source title / ISSN","تأكد من اسم المجلة أو السلسلة ورقم ISSN/E-ISSN؛ لا تعتمد على تشابه الأسماء."],
 ["Coverage years / status","سنوات التغطية وهل المصدر نشط أم توقف عن التغطية. تحقق من سنة النشر المقصودة؛ وجود سجل قديم لا يضمن فهرسة أعداد جديدة."],
 ["Source type / publisher","هل هي Journal أو Conference Proceedings أو Book Series؟ ومن ينشرها؟"],
 ["Subject area / category","الفئة العلمية التي تصنف فيها. مجلة واحدة قد تملك ترتيباً مختلفاً في أكثر من فئة."],
 ["CiteScore","عدد الاستشهادات خلال أربع سنوات للمخرجات المؤهلة المنشورة في السنوات الأربع نفسها، مقسوماً على عدد تلك المخرجات (المقالات والمراجعات وأوراق المؤتمرات وفصول الكتب وأوراق البيانات)."],
 ["Percentile / rank","المئين والترتيب بالنسبة للمصادر في فئة وسنة محددتين؛ المئين الأعلى يدل على ترتيب نسبي أعلى."],
 ["SJR / SNIP","مؤشرات إضافية؛ SJR يأخذ وزن الاستشهادات في الحسبان، وSNIP يساعد في مراعاة اختلاف كثافة الاستشهاد بين المجالات. ليست مقاييس مضمونة لجودة مقال منفرد."]
 ])+
 '<h3>خطوات التحقق من المجلة في Scopus</h3><ol><li>افتح '+link("scopus","Scopus Sources")+' واختر البحث باسم المجلة أو رقم ISSN.</li><li>طابق الاسم والناشر والرقم مع موقع المجلة، ثم افتح Source details.</li><li>اقرأ نوع المصدر وسنوات التغطية وحالته، ثم اختر الفئة التي تخص بحثك والسنة المعتمدة.</li><li>سجّل CiteScore وPercentile والرتبة والربع الظاهر؛ لا تستخدم ربع فئة مختلفة لإثبات تصنيف بحثك.</li><li>بعد النشر، ابحث أيضاً عن المقال بعنوانه أو DOI للتأكد من ظهوره فعلياً في المستوعب.</li></ol>'+
 '<h3>أمثلة في تخصص الكهرباء</h3><p>ابدأ مثلاً من <b dir="ltr">IEEE Access</b> (علوم وهندسة متعددة؛ الناشر يذكر Scopus ضمن الفهارس) و<b dir="ltr">International Journal of Electrical Power &amp; Energy Systems</b> (القدرة والطاقة)، و<b dir="ltr">IEEE Transactions on Smart Grid</b> أو <b dir="ltr">IEEE Transactions on Control Systems Technology</b> كأسماء للبحث حسب التخصص. تحقّق من كل عنوان في Scopus Sources وقت التقديم. هذه ليست قائمة نهائية ولا نعطي ربعاً حالياً غير متحقق منه.</p>'+
 source([["scopus","Scopus Sources"],["citescore","CiteScore"],["scopusCover","دليل التغطية"],["ieeeAccess","IEEE Access — الفهرسة"],["ijepes","IJEPES — تعليمات المؤلفين"]]);
const wosLesson = '<h3>ما هو Web of Science؟</h3><p>منصة بحث واستشهادات تديرها Clarivate. تضم قواعد مختلفة، وأهم مجموعة للفهرسة متعددة المجالات هي Web of Science Core Collection. لا تستخدم «Web of Science» و«ISI» و«SCIE» بالمعنى نفسه دون تحديد المجموعة والسنة.</p>'+
 table(["الفهرس","يغطي غالباً"],[["SCIE","العلوم الطبيعية والتطبيقية والهندسة."],["SSCI","العلوم الاجتماعية."],["AHCI","الفنون والعلوم الإنسانية."],["ESCI","دوريات ناشئة ومتنوعة اجتازت معايير اختيار المجموعة."],["CPCI","وقائع مؤتمرات مختارة، وليست كل مؤتمرات العالم."]])+
 '<h3>معامل التأثير JIF وJournal Citation Reports (JCR)</h3><p>JIF مؤشر استشهاد لمجلة في JCR، يعتمد في صورته الأساسية على استشهادات سنة القياس إلى مواد السنتين السابقتين نسبةً إلى مخرجات محتسبة وفق المنهج الرسمي. لا يساوي CiteScore. منذ تحديث JCR لعام 2024 تشمل تصنيفات العلوم والعلوم الاجتماعية مجلات ESCI ذات الصلة؛ ليست كل فئة ذات ربع JIF، ومنها فئات الفنون والإنسانيات المستثناة. تحقق من السنة والمؤشر في JCR؛ لا تستخدم JIF لتقييم جودة بحث منفرد.</p>'+
 '<ol><li>ابحث في '+link("wos","Master Journal List")+' بالاسم أو ISSN.</li><li>تأكد من المجموعة والفهرس وحالة التغطية، لا تكتفِ بشعار الناشر.</li><li>افتح '+link("jcr","Journal Citation Reports")+' إن كان متاحاً عبر جامعتك، واطلع على السنة والفئة وJIF والرتبة والربع.</li></ol>'+source([["wos","Master Journal List"],["jcr","JCR"],["jcrQ","طريقة الربع في JCR"],["jcrRank","تغييرات تصنيف JCR"]]);
const indexSection=wrap('<h2>المستوعبات العلمية العالمية <span class="wa-en">Indexing databases</span></h2><p>المستوعب العلمي يجمع المعلومات الببليوغرافية أو الاستشهادات وفق نطاق ومعايير اختيار محددة. معرفة أسماء المستوعبات ووظيفتها تساعدك على اختيار مكان النشر الصحيح، لكنها لا تغني عن أنظمة جامعتك وتعليمات الترقية.</p>'+
 '<div class="wa-grid"><div class="box"><h3>ناشر</h3><p>ينشر المقال وينظم التحكيم وإنتاجه. مثال: IEEE.</p></div><div class="box"><h3>مستوعب</h3><p>يفهرس بيانات المقالات عبر ناشرين مختلفين. مثال: Scopus.</p></div><div class="box"><h3>منصة محتوى</h3><p>تتيح تصفّح النصوص المنشورة. مثال: IEEE Xplore.</p></div><div class="box"><h3>مؤشر / معرّف</h3><p>JIF وCiteScore مؤشرات؛ DOI معرّف دائم وليس شهادة فهرسة.</p></div></div>'+
 '<h3>تعلّم المستوعبات خطوة بخطوة</h3>'+lesson('<span dir="ltr">Scopus</span> — سكوباس، المصادر والتصنيفات',scopusLesson)+lesson('<span dir="ltr">Web of Science</span> — كلاريفيت، الفهارس ومعامل التأثير',wosLesson)+
 lesson('<span dir="ltr">DOAJ</span> — دليل دوريات الوصول المفتوح','<p>دليل مستقل لدوريات الوصول المفتوح التي تفي بمعاييره. يمكنك البحث بالاسم أو ISSN وقراءة تفاصيل الترخيص ورسوم النشر إن وجدت. وجود مجلة في DOAJ لا يعني تلقائياً أنها مفهرسة في Scopus أو JCR، ولا يعني أن النشر مجاني.</p>'+source([["doaj","DOAJ — البحث في المجلات"],["doajGuide","معايير الإدراج"]]))+
 lesson('<span dir="ltr">Ei Compendex &amp; Inspec</span> — مستوعبات هندسية','<p>Compendex متخصص في الأدبيات الهندسية ويتيح البحث في المجلات والوقائع وغيرها. Inspec مفيد بصورة خاصة للكهرباء والإلكترونيك والفيزياء والحاسوب والسيطرة. كلاهما متاح عبر Engineering Village؛ تحقق من توافر المصدر وتغطية سنة النشر. لا تفترض تصنيف Q أو قبول جامعتك لمجرد إدراجه فيهما.</p>'+source([["compendex","Engineering Village — قواعد البيانات"]]))+
 lesson('<span dir="ltr">PubMed / MEDLINE</span> — الطب والهندسة الطبية','<p>PubMed محرك/قاعدة بحث في علوم الطب والحياة، ويشمل سجلات MEDLINE ومصادر أخرى. MEDLINE مجموعة مختارة؛ PubMed Central مستودع للنصوص الكاملة. هي أدوات مهمة للهندسة الطبية، لكن PubMed ليس مرادفاً لـ Scopus ولا يعطي تلقائياً ربعاً.</p>'+source([["pubmed","About PubMed"],["pubmedNLM","الفرق بين PubMed وMEDLINE وPMC"]]))+
 lesson('<span dir="ltr">SCImago (SJR)</span> — ترتيب وتحليل المصادر','<p>بوابة تصنيف ومؤشرات تستند إلى بيانات Scopus؛ يمكن تصفحها للمقارنة بين فئات وسنوات. SJR Quartile قد يختلف عن CiteScore Quartile أو JCR Quartile. للتحقق النهائي من تغطية مصدر استخدم Scopus Sources، لا SCImago وحده.</p>'+source([["sjr","SCImago Journal & Country Rank"],["scopus","Scopus Sources"]]))+
 lesson('<span dir="ltr">Google Scholar / Crossref / DOI</span> — أدوات مساعدة وليست دليلاً كافياً للفهرسة','<p>Google Scholar مفيد لاكتشاف الأدبيات والاستشهادات لكن نطاقه أوسع، ولا يثبت فهرسة Scopus أو Web of Science. Crossref يساعد في التحقق من الميتاداتا والـ DOI؛ حصول مجلة أو مقال على DOI لا يثبت التحكيم أو الجودة. ORCID يميز الباحث نفسه، وISSN يميز الدوريات.</p>'+source([["scholar","Google Scholar"],["crossref","Crossref"],["crossrefD","عن DOI"],["orcid","ORCID"],["issn","ISSN Portal"]]))+
 '<h3>ماذا يعني Q1 وQ2 وQ3 وQ4؟</h3><p>الأرباع تقسم ترتيب المصادر في فئة علمية وسنة ومؤشر محدد إلى أربعة أجزاء تقريبية. لا يعد Q1 اعتماداً لبحثك، ولا يعني Q4 أن الورقة غير علمية. قد تختلف الأرباع بين المستوعبات والفئات والسنوات.</p>'+
 '<div class="wa-quartiles" aria-label="أرباع الترتيب"><div class="wa-q wa-q1"><strong>Q1</strong><span>أعلى 25%</span></div><div class="wa-q wa-q2"><strong>Q2</strong><span>الربع الثاني</span></div><div class="wa-q wa-q3"><strong>Q3</strong><span>الربع الثالث</span></div><div class="wa-q wa-q4"><strong>Q4</strong><span>الربع الرابع</span></div></div>'+
 table(["الربع","معناه","CiteScore percentile (نطاق تعليمي)","مثال ترتيب بلا تعادل"],quartileRows)+
 '<div class="tool"><h3 style="margin-top:0">محاكاة مبسطة للربع من الترتيب</h3><p>يحسب نسبة الرتبة إلى عدد الدوريات وفق حدود ترتيب JIF في JCR (مع افتراض رتبة صحيحة). لا يحوّل رتبة Scopus إلى مئين CiteScore ولا يعالج تعادل الرتب؛ النتيجة الرسمية في المستوعب هي المرجع.</p><div class="wa-grid"><div><label for="wa-rank">ترتيب المجلة (1 = الأعلى)</label><input id="wa-rank" type="number" min="1" step="1" value="28"></div><div><label for="wa-total">عدد المصادر في الفئة</label><input id="wa-total" type="number" min="1" step="1" value="100"></div></div><div class="wa-actions"><button class="tbtn" id="wa-calc" type="button">احسب المثال</button></div><p id="wa-q-result" role="status"></p></div>'+
 '<h3>مثال على اختلاف التصنيف</h3><p>في سنة افتراضية، مجلة ما حصلت على مئين 82 ضمن هندسة الكهرباء (Q1)، ومئين 56 ضمن هندسة الطاقة (Q2). في JCR قد يكون لها ربع مختلف لأن الفئات والمصادر والمؤشر مختلفة. سجّل الفئة والسنة واسم المؤشر كما يظهر في القاعدة، ولا تختزل ذلك في كلمة «Q1» فقط.</p>'+
 note('<b>المؤتمرات:</b> حتى إذا كانت سلسلة الوقائع مفهرسة، لا يعني ذلك أن جميع المؤتمرات أو جميع الأوراق ستُفهرس تلقائياً. تحقق من الناشر والسلسلة والعدد والسنة والـ DOI بعد النشر؛ لا تقبل وعد «Scopus مضمون».')+
 '<h3>قائمة تحقق قبل اختيار مجلة أو مؤتمر</h3><div class="wa-checklist" id="wa-index-check">'+[
 "طابقت الاسم الرسمي وISSN/ISBN والناشر.",
 "وجدت المصدر في المستوعب المطلوب وتحققت من حالة وسنوات التغطية.",
 "سجلت السنة والفئة والمقياس والربع الصحيح.",
 "تحققت من نوع المنشور (مجلة أو وقائع مؤتمر) ومتطلبات الجامعة.",
 "قرأت تعليمات المؤلفين والرسوم والتحكيم ولم أعتمد على وسيط أو إعلان فقط."
 ].map((s,i)=>'<label><input type="checkbox" data-wa-index="'+i+'"> '+esc(s)+'</label>').join("")+'<p id="wa-index-progress" role="status">لم تُستكمل القائمة.</p></div>'+
 source([["scopus","Scopus Sources"],["wos","Master Journal List"],["jcrQ","JCR Quartiles"],["sjr","SCImago"],["think","Think. Check. Submit."]]));
const publishers = [
 ["IEEE","جمعية مهنية وناشر","الكهرباء والإلكترونيك والحاسوب والسيطرة","IEEE Transactions on Smart Grid؛ IEEE Access","xplore"],
 ["Elsevier","ناشر علمي","القدرة والطاقة والذكاء الاصطناعي وتخصصات عديدة","International Journal of Electrical Power & Energy Systems؛ Engineering Applications of Artificial Intelligence","sciencedirect"],
 ["Springer Nature","مجموعة نشر","الهندسة والعلوم والحوسبة والكتب","Electrical Engineering؛ Nature Electronics؛ Lecture Notes in Computer Science (سلسلة وقائع وكتب)","springerLink"],
 ["Wiley","ناشر علمي","الهندسة والعلوم والطاقة","International Journal of Circuit Theory and Applications؛ IET journals","wileyOnline"],
 ["Taylor & Francis","ناشر علمي","هندسة تطبيقية وإدارة وعلوم اجتماعية وغيرها","International Journal of Electronics؛ Engineering Optimization","tfOnline"],
 ["AIP Publishing","ناشر فيزياء وعلوم تطبيقية","الفيزياء والحوسبة والهندسة التطبيقية","AIP Conference Proceedings؛ Journal of Applied Physics","aipPub"],
 ["IOP Publishing","ناشر فيزياء وهندسة","الفيزياء والمواد والطاقة والهندسة","Journal of Physics D: Applied Physics؛ IOP Conference Series","iopScience"],
 ["ACM","جمعية مهنية وناشر","الحوسبة والبرمجيات والذكاء الاصطناعي","ACM Transactions؛ وقائع مؤتمرات ACM","acmDL"],
 ["ASME","جمعية مهنية وناشر","الهندسة الميكانيكية والميكاترونكس والحراريات","Journal of Engineering for Gas Turbines and Power؛ ASME Proceedings","asmeDL"],
 ["IET","جمعية هندسية مهنية","الكهرباء والإلكترونيك والاتصالات والسيطرة","IET Generation, Transmission & Distribution؛ IET Control Theory & Applications","iet"],
 ["MDPI","ناشر وصول مفتوح","تخصصات متعددة منها الطاقة والإلكترونيك","Energies؛ Electronics؛ Sensors","mdpiJ"],
 ["SAGE","ناشر علمي","علوم اجتماعية وهندسة وتخصصات متنوعة","Journal of Vibration and Control","sage"],
 ["Oxford University Press","مطبعة جامعية","علوم متعددة وطب وإنسانيات","IMA Journal of Mathematical Control and Information؛ ابحث حسب الاختصاص","oxford"],
 ["Cambridge University Press","مطبعة جامعية","علوم وهندسة وكتب ومجلات","Robotica؛ ابحث حسب الاختصاص","cambridge"],
 ["Emerald Publishing","ناشر علمي","إدارة وتعليم وبعض المجالات الهندسية","COMPEL: The International Journal for Computation and Mathematics in Electrical and Electronic Engineering","emerald"]
];
const pubSection=wrap('<h2>دور النشر العلمية العالمية <span class="wa-en">Academic publishers</span></h2><p>الناشر يدير نشر المقالات والكتب والوقائع؛ أما الفهرسة فتقررها الجهة المسؤولة عن المستوعب. القائمة التالية تضم جهات نشر وجمعيات معروفة وأمثلة في الهندسة، <b>وليست اعتماداً شاملاً لجميع مجلاتها أو ضماناً لقبولها لدى أي جامعة</b>.</p>'+
 '<h3>دليل الناشرين حسب التخصص</h3><div class="wa-pub-filter"><label for="wa-pub-search">ابحث بالناشر، المجلة أو الاختصاص</label><input id="wa-pub-search" placeholder="مثلاً: IEEE، طاقة، سيطرة" autocomplete="off"><span id="wa-pub-count" role="status"></span></div><div class="wa-publishers">'+publishers.map(([n,t,f,e,k])=>'<article class="box wa-publisher" data-wa-search="'+esc([n,t,f,e].join(" ").toLowerCase())+'"><div><h3 dir="ltr">'+esc(n)+'</h3><span class="wa-meta">'+esc(t)+'</span><p>'+esc(f)+'</p><p><b>أمثلة للبحث:</b> <span dir="auto">'+esc(e)+'</span></p></div>'+link(k,"الموقع الرسمي / المجلات")+'</article>').join("")+'</div>'+
 '<h3>الفرق بين نماذج النشر والرسوم</h3>'+table(["النموذج","وصول القارئ","تكلفة المؤلف"],[
 ["Subscription (اشتراك)","قراءة النص الكامل قد تتطلب اشتراكاً.","قد يكون الإرسال والنشر دون APC، لكن بعض الرسوم الأخرى ممكنة."],
 ["Gold Open Access","النص متاح للقراءة وفق الترخيص.","قد تكون APC مطلوبة، وقد توجد إعفاءات."],
 ["Hybrid","مجلة اشتراك تُتيح خياراً اختيارياً للوصول المفتوح.","تحقق من رسوم الخيار، وهل يمكن النشر التقليدي بدونه."],
 ["Diamond / Platinum OA","قراءة مفتوحة.","لا رسوم نشر على المؤلف ولا اشتراك على القارئ في نموذج Diamond الحقيقي؛ تحقق من سياسة المجلة."],
 ["Green OA","إيداع نسخة مسموحة في مستودع.","يتوقف على حقوق المؤلف ومدة الحظر وسياسة الناشر."]
 ])+
 '<h3>مسار اختيار مجلة مناسبة من البداية إلى النشر</h3><ol><li><b>التوافق العلمي:</b> قارن موضوعك مع Aims &amp; Scope وانظر إلى الأبحاث المنشورة حديثاً، قبل النظر إلى الربع.</li><li><b>نوع المصدر:</b> تحقق هل هو بحث مجلة محكّم أم ورقة مؤتمر أم فصل كتاب.</li><li><b>الفهرسة:</b> تحقق بالـ ISSN من Scopus أو Master Journal List حسب شرط المؤسسة.</li><li><b>التكلفة:</b> اقرأ رسوم النشر وخصوماتها أو إعفاءاتها من الموقع الرسمي. لا تدفع لوسيط مجهول.</li><li><b>التحكيم والأخلاق:</b> اقرأ سياسة التحكيم والتراجع والتصحيح والنشر المكرر، وتأكد من هيئة التحرير. افصح عن التمويل والمصالح وتوفر البيانات وAI وفق السياسة.</li><li><b>القالب:</b> نزّل القالب الموافق للمجلة من <a href="#formats" data-wg-go="formats">قسم القوالب</a>.</li><li><b>الإرسال:</b> جهز Cover Letter والملفات المطلوبة، قدّم عبر موقع الناشر الرسمي، وأجب المحكّمين بنداً بنداً.</li><li><b>بعد القبول:</b> راجع البروفات والترخيص وبيانات المؤلف والـ DOI. بعد النشر تحقّق من سجل البحث بالمستوعب.</li></ol>'+
 '<div class="box bad"><h3>علامات تستدعي التحقق أكثر</h3><ul><li>ضمان القبول أو الفهرسة أو نشر فوري بلا تحكيم.</li><li>طلب الدفع إلى حساب شخصي أو رابط مشبوه.</li><li>موقع يقلّد اسم مجلة أخرى أو ISSN مختلف عن سجلها.</li><li>معامل تأثير غير معروف أو ربع بلا اسم المستوعب والسنة والفئة.</li><li>غياب سياسات التحرير والتحكيم والرسوم وطرق التواصل الرسمية.</li></ul><p>استفد من '+link("think","Think. Check. Submit.")+' و'+link("cope","COPE")+' لفهم سلامة إجراءات النشر؛ عضوية جهة مهنية أو شعارها ليست ضماناً بحد ذاتها.</p></div>'+
 '<div class="box good"><b>مثال هندسي:</b> لبحث عن تشخيص أخطاء PMSM بالذكاء الاصطناعي، قارِن مجلات المكائن والسيطرة والذكاء الاصطناعي التطبيقي، تحقق من التغطية والربع في الفئة والسنة المطلوبتين، ثم اختر القالب ونمط التوثيق بحسب تعليمات المجلة. لا تختَر مجلة من اسم الناشر أو تصنيفها وحده.</div>'+
 source([["think","Think. Check. Submit."],["cope","COPE"],["diamond","Diamond OA — DOAJ"],["scopus","Scopus Sources"],["wos","Master Journal List"]]));
const sections = [
 ["formats","القوالب البحثية العالمية",formatSection],
 ["references","كيفية كتابة المصادر",refsSection],
 ["indexes","المستوعبات العالمية",indexSection],
 ["publishers","دور النشر العالمية",pubSection]
];
const css = `
.wa{max-width:100%;overflow-wrap:anywhere}.wa [hidden]{display:none!important}.wa h2:first-child{margin-top:8px}.wa .wa-en{display:block;font-size:.68em;font-weight:500;opacity:.75;direction:ltr;text-align:right}.wa h4{margin:12px 0 4px}
.wa-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.wa-grid .box{margin:0}.wa-grid .box h3{margin-top:0}.wa-table{overflow-x:auto;margin:8px 0 16px;max-width:100%}.wa-table table{min-width:560px;margin:0}.wa-table td,.wa-table th{text-align:start;vertical-align:top;line-height:1.65}.wa-table th{white-space:nowrap}.wa-ref{display:block;text-align:left;min-width:200px;unicode-bidi:isolate}
.wa-detail{border:1px solid var(--line,rgba(127,127,127,.42));border-radius:12px;margin:9px 0;overflow:hidden}.wa-detail summary{font-weight:700;line-height:1.65;cursor:pointer;padding:13px 14px;background:rgba(11,79,108,.07)}.wa-detail summary:focus-visible,.wa a:focus-visible,.wa button:focus-visible,.wa-table:focus-visible{outline:3px solid #3293ba;outline-offset:2px}.wa-detail-body{padding:10px 15px 16px}.wa-detail-body h3:first-child{margin-top:2px}.wa-meta{font-size:.78em;font-weight:500;color:inherit;opacity:.72;margin-inline-start:5px}.wa-dl{margin:0}.wa-dl div{display:grid;grid-template-columns:minmax(85px,118px) 1fr;gap:10px;padding:8px 0;border-bottom:1px solid var(--line,rgba(127,127,127,.2))}.wa-dl dt{font-weight:700}.wa-dl dd{margin:0}.wa-example{padding:10px 12px;border-radius:9px;background:rgba(11,79,108,.10);text-align:left;white-space:pre-wrap;unicode-bidi:isolate}.wa-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:12px 0}.wa-link{font-weight:650;overflow-wrap:anywhere;text-underline-offset:3px}.wa-actions a{display:inline-block;border:1px solid var(--line,rgba(127,127,127,.4));border-radius:8px;padding:8px 10px;text-decoration:none}.wa-sources{font-size:.86em;border-top:1px solid var(--line,rgba(127,127,127,.3));padding-top:12px}.wa-muted{opacity:.8}.wa-fields{gap:5px 12px}
.wa-quartiles{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));direction:ltr;gap:4px;margin:16px 0}.wa-q{display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:74px;border-radius:9px;padding:6px;text-align:center;color:white}.wa-q strong{font-size:20px}.wa-q span{font-size:.8rem;direction:rtl}.wa-q1{background:#166534}.wa-q2{background:#0b607a}.wa-q3{background:#9a5512}.wa-q4{background:#6b465f}
.wa-checklist{padding:10px 12px;border:1px solid var(--line,rgba(127,127,127,.4));border-radius:12px}.wa-checklist label{display:flex;align-items:flex-start;gap:9px;padding:8px 0;cursor:pointer}.wa-checklist input{flex:0 0 auto;accent-color:#0b677d;margin-top:6px;width:18px;height:18px}
.wa-pub-filter{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0}.wa-pub-filter input{min-width:0;flex:1 1 220px;max-width:380px;background:transparent;color:inherit;border:1px solid var(--line,rgba(127,127,127,.5));border-radius:9px;padding:10px;font:inherit}.wa-publishers{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.wa-publishers h3{margin:0 0 4px;text-align:right}.wa-publisher{display:flex;flex-direction:column;justify-content:space-between;gap:5px;margin:0!important}.wa-publisher[hidden]{display:none!important}.wa-publisher p{margin:7px 0}.wa-publisher a{align-self:flex-start}.wa-detail-body .wa-table table{min-width:475px}
@media(max-width:600px){.wa-grid,.wa-publishers{grid-template-columns:1fr}.wa-detail summary{padding:11px}.wa-detail-body{padding:10px}.wa-dl div{grid-template-columns:1fr;gap:2px}.wa-q span{font-size:.68rem}.wa-q strong{font-size:17px}.wa-q{padding:4px;min-height:64px}.wa-table table{min-width:510px}}`;
function mountStyles(doc){
 if(doc.getElementById("wa-css"))return;
 const s=doc.createElement("style");s.id="wa-css";s.textContent=css;doc.head.appendChild(s);
}
async function copyText(text, status) {
 try {await root.navigator.clipboard.writeText(text);status.textContent="تم النسخ."; }
 catch {status.textContent="تعذّر النسخ الآلي؛ حدّد النص من المربع وانسخه.";}
}
function bind(scope,go){
 const $=id=>scope.querySelector("#"+id);
 scope.querySelectorAll("[data-wg-go]").forEach(a=>a.addEventListener("click",e=>{e.preventDefault();go(a.dataset.wgGo);}));
 scope.querySelectorAll("[data-wa-format]").forEach(a=>a.addEventListener("click",e=>{e.preventDefault();const d=$("wa-format-"+a.dataset.waFormat)?.querySelector("details");if(d){d.open=true;d.querySelector("summary").focus();d.scrollIntoView({block:"start",behavior:"smooth"});}}));
 if($("wa-outline-copy"))$("wa-outline-copy").onclick=()=>copyText($("wa-outline").value,$("wa-outline-status"));
 if($("wa-outline-download"))$("wa-outline-download").onclick=()=>{
  const url=URL.createObjectURL(new Blob(["\ufeff"+$("wa-outline").value],{type:"text/plain;charset=utf-8"}));
  const a=document.createElement("a");a.href=url;a.download="research-outline.txt";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 const make = () => {
  const status=$("wa-ref-status");if(!status)return;
  try{
   const d=Object.fromEntries(fields.map(([k])=>[k,$("wa-r-"+k).value]));
   const result=cite($("wa-style").value,d);
   $("wa-intext").value=result.inline;$("wa-ref-text").value=result.ref;$("wa-ref-copy").disabled=false;
   status.textContent="مسودة نصية؛ تحقّق من وجود المصدر وDOI، واختصارات المجلات والخط المائل وتعليمات الجهة قبل التسليم.";
  }catch(e){$("wa-intext").value="";$("wa-ref-text").value="";$("wa-ref-copy").disabled=true;status.textContent=e.message;}
 };
 if($("wa-make")){
  for(const [k] of fields)$("wa-r-"+k).oninput=()=>{ $("wa-intext").value="";$("wa-ref-text").value="";$("wa-ref-copy").disabled=true;$("wa-ref-status").textContent="عدّلت البيانات؛ أعد تنسيق المرجع."; };
  $("wa-make").onclick=make;
  $("wa-demo").onclick=()=>{for(const [k] of fields)$("wa-r-"+k).value=demo[k];make();};
  $("wa-style").onchange=()=>{if($("wa-ref-text").value)make();};
  $("wa-ref-copy").onclick=()=>copyText($("wa-ref-text").value,$("wa-ref-status"));
  const verify=$("wa-doi-verify"),doiField=$("wa-r-doi"),doiStatus=$("wa-doi-status"),doiDetails=$("wa-doi-details"),doiOpen=$("wa-doi-open");
  let busy=false,epoch=0,last=0;
  const clearDoi=()=>{epoch++;doiDetails.hidden=true;doiDetails.textContent="";doiOpen.hidden=true;doiOpen.removeAttribute("href");doiStatus.textContent="";};
  doiField.addEventListener("input",clearDoi);
  $("wa-demo").addEventListener("click",clearDoi);
  verify.onclick=async()=>{
   if(busy||Date.now()-last<2000)return;
   clearDoi();
   let doi;try{doi=normalizeLookupDoi(doiField.value);}catch(e){doiStatus.textContent=e.message;return;}
   const request=epoch;busy=true;last=Date.now();verify.disabled=true;
   doiOpen.href="https://doi.org/"+encodeDoi(doi);doiOpen.hidden=false;
   doiStatus.textContent="جارٍ البحث في Crossref…";
   try{
    const result=await lookupDoi(doi);
    if(request!==epoch)return;
    if(result.kind==="found"){
     const m=result.metadata,missing="غير متاح في السجل";
     doiStatus.textContent="وجدنا سجلاً مطابقاً للمعرّف في Crossref. طابق بياناته مع بياناتك يدوياً.";
     doiDetails.textContent=["DOI: "+m.doi,"العنوان: "+(m.title||missing),"المؤلفون: "+(m.authors.join("؛ ")||missing)+(m.moreAuthors?"؛ +"+m.moreAuthors:""),"المجلة / المصدر: "+(m.journal||missing),"سنة النشر المسجلة: "+(m.year||missing),"الناشر: "+(m.publisher||missing),"نوع المادة: "+(m.type||missing)].join("\n");
     doiDetails.hidden=false;
    }else if(result.kind==="notfound")doiStatus.textContent="لم يُعثر على سجل في Crossref. قد يكون المعرّف لدى جهة تسجيل أخرى؛ جرّب DOI.org. هذه النتيجة لا تثبت بطلان DOI.";
    else if(result.kind==="limited")doiStatus.textContent="وصلت طلبات كثيرة إلى الخدمة. جرّب لاحقاً أو افتح DOI.org.";
    else if(result.kind==="timeout")doiStatus.textContent="انتهت مهلة الاتصال؛ لا يمكن تحديد وجود السجل الآن. جرّب لاحقاً.";
    else doiStatus.textContent="تعذّر التحقق من Crossref حالياً؛ لا يعني ذلك أن DOI غير موجود. افتح الرابط الرسمي أو جرّب لاحقاً.";
   }catch(e){if(request===epoch)doiStatus.textContent="تعذّر التحقق الآن. جرّب الرابط الرسمي.";}
   finally{busy=false;verify.disabled=false;}
  };

 }
 if($("wa-calc")){
  const calc=()=>{try{const rank=$("wa-rank").value,total=$("wa-total").value,q=approximateQuartile(rank,total);$("wa-q-result").textContent=q+" — مثال تقريبي: "+rank+" من "+total+" ("+(100*Number(rank)/Number(total)).toFixed(1)+"% من أعلى الترتيب)."}catch(e){$("wa-q-result").textContent=e.message;}};
  $("wa-calc").onclick=calc;calc();
 }
 if($("wa-index-check")){
  const inputs=Array.from(scope.querySelectorAll("[data-wa-index]")),upd=()=>{const n=inputs.filter(x=>x.checked).length;$("wa-index-progress").textContent=n+" / "+inputs.length+(n===inputs.length?" — أكملت القائمة التعليمية؛ احتفظ بأدلة التحقق الفعلية.":" — نقاط تحتاج إلى التحقق.");};inputs.forEach(x=>x.onchange=upd);upd();
 }
 if($("wa-pub-search")){
  const cards=Array.from(scope.querySelectorAll("[data-wa-search]")),filter=()=>{const q=$("wa-pub-search").value.trim().toLowerCase();cards.forEach(c=>c.hidden=!!q&&!c.dataset.waSearch.includes(q));const n=cards.filter(c=>!c.hidden).length;$("wa-pub-count").textContent=n+" من "+cards.length+" جهة نشر"+(n===0?" — لا توجد نتيجة.":"");};$("wa-pub-search").oninput=filter;filter();
 }
}
const api={sections,formats,styles,publishers,LINKS,demo,cite,normalizeLookupDoi,crossrefMetadata,lookupDoi,approximateQuartile,mountStyles,bind};
if(typeof module!=="undefined"&&module.exports)module.exports=api;
else root.WritingAcademic=api;
})(typeof window!=="undefined"?window:globalThis);
