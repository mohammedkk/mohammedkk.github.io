// The lecture timetable and the halls on the real site rules (firestore.rules).
import {readFileSync} from 'node:fs';
import {test,before,beforeEach,after} from 'node:test';
import {initializeTestEnvironment,assertSucceeds as yes,assertFails as no} from '@firebase/rules-unit-testing';
import {doc,getDoc,setDoc,updateDoc,deleteDoc,getDocs,collection,serverTimestamp as now} from 'firebase/firestore';
let env; const mail=u=>u==='own'?'mhmdhmazahkut@gmail.com':u+'@example.test';
const db=u=>env.authenticatedContext(u,{email:mail(u),email_verified:true,firebase:{sign_in_provider:'password'}}).firestore();
before(async()=>{env=await initializeTestEnvironment({projectId:'demo-sched-rules',firestore:{rules:readFileSync('firestore.rules','utf8')}})});
after(()=>env?.cleanup());
beforeEach(async()=>{await env.clearFirestore();await env.withSecurityRulesDisabled(async x=>{const d=x.firestore();
  for(const t of ['tch','tch2'])await setDoc(doc(d,'staff',mail(t)),{});
  for(const [g,by] of [['g1','tch'],['g2','ali']]){await setDoc(doc(d,'groups',g),{name:g,by,code:'abcdefghjk'});for(const m of [by,'sara'])await setDoc(doc(d,'groups',g,'members',m),{name:m,email:mail(m),code:'abcdefghjk'})}
})});
const S=(u,n=15)=>({rows:Array.from({length:n},()=>({t:'x',d:'2026-12-27',s:'08:30',e:'10:30',hid:'h',room:'5'})),by:u,at:now()});
const H=u=>({name:'قاعة 5',place:'',r:10,by:u,byName:u,at:now()});
test('Timetable: the group teacher writes, members read, nobody else',async()=>{
  await yes(getDoc(doc(db('sara'),'groups/g1/sched/c1')));
  await yes(setDoc(doc(db('tch'),'groups/g1/sched/c1'),S('tch'))); await yes(setDoc(doc(db('own'),'groups/g1/sched/c2'),S('own')));
  await yes(getDoc(doc(db('sara'),'groups/g1/sched/c1'))); await yes(getDoc(doc(db('own'),'groups/g1/sched/c1'))); await no(getDoc(doc(db('zed'),'groups/g1/sched/c1')));
  await no(setDoc(doc(db('sara'),'groups/g1/sched/c1'),S('sara'))); await no(setDoc(doc(db('tch2'),'groups/g1/sched/c1'),S('tch2')));
  await no(setDoc(doc(db('ali'),'groups/g2/sched/c1'),S('ali')));
  await no(setDoc(doc(db('tch'),'groups/g1/sched/c3'),S('tch'))); await no(setDoc(doc(db('tch'),'groups/g1/sched/c1'),S('tch',16)));
});
test('Halls: added by teachers, changed by whoever added them or the developer',async()=>{
  const p={lat:32.5,lng:45.8,acc:6,at:now()};
  await yes(setDoc(doc(db('tch'),'halls/a'),H('tch'))); await no(setDoc(doc(db('ali'),'halls/b'),H('ali'))); await no(setDoc(doc(db('tch2'),'halls/b'),H('tch')));
  await yes(getDocs(collection(db('sara'),'halls'))); await no(getDocs(collection(env.unauthenticatedContext().firestore(),'halls')));
  await yes(updateDoc(doc(db('tch'),'halls/a'),p)); await yes(updateDoc(doc(db('own'),'halls/a'),{r:20,at:now()}));
  await no(updateDoc(doc(db('tch2'),'halls/a'),p)); await no(updateDoc(doc(db('sara'),'halls/a'),p));
  await no(updateDoc(doc(db('tch'),'halls/a'),{lat:200,at:now()})); await no(updateDoc(doc(db('tch'),'halls/a'),{r:500,at:now()})); await no(updateDoc(doc(db('tch'),'halls/a'),{acc:900,at:now()}));
  await no(deleteDoc(doc(db('tch2'),'halls/a'))); await yes(deleteDoc(doc(db('tch'),'halls/a')));
});
test('Timetable QR: one public document per group, written by its teacher only, never listed',async()=>{
  const R=Array.from({length:15},()=>({t:'x',d:'',s:'',e:'',room:'',place:''})), P=u=>({name:'g',teacher:'t',c1:R,c2:R,by:u,at:now()}), out=env.unauthenticatedContext().firestore();
  await yes(setDoc(doc(db('tch'),'schedPub/g1'),P('tch'))); await yes(getDoc(doc(out,'schedPub/g1'))); await no(getDocs(collection(out,'schedPub'))); await no(getDocs(collection(db('sara'),'schedPub')));
  await no(setDoc(doc(db('tch2'),'schedPub/g1'),P('tch2'))); await no(setDoc(doc(db('sara'),'schedPub/g1'),P('sara'))); await no(setDoc(doc(db('ali'),'schedPub/g2'),P('ali'))); await no(setDoc(doc(out,'schedPub/g1'),P('x')));
  await no(setDoc(doc(db('tch'),'schedPub/none'),P('tch'))); await no(setDoc(doc(db('tch'),'schedPub/g1'),{...P('tch'),phone:'1'})); await yes(setDoc(doc(db('own'),'schedPub/g1'),P('own')));
  await no(deleteDoc(doc(db('sara'),'schedPub/g1'))); await yes(deleteDoc(doc(db('tch'),'schedPub/g1')));
});
