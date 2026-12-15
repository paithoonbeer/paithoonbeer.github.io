// SetSod Data 1.0.75 — 💾 on-device stem cache. A song that was split once opens again without splitting.
// IndexedDB 'setsod-stem-cache' (a rebuildable cache: ss-move.js skips it, the app service worker never sees it — '/data*').
// Key = sha256(the audio file's bytes) | engine (std / 💎 HQ) | model + overlap settings (fingerprint of
// stems-ai-hq-config.js for HQ) | what this machine picks (WebGPU · iOS · low memory). The model id + overlap the worker
// really used are stored with the entry (meta) — a fallback split (13.35 s → 4 s graph) is cached under the same key.
// Audio is stored as the original Float32 PCM (bit-exact to the split output — nothing quantized, added, or re-synthesised).
// A 4-min song is ~500 MB (6 stems × 2 ch × 4 bytes × 44.1 kHz). Schema c2 (IDB v2): old 16-bit (c1) entries are cleared.
// Every failure here (no IndexedDB, private mode, quota on iOS Safari, a broken entry) = "no cache": separation never breaks.
const DB='setsod-stem-cache',VER=2,CV='c2';
let dbp=null;
function db(){if(dbp)return dbp;dbp=new Promise((ok,no)=>{let r;try{r=indexedDB.open(DB,VER)}catch(e){no(e);return}
  r.onupgradeneeded=()=>{const d=r.result;if(!d.objectStoreNames.contains('meta'))d.createObjectStore('meta');if(!d.objectStoreNames.contains('pcm'))d.createObjectStore('pcm');
    if(r.oldVersion&&r.oldVersion<2){try{r.transaction.objectStore('meta').clear();r.transaction.objectStore('pcm').clear()}catch(e){}}}; // drop 16-bit c1 entries
  r.onsuccess=()=>{const d=r.result;d.onversionchange=()=>{try{d.close()}catch(e){}dbp=null};ok(d)};r.onerror=()=>no(r.error);r.onblocked=()=>no(new Error('blocked'))});
  dbp.catch(()=>{dbp=null});return dbp}
const rq=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const done=t=>new Promise((ok,no)=>{t.oncomplete=()=>ok();t.onerror=()=>no(t.error||new Error('tx'));t.onabort=()=>no(t.error||new Error('abort'))});
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
/** sha256 of the file bytes (null when crypto.subtle is missing → no cache) */
export async function fileHash(ab){try{return hex(await crypto.subtle.digest('SHA-256',ab))}catch(e){return null}}
let cfgFp=null;
/** fingerprint of stems-ai-hq-config.js (model URLs, overlap per situation, gate) — a config change = a new key */
async function hqCfg(){if(cfgFp)return cfgFp;try{const r=await fetch('stems-ai-hq-config.js',{cache:'no-cache'});const t=await r.text();cfgFp=hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t))).slice(0,12)}catch(e){cfgFp='x'}return cfgFp}
/** the settings part of the key: engine + model/overlap source + what this machine would pick */
export async function settingsSig({hq,gpu,two}){
  const IOS=/iPhone|iPad|iPod/.test(navigator.userAgent)||(/Macintosh/.test(navigator.userAgent)&&(navigator.maxTouchPoints||0)>1);
  const low=!!(navigator.deviceMemory&&navigator.deviceMemory<8);
  return hq?`hq|cfg:${await hqCfg()}|gpu:${gpu?1:0}|ios:${IOS?1:0}|low:${low?1:0}${two?'|2s:kim1':''}`:`std|htdemucs_6s.opt.fp16|ov:0.25|gpu:${gpu?1:0}`}
export const cacheKey=(hash,sig)=>CV+'|'+hash+'|'+sig;
const isF32=x=>x instanceof Float32Array;
const tick=()=>new Promise(r=>setTimeout(r,0));
/** → {meta, src, channels:[{L,R}]} or null. Old 16-bit (c1) entries are ignored. */
export async function getStems(key){try{if(!String(key||'').startsWith(CV+'|'))return null;
  const d=await db();const meta=await rq(d.transaction('meta').objectStore('meta').get(key));if(!meta||!meta.n||meta.fmt&&meta.fmt!=='f32')return null;
  const t=d.transaction('pcm'),st=t.objectStore('pcm'),ch=[];
  for(let k=0;k<meta.src.length;k++){const p=await rq(st.get(key+'|'+k));if(!p||!isF32(p.L)||!isF32(p.R)||p.L.length!==meta.n||p.R.length!==meta.n)return null;ch.push(p)}
  const out=[];for(const p of ch){out.push({L:new Float32Array(p.L),R:new Float32Array(p.R)});await tick()}
  try{meta.used=Date.now();const t2=d.transaction('meta','readwrite');t2.objectStore('meta').put(meta,key)}catch(e){}
  return{meta,src:meta.src,channels:out}}catch(e){return null}}
async function del(d,key,nsrc){const t=d.transaction(['meta','pcm'],'readwrite');t.objectStore('meta').delete(key);for(let k=0;k<(nsrc||6);k++)t.objectStore('pcm').delete(key+'|'+k);await done(t)}
async function list(){const d=await db();const t=d.transaction('meta'),s=t.objectStore('meta');const [ks,vs]=await Promise.all([rq(s.getAllKeys()),rq(s.getAll())]);
  return ks.map((k,i)=>({key:k,...vs[i]})).filter(m=>String(m.key||'').startsWith(CV+'|')&&(!m.fmt||m.fmt==='f32'))}
const isQuota=e=>e&&(e.name==='QuotaExceededError'||/quota|space|storage/i.test(e.message||''));
/** store the stems (Float32 L/R per stem, bit-exact). Evicts the oldest songs to stay under ~45 % of the quota; quota errors → false.
 *  Never throws. */
export async function putStems(key,info,channels){let d;try{d=await db()}catch(e){return{ok:false,why:'no-idb'}}
  const n=channels[0].L.length,bytes=channels.length*2*n*4;
  try{const est=navigator.storage&&navigator.storage.estimate?await navigator.storage.estimate():null;
    if(est&&est.quota){const cap=est.quota*0.45;let all=(await list()).sort((a,b)=>(a.used||0)-(b.used||0)),tot=all.reduce((s,m)=>s+(m.bytes||0),0);
      if(bytes>cap)return{ok:false,why:'too-big'};
      while(all.length&&tot+bytes>cap){const m=all.shift();await del(d,m.key,(m.src||[]).length);tot-=m.bytes||0}}}catch(e){}
  try{for(let k=0;k<channels.length;k++){const c=channels[k],v={fmt:'f32',L:c.L,R:c.R||c.L};const t=d.transaction('pcm','readwrite');t.objectStore('pcm').put(v,key+'|'+k);await done(t);await tick()}
    const meta={...info,n,bytes,fmt:'f32',at:Date.now(),used:Date.now()};const t=d.transaction('meta','readwrite');t.objectStore('meta').put(meta,key);await done(t);return{ok:true,bytes}}
  catch(e){try{await del(d,key,channels.length)}catch(_){}return{ok:false,why:isQuota(e)?'quota':String(e&&e.message||e)}}}
/** {songs, bytes} of the stem cache */
export async function usage(){try{const a=await list();return{songs:a.length,bytes:a.reduce((s,m)=>s+(m.bytes||0),0),list:a.map(m=>({title:m.title,bytes:m.bytes,model:m.model,ov:m.ov,hq:m.hq}))}}catch(e){return{songs:0,bytes:0,list:[],err:1}}}
export async function clearStems(){try{const d=await db();const t=d.transaction(['meta','pcm'],'readwrite');t.objectStore('meta').clear();t.objectStore('pcm').clear();await done(t);return true}catch(e){return false}}
/** the AI models already on this machine (Cache API 'bp-ai-models-v4', written by the split workers) */
export async function modelUsage(){try{if(!self.caches)return{n:0,bytes:0};const c=await caches.open('bp-ai-models-v4');const ks=await c.keys();let b=0;
  for(const k of ks){const r=await c.match(k);if(!r)continue;const l=+r.headers.get('content-length');b+=l>0?l:(await r.blob()).size}return{n:ks.length,bytes:b}}catch(e){return{n:0,bytes:0}}}
export async function clearModels(){try{await caches.delete('bp-ai-models-v4');try{localStorage.removeItem('ssd-hq-dl')}catch(e){}return true}catch(e){return false}}
export const fmtMB=b=>b>=1073741824?(b/1073741824).toFixed(1)+' GB':Math.round(b/1048576)+' MB';
