// SetSod Data 1.0.89 (named stems-ai-* so the app service worker never caches it) — 💎+ stage 1: Mel-Band RoFormer VOCALS.
// Weights: Kimberley Jensen (KimberleyJSN/melbandroformer, MIT); ONNX fp16 export by audiojs/mel-roformer (MIT), pinned revision.
// Contract (model card): input mix_spec [1,4,1025,801] = L re · L im · R re · R im; output stems_spec [1,4,1025,801] = the VOCALS spectrum,
// same channel order. STFT/iSTFT run outside the graph: n_fft 2048, hop 441, Hann 2048 (periodic), centre + reflect, not normalised.
// One run = 8 s (352 800 samples @ 44.1 kHz); segments every 4 s, faded over 0.8 s. Only the song's own spectrum is cut by the model
// (the vocals it returns are taken as-is; the page makes "everything else" = song − vocals, so the two always add back to the song).
// Same message protocol as stems-ai-hq-worker.js (dl · load · ready · sepStart · prog · stem · done · err), one stem: 'vocals'.
const ORT='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';
const MODEL='https://huggingface.co/audiojs/mel-roformer/resolve/c1aba02c00a0bee852d6754fe6ede8164f90a4b3/mel-roformer.fp16.onnx';
const BYTES=464050097;
const NF=2048,HOP=441,FB=NF/2+1,C=352800,T=Math.floor(C/HOP)+1,STEP=176400,FADE=35280,PAD=C-STEP;
let ort,sess,ep;
async function model(url,len0){const c=await caches.open('bp-ai-models-v4');let r=await c.match(url);
  if(r){postMessage({t:'load',cached:1,mb:Math.round(len0/1048576)});const b=new Uint8Array(await r.arrayBuffer());if(b.length===len0)return b;await c.delete(url)}
  const n=await fetch(url);if(!n.ok)throw Error('model '+n.status);const len=+n.headers.get('content-length')||len0;
  const rd=n.body.getReader(),out=new Uint8Array(len);let got=0,lastT=0;
  for(;;){const{done,value}=await rd.read();if(done)break;if(got+value.length>out.length)throw Error('model size');out.set(value,got);got+=value.length;
    const now=performance.now();if(now-lastT>120||got>=len){lastT=now;postMessage({t:'dl',p:got/len,got,len,mb:Math.round(len0/1048576)})}}
  if(got!==len0)throw Error('model incomplete '+got);
  try{await c.put(url,new Response(new Blob([out])))}catch(e){postMessage({t:'log',m:'cache put failed: '+e.message});postMessage({t:'nocache'})}
  return out}
async function init(o){if(sess)return;ort=await import(o.ort||ORT+(o.wasmOnly?'ort.wasm.min.mjs':'ort.webgpu.min.mjs'));ort.env.wasm.wasmPaths=o.ortBase||ORT;
  ort.env.wasm.numThreads=self.crossOriginIsolated?Math.min(8,navigator.hardwareConcurrency||4):1;
  const url=o.model||MODEL,len=o.bytes||BYTES;const buf=await model(url,len);const t=performance.now();postMessage({t:'load',mb:Math.round(len/1048576)});
  for(const e of(o.eps||['webgpu','wasm'])){try{sess=await ort.InferenceSession.create(buf,{executionProviders:[e],graphOptimizationLevel:'all',enableMemPattern:false,enableCpuMemArena:false});ep=e;break}catch(x){postMessage({t:'log',m:e+' failed: '+x.message})}}
  if(!sess)throw Error('no backend');postMessage({t:'ready',ep,loadMs:performance.now()-t,src:['vocals'],model:'melband-kim',mb:Math.round(len/1048576)})}
/* ---- radix-2 FFT (in place, N=2048) ---- */
const rev=new Uint32Array(NF),cosT=new Float64Array(NF/2),sinT=new Float64Array(NF/2);
{const b=Math.log2(NF);for(let i=0;i<NF;i++){let r=0;for(let j=0;j<b;j++)r|=((i>>j)&1)<<(b-1-j);rev[i]=r}for(let i=0;i<NF/2;i++){cosT[i]=Math.cos(2*Math.PI*i/NF);sinT[i]=Math.sin(2*Math.PI*i/NF)}}
function fft(re,im,inv){for(let i=0;i<NF;i++){const j=rev[i];if(j>i){let t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t}}
  for(let s=2;s<=NF;s<<=1){const h=s>>1,st=NF/s;for(let i=0;i<NF;i+=s)for(let k=0;k<h;k++){const c=cosT[k*st],sn=inv?sinT[k*st]:-sinT[k*st];
    const a=i+k,b=a+h,xr=re[b]*c-im[b]*sn,xi=re[b]*sn+im[b]*c;re[b]=re[a]-xr;im[b]=im[a]-xi;re[a]+=xr;im[a]+=xi}}}
const win=new Float64Array(NF);for(let i=0;i<NF;i++)win[i]=0.5-0.5*Math.cos(2*Math.PI*i/NF);
const fre=new Float64Array(NF),fim=new Float64Array(NF);
/** chunk [2][C] → SR/SI [2,1025,T] (rows 0..FB-1 = L, FB..2FB-1 = R; torch.stft centre=True reflect, not normalised) */
function stft(xL,xR,SR,SI){const P=NF/2,get=(x,j)=>{if(j<0)j=-j;else if(j>=C)j=2*(C-1)-j;return x[j]};
  for(let t=0;t<T;t++){const o=t*HOP-P;for(let i=0;i<NF;i++){fre[i]=get(xL,o+i)*win[i];fim[i]=get(xR,o+i)*win[i]}fft(fre,fim,false);
    for(let k=0;k<FB;k++){const k2=(NF-k)%NF,zr=fre[k],zi=fim[k],wr=fre[k2],wi=fim[k2];
      SR[k*T+t]=0.5*(zr+wr);SI[k*T+t]=0.5*(zi-wi);
      SR[(FB+k)*T+t]=0.5*(zi+wi);SI[(FB+k)*T+t]=-0.5*(zr-wr)}}}
const OLN=NF+HOP*(T-1),olL=new Float64Array(OLN),olR=new Float64Array(OLN),wsq=new Float64Array(OLN);
for(let t=0;t<T;t++)for(let i=0;i<NF;i++)wsq[t*HOP+i]+=win[i]*win[i];
function istft(OR,OI,outL,outR){olL.fill(0);olR.fill(0);const bR=FB*T;
  for(let t=0;t<T;t++){for(let k=0;k<FB;k++){const ar=OR[k*T+t],ai=OI[k*T+t],br=OR[bR+k*T+t],bi=OI[bR+k*T+t];
      fre[k]=ar-bi;fim[k]=ai+br;if(k>0&&k<NF/2){fre[NF-k]=ar+bi;fim[NF-k]=-ai+br}}
    fft(fre,fim,true);const o=t*HOP;for(let i=0;i<NF;i++){const w=win[i]/NF;olL[o+i]+=fre[i]*w;olR[o+i]+=fim[i]*w}}
  const P=NF/2;for(let i=0;i<C;i++){const d=wsq[P+i]>1e-10?wsq[P+i]:1;outL[i]=olL[P+i]/d;outR[i]=olR[P+i]/d}}
const FT=FB*T;
function bad(y){let nf=0,pk=0;for(let i=0;i<y.length;i+=7){const v=y[i];if(!Number.isFinite(v))nf++;else{const a=v<0?-v:v;if(a>pk)pk=a}}return nf>0||pk>1e5}
async function sep(L,R){const N=L.length,n=Math.max(1,Math.ceil(N/STEP)),t0=performance.now();
  const fade=new Float32Array(C);for(let i=0;i<C;i++)fade[i]=Math.min(1,(i+1)/FADE,(C-i)/FADE);
  const a=new Float32Array(N),b=new Float32Array(N),wt=new Float32Array(N);
  const xL=new Float32Array(C),xR=new Float32Array(C),SR=new Float32Array(2*FT),SI=new Float32Array(2*FT),X=new Float32Array(4*FT),OR=new Float32Array(2*FT),OI=new Float32Array(2*FT),oL=new Float32Array(C),oR=new Float32Array(C);
  const inName=sess.inputNames[0],outName=sess.outputNames[0];
  for(let c=0;c<n;c++){const s=c*STEP-PAD;xL.fill(0);xR.fill(0);
    for(let i=0;i<C;i++){const j=s+i;if(j>=0&&j<N){xL[i]=L[j];xR[i]=R[j]}}
    stft(xL,xR,SR,SI);
    X.set(SR.subarray(0,FT),0);X.set(SI.subarray(0,FT),FT);X.set(SR.subarray(FT),2*FT);X.set(SI.subarray(FT),3*FT);
    const r=await sess.run({[inName]:new ort.Tensor('float32',X,[1,4,FB,T])});const Y=r[outName].data;
    if(bad(Y))throw Error('Kim vocals chunk not finite');
    OR.set(Y.subarray(0,FT),0);OR.set(Y.subarray(2*FT,3*FT),FT);OI.set(Y.subarray(FT,2*FT),0);OI.set(Y.subarray(3*FT,4*FT),FT);
    istft(OR,OI,oL,oR);
    for(let i=0;i<C;i++){const j=s+i;if(j<0||j>=N)continue;a[j]+=oL[i]*fade[i];b[j]+=oR[i]*fade[i];wt[j]+=fade[i]}
    postMessage({t:'prog',p:(c+1)/n,ms:performance.now()-t0,ep,c:c+1,n})}
  for(let i=0;i<N;i++){const w=wt[i]||1;a[i]/=w;b[i]/=w}return[a,b]}
onmessage=async({data:d})=>{try{await init(d.opt||{});if(d.L){const N=d.L.length,sr=d.sr||44100;
  postMessage({t:'sepStart',n:N,sec:N/sr,sr,src:['vocals'],chunks:Math.max(1,Math.ceil(N/STEP)),model:'melband-kim'});
  const[L,R]=await sep(d.L,d.R);postMessage({t:'stem',i:0,name:'vocals',L,R,n:N},[L.buffer,R.buffer]);postMessage({t:'done',src:['vocals'],n:N,sr})}
}catch(e){postMessage({t:'err',m:String(e&&e.message||e)})}};
