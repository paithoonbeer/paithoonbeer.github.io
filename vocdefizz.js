/** Gentle dynamic de-fizz for a vocal or chorus stem.
 *  Same recipe as the reference vocdefizz.py: STFT 2048/256, cut only where
 *  7–16 kHz is hot versus the whole frame, ramp starts at 6 kHz so 1–4 kHz stays put.
 *  tgt = −22 dB HF share, max cut 5 dB. Chorus stays natural — this is a shelf, not a vocoder. */
export async function vocDefizzLR(Lin, Rin, sr, opt){
  opt=opt||{};
  const tgt=opt.tgt!=null?+opt.tgt:-22, mx=opt.mx!=null?+opt.mx:5;
  const n=Lin.length|0;
  const L=Lin, R=Rin&&Rin.length===n?Rin:Lin;
  if(!n||!(sr>0))return {L:Float32Array.from(L), R:Float32Array.from(R)};
  const NF=2048, H=256, bins=NF/2+1, pad=NF>>1;
  const win=new Float32Array(NF);
  for(let i=0;i<NF;i++)win[i]=0.5-0.5*Math.cos((2*Math.PI*i)/NF);
  const ramp=new Float32Array(bins);
  const hf=new Uint8Array(bins);
  for(let k=0;k<bins;k++){
    const f=k*sr/NF;
    hf[k]=f>=7000&&f<16000?1:0;
    const r=(f-6000)/3000;
    ramp[k]=r<0?0:r>1?1:r;
  }
  const nFrames=1+Math.floor(n/H);
  const cut=new Float32Array(nFrames);
  const re=new Float64Array(NF), im=new Float64Array(NF);
  function load(ch, t){
    const start=t*H-pad;
    for(let i=0;i<NF;i++){
      const j=start+i;
      re[i]=(j>=0&&j<n?ch[j]:0)*win[i];
      im[i]=0;
    }
  }
  function fft(inv){
    const N=NF;
    for(let i=1,j=0;i<N;i++){
      let bit=N>>1;
      for(;j&bit;bit>>=1)j^=bit;
      j^=bit;
      if(i<j){let t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t}
    }
    for(let len=2;len<=N;len<<=1){
      const ang=(inv?2:-2)*Math.PI/len, wr0=Math.cos(ang), wi0=Math.sin(ang);
      for(let i=0;i<N;i+=len){
        let wr=1, wi=0;
        for(let j=0;j<len/2;j++){
          const p=i+j, q=p+len/2;
          const tr=wr*re[q]-wi*im[q], ti=wr*im[q]+wi*re[q];
          re[q]=re[p]-tr; im[q]=im[p]-ti; re[p]+=tr; im[p]+=ti;
          const nr=wr*wr0-wi*wi0; wi=wr*wi0+wi*wr0; wr=nr;
        }
      }
    }
    if(inv){for(let i=0;i<N;i++){re[i]/=N;im[i]/=N}}
  }
  function power(){
    let tot=0, hi=0;
    for(let k=0;k<bins;k++){
      const p=re[k]*re[k]+im[k]*im[k];
      tot+=p; if(hf[k])hi+=p;
    }
    return {tot,hi};
  }
  function loadMid(t){
    const start=t*H-pad;
    for(let i=0;i<NF;i++){
      const j=start+i;
      const x=j>=0&&j<n?0.5*(L[j]+R[j]):0;
      re[i]=x*win[i]; im[i]=0;
    }
  }
  for(let t=0;t<nFrames;t++){
    loadMid(t); fft(false); const a=power();
    const r=10*Math.log10(a.hi/(a.tot+1e-12)+1e-12);
    const c=r-tgt; cut[t]=c<0?0:c>mx?mx:c;
    if((t&255)===0)await new Promise(ok=>setTimeout(ok,0));
  }
  const sm=smoothCut(cut);
  const oL=new Float32Array(n), oR=new Float32Array(n), wL=new Float32Array(n), wR=new Float32Array(n);
  function ola(o, w, t){
    const start=t*H-pad;
    for(let i=0;i<NF;i++){
      const j=start+i; if(j<0||j>=n)continue;
      const v=re[i]*win[i];
      o[j]+=v; w[j]+=win[i]*win[i];
    }
  }
  for(let t=0;t<nFrames;t++){
    const g=new Float32Array(bins);
    for(let k=0;k<bins;k++)g[k]=Math.pow(10,(-(ramp[k]*sm[t])/20));
    load(L,t); fft(false); applyG(g); fft(true); ola(oL,wL,t);
    load(R,t); fft(false); applyG(g); fft(true); ola(oR,wR,t);
    if((t&127)===0)await new Promise(ok=>setTimeout(ok,0));
  }
  for(let i=0;i<n;i++){oL[i]=wL[i]>1e-8?oL[i]/wL[i]:0; oR[i]=wR[i]>1e-8?oR[i]/wR[i]:0}
  return {L:oL, R:oR, cut:sm};
  function applyG(g){
    for(let k=0;k<bins;k++){
      re[k]*=g[k]; im[k]*=g[k];
      if(k>0&&k<NF/2){re[NF-k]*=g[k]; im[NF-k]*=g[k]}
    }
  }
}
function smoothCut(x){
  const n=x.length, a=new Float32Array(n), b=new Float32Array(n);
  for(let i=0;i<n;i++){
    let m=0;
    for(let j=i-2;j<=i+2;j++){const k=ref(j,n); if(x[k]>m)m=x[k]}
    a[i]=m;
  }
  for(let i=0;i<n;i++){
    let s=0;
    for(let j=i-4;j<=i+4;j++)s+=a[ref(j,n)];
    b[i]=s/9;
  }
  return b;
}
function ref(j,n){
  if(n<=1)return 0;
  let k=j;
  while(k<0||k>=n){if(k<0)k=-k; else k=2*n-2-k}
  return k;
}
