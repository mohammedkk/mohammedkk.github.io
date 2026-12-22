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
