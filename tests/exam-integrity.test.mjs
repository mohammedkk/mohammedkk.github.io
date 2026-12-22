import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
const ctx={window:{},location:{origin:'https://example.test'},TextEncoder,TextDecoder,btoa,atob,crypto:webcrypto};
vm.runInNewContext(readFileSync(new URL('../exam/exam-core.js',import.meta.url),'utf8'),ctx);
const X=ctx.window.EXAM;
const bank={questions:Array.from({length:8},(_,i)=>({id:'q'+i,x:i<4?1:2,d:i%3+1,c:i%2?'t':'p',ty:'mcq',o:['A','B'],a:1}))};
const cfg={n:6,filter:[1,2],pr:0.5,prac:null},seed='synthetic:student';
const official=Array.from(X.makePaper(bank.questions.map(({a,...q})=>q),cfg.n,seed,cfg.filter,cfg.pr),q=>q.id);
const ans=Object.fromEntries(official.map(id=>[id,1]));
test('teacher rebuilds the same official paper from approved bank',()=>{
 const g=X.assessPaper(bank,cfg,seed,official,ans);assert.equal(g.matches,true);assert.equal(g.ok,6);assert.equal(g.n,6);
});
test('truncated, duplicated, foreign or reordered client IDs never validate',()=>{
 for(const ids of [official.slice(0,1),Array(6).fill(official[0]),[...official.slice(0,5),'foreign'],official.slice().reverse()]){
  const g=X.assessPaper(bank,cfg,seed,ids,{[official[0]]:1});assert.equal(g.matches,false);assert.equal(g.n,6);assert.equal(g.ok,1);
 }
});
test('invalid answer types and rejected practical photo cannot score',()=>{
 assert.equal(X.gradeOne({ty:'tf',a:false},'bad'),0);assert.equal(X.gradeOne({ty:'tf',a:false},false),1);
 assert.equal(X.gradeOne({ty:'mcq',o:['a','b'],a:0},false),0);assert.equal(X.gradeOne({ty:'mcq',o:['a','b'],a:0},0),1);
 assert.equal(X.gradeOne({ty:'num',a:12,tol:0},'12abc'),0);assert.equal(X.gradeOne({ty:'num',a:12,tol:0},'١٢'),1);
 assert.equal(X.gradeOne({ty:'num',a:1e12,rejected:true},'1000000000000'),0);
});
test('invalid or ambiguous paper bank is held',()=>{
 assert.equal(X.assessPaper({questions:[bank.questions[0],bank.questions[0]]},cfg,seed,official,ans),null);
});
test('hybrid QR is bound to the actual authenticated document UID',()=>{
 const r={s:'examA',nm:'Synthetic Name',st:'1',d:'dev1',i:official,a:official.map(()=>1),x:0,f:'',u:'student1'};
 const pack=x=>'EXR1:'+X.packObj(x);
 assert.equal(X.decodeResult(pack(r),'examA','student1').u,'student1');
 assert.equal(X.decodeResult(pack(r),'examA','student2'),null);
 assert.equal(X.decodeResult(pack({...r,x:'bad'}),'examA','student1'),null);
 assert.equal(X.decodeResult(pack({...r,a:[] }),'examA','student1'),null);
 assert.equal(X.decodeResult(pack({...r,i:['__proto__'],a:[1]}),'examA','student1'),null);
 assert.equal(X.decodeResult(pack(r),'examB','student1'),null);
});
test('only safe raster image data enters an HTML image attribute',()=>{
 assert.equal(X.safeRaster('data:image/jpeg;base64,AQID'),'data:image/jpeg;base64,AQID');
 assert.equal(X.safeRaster('data:image/jpeg;base64,AAAA" invalid'),'');
 assert.equal(X.safeRaster('data:image/svg+xml;base64,AQID'),'');
 assert.equal(X.safeRaster('https://example.test/avatar'),'');
});

test('integrated simulator questions are rebuilt with the same seed and cannot be omitted',()=>{
 const cfg2={...cfg,prac:{none:true,sim:{lab:'fund',k:3}}};
 const ids=Array.from([...X.pracItems(cfg2.prac,seed),...X.makePaper(bank.questions,cfg2.n,seed,cfg2.filter,cfg2.pr)],q=>q.id);
 const key=X.pracKey(cfg2.prac,seed,true), all={...ans,...Object.fromEntries(Object.entries(key).map(([id,q])=>[id,q.a]))};
 const g=X.assessPaper(bank,cfg2,seed,ids,all);assert.equal(g.matches,true);assert.equal(g.n,9);assert.equal(g.ok,9);
 assert.equal(X.assessPaper(bank,cfg2,seed,ids.slice(3),all).matches,false);
});

test('digital simulator truth table tasks are reconstructed and strictly graded',()=>{
 const cfg2={...cfg,prac:{none:true,sim:{lab:'del003',k:3}}};
 const ids=Array.from([...X.pracItems(cfg2.prac,seed),...X.makePaper(bank.questions,cfg2.n,seed,cfg2.filter,cfg2.pr)],q=>q.id);
 const key=X.pracKey(cfg2.prac,seed,true), all={...ans,...Object.fromEntries(Object.entries(key).map(([id,q])=>[id,q.a]))};
 const g=X.assessPaper(bank,cfg2,seed,ids,all);assert.equal(g.matches,true);assert.equal(g.ok,9);assert.equal(X.gradeOne(key['sim-1'],key['sim-1'].a+'-'),0);
});
