/* SetSod Data 1.0.70 — 🎚 มุมมองสเต็ม (stem view), layout after loopmastering's stem page, SetSod style + Thai wording.
 * Six stem cards (ร้อง · กลอง · เบส · กีตาร์ · คีย์บอร์ด · ดนตรีอื่นๆ) over the SAME lanes as the timeline:
 *  M / S here = the lane M / S buttons (studio.setLanesMS → applyLiveMix): what is heard is still the original mix × gains
 *  (1.0.60+ rule — a stem's own phase is never added back), and ทำดาต้า follows it exactly like before.
 *  ⬇ WAV = the lane's own audio exactly (studio.laneAudioLR: no fader/EQ/normalise/limiter/dither) → 24-bit WAV
 *  (32-bit float if a sample is over full scale, so nothing is clipped). ⬇ ทั้งหมด = one ZIP (store-only, no compression).
 *  Sub-lanes (นำ/คอรัส, กระเดื่อง/สแนร์/ทอม/ฉาบ, ริธึม/โซโล่) appear under their card once the fine split exists.
 *  🧹 = mute stems that are near-silent (never deletes anything; Undo brings them back).
 * นับเข้า (วัน ทู ทรี โฟร์) and 📣 เข้าฮุก/เข้าเวิร์ส/เข้าโซโล่ lanes are not shown here and are never touched. */
export const SV_GROUPS=[
  {key:'vocals',name:'ร้อง',ico:'🎤',stems:['vocals','lead','backing'],fine:'vocals'},
  {key:'drums',name:'กลอง',ico:'🥁',stems:['drums','kick','snare','toms','cymbals'],fine:'drums'},
  {key:'bass',name:'เบส',ico:'𝄢',stems:['bass']},
  {key:'guitar',name:'กีตาร์',ico:'🎸',stems:['guitar','grhythm','glead'],fine:'guitar'},
  {key:'keys',name:'คีย์บอร์ด',ico:'🎹',stems:['keys','piano']},
  {key:'other',name:'ดนตรีอื่นๆ',ico:'🎷',stems:['other']}
];
export const SV_FILTERS=[
  {key:'all',name:'ทั้งเพลง',groups:null,tip:'ฟังทั้งเพลง (ยกเลิกโซโล่ทุกเลน)'},
  {key:'vocals',name:'เฉพาะร้อง',groups:['vocals'],tip:'โซโล่เสียงร้อง'},
  {key:'drums',name:'เฉพาะกลอง',groups:['drums'],tip:'โซโล่กลอง'},
  {key:'gb',name:'กีตาร์ + เบส',groups:['guitar','bass'],tip:'โซโล่กีตาร์กับเบส'}
];
/** near-silent = the lane never peaks above −50 dBFS (an AI leftover, inaudible next to the song — e.g. a "piano" lane in a song with no piano) */
export const SV_QUIET_DB=-50;

/* ---------- WAV + store-only ZIP ---------- */
export function wavBytes(L,R,sr){
  const n=L.length,ch=R?2:1;let pk=0;
  for(let i=0;i<n;i++){const a=Math.abs(L[i]);if(a>pk)pk=a;if(R){const b=Math.abs(R[i]);if(b>pk)pk=b}}
  const flt=pk>1,bps=flt?4:3,data=n*ch*bps,b=new ArrayBuffer(44+data),dv=new DataView(b),u8=new Uint8Array(b);
  const w=(o,s)=>{for(let i=0;i<s.length;i++)u8[o+i]=s.charCodeAt(i)};
  w(0,'RIFF');dv.setUint32(4,36+data,true);w(8,'WAVEfmt ');dv.setUint32(16,16,true);dv.setUint16(20,flt?3:1,true);
  dv.setUint16(22,ch,true);dv.setUint32(24,sr,true);dv.setUint32(28,sr*ch*bps,true);dv.setUint16(32,ch*bps,true);dv.setUint16(34,bps*8,true);
  w(36,'data');dv.setUint32(40,data,true);
  let o=44;
  for(let i=0;i<n;i++)for(let c=0;c<ch;c++){
    const x=c?R[i]:L[i];
    if(flt){dv.setFloat32(o,x,true);o+=4}
    else{let s=Math.round(x*8388607);if(s>8388607)s=8388607;else if(s<-8388608)s=-8388608;u8[o]=s&255;u8[o+1]=(s>>8)&255;u8[o+2]=(s>>16)&255;o+=3}
  }
  return u8;
}
const CRC_T=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
export function crc32(u8){let c=0xFFFFFFFF;for(let i=0;i<u8.length;i++)c=CRC_T[(c^u8[i])&255]^(c>>>8);return (c^0xFFFFFFFF)>>>0}
/** files [{name,data:Uint8Array}] → Blob (ZIP, method 0 = stored, UTF-8 names) */
export function zipStore(files,date){
  const d=date||new Date(),te=new TextEncoder(),parts=[],cen=[];let off=0;
  const dt=((d.getHours()<<11)|(d.getMinutes()<<5)|(d.getSeconds()>>1))&0xFFFF,dd=(((d.getFullYear()-1980)<<9)|((d.getMonth()+1)<<5)|d.getDate())&0xFFFF;
  for(const f of files){
    const nm=te.encode(f.name),crc=crc32(f.data),sz=f.data.length;
    const h=new DataView(new ArrayBuffer(30));
    h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x0800,true);h.setUint16(8,0,true);
    h.setUint16(10,dt,true);h.setUint16(12,dd,true);h.setUint32(14,crc,true);h.setUint32(18,sz,true);h.setUint32(22,sz,true);
    h.setUint16(26,nm.length,true);h.setUint16(28,0,true);
    parts.push(h.buffer,nm,f.data);
    const c=new DataView(new ArrayBuffer(46));
    c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x0800,true);c.setUint16(10,0,true);
    c.setUint16(12,dt,true);c.setUint16(14,dd,true);c.setUint32(16,crc,true);c.setUint32(20,sz,true);c.setUint32(24,sz,true);
    c.setUint16(28,nm.length,true);c.setUint32(42,off,true);
    cen.push(c.buffer,nm);
    off+=30+nm.length+sz;
  }
  const cs=cen.reduce((a,x)=>a+(x.byteLength!=null?x.byteLength:x.length),0);
  const e=new DataView(new ArrayBuffer(22));
  e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,cs,true);e.setUint32(16,off,true);
  return new Blob([...parts,...cen,e.buffer],{type:'application/zip'});
}
const safeName=s=>String(s||'').replace(/[\\/:*?"<>|\u0000-\u001f]+/g,' ').replace(/\s+/g,' ').trim().slice(0,80)||'SetSod';
function save(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();
  setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},4000)}
const esc=s=>String(s??'').replace(/[&"<>]/g,c=>({'&':'&amp;','"':'&quot;','<':'&lt;','>':'&gt;'}[c]));

export function initStemView(studio,opt){
  opt=opt||{};const toast=opt.toast||(()=>{});
  const root=opt.root||document.getElementById('stemView');if(!root)return null;
  const S=studio,st=S.state;
  const LS=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v)}catch(e){return null}};
  const narrow=()=>{try{return matchMedia('(max-width:760px)').matches}catch(e){return false}};
  let open=LS('ssd-sv-open')!=null?LS('ssd-sv-open')!=='0':!narrow(), // phones start folded (one bar) so the timeline keeps its room
      excl=LS('ssd-sv-excl')!=='0',openSub=new Set(),lastKey='',raf=0,busy=false;
  const lanesOf=g=>st.tracks.filter(t=>t.type==='audio'&&g.stems.includes(t.stem)&&t.clips&&t.clips.length);
  const musicLanes=()=>st.tracks.filter(t=>t.type==='audio'&&t.stem&&!S.isAuxStem(t.stem)&&t.clips&&t.clips.length);
  const groups=()=>SV_GROUPS.map(g=>({g,lanes:lanesOf(g)})).filter(x=>x.lanes.length);
  const levels=new Map(); // track id + bufs → level
  function lvl(t){const k=t.id+'|'+t.clips.map(c=>c.buf+':'+(c.gain??1)+':'+(c.mixScale??1)).join(',');let v=levels.get(k);if(!v){v=S.laneLevel(t);levels.set(k,v)}return v}
  const quiet=t=>lvl(t).peakDb<SV_QUIET_DB;
  function filterOn(){
    const ml=musicLanes(),so=ml.filter(t=>t.solo);if(!so.length)return 'all';
    for(const f of SV_FILTERS){if(!f.groups)continue;const want=new Set(SV_GROUPS.filter(g=>f.groups.includes(g.key)).flatMap(g=>lanesOf(g)).map(t=>t.id));
      if(want.size&&so.length===want.size&&so.every(t=>want.has(t.id)))return f.key}
    return '';
  }
  /* ---------- actions ---------- */
  function setFilter(k){
    const f=SV_FILTERS.find(x=>x.key===k);if(!f)return;
    const want=new Set(f.groups?SV_GROUPS.filter(g=>f.groups.includes(g.key)).flatMap(g=>lanesOf(g)).map(t=>t.id):[]);
    if(f.groups&&!want.size){toast('เพลงนี้ไม่มีเลน '+f.name.replace('เฉพาะ',''));return}
    S.setLanesMS(musicLanes().map(t=>({id:t.id,solo:want.has(t.id)})));
    toast(f.groups?'🎧 '+f.name+' — นับเข้า/เสียงพูดยังดัง · มีผลกับไฟล์ดาต้าเหมือนปุ่ม S':'🎧 ฟังทั้งเพลง');
  }
  function toggleMute(ids){const ls=ids.map(id=>st.tracks.find(t=>t.id===id)).filter(Boolean);if(!ls.length)return;
    const m=!ls.every(t=>t.mute);S.setLanesMS(ls.map(t=>({id:t.id,mute:m})))}
  function toggleSolo(ids){const ls=ids.map(id=>st.tracks.find(t=>t.id===id)).filter(Boolean);if(!ls.length)return;
    const on=!ls.every(t=>t.solo),set=new Set(ids);
    const rows=ls.map(t=>({id:t.id,solo:on}));
    if(excl&&on)for(const t of musicLanes())if(!set.has(t.id)&&t.solo)rows.push({id:t.id,solo:false});
    S.setLanesMS(rows)}
  function laneWav(ls){
    const parts=ls.map(t=>S.laneAudioLR(t)).filter(Boolean);if(!parts.length)return null;
    const sr=parts[0].sr,n=Math.max(...parts.map(p=>p.L.length)),L=new Float32Array(n),R=new Float32Array(n);
    for(const p of parts){if(p.sr!==sr)continue;for(let i=0;i<p.L.length;i++){L[i]+=p.L[i];R[i]+=p.R[i]}}
    return {bytes:wavBytes(L,R,sr),sr,n};
  }
  const title=()=>safeName(st.title||'SetSod');
  function fileName(ls,g){return title()+' - '+safeName(ls.length===1&&ls[0].stem!==g.stems[0]?g.name+' - '+ls[0].name:g.name)+'.wav'}
  async function dlLanes(ids,g){
    if(busy)return;busy=true;try{
      const ls=ids.map(id=>st.tracks.find(t=>t.id===id)).filter(Boolean);const w=laneWav(ls);if(!w){toast('เลนนี้ยังไม่มีเสียง');return}
      const name=fileName(ls,g);window.__svLast={name,bytes:w.bytes};save(new Blob([w.bytes],{type:'audio/wav'}),name);
      toast('⬇ '+name+' · เสียงของเลนตรงตามที่แยก (ไม่ปรับระดับ)');
    }finally{busy=false}
  }
  async function dlAll(){
    if(busy)return;const gs=groups();if(!gs.length){toast('ยังไม่มีสเต็ม — ลากเพลงมาวางก่อน');return}
    busy=true;paint(true);
    try{
      const files=[];
      for(const {g,lanes} of gs)for(const t of lanes){
        await new Promise(r=>setTimeout(r,0));
        const w=laneWav([t]);if(!w)continue;
        const sub=lanes.length>1||t.stem!==g.stems[0];
        files.push({name:String(files.length+1).padStart(2,'0')+' '+safeName(sub?g.name+' - '+t.name:g.name)+'.wav',data:w.bytes});
      }
      const zip=zipStore(files),name=title()+' - สเต็ม.zip';
      window.__svLastZip={name,blob:zip,names:files.map(f=>f.name)};save(zip,name);
      toast('⬇ '+name+' · '+files.length+' ไฟล์');
    }finally{busy=false;paint(true)}
  }
  function tidy(){
    const qs=musicLanes().filter(t=>!t.mute&&quiet(t));
    if(!qs.length){toast('🧹 ไม่มีเลนที่เงียบ — ทุกเลนมีเสียง');return}
    S.setLanesMS(qs.map(t=>({id:t.id,mute:true})));
    toast('🧹 ปิด '+qs.map(t=>t.name).join(' · ')+' (เงียบเกือบทั้งเพลง) — ไม่ได้ลบ กด M หรือ ↶ เพื่อเปิดคืน');
  }
  /* ---------- paint ---------- */
  function waveKey(t,w){return t.id+':'+w+':'+t.color+':'+t.clips.map(c=>c.buf+'/'+(c.start||0)+'/'+(c.offset||0)+'/'+(c.dur||0)+'/'+((c.peaks&&c.peaks.length)||0)).join(',')}
  function drawWave(cv,ls,color){
    const w=Math.max(2,cv.clientWidth|0),h=Math.max(2,cv.clientHeight|0),key=ls.map(t=>waveKey(t,w)).join('|')+h;
    if(cv._k===key)return;cv._k=key;
    const dpr=Math.min(2,devicePixelRatio||1);cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr);
    const g=cv.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h);
    const D=Math.max(1e-3,S.getDur()),mid=h/2;
    g.globalAlpha=.35;g.fillStyle=color;g.fillRect(0,mid-0.5,w,1);
    // one envelope per clip at its place on the song timeline; sub-lanes of a card are drawn together (max)
    const env=new Float32Array(w);let any=false;
    for(const t of ls)for(const c of t.clips){
      const b=st.buffers.get(c.buf),pk=c.peaks;if(!b||!pk||pk.length<2)continue;
      const x0=Math.round((c.start||0)/D*w),x1=Math.round(((c.start||0)+(c.dur||0))/D*w),cw=Math.max(1,x1-x0);
      const tot=b.duration||c.dur,e=S.waveEnvelope(pk,(c.offset||0)/tot,((c.offset||0)+(c.dur||0))/tot,cw).env;
      for(let x=0;x<cw;x++){const X=x0+x;if(X>=0&&X<w&&e[x]>env[X]){env[X]=e[x];any=true}}
    }
    if(!any)return;
    g.globalAlpha=.8;g.fillStyle=color;
    for(let x=0;x<w;x++){const y=env[x]*(mid-2);if(y>0.3)g.fillRect(x,mid-y,1,2*y)}
    g.globalAlpha=1;
  }
  function row(kind,ids,g,name,color,ls,extra){
    const m=ls.every(t=>t.mute),s=ls.every(t=>t.solo),q=ls.every(quiet);
    return `<div class="sv-row ${kind}${m?' muted':''}${s?' soloed':''}${q?' quiet':''}" data-ids="${esc(ids.join(','))}" data-g="${g.key}" style="--c:${esc(color)}">
      <div class="sv-h">${kind==='card'?`<span class="sv-ico" aria-hidden="true">${g.ico}</span>`:'<span class="sv-sub-ind" aria-hidden="true">└</span>'}
        <span class="sv-nm"><b>${esc(name)}</b>${extra||''}${q?' <i class="sv-q" title="เสียงเบามาก (ไม่ถึง −50 dBFS ทั้งเพลง)">เงียบ</i>':''}</span>
        <span class="sv-btns"><button type="button" class="tb sv-m${m?' on':''}" data-a="m" title="ปิดเสียง${esc(name)} (มีผลกับไฟล์ดาต้าด้วย)" aria-pressed="${m}">M</button><button type="button" class="tb sv-s${s?' on':''}" data-a="s" title="โซโล่${esc(name)} · นับเข้า/เสียงพูดยังดัง" aria-pressed="${s}">S</button><button type="button" class="btn sm sv-dl" data-a="dl" title="ดาวน์โหลด ${esc(name)} เป็น WAV (เสียงของเลนตรงตามที่แยก)">⬇ WAV</button></span></div>
      <div class="sv-wave"><canvas aria-label="กราฟเสียง ${esc(name)}"></canvas><i class="sv-ph"></i></div></div>`;
  }
  function structKey(){return [open,excl,busy,[...openSub].join('.'),st.tracks.map(t=>t.id+t.stem+(t.mute?'m':'')+(t.solo?'s':'')+t.name+t.color+t.clips.length).join('|'),groups().length].join('#')}
  function paint(force){
    const gs=groups();root.classList.toggle('empty',!gs.length);if(!gs.length){root.innerHTML='';lastKey='';return}
    const k=structKey();
    if(force||k!==lastKey){lastKey=k;
      const fk=filterOn(),FINE=S.FINE_PARTS?S.FINE_PARTS():{};
      let h=`<div class="sv-top"><button type="button" class="sv-fold" data-a="fold" aria-expanded="${open}"><span class="chev">${open?'▾':'▸'}</span> 🎚 มุมมองสเต็ม <small>${gs.length} สเต็ม</small></button>`;
      if(open){
        h+=`<span class="sv-chips" role="group" aria-label="ฟังเฉพาะ">${SV_FILTERS.map(f=>`<button type="button" class="sv-chip${fk===f.key?' on':''}" data-a="f" data-f="${f.key}" title="${esc(f.tip)} · มีผลกับไฟล์ดาต้าเหมือนปุ่ม S" aria-pressed="${fk===f.key}">${f.name}</button>`).join('')}</span>
        <label class="sv-tog" title="กด S แล้วเลนอื่นเลิกโซโล่ (โซโล่ทีละเลน) · ปิด = กด S หลายเลนเพื่อฟังพร้อมกัน"><input type="checkbox" data-a="x"${excl?' checked':''}> Solo เฉพาะเลน</label>
        <span class="sv-sp"></span>
        <button type="button" class="btn sm" data-a="tidy" title="ปิด (M) เลนที่แทบไม่มีเสียงทั้งเพลง — ไม่ลบอะไร กด M หรือ ↶ เพื่อเปิดคืน">🧹 ปิดเลนที่เงียบ</button>
        <button type="button" class="btn sm pri" data-a="all"${busy?' disabled':''} title="ทุกเลนเป็น WAV ใน ZIP เดียว (เสียงตรงตามที่แยก)">${busy?'⏳ กำลังเตรียม…':'⬇ ดาวน์โหลดทั้งหมด (ZIP)'}</button>`;
      }
      h+='</div>';
      if(open){h+='<div class="sv-list">';
        for(const {g,lanes} of gs){
          const ids=lanes.map(t=>t.id),split=lanes.length>1||lanes[0].stem!==g.stems[0];
          const canSplit=g.fine&&lanes.length===1&&S.fineParent&&S.fineParent(lanes[0]);
          const color=(lanes.find(t=>g.stems[0]===t.stem)||lanes[0]).color;
          const extra=split?` <button type="button" class="sv-subtg" data-a="sub" aria-expanded="${openSub.has(g.key)}" title="ดูเลนย่อย">ส่วนย่อย: ${lanes.length} ${openSub.has(g.key)?'▴':'▾'}</button>`
            :canSplit?` <button type="button" class="sv-subtg" data-a="fine" data-i="${st.tracks.indexOf(lanes[0])}" title="แยกละเอียด${FINE[g.fine]?' — '+esc(FINE[g.fine].map(p=>p.name).join(' / ')):''} (โหลดโมเดลครั้งแรก)">✂ แยกย่อย</button>`:'';
          h+=row('card',ids,g,g.name,color,lanes,extra);
          if(split&&openSub.has(g.key))for(const t of lanes)h+=row('sub',[t.id],g,t.name,t.color,[t],'');
        }
        h+='</div>';
      }
      root.innerHTML=h;root.classList.toggle('open',open);
    }
    if(open)for(const r of root.querySelectorAll('.sv-row')){const ls=r.dataset.ids.split(',').map(id=>st.tracks.find(t=>t.id===id)).filter(Boolean);
      const cv=r.querySelector('canvas');if(cv&&ls.length)drawWave(cv,ls,r.style.getPropertyValue('--c')||'#3dba8a')}
    playhead();
  }
  function playhead(){
    const D=Math.max(1e-3,S.getDur()),t=typeof S.playheadT==='function'?S.playheadT():st.offset||0,p=Math.max(0,Math.min(1,t/D))*100+'%';
    for(const ph of root.querySelectorAll('.sv-ph'))ph.style.left=p;
  }
  function loop(){raf=0;playhead();if(st.playing)raf=requestAnimationFrame(loop)}
  root.addEventListener('click',e=>{
    const b=e.target.closest('[data-a]');if(!b||b.disabled)return;const a=b.dataset.a;
    const r=b.closest('.sv-row'),ids=r?r.dataset.ids.split(','):[],g=r?SV_GROUPS.find(x=>x.key===r.dataset.g):null;
    if(a==='fold'){open=!open;LS('ssd-sv-open',open?'1':'0');paint(true);return}
    if(a==='f')return setFilter(b.dataset.f);
    if(a==='m')return toggleMute(ids);
    if(a==='s')return toggleSolo(ids);
    if(a==='dl')return dlLanes(ids,g);
    if(a==='all')return dlAll();
    if(a==='tidy')return tidy();
    if(a==='sub'){if(openSub.has(g.key))openSub.delete(g.key);else openSub.add(g.key);paint(true);return}
    if(a==='fine'){S.fineSplit(+b.dataset.i);openSub.add(g.key);return}
  });
  root.addEventListener('change',e=>{const x=e.target.closest('[data-a="x"]');if(x){excl=!!x.checked;LS('ssd-sv-excl',excl?'1':'0');paint(true)}});
  root.addEventListener('pointerdown',e=>{const wv=e.target.closest('.sv-wave');if(!wv)return;const r=wv.getBoundingClientRect();
    const t=Math.max(0,Math.min(1,(e.clientX-r.left)/Math.max(1,r.width)))*S.getDur();try{S.seek(t)}catch(err){}playhead()});
  addEventListener('resize',()=>{if(open)paint()});
  const api={refresh(){paint();if(st.playing&&!raf)raf=requestAnimationFrame(loop)},tick(){if(st.playing&&!raf)raf=requestAnimationFrame(loop);else if(!st.playing)playhead()},paint:()=>paint(true),setFilter,toggleMute,toggleSolo,dlLanes,dlAll,tidy,
    groups,isOpen:()=>open,setOpen(v){open=!!v;LS('ssd-sv-open',open?'1':'0');paint(true)},setExclusive(v){excl=!!v;LS('ssd-sv-excl',excl?'1':'0');paint(true)},filterOn,quiet,openSub};
  paint(true);
  return api;
}
