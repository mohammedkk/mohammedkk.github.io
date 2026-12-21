/* Navigation within this official engineering hub. */
(()=>{
"use strict";
const KEY="ee-hub-history-v1",MARK="eeHistoryV3";
let mem=null,view=null;
const read=()=>{try{return JSON.parse(sessionStorage.getItem(KEY))||mem}catch{return mem}};
const write=x=>{mem=x;try{sessionStorage.setItem(KEY,JSON.stringify(x))}catch{}};
const random=()=>Date.now().toString(36)+Math.random().toString(36).slice(2);
const isLocal=url=>{try{return new URL(url,location.href).origin===location.origin}catch{return false}};
const nav=window.navigation;
const modern=!!(nav?.currentEntry && typeof nav.entries==="function");
function fallback(){
 let saved=read(), marker=history.state?.[MARK];
 if(marker&&saved?.id===marker.id){write({...saved,pos:marker.pos,url:location.href});return marker}
 const referrerLocal=document.referrer&&isLocal(document.referrer);
 const timing=performance.getEntriesByType("navigation")[0]?.type;
 if(!saved||(!marker&&history.length<=1)||(!marker&&timing==="back_forward"))saved={id:random(),pos:0,max:0,url:location.href};
 else if(!marker && (saved.url!==location.href||referrerLocal)) {const pos=saved.pos+1;saved={...saved,pos,max:pos,url:location.href}}
 else if(marker&&saved.id!==marker.id){saved={id:marker.id,pos:marker.pos,max:marker.pos,url:location.href}}
 saved.url=location.href;write(saved);
 try{history.replaceState({...history.state,[MARK]:{id:saved.id,pos:saved.pos}}, "",location.href)}catch{}
 return {id:saved.id,pos:saved.pos};
}
function availability(){
 if(modern){const entry=nav.currentEntry;const entries=nav.entries();const i=entries.findIndex(x=>x.key===entry.key);
 return {back:i>0&&isLocal(entries[i-1]?.url),forward:i>=0&&i+1<entries.length&&isLocal(entries[i+1]?.url)}}
 const marker=fallback(),s=read();return {back:marker.pos>0,forward:marker.pos<(s?.max??marker.pos)};
}
function update(){
 const a=availability();if(!view?.isConnected)return;
 view.querySelector('[data-history-back]').disabled=!a.back;
 view.querySelector('[data-history-forward]').disabled=!a.forward;
}
function go(dir){
 const a=availability();if(!a[dir])return;
 if(modern){try{const result=nav[dir]();result?.finished?.catch(()=>{});return}catch{}}
 if(dir==="back")history.back();else history.forward();
}
function currentLab(){
 const p=location.pathname.replace(/\/index\.html$/,"/").replace(/\.html$/,"").replace(/\/$/,"");
 return window.HubLabCatalog?.find(x=>x.url.replace(/\.html$/,"").replace(/\/$/,"")===p);
}
const stages={"1":"المرحلة الأولى","2":"المرحلة الثانية","3":"المرحلة الثالثة","4":"المرحلة الرابعة","6":"الدورات","shared":"مختبرات وأدوات مشتركة"};
function mount(target){
 if(!target)return;
 let old=document.getElementById("ee-history-nav");if(old)old.remove();
 view=document.createElement("nav");view.id="ee-history-nav";view.className="ee-history-nav";view.dir="rtl";view.setAttribute("aria-label","التنقل داخل البوابة");
 const lab=currentLab(),legacy=target===document.body;
 view.innerHTML='<div class="ee-history-controls"><button type="button" data-history-back aria-label="رجوع خطوة للصفحة السابقة" title="الرجوع إلى الصفحة السابقة">رجوع</button><button type="button" data-history-forward aria-label="تقدم خطوة للصفحة التالية" title="التقدم إلى الصفحة التالية">تقدم</button>'+(legacy?'<a href="/">الرئيسية</a><a href="/hub/#labs'+(lab?'?stage='+encodeURIComponent(lab.stage):'')+'">'+(lab?'المختبرات · '+stages[lab.stage]:'المختبرات')+'</a>':'')+'</div>'+(legacy?'<span class="ee-site-label">بوابة الهندسة الكهربائية</span>':'');
 view.querySelector("[data-history-back]").onclick=()=>go("back");
 view.querySelector("[data-history-forward]").onclick=()=>go("forward");
 if(target===document.body)target.prepend(view);else target.append(view);
 update();
}
if(!modern)fallback();
window.addEventListener("pageshow",update);
window.addEventListener("popstate",update);
window.addEventListener("hashchange",update);
if(modern)nav.addEventListener("currententrychange",update);
window.HubNav={mount,update};
if(!(document.getElementById("app")&&["/hub/","/hub/index.html","/hub"].includes(location.pathname)))mount(document.body);
})();
