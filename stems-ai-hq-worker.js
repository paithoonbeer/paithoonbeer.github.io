// SetSod Data 1.0.41 (named stems-ai-* so the app service worker never caches it, like stems-ai-worker.js) — คุณภาพสูง (high-quality) AI stem splitter: BS-RoFormer-SW 6-stem via onnxruntime-web.
// Model: jarredou/BS-ROFO-SW-Fixed, ONNX export by elicwhite/bs-roformer-sw-6stem-onnx (code MIT; the weights were
// re-hosted without a stated license — the owner accepted this, t347u). Same message protocol and stem names as
// stems-ai-worker.js (htdemucs_6s), so lanes / mute / ✂ / guide / export work unchanged.
// Graph: STFT outside (n_fft 2048, hop 512, periodic Hann, centre/reflect), 4 s chunks (176400 samples, T=345),
// output [1,6,2,1025,T] masked spectra in the order bass·drums·other·vocals·guitar·piano.
// Data 1.0.71: on a WebGPU desktop the same weights at their native 13.35 s context (koidn/bs-roformer-sw-onnx, fp32, 'mask4'
// contract below) — much closer to loopmastering's split; anything else, or if it fails, the 4 s graph above.
const ORT='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';
const MODEL='https://huggingface.co/elicwhite/bs-roformer-sw-6stem-onnx/resolve/a744f80957374e1735ad70fa122670b7961da8cc/bs_roformer_sw_6stem_fp16.onnx';
const MODEL_BYTES=352778874;
// Data 1.0.71 (MUS-26 stage 2): settings live in stems-ai-hq-config.js (model choice, overlap per situation, absent-stem gate)
let CFG={models:{},overlap:{},gate:{}};try{importScripts('stems-ai-hq-config.js');CFG=self.HQ_CFG||CFG}catch(e){postMessage({t:'log',m:'HQ config not loaded: '+e.message})}
const IOS=/iPhone|iPad|iPod/.test(navigator.userAgent)||(/Macintosh/.test(navigator.userAgent)&&(navigator.maxTouchPoints||0)>1);
const LOWMEM=!!(navigator.deviceMemory&&navigator.deviceMemory<(CFG.lowMemGB||8));
const NF=2048,HOP=512,FB=NF/2+1;
// Chunk size comes from the graph (static shapes): 4 s = 176400 samples, T=345 frames (the hosted model). A longer-context
// export (e.g. 8 s = 352800, T=690) can be passed as opt.model + opt.bytes + opt.chunk — see setC().
let C=176400,T=345;
// Data 1.0.71 — chunk overlap is a setting (opt.ov: 0.25 / 0.5 / 0.75; else stems-ai-hq-config.js by situation). More overlap = every sample is the average of
// more model views (less seam/edge error; closer to the reference split in our fingerprint test), at 1.33× / 2× / 4× the
// chunk count per second of audio. Memory per chunk is the same for every overlap (chunk size is fixed by the graph).
const OVS=[0.25,0.5,0.75];
function autoOv(){const o=CFG.overlap||{};const v=IOS?o.ios:LOWMEM?o.lowMem:ep==='webgpu'?o.webgpu:o.wasm;return OVS.includes(+v)?+v:0.25}
function plan(N,ov){ov=OVS.includes(+ov)?+ov:autoOv();const STEP=Math.round(C*(1-ov)),OVL=C-STEP,FADE=Math.min(OVL,C/2,(MINFO&&MINFO.fade)||C)|0;
  return{ov,STEP,OVL,FADE,n:Math.max(1,Math.ceil(N/STEP))}}
const MORDER=['bass','drums','other','vocals','guitar','piano'];   // model output order
const SRC=['drums','bass','other','vocals','guitar','piano'];      // what the page expects (same as htdemucs_6s)
const MAP=SRC.map(k=>MORDER.indexOf(k)),NS=6;
let ort,sess,ep,MBUF=null,wasmSess=null,MINFO=null;
// Two graph contracts (same BS-RoFormer SW-Fixed weights):
//  'spec'  — elicwhite 4 s fp16: spec_real/spec_imag [1,2,1025,T] → out_spec_real/imag [1,6,2,1025,T] (masked spectra)
//  'mask4' — koidn 13.35 s fp32: stft_chunk [4100,T] (rows 4k..4k+3 = reL imL reR imR) → masks [4100,6,T] complex masks;
//            stem = mask × song spectrum, DC bin zeroed (koidn/bs-roformer-sw-onnx config.json). Only the mask is new —
//            the stem is still the song's own spectrum (no phase invented, nothing added back).
const sw4Info=()=>{const b=(CFG.models||{}).sw4||{};return{id:'sw4',url:b.url||MODEL,bytes:b.bytes||MODEL_BYTES,chunk:b.chunk||176400,mb:b.mb||336,contract:'spec'}};
/** which graph: opt.model (+bytes, chunk) wins (tests / page override); else the config's model when hosted, the machine
 *  is not iOS / low-memory and (per config) runs on WebGPU — 13.35 s fp32 chunks need ~3× the working memory of 4 s and are
 *  too slow on CPU; else the 4 s graph. */
function pickModel(o){if(o.model)return{id:'opt',url:o.model,bytes:o.bytes,chunk:o.chunk||176400,contract:o.contract||'spec',fade:o.fade,mb:o.mb};
  const M=CFG.models||{},w=M[CFG.model],gpu=(o.eps||['webgpu'])[0]==='webgpu'&&!o.wasmOnly;
  if(!o.noBig&&w&&w.url&&w.bytes&&!IOS&&!LOWMEM&&(gpu||!w.gpuOnly))return{id:CFG.model,url:w.url,bytes:w.bytes,chunk:w.chunk,contract:w.contract||'spec',fade:w.fade,mb:w.mb,gpuOnly:!!w.gpuOnly};
  return sw4Info()}
// Data 1.0.75: progress phases for the page — 'dl' (bytes done/total, ~8×/s), 'load' (reading the cached model / creating
// the session), then 'sepStart' + 'prog' (chunk c/n). The model itself stays in the Cache API ('bp-ai-models-v4').
async function model(url,BYTES=MODEL_BYTES){const c=await caches.open('bp-ai-models-v4');let r=await c.match(url);
  if(r){postMessage({t:'load',cached:1,mb:Math.round(BYTES/1048576)});const b=new Uint8Array(await r.arrayBuffer());if(b.length===BYTES)return b;await c.delete(url)}
  const n=await fetch(url);if(!n.ok)throw Error('model '+n.status);const len=+n.headers.get('content-length')||BYTES;
  const rd=n.body.getReader(),out=new Uint8Array(len);let got=0,lastT=0;
  for(;;){const{done,value}=await rd.read();if(done)break;if(got+value.length>out.length)throw Error('model size');out.set(value,got);got+=value.length;
    const now=performance.now();if(now-lastT>120||got>=len){lastT=now;postMessage({t:'dl',p:got/len,got,len,mb:Math.round(BYTES/1048576)})}}
  if(got!==BYTES)throw Error('model incomplete '+got);
  try{await c.put(url,new Response(new Blob([out])))}catch(e){postMessage({t:'log',m:'cache put failed (no space?) — will download again next time: '+e.message});postMessage({t:'nocache'})}
  return out}
async function init(o){if(sess)return;if(!ort){ort=await import(o.ort||ORT+(o.wasmOnly?'ort.wasm.min.mjs':'ort.webgpu.min.mjs'));ort.env.wasm.wasmPaths=o.ortBase||ORT;
  ort.env.wasm.numThreads=self.crossOriginIsolated?Math.min(8,navigator.hardwareConcurrency||4):1}
  const mc=pickModel(o);if(mc.chunk!==C)setC(mc.chunk);MINFO=mc;
  let buf;try{buf=await model(mc.url,mc.bytes)}catch(e){if(mc.id==='sw4'||mc.id==='opt')throw e;return fallback(o,'download: '+e.message)}
  MBUF=buf;const t=performance.now();postMessage({t:'load',model:mc.id,mb:mc.mb||Math.round(mc.bytes/1048576)});
  // the big graph runs on WebGPU only (gpuOnly): if WebGPU can't take it, use the 4 s graph instead of a CPU run of 1 h+
  const eps=mc.gpuOnly?['webgpu']:(o.eps||['webgpu','wasm']);
  for(const e of eps){try{sess=await ort.InferenceSession.create(buf,{executionProviders:[e],graphOptimizationLevel:'all',enableMemPattern:false,enableCpuMemArena:false});ep=e;break}catch(x){postMessage({t:'log',m:e+' failed: '+x.message})}}
  if(!sess){if(mc.id!=='sw4'&&mc.id!=='opt')return fallback(o,'no backend for '+mc.id);throw Error('no backend')}
  postMessage({t:'ready',ep,threads:ort.env.wasm.numThreads,loadMs:performance.now()-t,src:SRC,hq:1,model:MINFO.id,chunk:C,ios:IOS,lowMem:LOWMEM,mb:mc.mb||Math.round(mc.bytes/1048576)})}
/** small-GPU fallback: the big graph could not load or run → tell the page, which starts a fresh worker with opt.noBig
 *  (the hosted 4 s graph: same stems, same sound path). A fresh worker = a clean WebAssembly heap (it never shrinks). */
async function fallback(o,why){postMessage({t:'log',m:'HQ '+(MINFO&&MINFO.id)+' → sw4: '+why});
  try{sess&&sess.release&&await sess.release()}catch(e){}sess=null;wasmSess=null;MBUF=null;
  postMessage({t:'fallback',from:MINFO&&MINFO.id,why,restart:1});const e=Error('HQ fallback');e.hqFallback=1;throw e}
/* ---- radix-2 FFT (in place, N=2048) ---- */
const rev=new Uint32Array(NF),cosT=new Float64Array(NF/2),sinT=new Float64Array(NF/2);
{const b=Math.log2(NF);for(let i=0;i<NF;i++){let r=0;for(let j=0;j<b;j++)r|=((i>>j)&1)<<(b-1-j);rev[i]=r}for(let i=0;i<NF/2;i++){cosT[i]=Math.cos(2*Math.PI*i/NF);sinT[i]=Math.sin(2*Math.PI*i/NF)}}
function fft(re,im,inv){for(let i=0;i<NF;i++){const j=rev[i];if(j>i){let t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t}}
  for(let s=2;s<=NF;s<<=1){const h=s>>1,st=NF/s;for(let i=0;i<NF;i+=s)for(let k=0;k<h;k++){const c=cosT[k*st],sn=inv?sinT[k*st]:-sinT[k*st];
    const a=i+k,b=a+h,xr=re[b]*c-im[b]*sn,xi=re[b]*sn+im[b]*c;re[b]=re[a]-xr;im[b]=im[a]-xi;re[a]+=xr;im[a]+=xi}}}
const win=new Float64Array(NF);for(let i=0;i<NF;i++)win[i]=0.5-0.5*Math.cos(2*Math.PI*i/NF); // periodic Hann (torch.hann_window)
const fre=new Float64Array(NF),fim=new Float64Array(NF);
/** chunk [2][C] → spec_real/spec_imag [1,2,1025,T] (torch.stft centre=True reflect, not normalised) */
function stft(xL,xR,SR,SI){const P=NF/2,get=(x,j)=>{if(j<0)j=-j;else if(j>=C)j=2*(C-1)-j;return x[j]};
  for(let t=0;t<T;t++){const o=t*HOP-P;for(let i=0;i<NF;i++){fre[i]=get(xL,o+i)*win[i];fim[i]=get(xR,o+i)*win[i]}fft(fre,fim,false);
    for(let k=0;k<FB;k++){const k2=(NF-k)%NF,zr=fre[k],zi=fim[k],wr=fre[k2],wi=fim[k2];
      SR[k*T+t]=0.5*(zr+wr);SI[k*T+t]=0.5*(zi-wi);           // L = (Z[k]+conj Z[N-k])/2
      SR[(FB+k)*T+t]=0.5*(zi+wi);SI[(FB+k)*T+t]=-0.5*(zr-wr)}}} // R = (Z[k]-conj Z[N-k])/2i
/** masked spectra of one stem (offset into [6,2,1025,T]) → time [2][C] (torch.istft centre=True) */
let olL,olR,wsq;
function setC(c){C=c;T=Math.floor(C/HOP)+1;const n=NF+HOP*(T-1);olL=new Float64Array(n);olR=new Float64Array(n);wsq=new Float64Array(n);
  for(let t=0;t<T;t++)for(let i=0;i<NF;i++)wsq[t*HOP+i]+=win[i]*win[i]}
setC(C);
function istft(OR,OI,base,outL,outR){olL.fill(0);olR.fill(0);const bL=base,bR=base+FB*T;
  for(let t=0;t<T;t++){for(let k=0;k<FB;k++){const ar=OR[bL+k*T+t],ai=OI[bL+k*T+t],br=OR[bR+k*T+t],bi=OI[bR+k*T+t];
      fre[k]=ar-bi;fim[k]=ai+br;if(k>0&&k<NF/2){fre[NF-k]=ar+bi;fim[NF-k]=-ai+br}}   // Z = L + iR (Hermitian parts)
    fft(fre,fim,true);const o=t*HOP;for(let i=0;i<NF;i++){const w=win[i]/NF;olL[o+i]+=fre[i]*w;olR[o+i]+=fim[i]*w}}
  const P=NF/2;for(let i=0;i<C;i++){const d=wsq[P+i]>1e-10?wsq[P+i]:1;outL[i]=olL[P+i]/d;outR[i]=olR[P+i]/d}}
function bad(y){let nf=0,pk=0;for(let i=0;i<y.length;i+=7){const v=y[i];if(!Number.isFinite(v))nf++;else{const a=v<0?-v:v;if(a>pk)pk=a}}return nf>0||pk>1e4}
async function runChunk(SR,SI){if(MINFO.contract==='mask4')return runMask4(SR,SI);
  const feed=s=>s.run({spec_real:new ort.Tensor('float32',SR,[1,2,FB,T]),spec_imag:new ort.Tensor('float32',SI,[1,2,FB,T])}).then(r=>[r.out_spec_real.data,r.out_spec_imag.data]);
  let y;try{y=await feed(sess)}catch(e){if(ep==='wasm')throw e;postMessage({t:'log',m:'HQ '+ep+' run failed → wasm: '+e.message});
    sess=await ort.InferenceSession.create(MBUF,{executionProviders:['wasm'],graphOptimizationLevel:'all',enableMemPattern:false});ep='wasm';y=await feed(sess)}
  if((bad(y[0])||bad(y[1]))&&ep!=='wasm'){postMessage({t:'log',m:'HQ chunk bad on '+ep+' → retry wasm'});
    try{if(!wasmSess)wasmSess=await ort.InferenceSession.create(MBUF,{executionProviders:['wasm'],graphOptimizationLevel:'all',enableMemPattern:false});y=await feed(wasmSess)}catch(e){postMessage({t:'log',m:'wasm retry failed: '+e.message})}}
  for(const a of y)if(bad(a))for(let i=0;i<a.length;i++)if(!Number.isFinite(a[i]))a[i]=0;
  return y}
// 'mask4' graph: pack [4100,T], run, apply the complex masks to the song's own spectrum (SR/SI), DC bin = 0.
// Returns the same [6,2,1025,T] masked-spectra layout (in model order) as the 'spec' graph, so istft()/sep() are unchanged.
let X4=null,YR=null,YI=null;
async function runMask4(SR,SI){const n4=4*FB*T;if(!X4||X4.length!==n4){X4=new Float32Array(n4);YR=new Float32Array(6*2*FB*T);YI=new Float32Array(6*2*FB*T)}
  for(let k=0;k<FB;k++){const r=4*k*T;for(let t=0;t<T;t++){const a=k*T+t,b=(FB+k)*T+t;X4[r+t]=SR[a];X4[r+T+t]=SI[a];X4[r+2*T+t]=SR[b];X4[r+3*T+t]=SI[b]}}
  const feed=s=>s.run({stft_chunk:new ort.Tensor('float32',X4,[4*FB,T])}).then(r=>r.masks.data);
  let m=await feed(sess);
  if(bad(m))throw Error('HQ mask4 chunk not finite');
  for(let j=0;j<6;j++)for(let ch=0;ch<2;ch++){const ob=(j*2+ch)*FB*T;
    for(let k=0;k<FB;k++){const mr=((4*k+2*ch)*6+j)*T,mi=((4*k+2*ch+1)*6+j)*T,sb=(ch*FB+k)*T;
      for(let t=0;t<T;t++){const xr=SR[sb+t],xi=SI[sb+t],ar=m[mr+t],ai=m[mi+t],o=ob+k*T+t;
        if(k===0){YR[o]=0;YI[o]=0}else{YR[o]=ar*xr-ai*xi;YI[o]=ar*xi+ai*xr}}}}
  return[YR,YI]}
async function sep(L,R,ov){const N=L.length,{STEP,OVL,FADE,n}=plan(N,ov),pad=OVL;
  const fade=new Float32Array(C);for(let i=0;i<C;i++)fade[i]=Math.min(1,(i+1)/FADE,(C-i)/FADE);
  const out=SRC.map(()=>[new Float32Array(N),new Float32Array(N)]),wt=new Float32Array(N),t0=performance.now();
  const xL=new Float32Array(C),xR=new Float32Array(C),SR=new Float32Array(2*FB*T),SI=new Float32Array(2*FB*T),oL=new Float32Array(C),oR=new Float32Array(C);
  for(let c=0;c<n;c++){const s=c*STEP-pad;xL.fill(0);xR.fill(0);
    for(let i=0;i<C;i++){const j=s+i;if(j>=0&&j<N){xL[i]=L[j];xR[i]=R[j]}}
    stft(xL,xR,SR,SI);const[OR,OI]=await runChunk(SR,SI);
    for(let k=0;k<NS;k++){istft(OR,OI,MAP[k]*2*FB*T,oL,oR);const a=out[k][0],b=out[k][1];
      for(let i=0;i<C;i++){const j=s+i;if(j<0||j>=N)continue;a[j]+=oL[i]*fade[i];b[j]+=oR[i]*fade[i]}}
    for(let i=0;i<C;i++){const j=s+i;if(j>=0&&j<N)wt[j]+=fade[i]}
    postMessage({t:'prog',p:(c+1)/n,ms:performance.now()-t0,ep,c:c+1,n})}
  for(const st of out)for(const o of st)for(let i=0;i<N;i++)o[i]/=wt[i]||1;return out}
onmessage=async({data:d})=>{try{await init(d.opt||{});if(d.L){
  const N=d.L.length,sr=d.sr||44100;
  const pl=plan(N,d.opt&&d.opt.ov);
  postMessage({t:'sepStart',n:N,sec:N/sr,sr,src:SRC,hq:1,ov:pl.ov,chunks:pl.n,model:MINFO.id,chunk:C});
  let o;try{o=await sep(d.L,d.R,pl.ov)}catch(e){if(!MINFO||MINFO.id==='sw4'||MINFO.id==='opt')throw e;
    await fallback(d.opt||{},'run: '+(e&&e.message||e))}
  const g=d.opt&&d.opt.gate!=null?{on:!!d.opt.gate,peakDb:CFG.gate&&CFG.gate.peakDb||-50}:(CFG.gate||{});
  if(g.on){const lim=Math.pow(10,(g.peakDb||-50)/20);for(let k=0;k<NS;k++){let pk=0;for(const ch of o[k])for(let i=0;i<ch.length;i++){const a=ch[i]<0?-ch[i]:ch[i];if(a>pk)pk=a}
    if(pk<lim){for(const ch of o[k])ch.fill(0);postMessage({t:'log',m:'HQ gate: '+SRC[k]+' peak '+(20*Math.log10(pk+1e-12)).toFixed(1)+' dBFS → silence'})}}}
  for(let k=0;k<NS;k++){const L=o[k][0],R=o[k][1];postMessage({t:'stem',i:k,name:SRC[k],L,R,n:N},[L.buffer,R.buffer])}
  postMessage({t:'done',src:SRC,n:N,sr,hq:1});
}}catch(e){if(e&&e.hqFallback)return;postMessage({t:'err',m:String(e&&e.message||e)})}};
