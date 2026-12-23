const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),path=require('node:path');
const base=path.join(__dirname,'..'),read=p=>fs.readFileSync(path.join(base,p),'utf8');
const a=require('../assets/writing-academic.js');
test('four academic sections are distinct, with 10 format families and 15 publishers',()=>{
 assert.deepEqual(a.sections.map(x=>x[0]),['formats','references','indexes','publishers']);
 assert.equal(a.formats.length,10);assert.equal(a.publishers.length,15);assert.equal(a.styles.length,6);
 for(const f of a.formats){assert(f.links.length);for(const [key] of f.links)assert(a.LINKS[key]);}
});
test('each official resource opens via https and external links are isolated',()=>{
 for(const u of Object.values(a.LINKS))assert.equal(new URL(u).protocol,'https:');
 for(const [, ,html] of a.sections)for(const tag of html.match(/<a [^>]*target="_blank"[^>]*>/g)||[])assert.match(tag,/rel="noopener noreferrer"/);
});
test('citation examples render the six expected in-text patterns with no invented DOI',()=>{
 const expected={ieee:'[1]',apa:'(Ali & Hassan, 2025, p. 15)',vancouver:'(1)',harvard:'(Ali and Hassan, 2025, p.15)',chicago:'(Ali and Hassan 2025, 15)',mla:'(Ali and Hassan 15)'};
 for(const [style,v] of Object.entries(expected)){
  const c=a.cite(style,a.demo);assert.equal(c.inline,v);assert.match(c.ref,/2025/);assert.match(c.ref,/Example Engineering Journal/);assert.doesNotMatch(c.ref,/doi:/i);
 }
});
test('single author, optional DOI and invalid data',()=>{
 assert.equal(a.cite('apa',{...a.demo,family2:'',initial2:'',locator:''}).inline,'(Ali, 2025)');
 assert.match(a.cite('apa',{...a.demo,doi:'https://doi.org/10.1234/example'}).ref,/https:\/\/doi\.org\/10\.1234\/example$/);
 for(const d of [{doi:'not-a-doi'},{year:'2025x'},{family:''},{family2:'Hassan',initial2:''}])assert.throws(()=>a.cite('ieee',{...a.demo,...d}));
 assert.throws(()=>a.cite('unknown',a.demo));
});
test('quartile model checks all boundaries and rejects invalid input',()=>{
 for(const [rank,q] of [[1,'Q1'],[25,'Q1'],[26,'Q2'],[50,'Q2'],[51,'Q3'],[75,'Q3'],[76,'Q4'],[100,'Q4']])assert.equal(a.approximateQuartile(rank,100),q);
 for(const x of [[0,100],[101,100],[1,0],[2.3,100],['',100]])assert.throws(()=>a.approximateQuartile(...x));
});
test('writing guide loads new script before the old guide and both are cached with correct stamps',()=>{
 const html=read('writing/index.html'),list=JSON.parse(read('assets/offline-list.json')),sw=read('sw.js');
 const u=['assets/writing-academic.js','assets/writing-guide.js'].map(p=>'/'+p+'?v='+crypto.createHash('sha1').update(fs.readFileSync(path.join(base,p))).digest('hex').slice(0,8));
 assert(html.indexOf(u[0])>=0&&html.indexOf(u[0])<html.indexOf(u[1]));for(const v of u)assert(list.urls.includes(v));
 assert.deepEqual(JSON.parse(sw.match(/^const PRE=(.*);$/m)[1]),list.urls);
 assert.equal(JSON.parse(sw.match(/^const CACHE=(.*);$/m)[1]),list.cache);
 assert.equal(JSON.parse(read('assets/version.json')).cache,list.cache);
 assert.match(read('scripts/build_pages.py'),/writing-academic\.js/);
});
test('existing title, paper, report and direct links are retained; new tab navigation is accessible',()=>{
 const source=read('assets/writing-guide.js');
 for(const k of ['title','paper','report','formats','references','indexes','publishers'])assert(source.includes(k));
 assert.match(source,/aria-pressed/);assert.match(source,/hashchange/);
 for(const [, ,html] of a.sections)assert.doesNotMatch(html,/href="undefined"/);
});

test('MLA uses actual cited page, not first article page; full published names retained',()=>{
 assert.equal(a.cite('mla',{...a.demo,locator:'19'}).inline,'(Ali and Hassan 19)');
 assert.equal(a.cite('mla',{...a.demo,locator:''}).inline,'(Ali and Hassan)');
 assert.match(a.cite('mla',a.demo).ref,/Ali, Ahmad, and Mariam Hassan/);
 assert.throws(()=>a.cite('mla',{...a.demo,locator:'21'}));
});
test('IEEE and Vancouver use supplied reference number and author initials',()=>{
 assert.equal(a.cite('ieee',{...a.demo,number:'7',initial:'Ahmad Karim'}).inline,'[7]');
 assert.match(a.cite('ieee',{...a.demo,number:'7',initial:'Ahmad Karim'}).ref,/^\[7\] A\. K\. Ali/);
 assert.equal(a.cite('vancouver',{...a.demo,number:'8'}).inline,'(8)');
 assert.throws(()=>a.cite('ieee',{...a.demo,number:'0'}));
});
test('Leeds Harvard online must have DOI or URL and access date',()=>{
 assert.throws(()=>a.cite('harvard',{...a.demo,doi:'10.1234/test'}));
 assert.throws(()=>a.cite('harvard',{...a.demo,accessed:'2026-12-23'}));
 let c=a.cite('harvard',{...a.demo,doi:'10.1234/test',accessed:'2026-12-23'});
 assert.match(c.ref,/\[Online\].*\[Accessed 23 December 2026\]. Available from: https:\/\/doi.org\/10.1234\/test/);
 assert.throws(()=>a.cite('harvard',{...a.demo,doi:'10.1234/test',accessed:'2026-02-30'}));
});
test('invalid page order, unsupported link, and inconsistent source inputs rejected',()=>{
 for(const d of [{pages:'20–12'},{pages:'a-b'},{locator:'0'},{url:'javascript:alert(1)'},{url:'https://a:b@example.com'}])assert.throws(()=>a.cite('mla',{...a.demo,...d}));
});
test('Chicago and MLA retain full names and DOI punctuation',()=>{
 assert.match(a.cite('chicago',a.demo).ref,/Ali, Ahmad, and Mariam Hassan\. 2025/);
 assert.match(a.cite('mla',{...a.demo,doi:'10.1234/test'}).ref,/pp\. 12–20, https:\/\/doi\.org\/10\.1234\/test\.$/);
});
test('Ohm example recalculates from all six readings and corrected slope',()=>{
 const u=[2,4,6,8,10,12], i=[.93,1.85,2.78,3.70,4.62,5.55];
 const r=i.reduce((v,x,k)=>v+x*u[k],0)/i.reduce((v,x)=>v+x*x,0);
 assert.equal(r.toFixed(3),'2.162');
 assert.equal((100*Math.abs(r-2.18)/2.18).toFixed(2),'0.81');
 const errors=u.map((v,k)=>Math.abs(i[k]-v/2.18)/(v/2.18)*100);
 assert.deepEqual(errors.map(x=>x.toFixed(1)),['1.4','0.8','1.0','0.8','0.7','0.8']);
 const source=read('assets/writing-guide.js');assert.match(source,/2\.162 kΩ/);assert.match(source,/0\.81%/);assert.match(source,/غير معرّفة/);
});
test('training examples and policy claims are qualified',()=>{
 const source=read('assets/writing-guide.js');
 assert.match(source,/جميع قيم الدقة والفروق والزمن/);assert.match(source,/ليست نتائج منشورة/);
 assert.match(source,/ليست ذكاءً اصطناعياً/);assert.match(source,/النسبة وحدها ليست حكماً/);
 assert.match(a.sections.find(x=>x[0]==='indexes')[2],/لا يحوّل رتبة Scopus إلى مئين CiteScore/);
});
