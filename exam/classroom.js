/* Teacher-only local classroom pilot. Authentication reuses the existing exam account. */
(()=>{
"use strict";
const X=window.EXAM,M=window.ClassroomModel,$=id=>document.getElementById(id);
const ar=()=>document.documentElement.dataset.lang!=="en";
const tr=(a,b)=>ar()?a:b;
const e=s=>String(s??"").replace(/[&<>"']/g,x=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[x]);
const opt=(v,t,on=false)=>'<option value="'+e(v)+'"'+(on?' selected':'')+'>'+e(t)+'</option>';
const msg=(a,b,err=false)=>{$("status").textContent=tr(a,b);$("status").style.color=err?"#d9692e":""};
const empty=(n,a,b)=>'<tr><td colspan="'+n+'" class="muted">'+e(tr(a,b))+'</td></tr>';
let state=M.initial(),uid="",key="",active="",assignment="",panel="roster";
const current=()=>state.classes.find(c=>c.id===active);
const validState=o=>o&&o.version===1&&Array.isArray(o.classes);
function save(next){
  try{localStorage.setItem(key,JSON.stringify(next));state=next;return true}
  catch(err){msg("تعذر الحفظ المحلي. لم تُحفظ التغييرات.","Local storage failed. Changes were not saved.",true);return false}
}
function change(fn){const previous={active,assignment,panel};try{
  const next=JSON.parse(JSON.stringify(state)),c=next.classes.find(x=>x.id===active);
  fn(next,c);
  if(save(next)){render();msg("حُفظ التغيير على هذا الجهاز.","Saved on this device.");return true}
  else {({active,assignment,panel}=previous);render();return false}
}catch(err){({active,assignment,panel}=previous);render();let m=err.message;msg(m==="duplicate"?"رمز الطالب موجود مسبقاً.":m==="emptygroup"?"لا يوجد طلبة في المجموعة المحددة.":m==="fullgroup"?"المجموعة ممتلئة. اختر مجموعة أخرى.":m==="grade"?"الدرجة غير صالحة أو أعلى من الدرجة الكلية.":"تحقق من البيانات المدخلة.",m==="duplicate"?"Student code already exists.":m==="emptygroup"?"No students in the selected group.":m==="fullgroup"?"This group is full. Choose another.":m==="grade"?"Mark is invalid or exceeds the maximum.":"Please check the entered values.",true);return false;}}
function selectPanel(p){panel=p;for(const n of ["roster","attendance","assignments","reports"])$("panel-"+n).hidden=n!==panel;document.querySelectorAll("[data-panel]").forEach(b=>b.setAttribute("aria-current",String(b.dataset.panel===panel)))}
const groupLabel=n=>n?tr("مجموعة "+n,"Group "+n):tr("غير موزّع","Unassigned");
const attLabel=v=>({present:tr("حاضر","Present"),absent:tr("غائب","Absent"),late:tr("متأخر","Late"),excused:tr("معذور","Excused"),"":tr("غير مسجّل","Not recorded")}[v]||v);
const taskLabel=v=>({pending:tr("لم يسلّم","Pending"),submitted:tr("سلّم","Submitted"),complete:tr("مكتمل","Complete")}[v]||v);
function groupOptions(c,value,roster=false){
  return opt(0,roster?groupLabel(0):tr("جميع الطلبة","All students"),+value===0)+Array.from({length:M.groupCount(c)+(roster?1:0)},(_,i)=>opt(i+1,groupLabel(i+1),+value===i+1)).join("");
}
function render(){
  $("active-class").innerHTML=state.classes.length?state.classes.map(c=>opt(c.id,c.name+" · "+tr("المرحلة ","Stage ")+c.stage+" · "+c.section+" · "+c.term,c.id===active)).join(""):opt("",tr("لا توجد صفوف بعد","No classrooms yet"));
  const c=current();$("workspace").hidden=!c;if(!c)return;
  const records=M.report(c),groups=new Set(c.students.map(s=>s.group).filter(Boolean)).size,graded=records.filter(s=>s.percentage!==null);
  const kpi=[[c.students.length,tr("الطلبة","Students")],[groups,tr("المجاميع","Groups")],[Object.keys(c.attendance).length,tr("أيام الحضور","Recorded days")],[c.assignments.length,tr("التجارب والتقارير","Assignments")],[graded.length?(Math.round(graded.reduce((a,b)=>a+b.percentage,0)/graded.length*10)/10)+"%":"—",tr("متوسط الطلبة المقيّمين","Mean of graded students")]];
  $("metrics").innerHTML=kpi.map(k=>'<div><b>'+e(k[0])+'</b><span>'+e(k[1])+'</span></div>').join("");
  $("roster-rows").innerHTML=c.students.map((s,i)=>'<tr><td>'+(i+1)+'</td><td>'+e(s.code)+'</td><td>'+e(s.name)+'</td><td><select data-group="'+e(s.id)+'" aria-label="'+e(tr("مجموعة "+s.name,"Group for "+s.name))+'">'+groupOptions(c,s.group,true)+'</select></td></tr>').join("")||empty(4,"لا يوجد طلبة. أضف طالباً تجريبياً.","No students. Add a demo student.");
  const dt=$("attendance-date").value,att=c.attendance[dt]||{};
  $("attendance-rows").innerHTML=c.students.map(s=>'<tr><td>'+e(s.code)+'</td><td>'+e(s.name)+'</td><td>'+e(groupLabel(s.group))+'</td><td><select data-att="'+e(s.id)+'" aria-label="'+e(tr("حضور "+s.name,"Attendance for "+s.name))+'">'+["","present","absent","late","excused"].map(v=>opt(v,attLabel(v),(att[s.id]||"")===v)).join("")+'</select></td></tr>').join("")||empty(4,"أضف طلبة أولاً.","Add students first.");
  const selectedGroup=$("assignment-group").value||0;
  $("assignment-group").innerHTML=groupOptions(c,selectedGroup);
  if(!c.assignments.some(a=>a.id===assignment))assignment=c.assignments[0]?.id||"";
  $("active-assignment").innerHTML=c.assignments.length?c.assignments.map(a=>opt(a.id,a.name+" / "+a.max,a.id===assignment)).join(""):opt("",tr("لا توجد تجارب","No assignments yet"));
  const a=c.assignments.find(x=>x.id===assignment);
  $("assignment-details").textContent=a?tr("الدرجة الكلية: ","Total marks: ")+a.max+" · "+a.assigned.length+" "+tr("طالب","students"):"";
  $("grade-rows").innerHTML=a?c.students.filter(s=>a.assigned.includes(s.id)).map(s=>{
    const g=a.grades[s.id]||{status:"pending",mark:null,feedback:""};return '<tr><td>'+e(s.code)+'</td><td>'+e(s.name)+'</td><td><select data-grade-status="'+e(s.id)+'" aria-label="'+e(tr("حالة "+s.name,"Status for "+s.name))+'">'+["pending","submitted","complete"].map(v=>opt(v,taskLabel(v),v===g.status)).join("")+'</select></td><td><input type="number" data-grade-mark="'+e(s.id)+'" min="0" max="'+e(a.max)+'" step="0.5" value="'+e(g.mark??"")+'" aria-label="'+e(tr("درجة "+s.name,"Mark for "+s.name))+'"></td><td><input type="text" data-grade-feedback="'+e(s.id)+'" maxlength="300" value="'+e(g.feedback||"")+'" aria-label="'+e(tr("ملاحظة "+s.name,"Feedback for "+s.name))+'"></td></tr>';
  }).join(""):empty(5,"أضف تجربة أو تقريراً أولاً.","Add an assignment first.");
  $("report-rows").innerHTML=records.map(r=>'<tr><td>'+e(r.name)+' <small>('+e(r.code)+')</small></td><td>'+e(groupLabel(r.group))+'</td><td>'+r.present+'</td><td>'+r.absent+'</td><td>'+r.completed+' / '+r.assigned+'</td><td>'+(r.percentage===null?"—":r.percentage+"%")+'</td></tr>').join("")||empty(6,"لا توجد بيانات بعد.","No data yet.");
  selectPanel(panel);
}
function download(rows,suffix){
  const c=current();if(!c)return;
  const blob=new Blob([M.csv(rows)],{type:"text/csv;charset=utf-8"}),u=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=u;a.download="classroom-"+c.id.slice(0,8)+"-"+suffix+".csv";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1500);
}
const val=id=>$(id).value;
const today=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Baghdad",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());$("attendance-date").value=today;
$("class-form").onsubmit=e0=>{e0.preventDefault();change(next=>{const c=M.createClass({name:val("class-name"),stage:val("class-stage"),section:val("class-section"),term:val("class-term"),groupSize:val("group-size")});next.classes.push(c);active=c.id;assignment="";panel="roster"});};
$("active-class").onchange=()=>{active=val("active-class");assignment="";render()};
$("demo").onclick=()=>change(next=>{
  const existing=next.classes.find(c=>c.demo);if(existing){active=existing.id;return}
  const c=M.createClass({name:"Control Systems — Demo",stage:4,section:"A",term:"2026–2027 / 1",groupSize:3});c.demo=true;
  for(let i=1;i<=8;i++)M.addStudent(c,{code:"DEMO-"+String(i).padStart(2,"0"),name:"Demo "+i});
  M.assignGroups(c);
  for(const s of c.students)M.markAttendance(c,today,s.id,s.code==="DEMO-03"?"absent":"present");
  const a=M.addAssignment(c,{name:"PID – sample report",max:10,group:0});M.grade(c,a.id,c.students[0].id,{status:"complete",mark:9,feedback:"Demo only"});next.classes.push(c);active=c.id;assignment=a.id;panel="roster";
});
$("student-form").onsubmit=e0=>{e0.preventDefault();if(change((_,c)=>M.addStudent(c,{code:val("student-code"),name:val("student-name")})))$("student-form").reset()};
$("auto-groups").onclick=()=>change((_,c)=>M.assignGroups(c));
$("attendance-date").onchange=render;
$("all-present").onclick=()=>change((_,c)=>c.students.forEach(s=>M.markAttendance(c,val("attendance-date"),s.id,"present")));
$("assignment-form").onsubmit=e0=>{e0.preventDefault();if(change((_,c)=>{const a=M.addAssignment(c,{name:val("assignment-name"),max:val("assignment-max"),group:val("assignment-group")});assignment=a.id}))$("assignment-name").value=""};
$("active-assignment").onchange=()=>{assignment=val("active-assignment");render()};
document.querySelectorAll("[data-panel]").forEach(b=>b.onclick=()=>selectPanel(b.dataset.panel));
$("workspace").addEventListener("change",ev=>{
  const el=ev.target,d=el.dataset;
  if(d.group)change((_,c)=>M.setGroup(c,d.group,el.value));
  else if(d.att)change((_,c)=>M.markAttendance(c,val("attendance-date"),d.att,el.value));
  else if(d.gradeStatus)change((_,c)=>M.grade(c,assignment,d.gradeStatus,{status:el.value}));
  else if(d.gradeMark)change((_,c)=>M.grade(c,assignment,d.gradeMark,{mark:el.value}));
  else if(d.gradeFeedback)change((_,c)=>M.grade(c,assignment,d.gradeFeedback,{feedback:el.value}));
});
$("roster-export").onclick=()=>{const c=current();download([["Code","Name","Group"],...c.students.map(s=>[s.code,s.name,s.group])],"roster")};
$("attendance-export").onclick=()=>{const c=current();download([["Date","Code","Name","Group","Attendance"],...Object.keys(c.attendance).sort().flatMap(dt=>c.students.map(s=>[dt,s.code,s.name,s.group,c.attendance[dt][s.id]||"not_recorded"]))],"attendance")};
$("grades-export").onclick=()=>{const c=current();download([["Assignment","Code","Name","Status","Mark","Maximum","Feedback"],...c.assignments.flatMap(a=>c.students.filter(s=>a.assigned.includes(s.id)).map(s=>[a.name,s.code,s.name,a.grades[s.id]?.status||"pending",a.grades[s.id]?.mark??"",a.max,a.grades[s.id]?.feedback||""]))],"grades")};
$("report-export").onclick=()=>{const c=current();download([["Code","Name","Group","Present","Absent","Late","Excused","Completed","Assigned","Graded","Weighted grade %"],...M.report(c).map(r=>[r.code,r.name,r.group,r.present,r.absent,r.late,r.excused,r.completed,r.assigned,r.graded,r.percentage??""])],"summary")};
window.addEventListener("classroom-language",()=>{if(uid)render()});
if(!window.firebase||!X||!X.isAdmin){$("auth-box").textContent=tr("تعذر الاتصال بنظام حسابات الامتحانات. أعد المحاولة.","Exam authentication is unavailable. Please retry.");return}
firebase.auth().onAuthStateChanged(user=>{
  $("app").hidden=true;uid="";key="";state=M.initial();active="";assignment="";for(const id of ["roster-rows","attendance-rows","grade-rows","report-rows","metrics"])$(id).innerHTML="";render();
  if(!user){X.authBox($("auth-box"),tr("ادخل بحساب الأستاذ الحالي.","Sign in with the existing teacher account."));return}
  if(!X.isAdmin(user)){$("auth-box").textContent=tr("هذه الصفحة خاصة بحساب الأستاذ المصرح له.","This page requires an authorized teacher account.");return}
  uid=user.uid;key="eehub-classroom-pilot-v1:"+uid;
  try{const saved=JSON.parse(localStorage.getItem(key));if(validState(saved))state=saved}catch(err){}
  active=state.classes[0]?.id||"";$("auth-box").innerHTML="";$("app").hidden=false;render();
});
})();
