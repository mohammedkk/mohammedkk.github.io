// Questions, answers, "helpful" marks and what they add to the level, on the real site rules (firestore.rules).
import {readFileSync} from 'node:fs';
import {test,before,beforeEach,after} from 'node:test';
import {initializeTestEnvironment,assertSucceeds as yes,assertFails as no} from '@firebase/rules-unit-testing';
import {doc,getDoc,setDoc,updateDoc,deleteDoc,writeBatch,serverTimestamp as now} from 'firebase/firestore';
let env; const mail=u=>u==='own'?'mhmdhmazahkut@gmail.com':u+'@example.test', D=()=>Math.floor(Date.now()/864e5), Z={n:0,d:0,c:0,h:0,hd:0,hc:0,last:'',okid:''}, TX='a long enough text here';
const db=(u,v=true)=>env.authenticatedContext(u,{email:mail(u),email_verified:v,firebase:{sign_in_provider:'password'}}).firestore();
const raw=(p,x)=>env.withSecurityRulesDisabled(c=>setDoc(doc(c.firestore(),p),x));
const C=(u,x={})=>({lab:'fund',uid:u,name:u,text:TX,admin:false,created:now(),...x});
before(async()=>{env=await initializeTestEnvironment({projectId:'demo-talk-rules',firestore:{rules:readFileSync('firestore.rules','utf8')}})});
after(()=>env?.cleanup());
beforeEach(async()=>{await env.clearFirestore();await raw('staff/'+mail('tch'),{});await raw('comments/q1',{...C('sara'),exp:'e1',created:new Date()})});
const batch=(u,L)=>{const d=db(u),b=writeBatch(d);for(const [p,x,up] of L)up?b.update(doc(d,p),x):b.set(doc(d,p),x);return b.commit()};
const ans=(u,x={})=>C(u,{parent:'q1',to:'sara',...x});
test('Questions and answers: who may write what',async()=>{
  await yes(getDoc(doc(env.unauthenticatedContext().firestore(),'comments/q1')));
  await yes(setDoc(doc(db('ali'),'comments/a'),C('ali'))); await yes(setDoc(doc(db('ali'),'comments/b'),C('ali',{exp:'e3'}))); await yes(setDoc(doc(db('ali'),'comments/r'),ans('ali')));
  await no(setDoc(doc(db('ali',false),'comments/c'),C('ali'))); await no(setDoc(doc(db('ali'),'comments/c'),C('sara'))); await no(setDoc(doc(db('ali'),'comments/c'),C('ali',{tch:true}))); await yes(setDoc(doc(db('tch'),'comments/t'),ans('tch',{tch:true})));
  await no(setDoc(doc(db('ali'),'comments/c'),ans('ali',{to:'zed'}))); await no(setDoc(doc(db('ali'),'comments/c'),ans('ali',{parent:'none'}))); await no(setDoc(doc(db('ali'),'comments/c'),ans('ali',{parent:'r',to:'ali'}))); await no(setDoc(doc(db('ali'),'comments/c'),C('ali',{ok:'ali'}))); await no(setDoc(doc(db('ali'),'comments/c'),C('ali',{to:'sara'})));
  await no(updateDoc(doc(db('ali'),'comments/r'),{text:'changed'})); await no(deleteDoc(doc(db('sara'),'comments/r'))); await yes(deleteDoc(doc(db('ali'),'comments/r')));
});
test('Taking part counts once per question and at most 6 times a day',async()=>{
  const id='q1_ali',t={...Z,n:1,d:D(),c:1,last:id};
  await no(setDoc(doc(db('ali'),'talk/ali'),t)); await no(batch('ali',[['comments/'+id,ans('ali',{text:'short'})],['talk/ali',t]])); await no(batch('ali',[['comments/'+id,ans('ali')],['talk/ali',{...t,n:9}]])); await no(batch('ali',[['comments/'+id,ans('ali')],['talk/ali',{...t,h:1}]]));
  await no(batch('ali',[['comments/x',ans('ali')],['talk/ali',{...t,last:'x'}]])); await no(batch('sara',[['comments/q1_sara',ans('sara')],['talk/sara',{...t,last:'q1_sara'}]]));
  await yes(batch('ali',[['comments/'+id,ans('ali')],['talk/ali',t],['pings/sara',{k:'r',id,lab:'fund',name:'ali',at:now()}]]));
  await no(setDoc(doc(db('ali'),'talk/ali'),{...t,n:2,c:2}));
  for(let i=2;i<=6;i++)await yes(batch('ali',[['comments/n'+i,C('ali')],['talk/ali',{...t,n:i,c:i,last:'n'+i}]]));
  await no(batch('ali',[['comments/n7',C('ali')],['talk/ali',{...t,n:7,c:7,last:'n7'}]])); await no(batch('ali',[['comments/n7',C('ali')],['talk/ali',{...t,n:7,c:1,last:'n7'}]])); await yes(setDoc(doc(db('ali'),'comments/n7'),C('ali')));
  await raw('talk/ali',{...t,n:6,c:6,d:D()-1}); await yes(batch('ali',[['comments/n8',C('ali')],['talk/ali',{...t,n:7,c:1,last:'n8'}]]));
  await yes(getDoc(doc(db('sara'),'pings/sara'))); await no(getDoc(doc(db('ali'),'pings/sara'))); await no(setDoc(doc(db('zed'),'pings/sara'),{k:'r',id,lab:'fund',name:'zed',at:now()}));
});
test('Helpful: only the asker, a teacher or the developer, once, at most 3 a day',async()=>{
  for(const i of [1,2,3,4,5])await raw('comments/r'+i,{...ans('ali'),created:new Date()});
  const M=(u,i,n,x={})=>batch(u,[['comments/r'+i,{ok:u},1],['talk/ali',{...Z,h:n,hd:D(),hc:n,okid:'r'+i,...x}],['pings/ali',{k:'ok',id:'r'+i,lab:'fund',name:u,at:now()}]]);
  await no(M('ali',1,1)); await no(M('zed',1,1)); await no(updateDoc(doc(db('zed'),'comments/r1'),{ok:'zed'})); await no(setDoc(doc(db('sara'),'talk/ali'),{...Z,h:1,hd:D(),hc:1,okid:'r1'})); await no(M('sara',1,2)); await no(M('sara',1,1,{n:5}));
  await yes(M('sara',1,1)); await no(M('tch',1,2)); await yes(M('tch',2,2)); await yes(M('own',3,3)); await no(M('sara',4,4)); await yes(updateDoc(doc(db('sara'),'comments/r4'),{ok:'sara'})); await no(updateDoc(doc(db('sara'),'comments/q1'),{ok:'sara'}));
});
test('Score card: participation counts only as far as recorded',async()=>{
  await raw('users/ali',{usageMin:100}); await raw('talk/ali',{...Z,n:4,h:2});
  const c=(x,pts)=>setDoc(doc(db('ali'),'labtime',mail('ali')),{uid:'ali',app:100,lab:10,read:5,done:1,points:pts,at:now(),...x});
  await yes(c({},145)); await yes(c({talk:80},225)); await no(c({talk:110},255)); await no(c({talk:80},400));
});
