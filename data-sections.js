/* SetSod Data 1.0.77 — section editing helpers (pure, no DOM / no audio).
 * A lane = list of clips {id,buf,start,offset,dur,...} on the song timeline (seconds).
 * Clips share their AudioBuffer by id (offset/dur views) → edits never copy audio.
 * Crossfades are a render-time property: only edges that cut the source get an equal-power fade of half-width h,
 * centred on the edge and reading h past it (so a join overlaps the two sides). A pure split (source-continuous
 * neighbours) gets no fade → bit-transparent. */
export const EPS=1e-4;      // timeline equality
export const END_EPS=2e-3;  // "touches the natural source end" (stem vs mix buffers can differ by a couple of samples)
export const XF_DEF=10,XF_MIN=5,XF_MAX=30;

export const xfNorm=ms=>{ms=+ms;return isFinite(ms)?Math.max(XF_MIN,Math.min(XF_MAX,Math.round(ms))):XF_DEF};
export const sortClips=cl=>(cl||[]).slice().sort((a,b)=>((+a.start||0)-(+b.start||0))||((+a.offset||0)-(+b.offset||0)));
const S=c=>+c.start||0,O=c=>+c.offset||0,D=c=>Math.max(0,+c.dur||0);
/** b continues a in the source (same buffer, abutting on both timeline and source) */
export function contig(a,b){return !!a&&!!b&&a.buf===b.buf&&Math.abs(S(a)+D(a)-S(b))<EPS&&Math.abs(O(a)+D(a)-O(b))<EPS}

/** merged view of a lane: [{start,offset,dur}] with source-continuous neighbours joined (buffer ids ignored) */
export function normSegs(clips){
  const out=[];
  for(const c of sortClips(clips)){
    if(!(D(c)>EPS))continue;
    const p=out[out.length-1];
    if(p&&p._buf===c.buf&&Math.abs(p.start+p.dur-S(c))<EPS&&Math.abs(p.offset+p.dur-O(c))<EPS){p.dur=S(c)+D(c)-p.start;continue}
    out.push({start:S(c),offset:O(c),dur:D(c),_buf:c.buf});
  }
  return out.map(({start,offset,dur})=>({start,offset,dur}));
}
export function sameSegs(a,b,tol){
  tol=tol||EPS;if(a.length!==b.length)return false;
  for(let i=0;i<a.length;i++){const x=a[i],y=b[i];
    if(Math.abs(x.start-y.start)>tol||Math.abs(x.offset-y.offset)>tol)return false;
    // last segment may end a few samples apart between stem and mix buffers
    if(Math.abs(x.dur-y.dur)>(i===a.length-1?END_EPS:tol))return false}
  return true;
}
/** every lane carries the same arrangement → the original mix can follow it (mix-minus stays exact) */
export function uniformLanes(lanes){
  const L=(lanes||[]).filter(t=>t&&t.clips&&t.clips.length);if(!L.length)return{uniform:true,segs:[]};
  const ref=normSegs(L[0].clips);
  for(let i=1;i<L.length;i++)if(!sameSegs(normSegs(L[i].clips),ref))return{uniform:false,segs:ref};
  return{uniform:true,segs:ref};
}
/** untouched arrangement: one segment from source 0 (old bed path, exactly as ≤1.0.76) */
export function isPlainSegs(segs){return !segs.length||(segs.length===1&&segs[0].offset<EPS)}

/** per-clip equal-power half-widths {hi,ho} (seconds). srcDur(c) = source length of clip c's buffer. */
export function edgeFades(clips,h,srcDur){
  const s=sortClips(clips).filter(c=>D(c)>EPS),res=new Map();
  h=Math.max(0,+h||0);
  const lim=s.map(c=>{const len=+srcDur(c)||0;return{
    inCut:O(c)>EPS,outCut:O(c)+D(c)<len-END_EPS,
    inMax:Math.min(h,O(c),D(c)/2),outMax:Math.min(h,Math.max(0,len-(O(c)+D(c))),D(c)/2)}});
  for(let i=0;i<s.length;i++){
    const c=s[i],p=i>0?s[i-1]:null,n=i+1<s.length?s[i+1]:null,l=lim[i];
    let hi=0,ho=0;
    if(l.inCut&&!contig(p,c))hi=l.inMax;
    if(l.outCut&&!contig(c,n))ho=l.outMax;
    // a cut-to-cut join: both sides use the same width so the gains stay power-complementary
    if(p&&!contig(p,c)&&Math.abs(S(p)+D(p)-S(c))<EPS&&lim[i-1].outCut&&l.inCut)hi=Math.min(hi,lim[i-1].outMax);
    if(n&&!contig(c,n)&&Math.abs(S(c)+D(c)-S(n))<EPS&&l.outCut&&lim[i+1].inCut)ho=Math.min(ho,lim[i+1].inMax);
    res.set(c,{hi,ho});
  }
  return res;
}
/** gain of a clip at clip-local time `local`; active range is [-hi, dur+ho) */
export function fadeGain(local,dur,hi,ho){
  let g=1;
  if(hi>0&&local<hi){const u=(local+hi)/(2*hi);if(u<=0)return 0;g*=Math.sin(Math.PI/2*Math.min(1,u))}
  else if(local<0)return 0;
  if(ho>0&&local>dur-ho){const u=(local-(dur-ho))/(2*ho);if(u>=1)return 0;g*=Math.cos(Math.PI/2*Math.max(0,u))}
  else if(local>=dur)return 0;
  return g;
}
/** 128-pt equal-power curves for OfflineAudioContext setValueCurveAtTime */
export function fadeCurve(up,n){n=n||128;const a=new Float32Array(n);for(let i=0;i<n;i++){const u=i/(n-1);a[i]=up?Math.sin(Math.PI/2*u):Math.cos(Math.PI/2*u)}if(up)a[0]=0;else a[n-1]=0;return a}

/* ---------- lane edits (return new clip arrays; never touch buffers) ---------- */
export function splitClips(clips,T,mk){
  const out=[];
  for(const c of clips){
    const s=S(c),e=s+D(c);
    if(T>s+EPS&&T<e-EPS){out.push({...c,dur:T-s,ed:1});out.push({...c,id:mk(),start:T,offset:O(c)+(T-s),dur:e-T,ed:1,peaks:c.peaks})}
    else out.push(c);
  }
  return sortClips(out);
}
/** pieces of [A,B) as {clip,rel} (rel = start − A) */
export function extractRange(clips,A,B,mk){
  const cut=splitClips(splitClips(clips,A,mk),B,mk);
  const inR=c=>S(c)>=A-EPS&&S(c)+D(c)<=B+EPS;
  return{cut,pieces:cut.filter(inR).map(c=>({clip:c,rel:S(c)-A})),rest:cut.filter(c=>!inR(c))};
}
export function rippleDelete(clips,A,B,mk){
  const L=B-A,{rest}=extractRange(clips,A,B,mk);
  return sortClips(rest.map(c=>S(c)>=B-EPS?{...c,start:S(c)-L}:c));
}
export function rippleInsert(clips,P,pieces,L,mk){
  const cut=splitClips(clips,P,mk);
  const moved=cut.map(c=>S(c)>=P-EPS?{...c,start:S(c)+L}:c);
  for(const p of pieces)moved.push({...p.clip,id:mk(),start:P+p.rel,ed:1,peaks:p.clip.peaks});
  return sortClips(moved);
}
export function duplicateRange(clips,A,B,mk){
  const {cut,pieces}=extractRange(clips,A,B,mk);
  return rippleInsert(cut,B,pieces,B-A,mk);
}
/** move [A,B) so it starts at P (P is a position in the ORIGINAL timeline, outside (A,B)) */
export function moveRange(clips,A,B,P,mk){
  const L=B-A,{pieces}=extractRange(clips,A,B,mk);
  const without=rippleDelete(clips,A,B,mk),P2=P>=B-EPS?P-L:P;
  return rippleInsert(without,P2,pieces,L,mk);
}

/* ---------- markers (timeline seconds via tt(m)/setT(m,t)) ---------- */
export function markersAfter(kind,ms,A,B,P,tt,setT,mk){
  const L=B-A,inR=t=>t>=A-EPS&&t<B-EPS,out=[];
  if(kind==='split')return ms.slice();
  for(const m of ms){
    const t=tt(m);
    if(kind==='delete'){if(inR(t))continue;out.push(t>=B-EPS?setT({...m},t-L):m)}
    else if(kind==='dup'){
      if(t>=B-EPS)out.push(setT({...m},t+L));
      else{out.push(m);if(inR(t))out.push(setT({...m,id:mk()},t+L))}
    }else if(kind==='move'){
      const P2=P>=B-EPS?P-L:P;
      if(inR(t)){out.push(setT({...m},P2+(t-A)));continue}
      let t1=t>=B-EPS?t-L:t;if(t1>=P2-EPS)t1+=L;
      out.push(Math.abs(t1-t)<1e-9?m:setT({...m},t1));
    }
  }
  return out.sort((a,b)=>tt(a)-tt(b));
}
/** bar grid: origin o (= music start + t0), bar length `bar`; k ≥ 0 */
export function snapBar(t,o,bar,mode){
  if(!(bar>0))return t;let k=(t-o)/bar;
  k=mode==='floor'?Math.floor(k+1e-6):mode==='ceil'?Math.ceil(k-1e-6):Math.round(k);
  return o+Math.max(0,k)*bar;
}
