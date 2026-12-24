// Evaluation points (Plus), promotion requests and the score card on the real site rules (firestore.rules).
import {readFileSync} from 'node:fs';
import {test,before,beforeEach,after} from 'node:test';
import {initializeTestEnvironment,assertSucceeds as yes,assertFails as no} from '@firebase/rules-unit-testing';
import {doc,getDoc,setDoc,updateDoc,deleteDoc,getDocs,collection,query,where,writeBatch,serverTimestamp as now} from 'firebase/firestore';
let env; const mail=u=>u==='own'?'mhmdhmazahkut@gmail.com':u+'@example.test', S=mail('sara');
const db=u=>env.authenticatedContext(u,{email:mail(u),email_verified:true,firebase:{sign_in_provider:'password'}}).firestore();
before(async()=>{env=await initializeTestEnvironment({projectId:'demo-merit-rules',firestore:{rules:readFileSync('firestore.rules','utf8')}})});
after(()=>env?.cleanup());
beforeEach(async()=>{await env.clearFirestore();await env.withSecurityRulesDisabled(async x=>{const d=x.firestore();for(const t of ['tch','tch2'])await setDoc(doc(d,'staff',mail(t)),{});await setDoc(doc(d,'users/sara'),{usageMin:100})})});
const M=(plus,last,gone='',x={})=>({uid:'sara',plus,boost:0,lv:0,last,gone,at:now(),...x});
const P=(u,x={})=>({em:S,uid:'sara',name:'s',cls:'c',reason:'r',by:u,byEmail:mail(u),byName:u,at:now(),...x});
const give=(u,id,n,x,em=S)=>{const d=db(u),b=writeBatch(d);b.set(doc(d,'merits',em),M(n,id,'',x));b.set(doc(d,'plus',id),P(u,{em}));return b.commit()};
const take=(u,id,n,last)=>{const d=db(u),b=writeBatch(d);b.set(doc(d,'merits',S),M(n,last,id));b.delete(doc(d,'plus',id));return b.commit()};
test('Plus: a teacher gives any number, record and count together',async()=>{
  await yes(give('tch','p1',1)); await yes(give('tch2','p2',2)); await yes(give('tch','p3',3));
  await no(give('tch','p4',9)); await no(give('sara','p5',4)); await no(give('zed','p5',4)); await no(give('tch','p6',4,{boost:500})); await no(give('tch','p6',4,{lv:3}));
  await no(setDoc(doc(db('tch'),'merits',S),M(4,'p9'))); await no(setDoc(doc(db('tch'),'plus/p9'),P('tch'))); await no(give('tch','q1',1,{},mail('tch')));
  await yes(getDoc(doc(db('sara'),'merits',S))); await no(getDoc(doc(db('zed'),'merits',S)));
  await yes(getDocs(query(collection(db('sara'),'plus'),where('em','==',S)))); await no(getDocs(collection(db('sara'),'plus'))); await yes(getDocs(query(collection(db('tch'),'plus'),where('em','==',S))));
});
test('Plus: only its giver or the developer takes it back',async()=>{
  await yes(give('tch','p1',1)); await yes(give('tch2','p2',2));
  await no(take('tch2','p1',1,'p2')); await no(deleteDoc(doc(db('tch'),'plus/p1'))); await no(take('sara','p1',1,'p2')); await yes(take('tch','p1',1,'p2')); await yes(take('own','p2',0,'p2'));
});
test('Promotion: a teacher asks, only the developer decides',async()=>{
  const q=(u,lv,x={})=>({em:S,uid:'sara',name:'s',cls:'c',lv,reason:'r',by:u,byEmail:mail(u),byName:u,status:'new',at:now(),...x}), R=u=>doc(db(u),'promoReqs',S);
  await no(setDoc(R('sara'),q('sara',2))); await no(setDoc(R('tch'),q('tch',4))); await no(setDoc(R('tch'),q('tch',2,{status:'ok'}))); await yes(getDoc(R('tch'))); await yes(setDoc(R('tch'),q('tch',3)));
  await no(setDoc(R('tch2'),q('tch2',2))); await no(updateDoc(R('tch'),{status:'ok',done:now()})); await no(getDoc(R('sara')));
  await no(setDoc(doc(db('tch'),'merits',S),M(0,'','',{boost:800,lv:3})));
  const d=db('own'),b=writeBatch(d);b.set(doc(d,'merits',S),M(0,'','',{boost:800,lv:3}));b.update(doc(d,'promoReqs',S),{status:'ok',done:now()});await yes(b.commit());
  await yes(setDoc(R('tch2'),q('tch2',2))); await yes(updateDoc(R('own'),{status:'no',done:now()})); await yes(give('tch','p1',1,{boost:800,lv:3}));
});
test('Score card: extras count only as far as the merits say',async()=>{
  const c=(x,pts)=>setDoc(doc(db('sara'),'labtime',S),{uid:'sara',app:100,lab:10,done:1,points:pts,at:now(),...x});
  await yes(c({},140)); await no(c({plus:1},200)); await yes(give('tch','p1',1)); await yes(give('tch','p2',2));
  await yes(c({plus:2},260)); await no(c({plus:3},320)); await no(c({plus:2},500)); await no(c({plus:2,boost:300},560)); await yes(c({},140));
});
