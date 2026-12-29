// กลองลูป: แพด 27 จังหวะ เสียงเครื่องเคาะ (เพอร์คัสชัน) · เปลี่ยนจังหวะ/ท่อนที่ต้นห้องถัดไป
(function(W){
'use strict';
// ตัวอักษร 1 ตัว = เขบ็ตสองชั้น: x หนัก, o เบา, . ว่าง
// คองก้า cg(สูง) cl(ต่ำ) cs(ตบ) · บองโก้ bh bl · ดาร์บูกา dd(ดุม) dt(เต็ก) · เฟรมดรัม fl fm(ปิด)
// sk เชคเกอร์ · tb ts แทมบูรีน · cb cm คาวเบลล์ · cv กรับ · wb วูดบล็อก · gl gs กิโร · cp ตบมือ · tr tm สามเหลี่ยม · g ฉิ่ง
// fill = เครื่องที่ใช้ไล่ลูกส่ง (สูง → ต่ำ)
const HAND=['dt','dd','fl'];
const RH=[
 {id:'molam1',n:'หมอลำ 1',sig:'2/4',bpm:118,fill:HAND,
  A:{dd:'x..x..o.',dt:'..x...xo',fm:'....x...',g:'x.o.x.o.',sk:'xoxoxoxo'},
  B:{dd:'x..x..x.',dt:'..xo.xox',fl:'x.......',g:'x.o.x.o.',sk:'xoxoxoxo'}},
 {id:'molam2',n:'หมอลำ 2',sig:'2/4',bpm:128,fill:HAND,
  A:{dd:'x..xx...',dt:'..x...xo',cb:'x...o...',g:'..x...x.',tb:'....x...'},
  B:{dd:'x..xx..x',dt:'.xx..xx.',cb:'x.o.x.o.',g:'x.x.x.x.',tb:'..x...x.'}},
 {id:'serng',n:'เซิ้ง',sig:'2/4',bpm:124,fill:HAND,
  A:{dd:'x.ox..x.',fl:'x...x...',g:'..x...x.',cv:'....x...'},
  B:{dd:'xxox.xo.',fl:'x..ox...',dt:'....x..x',g:'..x...x.',cv:'..x...x.'}},
 {id:'ramwong',n:'รำวง',sig:'2/4',bpm:108,fill:HAND,
  A:{fl:'x...x...',dt:'..x...xx',dd:'....x...',g:'x...x...',cv:'....x...'},
  B:{fl:'x...x..o',dt:'..xx..xx',dd:'x..ox...',g:'x.x.x.x.',cv:'x..x..x.'}},
 {id:'chacha',n:'สามช่า',sig:'4/4',bpm:120,fill:['bh','cg','cl'],
  A:{cl:'x.......o.......',cs:'....x...........',cg:'............x.x.',bh:'x.o.x.o.x.o.x.o.',cb:'x...x...x...x...',cm:'..o...o...o...o.',gs:'....x.x.....x.x.'},
  B:{cl:'x.....x.x.......',cs:'....x.......x...',cg:'......x.......xx',bh:'x.xox.xox.xox.xo',bl:'..............x.',cb:'x...x.x.x...x.x.',cm:'..o.....o.o.....',gl:'x.......x.......'}},
 {id:'pop',n:'ป๊อป',sig:'4/4',bpm:100,fill:['cg','cs','cl'],
  A:{cl:'x.......x.x.....',cs:'....x.......x...',sk:'xoxoxoxoxoxoxoxo'},
  B:{cl:'x.....x.x.x....x',cs:'....x..o....x...',sk:'xoxoxoxoxoxoxoxo',tb:'....x.......x...'}},
 {id:'rock',n:'ร็อค',sig:'4/4',bpm:120,fill:['cg','cs','cl'],
  A:{cl:'x.......x.x.....',cs:'....x.......x...',tb:'x.x.x.x.x.x.x.x.'},
  B:{cl:'x.x.....x.x...x.',cs:'....x.......x...',cp:'....x.......x...',cb:'x...x...x...x...',ts:'..x...x...x...x.'}},
 {id:'disco',n:'ดิสโก้',sig:'4/4',bpm:122,fill:['cg','cg','cl'],
  A:{cl:'x...x...x...x...',cp:'....x.......x...',sk:'xoxoxoxoxoxoxoxo',ts:'..x...x...x...x.'},
  B:{cl:'x...x...x...x...',cp:'....x.......x...',cg:'..x...xx..x...xx',sk:'xoxoxoxoxoxoxoxo',ts:'..x...x...x...x.',tb:'....x.......x...'}},
 {id:'slow',n:'สโลว์',sig:'6/8',bpm:66,fill:['bh','bh','bl'],
  A:{bl:'x.....o.....',bh:'......x.....',sk:'x.o.o.x.o.o.',tr:'x...........'},
  B:{bl:'x...o.....o.',bh:'..o...x...ox',sk:'x.o.o.x.o.o.',tr:'x.....x.....',tm:'...o.....o..'}},
 {id:'reggae',n:'เร็กเก้',sig:'4/4',bpm:80,fill:['bh','bh','bl'],
  A:{bl:'........x.......',wb:'........x.......',sk:'..x...x...x...x.',gs:'....x.......x...'},
  B:{bl:'....x.......x...',bh:'..x...xo..x...xo',wb:'....x.......x..o',sk:'x.x.o.x.x.x.o.x.',gl:'..............x.'}},
 {id:'ska',n:'สกา',sig:'4/4',bpm:140,fill:['cs','cg','cl'],
  A:{cl:'x...x...x...x...',cs:'....x.......x...',tb:'..x...x...x...x.'},
  B:{cl:'x...x...x...x...',cs:'....x..o....x.o.',cg:'..........x...xx',tb:'..x...x...x...x.',cb:'x...x...x...x...'}},
 {id:'phutai',n:'ภูไท',sig:'2/4',bpm:96,fill:HAND,
  A:{dd:'x...x.x.',dt:'..x....x',fm:'....x...',g:'x...o...'},
  B:{dd:'x..x.x..',dt:'..x...xx',fl:'x.......',g:'x.o.x.o.',cv:'....x...'}},
 {id:'toei',n:'เต้ย',sig:'2/4',bpm:112,fill:HAND,
  A:{dd:'x...x...',dt:'..xo..xo',g:'x.o.x.o.',cv:'....x..x'},
  B:{dd:'x..ox...',dt:'..xx..xo',g:'x.o.x.o.',cv:'..x...x.',sk:'xoxoxoxo'}},
 {id:'lamploen',n:'ลำเพลิน',sig:'2/4',bpm:120,fill:HAND,
  A:{fl:'x...x...',dd:'...x..x.',dt:'.x...x..',g:'..x...x.'},
  B:{fl:'x...x..x',dd:'..xx..x.',dt:'xo.x.o.x',g:'..x...x.',tb:'....x...'}},
 {id:'tangwai',n:'ตังหวาย',sig:'2/4',bpm:104,fill:HAND,
  A:{dd:'x.....x.',dt:'..x.x..x',sk:'x.o.x.o.',g:'x...o...'},
  B:{dd:'x..x..x.',dt:'.xx.x.xx',fm:'....x...',sk:'xoxoxoxo',g:'x.o.x.o.'}},
 {id:'bangfai',n:'เซิ้งบั้งไฟ',sig:'2/4',bpm:132,fill:HAND,
  A:{fl:'x.x.x...',dd:'x...x.x.',cb:'x...x...',g:'..x...x.'},
  B:{fl:'x.x.x.x.',dd:'x..xx.x.',dt:'.x.x.x.x',cb:'x.o.x.o.',g:'..x...x.'}},
 {id:'lamsing',n:'ลำซิ่ง',sig:'2/4',bpm:148,fill:['cg','cs','cl'],
  A:{cl:'x...x...',cs:'..x...x.',sk:'xoxoxoxo',g:'..x...x.'},
  B:{cl:'x..xx...',cs:'..x...x.',dt:'...x.x.x',sk:'xoxoxoxo',cb:'x...x...'}},
 {id:'lohtoob',n:'ผู้ไทเลาะตูบ',sig:'2/4',bpm:116,fill:HAND,
  A:{dd:'x.x...x.',dt:'...x.x..',fl:'x...x...',g:'x...o...'},
  B:{dd:'x.x..xx.',dt:'...x...x',fl:'x...x...',g:'x.o.x.o.',cv:'..x...x.'}},
 {id:'toeislow',n:'ลำเต้ย ช้า',sig:'2/4',bpm:80,fill:HAND,
  A:{dd:'x...o...',dt:'......x.',fm:'....x...',g:'x...o...'},
  B:{dd:'x..ox...',dt:'..x...xo',fm:'....x...',sk:'x.o.x.o.',g:'x.o.x.o.'}},
 {id:'maengtap',n:'แมงตับเต่า',sig:'2/4',bpm:124,fill:HAND,
  A:{dd:'x..x.x..',dt:'..x...x.',cv:'x...x...',g:'..x...x.'},
  B:{dd:'x..x.x.x',dt:'.xx..xx.',cv:'x..x..x.',wb:'....x...',g:'..x...x.'}},
 {id:'hiphop',n:'ฮิปฮอป',sig:'4/4',bpm:92,fill:['cg','cs','cl'],
  A:{cl:'x.........x.....',cp:'....x.......x...',sk:'x.o.x.o.x.o.x.o.',wb:'..............x.'},
  B:{cl:'x......x..x.....',cp:'....x.......x...',sk:'xoxoxoxoxoxoxoxo',wb:'..x.......x...x.',cs:'.......o.......o'}},
 {id:'rnb',n:'R&B',sig:'4/4',bpm:76,fill:['bh','bh','bl'],
  A:{bl:'x......o..x.....',cp:'....x.......x...',sk:'xooxxooxxooxxoox',tm:'..............x.'},
  B:{bl:'x......o..x..o..',cp:'....x.......x..o',sk:'xooxxooxxooxxoox',bh:'..x...o..x...o..',tr:'x...............'}},
 {id:'jazz',n:'แจ๊ส',sig:'4/4',len:12,pb:3,bpm:132,fill:['bh','bh','bl'],
  A:{tm:'x..x.ox..x.o',tb:'...o.....o..',bl:'x...........',bh:'.....o......'},
  B:{tm:'x..x.ox..x.o',tb:'...o.....o..',bl:'x.....o.....',bh:'..o..o....ox'}},
 {id:'waltz',n:'วอลทซ์',sig:'3/4',len:12,bpm:90,fill:['cg','cs','cl'],
  A:{cl:'x...........',cs:'....o...o...',sk:'x.o.x.o.x.o.',tr:'x...........'},
  B:{cl:'x.........o.',cs:'....x...x...',sk:'x.o.x.o.x.o.',tb:'....x...x...',tr:'x...........'}},
 {id:'beguine',n:'บีกิน',sig:'4/4',bpm:112,fill:['bh','cg','cl'],
  A:{bl:'x.......x.......',cs:'..x.......x.....',cg:'......x.......xx',sk:'xoxoxoxoxoxoxoxo',cv:'x..x..x...x.x...'},
  B:{bl:'x.....o.x.......',cs:'..x.......x.....',cg:'......xx......xx',bh:'x.o.x.oox.o.x.oo',sk:'xoxoxoxoxoxoxoxo',cb:'x...x...x...x...'}},
 {id:'bossa',n:'บอสซาโนวา',sig:'4/4',bpm:72,fill:['bh','bh','bl'],
  A:{bl:'x..ox..ox..ox..o',cv:'x..x..x...x..x..',sk:'xoooxoooxoooxooo'},
  B:{bl:'x..ox..ox..ox..o',cv:'x..x..x...x..x..',sk:'xoxoxoxoxoxoxoxo',tm:'..o...o...o...o.',bh:'......o.......oo'}},
 {id:'talung',n:'ตะลุง',sig:'2/4',bpm:132,fill:HAND,
  A:{fl:'x...x...',dt:'..x...xx',wb:'x.x.x.x.',g:'..x...x.'},
  B:{fl:'x...x.x.',dt:'..xx..xx',wb:'x.xxx.xx',cv:'....x...',g:'..x...x.'}}
];
// ความดังของแต่ละเครื่อง (ไฟล์เสียงทุกไฟล์ดังสุดเท่ากัน ปรับสมดุลที่นี่)
const LEVEL={cg:0.9,cl:0.9,cs:0.75,bh:0.7,bl:0.75,sk:0.4,tb:0.4,ts:0.35,cb:0.55,cm:0.45,cv:0.4,wb:0.45,ag:0.45,ab:0.45,mr:0.45,wc:0.35,kr:0.55,cp:0.55,tr:0.25,tm:0.22,ws:0.3,fc:0.6,ca:0.45,vs:0.45,sb:0.7,g:0.5};
const VOICES=Object.keys(LEVEL);
// เอาเสียงเฟรมดรัมกับดาร์บูกาออก: ลายเดิมย้ายไปตีด้วยคองก้า
const SWAP={dd:'cl',dt:'cs',fl:'cl',fm:'cg'},DROP=['gs','gl']; // กิโรเอาออกทั้งหมด
const hitsIn=p=>(String(p||'').match(/[xo]/g)||[]).length;
const mix=(a,b)=>a?[...a].map((c,i)=>c==='x'||b[i]==='x'?'x':c==='o'||b[i]==='o'?'o':'.').join(''):b;
// บองโก้แบบตีเป็นจังหวะ: สูงเดินครึ่งจังหวะ · ต่ำรับช่วงยกกับท้ายห้อง
function bongo(k,n,pb){const h=Math.max(1,Math.floor(pb/2));
 return Array.from({length:n},(_,i)=>k==='bh'?(i%h?'.':i%pb?'o':'x'):i===n-pb?'x':(i===h||i===n-h)?'o':'.').join('')}
for(const r of RH){
 r.fill=r.fill.map(k=>SWAP[k]||k);
 for(const v of ['A','B']){const out={};
  for(const [k,p] of Object.entries(r[v])){if(DROP.includes(k))continue;const to=SWAP[k]||k;out[to]=mix(out[to],p)}
  for(const k of ['bh','bl'])if(out[k]&&hitsIn(out[k])<3)out[k]=bongo(k,out[k].length,r.pb||(r.sig==='6/8'?6:4));
  if(r.id==='chacha'){delete out.cm;out.cb='x...x...x...x...'} // คาวเบลล์จังหวะละหนึ่งทีแบบรำวง
  r[v]=out}}
// ฉิ่ง-ฉับ: สลับตามลำดับที่ตีในห้อง
const chubAt=(p,i)=>hitsIn(p.slice(0,i))%2===1;
// แท็บแนวเพลงบนหน้ากลองลูป
const TABS=[
 {id:'ram',n:'รำวง·สามช่า',c:'#ff6b8b',r:['ramwong','chacha','talung']},
 {id:'isan',n:'หมอลำ·อีสาน',c:'#4ecb71',r:['molam1','molam2','serng','phutai','toei','lamploen','tangwai','bangfai','lamsing','lohtoob','toeislow','maengtap']},
 {id:'inter',n:'สากล',c:'#4db8ff',r:['pop','rock','disco','slow','reggae','ska','hiphop','rnb','jazz','waltz','beguine','bossa']}
];
const tabOf=id=>(TABS.find(t=>t.r.includes(id))||TABS[1]).id;
// โซโล่: เครื่องหนังสูง/กลาง/ต่ำ (h m l = fill ของจังหวะนั้น) สลับ 2 ห้อง ทับเครื่องคุมจังหวะของท่อนร้อง
const SOLO={'3/4':['h.h.hhm.mml.','hhm.h.h.hml.'],8:['h.hhm.hl','hhm.h.lm'],12:['h..hh.m.ml.l','hh.h.mm.hl..'],16:['h.hh.m.hh.hm.l.l','hhm.hhm.h.l.mml.']};
function soloHits(r,i,bar){
 const out=[];for(const k in r.A){const c=r.A[k][i];if(c!=='.'&&!r.fill.includes(k))out.push([k,c==='x'?1:0.5])}
 const d=(SOLO[r.sig]||SOLO[lenOf(r)])[bar%2][i];if(d!=='.')out.push([r.fill['hml'.indexOf(d)],i%2?0.65:1]);
 return out}
const lenOf=r=>r.len||(r.sig==='2/4'?8:r.sig==='6/8'?12:16);
const perBeat=r=>r.pb||(r.sig==='6/8'?6:4); // 6/8 นับ BPM ที่จังหวะใหญ่ (3 เขบ็ต)
const get=id=>RH.find(r=>r.id===id)||RH[0];
const stepSec=(r,bpm)=>60/bpm/perBeat(r);
// ลูกส่ง: ครึ่งหลังของห้องไล่เครื่องหนังจากสูงลงต่ำ
function fillHits(r,i){const n=lenOf(r),h=n/2,q=(i-h)/(n-h),out=[];
 if(i%perBeat(r)===0)out.push([r.fill[2],1]);
 out.push([r.fill[q<0.34?0:q<0.67?1:2],i%2?0.65:1]);return out}
function hitsAt(r,v,i,fill,bar){
 if(fill&&i>=lenOf(r)/2)return fillHits(r,i);
 if(v==='S')return soloHits(r,i,bar||0);
 const P=r[v]||r.A,out=[];
 for(const k in P){const c=P[k][i];if(c==='x')out.push([k,1]);else if(c==='o')out.push([k,0.5])}
 return out}

// ตำแหน่งซ้ายขวาของแต่ละเครื่อง เหมือนยืนฟังวงเคาะหน้าเวที
const PAN={cg:-0.25,cl:-0.35,cs:-0.12,bh:0.22,bl:0.3,sk:0.5,tb:-0.45,ts:-0.45,cb:0.35,cm:0.35,cv:-0.5,wb:0.4,ag:0.3,ab:0.25,mr:-0.5,wc:0.4,kr:-0.2,cp:0.1,tr:0.55,tm:0.55,ws:0,fc:0.25,ca:-0.45,vs:-0.3,sb:0.45,g:0.45};
const CHOKE={tm:'tri',tr:'tri',cm:'bell',cb:'bell'};
// น้ำหนักมือและการ "หน่วง" ตามตำแหน่งในจังหวะ: ต้นจังหวะหนักและตรง ช่องยกเบาและช้าลงนิด
function feel(pos){if(!pos)return {amp:1,lag:0};const pb=perBeat(pos.r),q=pos.i%pb;
 if(q===0)return {amp:1.06,lag:0};
 if(pb===4)return q===2?{amp:0.93,lag:pos.step*0.03}:{amp:0.8,lag:pos.step*0.09};
 return {amp:0.86,lag:pos.step*0.02}}

// ---------- เพลงจำจังหวะ (เก็บในเครื่องนี้เท่านั้น) ----------
function songMem(store){const KEY='bp-drum-song';
 const all=()=>{try{const o=JSON.parse(store.getItem(KEY)||'{}');return o&&typeof o==='object'?o:{}}catch(e){return {}}};
 const put=o=>{try{store.setItem(KEY,JSON.stringify(o))}catch(e){}};
 return {all,
  get(song){const x=all()[song];return x&&RH.some(r=>r.id===x.id)?x:null},
  set(song,id,bpm,v){const o=all();o[song]={id,bpm,v};put(o)},
  del(song){const o=all();delete o[song];put(o)}}}
const songLabel=x=>get(x.id).n+' '+x.bpm;

// เครื่องเดินจังหวะ (ไม่แตะเสียงหรือหน้าจอ): next() คืนสิ่งที่ต้องตีใน 1 ช่อง แล้วเลื่อนต่อ
function machine(){
 const M={id:'molam1',v:'A',i:0,bar:0,playing:false,nid:null,nv:null,fill:false,filled:false,ending:false,crash:false};
 M.start=function(id){if(id)M.id=id;Object.assign(M,{i:0,bar:0,playing:true,nid:null,nv:null,fill:false,filled:false,ending:false,crash:false})};
 M.stop=function(){Object.assign(M,{playing:false,nid:null,nv:null,fill:false,filled:false,ending:false,crash:false,i:0})};
 M.pad=function(id){if(!M.playing){M.id=id;return}M.nid=id===M.id?null:id};
 M.part=function(v){if(!M.playing){M.v=v;return}M.nv=v===M.v?null:v};
 M.doFill=function(){if(M.playing)M.fill=true};
 M.end=function(){if(M.playing){M.ending=true;M.fill=true}};
 M.next=function(){
  if(!M.playing)return null;
  if(M.i===0){
   if(M.ending&&M.filled){const h={hits:[[get(M.id).fill[2],1],['tr',1],['tb',1]],r:get(M.id),i:0,stop:true};M.stop();return h}
   if(M.nid){M.id=M.nid;M.nid=null}
   if(M.nv){M.v=M.nv;M.nv=null}
  }
  const r=get(M.id),i=M.i,n=lenOf(r),v=M.v,bar=M.bar,hits=hitsAt(r,v,i,M.fill,bar);
  if(i===0&&M.crash){hits.push(['tb',1]);M.crash=false}
  if(M.fill&&i>=n/2)M.filled=true;
  M.i=(i+1)%n;if(!M.i)M.bar++;
  if(M.i===0&&M.filled){M.fill=false;if(!M.ending){M.filled=false;M.crash=true}}
  return {hits,r,i,v,bar}};
 return M}

const CREDIT='เสียงเครื่องเคาะ: VCSL (CC0)';
// เทคสำรองของเสียงเบา/แรง สลับกันตีไม่ให้ซ้ำ
const RR={cg:['b','b'],cl:['b','b'],cs:['b','b'],bh:['b','b'],bl:['b','b'],fl:['b','b'],fm:['b','b'],sk:['b','b'],cp:['bcd','bcd'],tr:['b','b'],tm:['b','b'],mr:['b','b'],ca:['b','b'],sb:['b','']};
const takes=(k,n)=>k==='g'?['g_1']:['perc/'+k+'_'+n].concat([...((RR[k]||[])[n-1]||'')].map(c=>'perc/'+k+'_'+n+c));
// สุ่มเทค แต่ไม่ซ้ำกับครั้งก่อน
function pick(list,last,rnd){const l=list.length>1?list.filter(x=>x!==last):list;return l[Math.floor(rnd*l.length)%l.length]}
const files=VOICES.flatMap(k=>k==='g'?takes(k):takes(k,1).concat(takes(k,2)));

// นอมในกลองลูป: คลิกทุกจังหวะใหญ่ (2 = จังหวะที่ 1 ของห้อง, 1 = จังหวะอื่น, 0 = ไม่คลิก)
const clickOf=(r,i)=>i%perBeat(r)?0:i?1:2;
const NOM={off:'นอม: ปิด',both:'นอม: L+R',left:'นอม: ซ้าย',right:'นอม: ขวา'};
const nomNext=m=>({off:'both',both:'left',left:'right',right:'off'})[m]||'both';
// แพดกลอง 18 ปุ่ม [เสียง, ชื่อ, ชนิด, สี]
const PADS=[['wb','วูดบล็อก','','#e8a020'],['cv','กรับ','','#3aa76a'],['cp','ตบมือ','','#3aa76a'],
 ['sk','เชคเกอร์','','#3d8fd6'],['tb','แทมบูรีน','','#3d8fd6'],['g','ฉิ่ง','','#3d8fd6'],
 ['cb','คาวเบลล์','','#d9579b'],['ag','อะโกโก้','สูง','#d9579b'],['ab','อะโกโก้','ต่ำ','#d9579b'],
 ['mr','มาราคัส','','#2fb8b0'],['kr','กรับพวง','','#2fb8b0'],['wc','ราวเบลล์','','#2fb8b0'],
 ['tr','สามเหลี่ยม','','#3d8fd6'],['ws','นกหวีด','','#e0663c'],['fc','ฉาบเล็ก','','#e0663c'],
 ['ca','คาบาซ่า','','#e0663c'],['vs','ไวบราสแลป','','#e0663c'],['sb','กระดิ่งเลื่อน','','#e0663c']];
// เสียงคู่ของเครื่องเดียวกัน คุมด้วยปุ่มเดียว
const ALSO={cb:['cm'],tb:['ts'],tr:['tm']};
const group=k=>[k,...(ALSO[k]||[])],padOf=k=>Object.keys(ALSO).find(p=>ALSO[p].includes(k))||k;
// ลายของเครื่องหนึ่งในจังหวะนั้น: ใช้ของจังหวะเองก่อน ถ้าไม่มีใช้ลายกลาง (ฉิ่งลงช่องยก · คาวเบลล์/กรับลงจังหวะ · เครื่องหนังรับท้ายห้อง)
function extraPat(r,k){
 const own=r.A[k]||(r.B&&r.B[k]);if(own&&/x|o/.test(own))return own;
 const n=lenOf(r),pb=perBeat(r),h=Math.max(1,Math.floor(pb/2));
 if(k==='bh'||k==='bl')return bongo(k,n,pb);
 const at=i=>k==='wc'?(i?'.':'x'):k==='kr'?(i%(pb*2)===pb?'x':'.'):k==='ab'?(i%pb?'.':'x'):k==='ag'?(i%pb===h?'x':'.'):k==='mr'?(i%h?'.':i%pb?'o':'x'):k==='g'?(i%pb?'.':'x'):k==='ws'?(i?'.':'x'):k==='vs'?(i===n-pb?'x':'.'):k==='fc'?(i%pb===h?'x':'.'):['sk','tb','ts','ca','sb'].includes(k)?(i%h?'.':i%pb?'o':'x'):['cb','cm','cv','wb'].includes(k)?(i%pb?'.':'x'):['tr','tm'].includes(k)?(i%pb===h?'o':'.'):k==='cp'?(i%(pb*2)===pb?'x':'.'):(i===n-h?'x':'.');
 return Array.from({length:n},(_,i)=>at(i)).join('')}
const partPat=(r,v)=>r[v]||r.A;
// sel = เครื่องที่ผู้ใช้สั่งต่างจากจังหวะเดิม {cg:0 ปิด, g:1 เปิดเพิ่ม}
const oneOn=(r,v,sel,k)=>sel&&k in sel?!!sel[k]:!!partPat(r,v)[k];
const kitOn=(r,v,sel,k)=>group(k).some(m=>oneOn(r,v,sel,m));
function kitToggle(r,v,sel,k){
 const out=Object.assign({},sel),g=group(k),P=partPat(r,v);
 if(kitOn(r,v,out,k)){for(const m of g){if(P[m])out[m]=0;else delete out[m]}}
 else{for(const m of g)delete out[m];if(!g.some(m=>P[m]))out[k]=1}
 return out}
// จังหวะที่เลือกต่อเครื่อง: q ลงจังหวะ · e เขบ็ต 1 ชั้น · s เขบ็ต 2 ชั้น · u จังหวะยก (6/8 และสวิงแบ่งสาม)
const PAT=[['q','♩','ลงจังหวะ'],['e','♫','เขบ็ต 1 ชั้น'],['s','♬','เขบ็ต 2 ชั้น'],['u','↑','จังหวะยก']];
const noteOf=c=>(PAT.find(p=>p[0]===c)||[])[1]||'';
function patOf(r,code){const n=lenOf(r),pb=perBeat(r);
 const step=code==='q'?pb:code==='e'?(pb===6?2:Math.max(1,Math.floor(pb/2))):code==='s'?Math.max(1,Math.floor(pb/4)):0;
 return Array.from({length:n},(_,i)=>code==='u'?(i%pb===Math.ceil(pb/2)?'x':'.'):i%step?'.':i%pb?'o':'x').join('')}
// เลือกแบบ = เปิดเครื่องนั้นด้วย · กดแบบเดิมซ้ำ = กลับเป็นลายของจังหวะ
function kitPattern(r,v,sel,k,code){
 const out=Object.assign({},sel),again=out[k]===code,P=partPat(r,v);
 for(const m of group(k))delete out[m];
 if(!again)out[k]=code;else if(!group(k).some(m=>P[m]))out[k]=1;
 return out}
// เครื่องที่นานๆ ตีที (ทุกกี่ห้อง)
const LONG={wc:4,ws:2,vs:4};
function kitHits(r,v,i,hits,sel,bar){
 if(!sel)return hits;
 const out=hits.filter(h=>sel[h[0]]!==0&&typeof sel[padOf(h[0])]!=='string');
 for(const k in sel){const own=typeof sel[k]==='string';if(own||(sel[k]===1&&!partPat(r,v)[k]&&!(LONG[k]&&(bar||0)%LONG[k])&&!out.some(h=>h[0]===k))){const c=(own?patOf(r,sel[k]):extraPat(r,k))[i];if(c==='x')out.push([k,1]);else if(c==='o')out.push([k,0.5])}}
 return out}
W.SSDRUM={PAT,patOf,kitPattern,chubAt,PADS,ALSO,extraPat,kitOn,kitToggle,kitHits,clickOf,nomNext,songMem,songLabel,RR,takes,pick,PAN,feel,RH,TABS,tabOf,VOICES,lenOf,perBeat,stepSec,hitsAt,machine,get,files,CREDIT};
if(typeof document==='undefined')return;

// ---------- เสียง ----------
const LS='bp-drum';
let S={id:'molam1',v:'A',bpm:118,vol:0.9,out:'both',nom:'off',padMode:'tap',sel:{}};
try{Object.assign(S,JSON.parse(localStorage.getItem(LS)||'{}'))}catch(e){}
S.bpm=Math.max(30,Math.min(600,Math.round(+S.bpm||118)));if(!Number.isFinite(S.vol))S.vol=0.9;
const persist=()=>{try{localStorage.setItem(LS,JSON.stringify(S))}catch(e){}};
const save=()=>{persist();const mt=linked&&W.__metro;if(mt&&mt.S.bpm!==S.bpm)mt.setBpm(S.bpm)};
// นอมสด (หน้า 2 เด็คใช้ตัวเดียวกัน) กับกลองลูปใช้ BPM และหูที่ออกเสียงนอมชุดเดียวกัน
let linked=false;
function link(){const mt=W.__metro;if(linked||!mt||!mt.on)return;linked=true;
 const take=m=>{const out=S.nom!=='off'&&m.out?m.out:S.nom;if(m.bpm===S.bpm&&out===S.nom)return;S.bpm=m.bpm;S.nom=out;persist();paint()};
 let lv=mt.S.vol;mt.on((b,m)=>{take(m);if(m.vol!==lv){lv=m.vol;paintNomVol()}});take(mt.S)}
if(!S.sel||typeof S.sel!=='object')S.sel={};
for(const id in S.sel){const x=S.sel[id]||{};for(const k of ['cg','cl','cs','bh','bl'])delete x[k];if(!Object.keys(x).length)delete S.sel[id]}
let focus=null; // เครื่องที่แถวเลือกจังหวะกำลังแสดง
const M=machine();M.id=get(S.id).id;M.v=S.v==='B'?'B':'A';
const SMP={};
const ROOM=0.9; // ความดังของเสียงห้อง (0 = แห้ง)
let loading=null;
// ตัดความเงียบหัวไฟล์ที่ตัวบีบ mp3 เติมมา ไม่ให้จังหวะช้า
function onset(buf){const d=buf.getChannelData(0);let pk=0;for(let i=0;i<d.length;i++)pk=Math.max(pk,Math.abs(d[i]));for(let i=0;i<d.length;i++)if(Math.abs(d[i])>pk*0.04)return Math.max(0,i/buf.sampleRate-0.001);return 0}
function load(ctx){
 return loading||(loading=Promise.all(files.filter(n=>!SMP[n]).map(async n=>{try{
   const res=await fetch('drum/'+n+'.mp3');if(!res.ok)return;const ab=await res.arrayBuffer();
   const buf=await new Promise((ok,no)=>ctx.decodeAudioData(ab,ok,no));SMP[n]={buf,off:onset(buf)}}catch(e){}}))
  .then(()=>{const n=files.filter(x=>SMP[x]).length;if(n<files.length)loading=null;return n})) // โหลดไม่ครบ ครั้งหน้าลองใหม่
}
W.SSDRUM.load=load;
function kit(ctx){
 const inp=ctx.createGain(),cmp=ctx.createDynamicsCompressor(),vol=ctx.createGain(),mg=ctx.createChannelMerger(2);
 cmp.threshold.value=-10;cmp.ratio.value=2.5;cmp.attack.value=0.012;cmp.release.value=0.15; // บีบเบาๆ ให้หัวเสียงยังคม
 // ซอฟต์คลิปท้ายสุด กันหลายเสียงตีพร้อมกันแล้วแตก
 const sh=ctx.createWaveShaper(),cv=new Float32Array(2048);for(let i=0;i<2048;i++){const x=i/2047*2-1,a=Math.abs(x);cv[i]=Math.sign(x)*(a<0.7?a:0.7+0.27*Math.tanh((a-0.7)/0.27))}sh.curve=cv; // ดังปกติไม่แตะเสียง โค้งเฉพาะยอดที่เกิน
 inp.gain.value=1.4;
 inp.connect(cmp);cmp.connect(vol);mg.connect(ctx.destination);
 // เสียงห้อง/เวที: สะท้อนต้น + หางก้องที่ทึบลงเรื่อยๆ (สร้างในแอป) · ตัดย่านต่ำก่อนเข้าห้อง กระเดื่องจะไม่บวม
 const hp=ctx.createBiquadFilter(),send=ctx.createGain(),conv=ctx.createConvolver(),sr=ctx.sampleRate;
 hp.type='highpass';hp.frequency.value=260;send.gain.value=ROOM;
 // สองข้างต่างกันเล็กน้อย ฟังเป็นห้องจริง ไม่ใช่เสียงก้องจุดเดียว
 const ir=ctx.createBuffer(2,Math.floor(sr*1.1),sr);
 for(let c=0;c<2;c++){const r=ir.getChannelData(c);
  for(let i=Math.floor(sr*0.012),y=0;i<r.length;i++){const s=i/sr,a=0.7*Math.exp(-s*2.6)+0.07;y+=a*((Math.random()*2-1)-y);r[i]=y*Math.exp(-s*5.2)}
  for(const [ms,g] of c?[[9,0.8],[19,-0.6],[29,0.45],[41,-0.3]]:[[13,0.8],[17,-0.55],[31,0.45],[47,-0.3]])r[Math.floor(sr*ms/1000)]+=g}
 conv.buffer=ir;cmp.connect(hp);hp.connect(send);send.connect(conv);conv.connect(vol);
 // เสียงอัดจากเครื่องจริง
 let chup=false;const ring={},last={};
 const smp=(k,a,t,pos)=>{const hard=a>=0.75,n=hard?2:1,have=takes(k,n).filter(f=>SMP[f]);if(!have.length)return;
  const name=pick(have,last[k+n],Math.random()),x=SMP[name];last[k+n]=name;
  const s=ctx.createBufferSource(),g=ctx.createGain(),eq=ctx.createBiquadFilter();s.buffer=x.buf;s.connect(eq);eq.connect(g);
  if(ctx.createStereoPanner){const p=ctx.createStereoPanner();p.pan.value=PAN[k]||0;g.connect(p);p.connect(inp)}else g.connect(inp);
  let lv=(LEVEL[k]||0.6)*(hard?1:0.6);
  const f=feel(pos);lv*=f.amp;t+=f.lag;
  // คนตีไม่เคยดังเท่ากัน ลงตรงเป๊ะ หรือโดนจุดเดิมทุกครั้ง
  lv*=0.86+Math.random()*0.26;s.playbackRate.value=0.988+Math.random()*0.024;t+=Math.random()*0.007;
  eq.type='highshelf';eq.frequency.value=3200;eq.gain.value=(hard?0:-2)+(Math.random()*5-2.5);
  g.gain.setValueAtTime(lv,t);
  // ตีซ้ำที่เครื่องเดิม = มือ/ไม้ไปห้ามหางเสียงเก่า
  const grp=CHOKE[k]||k,old=ring[grp];if(old)old.gain.setTargetAtTime(0,t,grp==='tri'?0.02:0.045);ring[grp]=g;
  if(k==='g'){chup=!chup;const chub=pos?pos.chub:!chup; // ฉิ่ง (ปล่อยหาง) สลับ ฉับ (ประกบ: ทุ้มลง หางสั้นมาก) · เคาะเองสลับทีละแตะ
   if(chub){s.playbackRate.value*=0.92;g.gain.setValueAtTime(lv*1.2,t);g.gain.setTargetAtTime(0,t+0.035,0.012)}}
  s.start(t,x.off)};
 // เสียงนอม: เดินคนละสายกับกลอง เลือกหูแยกกันได้ และไม่เข้าเสียงห้อง
 const cb=ctx.createGain(),cs=ctx.createWaveShaper(),cc=new Float32Array(2048);let cmode='';
 for(let i=0;i<2048;i++){const x=i/2047*2-1,a=Math.abs(x);cc[i]=Math.sign(x)*(a<0.9?a:0.9+0.09*Math.tanh((a-0.9)/0.09))}cs.curve=cc;cb.connect(cs); // ดันดังได้โดยไม่แตก
 const click=(acc,t,mode)=>{ // ความดังใช้ค่าเดียวกับนอมสด ไม่ขึ้นกับความดังกลอง
  const mv=W.__metro&&W.__metro.S?+W.__metro.S.vol:1,nv=Number.isFinite(mv)?mv:1;
  if(mode!==cmode){cmode=mode;try{cs.disconnect()}catch(e){}if(mode==='left')cs.connect(mg,0,0);else if(mode==='right')cs.connect(mg,0,1);else cs.connect(ctx.destination)}
  const o=ctx.createOscillator(),g=ctx.createGain();o.type='square';o.frequency.value=acc===2?1760:1175;
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime((acc===2?0.95:0.65)*nv,t+0.001);g.gain.exponentialRampToValueAtTime(0.001,t+0.045);
  o.connect(g);g.connect(cb);o.start(t);o.stop(t+0.05)};
 const K={ctx,inp,vol,mg,click,
  set(v,out){vol.gain.value=v;try{vol.disconnect();sh.disconnect()}catch(e){}vol.connect(sh);if(out==='left')sh.connect(mg,0,0);else if(out==='right')sh.connect(mg,0,1);else sh.connect(ctx.destination)},
  room(x){send.gain.value=x},
  hit(k,a,t,pos){smp(k,a,t,pos)},
  close(){try{vol.disconnect();sh.disconnect();mg.disconnect();cs.disconnect()}catch(e){}}};
 return K}
W.SSDRUM.kit=kit;

// ---------- ตัวจับเวลา ----------
let K=null,timer=0,next=0,marks=[],wake=null,el=null,raf=0,taps=[];
function ctxGet(){const c=W.__bpCtx&&W.__bpCtx();return c||(ctxGet.c=ctxGet.c||new (W.AudioContext||W.webkitAudioContext)())}
function sched(){
 const c=K.ctx;if(c.state!=='running'&&c.state!=='closed'){const p=c.resume();if(p&&p.catch)p.catch(()=>{})}
 const ahead=document.hidden?1.5:0.12; // หน้าจอเปิด: มองล่วงหน้าสั้น กดแล้วตอบสนองทัน · พับจอ: เตรียมยาวกันเสียงขาด
 if(next<c.currentTime-0.05)next=c.currentTime+0.02;
 while(M.playing&&next<c.currentTime+ahead){
  const h=M.next();if(!h)break;
  const pos={r:h.r,i:h.i,step:stepSec(h.r,S.bpm)};
  const own=(S.sel[h.r.id]||{}).g,gp=typeof own==='string'?patOf(h.r,own):(h.r[h.v]||h.r.A).g||extraPat(h.r,'g');pos.chub=chubAt(gp,h.i);
  const hits=h.stop?h.hits:kitHits(h.r,h.v,h.i,h.hits,S.sel[h.r.id],h.bar);
  for(const [k,a] of hits)K.hit(k,a,next,pos);
  const c1=S.nom!=='off'&&clickOf(h.r,h.i);if(c1)K.click(c1,next,S.nom); // ลงตรงกริด ไม่หน่วงแบบมือตี
  marks.push({k:hits.map(x=>x[0]),t:next,i:h.i,r:h.r,id:M.id,v:M.v,stop:!!h.stop});
  next+=stepSec(h.r,S.bpm)}
 if(!M.playing&&!marks.length)halt()}
function kitReady(){const c=ctxGet();try{const p=c.resume();if(p&&p.catch)p.catch(()=>{})}catch(e){}
 if(!K||K.ctx!==c){K&&K.close();K=kit(c)}K.set(S.vol,S.out);load(c);return c}
// แตะแพด: โหมดเคาะเอง = ดังทันที · โหมดตามจังหวะ = เปิด/ปิดเครื่องนั้นในจังหวะที่เล่นอยู่
function padHit(k){
 if(S.padMode!=='seq'){const c=kitReady();K.hit(k,1,c.currentTime);flash(k);return}
 const r=get(padRid()),v=M.v,was=kitOn(r,v,S.sel[r.id],k);
 if(was&&focus!==k){focus=k;return} // แตะครั้งแรก = เลือกดู · แตะซ้ำ = ปิด
 focus=k;const sel=kitToggle(r,v,S.sel[r.id]||{},k);
 if(Object.keys(sel).length)S.sel[r.id]=sel;else delete S.sel[r.id];save();
 if(!was&&(LONG[k]||!(timer&&M.playing))){const c=kitReady();K.hit(k,1,c.currentTime);flash(k)}}
const padRid=()=>(timer&&M.playing&&shown.id)||M.id;
function padPat(code){if(!focus)return;const r=get(padRid()),sel=kitPattern(r,M.v,S.sel[r.id]||{},focus,code);
 if(Object.keys(sel).length)S.sel[r.id]=sel;else delete S.sel[r.id];save();
 if(!(timer&&M.playing)){const c=kitReady();K.hit(focus,1,c.currentTime);flash(focus)}}
function flash(k){const b=el&&el.querySelector('[data-pk="'+padOf(k)+'"]');if(!b)return;b.classList.add('hit');clearTimeout(b._t);b._t=setTimeout(()=>b.classList.remove('hit'),110)}
function play(id){
 try{if(W.__metro&&W.__metro.state.running){const g=document.querySelector('#mgo');g&&g.click()}}catch(e){}
 const c=ctxGet();try{const p=c.resume();if(p&&p.catch)p.catch(()=>{})}catch(e){}
 if(!K||K.ctx!==c){K&&K.close();K=kit(c)}
 K.set(S.vol,S.out);M.start(id||M.id);S.id=M.id;save();marks=[];next=c.currentTime+0.05;
 clearInterval(timer);
 // รอเสียงกลองโหลด (ไม่เกิน 2.5 วิ) ไม่ให้ห้องแรกเป็นคนละเสียง
 let go=false;const start=()=>{if(go||!timer)return;go=true;clearInterval(timer);next=c.currentTime+0.05;timer=setInterval(sched,25);sched();loop()};
 timer=setTimeout(start,2500);load(c).then(start,start);
 if(navigator.wakeLock)navigator.wakeLock.request('screen').then(w=>{if(timer)wake=w;else w.release()}).catch(()=>{});
 paint()}
function halt(){clearInterval(timer);timer=0;if(wake){wake.release().catch(()=>{});wake=null}paint()}
function stop(){M.stop();marks=[];if(K){K.close();K=null}halt()} // ตัดสายทันที เสียงที่จองล่วงหน้าเงียบเลย
function setBpm(v){v=Math.round(+v);if(!Number.isFinite(v))return;link();S.bpm=Math.max(30,Math.min(600,v));save();paint()}
function tap(){const n=performance.now();taps=taps.filter(t=>n-t<2500);taps.push(n);if(taps.length>6)taps.shift();if(taps.length>1)setBpm(60000/((taps[taps.length-1]-taps[0])/(taps.length-1)))}

// ---------- หน้าจอ ----------
const CSS=`#ssdrum{position:fixed;inset:0;z-index:100000;background:#0e0e11;color:#eee;display:flex;flex-direction:column;gap:7px;padding:calc(8px + env(safe-area-inset-top)) 10px calc(8px + env(safe-area-inset-bottom));box-sizing:border-box;font:600 14px 'Noto Sans Thai',system-ui,sans-serif;user-select:none;-webkit-user-select:none;touch-action:manipulation}
#ssdrum[hidden],#ssdrum [hidden]{display:none!important}
html body #ssdrum button{border:1px solid #34343c;background:#1d1d23;color:#eee;border-radius:11px;min-height:44px;height:44px;font:700 14px 'Noto Sans Thai',system-ui,sans-serif;flex:1;min-width:0;padding:0 4px;margin:0;white-space:nowrap}
#ssdrum .dr-row{display:flex;gap:6px;align-items:center}
html body #ssdrum .dr-top button.dr-sq{flex:0 0 44px}
#ssdrum .dr-bpm{flex:1.4;text-align:center;font:800 28px system-ui,sans-serif;color:#ffb020;line-height:1}
#ssdrum .dr-bpm small{display:block;font-size:9px;color:#999}
html body #ssdrum button.dr-go.on{background:#3a1717;border-color:#ff453a;color:#ff8a80}
#ssdrum input[type=range]{flex:1.2;width:40px;min-width:0;accent-color:#f5a623}
html body #ssdrum .dr-top button.dr-ear-l{display:none}
#ssdrum .dr-tabs{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;flex:0 0 auto}
html body #ssdrum .dr-tabs button{flex:1 0 auto;min-height:36px;height:36px;border-radius:18px;padding:0 9px;font-size:12px;color:#aaa;background:#17171c}
html body #ssdrum .dr-tabs button.sel{background:var(--c);border-color:var(--c);color:#101013;font-weight:800}
html body #ssdrum .dr-tabs button.has{border:2px solid #30d158}
#ssdrum .dr-mid{display:contents}
#ssdrum .dr-song{display:flex;align-items:center;gap:6px;flex:0 0 auto;border:1px solid #6b5524;background:#1d1a12;border-radius:12px;padding:4px 6px 4px 12px}
#ssdrum .dr-song>div{flex:1;min-width:0}
#ssdrum .dr-song b,#ssdrum .dr-song small{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#ssdrum .dr-song b{font-size:13px}#ssdrum .dr-song small{font-size:11px;color:#b9a06a}
#ssdrum .dr-song.ok{border-color:#30d158;background:#14261a}#ssdrum .dr-song.ok small{color:#8fd6a4}
html body #ssdrum .dr-song button{flex:0 0 auto;min-height:36px;height:36px;padding:0 11px;font-size:12px}
html body #ssdrum .dr-song button[data-keep]{background:#f5a623;border-color:#f5a623;color:#111}
html body #ssdrum button[data-nom].on{background:#10331d;border-color:#30d158;color:#7ee29a}
#ssdrum .dr-tempo{display:grid;grid-template-columns:repeat(5,1fr) 1.55fr 1.55fr;gap:5px;flex:0 0 auto}
html body #ssdrum .dr-tempo button[data-nom]{font:700 12px 'Noto Sans Thai',system-ui,sans-serif}
html body #ssdrum .dr-tempo button{min-height:32px;height:32px;border-radius:8px;background:#17171c;border-color:#2c2c34;color:#9fb4d8;font:700 13px system-ui,sans-serif}
html body #ssdrum .dr-tempo button.sel{background:#ffb020;border-color:#ffb020;color:#111}
html body #ssdrum .dr-tempo button.dr-wide{display:none}
#ssdrum .dr-dots{display:flex;gap:6px;height:6px;flex:0 0 auto}
#ssdrum .dr-dots i{flex:1;border-radius:4px;background:#2c2c33}
#ssdrum .dr-dots i.on{background:#30d158}
#ssdrum .dr-pads{flex:1;min-height:0;display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(4,1fr);gap:7px}
html body #ssdrum .dr-pads button{height:auto;min-height:0;white-space:normal;border-radius:13px;border:1.5px solid color-mix(in srgb,var(--c) 45%,#222);background:color-mix(in srgb,var(--c) 17%,#141418);font-size:16px;line-height:1.35}
#ssdrum .dr-pads small{display:block;font-size:10px;color:#a9a9b3;font-weight:500}
html body #ssdrum .dr-pads button.cur{background:#17381f;border:2px solid #30d158;box-shadow:0 0 14px #30d15866}
html body #ssdrum .dr-pads button.nx{border:2px dashed #ffb020}
html body #ssdrum .dr-act button{height:52px}
html body #ssdrum .dr-act button.sel{background:#f5a623;color:#111;border-color:#f5a623}
html body #ssdrum .dr-act button.nx{border:2px dashed #ffb020}
html body #ssdrum button.dr-solo{background:#3a2a10;border-color:#d79a2b}
html body #ssdrum button.dr-solo.sel{background:#f5a623}
html body #ssdrum button.dr-fill{background:#3b2455;border-color:#a66bff}
html body #ssdrum button.dr-end{background:#10324a;border-color:#4db8ff}
html body #ssdrum button.dr-fill.on,html body #ssdrum button.dr-end.on{box-shadow:0 0 14px #fff8}
#ssdrum .dr-kit{flex:1;min-height:0;display:flex;flex-direction:column;gap:6px;min-width:0}
#ssdrum .dr-kbar{display:flex;gap:6px;align-items:center;flex:0 0 auto}
#ssdrum .dr-kbar span{flex:1.2;min-width:0;font-size:12px;color:#bbb;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
html body #ssdrum .dr-kbar button{min-height:34px;height:34px;font-size:12px;border-radius:10px}
html body #ssdrum .dr-kbar button.sel{background:#f5a623;border-color:#f5a623;color:#111}
#ssdrum .dr-grid{flex:1;min-height:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-template-rows:repeat(6,minmax(0,1fr));gap:7px}
html body #ssdrum .dr-grid button{height:auto;min-height:0;min-width:0;padding:0 2px;white-space:normal;line-height:1.35;border-radius:14px;border:2px solid var(--c);background:color-mix(in srgb,var(--c) 26%,#141418);box-shadow:inset 0 -4px 0 #0006;font:800 14px 'Noto Sans Thai',system-ui,sans-serif;color:#fff;touch-action:none}
#ssdrum .dr-nomvol{display:flex;align-items:center;gap:10px;flex:0 0 auto;padding:5px 12px;border:1.5px solid #30d158;border-radius:12px;background:#10331d;color:#7ee29a;font:700 13px 'Noto Sans Thai',system-ui,sans-serif}
#ssdrum .dr-nomvol[hidden]{display:none}
html body #ssdrum .dr-nomvol input{flex:1;min-width:0;width:auto;height:24px;min-height:0;margin:0;padding:0;accent-color:#30d158}
#ssdrum .dr-nomvol b{min-width:44px;text-align:right}
#ssdrum .dr-pat{display:grid;grid-template-columns:auto repeat(4,minmax(0,1fr));gap:6px;align-items:center;flex:0 0 auto}
#ssdrum .dr-pat[hidden]{display:none}
#ssdrum .dr-pat b{font-size:12px;max-width:80px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
html body #ssdrum .dr-pat button{height:46px;min-height:46px;min-width:0;padding:0;border-radius:11px;font:700 11px 'Noto Sans Thai',system-ui,sans-serif;line-height:1.15}
#ssdrum .dr-pat i{display:block;font-style:normal;font-size:19px;line-height:1.1}
html body #ssdrum .dr-pat button.sel{background:#f5a623;border-color:#f5a623;color:#111}
#ssdrum .dr-grid small:empty{display:none}
#ssdrum .dr-grid small{display:block;font-size:11px;font-weight:600;opacity:.75}
html body #ssdrum .dr-grid.seq button:not(.on){border-color:#34343c;background:#17171c;color:#8a8a93}
html body #ssdrum .dr-grid.seq button.on{background:color-mix(in srgb,var(--c) 45%,#141418)}
html body #ssdrum .dr-grid.seq button.on.focus{box-shadow:0 0 0 3px #fff}
html body #ssdrum .dr-grid button.hit,html body #ssdrum .dr-grid.seq button.on.hit{background:var(--c);box-shadow:0 0 18px var(--c)}
#ssdrum .dr-cr{font:500 9px system-ui,sans-serif;color:#66666e;text-align:center;line-height:1;margin-top:-3px}
@media(max-width:380px){#ssdrum .dr-tabs{gap:4px}html body #ssdrum .dr-tabs button{padding:0 5px;font-size:11px}}
@media(orientation:landscape){
#ssdrum{gap:5px;padding-top:calc(5px + env(safe-area-inset-top));padding-left:max(8px,env(safe-area-inset-left));padding-right:max(8px,env(safe-area-inset-right))}
html body #ssdrum button{min-height:36px;height:36px}
html body #ssdrum .dr-top button.dr-ear-l{display:block}
#ssdrum input[type=range]{flex:2.5}
html body #ssdrum .dr-tabs button{min-height:30px;height:30px}
#ssdrum .dr-song{padding:2px 4px 2px 10px}
html body #ssdrum .dr-song button{min-height:28px;height:28px}
#ssdrum .dr-song small{display:inline;margin-left:8px}#ssdrum .dr-song b{display:inline}
#ssdrum .dr-mid{display:grid;grid-template-columns:96px 1fr;gap:6px;flex:1;min-height:0}
#ssdrum .dr-tempo{grid-template-columns:repeat(2,1fr);grid-auto-rows:1fr;min-height:0}
html body #ssdrum .dr-tempo button{min-height:0;height:auto}
html body #ssdrum .dr-tempo button.dr-wide{display:block}
html body #ssdrum .dr-tempo button.dr-ear-p{display:none}
#ssdrum .dr-pads{grid-template-columns:repeat(4,1fr);grid-template-rows:repeat(3,1fr);gap:6px}
html body #ssdrum .dr-pads button{height:auto}
#ssdrum .dr-dots,#ssdrum .dr-cr{display:none}
#ssdrum .dr-grid{grid-template-columns:repeat(9,minmax(0,1fr));grid-template-rows:repeat(2,minmax(0,1fr));gap:6px}
html body #ssdrum .dr-grid button{height:auto;font-size:13px}
html body #ssdrum .dr-kbar button{min-height:28px;height:28px}
html body #ssdrum .dr-pat button{height:28px;min-height:28px}
#ssdrum .dr-pat i{display:inline;font-size:13px;margin-right:4px}
html body #ssdrum .dr-act button{height:40px}
}`;
const OUT={both:'หู: L+R',left:'หู: ซ้าย',right:'หู: ขวา'};
const PART={A:'ท่อนร้อง',B:'ฮุก',S:'โซโล่'};
// ปุ่มความเร็วด่วน: แนวตั้งโชว์ 5 ค่า แนวนอนโชว์ครบ
const QT=[[70,0],[80,1],[90,0],[95,0],[100,1],[110,1],[120,1],[130,0],[140,1],[160,0]];
let tab='isan';
function ui(){
 link();
 if(el)return el;
 const st=document.createElement('style');st.textContent=CSS;document.head.appendChild(st);
 el=document.createElement('div');el.id='ssdrum';el.hidden=true;el.setAttribute('role','dialog');el.setAttribute('aria-label','กลองลูป');
 const colorOf=id=>TABS.find(t=>t.id===tabOf(id)).c;
 el.innerHTML='<div class="dr-row dr-top"><button class="dr-go dr-sq" data-go></button><button class="dr-sq" data-d="-1" aria-label="ลด BPM">−</button><div class="dr-bpm"><span></span><small>BPM</small></div><button class="dr-sq" data-d="1" aria-label="เพิ่ม BPM">+</button><button data-tap>TAP</button><span>🔊</span><input type="range" min="0" max="150" step="5" aria-label="ความดังกลองลูป"><button class="dr-ear-l" data-nom></button><button class="dr-ear-l" data-out></button><button class="dr-sq" data-x aria-label="ปิด">✕</button></div>'+
 '<div class="dr-tabs">'+TABS.map(t=>'<button data-tab="'+t.id+'" style="--c:'+t.c+'">'+t.n+'</button>').join('')+'<button data-tab="pad" style="--c:#f5a623">✋ แพด</button></div>'+
 '<div class="dr-song" hidden><div><b data-noi18n></b><small></small></div><button data-forget>เลิกจำ</button><button data-keep>📌 จำจังหวะนี้</button></div>'+
 '<div class="dr-dots"></div>'+
 '<div class="dr-mid"><div class="dr-tempo">'+QT.map(([v,p])=>'<button data-t="'+v+'"'+(p?'':' class="dr-wide"')+'>'+v+'</button>').join('')+'<button class="dr-ear-p" data-nom></button><button class="dr-ear-p" data-out></button></div>'+
 '<div class="dr-pads">'+RH.map(r=>'<button data-r="'+r.id+'" style="--c:'+colorOf(r.id)+'">'+r.n+'<small></small></button>').join('')+'</div>'+
 '<div class="dr-kit" hidden><div class="dr-kbar"><button data-pm="tap">เคาะเอง</button><button data-pm="seq">ตามจังหวะ</button><span></span><button data-preset>คืนค่า</button></div><div class="dr-pat" hidden><b></b>'+PAT.map(([c,i,n])=>'<button data-pat="'+c+'"><i>'+i+'</i>'+n+'</button>').join('')+'</div><div class="dr-grid">'+PADS.map(([k,n,s,c])=>'<button data-pk="'+k+'" style="--c:'+c+'">'+n+'<small data-s="'+s+'">'+s+'</small></button>').join('')+'</div></div></div>'+
 '<div class="dr-nomvol" hidden><span>ความดังนอม</span><input type="range" min="0" max="200" step="5" aria-label="ความดังนอม"><b></b></div>'+
 '<div class="dr-row dr-act">'+Object.keys(PART).map(v=>'<button data-v="'+v+'"'+(v==='S'?' class="dr-solo"':'')+'>'+PART[v]+'</button>').join('')+'<button class="dr-fill" data-fill>ส่ง</button><button class="dr-end" data-end>จบเพลง</button></div>'+
 '<div class="dr-cr"></div>';
 document.body.appendChild(el);
 el.addEventListener('pointerdown',e=>{ // ตีทันทีตอนนิ้วแตะ ไม่รอยกนิ้ว
  const b=e.target.closest('button');if(!b||e.button>0||'x' in b.dataset)return;e.preventDefault();act(b)});
 el.addEventListener('click',e=>{const b=e.target.closest('button');if(b&&(!e.detail||'x' in b.dataset))act(b)}); // คีย์บอร์ด · ปุ่มปิดรอ click ไม่ให้แตะทะลุไปโดนปุ่มข้างหลัง
 el.querySelector('.dr-nomvol input').addEventListener('input',e=>{const mt=W.__metro;if(mt&&mt.setVol){mt.setVol(e.target.value/100);paintNomVol()}});
 el.querySelector('input').addEventListener('input',e=>{S.vol=e.target.value/100;save();K&&K.set(S.vol,S.out)});
 return el}
function act(b){link();const d=b.dataset;
 if('x' in d)close();
 else if('go' in d)M.playing||timer?stop():play();
 else if(d.d)setBpm(S.bpm+(+d.d));
 else if(d.t)setBpm(+d.t);
 else if(d.tab)tab=d.tab;
 else if(d.pk)padHit(d.pk);
 else if(d.pat)padPat(d.pat);
 else if(d.pm){S.padMode=d.pm;save()}
 else if('preset' in d){delete S.sel[padRid()];save()}
 else if('tap' in d)tap();
 else if('nom' in d){S.nom=nomNext(S.nom);save();if(S.nom!=='off'&&W.__metro&&W.__metro.setOut)W.__metro.setOut(S.nom)}
 else if('out' in d){S.out=S.out==='both'?'left':S.out==='left'?'right':'both';save();K&&K.set(S.vol,S.out)}
 else if(d.r){if(M.playing)M.pad(d.r);else{S.bpm=get(d.r).bpm;play(d.r)}S.id=d.r;save()}
 else if(d.v){M.part(d.v);S.v=d.v;save()}
 else if('fill' in d)M.doFill();
 else if('end' in d)M.end();
 else if('keep' in d){const s=songNow();if(s)mem.set(s.id,M.nid||M.id,S.bpm,M.nv||M.v);decorate()}
 else if('forget' in d){const s=songNow();if(s)mem.del(s.id);decorate()}
 paint()}
let shown={id:null,i:0};
function paint(){
 if(!el)return;
 const on=!!timer&&M.playing,cur=on?(shown.id||M.id):M.id,r=get(cur);
 el.querySelector('.dr-bpm span').textContent=S.bpm;
 const go=el.querySelector('[data-go]');go.textContent=on?'■':'▶';go.setAttribute('aria-label',on?'หยุด':'เล่น');go.classList.toggle('on',on);
 el.querySelector('input').value=Math.round(S.vol*100);el.querySelectorAll('[data-out]').forEach(b=>b.textContent=OUT[S.out]||OUT.both);
 el.querySelectorAll('[data-nom]').forEach(b=>{b.textContent=NOM[S.nom]||NOM.off;b.classList.toggle('on',!!NOM[S.nom]&&S.nom!=='off')});
 el.querySelectorAll('[data-t]').forEach(b=>b.classList.toggle('sel',+b.dataset.t===S.bpm));
 el.querySelectorAll('[data-tab]').forEach(b=>{b.classList.toggle('sel',b.dataset.tab===tab);b.classList.toggle('has',on&&b.dataset.tab!==tab&&b.dataset.tab===tabOf(cur))});
 const want=on?(M.nid||(cur!==M.id?M.id:null)):null;
 el.querySelectorAll('[data-r]').forEach(b=>{const x=get(b.dataset.r),isCur=x.id===cur,isNx=x.id===want;b.hidden=tabOf(x.id)!==tab;b.classList.toggle('cur',isCur);b.classList.toggle('nx',isNx);b.querySelector('small').textContent=isNx?'ห้องถัดไป':isCur&&on?'กำลังเล่น':x.sig});
 paintKit(r);paintNomVol();
 el.querySelector('.dr-cr').textContent=CREDIT;
 el.querySelectorAll('[data-v]').forEach(b=>{b.classList.toggle('sel',b.dataset.v===M.v);b.classList.toggle('nx',b.dataset.v===M.nv)});
 el.querySelector('[data-fill]').classList.toggle('on',on&&M.fill&&!M.ending);el.querySelector('[data-end]').classList.toggle('on',on&&M.ending);
 const beats=lenOf(r)/perBeat(r),D=el.querySelector('.dr-dots');if(D.children.length!==beats)D.innerHTML='<i></i>'.repeat(beats);
 paintSong();
 const at=on?Math.floor(shown.i/perBeat(r)):-1;[...D.children].forEach((x,i)=>x.classList.toggle('on',i<=at))}
// แถบความดังนอม: ค่าเดียวกับนอมสด · ขึ้นเฉพาะตอนเปิดนอม
function paintNomVol(){
 const box=el&&el.querySelector('.dr-nomvol'),mt=W.__metro;if(!box)return;const show=S.nom!=='off'&&!!(mt&&mt.setVol);box.hidden=!show;if(!show)return;
 const n=Math.round((Number.isFinite(+mt.S.vol)?+mt.S.vol:1)*100),i=box.querySelector('input'),t=n+'%';if(+i.value!==n)i.value=n;const b=box.querySelector('b');if(b.textContent!==t)b.textContent=t}
function paintKit(r){
 const box=el.querySelector('.dr-kit'),pad=tab==='pad',seq=S.padMode==='seq';
 box.hidden=!pad;el.querySelector('.dr-pads').hidden=pad;
 box.querySelectorAll('[data-pm]').forEach(b=>b.classList.toggle('sel',(b.dataset.pm==='seq')===seq));
 const name=box.querySelector('.dr-kbar span'),t=seq?'จังหวะ '+r.n:'';if(name.textContent!==t)name.textContent=t;
 box.querySelector('[data-preset]').hidden=!seq||!S.sel[r.id];
 box.querySelector('.dr-grid').classList.toggle('seq',seq);
 const sel=S.sel[r.id]||{};
 box.querySelectorAll('[data-pk]').forEach(b=>{const k=b.dataset.pk,on=seq&&kitOn(r,M.v,S.sel[r.id],k);b.classList.toggle('on',on);b.classList.toggle('focus',on&&focus===k);if(seq)b.setAttribute('aria-pressed',on);else b.removeAttribute('aria-pressed');
  const sm=b.querySelector('small'),t=[sm.dataset.s,seq&&on?noteOf(sel[k]):''].filter(Boolean).join(' ');if(sm.textContent!==t)sm.textContent=t});
 const row=box.querySelector('.dr-pat'),p=seq&&focus&&kitOn(r,M.v,S.sel[r.id],focus)&&PADS.find(x=>x[0]===focus);row.hidden=!p;
 if(p){const h=row.querySelector('b'),t=p[1]+(p[2]?' '+p[2]:'');if(h.textContent!==t)h.textContent=t;h.style.color=p[3];row.querySelectorAll('[data-pat]').forEach(b=>b.classList.toggle('sel',sel[focus]===b.dataset.pat))}}
function loop(){cancelAnimationFrame(raf);const f=()=>{if(!timer){shown={id:null,i:0};paint();return}const now=K?K.ctx.currentTime:0;let ch=null;while(marks.length&&marks[0].t<=now){ch=marks.shift();if(tab==='pad'&&!el.hidden)ch.k.forEach(flash)}if(ch){shown={id:ch.id,i:ch.i};if(ch.stop){marks=[]}paint()}raf=requestAnimationFrame(f)};raf=requestAnimationFrame(f)}
// 1.0.351: Band package only. Never checked while the drum is already playing, so a show is not cut off.
const locked351=()=>!timer&&!!W.__plan&&!!W.__plan.can&&!W.__plan.can('drum')&&(W.__plan.lock('drum'),true);
function open(){if(locked351())return;ui().hidden=false;
 if(!timer){const s=songNow(),x=s&&mem.get(s.id);if(x)useSaved(x)} // เปิดแพดตอนหยุดอยู่ = ตั้งตามที่เพลงนี้จำไว้
 tab=tabOf(M.id);paint();try{load(ctxGet())}catch(e){}}
function close(){if(el)el.hidden=true} // ปิดหน้าจอแล้วกลองยังเล่นต่อ
Object.assign(W.SSDRUM,{open,close,play,stop});
// ปุ่มกลองลูปคู่กับ SFX (หน้าจอเด็คสร้างจาก app.js) · ฟังที่ document จะได้ใช้ได้แม้หน้าจอวาดใหม่
// ---------- เพลงจำจังหวะ: แถบในหน้าแพด ปุ่มหน้าหลัก ป้ายในลิสต์ ----------
const mem=songMem({getItem:k=>localStorage.getItem(k),setItem:(k,v)=>localStorage.setItem(k,v)});
let picked=null; // แถว “แค่ชื่อ” ไม่มีไฟล์ให้ใส่เด็ค: แตะแถว = เลือกเป็นเพลงปัจจุบันของกลองลูป
const songNow=()=>{let s=null;try{s=(W.__bpSong&&W.__bpSong())||null}catch(e){}if(s&&s.playing){picked=null;return s}return picked||s};
document.addEventListener('click',e=>{const t=e.target.closest&&e.target.closest('.dd-song,[data-to],.dd-load');if(!t)return;
 const row=t.closest('.dd-song.dd-nmo');
 if(row&&!e.target.closest('button'))picked={id:row.dataset.sid,t:(row.querySelector('.t')||row).textContent};else if(!e.target.closest('.mo,.dd-grip'))picked=null;
 decorate()},true);
const same=x=>!!x&&x.id===M.id&&x.bpm===S.bpm&&x.v===M.v;
function useSaved(x){link();S.bpm=x.bpm;S.id=x.id;S.v=x.v;if(M.playing){M.pad(x.id);M.part(x.v)}else{M.id=x.id;M.v=x.v}save()}
function paintSong(){
 const bar=el&&el.querySelector('.dr-song');if(!bar)return;
 const s=songNow();bar.hidden=!s;if(!s)return;
 const x=mem.get(s.id),ok=same(x);
 const set=(q,t)=>{const n=bar.querySelector(q);if(n.textContent!==t)n.textContent=t};
 bar.classList.toggle('ok',ok);set('b',s.t);
 set('small',ok?'✓ จำแล้ว: '+get(x.id).n+' · '+x.bpm+' · '+PART[x.v]:x?'จำไว้: '+get(x.id).n+' · '+x.bpm+' · '+PART[x.v]:'ยังไม่ได้ตั้งจังหวะ');
 bar.querySelector('[data-keep]').hidden=ok;bar.querySelector('[data-forget]').hidden=!x}
// ปุ่มหน้าหลักเป็น ▶ จังหวะของเพลงนี้ และติดป้ายจังหวะในลิสต์ (app.js วาดหน้าใหม่เองได้ จึงเช็กซ้ำเป็นระยะ)
function decorate(){
 const all=mem.all(),s=songNow(),x=s?mem.get(s.id):null,b=document.getElementById('dd-drumdock');
 if(b){
  if(x){const stopping=!!timer&&M.id===x.id&&!M.nid,sig=(stopping?'■ ':'▶ ')+songLabel(x);
   if(b.dataset.quick!==sig){if(b._html==null)b._html=b.innerHTML;b.dataset.quick=sig;b.classList.add('dr-quick');b.textContent='';
    const big=document.createElement('b'),sm=document.createElement('small');big.textContent=sig;sm.textContent='กดค้าง = เปิดแพด';b.append(big,sm)}}
  else if(b.dataset.quick){b.innerHTML=b._html;b._html=null;delete b.dataset.quick;b.classList.remove('dr-quick')}}
 document.querySelectorAll('.dd-song[data-sid],.sc[data-sid]').forEach(row=>{
  row.classList.toggle('dr-picked',!!picked&&row.dataset.sid===picked.id);
  const m=all[row.dataset.sid],t=m&&RH.some(r=>r.id===m.id)?'"🥁 '+songLabel(m)+'"':'';
  if(row.style.getPropertyValue('--drum')!==t){if(t)row.style.setProperty('--drum',t);else row.style.removeProperty('--drum')}
  row.classList.toggle('dr-has',!!t)})}
function quick(){
 if(locked351())return;
 const s=songNow(),x=s&&mem.get(s.id);
 if(!x){open();return}
 if(timer&&M.id===x.id&&!M.nid)stop();
 else if(timer&&M.playing){useSaved(x);paint()}
 else{useSaved(x);play(x.id)}
 decorate()}
const dock=e=>e.target.closest&&e.target.closest('#dd-drumdock');
let hold=0,held=false;
document.addEventListener('pointerdown',e=>{held=false;clearTimeout(hold);const b=dock(e);
 if(b&&b.dataset.quick)hold=setTimeout(()=>{held=true;open()},500)},true);
for(const ev of ['pointerup','pointercancel'])document.addEventListener(ev,()=>clearTimeout(hold),true);
document.addEventListener('contextmenu',e=>{if(dock(e))e.preventDefault()},true);
document.addEventListener('click',e=>{
 if(!e.target.closest)return;
 if(dock(e)){e.preventDefault();if(held){held=false;return}quick()}
 else if(e.target.closest('#dd-drum')){e.preventDefault();open()}},true);
const tagCss=document.createElement('style');
tagCss.textContent='.dd-song.dr-picked{box-shadow:inset 3px 0 0 #f5a623;background:#2a2414}'+
 '.dr-has .ti::after,.dr-has .sca::after{content:var(--drum);display:table;margin-top:3px;margin-left:6px;padding:0 7px;border:1px solid #6b5524;border-radius:10px;color:#f5a623;font-size:11px;font-weight:700;white-space:nowrap}'+
 'html body #dd-drumdock.dr-quick{border:2px solid #30d158;background:#14261a;flex-direction:column;justify-content:center;-webkit-touch-callout:none;user-select:none;-webkit-user-select:none;overflow:hidden}'+
 '#dd-drumdock.dr-quick b{font-size:16px;color:#fff;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis}#dd-drumdock.dr-quick small{font-size:11px;color:#8fd6a4}';
document.head.appendChild(tagCss);
setInterval(()=>{if(!document.hidden){decorate();if(el&&!el.hidden)paintSong()}},700);
// ต้องเป็น getter จริง: Object.assign จะคัดลอกค่าตอนโหลดไปค้างไว้
Object.defineProperties(W.SSDRUM,{playing:{get:()=>!!timer},state:{get:()=>({playing:!!timer,id:M.id,v:M.v,nid:M.nid,nv:M.nv,bpm:S.bpm})}});
})(window);
