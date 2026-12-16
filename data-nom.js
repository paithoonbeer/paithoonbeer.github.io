/** SetSod Data 1.0.30 — นอมแบบไฟล์ตัวอย่าง (pure DSP helpers, no DOM).
 * Measured from the user's reference (ref.wav, 48 kHz dual-mono):
 *  L = music ≈ −10.5 LUFS · R = nom: a ~240 ms beep (≈450 Hz + ≈1.2 kHz) every 2 beats,
 *  no accent, spoken "one . two . one two three four" over the 8 clicks before each section,
 *  click stops before the outro, no pre-roll count-in (counts sit over the intro).
 */
export const REF_PRESET={style:'ref',rate:2,accent:false,ciMode:'over',ci:1,cues:true,endAuto:true,
  sr:48000,loud:true,lufs:-11,tpDb:-1,clickPeakDb:-0.5,guide:{on:false,stems:['guitar','vocals'],db:-28}};
// counting unit = click → 8 clicks before a marker
export const CUE_PATTERN=['one',null,'two',null,'one','two','three','four'];
/** Normalize count pace: 0.5=เร็ว(2×) · 1=ทุกจังหวะ · 2=ช้า(½) · 4=ช้ามาก(¼). */
export function countPaceNorm(v){const p=+v;return (p===.5||p===0.5||p===2||p===4)?p:1}
/** 1.0.47/48: stretch a cue pattern — pace 2/4 insert nulls so words span more clicks; 0.5 keeps pattern (grid step handles speed in live). */
export function stretchCue(pat,pace){const p=countPaceNorm(pace);if(p<=1)return pat;const gap=Math.round(p)-1,out=[];for(const w of pat){out.push(w);for(let i=0;i<gap;i++)out.push(null)}return out}
/** Slots (clicks) a count of n words occupies at the given pace. */
/** Data 1.0.91: time signature (beats per bar). 0 = legacy pattern (one . two . one two three four); 2–6 = every beat spoken: "1 2 | 1..N". */
export const NUMW=['one','two','three','four','five','six'];
/** Data 1.0.96: full list of time signatures (like pickupmusic). Pulse = one nom click; words = what is spoken on each pulse (groups
 *  of 3 / 2 for the x/8 meters: 7/8 = 1 2 3 1 2 1 2); acc = pulses that get the accent; sub = extra soft clicks inside a pulse (dotted meters). */
const g3=k=>Array.from({length:k},()=>['one','two','three']).flat();
const mk=(label,words,acc,sub)=>({label,n:words.length,words,acc,sub:sub||1});
export const METERS={
  '2/4':mk('2/4',NUMW.slice(0,2),[0]),'3/4':mk('3/4',NUMW.slice(0,3),[0]),'4/4':mk('4/4',NUMW.slice(0,4),[0]),'5/4':mk('5/4',NUMW.slice(0,5),[0]),
  '5/8':mk('5/8',[...g3(1),'one','two'],[0,3]),'6/8':mk('6/8',NUMW.slice(0,6),[0,3]),'6/8d':mk('6/8 ♩.',NUMW.slice(0,2),[0],3),
  '7/8':mk('7/8',[...g3(1),'one','two','one','two'],[0,3,5]),'8/8':mk('8/8',[...g3(2),'one','two'],[0,3,6]),
  '9/8':mk('9/8',g3(3),[0,3,6]),'9/8d':mk('9/8 ♩.',NUMW.slice(0,3),[0],3),'10/8':mk('10/8',[...g3(2),'one','two','one','two'],[0,3,6,8]),
  '11/8':mk('11/8',[...g3(3),'one','two'],[0,3,6,9]),'12/8':mk('12/8',g3(4),[0,3,6,9]),'12/8d':mk('12/8 ♩.',NUMW.slice(0,4),[0],3),
  '13/8':mk('13/8',[...g3(3),'one','two','one','two'],[0,3,6,9,11])};
const LEGACY_METER={2:'2/4',3:'3/4',4:'4/4',5:'5/4',6:'6/8'};
/** any stored value (legacy 2–6 number, key string, ''/0) → canonical key or '' (= legacy pattern with gaps) */
export function normMeter(v){if(v==null||v==='')return '';if(typeof v==='string'&&METERS[v])return v;const k=LEGACY_METER[+v];return k||''}
export function meterInfo(v){const k=normMeter(v);return k?METERS[k]:null}
export function meterBeats(v){const i=meterInfo(v);return i?i.n:0}
export function barBeats(v){return meterBeats(v)||4}
/** is pulse k (0-based, counted from the bar line) an accent? */
export function meterAccent(v,k){const i=meterInfo(v);return i?i.acc.includes(((k%i.n)+i.n)%i.n):k%4===0}
export function meterWords(v){const i=meterInfo(v);return i?i.words:NUMW.slice(0,4)}
/** Beats of the pre-roll count-in for `ci` bars: legacy = ci×4; with a time signature = "1 2" lead + ci bars (1.0.93). */
export function ciBeats(ci,meter){ci=+ci|0;if(ci<=0)return 0;const m=meterBeats(meter);return m?2+ci*m:ci*4}
/** Words of one count: n=4 → one bar; otherwise (n=8, 'ครบทุกจังหวะ') two lead beats then a bar. */
export function cuePattern(meter,n){const m=meterBeats(meter);if(!m)return +n===4?COUNT4:CUE_PATTERN;const bar=meterWords(meter);return +n===4?bar:['one','two',...bar]}
export function countSlots(n,pace,meter){const m=meterBeats(meter),words=m?(+n===4?m:m+2):(+n===4?4:8),p=countPaceNorm(pace);return Math.max(1,Math.round(words*p))}

/** ref beep: fast attack (2 ms), two partials with a slight downward glide, hard cut at ~240 ms (3 ms fade). */
export function beepAt(L,R,at,sr,amp,accent){
  const n=L.length,len=Math.floor(0.24*sr),atk=Math.max(1,Math.floor(0.002*sr)),cut=Math.max(1,Math.floor(0.003*sr));
  const k=accent?1.5:1;let p1=0,p2=0;
  for(let i=0;i<len&&at+i<n;i++){
    if(at+i<0)continue;
    const t=i/sr,u=i/len;
    const f1=(450-40*u)*k,f2=(1250-100*u)*k;
    p1+=2*Math.PI*f1/sr;p2+=2*Math.PI*f2/sr;
    let env=Math.exp(-2.2*t); // gentle decay, still loud at the cut (like ref)
    if(i<atk)env*=i/atk;
    if(i>len-cut)env*=(len-i)/cut;
    const v=(0.55*Math.sin(p1)+0.6*Math.sin(p2))*env*amp;
    L[at+i]+=v;R[at+i]+=v;
  }
}
/** Click grid in seconds (song timeline, before any lead-in offset). */
export function clickGrid(t0,bpm,rate,endT){
  const step=60/Math.max(40,Math.min(240,+bpm||120))*(rate===2?2:1),out=[];
  for(let k=0;;k++){const t=(+t0||0)+k*step;if(t>endT+0.03)break;out.push(t)}
  return out;
}
/** Index of the click a marker lands on (nearest grid point). */
export function markerClickIdx(t,t0,bpm,rate){const step=60/bpm*(rate===2?2:1);return Math.round((t-t0)/step)}
/** Which clicks carry a spoken word: Map clickIdx → word. markers: [{t,kind}] song-time. */
export const COUNT4=['one','two','three','four'];
/** Data 1.0.67 📣 spoken cues placed freely on the timeline (sfx/say-<key>.mp3), mixed on the nom side. */
export const SAY_TEXT={hook:'เข้าฮุก',verse:'เข้าเวิร์ส',solo:'เข้าโซโล่',one:'วัน',two:'ทู',three:'ทรี',four:'โฟร์',five:'ไฟว์',six:'ซิกซ์'};
/** Data 1.0.96: single counted words (one … six) placed freely like the 📣 cues — they use the นับเข้า voices (sfx/ci-*.mp3), one lane each, only while used */
export const SAY_NUM=['one','two','three','four','five','six'];
export const SAY_GAIN=0.85; // voice peak stays under the nom clicks so the nom master (peak −0.5 dB) does not turn the clicks down
/** Which clicks carry a spoken word: Map clickIdx → word.
    markers (song time): {kind:'count',t,n:8|4} = count STARTS on the click at t (1.0.31 count tool);
    legacy {kind:'section',t} = 8-click count ENDING right before t (1.0.30 pins); 'end' ignored. */
export function cueWords(grid,markers,t0,bpm,rate,opt){
  opt=opt||{};const words=new Map();
  const defPace=countPaceNorm(opt.pace);
  const put=(startIdx,pat)=>{for(let j=0;j<pat.length;j++){const w=pat[j];const i=startIdx+j;if(w&&i>=0&&i<grid.length)words.set(i,w)}};
  const meter=normMeter(opt.meter);
  // count over the intro first: ci cycles from the first click (1.0.47/48: pace stretches each cycle)
  if(opt.ciMode==='over'){const pat=stretchCue(cuePattern(meter,8),defPace),span=pat.length;for(let c=0;c<(opt.ci|0);c++)put(span*c,pat)}
  if(opt.cues!==false)for(const m of markers||[]){
    if(!m||!isFinite(m.t))continue;
    const k=markerClickIdx(m.t,t0,bpm,rate);
    const pace=m.pace!=null?countPaceNorm(m.pace):defPace;
    if(m.kind==='count')put(k,stretchCue(cuePattern(meter,m.n),pace));
    else if(m.kind==='section')put(k-countSlots(8,pace,meter),stretchCue(cuePattern(meter,8),pace));
  }
  return words;
}
/* ---------- loudness (ITU-R BS.1770 K-weighting, gated) ---------- */
function biq(x,b0,b1,b2,a1,a2){const y=new Float32Array(x.length);let x1=0,x2=0,y1=0,y2=0;
  for(let i=0;i<x.length;i++){const v=x[i];const o=b0*v+b1*x1+b2*x2-a1*y1-a2*y2;x2=x1;x1=v;y2=y1;y1=o;y[i]=o}return y}
export function kWeight(x,sr){
  let K=Math.tan(Math.PI*1681.974450955533/sr);const Q=0.7071752369554196,Vh=Math.pow(10,3.999843853973347/20),Vb=Math.pow(Vh,0.4996667741545416);
  let a0=1+K/Q+K*K;
  const s1=biq(x,(Vh+Vb*K/Q+K*K)/a0,2*(K*K-Vh)/a0,(Vh-Vb*K/Q+K*K)/a0,2*(K*K-1)/a0,(1-K/Q+K*K)/a0);
  K=Math.tan(Math.PI*38.13547087602444/sr);const Q2=0.5003270373238773;a0=1+K/Q2+K*K;
  return biq(s1,1,-2,1,2*(K*K-1)/a0,(1-K/Q2+K*K)/a0);
}
function lufsGated(blocks){
  if(!blocks.length)return -70;
  const L=v=>-0.691+10*Math.log10(v+1e-20);
  let g=blocks.filter(v=>L(v)>-70);if(!g.length)return -70;
  const rel=L(g.reduce((a,b)=>a+b,0)/g.length)-10;g=g.filter(v=>L(v)>rel);
  return g.length?L(g.reduce((a,b)=>a+b,0)/g.length):-70;
}
/** Integrated loudness (LUFS) of one channel. */
export function lufs(x,sr){
  const y=kWeight(x,sr),blk=Math.floor(0.4*sr),hop=Math.floor(0.1*sr),z=[];
  for(let s=0;s+blk<=y.length;s+=hop){let q=0;for(let i=s;i<s+blk;i++)q+=y[i]*y[i];z.push(q/blk)}
  return lufsGated(z);
}
/** BS.1770 loudness of several channels at once (stereo sums the power, it does not average). */
export function lufsSum(channels,sr){
  if(!channels||!channels.length)return -70;
  if(channels.length===1)return lufs(channels[0],sr);
  const ys=channels.map(ch=>kWeight(ch,sr)),blk=Math.floor(0.4*sr),hop=Math.floor(0.1*sr),z=[],n=ys[0].length;
  for(let s=0;s+blk<=n;s+=hop){let q=0;for(const y of ys)for(let i=s;i<s+blk;i++)q+=y[i]*y[i];z.push(q/blk)}
  return lufsGated(z);
}
/** Look-ahead peak limiter (offline). Includes cubic mid-sample estimates → true-peak safe-ish. Returns {y,grDb}. */
export function limit(x,sr,ceilDb){
  const n=x.length,ceil=Math.pow(10,ceilDb/20),look=Math.max(1,Math.floor(0.005*sr)),rel=Math.exp(-1/(0.08*sr));
  const need=new Float32Array(n);
  for(let i=0;i<n;i++){
    let a=Math.abs(x[i]);
    if(i>0&&i<n-2){const p0=x[i-1],p1=x[i],p2=x[i+1],p3=x[i+2];const m=(-p0+9*p1+9*p2-p3)/16;const am=Math.abs(m);if(am>a)a=am}
    need[i]=a>ceil?ceil/a:1;
  }
  // forward min over look-ahead window (sliding)
  const g=new Float32Array(n);const dq=[];let h=0;
  for(let i=n-1;i>=0;i--){ // window [i, i+look]
    while(dq.length>h&&need[dq[dq.length-1]]>=need[i])dq.pop();dq.push(i);
    while(dq[h]>i+look)h++;
    g[i]=need[dq[h]];
  }
  // backward attack ramp (linear over look) then forward release
  for(let i=n-2;i>=0;i--){const lim=g[i+1]+(1-g[i+1])/look;if(g[i]>lim)g[i]=lim}
  let cur=1,minG=1;const y=new Float32Array(n);
  for(let i=0;i<n;i++){cur=Math.min(g[i],1-(1-cur)*rel);if(cur>g[i])cur=g[i];if(cur<minG)minG=cur;y[i]=x[i]*cur}
  return{y,grDb:20*Math.log10(minG)};
}
/** True-peak estimate (4× windowed-sinc, 16 taps) — only evaluated around loud samples. */
export function truePeak(x,thr){
  thr=thr==null?0.5*peakAbs(x):thr;let tp=0;const H=8,ph=[0.25,0.5,0.75],taps=ph.map(f=>{const w=[];for(let k=-H+1;k<=H;k++){const d=k-f;const sinc=Math.abs(d)<1e-9?1:Math.sin(Math.PI*d)/(Math.PI*d);w.push(sinc*(0.5+0.5*Math.cos(Math.PI*d/H)))}return w});
  for(let i=H;i<x.length-H;i++){const a=x[i]<0?-x[i]:x[i];if(a>tp)tp=a;if(a<thr)continue;
    for(const w of taps){let v=0;for(let k=-H+1,j=0;k<=H;k++,j++)v+=x[i+k]*w[j];v=v<0?-v:v;if(v>tp)tp=v}}
  return tp;
}
/** Static trim so the true peak sits at/below ceilDb. */
export function tpTrim(y,ceilDb){const c=Math.pow(10,ceilDb/20),tp=truePeak(y);if(tp>c){const g=c/tp;for(let i=0;i<y.length;i++)y[i]*=g}return y}
export function rmsDb(x){let q=0;for(let i=0;i<x.length;i++)q+=x[i]*x[i];return 10*Math.log10(q/Math.max(1,x.length)+1e-20)}
export function peakAbs(x){let p=0;for(let i=0;i<x.length;i++){const a=x[i]<0?-x[i]:x[i];if(a>p)p=a}return p}
/** Music side: bus-compress, then gain toward target LUFS, then look-ahead limit to tpDb.
 * 1.0.40 capped raw gain so the loudest 0.01 % needed at most 3 dB of brickwall limiting. Dynamic
 * songs therefore stayed near −19 LUFS even though the true peak already sat on −1 dBTP.
 * 1.0.59 compresses the crest first (ratio 3:1, 5 ms look-ahead, gain only goes down) so the
 * body can come up and the limiter still only shaves a few dB — loud, and not the old crackle. */
export const GR_BUDGET=6;
/** Shared look-ahead peak envelope (max across channels) → per-sample gain ≤ 1. */
function busGains(env,sr,look){
  const n=env.length,g=new Float32Array(n);
  const win=Math.max(1,look|0),dq=new Int32Array(n);let h=0,t=0;
  const pk=new Float32Array(n);
  for(let i=n-1;i>=0;i--){
    while(t>h&&env[dq[t-1]]<=env[i])t--;
    dq[t++]=i;
    while(dq[h]>i+win)h++;
    pk[i]=env[dq[h]];
  }
  const step=Math.max(1,Math.floor(n/200000)),samp=[];
  for(let i=0;i<n;i+=step)samp.push(pk[i]);
  samp.sort((a,b)=>a-b);
  const p99=samp[Math.min(samp.length-1,Math.floor(samp.length*0.99))]||1e-6;
  // threshold sits under the peaks, above the body, so only the crest is squeezed
  const thr=p99*Math.pow(10,-12/20),ratio=6;
  const rel=Math.exp(-1/(0.12*sr));
  let cur=1,maxGr=0;
  for(let i=0;i<n;i++){
    const e=pk[i];
    let tgt=1;
    if(e>thr){const out=thr*Math.pow(e/thr,1/ratio);tgt=out/e}
    // look-ahead already opened the window: reach the lower gain immediately, release slowly
    cur=tgt<cur?tgt:rel*cur+(1-rel)*tgt;
    if(cur<1){const d=-20*Math.log10(cur);if(d>maxGr)maxGr=d}
    g[i]=cur;
  }
  return{g,maxGr};
}
function applyGains(x,g){const y=new Float32Array(x.length);for(let i=0;i<x.length;i++)y[i]=x[i]*g[i];return y}
function biqRun(x,b0,b1,b2,a1,a2){const y=new Float32Array(x.length);let x1=0,x2=0,y1=0,y2=0;for(let i=0;i<x.length;i++){const o=b0*x[i]+b1*x1+b2*x2-a1*y1-a2*y2;x2=x1;x1=x[i];y2=y1;y1=o;y[i]=o}return y}
function lpSplit(x,f,sr){const w=Math.tan(Math.PI*f/sr),n=1/(1+w*1.41421356237+w*w),b0=w*w*n,b1=2*b0,b2=b0,a1=2*(w*w-1)*n,a2=(1-1.41421356237*w+w*w)*n;const lo=biqRun(biqRun(x,b0,b1,b2,a1,a2),b0,b1,b2,a1,a2);const hi=new Float32Array(x.length);for(let i=0;i<x.length;i++)hi[i]=x[i]-lo[i];return{lo,hi}}
function boxSmooth(x,rad){
  const n=x.length,y=new Float32Array(n),cs=new Float64Array(n+1);
  for(let i=0;i<n;i++)cs[i+1]=cs[i]+x[i];
  for(let i=0;i<n;i++){const i0=i>rad?i-rad:0,i1=i+rad<n?i+rad:n;y[i]=(cs[i1]-cs[i0])/(i1-i0)}
  return y;
}
/** 1.0.152: a doubled chorus often lives in the side, so a phone (L+R) cancels the words.
 *  Where the 300 Hz–6.5 kHz band disagrees, both sides take the ONE channel that holds
 *  more of that band for the whole file. Same samples, no new phase, no presence boost.
 *  In-phase music (correlation already high) is left stereo. Bass below 300 Hz and air
 *  above 6.5 kHz stay where they were. */
export function clarifyPair(L,R,sr){
  if(!L||!R||L.length!==R.length||L.length<64)return[L,R];
  const n=L.length;
  const As=lpSplit(L,300,sr),Bs=lpSplit(R,300,sr);
  const Av=lpSplit(As.hi,6500,sr),Bv=lpSplit(Bs.hi,6500,sr);
  const vL=Av.lo,vR=Bv.lo;
  let eL=0,eR=0;
  for(let i=0;i<n;i+=4){const u=vL[i],v=vR[i];eL+=u*u;eR+=v*v}
  const tgt=eL>=eR?vL:vR;
  const hop=Math.max(32,sr*0.02|0),win=hop*2,a=new Float32Array(n);
  for(let s=0;s+win<=n;s+=hop){
    let c=0,p=0,q=0;
    for(let i=s;i<s+win;i+=2){const u=vL[i],v=vR[i];c+=u*v;p+=u*u;q+=v*v}
    const corr=c/Math.sqrt(p*q+1e-18);
    let want=0;
    if(corr<0.1)want=0.9;
    else if(corr<0.45)want=0.9*(0.45-corr)/0.35;
    const e2=Math.min(n,s+hop);
    for(let i=s;i<e2;i++)a[i]=want;
  }
  const as=boxSmooth(a,Math.max(8,sr*0.025|0));
  const oL=new Float32Array(n),oR=new Float32Array(n);
  for(let i=0;i<n;i++){
    const g=as[i];
    oL[i]=As.lo[i]+Av.hi[i]+(1-g)*vL[i]+g*tgt[i];
    oR[i]=Bs.lo[i]+Bv.hi[i]+(1-g)*vR[i]+g*tgt[i];
  }
  return[oL,oR];
}
/** One channel, or several channels with one linked gain (stereo image stays put). */
export function masterMusic(x,sr,target,tpDb,opt){
  const r=masterLinked([x],sr,target,tpDb,opt);
  return{y:r.y[0],grDb:r.grDb,lufs:r.lufs,gainDb:r.gainDb,compGr:r.compGr};
}
export function masterLinked(channels,sr,target,tpDb,opt){
  opt=opt||{};tpDb=tpDb==null?-1:tpDb;
  if(channels.length>1&&opt.clarify!==false){const c=clarifyPair(channels[0],channels[1],sr);channels=[c[0],c[1],...channels.slice(2)]}
  const n=channels[0].length,env=new Float32Array(n);
  for(const ch of channels){for(let i=0;i<n;i++){const a=ch[i]<0?-ch[i]:ch[i];if(a>env[i])env[i]=a}}
  const look=Math.max(1,Math.floor(0.005*sr));
  const cg=opt.comp===false?{g:null,maxGr:0}:busGains(env,sr,Math.floor(0.012*sr));
  const src=cg.g?channels.map(ch=>applyGains(ch,cg.g)):channels;
  // stereo sums channel power (BS.1770), so a mixdown targets the same number ffmpeg ebur128 prints
  let gain=Math.pow(10,(target-lufsSum(src,sr))/20);if(!isFinite(gain)||gain<=0)gain=1;
  const budget=opt.grBudget!=null?+opt.grBudget:GR_BUDGET;
  const step=Math.max(1,Math.floor(n/400000)),a=[];
  for(let i=0;i<n;i+=step){let m=0;for(const ch of src){const v=ch[i]<0?-ch[i]:ch[i];if(v>m)m=v}a.push(m)}
  a.sort((p,q)=>p-q);
  const p99=a[Math.min(a.length-1,Math.floor(a.length*0.9999))]||1e-6;
  if(p99>1e-8){const cap=Math.pow(10,(tpDb+budget)/20)/p99;if(gain>cap)gain=cap}
  const boosted=src.map(ch=>{const y=new Float32Array(n);for(let i=0;i<n;i++)y[i]=ch[i]*gain;return y});
  // limit on the linked peak so L/R stay balanced
  const pk=new Float32Array(n);
  for(const ch of boosted)for(let i=0;i<n;i++){const v=ch[i]<0?-ch[i]:ch[i];if(v>pk[i])pk[i]=v}
  const ceil=Math.pow(10,tpDb/20),need=new Float32Array(n);
  for(let i=0;i<n;i++)need[i]=pk[i]>ceil?ceil/pk[i]:1;
  const lg=new Float32Array(n),dq=new Int32Array(n);let h=0,t=0;
  for(let i=n-1;i>=0;i--){while(t>h&&need[dq[t-1]]>=need[i])t--;dq[t++]=i;while(dq[h]>i+look)h++;lg[i]=need[dq[h]]}
  for(let i=n-2;i>=0;i--){const lim=lg[i+1]+(1-lg[i+1])/look;if(lg[i]>lim)lg[i]=lim}
  const rel=Math.exp(-1/(0.08*sr));let cur=1,minG=1;
  const y=boosted.map(()=>new Float32Array(n));
  for(let i=0;i<n;i++){cur=Math.min(lg[i],1-(1-cur)*rel);if(cur>lg[i])cur=lg[i];if(cur<minG)minG=cur;for(let c=0;c<y.length;c++)y[c][i]=boosted[c][i]*cur}
  for(const ch of y)tpTrim(ch,tpDb);
  return{y,grDb:20*Math.log10(minG),lufs:lufsSum(y,sr),gainDb:20*Math.log10(gain),compGr:+cg.maxGr.toFixed(2)};
}
/** 1.0.55 (MUS-15) 🏠 SetSod house sound — music side only, before masterMusic. Tuned for a live band playing over the track:
 *  HP 40 Hz (12 dB/oct) + gentle low shelf −2.5 dB @130 Hz (room for the live bass) + presence +1.5 dB @3.2 kHz (keys / rhythm / chorus)
 *  + optional gentle 1.8:1 RMS glue (max 4 dB, never raises a sample; skipped when 📢 already glued). Returns {y,glue}. */
export function houseSound(x,sr,opt){
  opt=opt||{};
  const pk=(f,g,Q)=>{const A=Math.pow(10,g/40),w=2*Math.PI*f/sr,al=Math.sin(w)/(2*Q),c=Math.cos(w),a0=1+al/A;return[(1+al*A)/a0,-2*c/a0,(1-al*A)/a0,-2*c/a0,(1-al/A)/a0]};
  const ls=(f,g,S)=>{const A=Math.pow(10,g/40),w=2*Math.PI*f/sr,c=Math.cos(w),al=Math.sin(w)/2*Math.sqrt((A+1/A)*(1/S-1)+2),sA=2*Math.sqrt(A)*al;
    const a0=(A+1)+(A-1)*c+sA;return[A*((A+1)-(A-1)*c+sA)/a0,2*A*((A-1)-(A+1)*c)/a0,A*((A+1)-(A-1)*c-sA)/a0,-2*((A-1)+(A+1)*c)/a0,((A+1)+(A-1)*c-sA)/a0]};
  const hp=(f,Q)=>{const w=2*Math.PI*f/sr,al=Math.sin(w)/(2*Q),c=Math.cos(w),a0=1+al;return[(1+c)/2/a0,-(1+c)/a0,(1+c)/2/a0,-2*c/a0,(1-al)/a0]};
  let y=x;for(const k of [hp(40,0.7071),ls(130,-2.5,1),pk(3200,1.5,0.7)])y=biq(y,k[0],k[1],k[2],k[3],k[4]);
  let clar=null;if(opt.clarity!==false){try{y=Float32Array.from(y);clar=clarityEQ([y],sr)}catch(e){clar=null}}
  // transient clamp (gain only goes down): the loudest ~pct of samples are drum/transient peaks that cap the whole song's loudness;
  // tame them by at most maxDb with 2 ms look-ahead so every song can reach the same target without crackle. Skipped when 📢 already did it.
  let clampGr=0;
  if(opt.clamp!==false){const pct=opt.clampPct!=null?opt.clampPct:0.995,maxDb=opt.clampDb!=null?opt.clampDb:6,n=y.length,st=Math.max(1,Math.floor(n/400000)),smp=[];
    for(let i=0;i<n;i+=st){const v=y[i];smp.push(v<0?-v:v)}smp.sort((a,b)=>a-b);const c=smp[Math.min(smp.length-1,Math.floor(smp.length*pct))];
    if(c>1e-5){const LA=Math.max(1,Math.floor(0.002*sr)),floor=Math.pow(10,-maxDb/20),need=new Float32Array(n);
      for(let i=0;i<n;i++){const v=y[i]<0?-y[i]:y[i];need[i]=v>c?Math.max(c/v,floor):1}
      const mn=new Float32Array(n),dq=new Int32Array(n);let h=0,tl=0;
      for(let i=n-1;i>=0;i--){while(tl>h&&need[dq[tl-1]]>=need[i])tl--;dq[tl++]=i;while(dq[h]>i+LA)h++;mn[i]=need[dq[h]]}
      const aA=Math.exp(-1/(LA/2+1)),aRel=Math.exp(-1/(0.06*sr));let g=1;
      for(let i=0;i<n;i++){const q=mn[i];g=q<g?aA*g+(1-aA)*q:aRel*g+(1-aRel)*q;if(g>q)g=q;if(g<1){y[i]*=g;const d=-20*Math.log10(g);if(d>clampGr)clampGr=d}}}}
  let glue={thr:null,maxGr:0,clampGr:+clampGr.toFixed(2)};
  if(opt.glue!==false){
    const n=y.length,W=Math.max(1,Math.floor(0.4*sr));let gs=0,gn=0;
    for(let i=0;i+W<=n;i+=W){let q=0;for(let j=i;j<i+W;j++)q+=y[j]*y[j];q/=W;if(q>1e-7){gs+=q;gn++}}
    if(gn){const lvl=10*Math.log10(gs/gn),thr=lvl-2,R=1.8,K=6,MAXGR=4;
      const aR=Math.exp(-1/(0.010*sr)),aA=Math.exp(-1/(0.020*sr)),aRel=Math.exp(-1/(0.25*sr));let e=0,g=0,mx=0;
      for(let i=0;i<n;i++){e=aR*e+(1-aR)*y[i]*y[i];const o=10*Math.log10(e+1e-12)-thr;
        let gr=o>K/2?o*(1-1/R):o>-K/2?(1-1/R)*(o+K/2)*(o+K/2)/(2*K):0;if(gr>MAXGR)gr=MAXGR;
        g=gr>g?aA*g+(1-aA)*gr:aRel*g+(1-aRel)*gr;if(g>mx)mx=g;y[i]*=Math.pow(10,-g/20)}
      glue={thr:+thr.toFixed(1),maxGr:+mx.toFixed(2),clampGr:+clampGr.toFixed(2)}}
  }
  glue.clarity=clar&&clar.applied?clar.gains:null;
  return{y,glue};
}
/** Data 1.0.101 🔇 gateQuiet: a stretch of the music that is "silent" (a break, an intro gap, a bar with the vocal lane muted) must be silent —
 *  but the AI stems leave a faint ghost of the vocal / bleed in it (−35…−60 dB under the loud parts). Find stretches ≥ 0.25 s that stay
 *  more than 30 dB under the song's loud level (90th-percentile 20 ms RMS; it only opens again for something above −18 dB, so a ghost that flickers to −25 never re-opens it), and cut them to true silence:
 *  fade out over 150 ms (after a 50 ms hold) and fade back in over 20 ms that END at the first loud sample (look-ahead, an onset is never cut).
 *  Quiet-but-real passages (soft intro, fade tail above −30 dB) and short dips between notes are untouched. chs edited in place;
 *  opt.det = signal to detect on (default: sum of chs). */
export function gateQuiet(chs,sr,opt){
  opt=opt||{};const n=chs[0].length,hop=Math.max(1,Math.round(sr*0.01)),F=Math.floor(n/hop);if(F<60)return{applied:false,runs:0,closedSec:0};
  let det=opt.det;if(!det){det=new Float32Array(n);for(const c of chs)for(let i=0;i<n;i++)det[i]+=c[i]/chs.length}
  const cs=new Float64Array(n+1);for(let i=0;i<n;i++)cs[i+1]=cs[i]+det[i]*det[i];
  const e=new Float32Array(F);for(let f=0;f<F;f++){const a=Math.max(0,f*hop-(hop>>1)),b=Math.min(n,a+2*hop);e[f]=10*Math.log10((cs[b]-cs[a])/Math.max(1,b-a)+1e-14)}
  const act=[];for(let f=0;f<F;f++)if(e[f]>-90)act.push(e[f]);if(act.length<60)return{applied:false,runs:0,closedSec:0};
  act.sort((p,q)=>p-q);const ref=act[Math.floor(act.length*0.9)],T=opt.depthDb||30,closeT=ref-T,openT=ref-T+(opt.hystDb||12);
  const runs=[];let closed=false,s0=0;
  for(let f=0;f<F;f++){if(!closed&&e[f]<closeT){closed=true;s0=f}else if(closed&&e[f]>openT){closed=false;runs.push([s0,f])}}
  if(closed)runs.push([s0,F]);
  const minRun=opt.minRun||25,hold=5,fo=Math.round(sr*0.15),fi=Math.round(sr*0.02);let closedSamples=0,kept=0;const list=[];
  const g=new Float32Array(n).fill(1);
  for(const [a,b] of runs){if(b-a<minRun)continue;let sa=(a+hold)*hop,sb=Math.min(n,b*hop);if(sb-sa<fo+fi)continue;
    for(let i=sa;i<sb;i++){const d=i-sa;g[i]=d<fo?0.5+0.5*Math.cos(Math.PI*d/fo):0}
    // fade-in that ends exactly at sb (look-ahead): fi samples before sb rise 0 → 1
    for(let i=Math.max(sa,sb-fi);i<sb;i++){const u=(i-(sb-fi))/fi;g[i]=Math.max(g[i],0.5-0.5*Math.cos(Math.PI*u))}
    closedSamples+=sb-sa;kept++;list.push([+(sa/sr).toFixed(2),+(sb/sr).toFixed(2)])}
  if(!kept)return{applied:false,runs:0,closedSec:0,refDb:+ref.toFixed(1)};
  for(const c of chs)for(let i=0;i<n;i++)if(g[i]!==1)c[i]*=g[i];
  return{applied:true,runs:kept,closedSec:+(closedSamples/sr).toFixed(1),refDb:+ref.toFixed(1),list}}
/** Data 1.0.100 🧼 cleanSwish: the AI stems leave a faint "ซ่า / วูบวาบ" under the music — steady lines (≈9/13/15 kHz) and little blotches of
 *  high-frequency bleed that blink on and off (musical noise). The music itself never sits that far under its own loudest part, so:
 *  per bin (≥1.5 kHz) track the noise floor = minimum of the last/next ~1.5 s (min-statistics), Wiener-attenuate what is only a few dB
 *  above it, and ONLY touch bins that are > 30 dB below the loudest bin of that frame (real cymbals / air / clicks are never that low).
 *  Gain is smoothed across frequency and eases in over time (no new flutter), floor −10 dB, all channels share one gain (image stays put).
 *  chs are edited in place. */
export function cleanSwish(chs0,sr,opt){
  opt=opt||{};const N=2048,H=1024,n0=chs0[0].length,B=N/2+1;if(n0<N*16)return{applied:false};
  // pad N zeros each end so the first/last real samples sit in the flat part of the window overlap
  const n=n0+2*N,chs=chs0.map(c=>{const p=new Float32Array(n);p.set(c,N);return p});
  const win=new Float32Array(N);for(let i=0;i<N;i++)win[i]=Math.sqrt(0.5-0.5*Math.cos(2*Math.PI*i/N));
  const k0=Math.ceil(1500*N/sr),Bh=B-k0,F=Math.floor((n-N)/H)+1,P=new Float32Array(F*Bh),pk=new Float32Array(F),re=new Float32Array(N),im=new Float32Array(N);
  for(let f=0;f<F;f++){const o=f*Bh;let mx=0;
    for(const ch of chs){for(let i=0;i<N;i++){re[i]=ch[f*H+i]*win[i];im[i]=0}fftInPlace(re,im);
      for(let k=0;k<B;k++){const p=(re[k]*re[k]+im[k]*im[k])/chs.length;if(k>=k0)P[o+k-k0]+=p;if(p>mx)mx=p}}
    pk[f]=mx+1e-20}
  const BL=24,NB=Math.ceil(F/BL),bm=new Float32Array(NB*Bh).fill(Infinity);
  for(let f=0;f<F;f++){const b=(f/BL|0)*Bh,o=f*Bh,o0=Math.max(0,f-1)*Bh,o1=Math.min(F-1,f+1)*Bh;
    for(let k=0;k<Bh;k++){const v=(P[o0+k]+P[o+k]+P[o1+k])/3;if(v<bm[b+k])bm[b+k]=v}}
  const out=chs.map(()=>new Float32Array(n)),ws=new Float32Array(n),gprev=new Float32Array(Bh).fill(1),gr=new Float32Array(Bh),gs=new Float32Array(Bh);
  const srt=Float32Array.from(pk).sort(),pkRef=srt[Math.floor(srt.length*0.95)]; // the song's loud level: a bin this far under it is noise even in a quiet frame
  const pkC=pkRef*Math.pow(10,-(opt.ceilDb||68)/10),ALPHA=opt.alpha||1.5,BIAS=1.6,FLOOR=Math.pow(10,-(opt.floorDb||10)/20);let sumDb=0,cnt=0;
  for(let f=0;f<F;f++){const bi=f/BL|0,o=f*Bh,o0=Math.max(0,f-1)*Bh,o1=Math.min(F-1,f+1)*Bh;
    for(let k=0;k<Bh;k++){
      let nz=bm[bi*Bh+k];if(bi>0&&bm[(bi-1)*Bh+k]<nz)nz=bm[(bi-1)*Bh+k];if(bi<NB-1&&bm[(bi+1)*Bh+k]<nz)nz=bm[(bi+1)*Bh+k];nz*=BIAS;
      if(nz<pkC)nz=pkC; // anything > 60 dB under the song's loudest bins counts as noise level (blinking blotches have no steady floor)
      const pm=(P[o0+k]+P[o+k]+P[o1+k])/3+1e-20;let g=pm/(pm+ALPHA*nz);
      const rel=10*Math.log10(pk[f]/pm),relG=10*Math.log10(pkRef/pm),w=Math.max(0,Math.min(1,(rel-30)/12),Math.min(1,(relG-42)/12));g=1-w*(1-g);
      const fr=(k+k0)*sr/N,r=Math.max(0,Math.min(1,(fr-1500)/1500));g=1-r*(1-g);gr[k]=g<FLOOR?FLOOR:g}
    for(let k=0;k<Bh;k++){let s=0,c=0;for(let j=Math.max(0,k-2);j<=Math.min(Bh-1,k+2);j++){s+=gr[j];c++}gs[k]=s/c;const e=gs[k]>gprev[k]?gs[k]:Math.max(gs[k],gprev[k]*0.72);gprev[k]=e;gs[k]=e;sumDb+=-20*Math.log10(e);cnt++}
    for(let c=0;c<chs.length;c++){const ch=chs[c];for(let i=0;i<N;i++){re[i]=ch[f*H+i]*win[i];im[i]=0}fftInPlace(re,im);
      for(let k=k0;k<B;k++){const g=gs[k-k0];re[k]*=g;im[k]*=g;if(k>0&&k<N/2){re[N-k]=re[k];im[N-k]=-im[k]}}
      // inverse via conjugate trick
      for(let i=0;i<N;i++)im[i]=-im[i];fftInPlace(re,im);const oc=out[c];for(let i=0;i<N;i++)oc[f*H+i]+=re[i]/N*win[i]}
    for(let i=0;i<N;i++)ws[f*H+i]+=win[i]*win[i]}
  // lowpass half of the spectrum was written conjugate-symmetric only for k≥k0 mirrors; untouched bins stay exact (re/im were not modified below k0)
  for(let c=0;c<chs.length;c++){const ch=chs0[c],oc=out[c];for(let i=0;i<n0;i++){const w=ws[i+N];ch[i]=w>1e-3?oc[i+N]/w:ch[i]}}
  return{applied:true,meanReduceDb:+(sumDb/Math.max(1,cnt)).toFixed(2)}}
/** Data 1.0.104 — split a lane into its PERCUSSIVE part (claps, ticks: broadband, short) and the rest (held notes / sung harmonies).
 *  The karaoke split puts the song's handclaps and the choir into one "backing" lane; the choir is what should leave the music side, the claps are music.
 *  Harmonic–percussive masks on a 2048/1024 STFT: |X| averaged along TIME (steady partials stay high) vs along FREQUENCY (a click is flat across bins);
 *  gain = sharpened Pm²/(Pm²+Hm²). Returns {perc:[Float32Array…]} (new arrays, same length; rest = input − perc, so the two always add back to the input),
 *  or null when the lane is too short. Yields to the page every ~200 frames. */
export async function hpssSplit(chs0,sr,opt){
  opt=opt||{};const N=2048,H=1024,n0=chs0[0].length,B=N/2+1;if(n0<N*16)return null;
  const n=n0+2*N,chs=chs0.map(c=>{const p=new Float32Array(n);p.set(c,N);return p});
  const win=new Float32Array(N);for(let i=0;i<N;i++)win[i]=Math.sqrt(0.5-0.5*Math.cos(2*Math.PI*i/N));
  const F=Math.floor((n-N)/H)+1,re=new Float32Array(N),im=new Float32Array(N),M=new Float32Array(F*B);
  const yieldNow=()=>new Promise(r=>setTimeout(r,0));
  for(let f=0;f<F;f++){
    for(const ch of chs){for(let i=0;i<N;i++){re[i]=ch[f*H+i]*win[i];im[i]=0}fftInPlace(re,im);for(let k=0;k<B;k++)M[f*B+k]+=Math.sqrt(re[k]*re[k]+im[k]*im[k])/chs.length}
    if((f&255)===255)await yieldNow()}
  const TH=(opt.tHalf!=null?opt.tHalf:6)|0,FH=(opt.fHalf!=null?opt.fHalf:8)|0,SH=opt.sharp!=null?opt.sharp:2;
  const G=new Float32Array(F*B),sum=new Float64Array(B),pre=new Float64Array(B+1),hv=new Float32Array(B),HS=(opt.hSpread!=null?opt.hSpread:3)|0,BETA2=Math.pow(opt.beta!=null?opt.beta:2.5,2); /* a steady region (Pm≈Hm) must lean harmonic: a click needs Pm well above Hm */
  let hi=-1,lo=0;
  for(let f=0;f<F;f++){
    while(hi<Math.min(F-1,f+TH)){hi++;const o=hi*B;for(let k=0;k<B;k++)sum[k]+=M[o+k]}
    while(lo<f-TH){const o=lo*B;for(let k=0;k<B;k++)sum[k]-=M[o+k];lo++}
    const cnt=hi-lo+1,o=f*B;pre[0]=0;for(let k=0;k<B;k++)pre[k+1]=pre[k]+M[o+k];for(let k=0;k<B;k++)hv[k]=sum[k]/cnt;
    for(let k=0;k<B;k++){const a=Math.max(0,k-FH),b=Math.min(B-1,k+FH),pm=(pre[b+1]-pre[a])/(b-a+1);let hm=0;for(let j=Math.max(0,k-HS);j<=Math.min(B-1,k+HS);j++)if(hv[j]>hm)hm=hv[j];
      const p2=pm*pm,h2=hm*hm*BETA2,mp=p2/(p2+h2+1e-20),mp2=Math.pow(mp,SH),mh2=Math.pow(1-mp,SH);G[o+k]=mp2/(mp2+mh2+1e-20)}
    if((f&255)===255)await yieldNow()}
  const out=chs.map(()=>new Float32Array(n)),ws=new Float32Array(n);
  for(let f=0;f<F;f++){
    for(let c=0;c<chs.length;c++){const ch=chs[c];for(let i=0;i<N;i++){re[i]=ch[f*H+i]*win[i];im[i]=0}fftInPlace(re,im);
      for(let k=0;k<B;k++){const g=G[f*B+k];re[k]*=g;im[k]*=g;if(k>0&&k<N/2){re[N-k]=re[k];im[N-k]=-im[k]}}
      for(let i=0;i<N;i++)im[i]=-im[i];fftInPlace(re,im);const oc=out[c];for(let i=0;i<N;i++)oc[f*H+i]+=re[i]/N*win[i]}
    for(let i=0;i<N;i++)ws[f*H+i]+=win[i]*win[i];
    if((f&255)===255)await yieldNow()}
  const perc=chs0.map((c,ci)=>{const r=new Float32Array(n0),oc=out[ci];for(let i=0;i<n0;i++){const w=ws[i+N];r[i]=w>1e-3?oc[i+N]/w:c[i]}return r});
  return{perc}}
/** Data 1.0.99 🔎 clarity: "อู้อี้" = too much 200–500 Hz body next to the voice/keys band and too little 2–6 kHz presence / air.
 *  Measures the song's own balance (energy of each band relative to 500 Hz–2 kHz) and compares it with the clear reference
 *  (เด๋อ: 200–500 −0.4 dB, 2–6 kHz −7.2 dB, 6–16 kHz −21.1 dB). A song already at/below those numbers is untouched; otherwise
 *  a gentle bell cut at 320 Hz (max −6 dB) and bells at 3.6 kHz (max +3 dB) / 9 kHz (max +3 dB) close ~100 % (cut ×1.6 because a bell only removes ~60 % of its gain at the band) / 80 % / 60 % of the gap.
 *  Several channels share one curve (stereo image stays put). Returns {gains,measure}; y is edited in place. */
export const CLARITY_REF={mud:-0.4,pres:-7.2,air:-21.1};
function fftInPlace(re,im){const n=re.length;for(let i=1,j=0;i<n;i++){let b=n>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){let t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t}}
  for(let len=2;len<=n;len<<=1){const a=-2*Math.PI/len,wr=Math.cos(a),wi=Math.sin(a);for(let i=0;i<n;i+=len){let cr=1,ci=0;for(let k=0;k<len/2;k++){const u=i+k,v=u+len/2,xr=re[v]*cr-im[v]*ci,xi=re[v]*ci+im[v]*cr;re[v]=re[u]-xr;im[v]=im[u]-xi;re[u]+=xr;im[u]+=xi;const t=cr*wr-ci*wi;ci=cr*wi+ci*wr;cr=t}}}}
/** Welch power spectrum (Hann, 4096) over at most ~300 frames spread across the song → band powers relative to 500 Hz–2 kHz, in dB. */
export function clarityMeasure(x,sr){
  const N=4096,w=new Float32Array(N);for(let i=0;i<N;i++)w[i]=0.5-0.5*Math.cos(2*Math.PI*i/N);
  const F=Math.floor((x.length-N)/N);if(F<4)return{mud:0,pres:0,air:0};const step=Math.max(1,Math.floor(F/300)),P=new Float64Array(N/2),re=new Float32Array(N),im=new Float32Array(N);
  for(let f=0;f<F;f+=step){const s=f*N;for(let i=0;i<N;i++){re[i]=x[s+i]*w[i];im[i]=0}fftInPlace(re,im);for(let k=0;k<N/2;k++)P[k]+=re[k]*re[k]+im[k]*im[k]}
  const band=(a,b)=>{let q=0;for(let k=Math.ceil(a*N/sr);k<Math.min(N/2,Math.floor(b*N/sr));k++)q+=P[k];return q+1e-18},ref=band(500,2000),d=v=>10*Math.log10(v/ref);
  return{mud:d(band(200,500)),pres:d(band(2000,6000)),air:d(band(6000,16000))}}
export function clarityEQ(chs,sr,opt){
  opt=opt||{};const n=chs[0].length;if(n<sr)return{applied:false,gains:null,measure:null};
  const mono=new Float32Array(n);for(const c of chs)for(let i=0;i<n;i++)mono[i]+=c[i]/chs.length;
  const m=clarityMeasure(mono,sr),R=CLARITY_REF,cl=(v,a,b)=>Math.max(a,Math.min(b,v));
  const g={mud:-cl((m.mud-R.mud)*(opt.mudK||1.6),0,6),pres:cl((R.pres-m.pres)*0.8,0,3),air:cl((R.air-m.air)*0.6,0,3)};
  if(opt.dry||(Math.abs(g.mud)<0.3&&g.pres<0.3&&g.air<0.3))return{applied:false,gains:g,measure:m};
  const pk=(f,gd,Q)=>{const A=Math.pow(10,gd/40),w=2*Math.PI*f/sr,al=Math.sin(w)/(2*Q),c=Math.cos(w),a0=1+al/A;return[(1+al*A)/a0,-2*c/a0,(1-al*A)/a0,-2*c/a0,(1-al/A)/a0]};
  const ks=[];if(g.mud<-0.3)ks.push(pk(320,g.mud,0.7));if(g.pres>=0.3)ks.push(pk(3600,g.pres,0.9));if(g.air>=0.3)ks.push(pk(9000,g.air,0.7));
  for(const ch of chs){let y=ch;for(const k of ks)y=biqRun(y,k[0],k[1],k[2],k[3],k[4]);ch.set(y)}
  return{applied:true,gains:g,measure:m}}
/** Data 1.0.98: the mastering chain (crest compressor + house clamp/glue, then make-up gain to −12 LUFS) squeezes the loud parts and lifts
 *  EVERYTHING by the make-up gain, so a song's quiet sections (a rest, a break, hiss / stem bleed) came out ~13 dB louder relative to the
 *  loud ones than in the song — "the silent bar isn't silent". This undoes that lift: measure how much louder the quiet frames got vs the
 *  loud frames (src = the music before house/master, y = after), then pull those quiet frames back down by that amount (gain only goes down,
 *  80 ms look-ahead so an onset is never cut, slow release). Loud sections and anything within 8 dB of them are untouched. y is edited in place. */
export function restoreQuiet(y,src,sr){
  const n=y.length;if(!src||src.length!==n||n<sr)return{lift:0,applied:false};
  const hop=Math.max(1,Math.round(sr*0.01)),win=hop*3,F=Math.floor(n/hop);if(F<20)return{lift:0,applied:false};
  const db=(a,i0,i1)=>{let q=0;const e=Math.min(n,i1);for(let i=Math.max(0,i0);i<e;i+=2)q+=a[i]*a[i];return 10*Math.log10(q/Math.max(1,(e-Math.max(0,i0))/2)+1e-12)};
  const eo=new Float32Array(F),ei=new Float32Array(F);
  for(let f=0;f<F;f++){const a=f*hop-hop;eo[f]=db(y,a,a+win);ei[f]=db(src,a,a+win)}
  const act=[];for(let f=0;f<F;f++)if(eo[f]>-80&&ei[f]>-95)act.push(f);if(act.length<20)return{lift:0,applied:false};
  const pct=(arr,p)=>{const s=Float32Array.from(arr).sort();return s[Math.min(s.length-1,Math.floor(s.length*p))]};
  const o90=pct(act.map(f=>eo[f]),0.9),o10=pct(act.map(f=>eo[f]),0.1),i90=pct(act.map(f=>ei[f]),0.9),i10=pct(act.map(f=>ei[f]),0.1);
  let lift=(o10-i10)-(o90-i90);if(!(lift>1.5))return{lift:Math.max(0,lift)||0,applied:false};lift=Math.min(16,lift);
  const hi=o90-8,lo=o90-24,tgt=new Float32Array(F);
  for(let f=0;f<F;f++){let m=-200;for(let k=f-2;k<=f+8;k++){if(k>=0&&k<F&&eo[k]>m)m=eo[k]}
    const w=Math.max(0,Math.min(1,(hi-m)/(hi-lo)));tgt[f]=-lift*w}
  // closing is slow (release ≈ 120 ms), opening is immediate (the look-ahead already saw the onset)
  const g=new Float32Array(F);let cur=0;const rel=1-Math.exp(-1/12);
  for(let f=0;f<F;f++){const t=tgt[f];cur=t>cur?t:cur+(t-cur)*rel;g[f]=cur}
  for(let f=0;f<F-1;f++){const a=g[f],b=g[f+1];if(a===0&&b===0)continue;const i0=f*hop;
    for(let k=0;k<hop&&i0+k<n;k++){const d=a+(b-a)*(k/hop);if(d<-0.01)y[i0+k]*=Math.pow(10,d/20)}}
  return{lift,applied:true,floorDb:+(-lift).toFixed(1)}}
/** Nom side: click/voice to peakDb, optional guide bed at guideDb RMS, final limit at peakDb. */
export function masterNom(nom,sr,peakDb,guide,guideDb){
  const pk=peakAbs(nom),g=pk>1e-9?Math.pow(10,peakDb/20)/pk:1;
  const y=nom.map(v=>v*g);
  if(guide&&guide.length){
    const gr=Math.pow(10,(guideDb-rmsDb(guide))/20);
    for(let i=0;i<y.length&&i<guide.length;i++)y[i]+=guide[i]*(isFinite(gr)?gr:0);
  }
  return tpTrim(limit(y,sr,peakDb).y,peakDb);
}
/** Data 1.0.97: ทำดาต้า / ไฟล์พร้อมใช้ built the นอม channel from the recipe (BPM, t0) and ignored the นอม / นับเข้า lanes, so a lane the
 *  user had moved, cut or emptied sounded right in the mixdown (which plays the lanes) but not in SetSod.
 *  Re-lay the synthesized channel(s) `chs` (Float32Array[], edited in place) by those lanes' clips.
 *  pad = count-in seconds baked at the head of `chs`; lead = timeline→file offset; origin = song time 0 on the timeline;
 *  lanes = [{stem:'click'|'countin', bufDur, clips:[{start,offset,dur,gain,ed}]}].
 *  Returns true when something was re-laid, false when every lane is untouched (the file stays byte-identical to before). */
export function relayGuideByLanes(chs,sr,pad,lead,origin,lanes){
  if(!chs||!chs.length||!lanes||!lanes.length||!(sr>0))return false;
  const edited=lanes.some(t=>{const o0=t.stem==='countin'?0:origin,cl=t.clips||[];
    return cl.length!==1||cl.some(c=>c.ed||(+c.offset||0)>0.0005||(+c.dur||0)<(+t.bufDur||0)-(+c.offset||0)-0.005||Math.abs((+c.start||0)-o0)>0.005)});
  if(!edited)return false;
  const n=chs[0].length,src=chs.map(c=>Float32Array.from(c)),padI=Math.round(Math.max(0,pad)*sr),ramp=Math.max(1,Math.round(0.0005*sr));
  for(const c of chs)c.fill(0);
  for(const t of lanes){const isCi=t.stem==='countin',base=isCi?0:padI;
    for(const c of t.clips||[]){const o=Math.max(0,+c.offset||0),d=Math.max(0,+c.dur||0),g=c.gain!=null?+c.gain:1;
      const s0=Math.round(base+o*sr),len=Math.round(d*sr),at=Math.round(((+c.start||0)+lead)*sr);
      if(len<=0)continue;
      const cutIn=o>0.0005,cutOut=o+d<(+t.bufDur||0)-0.005;
      for(let k=0;k<len;k++){const si=s0+k,di=at+k;
        if(si<0||si>=n||di<0||di>=n)continue;
        if(isCi?(padI>0&&si>=padI):si<padI)continue; // count-in lane only plays the head, นอม lane only the song part → never both
        let w=g;if(cutIn&&k<ramp)w*=(k+1)/ramp;if(cutOut&&len-1-k<ramp)w*=(len-k)/ramp;
        for(let ch=0;ch<chs.length;ch++)chs[ch][di]+=src[ch][si]*w}}}
  return true}
/** 16-bit PCM WAV, no normalize (already mastered), TPDF dither, hard clamp as last resort. */
export function wav16(chans,sr){
  const ch=chans.length,n=chans[0].length,bytes=n*ch*2,b=new DataView(new ArrayBuffer(44+bytes));
  const w=(o,s)=>{for(let i=0;i<s.length;i++)b.setUint8(o+i,s.charCodeAt(i))};
  w(0,'RIFF');b.setUint32(4,36+bytes,true);w(8,'WAVEfmt ');b.setUint32(16,16,true);b.setUint16(20,1,true);b.setUint16(22,ch,true);
  b.setUint32(24,sr,true);b.setUint32(28,sr*ch*2,true);b.setUint16(32,ch*2,true);b.setUint16(34,16,true);w(36,'data');b.setUint32(40,bytes,true);
  let o=44;
  for(let i=0;i<n;i++)for(let c=0;c<ch;c++){let s=Math.round(chans[c][i]*32767+Math.random()+Math.random()-1);if(s>32767)s=32767;else if(s<-32768)s=-32768;b.setInt16(o,s,true);o+=2}
  return b.buffer;
}
/** Auto end: last click-bar boundary (4 clicks) before the music falls below −40 dBFS for good. */
export function autoEnd(music,sr,t0,bpm,rate){
  const win=Math.floor(0.4*sr),thr=Math.pow(10,-40/20);let last=0;
  for(let s=0;s+win<=music.length;s+=win){let q=0;for(let i=s;i<s+win;i+=4)q+=music[i]*music[i];if(Math.sqrt(q/(win/4))>thr)last=(s+win)/sr}
  const bar=60/bpm*(rate===2?2:1)*4;
  return Math.max(t0+bar,t0+Math.floor((last-t0)/bar)*bar);
}
