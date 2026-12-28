// ความดังของเพลงบนเด็ค A/B: ช่องตัวเลขข้างปุ่มเล่นต่อเนื่อง · แตะแล้วปรับ − + หรือ "ให้เท่ากับอีกเด็ค"
// วัดจากไฟล์ที่เด็คถอดรหัสไว้แล้ว (สูตรเดียวกับตอนนำเข้า) · 0 dB = ระดับมาตรฐาน -15 LUFS
(function(W){
'use strict';
const TARGET=-15,MAXTRIM=12;
const r1=x=>+x.toFixed(1);
const lk=m=>-0.691+10*Math.log10(m);
// blocks = พลังงานเฉลี่ยของทุกช่วง 0.1 วิ (หลังกรอง K) → หน้าต่าง 0.4 วิ แล้วตัดช่วงเงียบออก
function integrated(blocks){
 let g=[];for(let i=0;i+4<=blocks.length;i++){const m=(blocks[i]+blocks[i+1]+blocks[i+2]+blocks[i+3])/4;if(m>0&&lk(m)>-70)g.push(m)}
 if(!g.length)return null;
 const mean=a=>a.reduce((s,x)=>s+x,0)/a.length,gate=lk(mean(g))-10;
 return lk(mean(g.filter(m=>lk(m)>gate)))}
const gnFrom=(I,P)=>r1(Math.min(TARGET-I,-1-P+6));
const rel=(I,gain,old)=>I==null?null:I+gain+(old?-6:0)-TARGET;
const text=x=>{if(x==null)return'—';const n=Math.round(x);return(n>0?'+':'')+(n||0)+' dB'};
const matchTrim=(trim,mine,other)=>mine==null||other==null?null:Math.max(-MAXTRIM,Math.min(MAXTRIM,Math.round((trim+other-mine)*2)/2));
const LS='bp-loud';
let M={};try{M=JSON.parse(W.localStorage.getItem(LS)||'{}')||{}}catch(e){}
const use={}; // ค่าที่ยอมให้ใช้ปรับเสียงแล้ว (ไม่เปลี่ยนความดังกลางเพลงที่กำลังเล่น)
const gnOf=id=>use[id]==null?null:use[id];
W.SSLOUD={integrated,gnFrom,rel,text,matchTrim,gnOf};
if(typeof document==='undefined')return;

const H=()=>W.__loudHost;
const keyOf=d=>d.id+':'+Math.round(d.buf.duration*10);
const save=()=>{try{const k=Object.keys(M);for(const x of k.slice(0,Math.max(0,k.length-1500)))delete M[x];W.localStorage.setItem(LS,JSON.stringify(M))}catch(e){}};
let busy=false;const failed=new Set();
const pause=()=>new Promise(r=>setTimeout(r,0));
async function measure(d){
 const b=d.buf,sr=b.sampleRate,ch=Math.min(b.numberOfChannels-1,d.ch);
 const oc=new OfflineAudioContext(1,b.length,sr),mono=oc.createBuffer(1,b.length,sr);mono.copyToChannel(b.getChannelData(ch),0);
 const src=oc.createBufferSource();src.buffer=mono;
 const hs=oc.createBiquadFilter();hs.type='highshelf';hs.frequency.value=1681;hs.gain.value=4;
 const hp=oc.createBiquadFilter();hp.type='highpass';hp.frequency.value=38;hp.Q.value=0.5;
 src.connect(hs);hs.connect(hp);hp.connect(oc.destination);src.start();
 const k=(await oc.startRendering()).getChannelData(0),step=Math.floor(sr*0.1),blocks=[];
 // คิดทีละช่วงแล้วพัก กันหน้าจอและเสียงสะดุดตอนอีกเด็คกำลังเล่น
 for(let i=0,n=0;i+step<=k.length;i+=step){let s=0;for(let j=i;j<i+step;j++)s+=k[j]*k[j];blocks.push(s/step);if(++n%50===0)await pause()}
 let pk=0;for(let c=0;c<b.numberOfChannels;c++){const x=b.getChannelData(c);for(let i=0;i<x.length;i++){const v=x[i]<0?-x[i]:x[i];if(v>pk)pk=v;if(i%500000===499999)await pause()}}
 const I=integrated(blocks),P=20*Math.log10(pk||1e-9);
 return I==null?null:{I:r1(I),gn:gnFrom(I,P)}}

// ---------- หน้าจอ ----------
const CSS=`html body #op-dualui .dd-master>button.ldchip{flex:0 0 76px;width:76px;min-width:0;height:100%;min-height:36px;max-height:42px;margin:0;padding:0 8px;display:flex;flex-direction:column;justify-content:center;gap:3px;border-radius:12px;background:#17171c;border:1px solid var(--d);box-shadow:none;font:700 12px 'Noto Sans Thai',system-ui,sans-serif;color:var(--v)}
html body #op-dualui .ldchip span{display:flex;justify-content:space-between;width:100%;white-space:nowrap}
html body #op-dualui .ldchip b{color:var(--d)}
html body #op-dualui .ldchip i{display:block;width:100%;height:5px;border-radius:3px;background:#2a2a31;overflow:hidden}
html body #op-dualui .ldchip i u{display:block;height:100%;background:var(--v)}
#ldpop{position:fixed;z-index:2147483000;width:300px;max-width:calc(100vw - 16px);box-sizing:border-box;padding:10px;border-radius:16px;border:1px solid var(--d);background:#1b1b21;box-shadow:0 10px 30px #000c;font:700 13px 'Noto Sans Thai',system-ui,sans-serif;color:#eee}
html body #ldpop button{margin:0;box-shadow:none;border:1px solid #3a3a44;background:#26262e;color:#eee;border-radius:12px;font:700 13px 'Noto Sans Thai',system-ui,sans-serif;padding:0;min-width:0}
html body #ldpop .ld-h{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;color:var(--d)}
html body #ldpop button[data-x]{width:36px;height:32px;min-height:32px}
html body #ldpop .ld-r{display:grid;grid-template-columns:64px 1fr 64px;gap:8px;align-items:center}
html body #ldpop .ld-r button{height:48px;font:800 24px system-ui,sans-serif}
html body #ldpop .ld-r output{text-align:center;font:800 24px system-ui,sans-serif;color:var(--v)}
html body #ldpop button[data-match]{width:100%;height:38px;margin-top:8px;background:#f5a623;border-color:#f5a623;color:#111}
html body #ldpop button:disabled{opacity:.4}`;
const DC={A:'#ff9f0a',B:'#4cc2ff'};
let pop=null,popW='';const chips={};
function info(w){
 const d=H()&&H().info(w);if(!d||!d.id)return{id:null,rel:null};
 const m=d.buf?M[keyOf(d)]:null,I=d.I!=null?d.I:m?m.I:null;
 // ใช้ค่าที่วัดได้กับเพลงที่ยังไม่มีค่า เฉพาะตอนเด็คนั้นไม่ได้เล่น
 if(m&&use[d.id]!==m.gn&&!H().playing(d.id)){use[d.id]=m.gn;H().apply()}
 const gain=H().gain(d.id);
 return Object.assign({},d,{rel:rel(I,gain,d.old),need:!m&&d.I==null&&!!d.buf})}
const colorOf=x=>x==null?'#8a8a93':Math.abs(x)<1.5?'#30d158':'#ff9f0a';
function chip(w){
 let c=chips[w];
 if(!c){c=chips[w]=document.createElement('button');c.type='button';c.className='ldchip';c.style.setProperty('--d',DC[w]);
  c.setAttribute('data-noi18n','');c.innerHTML='<span><b>'+w+'</b><em style="font-style:normal"></em></span><i><u></u></i>';
  c.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();popW===w?close():open(w)})}
 return c}
function set(el,prop,v){if(el[prop]!==v)el[prop]=v}
function paintChip(w,n){
 const c=chip(w),x=n.rel;c.style.setProperty('--v',colorOf(x));set(c.querySelector('em'),'textContent',text(x));
 c.querySelector('u').style.width=(x==null?0:Math.max(6,Math.min(100,62+x*6)))+'%';
 c.setAttribute('aria-label','ความดังเด็ค '+w+' '+text(x))}
function paintPop(n,o){
 if(!pop)return;pop.style.setProperty('--v',colorOf(n.rel));set(pop.querySelector('output'),'textContent',text(n.rel));
 for(const b of pop.querySelectorAll('[data-step]'))b.disabled=!n.id;
 pop.querySelector('[data-match]').disabled=n.rel==null||o.rel==null}
function close(){if(pop)pop.remove();pop=null;popW=''}
function open(w){
 close();popW=w;const o=w==='A'?'B':'A';
 pop=document.createElement('div');pop.id='ldpop';pop.setAttribute('data-noi18n','');pop.setAttribute('role','dialog');pop.setAttribute('aria-label','ความดังเด็ค '+w);pop.style.setProperty('--d',DC[w]);
 pop.innerHTML='<div class="ld-h"><span>ความดังเด็ค '+w+'</span><button type="button" data-x aria-label="ปิด">✕</button></div><div class="ld-r"><button type="button" data-step="-1" aria-label="เบาลง">−</button><output></output><button type="button" data-step="1" aria-label="ดังขึ้น">+</button></div><button type="button" data-match>ให้เท่ากับเด็ค '+o+'</button>';
 pop.addEventListener('click',e=>{e.stopPropagation();const b=e.target.closest('button');if(!b)return;
  if('x' in b.dataset)return close();
  const n=info(w);if(!n.id)return;
  if(b.dataset.step)H().setTrim(n.id,Math.max(-MAXTRIM,Math.min(MAXTRIM,n.trim+ +b.dataset.step)));
  else{const t=matchTrim(n.trim,n.rel,info(o).rel);if(t!=null)H().setTrim(n.id,t)}
  tick()});
 document.body.appendChild(pop);tick();
 const r=chip(w).getBoundingClientRect(),h=pop.offsetHeight,pw=pop.offsetWidth;
 pop.style.left=Math.max(8,Math.min(W.innerWidth-pw-8,w==='A'?r.left:r.right-pw))+'px';
 pop.style.top=Math.max(8,r.bottom+8+h<=W.innerHeight?r.bottom+8:r.top-h-8)+'px'}
function tick(){
 if(!H())return;
 const bar=document.querySelector('#op-dualui .dd-master');
 if(!bar||!bar.offsetParent){close();return}
 if(chip('A').parentNode!==bar||bar.firstChild!==chips.A)bar.insertBefore(chips.A,bar.firstChild);
 if(chip('B').parentNode!==bar||bar.lastChild!==chips.B)bar.appendChild(chips.B);
 const n={A:info('A'),B:info('B')};
 paintChip('A',n.A);paintChip('B',n.B);
 if(pop)paintPop(n[popW],n[popW==='A'?'B':'A']);
 const next=[n.A,n.B].find(x=>x.need&&!failed.has(keyOf(x)));
 if(next&&!busy){busy=true;const k=keyOf(next);
  measure(next).then(m=>{if(m){M[k]=m;save()}else failed.add(k)}).catch(()=>failed.add(k)).then(()=>{busy=false;tick()})}}
const st=document.createElement('style');st.textContent=CSS;document.head.appendChild(st);
document.addEventListener('click',()=>close());
W.addEventListener('resize',close);
setInterval(tick,500);
})(window);
