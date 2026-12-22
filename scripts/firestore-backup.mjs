// Local read-only backup. No credentials or records belong in the GitHub repository.
import {randomBytes, scryptSync, createCipheriv, createDecipheriv} from 'node:crypto';
import {open, realpath, link, unlink, stat} from 'node:fs/promises';
import {dirname, resolve, relative, isAbsolute, basename, join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createInterface} from 'node:readline/promises';
import {Writable} from 'node:stream';
const MAGIC=Buffer.from('EEHBK001'), HEADER=36, TAG=16;
const PROJECTS=new Set(['ee-hub-59690','exam-test2026']);
const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const derive=(pass,salt)=>scryptSync(pass,salt,32,{N:65536,r:8,p:1,maxmem:128*1024*1024});
const int=(v,min,max)=>{const n=Number(v);if(!Number.isInteger(n)||n<min||n>max)throw Error('Invalid limit');return n};
const inside=(parent,child)=>{const p=relative(parent,child);return p===''||(!p.startsWith('..'+(process.platform==='win32'?'\\':'/'))&&p!=='..'&&!isAbsolute(p))};
async function writeAll(f,b){for(let i=0;i<b.length;){const {bytesWritten}=await f.write(b,i,b.length-i,null);if(!bytesWritten)throw Error('File write failed');i+=bytesWritten}}
async function password(confirm){
  if(!process.stdin.isTTY)throw Error('A local interactive terminal is required');
  const silent=new Writable({write(_chunk,_encoding,done){done()}});
  const cli=createInterface({input:process.stdin,output:silent,terminal:true});
  try {
    process.stderr.write('Backup passphrase (at least 16 characters; not echoed): ');
    const p=await cli.question('');process.stderr.write('\n');
    if([...p].length<16)throw Error('Passphrase too short');
    if(confirm){process.stderr.write('Repeat backup passphrase: ');const p2=await cli.question('');process.stderr.write('\n');if(p!==p2)throw Error('Passphrases do not match')}
    return p;
  } finally {cli.close()}
}
function accessToken(){
  const a=['auth','application-default','print-access-token'];
  const x=process.platform==='win32'?execFileSync('cmd.exe',['/d','/c','gcloud',...a],{encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:30000}):execFileSync('gcloud',a,{encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:30000});
  const token=x.trim();if(!token||/\s/.test(token))throw Error('Unable to obtain local ADC token');return token;
}
// The same readTime is used for every page (within Firestore's standard one-hour window).
export async function* documents({project,token,readTime,maxDocs=5000,fetchImpl=fetch}){
  if(!PROJECTS.has(project))throw Error('Unknown project');
  maxDocs=int(maxDocs,1,10000);
  const prefix=`projects/${project}/databases/(default)/documents/`;
  const seen=new Set();let next='',n=0;
  do {
    const url=new URL('https://firestore.googleapis.com/v1/'+prefix.slice(0,-1));
    url.searchParams.set('recursive','true');url.searchParams.set('readTime',readTime);
    url.searchParams.set('pageSize',String(Math.min(100,maxDocs-n+1)));
    if(next)url.searchParams.set('pageToken',next);
    const r=await fetchImpl(url,{headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(30000)});
    if(!r.ok)throw Error('Firestore read failed (HTTP '+r.status+'); no backup committed');
    const page=await r.json();
    if(page.documents!==undefined&&!Array.isArray(page.documents))throw Error('Unexpected response');
    for(const d of page.documents||[]){
      if(typeof d.name!=='string'||!d.name.startsWith(prefix)||!d.createTime||!d.updateTime)throw Error('Unexpected document response');
      if(++n>maxDocs)throw Error('Document limit reached: no incomplete backup committed');
      yield d; // REST typed field values, including timestamps/references/bytes, are preserved exactly.
    }
    next=page.nextPageToken||'';
    if(next){if(typeof next!=='string'||seen.has(next))throw Error('Invalid pagination');seen.add(next)}
  }while(next);
}
export async function encryptBackup({out,passphrase,project,readTime,records,maxBytes=200*1024*1024,root=ROOT}){
  if(!PROJECTS.has(project)||!isAbsolute(out)||!out.endsWith('.eehub.enc'))throw Error('Use an absolute .eehub.enc output path');
  const parent=await realpath(dirname(out));const dest=join(parent,basename(out));
  if(inside(await realpath(root),dest))throw Error('Backup must be outside the website/repository folder');
  const tmp=join(parent,'.eehub-'+randomBytes(12).toString('hex')+'.part');
  const salt=randomBytes(16),iv=randomBytes(12),header=Buffer.concat([MAGIC,salt,iv]),key=derive(passphrase,salt);
  let file,n=0,size=HEADER+TAG;
  try{
    const cipher=createCipheriv('aes-256-gcm',key,iv);cipher.setAAD(header);
    file=await open(tmp,'wx',0o600);await writeAll(file,header);
    async function line(obj){const b=Buffer.from(JSON.stringify(obj)+'\n');size+=b.length;if(size>maxBytes)throw Error('Backup size limit reached; no incomplete backup committed');await writeAll(file,cipher.update(b))}
    await line({type:'manifest',version:1,project,readTime});
    for await(const document of records){await line({type:'document',document});n++}
    await line({type:'complete',count:n});
    await writeAll(file,cipher.final());await writeAll(file,cipher.getAuthTag());await file.sync();await file.close();file=null;
    // Exclusive hard link, no overwrite and no plaintext temporary file.
    await link(tmp,dest);await unlink(tmp);return {documents:n,bytes:size};
  }finally{key.fill(0);if(file)await file.close().catch(()=>{});await unlink(tmp).catch(()=>{})}
}
// Verification authenticates the entire file and checks its manifest/footer. No records are printed or saved.
export async function verifyBackup(path,passphrase){
  const f=await open(path,'r');let key;
  try{
    const {size}=await f.stat();if(size<HEADER+TAG+1)throw Error('Invalid backup file');
    const header=Buffer.alloc(HEADER),tag=Buffer.alloc(TAG);
    if((await f.read(header,0,HEADER,0)).bytesRead!==HEADER||!header.subarray(0,8).equals(MAGIC)||
       (await f.read(tag,0,TAG,size-TAG)).bytesRead!==TAG)throw Error('Invalid backup file');
    key=derive(passphrase,header.subarray(8,24));const decipher=createDecipheriv('aes-256-gcm',key,header.subarray(24));
    decipher.setAAD(header);decipher.setAuthTag(tag);
    let pending=Buffer.alloc(0),manifest=null,footer=null,count=0;
    function consume(buf){pending=Buffer.concat([pending,buf]);if(pending.length>4*1024*1024)throw Error('Invalid backup record size');
      let k;while((k=pending.indexOf(10))!==-1){const item=JSON.parse(pending.subarray(0,k).toString('utf8'));pending=pending.subarray(k+1);
        if(!manifest){if(item.type!=='manifest'||item.version!==1||!PROJECTS.has(item.project)||!item.readTime)throw Error('Invalid manifest');manifest=item}
        else if(footer)throw Error('Unexpected record after footer');
        else if(item.type==='document'&&item.document?.name?.startsWith(`projects/${manifest.project}/databases/(default)/documents/`))count++;
        else if(item.type==='complete'&&item.count===count)footer=item;
        else throw Error('Invalid backup record');
      }
    }
    for await(const part of f.createReadStream({start:HEADER,end:size-TAG-1,highWaterMark:64*1024,autoClose:false}))consume(decipher.update(part));
    consume(decipher.final());if(pending.length||!manifest||!footer)throw Error('Incomplete backup');
    return {project:manifest.project,readTime:manifest.readTime,documents:count};
  }catch{throw Error('Verification failed: wrong passphrase, invalid or modified file')}
  finally{key?.fill(0);await f.close()}
}
function options(argv){const o={};for(let i=0;i<argv.length;i+=2){const k=argv[i];if(!['--project','--out','--max-docs','--file'].includes(k)||!argv[i+1]||o[k])throw Error('Invalid argument');o[k]=argv[i+1]}return o}
async function main(){
  const [cmd,...args]=process.argv.slice(2),o=options(args);
  if(cmd==='backup'){
    if(!PROJECTS.has(o['--project'])||!o['--out']||o['--file'])throw Error('Specify --project and --out');
    const maxDocs=int(o['--max-docs']??5000,1,10000),out=resolve(o['--out']);
    const parent=await realpath(dirname(out));if(inside(await realpath(ROOT),join(parent,basename(out))))throw Error('Backup must be outside the website/repository folder');
    try{await stat(out);throw Error('Destination exists; choose a different filename')}catch(e){if(e.code!=='ENOENT')throw e}
    const passphrase=await password(true),token=accessToken(),readTime=new Date(Date.now()-30000).toISOString(),project=o['--project'];
    const result=await encryptBackup({out,passphrase,project,readTime,records:documents({project,token,readTime,maxDocs})});
    console.log('Encrypted backup completed. Documents:',result.documents,'Bytes:',result.bytes);
    console.log('Verified:',await verifyBackup(out,passphrase));
  }else if(cmd==='verify'){
    if(!o['--file']||Object.keys(o).length!==1)throw Error('Specify --file');
    console.log('Verified:',await verifyBackup(resolve(o['--file']),await password(false)));
  }else throw Error('Use backup --project <project> --out <absolute file.eehub.enc> [--max-docs 5000] or verify --file <file.eehub.enc>');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)main().catch(e=>{console.error('Backup stopped:',e.message);process.exitCode=1});
