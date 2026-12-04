/* SetSod 1.0.161 — move on-device data between origins (paithoonbeer.github.io → setsodth.github.io).
 * localStorage and IndexedDB are per-origin, so the old site packs everything into ONE Blob
 * ("SSMOVE1" file: header + JSON manifest + raw binary section) and the new site unpacks it.
 * The same Blob is either postMessage'd to a popup on the new origin (structured clone, no size copy)
 * or downloaded as a .setsod-move file and imported on the new site (fallback for iOS home-screen apps).
 * Binary values (Blob/File/ArrayBuffer/typed arrays — e.g. imported songs, Data projects) are NOT base64'd.
 * Firebase auth/cache databases are skipped on purpose: users sign in again on the new site.
 */
(function(){
'use strict';
const MAGIC='SSMOVE1\n';
const TAG='\u0000ss';
const SKIP_DB=n=>/^firebase|^firestore\//.test(n)||n==='__sstest'||n==='setsod-stem-cache'; // Data 1.0.75: the stem cache is rebuildable (can be GBs) — never moved
const SKIP_LS=k=>k==='ss-moved'||k==='ss-moved-at'||/^firebase:/.test(k);
const KNOWN_DB=['beerplayer','setsod-data-studio','bp-sfx'];
const TA=['Int8Array','Uint8Array','Uint8ClampedArray','Int16Array','Uint16Array','Int32Array','Uint32Array','Float32Array','Float64Array','BigInt64Array','BigUint64Array'];
const req=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});

async function dbNames(){
  let names=[];
  try{if(indexedDB.databases)names=(await indexedDB.databases()).map(d=>d.name).filter(Boolean)}catch(_){}
  if(!names.length){ // Firefox < 126 etc.: probe the known names without creating them
    for(const n of KNOWN_DB){const ok=await new Promise(res=>{let created=false;const r=indexedDB.open(n);
      r.onupgradeneeded=()=>{created=true;r.transaction.abort()};
      r.onsuccess=()=>{r.result.close();res(!created)};r.onerror=()=>res(false)});if(ok)names.push(n)}
  }
  return names.filter(n=>!SKIP_DB(n));
}
function openDb(name,ver){return new Promise((ok,no)=>{const r=ver?indexedDB.open(name,ver):indexedDB.open(name);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);r.onblocked=()=>no(new Error('blocked: close other SetSod tabs and try again'))})}

/* ---------- pack ---------- */
async function pack(onProgress){
  const parts=[];let off=0;const prog=onProgress||(()=>{});
  const bin=(blob,kind)=>{const r={[TAG]:'bin',o:off,n:blob.size,k:kind,t:blob.type||''};parts.push(blob);off+=blob.size;return r};
  const enc=v=>{
    if(v===null||typeof v!=='object')return typeof v==='bigint'?{[TAG]:'big',v:String(v)}:v;
    if(v instanceof Blob)return Object.assign(bin(v,v instanceof File?'file':'blob'),v instanceof File?{fn:v.name,lm:v.lastModified}:{});
    if(v instanceof ArrayBuffer)return bin(new Blob([v]),'ab');
    if(ArrayBuffer.isView(v)){const c=v.constructor&&v.constructor.name;const b=bin(new Blob([new Uint8Array(v.buffer,v.byteOffset,v.byteLength)]),TA.includes(c)?c:'Uint8Array');return b}
    if(v instanceof Date)return {[TAG]:'date',v:v.getTime()};
    if(v instanceof Map)return {[TAG]:'map',v:[...v].map(([a,b])=>[enc(a),enc(b)])};
    if(v instanceof Set)return {[TAG]:'set',v:[...v].map(enc)};
    if(Array.isArray(v))return v.map(enc);
    const o={};for(const k of Object.keys(v))o[k]=enc(v[k]);return o};
  const ls={};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k!=null&&!SKIP_LS(k))ls[k]=localStorage.getItem(k)}
  const dbs=[];let recs=0;
  for(const name of await dbNames()){
    let db;try{db=await openDb(name)}catch(e){continue}
    const D={name,version:db.version,stores:[]};
    for(const sn of Array.from(db.objectStoreNames)){
      const tx=db.transaction(sn,'readonly'),st=tx.objectStore(sn);
      const S={name:sn,keyPath:st.keyPath,autoIncrement:st.autoIncrement,indexes:Array.from(st.indexNames).map(i=>{const x=st.index(i);return {name:x.name,keyPath:x.keyPath,unique:x.unique,multiEntry:x.multiEntry}}),rows:[]};
      const [keys,vals]=await Promise.all([req(st.getAllKeys()),req(st.getAll())]);
      for(let i=0;i<vals.length;i++){S.rows.push(st.keyPath==null?[enc(keys[i]),enc(vals[i])]:[null,enc(vals[i])]);recs++}
      D.stores.push(S);prog({db:name,store:sn,records:recs,bytes:off});
    }
    db.close();dbs.push(D);
  }
  const man={v:1,from:location.origin,at:Date.now(),ls,dbs,records:recs,bytes:off};
  const mj=new Blob([JSON.stringify(man)]);
  const head=MAGIC+String(mj.size).padStart(12,'0')+'\n';
  const blob=new Blob([head,mj,...parts],{type:'application/octet-stream'});
  return {blob,summary:{keys:Object.keys(ls).length,dbs:dbs.map(d=>d.name),records:recs,bytes:off}};
}

/* ---------- unpack + restore ---------- */
async function readManifest(blob){
  const h=await blob.slice(0,MAGIC.length+13).text();
  if(!h.startsWith(MAGIC))throw new Error('ไม่ใช่ไฟล์ย้ายข้อมูล SetSod (.setsod-move)');
  const n=parseInt(h.slice(MAGIC.length,MAGIC.length+12),10);const start=MAGIC.length+13;
  const man=JSON.parse(await blob.slice(start,start+n).text());
  return {man,binStart:start+n};
}
async function restore(blob,onProgress){
  const prog=onProgress||(()=>{});
  const {man,binStart}=await readManifest(blob);
  const dec=async v=>{
    if(v===null||typeof v!=='object')return v;
    if(Array.isArray(v)){const a=[];for(const x of v)a.push(await dec(x));return a}
    const t=v[TAG];
    if(t==='bin'){const b=blob.slice(binStart+v.o,binStart+v.o+v.n,v.t);
      if(v.k==='blob')return b; if(v.k==='file')return new File([b],v.fn||'file',{type:v.t,lastModified:v.lm||Date.now()});
      const ab=await b.arrayBuffer(); if(v.k==='ab')return ab; const C=self[v.k]||Uint8Array; return new C(ab)}
    if(t==='date')return new Date(v.v); if(t==='big')return BigInt(v.v);
    if(t==='map'){const m=new Map();for(const [a,b] of v.v)m.set(await dec(a),await dec(b));return m}
    if(t==='set'){const s=new Set();for(const x of v.v)s.add(await dec(x));return s}
    const o={};for(const k of Object.keys(v))o[k]=await dec(v[k]);return o};
  const res={keys:0,dbs:[],records:0,skipped:[]};
  for(const [k,val] of Object.entries(man.ls||{})){try{localStorage.setItem(k,val);res.keys++}catch(e){res.skipped.push('localStorage '+k+': '+e.message)}}
  for(const D of man.dbs||[]){
    // open at the SAME version the old site used, so the app's own indexedDB.open(name,N) keeps working.
    // upgradeneeded fires when the DB is new or older here → create the missing stores at exactly D.version.
    const mk=d=>{for(const S of D.stores){if(d.objectStoreNames.contains(S.name))continue;
      const st=d.createObjectStore(S.name,{keyPath:S.keyPath==null?undefined:S.keyPath,autoIncrement:!!S.autoIncrement});
      for(const ix of S.indexes||[])try{st.createIndex(ix.name,ix.keyPath,{unique:ix.unique,multiEntry:ix.multiEntry})}catch(_){}}};
    const openUp=ver=>new Promise((ok,no)=>{const r=indexedDB.open(D.name,ver);r.onupgradeneeded=()=>mk(r.result);
      r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);r.onblocked=()=>no(new Error('blocked: close other SetSod tabs and try again'))});
    let db;
    try{db=await openUp(D.version)}catch(e){if(e&&e.name==='VersionError')db=await openDb(D.name);else throw e}
    if(D.stores.some(S=>!db.objectStoreNames.contains(S.name))){const v=db.version+1;db.close();db=await openUp(v)}
    for(const S of D.stores){
      if(!db.objectStoreNames.contains(S.name)){res.skipped.push(D.name+'/'+S.name);continue}
      for(const [k,v] of S.rows){ // one record per transaction: decoding Blobs is async and would auto-commit a shared tx
        const val=await dec(v),key=k==null?undefined:await dec(k);
        const tx=db.transaction(S.name,'readwrite');const st=tx.objectStore(S.name);
        if(st.keyPath==null)st.put(val,key);else st.put(val);
        await new Promise((ok,no)=>{tx.oncomplete=ok;tx.onerror=()=>no(tx.error);tx.onabort=()=>no(tx.error)});
        res.records++;if(res.records%10==0)prog(res);
      }
    }
    db.close();res.dbs.push(D.name);
  }
  try{localStorage.setItem('ss-migrated-from',JSON.stringify({from:man.from,at:man.at,done:Date.now(),records:res.records}))}catch(_){}
  // v1.0.162: tell a SetSod page that is ALREADY open on this origin (it read storage at boot) to reload: kv marker (re-checked when the app returns
  // to the front — WebKit does not always deliver storage events to backgrounded PWAs) + BroadcastChannel.
  try{if(man.dbs&&man.dbs.some(D=>D.name==='beerplayer')){const db=await openDb('beerplayer');if(db.objectStoreNames.contains('kv')){const t=db.transaction('kv','readwrite');t.objectStore('kv').put({k:'ss-mig-mark',v:Date.now()});await new Promise(ok=>{t.oncomplete=ok;t.onerror=ok;t.onabort=ok})}db.close()}}catch(_){}
  try{const bc=new BroadcastChannel('ss-move');bc.postMessage({t:'landed'});bc.close()}catch(_){}
  prog(res);return res;
}
async function hasData(){
  for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k!=null&&!SKIP_LS(k))return true}
  for(const n of await dbNames()){try{const db=await openDb(n);let any=false;
    for(const sn of Array.from(db.objectStoreNames)){if(await req(db.transaction(sn,'readonly').objectStore(sn).count())){any=true;break}}
    db.close();if(any)return true}catch(_){}}
  return false;
}
const fmt=b=>b>=1e9?(b/1e9).toFixed(2)+' GB':b>=1e6?(b/1e6).toFixed(1)+' MB':b>=1e3?Math.round(b/1e3)+' KB':b+' B';
self.SSMove={pack,restore,readManifest,hasData,fmt,MAGIC};
})();
