(()=>{
"use strict";
const D=window.HubData,C=window.HubCalcs,L=window.HubLabCatalog;
const component=(id,name,ar,cat,brand,desc,spec,url,pdf,notes)=>({id,name,ar,cat,brand,desc,spec,url,pdf,note:notes||"راجِع رقم الإصدار وشروط القياس والحدود الحرارية في الوثيقة الأصلية."});
D.components.push(
component("ne5532","NE5532","مكبر عمليات صوتي مزدوج","الإلكترونيك التناظري","Texas Instruments","تجارب التضخيم والمرشحات النشطة للإشارات.",[["النوع","Dual op-amp"],["التطبيق","Audio"]],"https://www.ti.com/product/NE5532","https://www.ti.com/lit/ds/symlink/ne5532.pdf"),
component("lm393","LM393","مقارن جهد مزدوج","الإلكترونيك التناظري","Texas Instruments","المقارنة وكشف العتبة والحساسات.",[["النوع","Dual comparator"],["الخرج","Open collector"]],"https://www.ti.com/product/LM393","https://www.ti.com/lit/ds/symlink/lm393.pdf"),
component("tl431","TL431","مرجع جهد قابل للضبط","إلكترونيات القدرة","Texas Instruments","تجارب مرجع الجهد والتغذية الراجعة.",[["النوع","Shunt reference"]],"https://www.ti.com/product/TL431","https://www.ti.com/lit/ds/symlink/tl431.pdf"),
component("lm2596","LM2596","منظم خافض للجهد","إلكترونيات القدرة","Texas Instruments","منظم تبديل DC-DC؛ اختيار العناصر وفق الداتا شيت.",[["الطوبولوجيا","Buck"]],"https://www.ti.com/product/LM2596","https://www.ti.com/lit/ds/symlink/lm2596.pdf"),
component("sn74hc04","SN74HC04","ست بوابات NOT","الإلكترونيك الرقمي","Texas Instruments","تجارب المنطق العاكس.",[["الوظيفة","Hex inverter"]],"https://www.ti.com/product/SN74HC04","https://www.ti.com/lit/ds/symlink/sn74hc04.pdf"),
component("sn74hc08","SN74HC08","أربع بوابات AND","الإلكترونيك الرقمي","Texas Instruments","تجارب جدول الحقيقة والمنطق التوافقي.",[["الوظيفة","Quad AND"]],"https://www.ti.com/product/SN74HC08","https://www.ti.com/lit/ds/symlink/sn74hc08.pdf"),
component("sn74hc74","SN74HC74","قلابات D","الإلكترونيك الرقمي","Texas Instruments","تجارب المنطق التسلسلي والتزامن.",[["الوظيفة","Dual D flip-flop"]],"https://www.ti.com/product/SN74HC74","https://www.ti.com/lit/ds/symlink/sn74hc74.pdf"),
component("drv8833","DRV8833","دائرة قيادة محركات","التحكم والمحركات","Texas Instruments","قيادة محركات DC صغيرة ضمن شروط التبديد والتيار.",[["النوع","Dual H-bridge"]],"https://www.ti.com/product/DRV8833","https://www.ti.com/lit/ds/symlink/drv8833.pdf"),
component("esp32","ESP32","متحكم واتصال لاسلكي","المتحكمات والأنظمة المضمنة","Espressif","إنترنت الأشياء والاتصالات اللاسلكية. المواصفات تختلف حسب الشريحة والوحدة.",[["الوثائق","ESP32 Series"],["الواجهات","Wi-Fi / Bluetooth"]],"https://www.espressif.com/en/products/socs/esp32","https://www.espressif.com/sites/default/files/documentation/esp32_datasheet_en.pdf"),
component("rp2040","RP2040","متحكم دقيق","المتحكمات والأنظمة المضمنة","Raspberry Pi","تطبيقات البرمجة والواجهات الرقمية.",[["النوع","Microcontroller"]],"https://www.raspberrypi.com/products/rp2040/","https://datasheets.raspberrypi.com/rp2040/rp2040-datasheet.pdf"),
component("tmp36","TMP36","حساس درجة حرارة تناظري","القياس والحساسات","Analog Devices","قياس درجة الحرارة وتحويلها إلى إشارة جهد.",[["الخرج","Analog voltage"]],"https://www.analog.com/en/products/tmp36.html","https://www.analog.com/media/en/technical-documentation/data-sheets/TMP35_36_37.pdf"),
component("adxl345","ADXL345","مقياس تسارع ثلاثي المحاور","القياس والحساسات","Analog Devices","تحليل الاهتزاز والحركة لأغراض تعليمية.",[["المحاور","3"],["الواجهات","I²C / SPI"]],"https://www.analog.com/en/products/adxl345.html","https://www.analog.com/media/en/technical-documentation/data-sheets/adxl345.pdf"),
component("s7-1200","SIMATIC S7-1200","متحكم منطقي صناعي","الأتمتة الصناعية","Siemens","مقدمة في PLC والبرمجة والتشخيص. حدد رقم CPU والوحدات قبل اختيار الملحقات.",[["الفئة","PLC"]],"https://www.siemens.com/global/en/products/automation/systems/industrial/plc/s7-1200.html",""),
component("fluke87","Fluke 87V","ملتيميتر رقمي صناعي","أجهزة المختبر","Fluke","قياس الجهد والتيار والمقاومة؛ تحقق من تصنيف السلامة ووظيفة القياس.",[["الفئة","Digital multimeter"]],"https://www.fluke.com/en-us/product/electrical-testing/digital-multimeters/fluke-87v",""),
component("drives","SINAMICS","مغير سرعة للمحركات","التحكم والمحركات","Siemens","عائلة أجهزة قيادة تُختار بحسب المحرك والجهد والحمل.",[["الفئة","Variable speed drives"]],"https://www.siemens.com/global/en/products/drives.html",""),
component("stm32","STM32","عائلة متحكمات دقيقة","المتحكمات والأنظمة المضمنة","STMicroelectronics","البرمجة المضمنة والتحكم والقياس. اختر طرازاً قبل مراجعة المخطط.",[["الفئة","32-bit microcontrollers"]],"https://www.st.com/en/microcontrollers-microprocessors/stm32-32-bit-arm-cortex-mcus.html","")
);
D.resources.push(
{name:"IEEE Xplore",category:"البحث العلمي",description:"البحث في الدوريات والمؤتمرات والمعايير الهندسية؛ تحقق من صلاحية الوصول.",url:"https://ieeexplore.ieee.org/",use:"تحديد الأعمال السابقة ومصادر البحث"},
{name:"OpenAlex",category:"البحث العلمي",description:"فهرس بيانات ببليوغرافية للأعمال العلمية ومؤسساتها.",url:"https://openalex.org/",use:"متابعة المواضيع والأعمال المتقاربة"},
{name:"Zenodo",category:"مجموعات البيانات",description:"مستودع بيانات وبرمجيات ومخرجات بحثية.",url:"https://zenodo.org/",use:"العثور على بيانات قابلة لإعادة الاستخدام وفق الترخيص"},
{name:"DigiKey",category:"المكونات",description:"موسوعة للمكونات؛ راجع وثائق المصنع قبل اختيارها.",url:"https://www.digikey.com/",use:"البحث بالمواصفات وأرقام القطع"},
{name:"Siemens SCE",category:"PLC والأتمتة",description:"مواد تعليمية للتحكم والأتمتة الصناعية.",url:"https://www.siemens.com/global/en/products/automation/topic-areas/sce.html",use:"بناء المسارات الدراسية الصناعية"}
);
const field=(key,label,unit,value,min=0,max=1e8)=>({key,label,unit,value,min,max}),o=(name,value,unit)=>({name,value,unit});
const all="https://www.allaboutcircuits.com/textbook/";
C.tools.push(
{id:"efficiency",name:"كفاءة المنظومات والمكائن",group:"المكائن",formula:"η = 100 Pout / Pin",assumption:"قدرات عند نقطة تشغيل ثابتة؛ لا تستخدم القيم الاسمية من دون قراءة الشروط.",source:all,fields:[field("pin","قدرة الدخل","W",1000,.00001),field("pout","قدرة الخرج","W",850)],run:({pin,pout})=>{if(pout>pin)throw Error("قدرة الخرج أكبر من الدخل؛ راجع المدخلات.");return[o("الكفاءة",100*pout/pin,"%"),o("الفقد",pin-pout,"W")]}},
{id:"slip",name:"انزلاق المحرك الحثي",group:"المكائن",formula:"ns=120f/p; slip=100(ns−nr)/ns",assumption:"نمط المحرك تحت السرعة التزامنية؛ لا يشمل وضع التوليد.",source:all+"alternating-current/",fields:[field("f","التردد","Hz",50,.001,1000),{...field("p","عدد الأقطاب","",4,2,100),integer:true,even:true},field("nr","سرعة الدوار","rpm",1450)],run:({f,p,nr})=>{let ns=120*f/p;if(nr>ns)throw Error("السرعة تتجاوز السرعة التزامنية ضمن نموذج المحرك.");return[o("السرعة التزامنية",ns,"rpm"),o("الانزلاق",100*(ns-nr)/ns,"%"),o("تردد الدوار",f*(ns-nr)/ns,"Hz")]}},
{id:"transformer",name:"المحول المثالي",group:"المكائن",formula:"V₂=V₁N₂/N₁; I₂=I₁N₁/N₂",assumption:"محول مثالي بلا فقد أو تيار مغنطة؛ أغراض تعليمية.",source:all+"alternating-current/",fields:[field("v","الجهد الأولي","V",24),field("i","التيار الأولي","A",1),field("n1","لفات الأولي","",100,.01),field("n2","لفات الثانوي","",50,.01)],run:({v,i,n1,n2})=>[o("الجهد الثانوي",v*n2/n1,"V"),o("التيار الثانوي",i*n1/n2,"A")]},
{id:"rlc",name:"معاوقة دائرة RLC المتسلسلة",group:"الدوائر",formula:"XL=2πfL; XC=1/(2πfC); |Z|=√(R²+(XL−XC)²)",assumption:"عناصر خطية مثالية، مصدر جيبي RMS.",source:all+"alternating-current/",fields:[field("v","جهد المصدر","V",12),field("r","المقاومة","Ω",100,.00001),field("l","المحاثة","mH",100,.00001),field("c","المتسعة","µF",10,.00001),field("f","التردد","Hz",50,.00001)],run:({v,r,l,c,f})=>{let xl=2*Math.PI*f*l*.001,xc=1/(2*Math.PI*f*c*1e-6),z=Math.hypot(r,xl-xc);return[o("المعاوقة",z,"Ω"),o("التيار",v/z,"A"),o("زاوية المعاوقة",Math.atan2(xl-xc,r)*180/Math.PI,"°"),o("معامل القدرة",r/z,"")]}},
{id:"pf-correction",name:"التعويض النظري لمعامل القدرة",group:"القدرة",formula:"Qc=P[tan(acos PF₁)−tan(acos PF₂)]",assumption:"حمل جيبي متوازن، معامل قدرة متأخر؛ قيمة تعليمية وليست اختيار مكثفات أو حماية.",source:all+"alternating-current/",fields:[field("p","القدرة الفعالة","kW",10,.001),field("pf1","معامل القدرة الحالي","",.75,.01,1),field("pf2","المستهدف","",.95,.01,1)],run:({p,pf1,pf2})=>{if(pf2<pf1)throw Error("اختر معاملاً مستهدفاً أعلى أو مساوياً.");return[o("التعويض النظري",p*(Math.tan(Math.acos(pf1))-Math.tan(Math.acos(pf2))),"kvar")]}},
{id:"voltage-drop",name:"هبوط جهد حلقة DC",group:"القدرة",formula:"ΔV=I·Rloop; %=100ΔV/V",assumption:"مقاومة الحلقة الكلية معطاة؛ لا يختار مقطع كابل أو حماية.",source:all,fields:[field("v","جهد المصدر","V",24,.001),field("i","التيار","A",2),field("r","مقاومة الحلقة","Ω",.5)],run:({v,i,r})=>{if(i*r>v)throw Error("هبوط الجهد يفوق جهد المصدر؛ النموذج غير متسق.");return[o("هبوط الجهد",i*r,"V"),o("النسبة",100*i*r/v,"%"),o("جهد الحمل",v-i*r,"V")]}},
{id:"thd",name:"التشوه التوافقي THD",group:"القدرة",formula:"THD=100√(V₂²+V₃²+V₅²+V₇²)/V₁",assumption:"المكونات المحددة RMS فقط؛ بقية التوافقيات مهملة.",source:all+"alternating-current/",fields:[field("v1","الأساسي","V",10,.001),field("v2","الثاني","V",.1),field("v3","الثالث","V",.5),field("v5","الخامس","V",.2),field("v7","السابع","V",.1)],run:({v1,v2,v3,v5,v7})=>[o("THD للنطاق المحدد",100*Math.hypot(v2,v3,v5,v7)/v1,"%")]},
{id:"pv-energy",name:"تقدير طاقة منظومة شمسية",group:"الطاقة المتجددة",formula:"E=Ppeak × PSH × PR",assumption:"تقدير يومي تقريبي من ساعات الشمس المكافئة ومعامل الأداء، لا يُعد تصميماً تنفيذياً.",source:"https://pvwatts.nrel.gov/",fields:[field("p","قدرة المصفوفة","kWp",5,.001),field("sun","ساعات شمس مكافئة","h",5,0,24),field("pr","معامل الأداء","",.8,0,1)],run:({p,sun,pr})=>[o("الطاقة اليومية",p*sun*pr,"kWh"),o("الطاقة السنوية التقديرية",p*sun*pr*365,"kWh")]},
{id:"buck",name:"محوّل Buck مثالي",group:"إلكترونيات القدرة",formula:"Vout=D Vin",assumption:"حالة مستقرة وتوصيل مستمر ومكونات مثالية؛ النموذج غير مخصص للبناء الميداني.",source:all,fields:[field("vin","جهد الدخل","V",12,.001),field("d","نسبة التشغيل","",.5,0,1)],run:({vin,d})=>[o("الخرج المثالي",vin*d,"V")]},
{id:"load-estimate",name:"تقدير حمل وطاقة فترة",group:"القدرة",formula:"Ptotal=N P; E=Ptotal t / 1000",assumption:"أحمال متماثلة وقدرة ثابتة؛ لا يمثل معامل الطلب أو تيار البدء.",source:all,fields:[{...field("n","عدد الأحمال","",10,1,100000),integer:true},field("p","قدرة الحمل","W",100),field("h","فترة التشغيل","h",5,0,8760)],run:({n,p,h})=>[o("مجموع القدرة",n*p,"W"),o("الطاقة",n*p*h/1000,"kWh")]}
);
const k=(keys,title,body,formula,source,dest)=>({keys,title,body,formula,source,dest});
D.knowledge.push(
k(["rlc","رنين","معاوقة","impedance"],"تحليل دائرة RLC","احسب المفاعلتين الحثية والسعوية ومقاومة الدائرة، ثم احسب المعاوقة المركبة. عند رنين نموذج LC المثالي تتساوى المفاعلتان.", "Z = R + j(ωL−1/ωC)",all+"alternating-current/","#calculators?tool=rlc"),
k(["thd","التوافقيات","harmonics"],"التشوه التوافقي","THD يقارن القيمة الفعالة للمكونات التوافقية بالمكوّن الأساسي. يجب بيان نطاق الترددات المقاسة.", "THD = √ΣVn²/V1",all+"alternating-current/","#calculators?tool=thd"),
k(["انزلاق","slip","محرك حثي","induction motor"],"انزلاق المحرك الحثي","في نمط المحرك يكون دوران الدوار أبطأ من المجال التزامني. راجع ظروف الحمل وبيانات اللوحة الاسمية.", "s = (ns−nr)/ns",all+"alternating-current/","#calculators?tool=slip"),
k(["transformer","محول","محولات"],"المحول المثالي","تعتمد نسبة الجهد على نسبة اللفات، ونسبة التيار عكسها في النموذج المثالي. المحول الحقيقي يتضمن فواقد وتيار مغنطة.", "V2/V1 = N2/N1",all+"alternating-current/","#calculators?tool=transformer"),
k(["plc","ladder","أتمتة","سيطرة صناعية"],"مقدمة PLC","افصل المدخلات والمخرجات عن منطق التحكم، اختبر البرنامج في المحاكاة، ثم تحقق من متطلبات الأمان الصناعي قبل التشغيل الفعلي.", "Input → logic → output","https://www.siemens.com/global/en/products/automation/topic-areas/sce.html","/sim/advanced.html?mode=plc"),
k(["bode","بود","nyquist","نيكولز","root locus","استقرارية","سيطرة"],"تحليل الاستقرار","ادرس أقطاب النظام وهوامش الاستقرار والاستجابة الزمنية. مخطط Bode يجمع مقدار الاستجابة وطورها مقابل التردد.", "G(jω)","https://www.mathworks.com/help/control/","/sim/advanced.html?mode=control"),
k(["solar","شمسي","شمسية","pv"],"تقدير الطاقة الشمسية","يمكن تقدير الإنتاج من قدرة المصفوفة وساعات الشمس المكافئة ومعامل الأداء. يلزم قياس المورد الشمسي وتحليل الأحمال والفواقد للتصميم.", "E≈Ppeak × PSH × PR","https://pvwatts.nrel.gov/","#calculators?tool=pv-energy"),
k(["buck","خافض","chopper","مقطع"],"محوّل DC-DC خافض","في الحالة المثالية ذات التوصيل المستمر يساوي متوسط جهد الخرج نسبة التشغيل مضروبة بجهد المصدر.", "Vo=D Vin",all,"#calculators?tool=buck"),
k(["research gap","فجوة بحثية","عنوان بحث","thesis"],"اختيار الفجوة البحثية","حدد السؤال، ثم ابحث عن أحدث الأدبيات ودوّن ما لم يحلّوه، والبيانات المتاحة ومعيار المقارنة. المقترح لا يثبت الجدة من دون مراجعة المصادر.", "Question → evidence → gap","https://search.crossref.org/","#projects?mode=titles"),
k(["am","fm","تضمين","modulation"],"التضمين التماثلي","يغيّر AM سعة الحامل، ويغيّر FM تردده اللحظي وفق إشارة الرسالة. اختر تردد الحامل والتضمين بحيث تتضح الفروق.", "AM: (1+m cos ωmt) cos ωct",all,"/sim/advanced.html?mode=comms")
);
const project=(id,title,tag,level,goal,requirements,steps,tests,code,link,source,image="/images/sims/sim_circuit.webp")=>({id,title,tag,level,goal,requirements,steps,tests,code,link,source,image});
const nand=D.blueprints.find(x=>x.id==="logic-lab");if(nand)nand.image="/images/sims/sim_nand.png";
D.blueprints.push(
project("rlc-resonance","تحليل رنين RLC وقياس عرض الحزمة","الدوائر · Python","متوسط","ارسم مقدار المعاوقة والتيار حول الرنين.",["R وL وC افتراضية","Python"],["حدد وحدات العناصر","احسب تردد الرنين","غيّر التردد وارسم التيار","قارن تأثير R"],"يظهر تيار الذروة قرب الرنين للنموذج المتسلسل.",`import math
R,L,C,V=100,.1,10e-6,12
f0=1/(2*math.pi*math.sqrt(L*C))
for f in [f0*.5,f0,f0*2]:
    z=math.hypot(R,2*math.pi*f*L-1/(2*math.pi*f*C))
    print(f,V/z)`,"#calculators?tool=rlc",all+"alternating-current/"),
project("machine-slip","رسم الانزلاق وتردد الدوار","المكائن · Python","متوسط","دراسة أثر سرعة الدوار في الانزلاق.",["محرك افتراضي","Python"],["اختر f وp","حدد السرعات دون ns","احسب الانزلاق وتردد الدوار","ناقش نموذج المحرك"],"عند ns يكون الانزلاق صفراً.",`f,p=50,4
ns=120*f/p
for nr in [0,1200,1400,1450,1500]:
    s=(ns-nr)/ns
    print(nr, s*100, f*s)`,"#calculators?tool=slip",all+"alternating-current/","/images/sims/vlab_machines.webp"),
project("pv-study","مقارنة إنتاج الطاقة الشمسية لسيناريوهات مختلفة","الطاقة · Python","متوسط","تقدير الطاقة ومقارنة حساسية النتيجة لساعات الشمس ومعامل الأداء.",["بيانات افتراضية","Python"],["عرّف القدرة","قارن 3 سيناريوهات","احسب اليومي","اذكر حدود التقدير"],"ينمو الناتج خطياً مع PR في النموذج المبسّط.",`p=5
for sun in [3,5,7]:
    for pr in [.7,.8,.9]:
        print(sun,pr,p*sun*pr)`,"#calculators?tool=pv-energy","https://pvwatts.nrel.gov/"),
project("harmonics","قياس THD من مركبات ترددية معروفة","القدرة · Python","متقدم","دراسة تغير التشوه عند زيادة التوافقية الثالثة.",["قيم RMS افتراضية","Python"],["حدد الأساسية","عرّف التوافقيات","احسب THD","غيّر التوافقية الثالثة"],"THD=0 عند انعدام جميع التوافقيات.",`import math
v1=10
for v3 in [0,.5,1,2]:
    print(v3,100*math.hypot(v3,.2,.1)/v1)`,"#calculators?tool=thd",all+"alternating-current/"),
project("comms-am","تحليل AM وتغير معامل التضمين","الاتصالات · Python","متوسط","توليد إشارة AM ومقارنة غلافها.",["إشارة رقمية افتراضية","Python"],["اختر تردد رسالة وحامل","احسب العينات","قارن m=0.5 و1 و1.2","فسر فرط التضمين"],"عند m>1 يعبر الغلاف صفراً.",`import math
for m in [.5,1,1.2]:
    samples=[(1+m*math.cos(2*math.pi*5*t/1000))*math.cos(2*math.pi*100*t/1000) for t in range(1000)]
    print(m,min(samples),max(samples))`,"/sim/advanced.html?mode=comms",all),
project("plc-latch","محاكاة قفل تشغيل وإيقاف منطقي","الأتمتة · Python","متوسط","دراسة منطق التثبيت Start/Stop في نموذج افتراضي فقط.",["محاكي منطق","Python"],["عرّف حالة تشغيل","حدد مدخلي Start وStop","اختبر إيقاف الأولوية","سجل جدول الحالات"],"Stop يطفئ الخرج حتى مع وجود Start.",`run=False
for start,stop in [(1,0),(0,0),(1,1),(0,0)]:
    run=(run or bool(start)) and not bool(stop)
    print(start,stop,run)`,"/sim/advanced.html?mode=plc","https://www.siemens.com/global/en/products/automation/topic-areas/sce.html"),
project("control-frequency","مقارنة استجابة التردد لنظام درجة ثانية","السيطرة · Python","متقدم","قارن Bode لنسب تخميد متنوعة.",["نموذج دالة تحويل مثالي","Python"],["حدد ωn","غيّر ζ","احسب G(jω)","قارن المقدار والطور"],"G(0)=1 للنموذج.",`import cmath,math
wn=5
for z in [.2,.7,1]:
    for w in [1,5,20]:
        g=wn**2/((1j*w)**2+2*z*wn*(1j*w)+wn**2)
        print(z,w,20*math.log10(abs(g)),math.degrees(cmath.phase(g)))`,"/sim/advanced.html?mode=control","https://www.mathworks.com/help/control/"),
project("buck-study","تحليل تأثير Duty Cycle في النموذج الخافض","إلكترونيات القدرة · Python","متوسط","دراسة العلاقة المثالية بين نسبة التشغيل والخرج.",["مصدر افتراضي","Python"],["ثبت جهد الدخل","غيّر نسبة التشغيل","ارسم الخرج","اذكر حدود النموذج"],"الخرج صفر عند D=0، ويساوي Vin عند D=1.",`vin=12
for i in range(11):
    d=i/10
    print(d,vin*d)`,"#calculators?tool=buck",all)
);
L.push({title:"تحليل السيطرة والتردد",english:"Control frequency response",stage:"4",type:"sim",url:"/sim/advanced.html?mode=control",desc:"نموذج تعليمي تفاعلي لدالة تحويل درجة ثانية؛ استجابة خطوية، Bode، Nyquist، Nichols وقيم الأقطاب."},{title:"التضمين AM وFM",english:"Analog modulation",stage:"4",type:"sim",url:"/sim/advanced.html?mode=comms",desc:"عرض الرسالة والحامل والموجة المضمّنة وضبط معامل التضمين."},{title:"منطق PLC التدريبي",english:"PLC logic trainer",stage:"shared",type:"sim",url:"/sim/advanced.html?mode=plc",desc:"محاكاة منطق تشغيل وإيقاف وتثبيت رقمي مع اختبار الحالات؛ غير متصل بأجهزة فعلية."});
})();
