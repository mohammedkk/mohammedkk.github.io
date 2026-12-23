const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const support=require("../hub/support.js");
const read=p=>fs.readFileSync(path.join(__dirname,"..",p),"utf8");
test("all support categories have useful steps and valid internal destinations",()=>{
  assert.equal(Object.keys(support.topics).length,10);
  for(const [id,topic] of Object.entries(support.topics)){
    assert(topic.steps.length>=3);
    assert(topic.links.every(([name,url])=>name&&url.startsWith("/")&&!url.startsWith("//")));
    assert(support.guide(id).includes(topic.label));
  }
  assert(support.guide("__proto__").includes(support.topics.other.label));
});
test("support report is local, bounded and links to the existing public contact channel",()=>{
  const text="خطأ & رسالة\ntest";
  assert(support.composer("login",text).includes(text));
  assert(support.composer("files","a".repeat(1000)).includes("a".repeat(800)));
  assert(!support.composer("files","a".repeat(1000)).includes("a".repeat(801)));
  assert.match(support.render(),/href="\/#contact"/);
  assert(!support.render().includes("mailto:"));
});
test("AI prompt is explicit about no account access and not sending sensitive data",()=>{
  assert.match(support.composer("lab","مثال",true),/لا تفترض الوصول/);
  assert.match(support.render(),/لا يوجد اتصال آلي معه/);
  assert.match(support.render(),/noopener noreferrer/);
});
test("project panel and links lead to support, existing title generator, and writing guide",()=>{
  const html=support.projectBanner();
  assert.match(html,/mode=titles/);
  assert.match(html,/mode=support&amp;topic=project/);
  assert.match(html,/writing\/#report/);
  support.configure("project");assert.match(support.render(),/value="project" selected/);
});
test("homepage promotion, shared nav and support script included in all hub entry points",()=>{
  assert.match(read("assets/sitenav.js"),/class="home-assist"/);
  assert.match(read("assets/sitenav.js"),/mountHomeSupport/);
  assert.match(read("assets/sitenav.js"),/site-support-shortcut/);
  assert.match(read("assets/sitenav.js"),/mode=support/);
  for(const entry of ["hub/index.html",...["assistant","projects","labs","calculators","components","news","research","references"].map(n=>"hub/"+n+"/index.html")]){
    const s=read(entry);assert(s.indexOf("/hub/support.js?v=")>0);assert(s.indexOf("/hub/support.js?v=")<s.indexOf("/hub/pro.js?v="));
  }
});
test("support assets are present in both offline manifests",()=>{
  const list=JSON.parse(read("assets/offline-list.json"));
  const sw=read("sw.js");
  assert(list.urls.includes("/hub/support.js"));
  assert(list.urls.some(u=>u.startsWith("/hub/support.js?v=")));
  const match=sw.match(/^const PRE=(.*);$/m);
  assert.deepEqual(JSON.parse(match[1]),list.urls);
  assert.equal(JSON.parse(read("assets/version.json")).cache,list.cache);
});
test("support answers real questions in Iraqi Arabic, not only by category",()=>{
  const top=q=>(support.answer(q)[0]||{f:{id:"—"}}).f.id;
  assert.equal(top("كيفي اضيف طلاب واجعلهم كطلابي"),"class-add");
  assert.equal(top("شلون اسوي شعبة واضيف بيها طلابي"),"class-add");
  assert.equal(top("كيف انضم لشعبة الاستاذ"),"class-join");
  assert.equal(top("حسابي يطلع مستخدم وانا طالب"),"verify-stu");
  assert.equal(top("ابي اوثق حسابي كاستاذ"),"verify-tch");
  assert.equal(top("المحاكي ما ينفتح يقول حسابك تجريبي"),"sim-locked");
  assert.equal(top("وثقت الرقم بالواتساب ويطلب مرة ثانية"),"phone");
  assert.equal(top("الشريحة ما تشتغل بالتقنيات"),"del003");
  assert.equal(top("نسيت كلمة السر"),"password");
  assert.equal(top("وين درجاتي"),"marks");
  assert.equal(top("How do I add students to my class"),"class-add");
  assert.deepEqual(support.answer("مرحبا"),[]);
  assert.match(support.answerHTML("كيفي اضيف طلاب"),/إنشاء شعبة/);
  for(const f of support.faq){assert(f.a.length>=3,f.id);assert(f.links.every(([n,u])=>n&&u.startsWith("/")&&!u.startsWith("//")),f.id);}
});


const {supportCases,engineeringCases}=require("./assistant-scenarios.cjs");
global.window={};require("../hub/pro-data.js");const knowledge=window.HubData.knowledge;delete global.window;
for(const [q,id,url] of supportCases)test("technical support: "+q,()=>{
  const f=support.answer(q)[0]?.f;
  assert.equal(f?.id,id);assert(f.links.some(l=>l[1]===url));assert(f.a.length>=3);
  assert.match(support.answerHTML(q),/الإجابة/);
});
for(const [q,id,terms] of engineeringCases)test("engineering assistant: "+q,()=>{
  const f=support.engineeringAnswer(q,knowledge);
  assert.equal(f?.id,id);for(const term of terms)assert([f.title,f.body,f.formula].join(" ").includes(term),term);
});
const holdout=[
 ["بوردات المختبر وين الحجز","booking"],["اللوحة عاطلة واريد أبلغ المسؤول","device-fault"],
 ["الاستاذ عطاني رمز الشعبة","class-join"],["كيف استرجع كلمة المرور","password"],
 ["ما اكدر احمل الكتاب PDF","download-policy"],["ما يظهر جرس الاشعارات","notify"],
 ["How can I book a lab board?","booking"],["اريد اغير صورة الملف الشخصي","messages"],
 ["ما يشتغل المحاكي وحسابي غير موثق","sim-locked"],["وين رابط مختبر السلامة؟","safety"],
 ["أريد رابط التواصل مع المطور","contact"],["الشاشة بيضة بالموقع","offline-page"],
 ["اريد اشوف بيانات الطلاب من غير صلاحية","permission"]
];
for(const [q,id] of holdout)test("alternative wording: "+q,()=>{
 assert.equal(support.answer(q)[0]?.f.id,id);
 assert.equal(support.engineeringAnswer(q,knowledge)?.id,id);
});
test("alternative engineering calculations and boundary conditions",()=>{
 const queries=[
 ["احسب RC: R=4.7 kohm C=100 nF","0.00047 ثانية"],
 ["احسب التيار V=24 V R=8 ohm","3 A"],
 ["محوله مثالية Np=500 Ns=250 Vp=120","60 V"],
 ["احسب القدرة ثلاثية الطور V=380 V I=20 A PF=0.9","11.8472 kW"],
 ["احسب RC R=0 ohm C=50 uF","اكتب R"],
 ["احسب التيار V=12 V R=0 ohm","المقاومة موجبة"],
 ["احسب RC R=2000 C=50","وحدة ohm"],
 ["احسب القدرة ثلاثية الطور V=400 V I=10 A PF=2","بين 0 و1"]
 ];
 for(const [q,expected] of queries)assert(support.engineeringAnswer(q,knowledge)?.body.includes(expected),q);
 assert.equal(support.engineeringAnswer("واذا R=4 kohm",knowledge,"احسب RC R=2 kohm C=50 uF").body.includes("0.2 ثانية"),true);
 assert.equal(support.engineeringAnswer("ما هو لون كوكب مجهول 123؟",knowledge),null);
 assert.deepEqual(support.answer("مرحبا"),[]);
});
test("assistant renders local answers first; provider only when separately requested",()=>{
 const pro=read("hub/pro.js");const ask=pro.slice(pro.indexOf("function ask(q)"),pro.indexOf("function aiFollow"));
 assert.match(ask,/engineeringAnswer/);assert.doesNotMatch(ask,/aiFollow\(q\)/);
 assert.match(pro,/id="ask-gemini"/);
 assert.match(support.render(),/data-support-example/);
});
