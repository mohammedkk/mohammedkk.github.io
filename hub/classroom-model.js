/* Pure classroom domain functions. Local pilot; no student data is sent to a server. */
(function(root){
  "use strict";
  const id = () => typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : "c-"+Date.now().toString(36)+"-"+Math.random().toString(36).slice(2);
  const text = (v,max) => String(v??"").trim().slice(0,max);
  const integer = (v,min,max) => Number.isInteger(+v)&&+v>=min&&+v<=max;
  const dateValid = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s+"T00:00:00Z").toISOString().slice(0,10)===s;
  const initial = () => ({version:1,classes:[]});
  function createClass(input){
    const name=text(input.name,80),section=text(input.section,30),term=text(input.term,50);
    if(!name||!section||!term||!integer(input.stage,1,4)||!integer(input.groupSize,1,20))throw Error("class");
    return {id:id(),name,section,term,stage:+input.stage,groupSize:+input.groupSize,shift:["صباحي","مسائي"].includes(input.shift)?input.shift:"صباحي",boards:integer(input.boards,1,100)?+input.boards:10,students:[],attendance:{},assignments:[]};
  }
  function addStudent(c,input){
    const code=text(input.code,30),name=text(input.name,70);
    if(!code||!name)throw Error("student");
    if(c.students.some(s=>s.code.toLowerCase()===code.toLowerCase()))throw Error("duplicate");
    if(c.students.length>=500)throw Error("capacity");
    const s={id:id(),code,name,group:0};c.students.push(s);return s;
  }
  function assignGroups(c){ c.students.forEach((s,i)=>{s.group=Math.floor(i/c.groupSize)+1});return c.students; }
  function groupCount(c){return Math.max(1,Math.ceil(c.students.length/c.groupSize),...c.students.map(s=>s.group||0));}
  function setGroup(c,sid,group){
    if(!integer(group,0,groupCount(c)+1))throw Error("group");
    const s=c.students.find(x=>x.id===sid);if(!s)throw Error("student");
    if(+group&&c.students.filter(x=>x.id!==sid&&x.group===+group).length>=c.groupSize)throw Error("fullgroup");
    s.group=+group;
  }
  function markAttendance(c,dt,sid,status){
    if(!dateValid(dt)||!c.students.some(s=>s.id===sid)||!["","present","absent","late","excused"].includes(status))throw Error("attendance");
    if(!c.attendance[dt])c.attendance[dt]={};
    if(status)c.attendance[dt][sid]=status;else delete c.attendance[dt][sid];
    if(!Object.keys(c.attendance[dt]).length)delete c.attendance[dt];
  }
  function addAssignment(c,input){
    const name=text(input.name,100),max=+input.max,group=+input.group;
    if(!name||!Number.isFinite(max)||max<1||max>1000||!integer(group,0,groupCount(c)))throw Error("assignment");
    // Keep the original assignment roster stable even if students change groups later.
    const assigned=c.students.filter(s=>!group||s.group===group).map(s=>s.id);
    if(!assigned.length)throw Error("emptygroup");
    const a={id:id(),name,max,group,assigned,grades:{}};c.assignments.push(a);return a;
  }
  function grade(c,aid,sid,changes){
    const a=c.assignments.find(x=>x.id===aid);
    if(!a||!a.assigned.includes(sid))throw Error("assignment");
    const v={status:"pending",mark:null,feedback:"",...a.grades[sid],...changes};
    if(!["pending","submitted","complete"].includes(v.status))throw Error("grade");
    if(v.mark===""||v.mark==null)v.mark=null;
    else{v.mark=+v.mark;if(!Number.isFinite(v.mark)||v.mark<0||v.mark>a.max)throw Error("grade");}
    v.feedback=text(v.feedback,300);
    a.grades[sid]=v;return v;
  }
  function report(c){
    return c.students.map(s=>{
      const attendance=Object.values(c.attendance).map(d=>d[s.id]).filter(Boolean);
      const assignments=c.assignments.filter(a=>a.assigned.includes(s.id));
      const graded=assignments.filter(a=>a.grades[s.id]?.mark!=null);
      const earned=graded.reduce((n,a)=>n+a.grades[s.id].mark,0),possible=graded.reduce((n,a)=>n+a.max,0);
      return {code:s.code,name:s.name,group:s.group,present:attendance.filter(v=>v==="present").length,absent:attendance.filter(v=>v==="absent").length,late:attendance.filter(v=>v==="late").length,excused:attendance.filter(v=>v==="excused").length,completed:assignments.filter(a=>a.grades[s.id]?.status==="complete").length,assigned:assignments.length,graded:graded.length,percentage:possible?Math.round(earned/possible*1000)/10:null};
    });
  }
  const csv = rows => "\uFEFF"+rows.map(row=>row.map(x=>{let s=String(x??"");if(/^[\t\r\n ]*[=+@-]/.test(s)||/^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';}).join(",")).join("\r\n");
  const API={initial,createClass,addStudent,assignGroups,groupCount,setGroup,markAttendance,addAssignment,grade,report,csv,dateValid};
  if(typeof module!=="undefined"&&module.exports)module.exports=API;else root.ClassroomModel=API;
})(typeof window!=="undefined"?window:this);

