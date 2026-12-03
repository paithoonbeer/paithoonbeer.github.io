/* SetSod Data 1.0.70 — 🎚 มุมมองสเต็ม (stem view), layout after loopmastering's stem page, SetSod style + Thai wording.
 * Data 1.0.72 (MUS-27): ONE section — the stem cards are now the timeline lane heads (no second waveform list):
 *  each card's waveform is its lane on the shared ruler (same zoom / scroll / playhead / tap-to-seek), and the
 *  นับเข้า + 📣 เข้าฮุก/เข้าเวิร์ส/เข้าโซโล่ lanes sit in the same section under the cards, placed exactly as before.
 *  This module only decides the card ORDER and LOOK (studio ui.laneOrder / ui.laneDeco) and runs the toolbar;
 *  every old lane control (rename, ✂, ✕, M, S, 🎚 EQ, clips, cut/trim/split, count + cue placement) is the studio's own.
 * Six stem cards (ร้อง · กลอง · เบส · กีตาร์ · คีย์บอร์ด · ดนตรีอื่นๆ) over the SAME lanes as the timeline:
 *  M / S here = the lane M / S buttons (studio.setLanesMS → applyLiveMix): what is heard is still the original mix × gains
 *  (1.0.60+ rule — a stem's own phase is never added back), and ทำดาต้า follows it exactly like before.
 *  ⬇ WAV = the lane's own audio exactly (studio.laneAudioLR: no fader/EQ/normalise/limiter/dither) → 24-bit WAV
 *  (32-bit float if a sample is over full scale, so nothing is clipped). ⬇ ทั้งหมด = one ZIP (store-only, no compression).
 *  Sub-lanes (นำ/คอรัส, กระเดื่อง/สแนร์/ทอม/ฉาบ, ริธึม/โซโล่) appear under their card once the fine split exists.
 *  🧹 = mute stems that are near-silent (never deletes anything; Undo brings them back).
 * นับเข้า (วัน ทู ทรี โฟร์) and 📣 เข้าฮุก/เข้าเวิร์ส/เข้าโซโล่: their audio, placement and export are never touched here. */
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
  let open=LS('ssd-sv-open')!=null?LS('ssd-sv-open')!=='0':!narrow(), // phones: toolbar starts as one bar
      excl=LS('ssd-sv-excl')!=='0',lastKey='',busy=false;
  // ส่วนย่อย ▾ = full-height sub-lanes (all controls) · ▴ closed = compact sub-lanes (name + M + S, waveform still on the ruler)
  const openSub=new Set(String(LS('ssd-sv-sub')||'').split(',').filter(k=>SV_GROUPS.some(g=>g.key===k)));
  const saveSub=()=>LS('ssd-sv-sub',[...openSub].join(','));
  const isMusic=t=>t&&t.type==='audio'&&t.stem&&!S.isAuxStem(t.stem)&&t.clips&&t.clips.length;
  const groupOf=t=>isMusic(t)?SV_GROUPS.find(g=>g.stems.includes(t.stem))||null:null;
  const lanesOf=g=>st.tracks.filter(t=>t.type==='audio'&&g.stems.includes(t.stem)&&t.clips&&t.clips.length);
  const musicLanes=()=>st.tracks.filter(isMusic);
  const groups=()=>SV_GROUPS.map(g=>({g,lanes:lanesOf(g)})).filter(x=>x.lanes.length);
  const isSplit=(g,ls)=>ls.length>1||(ls[0]&&ls[0].stem!==g.stems[0]);
  const levels=new Map(); // track id + bufs → level
  function lvl(t){const k=t.id+'|'+t.clips.map(c=>c.buf+':'+(c.gain??1)+':'+(c.mixScale??1)).join(',');let v=levels.get(k);if(!v){v=S.laneLevel(t);levels.set(k,v)}return v}
  const quiet=t=>lvl(t).peakDb<SV_QUIET_DB;
  function filterOn(){
    const ml=musicLanes(),so=ml.filter(t=>t.solo);if(!so.length)return 'all';
    for(const f of SV_FILTERS){if(!f.groups)continue;const want=new Set(SV_GROUPS.filter(g=>f.groups.includes(g.key)).flatMap(g=>lanesOf(g)).map(t=>t.id));
      if(want.size&&so.length===want.size&&so.every(t=>want.has(t.id)))return f.key}
    return '';
  }
  /* ---------- card order + look for the studio lanes (heads AND lanes use the same order, real indices kept) ---------- */
  function rank(t){const g=groupOf(t);if(g)return SV_GROUPS.indexOf(g);if(t&&t.type==='audio'&&S.isAuxStem(t.stem||''))return 8;return 7}
  function laneOrder(tracks){
    if(!groups().length)return null; // no stems yet → studio keeps its own order
    return tracks.map((t,i)=>({i,r:rank(t)})).sort((a,b)=>a.r-b.r||a.i-b.i).map(x=>x.i);
  }
  const AUX_ICO={click:'🔔',countin:'🗣'};
  function laneDeco(t,i){
    if(!t)return null;
    if(!groups().length)return null;
    if(S.isAuxStem(t.stem||'')){const ico=AUX_ICO[t.stem]||(S.isSayStem(t.stem)?'📣':'');
      return {cls:'sv-aux',ico:ico&&!S.isSayStem(t.stem)?`<span class="sv-ico sm" aria-hidden="true">${ico}</span>`:''}}
    const g=groupOf(t);if(!g)return null;
    const ls=lanesOf(g),split=isSplit(g,ls),sub=split&&!openSub.has(g.key),q=quiet(t);
    const d={cls:'sv-card'+(split?' sv-sub':'')+(sub?' svc':'')+(q?' sv-quiet':'')+(t.mute?' muted':''),c:t.color,
      ico:split?'<span class="sv-sub-ind" aria-hidden="true">└</span>':`<span class="sv-ico" aria-hidden="true">${g.ico}</span>`,
      post:(q?'<i class="sv-q" title="เสียงเบามาก (ไม่ถึง −50 dBFS ทั้งเพลง)">เงียบ</i>':'')+
        `<button type="button" class="btn sm sv-dl" data-svdl="${esc(t.id)}" title="ดาวน์โหลด ${esc(t.name)} เป็น WAV (เสียงของเลนตรงตามที่แยก)">⬇ WAV</button>`};
    if(split&&ls[0]===t){
      const ids=ls.map(x=>x.id).join(','),m=ls.every(x=>x.mute),s=ls.every(x=>x.solo),qa=ls.every(quiet),o=openSub.has(g.key);
      const color=(ls.find(x=>g.stems[0]===x.stem)||ls[0]).color;
      d.gh=`<div class="sv-gh${o?' open':''}${m?' muted':''}${qa?' quiet':''}" data-g="${g.key}" data-ids="${esc(ids)}" style="--c:${esc(color)}">
        <span class="sv-ico" aria-hidden="true">${g.ico}</span><b class="sv-gn">${esc(g.name)}</b>
        <button type="button" class="sv-subtg" data-sva="sub" aria-expanded="${o}" title="${o?'ย่อเลนย่อย (เหลือชื่อ + M + S)':'ขยายเลนย่อย (EQ · ⬇ WAV · ✕ ครบ)'}">ส่วนย่อย: ${ls.length} ${o?'▴':'▾'}</button>${qa?' <i class="sv-q">เงียบ</i>':''}
        <span class="sv-btns"><button type="button" class="tb sv-m${m?' on':''}" data-sva="m" title="ปิดเสียง${esc(g.name)}ทุกเลนย่อย (มีผลกับไฟล์ดาต้าด้วย)" aria-pressed="${m}">M</button><button type="button" class="tb sv-s${s?' on':''}" data-sva="s" title="โซโล่${esc(g.name)} · นับเข้า/เสียงพูดยังดัง" aria-pressed="${s}">S</button><button type="button" class="btn sm sv-dl" data-sva="dl" title="ดาวน์โหลด ${esc(g.name)} (รวมทุกเลนย่อย) เป็น WAV">⬇ WAV</button></span></div>`;
      d.gl=`<div class="sv-gl" data-g="${g.key}" style="--c:${esc(color)}" aria-hidden="true"><span>${g.ico} ${esc(g.name)} · ${ls.map(x=>esc(x.name)).join(' · ')}</span></div>`;
    }
    return d;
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
      const ls=ids.map(id=>st.tracks.find(t=>t.id===id)).filter(Boolean);g=g||groupOf(ls[0])||{name:(ls[0]&&ls[0].name)||'เลน',stems:[]};
      const w=laneWav(ls);if(!w){toast('เลนนี้ยังไม่มีเสียง');return}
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
  function setSub(k,on){if(!SV_GROUPS.some(g=>g.key===k))return;if(on)openSub.add(k);else openSub.delete(k);saveSub();S.restyleLanes()}
  /* ---------- toolbar (the only thing this section draws itself) ---------- */
  function structKey(){return [open,excl,busy,filterOn(),groups().length].join('#')}
  function paint(force){
    const gs=groups();root.classList.toggle('empty',!gs.length);document.body.classList.toggle('sv-on',!!gs.length);
    if(!gs.length){root.innerHTML='';lastKey='';return}
    const k=structKey();if(!force&&k===lastKey)return;lastKey=k;
    const fk=filterOn();
    let h=`<div class="sv-top"><button type="button" class="sv-fold" data-a="fold" aria-expanded="${open}" title="${open?'ย่อแถบเครื่องมือสเต็ม':'เปิดแถบเครื่องมือสเต็ม (ฟังเฉพาะ · Solo · ZIP)'}"><span class="chev">${open?'▾':'▸'}</span> 🎚 มุมมองสเต็ม <small>${gs.length} สเต็ม · การ์ดอยู่ในไทม์ไลน์ด้านล่าง</small></button>`;
    if(open){
      h+=`<span class="sv-chips" role="group" aria-label="ฟังเฉพาะ">${SV_FILTERS.map(f=>`<button type="button" class="sv-chip${fk===f.key?' on':''}" data-a="f" data-f="${f.key}" title="${esc(f.tip)} · มีผลกับไฟล์ดาต้าเหมือนปุ่ม S" aria-pressed="${fk===f.key}">${f.name}</button>`).join('')}</span>
      <label class="sv-tog" title="กด S แล้วเลนอื่นเลิกโซโล่ (โซโล่ทีละเลน) · ปิด = กด S หลายเลนเพื่อฟังพร้อมกัน"><input type="checkbox" data-a="x"${excl?' checked':''}> Solo เฉพาะเลน</label>
      <span class="sv-sp"></span>
      <button type="button" class="btn sm" data-a="tidy" title="ปิด (M) เลนที่แทบไม่มีเสียงทั้งเพลง — ไม่ลบอะไร กด M หรือ ↶ เพื่อเปิดคืน">🧹 ปิดเลนที่เงียบ</button>
      <button type="button" class="btn sm pri" data-a="all"${busy?' disabled':''} title="ทุกเลนเป็น WAV ใน ZIP เดียว (เสียงตรงตามที่แยก)">${busy?'⏳ กำลังเตรียม…':'⬇ ดาวน์โหลดทั้งหมด (ZIP)'}</button>`;
    }
    h+='</div>';
    root.innerHTML=h;root.classList.toggle('open',open);
  }
  root.addEventListener('click',e=>{
    const b=e.target.closest('[data-a]');if(!b||b.disabled)return;const a=b.dataset.a;
    if(a==='fold'){open=!open;LS('ssd-sv-open',open?'1':'0');paint(true);return}
    if(a==='f')return setFilter(b.dataset.f);
    if(a==='all')return dlAll();
    if(a==='tidy')return tidy();
  });
  root.addEventListener('change',e=>{const x=e.target.closest('[data-a="x"]');if(x){excl=!!x.checked;LS('ssd-sv-excl',excl?'1':'0');paint(true)}});
  // card buttons live in the lane heads: group header (data-sva), lane ⬇ WAV (data-svdl), exclusive S on music lanes
  const heads=document.getElementById('trackHeads');
  if(heads)heads.addEventListener('click',e=>{
    const t=e.target;if(!t.closest)return;
    const ga=t.closest('[data-sva]');
    if(ga){e.stopImmediatePropagation();const gh=ga.closest('.sv-gh'),g=gh&&SV_GROUPS.find(x=>x.key===gh.dataset.g),ids=gh?gh.dataset.ids.split(','):[];if(!g||ga.disabled)return;
      const a=ga.dataset.sva;
      if(a==='sub')return setSub(g.key,!openSub.has(g.key));
      if(a==='m')return toggleMute(ids);
      if(a==='s')return toggleSolo(ids);
      if(a==='dl')return dlLanes(ids,g);
      return}
    const dl=t.closest('[data-svdl]');if(dl){e.stopImmediatePropagation();const tr=st.tracks.find(x=>x.id===dl.dataset.svdl);if(tr)dlLanes([tr.id],groupOf(tr));return}
    const sb=t.closest('[data-s]');
    if(sb&&excl){const tr=st.tracks[+sb.dataset.s];if(isMusic(tr)&&!tr.solo){e.stopImmediatePropagation();toggleSolo([tr.id]);
      try{toast('🎙 โซโล่「'+tr.name+'」· นอม/นับยังดัง · ปิดเสียงเลนกด M',1800)}catch(x){}}}
  },true);
  const api={refresh(){paint()},tick(){},paint:()=>paint(true),setFilter,toggleMute,toggleSolo,dlLanes,dlAll,tidy,laneOrder,laneDeco,setSub,
    groups,isOpen:()=>open,setOpen(v){open=!!v;LS('ssd-sv-open',open?'1':'0');paint(true)},setExclusive(v){excl=!!v;LS('ssd-sv-excl',excl?'1':'0');paint(true)},
    isExclusive:()=>excl,filterOn,quiet,openSub};
  paint(true);
  return api;
}
