// Live metronome (independent AudioContext)
const LS='bp-metro';const S=Object.assign({bpm:100,sig:4,vol:1,out:'both'},JSON.parse(localStorage.getItem(LS)||'{}'));if(!S.v2){if(S.vol<=0.8)S.vol=1;S.v2=1;localStorage.setItem(LS,JSON.stringify(S))}
const save=()=>localStorage.setItem(LS,JSON.stringify(S));
let ctx,timer=null,next=0,beat=0,queue=[],raf=0,wake=null,master,el,taps=[];
const SIGS={1:'1/1',2:'2/4',3:'3/4',4:'4/4',6:'6/8'};
// 1.0.327: ค่าที่บันทึกเสีย (BPM/ห้อง/ความดัง) ทำให้เงียบถาวร
S.bpm=Math.max(30,Math.min(600,Math.round(+S.bpm||100)));if(!SIGS[S.sig])S.sig=4;if(!Number.isFinite(S.vol))S.vol=1;
// v1.24 loud chain: voices -> drive -> compressor -> makeup -> volume(0..2) -> limiter -> soft clip -> L/R
function chain(c){const inp=c.createGain(),drive=c.createGain(),cmp=c.createDynamicsCompressor(),mk=c.createGain(),vol=c.createGain(),lim=c.createDynamicsCompressor(),sh=c.createWaveShaper();
 drive.gain.value=1.6;cmp.threshold.value=-20;cmp.knee.value=6;cmp.ratio.value=5;cmp.attack.value=0.0008;cmp.release.value=0.06;mk.gain.value=2.4;
 lim.threshold.value=-2;lim.knee.value=0;lim.ratio.value=20;lim.attack.value=0.0003;lim.release.value=0.05;
 const n=2048,cv=new Float32Array(n);for(let i=0;i<n;i++){const x=i/(n-1)*2-1;cv[i]=Math.tanh(1.5*x)/Math.tanh(1.5)*0.985}sh.curve=cv;sh.oversample='none';
 inp.connect(drive);drive.connect(cmp);cmp.connect(mk);mk.connect(vol);vol.connect(lim);lim.connect(sh);vol.gain.value=S.vol;return{inp,vol,out:sh}}
let CH=null;
function initCtx(){const sh=window.__bpCtx&&window.__bpCtx();if(ctx&&ctx===sh&&ctx.state!=='closed')return;if(ctx&&!sh&&ctx.state!=='closed')return;try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch(e){}ctx=sh||new (window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'});NB=null;CH=chain(ctx);master=CH.inp;const m=ctx.createChannelMerger(2);CH._m=m;route();m.connect(ctx.destination);
 try{const z=ctx.createBuffer(1,8,ctx.sampleRate),s=ctx.createBufferSource();s.buffer=z;s.connect(m);s.start()}catch(e){}}
function route(){if(!CH)return;const m=CH._m,o=CH.out;o.disconnect();if(S.out!='right')o.connect(m,0,0);if(S.out!='left')o.connect(m,0,1)}
const SOUNDS={beep:'บี๊บ',wood:'เคาะไม้',cow:'คาวเบลล์',rim:'ริมช็อต',hat:'ไฮแฮต',kick:'กระเดื่อง',clave:'คลาฟ',digi:'ดิจิทัล'};
let NB=null;function noise(){if(NB)return NB;NB=ctx.createBuffer(1,ctx.sampleRate*0.2,ctx.sampleRate);const d=NB.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;return NB}
function env(g,t,pk,dec){g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(pk,t+0.001);g.gain.setValueAtTime(pk,t+0.004);g.gain.exponentialRampToValueAtTime(0.0001,t+dec)}
function osc(t,type,f,pk,dec,f2){const o=ctx.createOscillator(),g=ctx.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+dec);env(g,t,pk,dec);o.connect(g);g.connect(OUT||master);o.start(t);o.stop(t+dec+0.02)}
function nz(t,ft,f,q,pk,dec){const n=ctx.createBufferSource(),bq=ctx.createBiquadFilter(),g=ctx.createGain();n.buffer=noise();bq.type=ft;bq.frequency.value=f;bq.Q.value=q;env(g,t,pk,dec);n.connect(bq);bq.connect(g);g.connect(OUT||master);n.start(t);n.stop(t+dec+0.02)}
let CLK=0,ACC=0;
function click(t,acc,sec){CLK++;if(acc)ACC++;const k=acc?1:sec?.85:.72,u=acc?1.3:sec?1.12:1;switch(S.snd||'beep'){
 case 'wood':nz(t,'bandpass',2400*u,5,k*3.2,0.045);osc(t,'triangle',1250*u,k*0.9,0.035);break;
 case 'cow':osc(t,'square',800*u,k*0.55,0.11);osc(t,'square',1200*u,k*0.5,0.11);nz(t,'bandpass',3000,3,k*0.6,0.02);break;
 case 'rim':nz(t,'bandpass',3200,1.5,k*2.2,0.03);osc(t,'triangle',1800*u,k*0.9,0.025);break;
 case 'hat':nz(t,'highpass',acc?4500:6000,0.8,k*1.6,acc?0.08:0.045);nz(t,'bandpass',3500,2,k*0.9,0.03);break;
 case 'kick':osc(t,'sine',acc?170:130,k*1.0,0.14,45);osc(t,'square',1800,k*0.45,0.012);nz(t,'bandpass',2500,1,k*0.8,0.012);break;
 case 'clave':osc(t,'sine',2500*u,k*1.0,0.04);osc(t,'triangle',2500*u,k*0.5,0.03);break;
 case 'digi':osc(t,'square',1600*u,k*0.7,0.035);break;
 default:osc(t,'square',(acc?2000:sec?1600:1300),k*0.6,0.05);osc(t,'sine',(acc?2000:sec?1600:1300),k*0.6,0.05)}}
// 1.0.272: keep the audio output awake between clicks. At low BPM the gap between short clicks is >1 s of digital silence;
// phone audio paths (Android/Bluetooth/iOS) power the output down and then clip or swallow the next click. A ~-70 dB noise
// bed (below 16-bit rounding of silence, inaudible) runs while the metronome plays; the context is also resumed if the OS suspends it.
let KA=null;
function kaStart(){kaStop();try{if(!ctx||ctx.state==='closed')return;const n=ctx.sampleRate|0,b=ctx.createBuffer(1,n,ctx.sampleRate),d=b.getChannelData(0);for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*0.0003;
 const s=ctx.createBufferSource(),g=ctx.createGain();s.buffer=b;s.loop=true;g.gain.value=1;s.connect(g);const m=CH&&CH._m;if(m){g.connect(m,0,0);g.connect(m,0,1)}else g.connect(ctx.destination);s.start();KA={s,g,c:ctx}}catch(e){KA=null}}
function kaStop(){if(!KA)return;try{KA.s.stop()}catch(e){}try{KA.s.disconnect();KA.g.disconnect()}catch(e){}KA=null}
// 1.0.272 diagnostics → admin log (type 'stall', "metro: …"); app.js forwards 'bp-ev' to lg66. Once per run each, so it can't flood.
const DG={s:0,l:0,st:0,last:0};
function dg(m){try{dispatchEvent(new CustomEvent('bp-ev',{detail:{ty:'stall',m:'metro: '+m}}))}catch(e){}}
function dgState(){try{return 'state='+(ctx&&ctx.state)+' bpm='+S.bpm+' sig='+S.sig+' out='+S.out+' snd='+(S.snd||'beep')+' vis='+document.visibilityState+' lat='+(ctx&&ctx.baseLatency!=null?ctx.baseLatency.toFixed(3):'-')+'/'+(ctx&&ctx.outputLatency!=null?ctx.outputLatency.toFixed(3):'-')}catch(e){return 'state=?'}}
function dgSched(){try{const n=performance.now();if(DG.last&&n-DG.last>300&&!DG.l){DG.l=1;dg('sched late '+Math.round(n-DG.last)+'ms '+dgState())}DG.last=n}catch(e){}}
function kaWake(){try{if(timer&&ctx&&ctx.state!=='running'&&ctx.state!=='closed'&&!DG.s){DG.s=1;dg('ctx '+ctx.state+' while playing '+dgState())}}catch(e){}
 try{if(ctx&&ctx.state!=='running'&&ctx.state!=='closed'){const p=ctx.resume();if(p&&p.catch)p.catch(()=>{})}if(timer&&ctx&&(!KA||KA.c!==ctx))kaStart()}catch(e){}}
// 1.0.327: เสียงหายเมื่อตัวจับเวลามาช้า (พับจอ/สลับแท็บ/เครื่องหน่วง) — เตรียมเสียงล่วงหน้า 1.5 วิ และข้ามจังหวะที่เลยเวลาแล้ว
// แทนการยิงย้อนหลังซึ่งเงียบ คลิกของรอบเล่นผ่าน BUS เดียว จึงหยุด/เปลี่ยนจังหวะได้ทันทีแม้เตรียมไว้ล่วงหน้า
let BUS=null,OUT=null;
function newBus(){BUS=ctx.createGain();BUS.connect(master)}
function resched(reset){if(!timer||!BUS)return;const now=ctx.currentTime,i=queue.findIndex(q=>q.t>now+0.02);if(i<0)return;const q=queue[i],old=BUS;queue.length=i;
 try{old.gain.setValueAtTime(0,Math.max(now,q.t-0.005))}catch(e){}setTimeout(()=>{try{old.disconnect()}catch(e){}},2000);newBus();next=q.t;if(!reset)beat=q.n;sched()}
function sched(){if(timer)dgSched();kaWake();const now=ctx.currentTime;
 if(next<now){const sec=60/S.bpm,n=Math.ceil((now-next)/sec);next+=n*sec;beat+=n}
 while(next<now+1.5){const b=beat%S.sig;OUT=BUS;click(next,b==0&&S.sig>1,S.sig==6&&b==3);OUT=null;queue.push({b,t:next,n:beat});next+=60/S.bpm;beat++}
 while(queue.length>32&&queue[0].t<now)queue.shift()}
function draw(){const now=ctx.currentTime;let cur=null;while(queue.length&&queue[0].t<=now){cur=queue.shift()}if(cur!=null)emit(cur.b);if(cur!=null&&el){el.querySelectorAll('.ml').forEach((l,i)=>l.classList.toggle('hit',i==cur.b));el.querySelector('#mbeat').textContent=cur.b+1}raf=requestAnimationFrame(draw)}
function start(){const t0=performance.now();initCtx();try{const p=ctx.resume();if(p&&p.catch)p.catch(()=>{})}catch(e){}beat=0;queue=[];DG.s=0;DG.l=0;DG.last=0;try{BUS&&BUS.disconnect()}catch(e){}newBus();if(S.bpm<70&&!DG.st){DG.st=1;dg('start low bpm '+dgState())}
 // 1.0.152: schedule the first click immediately. Waiting for resume (up to 300 ms) and then
 // adding 60 ms put the beat after the finger had already left the button.
 next=ctx.currentTime+(ctx.state==='running'?0.008:0.012);sched();timer=setInterval(sched,25);kaStart();raf=requestAnimationFrame(draw);
 const ahead=(next-60/S.bpm)-ctx.currentTime; // time of the click that was just queued first
 try{const q0=queue[0];window.__metroLat={press:t0,sched:performance.now(),aheadMs:q0?Math.round((q0.t-ctx.currentTime)*1000):null,state:ctx.state}}catch(e){}
 if('wakeLock' in navigator){navigator.wakeLock.request('screen').then(w=>{if(timer)wake=w}).catch(()=>{})}ui()}
function stop(){clearInterval(timer);timer=null;kaStop();cancelAnimationFrame(raf);queue=[];if(BUS){try{BUS.disconnect()}catch(e){}BUS=null}if(wake){wake.release().catch(()=>{});wake=null}if(el)el.querySelectorAll('.ml').forEach(l=>l.classList.remove('hit'));ui()}
document.addEventListener('visibilitychange',async()=>{if(document.visibilityState=='visible'&&timer&&!wake){try{wake=await navigator.wakeLock.request('screen')}catch(e){}}});
function setBpm(v){v=+v;if(!Number.isFinite(v))return;const o=S.bpm;S.bpm=Math.max(30,Math.min(600,Math.round(v)));save();ui();if(S.bpm!==o)resched()}
function tap(){const n=performance.now();taps=taps.filter(t=>n-t<2500);taps.push(n);if(taps.length>6)taps.shift();if(taps.length>=2){const d=(taps[taps.length-1]-taps[0])/(taps.length-1);setBpm(60000/d)}}
const LIS=new Set();function emit(b){LIS.forEach(f=>{try{f(b,S,!!timer)}catch(e){}})}
function ui(){emit(null);if(!el)return;el.querySelector('#mbpm').textContent=S.bpm;el.querySelector('#kbpm').textContent=S.bpm;el.querySelector('#mrt').style.transform=`translateX(${(30-S.bpm)*10}px)`;el.querySelector('#mruler').setAttribute('aria-valuenow',S.bpm);const g=el.querySelector('#mgo');g.textContent=timer?'⏹ หยุด':'▶ เริ่ม';g.classList.toggle('on',!!timer);g.classList.toggle('playing',!!timer);
 el.querySelectorAll('[data-sig]').forEach(b=>b.classList.toggle('on',+b.dataset.sig==S.sig));el.querySelectorAll('[data-snd]').forEach(b=>b.classList.toggle('on',b.dataset.snd==(S.snd||'beep')));el.querySelectorAll('[data-out]').forEach(b=>b.classList.toggle('on',b.dataset.out==S.out));
 el.querySelector('#mvol').value=Math.round(S.vol*100);el.querySelector('#mvv').textContent=Math.round(S.vol*100)+'%';
 const L=el.querySelector('#mlights');if(L.children.length!=S.sig)L.innerHTML=Array.from({length:S.sig},(_,i)=>`<span class="ml ${i==0&&S.sig>1?'acc':''}">${i+1}</span>`).join('')}
export function metroEl(){if(el)return el;el=document.createElement('div');el.id='metro';el.innerHTML=`
<div class="mwrap">
 <div class="mcard mtop" style="display:none" aria-hidden="true"><!-- v1.84.2: big BPM card removed (dial shows BPM); elements kept for JS --><div class="small">จังหวะ <span id="mbeat"></span></div><div class="mbig"><span id="mbpm">100</span><small> BPM</small></div><div id="mlights"></div></div>
 <div class="kwrap mdial">
  <div class="mbpmrow"><button class="mstep" data-d="-1" aria-label="ลด 1 BPM">−</button><div class="mnum"><span id="kbpm">100</span><small>BPM</small></div><button class="mstep" data-d="1" aria-label="เพิ่ม 1 BPM">+</button></div>
  <div id="mruler" role="slider" tabindex="0" aria-label="เลื่อนปรับ BPM" aria-valuemin="30" aria-valuemax="600"><div id="mrt">${Array.from({length:571},(_,i)=>`<i style="left:${i*10}px"${(i+30)%5?'':' class="maj"'}></i>${(i+30)%10?'':`<span style="left:${i*10}px">${i+30}</span>`}`).join('')}</div><b class="mrn"></b></div>
  <button type="button" id="mtap" class="mtap" aria-label="แตะจับจังหวะ"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 14a8 8 0 0 1-8 8"/><path d="M18 11v-1a2 2 0 0 0-4 0"/><path d="M14 10V9a2 2 0 0 0-4 0v1"/><path d="M10 9.5V4a2 2 0 0 0-4 0v10"/><path d="M18 11a2 2 0 1 1 4 0v3a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-6-2.3l-3.6-3.6a2 2 0 0 1 2.8-2.8L7 15"/></svg><span>แตะจับจังหวะ</span></button>
 </div>
 <div class="small" style="text-align:center">เลื่อนแถบเพื่อปรับ • กดแป้นตามจังหวะเพลง</div>
 <div class="mgrid4"><button data-d="-10">−10</button><button data-d="-5">−5</button><button data-d="5">+5</button><button data-d="10">+10</button></div>
 <button id="mgo" class="mgo">▶ เริ่ม</button>
 <div class="mcard"><div class="lb">เสียงคลิก</div><div class="mgrid4 msnd">${Object.entries(SOUNDS).map(([k,v])=>`<button data-snd="${k}">${v}</button>`).join('')}</div></div>
 <div class="mcard"><div class="lb">ห้องเพลง</div><div class="mgrid4 msig">${Object.entries(SIGS).map(([k,v])=>`<button data-sig="${k}">${v}</button>`).join('')}</div></div>
 <div class="mcard"><div class="lb">ออกเสียงที่หู</div><div class="mgrid3"><button data-out="left">ซ้าย</button><button data-out="both">ทั้งสอง</button><button data-out="right">ขวา</button></div></div>
 <div class="mcard"><div class="lb">ความดัง <span id="mvv"></span></div><input id="mvol" type="range" min="0" max="200" step="5"><div class="small">เกิน 100% = บูสต์ (มีลิมิตเตอร์กันแตก)</div></div>
 <div class="small">เมโทรนอมเล่นแยกจากเพลง (เปิดพร้อมเพลงได้) • ใช้ได้แบบออฟไลน์</div>
</div>`;
 el.addEventListener('pointerdown',e=>{const b=e.target.closest('#mgo');if(!b||e.button>0)return;e.preventDefault();b._pd=performance.now();timer?stop():start()});
 el.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
  if(b.dataset.d)setBpm(S.bpm+(+b.dataset.d));else if(b.id=='mtap'){if(!e.detail)tap()}else if(b.id=='mgo'){if(performance.now()-(b._pd||0)<800)return;timer?stop():start()}
  else if(b.dataset.snd){S.snd=b.dataset.snd;save();ui();initCtx();resched();ctx.resume().then(()=>click(ctx.currentTime+0.02,true,false))}else if(b.dataset.sig){S.sig=+b.dataset.sig;beat=0;save();ui();resched(true)}else if(b.dataset.out){S.out=b.dataset.out;save();route();ui()}});
 const ru=el.querySelector('#mruler'),tp=el.querySelector('#mtap');let drag=null;
 const move=v=>{const o=S.bpm;setBpm(v);if(S.bpm!=o&&navigator.vibrate)try{navigator.vibrate(4)}catch(e){}};
 ru.addEventListener('pointerdown',e=>{if(e.button>0)return;ru.setPointerCapture(e.pointerId);drag={x:e.clientX,bpm:S.bpm};ru.classList.add('turning')});
 ru.addEventListener('pointermove',e=>{if(!drag)return;e.preventDefault();move(drag.bpm-(e.clientX-drag.x)/10)});
 const end=()=>{drag=null;ru.classList.remove('turning')};ru.addEventListener('pointerup',end);ru.addEventListener('pointercancel',end);
 ru.addEventListener('wheel',e=>{e.preventDefault();move(S.bpm+(e.deltaY<0?1:-1))},{passive:false});
 ru.addEventListener('keydown',e=>{const d=e.key=='ArrowUp'||e.key=='ArrowRight'?1:e.key=='ArrowDown'||e.key=='ArrowLeft'?-1:0;if(d){e.preventDefault();move(S.bpm+d)}});
 tp.addEventListener('pointerdown',e=>{if(e.button>0)return;e.preventDefault();tp.classList.add('press');tap()});
 const up=()=>tp.classList.remove('press');tp.addEventListener('pointerup',up);tp.addEventListener('pointercancel',up);tp.addEventListener('pointerleave',up);
 el.querySelector('#mvol').oninput=e=>{S.vol=e.target.value/100;save();if(CH)CH.vol.gain.setTargetAtTime(S.vol,ctx.currentTime,0.01);ui()};
 ui();return el}

// v1.0.148: reusable song name + BPM list (localStorage bp-metro-songs; same origin for Data)
const LSK='bp-metro-songs',LCAP=80,LISL=new Set();
function escH(s){return String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function listNorm(o){
  const items=[];const src=(o&&Array.isArray(o.items))?o.items:(Array.isArray(o)?o:[]);
  for(const it of src){
    if(!it)continue;const name=String(it.name||'').trim().slice(0,80);
    const bpm=Math.max(30,Math.min(600,Math.round(+it.bpm||0)));if(!name||!bpm)continue;
    let sig=+it.sig||4;if(!SIGS[sig])sig=4;
    const id=String(it.id||('m'+Math.random().toString(36).slice(2,10)));
    items.push({id,name,bpm,sig,u:+it.u||0});if(items.length>=LCAP)break}
  const ids=new Set(items.map(x=>x.id));
  const activeId=(o&&o.activeId&&ids.has(o.activeId))?o.activeId:null;
  const del=Object.fromEntries(Object.entries((o&&o.del)||{}).map(([k,v])=>[k,+v||0]).filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1]).slice(0,200));
  return{v:2,items,activeId,t:+(o&&o.t)||0,del}}
function listLoad(){try{return listNorm(JSON.parse(localStorage.getItem(LSK)||'{}'))}catch(e){return listNorm({})}}
function listWrite(o,opt){
  const n=listNorm(o);n.t=(opt&&opt.cloud)?(+o.t||+n.t||Date.now()):Date.now();
  try{localStorage.setItem(LSK,JSON.stringify(n))}catch(e){}
  const ev={list:n,cloud:!!(opt&&opt.cloud)};
  LISL.forEach(f=>{try{f(n,ev)}catch(e){}});
  try{window.dispatchEvent(new CustomEvent('bp-metro-songs',{detail:ev}))}catch(e){}
  return n}
function listNewId(){return 'm'+Date.now().toString(36)+Math.random().toString(36).slice(2,6)}
function listAdd(row){
  const L=listLoad();const one=listNorm({items:[{...row,id:listNewId(),u:Date.now()}]}).items[0];if(!one)return null;
  L.items.unshift(one);if(L.items.length>LCAP)L.items=L.items.slice(0,LCAP);L.activeId=one.id;listWrite(L);return one}
function listUpdate(id,row){
  const L=listLoad();const it=L.items.find(x=>x.id===id);if(!it)return null;
  if(row&&row.name!=null)it.name=String(row.name||'').trim().slice(0,80);
  if(row&&row.bpm!=null)it.bpm=Math.max(30,Math.min(600,Math.round(+row.bpm||it.bpm)));
  if(row&&row.sig!=null&&SIGS[+row.sig])it.sig=+row.sig;
  if(!it.name)return null;it.u=Date.now();listWrite(L);return it}
function listDelete(id){const L=listLoad();L.items=L.items.filter(x=>x.id!==id);L.del[id]=Date.now();if(L.activeId===id)L.activeId=null;listWrite(L);return L}
function listSetActive(id){const L=listLoad();if(id&&!L.items.some(x=>x.id===id))id=null;L.activeId=id||null;listWrite(L);return L.items.find(x=>x.id===L.activeId)||null}
function listSelect(id,applyEngine){
  const L=listLoad();const it=L.items.find(x=>x.id===id);if(!it)return null;
  L.activeId=it.id;listWrite(L);
  if(applyEngine!==false){setBpm(it.bpm);if(SIGS[it.sig]){S.sig=it.sig;beat=0;save();ui();resched(true)}}
  return it}
function listActive(){const L=listLoad();return L.items.find(x=>x.id===L.activeId)||null}
// 1.0.322: merge per song — replacing the whole list by whichever device moved last lost songs added on another device
function listMerge(a,b){const del={...b.del};for(const k in a.del)del[k]=Math.max(a.del[k],del[k]||0);
  const m=new Map(a.items.map(x=>[x.id,x]));for(const it of b.items){const x=m.get(it.id);if(!x||it.u>x.u)m.set(it.id,it)}
  return{items:[...m.values()].filter(x=>!(del[x.id]&&del[x.id]>=x.u)),del}}
const listKey=L=>JSON.stringify([L.items.map(x=>[x.id,x.name,x.bpm,x.sig]).sort(),Object.keys(L.del).sort()]);
function listApplyCloud(ml){
  if(!ml||typeof ml!=='object')return 0;
  const loc=listLoad(),cloud=listNorm(ml),ct=+ml.t||0,lt=+loc.t||0;
  if(!(+ml.v>=2)&&ct<lt)return 0;// older app version: keep ignoring its stale list
  const M=ct>=lt?listMerge(cloud,loc):listMerge(loc,cloud);
  const has=id=>id&&M.items.some(x=>x.id===id);
  M.activeId=has(loc.activeId)?loc.activeId:has(cloud.activeId)?cloud.activeId:null;// the picked song stays per device
  const mine=listKey(M)!==listKey(loc)||M.activeId!==loc.activeId,behind=listKey(M)!==listKey(cloud);
  if(mine){M.t=Math.max(ct,lt)||Date.now();listWrite(M,{cloud:1})}
  if(behind)setTimeout(()=>{try{window.dispatchEvent(new CustomEvent('bp-metro-songs',{detail:{list:listLoad(),cloud:false}}))}catch(e){}},1500);
  return mine?1:0}
try{window.addEventListener('storage',e=>{if(e.key!==LSK)return;const n=listLoad();LISL.forEach(f=>{try{f(n,{list:n,cloud:0,storage:1})}catch(err){}})})}catch(e){}

const MSICO='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13"/><path d="M3 6h.01M3 12h.01M3 18h.01"/></svg>';
function msEnsureCss(){if(document.getElementById('msongs-css'))return;
  const s=document.createElement('style');s.id='msongs-css';s.textContent=`
#msongs{position:fixed;inset:0;z-index:12000;display:flex;padding:16px;box-sizing:border-box;align-items:center;justify-content:center;font-family:inherit;color:#f2f2f7}
#msongs .ms-bk{position:absolute;inset:0;background:rgba(4,4,10,.66);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
#msongs .ms-pn{position:relative;width:min(400px,100%);max-height:min(100%,600px);overflow:hidden;background:#1c1c24;border:1px solid #3a3a48;border-radius:22px;display:flex;flex-direction:column;box-shadow:0 24px 70px rgba(0,0,0,.65)}
#msongs .ms-hd{display:flex;align-items:center;gap:8px;padding:14px 14px 12px 18px;border-bottom:1px solid #2e2e3a;flex:none}
#msongs .ms-hd b{flex:1;font-size:17px;font-weight:800}
#msongs .ms-hd button,#msongs .ms-ft button,#msongs .ms-row button.ms-more{background:#2a2a36;border:1px solid #3a3a48;color:#f2f2f7;border-radius:10px;height:36px;min-width:36px;padding:0 10px;font:inherit;font-weight:700;cursor:pointer}
#msongs .ms-hd #msX{width:40px;height:40px;border-radius:50%;padding:0}
#msongs .ms-pn>.ms-add{flex:none;height:50px;margin:0 14px 14px;background:#30d158;color:#04210d;border:0;border-radius:14px;font:inherit;font-size:16px;font-weight:800;cursor:pointer}
#msongs .ms-pn>.ms-add[hidden]{display:none}
#msongs .ms-bd{overflow:auto;-webkit-overflow-scrolling:touch;padding:12px 14px;flex:1;min-height:0}
#msongs .ms-empty{color:#8e8e9a;font-size:13px;text-align:center;padding:18px 12px;line-height:1.5}
#msongs .ms-row{display:flex;align-items:center;gap:8px;width:100%;text-align:left;background:#252530;border:1px solid #343446;border-radius:14px;padding:13px 14px;min-height:60px;margin:0 0 8px;color:inherit;cursor:pointer;font:inherit;-webkit-user-select:none;user-select:none;touch-action:manipulation}
#msongs .ms-row.on{border-color:#30d158;background:#16321f}
#msongs .ms-row .ms-t{flex:1;min-width:0}
#msongs .ms-row .ms-t b{display:block;font-size:16px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#msongs .ms-row .ms-t small{display:block;margin-top:2px;font-size:13px;font-weight:700;color:#9a9aaa}
#msongs .ms-row button.ms-more{height:32px;min-width:32px;padding:0;flex:none;background:transparent;border-color:transparent;color:#9a9aaa;font-size:18px;letter-spacing:.05em}
#msongs .ms-form{display:flex;flex-direction:column;gap:10px;padding:6px 4px 8px}
#msongs .ms-form label{display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:700;color:#9a9aaa}
#msongs .ms-form input,#msongs .ms-form select{height:40px;border-radius:10px;border:1px solid #3a3a48;background:#12121a;color:#f2f2f7;padding:0 10px;font:inherit;font-size:15px;font-weight:700}
#msongs .ms-ft{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap}
#msongs .ms-ft .ms-del{background:#3a1518;color:#ff8a80;border-color:#5a2024;margin-right:auto}
#msongs .ms-ft .ms-save{background:#30d158;color:#04210d;border-color:transparent}
#msongs .ms-q{width:100%;height:36px;border-radius:10px;border:1px solid #3a3a48;background:#12121a;color:#f2f2f7;padding:0 10px;font:inherit;margin:0 0 8px;font-size:13px}
`;document.head.appendChild(s)}
export function openMetroSongsSheet(opts){
  opts=opts||{};msEnsureCss();
  const prev=document.getElementById('msongs');if(prev)prev.remove();
  const wrap=document.createElement('div');wrap.id='msongs';wrap.setAttribute('role','dialog');wrap.setAttribute('aria-label','รายการเพลงนอมสด');
  const getBpm=()=>{try{return Math.max(30,Math.min(600,Math.round(+(opts.getBpm&&opts.getBpm())||S.bpm||100)))}catch(e){return S.bpm||100}};
  const getSig=()=>{try{const n=+(opts.getSig&&opts.getSig())||S.sig||4;return SIGS[n]?n:4}catch(e){return S.sig||4}};
  const hint=()=>{try{return String((opts.nameHint&&opts.nameHint())||'').trim().slice(0,80)}catch(e){return ''}};
  const applyTo=(it)=>{if(!it)return;if(opts.applyEngine===false){listSetActive(it.id);if(opts.apply)opts.apply(it);return}
    listSelect(it.id,true);if(opts.apply)opts.apply(it)};
  const close=()=>{try{document.removeEventListener('keydown',onKey)}catch(e){}wrap.remove()};
  const onKey=e=>{if(e.key==='Escape'){e.preventDefault();close()}};
  document.addEventListener('keydown',onKey);
  const formView=(edit)=>{
    const it=edit||{name:hint(),bpm:getBpm(),sig:getSig()};wrap.querySelector('#msAdd').hidden=true;
    const sigOpts=Object.entries(SIGS).map(([k,v])=>`<option value="${k}"${+k===+it.sig?' selected':''}>${v}</option>`).join('');
    wrap.querySelector('.ms-bd').innerHTML=`<form class="ms-form" id="msForm">
      <label>ชื่อเพลง<input id="msNameIn" maxlength="80" required placeholder="เช่น ซ่อนกลิ่น" value="${escH(it.name||'')}"></label>
      <label>BPM<input id="msBpmIn" type="number" min="30" max="600" step="1" required value="${escH(it.bpm||100)}"></label>
      <label>ห้องเพลง<select id="msSigIn">${sigOpts}</select></label>
      <div class="ms-ft">${edit?`<button type="button" class="ms-del" id="msDel">ลบ</button>`:''}<button type="button" class="ms-cancel" id="msCancel">ยกเลิก</button><button type="submit" class="ms-save">${edit?'บันทึก':'เพิ่ม'}</button></div>
    </form>`;
    const f=wrap.querySelector('#msForm');
    f.querySelector('#msCancel').onclick=e=>{e.preventDefault();listView()};
    f.onsubmit=e=>{e.preventDefault();const name=f.querySelector('#msNameIn').value.trim();const bpm=+f.querySelector('#msBpmIn').value;const sig=+f.querySelector('#msSigIn').value;
      if(!name||!bpm)return;if(edit){listUpdate(edit.id,{name,bpm,sig})}
      else{const row=listAdd({name,bpm,sig});if(row)applyTo(row)}close()};
    if(edit){f.querySelector('#msDel').onclick=()=>confirmDel(edit)}
    setTimeout(()=>{try{f.querySelector('#msNameIn').focus()}catch(e){}},40);
  };
  const confirmDel=(it)=>{
    wrap.querySelector('.ms-bd').innerHTML=`<div class="ms-form"><div class="ms-empty">ลบ «<span data-noi18n>${escH(it.name)}</span>» ออกจากรายการ?</div>
      <div class="ms-ft"><button type="button" class="ms-cancel" id="msNo">ยกเลิก</button><button type="button" class="ms-del" id="msYes">ลบ</button></div></div>`;
    wrap.querySelector('#msNo').onclick=()=>formView(it);
    wrap.querySelector('#msYes').onclick=()=>{listDelete(it.id);if(opts.apply)opts.apply(null);listView()};
  };
  const listView=()=>{
    wrap.querySelector('#msAdd').hidden=false;const L=listLoad();let items=L.items.slice();
    const q=(wrap.querySelector('.ms-q')&&wrap.querySelector('.ms-q').value||'').trim().toLowerCase();
    if(q)items=items.filter(x=>(x.name+' '+x.bpm).toLowerCase().includes(q));
    const rows=items.map(it=>`<button type="button" class="ms-row${it.id===L.activeId?' on':''}" data-id="${escH(it.id)}"><span class="ms-t"><b data-noi18n>${escH(it.name)}</b><small>${escH(it.bpm)} BPM · ${escH(SIGS[it.sig]||(it.sig+'/4'))}</small></span></button>`).join('');
    const qbox=L.items.length>8?`<input class="ms-q" type="search" placeholder="ค้นชื่อหรือ BPM" value="${escH(q)}">`:'';
    wrap.querySelector('.ms-bd').innerHTML=qbox+(rows?'<div class="ms-hint" style="color:#8a8a96;font-size:12px;padding:2px 4px 6px">แตะ = ใช้เพลงนี้ · กดค้าง = แก้ไข/ลบ</div>':'')+(rows||'<div class="ms-empty">ยังไม่มีเพลงที่เซฟ — กด + เพื่อเพิ่มชื่อเพลงพร้อม BPM</div>');
    const qel=wrap.querySelector('.ms-q');if(qel){qel.oninput=()=>listView();try{qel.focus()}catch(e){}}
    wrap.querySelectorAll('.ms-row').forEach(row=>{
      const id=row.getAttribute('data-id');let t=0,lp=0,sx=0,sy=0;
      const cancel=()=>{clearTimeout(t);t=0};
      row.addEventListener('pointerdown',e=>{if(e.target.closest('[data-edit]'))return;sx=e.clientX;sy=e.clientY;lp=0;cancel();t=setTimeout(()=>{lp=1;const it=listLoad().items.find(x=>x.id===id);if(it)formView(it)},500)});
      row.addEventListener('pointermove',e=>{if(t&&Math.hypot((e.clientX||0)-sx,(e.clientY||0)-sy)>10)cancel()});
      ['pointerup','pointercancel','pointerleave'].forEach(ev=>row.addEventListener(ev,cancel));
      row.addEventListener('click',e=>{if(e.target.closest('[data-edit]')){e.preventDefault();e.stopPropagation();const it=listLoad().items.find(x=>x.id===id);if(it)formView(it);return}
        if(lp){e.preventDefault();return}const it=listLoad().items.find(x=>x.id===id);if(it){applyTo(it);close()}});
    });
  };
  wrap.innerHTML=`<div class="ms-bk" data-close="1"></div><div class="ms-pn"><div class="ms-hd">${MSICO}<b>เพลงนอมสด</b><button type="button" id="msX" aria-label="ปิด">✕</button></div><div class="ms-bd"></div><button type="button" class="ms-add" id="msAdd">+ เพิ่มเพลง</button></div>`;
  wrap.querySelector('.ms-bk').onclick=close;wrap.querySelector('#msX').onclick=close;
  wrap.querySelector('#msAdd').onclick=()=>formView(null);
  wrap.querySelector('.ms-pn').addEventListener('click',e=>e.stopPropagation());
  document.body.appendChild(wrap);listView();
  return wrap}

window.__metro={get ctx(){return ctx},get S(){return S},get clicks(){return CLK},get keepAlive(){return !!KA},get accents(){return ACC},get state(){return{...S,running:!!timer,ctxTime:ctx&&ctx.currentTime,sched:beat}},setBpm:setBpm,
 // v1.0.36: one-page นอมสด block drives the same engine (no second metronome)
 start:()=>{if(!timer)return start()},stop:()=>{if(timer)stop()},toggle:()=>timer?stop():start(),tap:tap,get taps(){return taps.length},
 setVol:v=>{v=+v;if(!Number.isFinite(v))return;S.vol=Math.max(0,Math.min(2,v));save();if(CH)CH.vol.gain.setTargetAtTime(S.vol,ctx.currentTime,0.01);ui()},
 setOut:o=>{if(o!='left'&&o!='right')o='both';S.out=o;save();route();ui()},setSig:n=>{n=+n;if(!SIGS[n])return;S.sig=n;beat=0;save();ui();resched(true)},
 on:f=>{LIS.add(f);return()=>LIS.delete(f)},off:f=>LIS.delete(f),sigs:SIGS,
 // v1.0.148 named list
 listGet:listLoad,listPack:listLoad,listAdd,listUpdate,listDelete,listSelect,listSetActive,listActive,listApply:listApplyCloud,
 listOn:f=>{LISL.add(f);return()=>LISL.delete(f)},openList:openMetroSongsSheet};

window.__metroNew={async render(name,vol){const sv=[ctx,master,NB,S.snd,CH,S.vol];ctx=new OfflineAudioContext(1,22050,44100);NB=null;S.vol=vol;CH=chain(ctx);master=CH.inp;CH.out.connect(ctx.destination);S.snd=name;click(0.01,true,false);click(0.26,false,false);const b=await ctx.startRendering();[ctx,master,NB,S.snd,CH,S.vol]=sv;return b.getChannelData(0)}};
