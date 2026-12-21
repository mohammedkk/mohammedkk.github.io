window.HubOfficialData=(()=>{
const parse=(html,name)=>{const m=html.match(new RegExp("const "+name+"\\s*=\\s*(\\[.*?\\]);","s"));if(!m)throw Error("missing "+name);return JSON.parse(m[1])};
const key=n=>JSON.stringify([n[0],n[3],n[4]]);
let source;const homepage=()=>source??=(fetch("/index.html",{cache:"no-cache"}).then(r=>{if(!r.ok)throw Error("homepage");return r.text()}));
async function news(fallback){try{const [a,b]=await Promise.all([homepage(),fetch("/hub/news-review.json")]);if(!b.ok)throw Error("news");const html=a,reviews=new Map((await b.json()).map(n=>[JSON.stringify(n.key),n.row]));let rows=parse(html,"news").map(n=>{n=reviews.get(key(n))||n;return [...n.slice(0,8),n[8]||{},"الطاقة"]});for(const [name,label] of [["discoveries","الاكتشافات"],["deptnews","أخبار الأقسام"],["mobility","السيارات الكهربائية والتقنيات"]]){for(const a of parse(html,name)){const [d,domain,u,ar,en,t,te]=name==="discoveries"?a:[a[0],...a.slice(2)];rows.push([d,"",domain,u,ar,en,t,te,{},label])}}const seen=new Set;return rows.filter(n=>{const k=n[3]+"|"+n[4];if(seen.has(k))return false;seen.add(k);return true})}catch{return fallback}}
async function projects(fallback){try{const m=(await homepage()).match(/const P=(\[.*?\]);/s);if(!m)throw Error();const tags=new Map(fallback.map(x=>[x.id,x.tags]));return JSON.parse(m[1]).map(([id,ar,en])=>({id,ar,en,tags:tags.get(id)||["other"]}))}catch{return fallback}}
return {news,projects};
})();
