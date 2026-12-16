/* SetSod Data Studio — arrangement, MIDI piano roll, record, FX, project save */
import {beepAt,clickGrid,cueWords,countSlots,stretchCue,countPaceNorm,meterBeats,barBeats,ciBeats,normMeter,meterInfo,meterAccent,meterWords,SAY_NUM,NUMW,masterMusic,masterLinked,masterNom,houseSound,wav16,autoEnd,peakAbs,SAY_TEXT,SAY_GAIN,relayGuideByLanes,restoreQuiet,clarityEQ,cleanSwish,gateQuiet,hpssSplit} from './data-nom.js?v=1.0.104';
import {detectBeat,musicStartSec as nomMusicStart} from './data-beat.js?v=1.0.33';
import {renderHeard,denoiseBed,UNMIX,UNMIX_CLEAN,UNMIX_DEFAULT,eqFlat} from './data-unmix.js?v=1.0.66';
import {mxKindFrom as mxKindFrom0,mx13Resolve,mxPreset,vocalOpen,envFollowDt,duckLin,duckedKind,EqChain,EQ_MODES,DUCK} from './mx13.js?v=1.0.65';
import {vocDefizzLR} from './vocdefizz.js?v=1.0.65';
import {xfNorm,XF_DEF,uniformLanes,isPlainSegs,edgeFades,fadeGain,fadeCurve,splitClips,rippleDelete,duplicateRange,moveRange,markersAfter,snapBar,normSegs,sortClips,END_EPS} from './data-sections.js?v=1.0.77';
const NOTES=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const COLS=['#e8a54b','#5b8def','#6fbf73','#d67bb8','#45c4d4','#c97b5a','#9b8af0','#d4c35a'];
const uid=()=>'c'+Math.random().toString(36).slice(2,9);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const fmt=t=>{t=Math.max(0,t);const m=Math.floor(t/60),s=t%60;return m+':'+s.toFixed(1).padStart(4,'0')};
const midiHz=n=>440*Math.pow(2,(n-69)/12);

export function createStudio(ui){
  const $=id=>ui.root.querySelector('#'+id)||document.getElementById(id);
  const state={
    title:'Untitled',bpm:120,sr:44100,
    tracks:[],buffers:new Map(), // id -> AudioBuffer
    sel:{track:0,clip:null,notes:[]},
    tool:'select', // select | split | draw
    pxPerSec:80,scrollX:0,
    playing:false,recording:false,t0:0,offset:0,loop:false,loopA:0,loopB:8,
    metro:true,snap:true,playT0:0,
    ac:null,nodes:[],fx:[],rec:{stream:null,proc:null,chunks:[],start:0},
    undo:[],redo:[],dirty:false,clipBoard:null,
    // Data 1.0.30: section markers {id,t(song s),name,kind:'section'|'end',src:'manual'|'auto'} + per-song recipe
    markers:[],recipe:null,nomOpt:null,keep:false,
    mx13:{ab:1,duck:1,duckDb:DUCK.db},
    defizz:true,
    tempo:{R:1,semi:0},tmpOrig:new Map(),mixStore:new Map(),mixId:null, // Data 1.0.78 tempo/key: ratio vs the originals
    xfMs:XF_DEF,secSel:null,secArm:false // Data 1.0.77: join crossfade (ms) · selected section {a,b} timeline s
  };
  try{if(localStorage.getItem('ssd-defizz')==='0')state.defizz=false}catch(e){}
  try{const v=localStorage.getItem('ssd-xfade');if(v!=null)state.xfMs=xfNorm(v)}catch(e){}

  function ac(){if(!state.ac)state.ac=new (window.AudioContext||window.webkitAudioContext)();return state.ac}
  function dur(){
    let d=4;
    for(const t of state.tracks){
      for(const c of t.clips)d=Math.max(d,c.start+c.dur);
      for(const n of t.notes)d=Math.max(d,(n.t||0)+(n.d||0));
    }
    return d;
  }
  function beatSec(){return 60/state.bpm}
  function snapT(t){if(!state.snap)return t;const g=beatSec()/4,o=((musicStart()+(+state.t0||0))%g+g)%g;return o+Math.round((t-o)/g)*g}
  function mark(){state.undo.push(snapshot());if(state.undo.length>40)state.undo.shift();state.redo.length=0;state.dirty=true}
  function snapshot(){return JSON.stringify({title:state.title,bpm:state.bpm,t0:state.t0,tempo:state.tempo,mixId:state.mixId,songs:state.songs||[],markers:state.markers,ghosts:(state.ghosts||[]).map(g=>({...g,clips:(g.clips||[]).map(c=>({...c,peaks:undefined}))})),tracks:state.tracks.filter(t=>!isSayStem(t.stem)).map(t=>({...t,clips:t.clips.map(c=>({...c,peaks:undefined})),notes:t.notes.map(n=>({...n}))}))})}
  function restore(j){const o=JSON.parse(j),sm=getSayMix(),was=arrSig(),wasP=state.playing,at=wasP?playheadT():0;
    state.title=o.title;state.bpm=o.bpm;if(o.t0!=null)state.t0=o.t0;state.tracks=o.tracks;if(Array.isArray(o.songs)){state.songs=o.songs;ui.onSongs?.()}
    if(o.mixId&&!state.mixStore.has(o.mixId)){const b=fromPrefix('mix:'+o.mixId);if(b)state.mixStore.set(o.mixId,b)}
    for(const t of state.tracks.concat(o.ghosts||[]))for(const c of t.clips||[])if(!isGuideStem(t.stem))needBuf(c.buf);
    if(o.tempo){state.tempo={...o.tempo};if(o.mixId&&state.mixStore.has(o.mixId)){state.mixId=o.mixId;state.mixBuf=state.mixStore.get(o.mixId)}ui.onTempo?.({phase:'set',...tempoInfo()})}state.markers=o.markers||[];if(Array.isArray(o.ghosts))state.ghosts=o.ghosts;state.sayMix=sm;
    for(const t of state.tracks.concat(state.ghosts||[]))for(const c of t.clips||[])if(!c.peaks){const b=state.buffers.get(c.buf);if(b)c.peaks=peaksOf(b)}
    const guideGone=state.tracks.some(t=>(t.stem==='click'||t.stem==='countin')&&t.clips.some(c=>!state.buffers.has(c.buf)));
    clampSec();renderAll();if(arrSig()!==was||guideGone){ui.onMarkers?.(state.markers);if(wasP&&state.playing)try{softReseed(at)}catch(e){}}}
  function undo(){if(!state.undo.length)return;state.redo.push(snapshot());restore(state.undo.pop())}
  function redo(){if(!state.redo.length)return;state.undo.push(snapshot());restore(state.redo.pop())}

  const MIDI_INST=[
    {id:'drums',name:'กลอง',color:'#e8a54b'},
    {id:'bass',name:'เบส',color:'#5b8def'},
    {id:'guitar',name:'กีตาร์',color:'#c97b5a'},
    {id:'keys',name:'คีย์บอร์ด',color:'#d4c35a'},
    {id:'pad',name:'แพด',color:'#9b8af0'},
    {id:'lead',name:'ลีด',color:'#d67bb8'},
    {id:'synth',name:'ซินธ์',color:'#45c4d4'}
  ];
  function instOf(tr){return MIDI_INST.find(x=>x.id===(tr&&tr.inst))||MIDI_INST[3]}
  function addAudioTrack(name,color){
    const t={id:uid(),type:'audio',name:name||('แทร็ก '+(state.tracks.length+1)),color:color||COLS[state.tracks.length%COLS.length],
      mute:false,solo:false,vol:100,pan:0,eq:{lo:0,mid:0,hi:0},rev:0,waveZoom:1,clips:[],notes:[]};
    state.tracks.push(t);return t;
  }
  function addMidiTrack(name,inst){
    const meta=MIDI_INST.find(x=>x.id===inst)||MIDI_INST[3];
    const t={id:uid(),type:'midi',name:name||('MIDI · '+meta.name),color:meta.color||COLS[state.tracks.length%COLS.length],
      mute:false,solo:false,vol:100,pan:0,eq:{lo:0,mid:0,hi:0},rev:0.15,waveZoom:1,clips:[],notes:[],inst:meta.id};
    state.tracks.push(t);return t;
  }
  // Ensure a MIDI track for an instrument exists and is selected (for drawing notes)
  function ensureMidiInst(instId){
    const meta=MIDI_INST.find(x=>x.id===instId)||MIDI_INST[3];
    let i=state.tracks.findIndex(t=>t.type==='midi'&&t.inst===meta.id);
    if(i<0){const t=addMidiTrack('MIDI · '+meta.name,meta.id);i=state.tracks.length-1;renderAll()}
    else if(state.tracks[i].inst!==meta.id)state.tracks[i].inst=meta.id;
    state.sel.track=i;state.tool='draw';syncTools();renderAll();
    return state.tracks[i];
  }
  function setTrackWaveZoom(i,delta){
    const tr=state.tracks[i];if(!tr)return;
    tr.waveZoom=clamp(+(tr.waveZoom||1)*(delta>0?1.35:1/1.35),0.5,8);
    renderArrange();renderTracks();
  }
  function setNomVol(v){
    v=clamp(+v||0,0,300);
    state.nomVol=v;
    const ck=state.tracks.find(t=>t.stem==='click');
    if(ck){ck.vol=v;applyLiveMix();renderMixer()}
    try{localStorage.setItem('ssd-nomvol',String(v))}catch(e){}
  }

  async function decodeFile(file){
    const ab=await file.arrayBuffer();
    return await ac().decodeAudioData(ab.slice(0));
  }
  function putBuf(buf){const id=uid();state.buffers.set(id,buf);return id}
  // Raw min/max peaks at a FIXED time resolution (PEAK_BPS bins per second ≥ max zoom px/s).
  // Data 1.0.29: no gain, no floor-zeroing, no 12000-bin cap — the old cap made long songs
  // blocky when zoomed and the 2.5% floor erased real (quiet) sound. Non-finite samples → 0.
  const PEAK_BPS=200;
  function peaksOf(buf){
    const L=buf.getChannelData(0),R=buf.numberOfChannels>1?buf.getChannelData(1):L;
    const n=L.length,sr=buf.sampleRate||44100;
    const step=Math.max(1,Math.round(sr/PEAK_BPS)),nb=Math.max(1,Math.ceil(n/step));
    const out=new Float32Array(nb*2);
    for(let b=0,i=0;b<nb;b++,i+=step){
      let mn=0,mx=0;const e=Math.min(n,i+step);
      for(let j=i;j<e;j++){
        const v=(L[j]+R[j])*0.5;
        if(v<mn)mn=v;else if(v>mx)mx=v; // NaN fails both → ignored
      }
      out[b*2]=mn;out[b*2+1]=mx;
    }
    return out;
  }
  // Canvas backing-store guard: Safari blanks canvases > ~16.7M px, Chrome > 32767 px wide.
  function safeDpr(w,h){
    const d=devicePixelRatio||1;
    return Math.max(0.25,Math.min(d,32000/Math.max(1,w),Math.sqrt(16e6/Math.max(1,w*h))));
  }
  const WAVE_FLOOR=0.001; // −60 dB below the lane's own peak = true silence (flat)
  function peakAbsMax(pk){let p=0;for(let i=0;i<pk.length;i++){const v=pk[i]<0?-pk[i]:pk[i];if(v>p)p=v}return p}
  /** Per-pixel envelope (0..1): max |amp| over ALL bins under the pixel (no aliasing),
   *  sqrt-scaled vs the lane peak (−20 dB → 32%, −40 dB → 10%) so quiet-but-real sound
   *  stays visible; only true silence (< −60 dB) is flat. */
  function waveEnvelope(pk,u0,u1,w){
    const bins=pk.length>>1,env=new Float32Array(w);
    const ref=peakAbsMax(pk);if(!(ref>1e-6)||!bins)return {env,ref};
    for(let x=0;x<w;x++){
      let b0=Math.floor((u0+(u1-u0)*(x/w))*bins),b1=Math.floor((u0+(u1-u0)*((x+1)/w))*bins);
      b0=clamp(b0,0,bins-1);b1=clamp(Math.max(b1,b0+1),1,bins);
      let m=0;for(let b=b0;b<b1;b++){const a=-pk[b*2],c=pk[b*2+1];if(a>m)m=a;if(c>m)m=c}
      const r=m/ref;env[x]=r<WAVE_FLOOR?0:Math.sqrt(r)
    }
    return {env,ref};
  }
  // Mild peak-norm only when the WHOLE stem is quiet (not mid-song gaps)
  function peakNormLR(ch,target){
    if(!ch||!ch.L)return ch;
    target=target==null?0.75:target;
    const n=ch.L.length,R=ch.R&&ch.R.length===n?ch.R:ch.L;
    let peak=0;const step=Math.max(1,(n/250000)|0);
    for(let i=0;i<n;i+=step){
      const a=ch.L[i]<0?-ch.L[i]:ch.L[i],b=R[i]<0?-R[i]:R[i];
      if(a>peak)peak=a;if(b>peak)peak=b;
    }
    if(!(peak>1e-4)||peak>=0.22)return ch; // already usable, or near-empty
    const g=Math.min(target/peak,4);
    const oL=new Float32Array(n),oR=new Float32Array(n);
    for(let i=0;i<n;i++){oL[i]=clamp(ch.L[i]*g,-1,1);oR[i]=clamp(R[i]*g,-1,1)}
    return{L:oL,R:oR};
  }

  function importAudioToTrack(trackIdx,file,atTime){
    return decodeFile(file).then(buf=>{
      mark();
      const id=putBuf(buf);
      const tr=state.tracks[trackIdx]||addAudioTrack(file.name.replace(/\.[^.]+$/,''));
      const t=state.tracks.find(x=>x.id===tr.id)||tr;
      t.clips.push({id:uid(),buf:id,start:snapT(atTime||0),offset:0,dur:buf.duration,gain:1,peaks:peaksOf(buf),name:file.name});
      state.dirty=true;renderAll();return t;
    }).catch(e=>{
      ui.toast?.('นำเข้าเสียงไม่ได้: '+(e.message||e.name||'ไฟล์ไม่รองรับ'));
      throw e;
    });
  }

  function bufFromLR(L,R,sampleRate){
    const a=ac(),n=L.length,b=a.createBuffer(2,n,sampleRate||44100);
    b.copyToChannel(L,0);b.copyToChannel((R&&R.length===n)?R:L,1);return b;
  }
  function mixLR(a,b){
    const n=a.L.length,L=new Float32Array(n),R=new Float32Array(n);
    for(let i=0;i<n;i++){L[i]=clamp((a.L[i]||0)+(b.L[i]||0),-1,1);R[i]=clamp((a.R[i]||0)+(b.R[i]||0),-1,1)}
    return {L,R};
  }
  // Fixed band layout: กลอง · เบส · กีตาร์ · คีย์ · อื่นๆ · ร้อง  (+ นอม/นับเข้า ทีหลัง)
  // AI (htdemucs 6s ONNX) → drums/bass/other/vocals/guitar/piano  (index 4 = guitar)
  function rmsLR(ch){if(!ch||!ch.L)return 0;let s=0,n=ch.L.length,step=Math.max(1,(n/12000)|0);for(let i=0;i<n;i+=step){const v=(ch.L[i]+(ch.R&&ch.R[i]||0))*0.5;s+=v*v}return s}
  // If demucs left bass nearly empty, rebuild a usable bass lane from low end of the mix
  function fillQuietBass(by,mix){
    try{
      if(!by.bass||!by.bass.L)return;
      const br=rmsLR(by.bass);let mx=br;
      for(const k of ['drums','guitar','other','vocals','piano'])mx=Math.max(mx,rmsLR(by[k]));
      if(br>mx*0.06)return; // bass already has content
      const src=mix&&mix.L?mix:(by.guitar&&rmsLR(by.guitar)>rmsLR(by.other)?by.guitar:by.other);
      if(!src||!src.L)return;
      const n=src.L.length,L=new Float32Array(n),R=new Float32Array(n);
      // one-pole lowpass ~180 Hz @ 44.1k (coef≈0.025)
      let aL=0,aR=0,c=0.025;
      for(let i=0;i<n;i++){
        const xL=src.L[i],xR=(src.R&&src.R[i])||xL;
        aL+=c*(xL-aL);aR+=c*(xR-aR);
        L[i]=aL*1.6;R[i]=aR*1.6;
      }
      by.bass={L,R};by.__bassSynth=true; // = 1.6 × low end of the mix → its share of the mix is 1/1.6
    }catch(e){}
  }
  function loadStemChannels({title,src,channels,sampleRate,mix}){state.secSel=null;
    mark();state.title=title||state.title;state.tracks=[];
    const by={};src.forEach((s,i)=>{by[s]=channels[i]});
    // 1.0.35: no synthetic bass any more (it was 1.6 × the low end of the WHOLE mix → kick drum + everything
    // low came back in the bass lane, and a muted kick stayed audible). The bass lane is the real AI output.
    // Data 1.0.29: no mix-complement gap-fill — it pasted the whole mix into every lane
    // (graphs looked like the mix, mix−stem data was wrong). Lanes now = real AI output.
    // Mild boost only when a stem is quiet end-to-end
    // 1.0.33 (t315u): stems are kept at their TRUE level. The old peak-normalise (up to ×4 on quiet stems) made
    // "mix − muted stem" subtract the wrong amount → drums/vocals stayed in (inverted) and the file sounded doubled.
    const sr=sampleRate||44100;
    // Keep original mix — mix-minus muted stems beats summing demucs parts for clean beds
    state.mixBuf=null;resetTempo0();state.ghosts=[];
    try{
      if(mix&&mix.L){
        const R=mix.R&&mix.R.length===mix.L.length?mix.R:mix.L;
        state.mixBuf=bufFromLR(mix.L,R,sr);
      }
    }catch(e){state.mixBuf=null}
    // 1.0.31: the original mix is kept internally only (beat detection, mix−minus bed, export) — no 'เพลงเต็ม' track row
    const layout=[
      {key:'drums',name:'กลอง',ch:by.drums,color:COLS[0]},
      {key:'bass',name:'เบส',ch:by.bass,color:COLS[1]},
      {key:'guitar',name:'กีตาร์',ch:by.guitar,color:COLS[5]},
      {key:'keys',name:'คีย์บอร์ด',ch:by.piano,color:COLS[7]},
      {key:'other',name:'ดนตรีอื่นๆ',ch:by.other,color:COLS[2]}
    ];
    if((by.lead&&by.lead.L)||(by.backing&&by.backing.L)){
      if(by.lead&&by.lead.L)layout.push({key:'lead',name:'นำ',ch:by.lead,color:'#d67bb8'});
      if(by.backing&&by.backing.L)layout.push({key:'backing',name:'คอรัส',ch:by.backing,color:'#9b8af0'});
    }else layout.push({key:'vocals',name:'ร้อง',ch:by.vocals,color:COLS[3]});
    layout.forEach(row=>{
      const t=addAudioTrack(row.name,row.color);t.stem=row.key;
      if(row.ch&&row.ch.L){
        const b=bufFromLR(row.ch.L,row.ch.R,sr);const id=putBuf(b);
        t.clips.push({id:uid(),buf:id,start:0,offset:0,dur:b.duration,gain:1,peaks:peaksOf(b),name:row.key,mixScale:1}); // AI stems sum to the mix at unit gain
      }
    });
    state.songs=[{id:uid(),title:state.title,src0:0,dur:state.mixBuf?state.mixBuf.duration:(state.tracks.find(t=>t.clips[0])?.clips[0].dur||0),bpm:null,t0:null}]; // Data 1.0.79
    renderAll();
    refreshDefizzAll();
  }
  function vocalStem(stem){return stem==='vocals'||stem==='lead'||stem==='backing'}
  function clipAudio(tr,c){
    if(!c)return null;
    let src=state.buffers.get(c.buf);
    if(state.defizz!==false&&vocalStem(tr&&tr.stem)&&state._fz&&state._fz.get(c.buf))src=state._fz.get(c.buf);
    // 1.0.104: the backing lane (choir + handclaps) is heard as its PERCUSSIVE part only — the sustained choir would be ghost vocals in the music
    if(tr&&tr.stem==='backing'&&src&&state._bkB&&bkPercOn()&&!state.keep&&!hasClapsLane()){const p=state._bkB.get(src);if(p)return p}
    return src;
  }
  /** 1.0.104: compute (once per source buffer) the percussive part of a backing lane. Safe to call many times; failures leave the lane as it was. */
  async function refreshBkPerc(tr){
    if(!tr||tr.stem!=='backing'||!bkPercOn()||hasClapsLane())return;
    const c=tr.clips&&tr.clips[0];if(!c)return;
    let src=state.buffers.get(c.buf);if(!src)return;
    if(state.defizz!==false&&state._fz&&state._fz.get(c.buf))src=state._fz.get(c.buf);
    if(!state._bkB)state._bkB=new Map();
    if(state._bkB.has(src))return;
    const s=await bkSplitOf(src);
    if(s&&s.p&&s.p.length){state._bkB.set(src,bufFromLR(s.p[0],s.p.length>1?s.p[1]:s.p[0],src.sampleRate))}
  }
  function refreshBkPercAll(){return Promise.all(state.tracks.map(tr=>refreshBkPerc(tr).catch(()=>{})))}
  const hasClapsLane=()=>state.tracks.some(t=>t.stem==='claps');
  /** 1.0.105: split the backing lane into TWO real lanes — คอรัส (the sustained choir) and ปรบมือ (claps / percussive). The two always add back to the original lane.
   *  The choir lane starts muted (it is what leaks into the music side as ghost vocals); claps stay heard. Unmute either lane as you like. */
  async function splitClaps(idx,opt){
    const tr=state.tracks[idx];if(!tr||tr.stem!=='backing'||hasClapsLane())return false;
    const clip=tr.clips&&tr.clips[0],buf=clip&&state.buffers.get(clip.buf);
    if(!buf){ui.toast?.('ไม่มีเสียงในเลนคอรัส');return false}
    if(state.playing)stopPlay();
    ui.toast?.('👏 กำลังแยกเสียงปรบมือ… ประมาณ 5–10 วินาที');
    const sr=buf.sampleRate||44100,chs=[Float32Array.from(buf.getChannelData(0))];if(buf.numberOfChannels>1)chs.push(Float32Array.from(buf.getChannelData(1)));
    let r=null;try{r=await hpssSplit(chs,sr)}catch(e){r=null}
    if(!r||!r.perc||r.perc.length!==chs.length){ui.toast?.('แยกเสียงปรบมือไม่ได้ — เลนสั้นเกินไปหรือเกิดข้อผิดพลาด');return false}
    const now=state.tracks.indexOf(tr);if(now<0||hasClapsLane())return false;
    mark();
    const pL=r.perc[0],pR=r.perc.length>1?r.perc[1]:pL,oL=chs[0],oR=chs.length>1?chs[1]:oL,n=oL.length,hL=new Float32Array(n),hR=new Float32Array(n);
    for(let i=0;i<n;i++){hL[i]=oL[i]-pL[i];hR[i]=oR[i]-pR[i]}
    const oldId=clip.buf,hb=bufFromLR(hL,hR,sr),pb=bufFromLR(pL,pR,sr),hid=putBuf(hb),pid=putBuf(pb),hpk=peaksOf(hb),ppk=peaksOf(pb);
    const claps={id:uid(),type:'audio',name:'ปรบมือ',color:'#e0b84a',mute:false,solo:false,vol:tr.vol||100,pan:tr.pan||0,eq:{lo:0,mid:0,hi:0},rev:0,waveZoom:tr.waveZoom||1,clips:[],notes:[],stem:'claps',fineTip:'เสียงปรบมือ/เสียงกระทบ ที่แยกจากเลนคอรัส'};
    for(const c of tr.clips){if(c.buf!==oldId)continue;claps.clips.push({...c,id:uid(),buf:pid,peaks:ppk,name:'claps'});c.buf=hid;c.peaks=hpk}
    state.tracks.splice(now+1,0,claps);
    tr.fineTip='เสียงร้องประสานที่ทอดยาว (ส่วนปรบมือแยกไปอยู่เลน “ปรบมือ”)';
    if(!tr.mute)tr.mute=true; // the choir is what leaked into the music side; claps stay heard
    state._heard=null;state.dirty=true;
    try{await refreshDefizz(tr)}catch(e){}
    try{applyLiveMix()}catch(e){}
    ui.toast?.('👏 แยกแล้ว: คอรัส (ปิดเสียงไว้) + ปรบมือ (เปิด) — เปิดเสียงคอรัสได้ด้วยปุ่ม M');
    setTimeout(()=>{try{renderAll();scheduleHeard()}catch(e){console.warn('render after claps',e)}},0);
    return true}
  async function refreshDefizz(tr){
    if(!tr||!vocalStem(tr.stem))return;
    const c=tr.clips&&tr.clips[0];if(!c)return;
    const raw=state.buffers.get(c.buf);if(!raw)return;
    if(!state._fz)state._fz=new Map();
    if(state.defizz===false){state._fz.delete(c.buf);c.peaks=peaksOf(raw);return}
    if(state._fz.has(c.buf)){c.peaks=peaksOf(state._fz.get(c.buf));return}
    const L=raw.getChannelData(0),R=raw.numberOfChannels>1?raw.getChannelData(1):L;
    const y=await vocDefizzLR(L,R,raw.sampleRate);
    const b=bufFromLR(y.L,y.R,raw.sampleRate);
    state._fz.set(c.buf,b);c.peaks=peaksOf(b);
  }
  function refreshDefizzAll(){return Promise.all(state.tracks.map(tr=>refreshDefizz(tr).catch(()=>{}))).then(()=>refreshBkPercAll()).then(()=>{try{applyLiveMix()}catch(e){}})}
  function setDefizz(on){
    on=!!on;state.defizz=on;
    try{localStorage.setItem('ssd-defizz',on?'1':'0')}catch(e){}
    if(!on&&state._fz)state._fz.clear();
    refreshDefizzAll().then(()=>{try{applyLiveMix();renderTracks();renderMixer()}catch(e){}});
    return on;
  }
  /** After htdemucs, split the vocal stem into lead + chorus in the browser.
   *  The python model bs_roformer_karaoke_frazer_becruily (audio-separator, ~9 min, ~2.5 GB) cannot run on this page.
   *  UVR-MDX-NET KARA 2 is the karaoke model that does: network output is backing, lead = vocal − 1.065×backing.
   *  If that split fails, the combined vocal lane stays. */
  function queueKaraoke(){
    if(state.tracks.some(t=>t.stem==='lead'||t.stem==='backing'))return false;
    const i=state.tracks.findIndex(t=>t.type==='audio'&&t.stem==='vocals'&&!t.fineOf&&t.clips&&t.clips.length);
    if(i<0)return false;
    fineSplit(i,{auto:1}).then(ok=>{if(!ok)ui.toast?.('แยกนำ/คอรัสไม่ได้ — ใช้เลนร้องรวมเหมือนเดิม')});
    return true;
  }

  /* ---------- แยกละเอียด: DrumSep v2 (กลอง) · UVR KARA 2 (ร้อง) ---------- */
  const FINE={
    drums:{
      kind:'drums',bytes:168050967,
      url:'https://huggingface.co/Acapellas/drumsep-v2-onnx/resolve/main/drumsep_v2_w10_f16w.onnx',
      title:'แยกกลองเป็น กระเดื่อง / สแนร์ / ทอม / ฉาบ?',
      note:'ฉาบ รวมไฮแฮต แครช และไรด์',
      fold:'kick',
      parts:[
        {key:'kick',name:'กระเดื่อง',color:'#e08a2a'},
        {key:'snare',name:'สแนร์',color:'#f0c36a'},
        {key:'toms',name:'ทอม',color:'#c97b5a'},
        {key:'cymbals',name:'ฉาบ',color:'#d4c35a',tip:'ฉาบ รวมไฮแฮต แครช และไรด์'}
      ]
    },
    vocals:{
      kind:'vocals',bytes:52786726,
      url:'https://huggingface.co/TheDailyOWO/splitwave-models/resolve/main/mdx_kara_2.onnx',
      title:'แยกเสียงร้องเป็น นำ / คอรัส?',
      note:'คุณภาพขึ้นกับเพลง',
      fold:'backing',
      parts:[
        {key:'lead',name:'นำ',color:'#d67bb8',tip:'คุณภาพขึ้นกับเพลง'},
        {key:'backing',name:'คอรัส',color:'#9b8af0',tip:'คุณภาพขึ้นกับเพลง'}
      ]
    },
    // 1.0.56: AudioSep lead-guitar ONNX (Apache-2.0 weights, MIT code). DSP mid/side is the fallback only.
    guitar:{
      kind:'guitar',bytes:51434099,
      url:'https://cdn.jsdelivr.net/gh/aruiki/stemstudio-audiosep-onnx@main/audiosep-lead-mask.fp16w.onnx',
      sha:'c2970cd4c456288ba2c2ae01c205dda258e30fdbfc24a70586939cf4eefa71fd',
      title:'แยกกีตาร์เป็น ริธึม / โซโล่?',
      note:'ใช้โมเดล AI แยกโซโล่ (คุณภาพขึ้นกับเพลง) · รวมเลนแล้วยังได้ซาวกีตาร์เดิม · ปิดเลนโซโล่ด้วยปุ่ม M',
      fold:'grhythm',
      parts:[
        {key:'grhythm',name:'กีตาร์ริธึม',color:'#c97b5a',tip:'ริธึม / คอร์ด — รวมกับโซโล่แล้วได้กีตาร์เดิม'},
        {key:'glead',name:'กีตาร์โซโล่',color:'#e8a070',tip:'ลีด/โซโล่ — กด M เพื่อปิดโซโล่ เหลือริธึม'}
      ]
    }
  };
  const FINE_CHILD={kick:'drums',snare:'drums',toms:'drums',cymbals:'drums',lead:'vocals',backing:'vocals',grhythm:'guitar',glead:'guitar'};
  function isFineParent(tr){return !!(tr&&FINE[tr.stem]&&!tr.fineOf&&!state.tracks.some(x=>x.fineOf===tr.stem))}
  function foldResidual(parent,parts,foldKey){
    const n=parent.L.length,sL=new Float32Array(n),sR=new Float32Array(n);
    for(const p of parts){const L=p.L,R=p.R||L;for(let i=0;i<n;i++){sL[i]+=L[i]||0;sR[i]+=(R[i]||0)}}
    const t=parts.find(p=>p.key===foldKey)||parts[0];
    const TL=t.L,TR=t.R||t.L,PL=parent.L,PR=parent.R||parent.L;
    for(let i=0;i<n;i++){TL[i]+=PL[i]-sL[i];TR[i]+=PR[i]-sR[i]}
  }
  async function modelCached(url){if(!url)return true;try{const c=await caches.open('bp-ai-models-v4');return !!(await c.match(url))}catch(e){return false}}
  // 1.0.36 (t319u): one fine-split at a time (saves memory). Second click is queued;
  // each parent row shows its own status; the global #sAi line is labeled and never mixes two %.
  const fineState=Object.create(null); // stem -> {phase,line,row}
  const fineQueue=[];
  let fineRunning=false;
  function fineLabel(kind){return kind==='vocals'?'ร้อง':kind==='guitar'?'กีตาร์':'กลอง'}
  function paintFineStatus(){
    const kinds=['drums','vocals','guitar'];
    const run=kinds.map(k=>fineState[k]).find(s=>s&&s.phase==='run');
    const q=kinds.filter(k=>fineState[k]&&fineState[k].phase==='queued').map(fineLabel);
    let line=run&&run.line||'';
    if(q.length)line=(line?line+' · ':'⏳ ')+q.join(' และ ')+'รอคิว';
    if(!line){const last=[...kinds].reverse().map(k=>fineState[k]).find(s=>s&&(s.phase==='done'||s.phase==='err'));if(last)line=last.line||''}
    if(line)ui.onFineProg?.(line); // never blank #sAi (6-stem / other status lives there too)
    const box=$('trackHeads');if(!box)return;
    box.querySelectorAll('.thead[data-stem]').forEach(el=>{
      const st=fineState[el.dataset.stem],btn=el.querySelector('.tb.fine');
      let slot=el.querySelector('.fine-prog');
      if(!st||st.phase==='done'||st.phase==='err'){if(slot)slot.remove();if(btn)btn.hidden=false;return}
      if(!slot){slot=document.createElement('span');slot.className='fine-prog';if(btn){btn.hidden=true;btn.after(slot)}else el.querySelector('.tn')?.appendChild(slot)}
      else if(btn)btn.hidden=true;
      slot.textContent=st.phase==='queued'?'รอคิว':(st.row||'กำลังแยก…');
      slot.title=st.line||'';
    });
  }
  function setFineStatus(stem,phase,line,row){fineState[stem]={phase,line,row:row||''};if((phase==='done'||phase==='err')&&fineWait[stem]){const w=fineWait[stem];delete fineWait[stem];w.forEach(f=>{try{f(phase==='done')}catch(e){}})}try{paintFineStatus()}catch(e){console.warn('paintFine',e)}}
  // Data 1.0.53 (MUS-14): fineSplit(i,{quiet}) skips the confirm (one-tap ✂ โซโล่) and resolves when the split is done/failed
  const fineWait=Object.create(null);
  function fineDone(stem){return new Promise(ok=>{(fineWait[stem]=fineWait[stem]||[]).push(ok)})}
  async function fineSplit(trackIdx,opt){
    const tr=state.tracks[trackIdx];if(!isFineParent(tr))return false;
    if(fineState[tr.stem]&&(fineState[tr.stem].phase==='queued'||fineState[tr.stem].phase==='run'))return;
    const spec=FINE[tr.stem],clip=tr.clips&&tr.clips[0],buf=clip&&state.buffers.get(clip.buf);
    if(!buf){ui.toast?.('ไม่มีเสียงในเลนนี้');return}
    const sec=buf.duration||clip.dur||0,phone=!!(ui.isPhone&&ui.isPhone()),cached=await modelCached(spec.url);
    const lo=Math.max(1,Math.round(sec/120)||1),hi=Math.max(lo+1,Math.round(sec/40)||2);
    const lines=spec.dsp?[spec.title,
      'แยกเบาในเครื่องนี้ · ไม่โหลดโมเดลใหญ่ · เพลง ~'+Math.round(sec)+' วินาที (เร็ว)',
      spec.note,
      'รวมเลนริธึม+โซโล่แล้วยังได้ซาวกีตาร์เดิม · ปิดโซโล่ด้วยปุ่ม M']:
      [spec.title,
      cached?('โมเดลพร้อมแล้ว · แยกในเครื่องนี้ เพลง ~'+Math.round(sec)+' วินาที ประมาณ '+lo+'–'+hi+' นาที (ขึ้นกับเครื่อง)'):('ครั้งแรกจะโหลดโมเดล '+(spec.bytes/1e6|0)+' MB จาก Hugging Face แล้วแยกในเครื่อง · ประมาณ '+lo+'–'+hi+' นาที (ขึ้นกับเครื่อง)'),
      spec.note+(spec.kind==='vocals'?'':''),
      phone?'บนมือถืออาจช้าหรือหน่วยความจำไม่พอ — แนะนำใช้คอมพิวเตอร์':'โมเดล MIT ทำงานในเบราว์เซอร์ เสียงไม่ออกเครื่อง'];
    if(!(opt&&(opt.auto||(opt.quiet&&(spec.dsp||cached))))&&!confirm(lines.join('\n\n')))return false;
    if(state.playing)stopPlay();
    const sr=buf.sampleRate||44100;
    const pL=Float32Array.from(buf.getChannelData(0));
    const pR=buf.numberOfChannels>1?Float32Array.from(buf.getChannelData(1)):pL.slice();
    fineQueue.push({
      stem:tr.stem,id:tr.id,spec,clip,buf,sr,clean:spec.kind==='vocals'&&!!(ui.cleanKara&&ui.cleanKara()), // 1.0.90 🎤+
      parent:{L:pL.slice(),R:pR.slice()},wL:pL.slice(),wR:pR.slice(),
      start:clip.start||0,mute:!!tr.mute,vol:tr.vol||100,
      parentScale:clip.mixScale!=null?+clip.mixScale:1,
      geo:tr.clips.filter(c=>c.buf===clip.buf).map(c=>({start:+c.start||0,offset:+c.offset||0,dur:+c.dur||0,gain:c.gain||1,ed:c.ed?1:undefined}))
    });
    setFineStatus(tr.stem,'queued','⏳ '+fineLabel(tr.stem)+'รอคิว','รอคิว');
    const p=fineDone(tr.stem);pumpFineQueue();
    return await p;
  }
  async function pumpFineQueue(){
    if(fineRunning)return;
    const job=fineQueue.shift();if(!job)return;
    fineRunning=true;
    try{await runFineJob(job)}
    finally{fineRunning=false;pumpFineQueue()}
  }
  async function runFineJob(job){
    const {spec,clip,buf,sr,parent,wL,wR,start,mute,vol,parentScale,geo}=job; // job.clean = 🎤+
    const lab=fineLabel(job.stem);
    const tr=state.tracks.find(t=>t.id===job.id);
    if(!tr||!isFineParent(tr)){setFineStatus(job.stem,'err','❌ แยก'+lab+'ไม่สำเร็จ — ไม่มีเลนนี้','');return}
    const prog=(line,row)=>setFineStatus(job.stem,'run',line,row);
    prog('⏳ แยก'+lab+'…','กำลังแยก…');
    const w=new Worker('stems-fine-worker.js?v=1.0.90');
    let stems;
    try{
      stems=await new Promise((ok,no)=>{
        const got=[];
        w.onmessage=({data:m})=>{
          if(m.t==='dl')prog('⏳ โหลดโมเดลแยก'+lab+' '+(m.p*100|0)+'%','โหลด '+(m.p*100|0)+'%');
          else if(m.t==='ready'||m.t==='sepStart')prog('⏳ กำลังแยก'+lab+'…','กำลังแยก…');
          else if(m.t==='prog')prog('⏳ แยก'+lab+' '+(m.p*100|0)+'%','แยก '+(m.p*100|0)+'%');
          else if(m.t==='log')try{console.warn(m.m)}catch(e){}
          else if(m.t==='stem')got[m.i]={key:m.name,L:m.L,R:m.R};
          else if(m.t==='err'){try{w.terminate()}catch(e){};no(new Error(m.m))}
          else if(m.t==='done'){
            // 1.0.52: guitar (and any job) may ship all stems inside done — prefer that over multi stem posts
            if(Array.isArray(m.stems)){
              for(const s of m.stems){
                if(!s)continue;
                const i=s.i!=null?s.i:got.length;
                got[i]={key:s.name||s.key,L:s.L,R:s.R};
              }
            }
            try{w.terminate()}catch(e){};ok(got);
          }
        };
        w.onerror=e=>{try{w.terminate()}catch(err){};no(e.error||e)};
        const useGpu=!!(ui.gpuF16&&ui.gpuF16());
        w.postMessage({kind:spec.kind,L:wL,R:wR,sr,opt:{wasmOnly:!useGpu,eps:useGpu?['webgpu','wasm']:['wasm'],clean:job.clean?1:0}},[wL.buffer,wR.buffer]);
      });
    }catch(e){setFineStatus(job.stem,'err','❌ แยก'+lab+'ไม่สำเร็จ: '+(e.message||e),'');ui.toast?.('❌ แยกละเอียดไม่สำเร็จ: '+(e.message||e));return}
    const gotN=stems?stems.filter(s=>s&&s.L).length:0;
    if(!stems||gotN!==spec.parts.length){setFineStatus(job.stem,'err','❌ แยก'+lab+'ไม่ครบสเต็ม ('+gotN+'/'+spec.parts.length+')','');ui.toast?.('แยกไม่ครบสเต็ม');return}
    const parts=spec.parts.map(meta=>{
      const g=stems.find(x=>x&&x.key===meta.key);if(!g)throw new Error('missing '+meta.key);
      return{key:meta.key,L:g.L,R:g.R};
    });
    if(!job.clean)foldResidual(parent,parts,spec.fold); // 🎤+: lead+backing = cleaned vocal; the removed percussive bleed is deliberately not folded back
    mark();
    const now=state.tracks.find(t=>t.id===job.id);if(!now){setFineStatus(job.stem,'err','❌ แยก'+lab+'ไม่สำเร็จ — ไม่มีเลนนี้','');return}
    const idx=state.tracks.indexOf(now);
    state.tracks.splice(idx,1);
    for(let i=0;i<parts.length;i++){
      const p=parts[i],meta=spec.parts[i];
      const t={id:uid(),type:'audio',name:meta.name,color:meta.color||now.color,
        mute,solo:false,vol,pan:now.pan||0,eq:{lo:0,mid:0,hi:0},rev:0,waveZoom:now.waveZoom||1,clips:[],notes:[],
        stem:meta.key,fineOf:spec.kind,fineTip:meta.tip||spec.note||''};
      state.tracks.splice(idx+i,0,t);
      const b=bufFromLR(p.L,p.R,sr);const id=putBuf(b);
      const pk=peaksOf(b),edited=geo&&(geo.length>1||geo.some(g=>g.ed||g.offset>0));
      if(edited)for(const g of geo)t.clips.push({id:uid(),buf:id,start:g.start,offset:g.offset,dur:g.dur,gain:g.gain,peaks:pk,name:meta.key,mixScale:parentScale,ed:1}); // 1.0.77
      else t.clips.push({id:uid(),buf:id,start,offset:0,dur:b.duration,gain:1,peaks:pk,name:meta.key,mixScale:parentScale});
      try{await refreshDefizz(t)}catch(e){}
    }
    state.sel.track=idx;state.dirty=true;
    const names=spec.parts.map(p=>p.name).join(' / ');
    // Resolve waiters before renderAll so one-tap 🎹/📢 can finish even if painting is slow or throws
    setFineStatus(job.stem,'done','✅ แยก'+lab+'แล้ว — '+names,'');
    ui.toast?.('แยกละเอียดแล้ว · '+names);
    setTimeout(()=>{try{renderAll()}catch(e){console.warn('render after fine',e)}},0);
    // 1.0.105: a fresh นำ/คอรัส split also gets its claps taken out of the คอรัส lane (its own lane; the choir lane starts muted)
    if(spec.kind==='vocals'&&!job.clean&&bkPercOn()&&!state.keep){try{const bi=state.tracks.findIndex(t=>t.stem==='backing');if(bi>=0)await splitClaps(bi,{auto:1})}catch(e){console.warn('auto claps',e)}}
  }

  /* ---------- FX graph helpers ---------- */
  function makeTrackChain(tr){
    const a=ac();
    const g=a.createGain();g.gain.value=tr.vol/100;
    const p=a.createStereoPanner();p.pan.value=tr.pan||0;
    // EQ defaults flat (0 dB) — never boost unless user moves the fader
    const lo=a.createBiquadFilter();lo.type='lowshelf';lo.frequency.value=180;lo.gain.value=tr.eq.lo||0;
    const mid=a.createBiquadFilter();mid.type='peaking';mid.frequency.value=1200;mid.Q.value=0.8;mid.gain.value=tr.eq.mid||0;
    const hi=a.createBiquadFilter();hi.type='highshelf';hi.frequency.value=6000;hi.gain.value=tr.eq.hi||0;
    const dry=a.createGain();
    const wet=a.createGain();
    const revAmt=Math.max(0,Math.min(1,tr.rev||0));
    dry.gain.value=1-revAmt*0.7;wet.gain.value=revAmt*0.7;
    const nodes=[g,p,lo,mid,hi,dry,wet];
    g.connect(lo);lo.connect(mid);mid.connect(hi);hi.connect(p);p.connect(dry);
    let conv=null;
    // Only build convolver when reverb is actually on (saves CPU on long songs)
    if(revAmt>0.001){
      conv=a.createConvolver();
      if(!state._imp){const len=a.sampleRate*1.2,imp=a.createBuffer(2,len,a.sampleRate);for(let c=0;c<2;c++){const d=imp.getChannelData(c);for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/len,2.8)}state._imp=imp}
      conv.buffer=state._imp;p.connect(wet);wet.connect(conv);nodes.push(conv);
    }
    return {input:g,dry,conv,lo,mid,hi,wet,nodes};
  }

  /* 1.0.59: monitor bus — sum → pre-fader meter → master gain (0–200%) → limiter → soft clip → speakers.
     Pre-fader meter so the silence watchdog still sees the mix when the listener turns Master down.
     Export / ทำดาต้า does not pass through this bus (heardGain is unchanged). */
  const MASTER_MAX=200;
  const MASTER_LIM={threshold:-1,knee:0,ratio:20,attack:0.003,release:0.15};
  let _clipCurve=null;
  function masterLin(v){
    v=v!=null?v:(state.masterVol!=null?state.masterVol:100);
    return clamp(+v||0,0,MASTER_MAX)/100;
  }
  function clipCurve(){
    if(_clipCurve)return _clipCurve;
    const n=2048,c=new Float32Array(n);
    for(let i=0;i<n;i++){
      const x=i/(n-1)*2-1,a=Math.abs(x);
      const KNEE=0.85,CEIL=0.96;
      c[i]=a<=KNEE?x:(x<0?-1:1)*(KNEE+(CEIL-KNEE)*Math.tanh((a-KNEE)/(1-KNEE)));
    }
    return _clipCurve=c;
  }
  function makeLimiter(ctx){
    const lim=ctx.createDynamicsCompressor();
    lim.threshold.value=MASTER_LIM.threshold;lim.knee.value=MASTER_LIM.knee;lim.ratio.value=MASTER_LIM.ratio;
    lim.attack.value=MASTER_LIM.attack;lim.release.value=MASTER_LIM.release;
    return lim;
  }
  function makeShaper(ctx){const s=ctx.createWaveShaper();s.curve=clipCurve();s.oversample='2x';return s}
  function ensureOutBus(){
    const a=ac();
    if(state._bus&&state._masterGain)return state._bus;
    const sum=a.createGain();sum.gain.value=1;
    const meter=a.createAnalyser();meter.fftSize=2048;meter.smoothingTimeConstant=0.2;
    const mg=a.createGain();mg.gain.value=masterLin();
    const lim=makeLimiter(a),sh=makeShaper(a),post=a.createGain();post.gain.value=1;
    sum.connect(meter);meter.connect(mg);mg.connect(lim);lim.connect(sh);sh.connect(post);post.connect(a.destination);
    state._bus=sum;state._masterGain=mg;state._limiter=lim;state._clip=sh;state._master=post;
    state._meter=meter;state._meterTd=new Uint8Array(meter.fftSize);
    return sum;
  }
  /** Route a node in ANY AudioContext through the same monitor law (guide preview uses its own context). */
  function monitor(ctx,src){
    const g=ctx.createGain();g.gain.value=masterLin();
    const lim=makeLimiter(ctx),sh=makeShaper(ctx);
    src.connect(g);g.connect(lim);lim.connect(sh);sh.connect(ctx.destination);
    return g;
  }
  function paintMasterVol(){
    const v=state.masterVol!=null?state.masterVol:100;
    const el=$('masterVol'),out=$('masterVolV');
    if(el&&document.activeElement!==el)el.value=String(v);
    if(out)out.textContent=v+'%';
  }
  function setMasterVol(v){
    v=Math.round(clamp(+v||0,0,MASTER_MAX));
    state.masterVol=v;
    const g=state._masterGain;
    if(g){
      try{
        const t=ac().currentTime,lin=v/100;
        g.gain.cancelScheduledValues(t);
        if(lin<=0)g.gain.setValueAtTime(0,t);
        else g.gain.setTargetAtTime(lin,t,0.015);
      }catch(e){try{g.gain.value=v/100}catch(_){}}
    }
    try{localStorage.setItem('ssd-master',String(v))}catch(e){}
    paintMasterVol();
    return v;
  }
  function loadMasterVol(){
    let v=100;
    try{
      const raw=localStorage.getItem('ssd-master');
      if(raw!=null&&raw!==''){const n=+raw;if(isFinite(n))v=n}
    }catch(e){}
    state.masterVol=Math.round(clamp(v,0,MASTER_MAX));
    paintMasterVol();
  }
  /** Plain copy of per-track mixer state. Taken before the recipe rewrites faders on load. */
  function mixerRows(tracks){
    return (tracks||[]).map(t=>({
      id:t.id,stem:t.stem||'',fineOf:t.fineOf||'',type:t.type||'audio',
      vol:t.vol!=null&&t.vol!==''?+t.vol:100,
      mute:!!t.mute,solo:!!t.solo,pan:+t.pan||0,
      eq:{lo:+(t.eq&&t.eq.lo)||0,mid:+(t.eq&&t.eq.mid)||0,hi:+(t.eq&&t.eq.hi)||0},
      eq13:t.eq13||'',
      rev:+t.rev||0,
      cut:t.cut?{lo:+t.cut.lo||0,mid:+t.cut.mid||0,hi:+t.cut.hi||0}:null
    }));
  }
  function applyMixerRows(rows){
    if(!rows||!rows.length)return;
    for(const s of rows){
      let t=state.tracks.find(x=>x.id&&s.id&&x.id===s.id);
      if(!t)t=state.tracks.find(x=>(x.stem||'')===(s.stem||'')&&(x.fineOf||'')===(s.fineOf||'')&&(x.type||'audio')===(s.type||'audio'));
      if(!t)continue;
      if(s.vol!=null)t.vol=+s.vol;
      // 1.0.64: the bell owns นอม mute. A saved lane (often a rebuilt click, or a mute that
      // slid here when นำ/คอรัส was inserted) must not turn the click off by itself.
      if(t.stem!=='click')t.mute=!!s.mute;
      else t.mute=!state.metro;
      t.solo=!!s.solo;
      if(s.pan!=null)t.pan=+s.pan||0;
      if(s.eq)t.eq={lo:+s.eq.lo||0,mid:+s.eq.mid||0,hi:+s.eq.hi||0};
      if(s.eq13)t.eq13=s.eq13;
      if(s.rev!=null)t.rev=+s.rev||0;
      if(s.cut&&(s.cut.lo||s.cut.mid||s.cut.hi))t.cut={lo:+s.cut.lo||0,mid:+s.cut.mid||0,hi:+s.cut.hi||0};
    }
    const ck=rows.find(s=>s.stem==='click'&&!s.fineOf);
    if(ck&&ck.vol!=null){
      state.nomVol=+ck.vol;
      try{localStorage.setItem('ssd-nomvol',String(ck.vol))}catch(e){}
      const nv=$('nomVol');if(nv)nv.value=String(Math.round(+ck.vol));
      const live=state.tracks.find(t=>t.stem==='click');
      if(live){live.vol=+ck.vol;live.mute=!state.metro}
    }
    applyLiveMix();renderTracks();renderMixer();
  }

  function stopPlay(){
    cancelAnimationFrame(state._raf);
    if(state._watch){clearInterval(state._watch);state._watch=null}
    if(state.playing)state.offset=clamp(playheadT(),0,dur());
    state._scrubUI=null;
    if(state._pull){state._pull.alive=false;state._pull=null}
    for(const n of state.nodes){try{n.onended=null;n.onaudioprocess=null;n.stop?.()}catch(e){}try{n.disconnect?.()}catch(e){}}
    for(const x of state.fx){try{x.nodes.forEach(n=>n.disconnect())}catch(e){}}
    // 1.0.59: leave the master bus connected (gain + limiter). Only the voices stop.
    state.nodes=[];state.fx=[];state.live=null;state.playing=false;state.playOnly=null;
    state._midi=null;state._metroJob=null;state._sched=null;
    state._silentMs=0;
    ui.onTransport?.(state);
    // Recipe/BPM changes while playing were deferred — apply now
    if(state._guidesDirty){
      state._guidesDirty=false;
      try{
        const ci=preCi();
        const feel=(typeof document!=='undefined'&&document.getElementById('rFeel')?.value)||'normal';
        const flourish=!!(typeof document!=='undefined'&&document.getElementById('rFlourish')?.checked);
        syncGuideTracks({bpm:state.bpm,t0:state.t0||0,ci,feel,flourish,metroOn:!!state.metro,preview:true});
      }catch(e){}
    }
  }
  // 1.0.50: นอม/นับเข้า = guide — Solo on a music lane must NOT silence them (DAW click stays on).
  /* 1.0.67: the three 📣 voice lanes (stem 'say-hook' / 'say-verse' / 'say-solo') behave like the นับเข้า lane:
     mute + level only, not part of the song, not subtracted from the mix, never counted as music. */
  function isSayStem(s){return typeof s==='string'&&s.startsWith('say-')}
  function isAuxStem(s){return s==='click'||s==='countin'||s==='mix'||isSayStem(s)}
  function isGuideStem(s){return s==='click'||s==='countin'||isSayStem(s)}
  function mxKindFrom(s,n){return isSayStem(s)?'click':mxKindFrom0(s,n)}
  function musicSoloOn(){return state.tracks.some(t=>t.solo&&t.type==='audio'&&!isGuideStem(t.stem))}
  // Live mute/solo/vol — pull mixer reads tr.mute/vol/solo each quantum (no GainNode lag).
  function applyLiveMix(){
    scheduleHeard();
    if(state.playing&&state._pull&&state._pull.rewind)state._pull.rewind(); // 1.0.38: hear the change now, not after the look-ahead
    // MIDI chains still use muteG if present
    if(!state.playing||!state.live)return;
    const a=ac(),t=a.currentTime;
    const anySolo=musicSoloOn();
    for(const tr of state.tracks){
      const L=state.live.get(tr.id);if(!L||!L.muteG)continue;
      const silent=isGuideStem(tr.stem)?!!tr.mute:(tr.mute||(anySolo&&!tr.solo));
      const vol=Math.max(0,(tr.vol||0)/100);
      try{
        L.volG.gain.cancelScheduledValues(t);
        L.volG.gain.setValueAtTime(1,t);
        L.muteG.gain.cancelScheduledValues(t);
        L.muteG.gain.setValueAtTime(silent?0:vol,t);
      }catch(e){}
    }
  }

  // Playback (Data): never use AudioBufferSourceNode for long clips (Chromium ~60–90s death).
  // 1.0.19 used ScriptProcessor(…,0,2) — Chrome often STOPS calling onaudioprocess after a few
  // seconds when inputCount=0 (user saw music die ~0:07 while playhead kept walking).
  // Fix: one mixer SP with ConstantSource keepalive (inputCount≥1) + playhead driven by
  // the mixer’s frame count (not ctx.currentTime alone).
  const RESEED_EVERY=120;
  function clipAbsDur(clip,buf){
    if(!buf)return Math.max(0.001,clip.dur||0);
    // Data 1.0.77: an edited clip (split / trim / section edit) keeps its length — growing it back to the buffer end
    // replayed the cut part ("ghost"). Only an untouched whole-file clip is kept at the full buffer length (≤1.0.76 rule).
    const rest=Math.max(0.001,buf.duration-(clip.offset||0));
    if(clip.ed||+clip.offset>0)return Math.max(0.001,Math.min(+clip.dur||0,rest));
    const d=Math.max(clip.dur||0,rest);
    if((clip.dur||0)<buf.duration-0.05)clip.dur=rest;
    return Math.max(0.001,d);
  }
  function expectedRmsAt(playT){
    // Mix-minus bed: expect energy from original mix (stems may be quiet mid-song)
    if(state.mixBuf){
      const sg=bedSegs().find(x=>playT>=x.start&&playT<x.start+x.dur);
      const local=sg?sg.offset+(playT-sg.start):-1;
      if(local>=0&&local<state.mixBuf.duration){
        const ch=state.mixBuf.getChannelData(0),sr=state.mixBuf.sampleRate;
        const i0=Math.floor(local*sr);
        if(i0>=0&&i0<ch.length){
          let s=0,cnt=0,n=Math.min(ch.length,i0+2048);
          for(let i=i0;i<n;i+=8){const v=ch[i];s+=v*v;cnt++}
          if(cnt)return Math.sqrt(s/cnt);
        }
      }
    }
    let best=0;
    for(const tr of state.tracks){
      if(tr.type!=='audio'||tr.mute||tr.stem==='mix')continue;
      for(const c of tr.clips){
        const buf=state.buffers.get(c.buf);if(!buf)continue;
        const local=playT-c.start;
        if(local<0||local>=(c.dur||buf.duration))continue;
        const off=(c.offset||0)+local;
        const sr=buf.sampleRate, i0=Math.floor(off*sr);
        if(i0<0||i0>=buf.length)continue;
        const ch=buf.getChannelData(0);const n=Math.min(ch.length,i0+2048);
        let s=0,cnt=0;for(let i=i0;i<n;i+=8){const v=ch[i];s+=v*v;cnt++}
        if(cnt)best=Math.max(best,Math.sqrt(s/cnt));
      }
    }
    return best;
  }
  function playheadT(){
    // While user drags the red line, freeze displayed/seek time to the scrub target
    if(state._scrubUI!=null)return state._scrubUI;
    if(state.playing&&state._pull&&state._pull.alive){
      if(state._pull.playedT)return state._pull.playedT(); // 1.0.38 worklet: what is audible now, not what is mixed ahead
      return state._pull.from+((state._pull.frame-state._pull.f0)/ac().sampleRate);
    }
    if(state.playing)return ac().currentTime-state.playT0+state.offset;
    return state.offset;
  }
  // Sample helper for pull mixer
  /* ---------- 1.0.35: clean mute (t317u) — "what you hear" render from the original mix by soft spectral masks ---------- */
  function musicTracks(){return state.tracks.filter(t=>t.type==='audio'&&t.stem&&!isAuxStem(t.stem)&&t.clips.length).concat(ghostTracks())}
  /** plain audio lanes the user added (วางคลิป / imported file) — not part of the original mix */
  function extraAudioTracks(){return state.tracks.filter(t=>t.type==='audio'&&!t.stem&&t.clips&&t.clips.length)}
  /** 1.0.38 (t326u): an AI lane deleted with ✕ is still inside the original mix that every bed starts from — it used to
   *  keep playing at full level and could never be muted again (M on every lane left it on). Its stem is kept as a
   *  hidden, permanently silent lane ("ghost") so preview, ทำดาต้า and mixdown subtract it. Undo brings the lane back. */
  function ghostTracks(){return (state.ghosts||[]).filter(g=>g&&g.clips&&g.clips.length&&!state.tracks.some(t=>t.id===g.id)&&g.clips.every(c=>state.buffers.has(c.buf)))}
  /* ---------- Data 1.0.77: arrangement (section editing + ghost-free clip edits) ----------
   * 'bed' = every music lane (incl. ghosts) has the same arrangement → the original mix (and the clean render) play through
   *         the same segments, so mix + Σ(g−1)·stem stays exact (a plain untouched song = one segment = ≤1.0.76).
   * 'sum' = any lane edited on its own (ผ่าคลิป + move, trim, cut/paste, delete) → the mix can't follow, so preview AND
   *         export sum the edited stems (no ghost of the old position). 'none' = no original mix (legacy sum). */
  function xfH(){return xfNorm(state.xfMs)/2000}
  function bufDurOf(c){const b=state.buffers.get(c.buf);return b?b.duration:(+c.offset||0)+(+c.dur||0)}
  function arrState(){
    const mt=musicTracks(),u=uniformLanes(mt);
    return{mode:!state.mixBuf?'none':(u.uniform?'bed':'sum'),segs:u.segs,plain:isPlainSegs(u.segs)};
  }
  /** bed segments with fades (mix time ↔ timeline); [] unless mode 'bed' */
  function bedSegs(){
    const mb=state.mixBuf;if(!mb)return[];const a=arrState();if(a.mode!=='bed'||!a.segs.length)return[];
    const segs=a.segs.map(x=>{const q={...x,buf:'__mix'};if(q.offset+q.dur>=mb.duration-END_EPS*2&&q.offset+q.dur<=mb.duration+END_EPS*2)q.dur=Math.max(0.001,mb.duration-q.offset);return q});
    const f=edgeFades(segs,xfH(),()=>mb.duration);
    return segs.map(x=>({start:x.start,offset:x.offset,dur:x.dur,...(f.get(x)||{hi:0,ho:0})}));
  }
  function laneFades(tr){return edgeFades(tr.clips||[],xfH(),bufDurOf)}
  function arrSig(){return JSON.stringify(state.markers||[])+'|'+musicTracks().map(t=>JSON.stringify(normSegs(t.clips))).join(';')}
  function srcAtT(t){const bs=bedSegs();const x=bs.find(q=>t>=q.start&&t<q.start+q.dur);return x?x.offset+(t-x.start):0}
  /** all stems line up 1:1 with the mix (fresh AI split / restored project / same section edits on every lane) → mask render */
  function canUnmix(){
    const mb=state.mixBuf;if(!mb)return false;const mt=musicTracks();if(!mt.length)return false;
    if(arrState().mode!=='bed')return false;
    return mt.every(t=>{const c0=t.clips[0],sc=c0.mixScale!=null?+c0.mixScale:1;
      if(!t.clips.every(c=>c.buf===c0.buf&&(c.mixScale!=null?+c.mixScale:1)===sc))return false;
      const b=state.buffers.get(c0.buf);return b&&b.sampleRate===mb.sampleRate&&Math.abs(b.length-mb.length)<=2});
  }
  const eqKey=e=>eqFlat(e)?'':[+e.lo||0,+e.mid||0,+e.hi||0].join(',');
  /** 1.0.38 ✂ ตัดแรงสุด: one switch — every muted lane (incl. fine sub-lanes) gets the full 24 dB extra cut; the lanes' own
   *  cut values stay untouched underneath (switch off = back to them). Lanes that are heard are never affected. */
  const MAXCUT={lo:24,mid:24,hi:24};
  function cutOf(t){return state.maxCut&&heardGain(t,t.clips[0])<0.25?MAXCUT:t.cut}
  function setMaxCut(on){state.maxCut=!!on;state.dirty=true;applyLiveMix();renderTracks();return state.maxCut}
  /** 1.0.46: 🧹 สะอาด — stronger residual mask + post spectral gate (independent of ✂max) */
  function setDeepClean(on){
    state.deepClean=!!on;
    if(state.deepClean)Object.assign(UNMIX,UNMIX_CLEAN);
    else Object.assign(UNMIX,UNMIX_DEFAULT);
    state._heard=null;state.dirty=true;applyLiveMix();renderTracks();scheduleHeard();return state.deepClean}
  /** 1.0.104: the karaoke split puts the choir AND the song's handclaps in the "backing" lane. When the music side is built from the original with lanes taken out
   *  (needsHeard), the lane's sustained harmonies would stay in the music as ghost vocals. So the lane is split once (hpssSplit): its percussive part stays heard,
   *  the sustained part is treated as a muted lane (taken out of the bed). Off in 🎹 เก็บคีย์ (that mode keeps the chorus on purpose) and when the lane is muted.
   *  Opt out: localStorage 'bp-data-bkperc' = '0'. */
  function bkPercOn(){try{return localStorage.getItem('bp-data-bkperc')!=='0'}catch(e){return true}}
  async function bkSplitOf(b){
    if(!state._bkS)state._bkS=new Map();
    if(state._bkS.has(b))return state._bkS.get(b);
    let res=null;
    try{
      const chs=[Float32Array.from(b.getChannelData(0))];if(b.numberOfChannels>1)chs.push(Float32Array.from(b.getChannelData(1)));
      const r=await hpssSplit(chs,b.sampleRate);
      if(r&&r.perc&&r.perc.length===chs.length){res={p:r.perc,h:r.perc.map((p,c)=>{const o=chs[c],h=new Float32Array(o.length);for(let i=0;i<o.length;i++)h[i]=o[i]-p[i];return h})}}
    }catch(e){res=null}
    state._bkS.set(b,res);return res}
  function heardKey(){
    const mt=musicTracks();return mt.map(t=>t.id+':'+heardGain(t,t.clips[0]).toFixed(3)+':'+(t.clips[0].mixScale!=null?(+t.clips[0].mixScale).toFixed(4):'1')+':'+t.clips[0].buf+':'+eqKey(t.eq)+':'+eqKey(cutOf(t))).join('|')+'#'+(state.mixBuf?state.mixBuf.length:0)+'#'+[UNMIX.GAMMA,UNMIX.FLOOR,UNMIX.TF,UNMIX.FF,UNMIX.RESID,UNMIX.SOFT,UNMIX.SOFT_FLOOR,UNMIX.SOFT_EXP,state.deepClean?1:0,state.keep?1:0,bkPercOn()?1:0].join('/');
  }
  /** the clean render is needed when a lane is muted / below 25 % (extra cleaning) or an audible lane has EQ (1.0.37);
   *  otherwise mix + (g−1)·stem is exact */
  /** 1.0.43: 🧹 สะอาด always runs the heard pipeline (even with every lane open) so denoiseBed can scrub hiss */
  /** 1.0.57 🎹: hidden chorus EQ + sidechain dip on keys/other (not the mixer faders) */
  const KEEP_CLARITY={liftDb:3,mud:-2,pres:3.5,air:2.2,dipDb:2.5};
  function keepClarityEq(eq){return {lo:+(eq&&eq.lo)||0,mid:+(eq&&eq.mid)||0,hi:+(eq&&eq.hi)||0,mud:KEEP_CLARITY.mud,pres:KEEP_CLARITY.pres,air:KEEP_CLARITY.air}}
  function needsHeard(){return canUnmix()&&(!!state.deepClean||!!state.keep||musicTracks().some(t=>{const g=heardGain(t,t.clips[0]);return g<0.25-1e-6||(g>0&&!eqFlat(t.eq))}))}
  function heardReady(){const h=state._heard;return needsHeard()&&h&&h.buf&&h.key===heardKey()?h.buf:null}
  /** what the live mixer may crossfade to: the (possibly still rendering) target of the current state */
  function heardLive(){const h=state._heard;return h&&h.T&&h.key===state._wantKey?h:null}
  /** render (or reuse) the clean bed; resolves the finished AudioBuffer (null when not needed / cancelled).
   *  Renders from the playhead first, so playback crossfades into it within a moment (1.0.37). */
  async function ensureHeard(){
    if(!needsHeard())return null;
    const key=heardKey();state._wantKey=key;
    if(state._heard&&state._heard.key===key){if(state._heard.buf)return state._heard.buf;if(state._heard.p)return state._heard.p}
    const mb=state.mixBuf,mt=musicTracks(),n=mb.length;
    const job={key,buf:null,p:null,T:{L:new Float32Array(n),R:new Float32Array(n),ready:new Uint8Array(Math.ceil(n/UNMIX.H)),H:UNMIX.H,n},start:mt[0].clips[0].start||0,sr:mb.sampleRate};
    state._heard=job;
    const from=state.playing?Math.max(0,srcAtT(playheadT())+0.3):0; // a bit ahead of the playhead (source time — 1.0.77 sections)
    job.p=(async()=>{
      ui.onUnmix?.(0);
      const bkS=new Map(); // 1.0.104: backing lane → {p,h}
      if(bkPercOn()&&!state.keep&&!hasClapsLane())for(const t of mt){if(t.stem!=='backing'||!(heardGain(t,t.clips[0])>0))continue;const b0=state.buffers.get(t.clips[0].buf);if(!b0)continue;const s=await bkSplitOf(b0);if(state._heard!==job)return null;if(s)bkS.set(t,s)}
      const stemsIn=[];
      for(const t of mt){const b=state.buffers.get(t.clips[0].buf);let g=heardGain(t,t.clips[0]),eq=t.eq,role=null;
          if(state.keep&&g>0&&t.stem==='backing'){g*=Math.pow(10,KEEP_CLARITY.liftDb/20);eq=keepClarityEq(t.eq);role='chorus'}
          else if(state.keep&&g>0&&(t.stem==='keys'||t.stem==='other'))role='masker';
          const sc=t.clips[0].mixScale!=null?+t.clips[0].mixScale:1,sp=bkS.get(t);
          if(sp){const two=sp.p.length>1;
            stemsIn.push({L:sp.p[0],R:two?sp.p[1]:sp.p[0],g,scale:sc,eq,cut:cutOf(t),role}); // claps stay heard
            stemsIn.push({L:sp.h[0],R:two?sp.h[1]:sp.h[0],g:0,scale:sc,eq:{lo:0,mid:0,hi:0},cut:cutOf(t),role:null}); // sustained choir: taken out like a muted lane
            continue}
          stemsIn.push({L:b.getChannelData(0),R:b.numberOfChannels>1?b.getChannelData(1):b.getChannelData(0),g,scale:sc,eq,cut:cutOf(t),role})}
      const out=await renderHeard({mix:{L:mb.getChannelData(0),R:mb.numberOfChannels>1?mb.getChannelData(1):mb.getChannelData(0)},sr:mb.sampleRate,startSec:from,target:job.T,
        stems:stemsIn,
        onProgress:p=>{if(state._heard===job)ui.onUnmix?.(Math.min(0.85,p*0.85))},cancelled:()=>state._heard!==job});
      if(!out||state._heard!==job){return null}
      let L=out.L,R=out.R;
      if(state.deepClean){
        const d=await denoiseBed(L,R,mb.sampleRate,{strength:0.88,floor:0.05,hfBoost:2.2,
          onProgress:p=>{if(state._heard===job)ui.onUnmix?.(0.85+0.15*p)},cancelled:()=>state._heard!==job});
        if(!d||state._heard!==job)return null;L=d.L;R=d.R;
      }
      const b=ac().createBuffer(2,n,mb.sampleRate);b.copyToChannel(L,0);b.copyToChannel(R,1);
      job.buf=b;ui.onUnmix?.(1);
      return b;
    })();
    return job.p;
  }
  function scheduleHeard(){
    // 1.0.37: no reseed — the live mixer crossfades (≈120 ms) back to mix − stem at once and into the new render as it arrives
    state._wantKey=needsHeard()?heardKey():null;
    clearTimeout(state._heardT);state._heardT=setTimeout(()=>{if(needsHeard())ensureHeard().catch(()=>{});else ui.onUnmix?.(-1)},200)}
  /** 1.0.33: the ONE rule for what is heard (preview, ทำดาต้า, มิกซ์ดาวน์): gain of a music stem, 0 = silent */
  function heardGain(tr,c){
    // Guides ignore music Solo latch — only their own Mute turns them off (1.0.50)
    if(isGuideStem(tr.stem)){if(tr.mute)return 0;return Math.max(0,(tr.vol!=null?+tr.vol:100)/100)*((c&&c.gain)||1)}
    const anySolo=musicSoloOn();
    if(tr.mute||(anySolo&&!tr.solo))return 0;return Math.max(0,(tr.vol!=null?+tr.vol:100)/100)*((c&&c.gain)||1)}
  function sampleJobAt(cl,t){
    const local=t-cl.start,hi=cl.hi||0,ho=cl.ho||0;
    if(local<-hi||local>=cl.dur+ho)return null;
    const idx=(cl.offset+local)*cl.sr;
    const i0=Math.floor(idx);
    if(i0<0||i0>=cl.len)return null;
    const f=idx-i0;
    const s0=cl.L[i0],s1=i0+1<cl.len?cl.L[i0+1]:s0;
    const r0=cl.R[i0],r1=i0+1<cl.len?cl.R[i0+1]:r0;
    if(hi>0||ho>0||local<0||local>=cl.dur){const g=fadeGain(local,cl.dur,hi,ho);return[(s0+(s1-s0)*f)*g,(r0+(r1-r0)*f)*g]} // 1.0.77 join crossfade
    return[(s0+(s1-s0)*f),(r0+(r1-r0)*f)];
  }
  // One mixer — when mixBuf exists (after AI), play like MUSE: full mix − muted stems.
  // Never sum broken demucs lanes (that caused mid-song silence / flat graphs feeling "dead").
  function attachPullMixer(playFrom,masterBus){
    const a=ac();
    const jobs=[];
    const mixMode=!!state.mixBuf;
    const arr=arrState(),bedMode=mixMode&&arr.mode==='bed',bs=bedMode?bedSegs():[]; // 1.0.77: 'sum' after a lane-only edit (no ghost)
    // Bed: original mix (MUSE-style continuous song), through the same segments as every lane
    if(bedMode){
      const buf=state.mixBuf;
      const L=buf.getChannelData(0),R=buf.numberOfChannels>1?buf.getChannelData(1):L;
      for(const sg of bs)jobs.push({
        tr:{mute:false,solo:false,vol:100,pan:0,stem:'__mixbed'},
        L,R,sr:buf.sampleRate,start:sg.start,offset:sg.offset,dur:sg.dur,hi:sg.hi,ho:sg.ho,
        gain:1,len:L.length,guide:false,role:'bed'
      });
    }
    const fz0=new Map();for(const tr of musicTracks())fz0.set(tr,laneFades(tr));
    for(const tr of state.tracks){
      if(tr.type!=='audio')continue;
      // Skip mix lane (display-only) — bed already uses mixBuf
      if(tr.stem==='mix')continue;
      // In mix-minus mode skip unmuted demucs stems as additive sources (they'd double/gap)
      const isGuide=isGuideStem(tr.stem),isMusic=!!tr.stem&&!isAuxStem(tr.stem),fd=fz0.get(tr);
      for(const c of tr.clips||[]){
        // Data 1.0.66 (MUS-21): the bed is the RAW mix, so a lane is taken out with its RAW stem. Subtracting the
        // 🎙 ตัดฟู่ copy left the muted lead's 8–12 kHz "s/ch" in the bed (mix − defizz(lead) = lead's fizz).
        let role='add';
        if(mixMode&&!isGuide)role=(bedMode&&isMusic)?'sub':'sum'; // sub: mix-minus · sum: edited arrangement / added audio (1.0.77)
        if(!mixMode)role='add';
        const buf=role==='sub'?state.buffers.get(c.buf):clipAudio(tr,c);if(!buf)continue;
        const clipDur=clipAbsDur(c,buf),ff=(fd&&fd.get(c))||{hi:0,ho:0};
        if(c.start+clipDur+ff.ho<=playFrom+1e-4)continue;
        const L=buf.getChannelData(0);
        const R=buf.numberOfChannels>1?buf.getChannelData(1):L;
        const job={
          tr,L,R,sr:buf.sampleRate,start:c.start,offset:c.offset||0,dur:clipDur,hi:ff.hi,ho:ff.ho,
          gain:c.gain||1,len:L.length,guide:isGuide,role,clip:c,scale:role==='sum'&&!isMusic?1:(c.mixScale!=null?+c.mixScale:1)
        };
        // the mx13 A/B EQ + duck overlay keeps hearing the 🎙 ตัดฟู่ copy, as before 1.0.66 (only the take-out changed)
        const fz=role==='sub'?clipAudio(tr,c):null;
        if(fz&&fz!==buf&&fz.length===buf.length){const fL=fz.getChannelData(0);job.mx={L:fL,R:fz.numberOfChannels>1?fz.getChannelData(1):fL,sr:fz.sampleRate,start:job.start,offset:job.offset,dur:job.dur,hi:job.hi,ho:job.ho,len:fL.length}}
        jobs.push(job);
      }
    }
    if(bedMode)for(const tr of ghostTracks()){const fd=fz0.get(tr)||laneFades(tr);for(const c of tr.clips){ // 1.0.38: deleted AI lanes stay out of the bed
      const buf=state.buffers.get(c.buf);if(!buf)continue;const L=buf.getChannelData(0),R=buf.numberOfChannels>1?buf.getChannelData(1):L;const ff=fd.get(c)||{hi:0,ho:0};
      jobs.push({tr,L,R,sr:buf.sampleRate,start:c.start,offset:c.offset||0,dur:clipAbsDur(c,buf),hi:ff.hi,ho:ff.ho,gain:c.gain||1,len:L.length,guide:false,role:'sub',clip:c,scale:c.mixScale!=null?+c.mixScale:1});
    }}
    { // 1.0.68 ไกด์เบาฝั่งนอม — same bed the ทำดาต้า file has on the nom side
      const g=guideRecipe(),gb=state._gb;
      if(g&&gb&&gb.buf&&gb.key===guideKey(g)&&gb.gain>0){const L=gb.buf.getChannelData(0);
        // the file: nom (click + count + 📣) peak-normalised to −0.5 dBFS, THEN the bed at −N dBFS RMS → keep that ratio against
        // the nom as the preview plays it (lane vol × preview boost)
        const pkOf=b=>{if(b._pk!=null)return b._pk;let p=0;for(let c=0;c<b.numberOfChannels;c++){const x=b.getChannelData(c);for(let i=0;i<x.length;i++){const v=x[i]<0?-x[i]:x[i];if(v>p)p=v}}return b._pk=p};
        let nomPk=0;for(const t of state.tracks){if(t.type!=='audio'||!isGuideStem(t.stem)||t.mute)continue;const k=(+t.vol||0)/100*(isSayStem(t.stem)?1:NOM_PREVIEW_BOOST);
          for(const c of t.clips){const b=state.buffers.get(c.buf);if(b)nomPk=Math.max(nomPk,pkOf(b)*k*(c.gain||1))}}
        const gg=gb.gain*(nomPk>1e-6?nomPk/Math.pow(10,-0.5/20):1);
        jobs.push({tr:{mute:false,solo:false,vol:100,pan:0,stem:'__guidebed'},L,R:L,sr:gb.buf.sampleRate,start:0,offset:0,dur:gb.buf.duration,gain:gg,len:L.length,guide:true,role:'add'})}
      else if(g)refreshGuideBed().catch(()=>{});
    }
    const keep=a.createConstantSource();keep.offset.value=0;
    try{keep.start()}catch(e){}
    // 1.0.38: AudioWorklet output (mix ahead on the page, play on the audio thread) — ScriptProcessor fallback
    const useWl=!!(state._wl&&state._wl.ready&&wlWanted());
    const sp=useWl?null:a.createScriptProcessor(2048,1,2);
    const pull={from:playFrom,frame:0,f0:0,alive:true,sp,keep,mixMode,hw:0,hj:null,wl:null,arrMode:arr.mode};
    const heardOk=bedMode&&canUnmix();
    // clean render (source time) heard through the bed segments
    const heardAt=(hj,t)=>{let L=0,R=0,act=false,la=true;const T=hj.T,sr=hj.sr;
      for(const q of hj.segs){const local=t-q.start;if(local<-(q.hi||0)||local>=q.dur+(q.ho||0))continue;act=true;
        const li=Math.floor((q.offset+local)*sr);if(li<0||li+1>=T.n||!T.ready[(li/T.H)|0]||!T.ready[((li+1)/T.H)|0])return null;
        const lb=Math.min(T.n-1,li+((0.15*sr)|0));if(lb>li+1&&!T.ready[(lb/T.H)|0])la=false;
        const sm=sampleJobAt(q,t);if(sm){L+=sm[0];R+=sm[1]}}
      return act?{L,R,la}:null};
    state._pull=pull;
    pull.nJobs=jobs.length;pull.guideBed=jobs.some(j=>j.tr.stem==='__guidebed');
    const lrOn=()=>!!state.listenLR;
    const nomRight=()=>(state.nomSide||'R')!=='L';
    const mixBlock=(oL,oR)=>{
      const ctxSr=a.sampleRate,N=oL.length;
      const anySolo=musicSoloOn();
      const split=lrOn();
      const musicIsL=nomRight();
      const base=pull.from-pull.f0/ctxSr; // stream frame f0 = song time pull.from (seek while playing re-bases)
      // 1.0.33 nom too quiet: a 13 ms click summed onto a mastered song was squashed by the soft limiter
      // (music already ≈ full scale). Preview only: boost the guide and make headroom by dipping the
      // music bed while the nom is audible. Export is mastered separately (music −11 LUFS / nom −0.5 dBFS).
      for(const c of jobs)if(c.role==='sub'||c.role==='sum')c._g=heardGain(c.tr,c.clip);
      // 1.0.37: clean render overlay — music = (1−w)·(mix + Σ(g−1)·stem) + w·clean, w ramps ≈120 ms (no clicks, no reseed)
      const hl=heardOk?heardLive():null;
      if(hl&&(!pull.hj||(pull.hj.T!==hl.T&&pull.hw<=0)))pull.hj={T:hl.T,sr:hl.sr,segs:bs.map(q=>({L:hl.T.L,R:hl.T.R,sr:hl.sr,start:q.start,offset:q.offset,dur:q.dur,hi:q.hi,ho:q.ho,len:hl.T.n}))}; // a new render takes over only after the old one faded out
      const hj=pull.hj,hOn=!!(hl&&hj&&hj.T===hl.T),hStep=1/(0.12*ctxSr);const gStep=1/(0.03*ctxSr);
      // 1.0.50: nom/count stay on during music Solo (only their own Mute silences them)
      const nomOn=jobs.some(c=>c.guide&&!isSayStem(c.tr.stem)&&c.tr.stem!=='__guidebed'&&!c.tr.mute&&(c.tr.vol||0)>0);
      const nb=nomOn?NOM_PREVIEW_BOOST:1,dk=nomOn&&!split?NOM_PREVIEW_DUCK:1;
      for(let i=0;i<N;i++){
        const t=base+(pull.frame+i)/ctxSr;
        let mL=0,mR=0,gL=0,gR=0;
        for(let j=0;j<jobs.length;j++){
          const cl=jobs[j],tr=cl.tr;
          const sm=sampleJobAt(cl,t);if(!sm)continue;
          let [sL,sR]=sm;
          if(cl.role==='bed'){
            // Always include bed; stem mutes handled via subtract jobs
            mL+=sL;mR+=sR;
            continue;
          }
          if(cl.guide){
            if(tr.mute)continue;
            const vol=Math.max(0,(tr.vol||0)/100)*(cl.gain||1);
            const pan=clamp(tr.pan||0,-1,1);
            const pl=Math.cos((pan+1)*Math.PI/4),pr=Math.sin((pan+1)*Math.PI/4);
            const kk=(isSayStem(tr.stem)||tr.stem==='__guidebed')?1/nb:1; // 📣 lanes + ไกด์ bed: heard at their file level (no +6 dB nom preview boost)
            const xL=sL*vol*pl*kk,xR=sR*vol*pr*kk;
            gL+=xL;gR+=xR;
            continue;
          }
          if(cl.role==='sub'||cl.role==='sum'){
            // 1.0.33: bed = mix + Σ (heard gain − 1)·(stem at its true level) — mute = 0, solo, volume all exact
            // 1.0.37: gain glides ≈30 ms (M/S/fader while playing → no click) · 1.0.77 'sum': g·stem (edited arrangement)
            const tg=(cl._g!=null?cl._g:heardGain(tr,cl.clip));if(cl._cur==null)cl._cur=tg;
            if(cl._cur!==tg)cl._cur+=tg>cl._cur?Math.min(gStep,tg-cl._cur):-Math.min(gStep,cl._cur-tg);
            const d=cl.role==='sum'?cl._cur:cl._cur-1;
            if(d>-1e-6&&d<1e-6)continue;
            mL+=sL*d*cl.scale;mR+=sR*d*cl.scale;
            continue;
          }
          // Legacy sum mode (no mixBuf)
          const silent=tr.mute||(anySolo&&!tr.solo);
          if(silent)continue;
          const vol=Math.max(0,(tr.vol||0)/100)*(cl.gain||1);
          const pan=clamp(tr.pan||0,-1,1);
          const pl=Math.cos((pan+1)*Math.PI/4),pr=Math.sin((pan+1)*Math.PI/4);
          mL+=sL*vol*pl;mR+=sR*vol*pr;
        }
        if(hj&&(hOn||pull.hw>0)){
          let tgt=0;const hv=heardAt(hj,t);
          // fade in only while ≈150 ms ahead is rendered too → if the playhead catches up with a slow render the overlay has already faded out (no jump)
          if(hOn&&hv&&hv.la)tgt=1;
          pull.hw+=tgt>pull.hw?Math.min(hStep,tgt-pull.hw):-Math.min(hStep,pull.hw-tgt);
          if(pull.hw>0&&hv){const w=pull.hw;mL=mL*(1-w)+hv.L*w;mR=mR*(1-w)+hv.R*w}
          if(!hOn&&pull.hw<=0)pull.hj=null;
        }
        const mx=state.mx13||{ab:1,duck:1,duckDb:DUCK.db};
        const abT=mx.ab?1:0;
        if(pull.ab==null)pull.ab=abT;
        const aStep=1/(0.02*ctxSr);
        pull.ab+=abT>pull.ab?Math.min(aStep,abT-pull.ab):-Math.min(aStep,pull.ab-abT);
        const wet=pull.ab*(hj?(1-(pull.hw||0)):1); // clean/keep overlay replaces this; export does the same
        if(wet>1e-4){
          let v=0;
          for(let j=0;j<jobs.length;j++){
            const cl=jobs[j];if(cl.role!=='sub'&&cl.role!=='sum'&&cl.role!=='add')continue;
            if(mxKindFrom(cl.tr.stem,cl.tr.name)!=='vocal')continue;
            const sm=sampleJobAt(cl.mx||cl,t);if(!sm)continue;
            const g=cl._cur!=null?cl._cur:Math.max(0,(cl.tr.vol||0)/100);
            v+=(sm[0]+sm[1])*0.5*g;
          }
          const aR=1-Math.exp(-1/(0.012*ctxSr));
          pull.mxRms=(pull.mxRms||0)+(v*v-(pull.mxRms||0))*aR;
          const ef=envFollowDt(pull.mxEnv||0,vocalOpen(Math.sqrt(pull.mxRms)),1/ctxSr);pull.mxEnv=ef;
          const duck=(mx.duck&&mx.ab)?duckLin(mx.duckDb!=null?mx.duckDb:DUCK.db,ef):1;
          for(let j=0;j<jobs.length;j++){
            const cl=jobs[j];if(cl.role!=='sub'&&cl.role!=='sum'&&cl.role!=='add'||cl.guide)continue;
            const kind=mxKindFrom(cl.tr.stem,cl.tr.name);if(kind==='click')continue;
            const mode=mx.ab?mx13Resolve(cl.tr.eq13,kind):'off';
            const dG=duckedKind(kind)?duck:1;
            if(mode==='off'&&dG>0.999)continue;
            const sm=sampleJobAt(cl.mx||cl,t);if(!sm)continue;
            if(!cl._eqL){cl._eqL=new EqChain();cl._eqR=new EqChain()}
            const pre=mxPreset(kind,mode);
            cl._eqL.set(pre,ctxSr);cl._eqR.set(pre,ctxSr);
            const eL=mode==='off'?sm[0]:cl._eqL.proc(sm[0]),eR=mode==='off'?sm[1]:cl._eqR.proc(sm[1]);
            const w=wet,sc=cl.scale||1;
            if(cl.role==='sub'||cl.role==='sum'){const g=cl._cur!=null?cl._cur:1;mL+=w*g*sc*(dG*eL-sm[0]);mR+=w*g*sc*(dG*eR-sm[1])}
            else{const vol=Math.max(0,(cl.tr.vol||0)/100)*(cl.gain||1);const pan=clamp(cl.tr.pan||0,-1,1);
              const pl=Math.cos((pan+1)*Math.PI/4),pr=Math.sin((pan+1)*Math.PI/4);
              mL+=w*vol*pl*(dG*eL-sm[0]);mR+=w*vol*pr*(dG*eR-sm[1])}
          }
        }
        if(split){
          const music=(mL+mR)*0.707,guide=(gL+gR)*0.707; // nom alone on its side is already full-scale
          if(musicIsL){oL[i]=softLimit(music);oR[i]=softLimit(guide)}
          else{oL[i]=softLimit(guide);oR[i]=softLimit(music)}
        }else{oL[i]=softLimit(mL*dk+gL*nb);oR[i]=softLimit(mR*dk+gR*nb)} // 1.0.32: music+nom summed to ~2.0 → hard clipping at the speaker
      }
      pull.frame+=N;
    };
    pull.mixBlock=mixBlock; // tests: the exact preview mix, block by block
    if(!useWl){
      sp.onaudioprocess=e=>{
        if(!state.playing||!pull.alive){pull.alive=false;return}
        const oL=e.outputBuffer.getChannelData(0),oR=e.outputBuffer.getChannelData(1);
        oL.fill(0);oR.fill(0);mixBlock(oL,oR);
      };
      sp.connect(masterBus);
      state.nodes.push(sp,keep);
      return;
    }
    const node=new AudioWorkletNode(a,'ssd-out',{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2]});
    const sr=a.sampleRate,CH=1024,LOOK=Math.round(0.5*sr);
    const W=pull.wl={node,played:0,ct:a.currentTime,under:0,cuts:0};
    const pump=()=>{
      if(!state.playing||!pull.alive)return;
      const est=W.played+Math.max(0,Math.round((a.currentTime-W.ct)*sr));
      let k=0;
      while(pull.frame<est+LOOK&&k++<64){
        const f0=pull.frame,L=new Float32Array(CH),R=new Float32Array(CH);
        mixBlock(L,R);node.port.postMessage({t:'chunk',f0,L,R},[L.buffer,R.buffer]);
      }
    };
    node.port.onmessage=e=>{const m=e.data;if(m&&m.t==='pos'){W.played=m.p;W.ct=m.ct;W.under=m.under;pump()}};
    /** re-mix from ≈30 ms ahead of what is playing now (mute/solo/vol/EQ/seek) — the queued look-ahead is dropped */
    pull.rewind=(newFrom)=>{
      if(!pull.alive)return;
      const F=W.played+Math.max(0,Math.round((a.currentTime-W.ct)*sr))+Math.round(0.03*sr);
      if(F>=pull.frame&&newFrom==null)return;
      pull.mxEnv=0;pull.mxRms=0;for(const cl of jobs){try{cl._eqL&&cl._eqL.reset();cl._eqR&&cl._eqR.reset()}catch(e){}}
      node.port.postMessage({t:'cut',from:F});W.cuts++;
      if(newFrom!=null){pull.from=newFrom;pull.f0=F}
      pull.frame=Math.max(0,F);pump();
    };
    pull.playedT=()=>{const p=W.played+Math.max(0,(a.currentTime-W.ct)*sr);return pull.from+(Math.min(p,pull.frame)-pull.f0)/sr};
    pump();
    node.connect(masterBus);
    state.nodes.push({stop(){try{node.port.postMessage({t:'stop'})}catch(e){}},disconnect(){try{node.disconnect()}catch(e){}}},keep);
  }
  /* 1.0.38: load the output worklet once (AudioContext may start suspended — fine); unavailable → ScriptProcessor path */
  function wlWanted(){try{return localStorage.getItem('ssd-mixer')!=='sp'}catch(e){return true}}
  function warmWorklet(){
    try{
      if(state._wl)return state._wl.p;const a=ac();
      if(!a.audioWorklet||typeof AudioWorkletNode==='undefined'){state._wl={ready:false,p:Promise.resolve(false)};return state._wl.p}
      const w=state._wl={ready:false,p:null};
      w.p=a.audioWorklet.addModule(new URL('./data-mixer-worklet.js?v=1.0.38',import.meta.url).href).then(()=>(w.ready=true)).catch(e=>{w.err=String(e);return false});
      return w.p;
    }catch(e){state._wl={ready:false,p:Promise.resolve(false),err:String(e)};return state._wl.p}
  }
  function softReseed(at){
    if(!state.playing||state._reseeding)return;
    state._reseeding=true;
    try{
      cancelAnimationFrame(state._raf);
      if(state._watch){clearInterval(state._watch);state._watch=null}
      if(state._pull)state._pull.alive=false;
      for(const n of state.nodes){try{n.onended=null;n.stop?.();n.onaudioprocess=null}catch(e){}try{n.disconnect?.()}catch(e){}}
      for(const x of state.fx){try{x.nodes.forEach(n=>n.disconnect())}catch(e){}}
      state.nodes=[];state.fx=[];state.live=null;state._pull=null;
      state._midi=null;state._metroJob=null;state._sched=null;
      state.playing=false;
      startPlay(at,{reseed:true});
    }finally{state._reseeding=false}
  }
  function watchAudioHealth(){
    if(!state.playing||state._reseeding)return;
    const a=ac();
    if(state._reseedGuard && a.currentTime<state._reseedGuard)return;
    const playT=playheadT();
    if(playT<1||playT>=dur()-0.5)return;
    // If mixer stopped advancing while clock would still move → force reseed
    if(state._pull&&!state._pull.alive){softReseed(playT);return}
    if(!state._pull?.wl&&playT-(state._lastReseed||0)>=RESEED_EVERY){softReseed(playT);return} // 1.0.38: the worklet path needs no periodic restart
    const an=state._meter;
    if(!an||!state._meterTd)return;
    an.getByteTimeDomainData(state._meterTd);
    let peak=0;const td=state._meterTd;
    for(let i=0;i<td.length;i++){const v=td[i]-128;if(v>peak)peak=v;else if(-v>peak)peak=-v}
    if(peak>=3){state._silentMs=0;return}
    const expect=expectedRmsAt(playT);
    if(expect<0.01){state._silentMs=0;return}
    state._silentMs=(state._silentMs||0)+250;
    if(state._silentMs>=600){state._silentMs=0;softReseed(playT)}
  }

  // MIDI notes also drop if started minutes ahead — look-ahead refill on tick
  const MIDI_LOOK=10;
  function scheduleMidi(tr,chain,when,playFrom){
    if(!state._midi)state._midi=[];
    const notes=[...tr.notes].sort((a,b)=>a.t-b.t);
    state._midi.push({tr,chain,when,playFrom,notes,i:0});
    pumpMidi();
  }
  function pumpMidi(){
    if(!state.playing||!state._midi||!state._midi.length)return;
    const a=ac();
    const playT=playheadT();
    const until=playT+MIDI_LOOK;
    for(const job of state._midi){
      const {chain,when,playFrom,notes}=job;
      while(job.i<notes.length){
        const n=notes[job.i];
        const end=n.t+(n.d||0);
        if(end<=playFrom){job.i++;continue}
        if(n.t>=until)break;
        const delay=Math.max(0,n.t-playFrom);
        const durN=end-Math.max(n.t,playFrom);
        const t0=when+delay;
        if(t0+durN<a.currentTime-0.05){job.i++;continue}
        const at=Math.max(t0,a.currentTime+0.005);
        try{voiceNote(chain.input,n.n,durN,at,job.tr.inst||'keys',n.v||0.9)}catch(e){}
        job.i++;
      }
    }
  }
  // Simple built-in instrument voices (no sample pack needed)
  function voiceNote(dest,midiN,durN,at,inst,vel){
    const a=ac();vel=clamp(vel==null?0.9:+vel,0,1.5);inst=inst||'keys';
    const start=Math.max(at,a.currentTime+0.002);
    const stop=start+Math.max(0.04,durN);
    if(inst==='drums'){
      const kind=midiN<42?'kick':midiN<50?'snare':midiN<60?'tom':'hat';
      if(kind==='kick'){
        const o=a.createOscillator(),g=a.createGain();
        o.frequency.setValueAtTime(140,start);o.frequency.exponentialRampToValueAtTime(40,start+0.12);
        g.gain.setValueAtTime(0.0001,start);g.gain.exponentialRampToValueAtTime(0.9*vel,start+0.005);g.gain.exponentialRampToValueAtTime(0.0001,start+0.28);
        o.connect(g);g.connect(dest);o.start(start);o.stop(start+0.3);state.nodes.push(o);
      }else if(kind==='snare'){
        const len=Math.floor(a.sampleRate*0.2),buf=a.createBuffer(1,len,a.sampleRate),d=buf.getChannelData(0);
        for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.exp(-i/(len*0.25));
        const src=a.createBufferSource();src.buffer=buf;const g=a.createGain(),bp=a.createBiquadFilter();
        bp.type='bandpass';bp.frequency.value=1800;bp.Q.value=0.8;
        g.gain.setValueAtTime(0.55*vel,start);g.gain.exponentialRampToValueAtTime(0.0001,start+0.18);
        src.connect(bp);bp.connect(g);g.connect(dest);src.start(start);src.stop(start+0.2);state.nodes.push(src);
      }else if(kind==='tom'){
        const o=a.createOscillator(),g=a.createGain();
        o.frequency.setValueAtTime(midiHz(midiN)*0.5,start);o.frequency.exponentialRampToValueAtTime(60,start+0.15);
        g.gain.setValueAtTime(0.0001,start);g.gain.exponentialRampToValueAtTime(0.55*vel,start+0.005);g.gain.exponentialRampToValueAtTime(0.0001,start+0.25);
        o.connect(g);g.connect(dest);o.start(start);o.stop(start+0.28);state.nodes.push(o);
      }else{
        const len=Math.floor(a.sampleRate*0.08),buf=a.createBuffer(1,len,a.sampleRate),d=buf.getChannelData(0);
        for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.exp(-i/(len*0.2));
        const src=a.createBufferSource();src.buffer=buf;const g=a.createGain(),hp=a.createBiquadFilter();
        hp.type='highpass';hp.frequency.value=6000;
        g.gain.setValueAtTime(0.35*vel,start);g.gain.exponentialRampToValueAtTime(0.0001,start+0.06);
        src.connect(hp);hp.connect(g);g.connect(dest);src.start(start);src.stop(start+0.08);state.nodes.push(src);
      }
      return;
    }
    const o=a.createOscillator(),g=a.createGain(),f=a.createBiquadFilter();
    o.type=inst==='bass'?'sine':inst==='keys'?'triangle':inst==='pad'?'sine':inst==='guitar'?'sawtooth':'sawtooth';
    o.frequency.value=midiHz(midiN);
    f.type='lowpass';
    f.frequency.value=inst==='bass'?800:inst==='pad'?1400:inst==='guitar'?3200:inst==='lead'?4500:2200;
    const peak=inst==='bass'?0.28:inst==='pad'?0.14:0.2;
    g.gain.setValueAtTime(0,start);
    g.gain.linearRampToValueAtTime(peak*vel,start+(inst==='pad'?0.08:0.012));
    g.gain.exponentialRampToValueAtTime(0.0001,stop);
    o.connect(f);f.connect(g);g.connect(dest);
    try{o.start(start);o.stop(stop+0.05);state.nodes.push(o)}catch(e){}
  }

  // Sum a stereo node to mono, then feed only left (0) or right (1) of a ChannelMerger
  function connectMonoToChannel(srcNode,merger,ch){
    const a=ac();
    const split=a.createChannelSplitter(2);
    const mid=a.createGain();mid.gain.value=0.707;
    srcNode.connect(split);
    try{split.connect(mid,0);split.connect(mid,1)}catch(e){srcNode.connect(mid)}
    mid.connect(merger,0,ch|0);
  }

  function startPlay(from,opt){
    stopPlay();
    const a=ac();if(a.state==='suspended')a.resume();
    warmWorklet();
    state.offset=from!=null?from:state.offset;
    state.playOnly=null;
    if(opt&&opt.onlyTrackId){
      state.tracks.forEach(t=>{t.solo=(t.id===opt.onlyTrackId)});
    }
    state.live=new Map();
    state._midi=[];
    state._sched=null;
    state._silentMs=0;
    state._lastReseed=state.offset;
    state._reseedGuard=a.currentTime+1.2;
    const master=ensureOutBus();

    if(state.metro){
      const ck=state.tracks.find(t=>t.stem==='click');
      if(ck){ck.mute=false;if(state.nomVol!=null)ck.vol=state.nomVol}
    }
    const when=a.currentTime+0.02;
    state.playT0=when;state.playing=true; // 1.0.32: was state.t0 = nom phase → ▶ overwrote the beat grid with AudioContext time
    // Audio clips → single keepalive mixer (must start AFTER playing=true)
    attachPullMixer(state.offset,master);
    // MIDI still uses short oscillators (look-ahead) into master
    state.tracks.forEach(tr=>{
      if(tr.type!=='midi')return;
      const chain=makeTrackChain(tr);
      try{chain.input.gain.value=1}catch(e){}
      const muteG=a.createGain();
      const anySolo=musicSoloOn();
      const silent=tr.mute||(anySolo&&!tr.solo);
      muteG.gain.value=silent?0:Math.max(0,(tr.vol||0)/100);
      chain.dry.connect(muteG);muteG.connect(master);
      state.fx.push(chain);
      state.live.set(tr.id,{muteG,volG:chain.input,lo:chain.lo,mid:chain.mid,hi:chain.hi});
      scheduleMidi(tr,chain,when,state.offset);
    });
    if(state.metro&&!state.tracks.some(t=>t.stem==='click'))scheduleMetro(when,state.offset);
    state._watch=setInterval(()=>{if(state.playing){try{pumpMidi();pumpMetro();watchAudioHealth()}catch(e){}}},200);
    ui.onTransport?.(state);tick();
  }
  const LANE_H=120;
  // Graph-tab ▶ = toggle Solo (same as mixer S). Multi-solo then main ▶ plays all solos together.
  function playTrack(i){
    const tr=state.tracks[i];if(!tr)return;
    mark();state.sel.track=i;
    tr.solo=!tr.solo;
    state.playOnly=null;
    if(state.playing&&state.live){applyLiveMix();renderTracks();renderMixer();return}
    if(state.offset>=dur()-0.05)state.offset=0;
    startPlay(state.offset);
    renderTracks();renderMixer();
  }

  function scheduleMetro(when,playFrom){
    // Fallback click if no click track — look-ahead style (64 beats was cutting long songs)
    if(!state._metroJob)state._metroJob={when,playFrom,nextBeat:Math.ceil(playFrom/beatSec()-1e-6)};
    pumpMetro();
  }
  function pumpMetro(){
    if(!state.playing||!state._metroJob)return;
    const a=ac();const bs=beatSec();
    const {when,playFrom}=state._metroJob;
    const playT=playheadT();
    const until=playT+8;
    const vol=(state.nomVol!=null?state.nomVol:140)/100*0.4; // 1.0.33: was 0.22 (too quiet)
    while(true){
      const b=state._metroJob.nextBeat;
      const t=b*bs;
      if(t>=until)break;
      if(t<playFrom){state._metroJob.nextBeat++;continue}
      const at=when+(t-playFrom);
      if(at+0.1<a.currentTime-0.05){state._metroJob.nextBeat++;continue}
      const osc=a.createOscillator();const g=a.createGain();
      osc.frequency.value=(b%4===0)?1200:800;
      const startAt=Math.max(at,a.currentTime+0.005);
      g.gain.setValueAtTime(0,startAt);g.gain.linearRampToValueAtTime(vol,startAt+0.005);g.gain.exponentialRampToValueAtTime(0.001,startAt+0.08);
      osc.connect(g);g.connect(ensureOutBus());osc.start(startAt);osc.stop(startAt+0.1);state.nodes.push(osc);
      state._metroJob.nextBeat++;
    }
  }

  function tick(){
    if(!state.playing)return;
    let t=playheadT();
    if(state.loop&&t>=state.loopB){startPlay(state.loopA);return}
    if(t>=dur()+0.05){stopPlay();state.offset=0;ui.onTransport?.(state);renderArrange();return}
    try{pumpMidi();pumpMetro()}catch(e){}
    ui.onTransport?.(state);renderPlayhead(t);
    state._raf=requestAnimationFrame(tick);
  }

  function deleteTrack(i){
    const tr=state.tracks[i];if(!tr)return;
    if(isSayStem(tr.stem)){ui.toast?.('เลนเสียงพูดลบไม่ได้ — ลบที่ป้ายในเลนทีละจุด หรือกด M ปิดทั้งเลน',2600);return}
    if(!confirm('ลบแทร็ก "'+tr.name+'" ?'))return;
    mark();
    // 1.0.38: an AI lane is part of the original mix → keep it as a silent ghost (its buffers stay) instead of letting it play forever
    const ghost=!!(state.mixBuf&&tr.type==='audio'&&tr.stem&&!isAuxStem(tr.stem)&&tr.clips.length);
    if(ghost){state.ghosts=(state.ghosts||[]).filter(g=>g.id!==tr.id);state.ghosts.push({id:tr.id,name:tr.name,stem:tr.stem,fineOf:tr.fineOf||null,type:'audio',mute:true,solo:false,vol:0,ghost:true,clips:tr.clips.map(c=>({...c,peaks:null}))})}
    // free buffers only used by this track's clips
    const keep=new Set();if(ghost)tr.clips.forEach(c=>keep.add(c.buf));
    state.tracks.forEach((t,ti)=>{if(ti===i)return;t.clips.forEach(c=>keep.add(c.buf))});
    tr.clips.forEach(c=>{if(!keep.has(c.buf))state.buffers.delete(c.buf)});
    state.tracks.splice(i,1);
    state.sel.track=Math.max(0,Math.min(i,state.tracks.length-1));
    state.sel.clip=null;state.sel.notes=[];
    if(state.playing){const at=state.offset;stopPlay();if(state.tracks.length)startPlay(at)}
    renderAll();
  }

  /* ---------- recording: mic | bus (no mic) | blank clip ---------- */
  function recMode(){
    try{return (document.getElementById('recMode')||{}).value||'mic'}catch(e){return'mic'}
  }
  async function toggleRecord(){
    if(state.recording){await stopRecord();return}
    const mode=recMode();
    mark();
    let tr=state.tracks[state.sel.track];
    if(!tr||tr.type!=='audio'){tr=addAudioTrack(mode==='blank'?'คลิปว่าง':'อัดเสียง');state.sel.track=state.tracks.length-1;renderTracks()}
    if(mode==='blank'){
      const bars=2,sec=bars*4*beatSec(),sr=ac().sampleRate;
      const buf=ac().createBuffer(1,Math.max(1,Math.floor(sec*sr)),sr);
      const id=putBuf(buf);
      tr.clips.push({id:uid(),buf:id,start:snapT(state.offset),offset:0,dur:buf.duration,gain:1,peaks:peaksOf(buf),name:'ว่าง'});
      state.sel.clip=tr.clips[tr.clips.length-1].id;
      ui.toast?.('สร้างคลิปว่าง '+bars+' ห้องที่หัวเล่น');
      renderAll();return;
    }
    const a=ac();if(a.state==='suspended')await a.resume();
    const chunksL=[],chunksR=[];
    let stream=null,src=null,proc=null,tap=null;
    if(mode==='mic'){
      try{
        stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false}});
      }catch(e){
        ui.toast?.('ไมโครโฟนไม่พร้อม: '+(e.message||e.name||e)+' — ลองโหมด「จากเครื่องเล่น」หรือ「คลิปว่าง」');
        ui.onTransport?.(state);return;
      }
      src=a.createMediaStreamSource(stream);
      proc=a.createScriptProcessor(4096,1,1);
      const silent=a.createGain();silent.gain.value=0;
      proc.onaudioprocess=e=>{if(!state.recording)return;chunksL.push(new Float32Array(e.inputBuffer.getChannelData(0)))};
      src.connect(proc);proc.connect(silent);silent.connect(a.destination);
    }else{
      // Record studio output (no microphone) — tap master while playing
      if(!state.playing)startPlay(state.offset);
      const master=state._master;if(!master){ui.toast?.('ยังไม่มีสัญญาณเครื่องเล่น');return}
      proc=a.createScriptProcessor(4096,2,2);
      const silent=a.createGain();silent.gain.value=0;
      proc.onaudioprocess=e=>{
        if(!state.recording)return;
        chunksL.push(new Float32Array(e.inputBuffer.getChannelData(0)));
        chunksR.push(new Float32Array(e.inputBuffer.getChannelData(1)||e.inputBuffer.getChannelData(0)));
      };
      master.connect(proc);proc.connect(silent);silent.connect(a.destination);
      tap=master;
    }
    state.recording=true;
    state.rec={mode,stream,proc,src,tap,chunksL,chunksR,start:state.offset,tr:tr.id};
    if(mode==='mic'&&!state.playing)startPlay(state.offset);
    ui.toast?.(mode==='mic'?'อัดจากไมค์… กด ● อีกครั้งเพื่อหยุด':'อัดจากเครื่องเล่น (ไม่มีไมค์)… กด ● เพื่อหยุด');
    ui.onTransport?.(state);
  }
  async function stopRecord(){
    if(!state.recording)return;
    state.recording=false;
    const {mode,stream,proc,src,tap,chunksL,chunksR,start,tr}=state.rec||{};
    try{proc?.disconnect();src?.disconnect();if(tap&&proc)try{tap.disconnect(proc)}catch(e){}stream?.getTracks?.().forEach(t=>t.stop())}catch(e){}
    const L=chunksL||[];
    if(!L.length){state.rec={};ui.onTransport?.(state);return}
    const len=L.reduce((a,c)=>a+c.length,0);
    const ch=(chunksR&&chunksR.length===L.length)?2:1;
    const buf=ac().createBuffer(ch,len,ac().sampleRate);
    const d0=buf.getChannelData(0);let o=0;for(const c of L){d0.set(c,o);o+=c.length}
    if(ch>1){const d1=buf.getChannelData(1);o=0;for(const c of chunksR){d1.set(c,o);o+=c.length}}
    const id=putBuf(buf);
    const track=state.tracks.find(t=>t.id===tr)||addAudioTrack('อัดเสียง');
    track.clips.push({id:uid(),buf:id,start:snapT(start||0),offset:0,dur:buf.duration,gain:1,peaks:peaksOf(buf),name:mode==='bus'?'อัดเครื่องเล่น':'อัดไมค์'});
    state.sel.clip=track.clips[track.clips.length-1].id;
    state.rec={};ui.onTransport?.(state);renderAll();
    ui.toast?.('บันทึกคลิปแล้ว · '+buf.duration.toFixed(1)+' วิ');
  }

  /* ---------- clip / note clipboard (Ctrl+C / X / V) ---------- */
  function copySelected(cut){
    const tr=state.tracks[state.sel.track];if(!tr)return false;
    if(tr.type==='midi'&&state.sel.notes.length){
      const set=new Set(state.sel.notes);
      const notes=tr.notes.filter(n=>set.has(n.id)).map(n=>({...n}));
      if(!notes.length)return false;
      const t0=Math.min(...notes.map(n=>n.t));
      state.clipBoard={kind:'notes',inst:tr.inst||'keys',notes:notes.map(n=>({n:n.n,t:n.t-t0,d:n.d,v:n.v})),t0};
      if(cut){mark();tr.notes=tr.notes.filter(n=>!set.has(n.id));state.sel.notes=[];renderAll()}
      ui.toast?.(cut?'ตัดโน้ตแล้ว · Ctrl+V วาง':'คัดลอกโน้ตแล้ว · Ctrl+V วาง');
      return true;
    }
    if(tr.type==='audio'&&state.sel.clip){
      const clip=tr.clips.find(c=>c.id===state.sel.clip);if(!clip)return false;
      state.clipBoard={kind:'clip',clip:{buf:clip.buf,offset:clip.offset,dur:clip.dur,gain:clip.gain,peaks:clip.peaks,name:clip.name,mixScale:clip.mixScale},fromTrack:tr.id};
      if(cut){mark();tr.clips=tr.clips.filter(c=>c.id!==clip.id);state.sel.clip=null;if(state.playing)scrubTo(playheadT(),{snap:false});renderAll()}
      ui.toast?.(cut?'ตัดคลิปแล้ว · Ctrl+V วางที่หัวเล่น':'คัดลอกคลิปแล้ว · Ctrl+V วางที่หัวเล่น');
      return true;
    }
    ui.toast?.('เลือกคลิปหรือโน้ตก่อน');return false;
  }
  function pasteClipboard(){
    const board=state.clipBoard;if(!board){ui.toast?.('ยังไม่มีสิ่งที่คัดลอก');return}
    mark();
    if(board.kind==='clip'){
      let tr=state.tracks[state.sel.track];
      if(!tr||tr.type!=='audio'){tr=addAudioTrack('วางคลิป');state.sel.track=state.tracks.length-1}
      const c=board.clip;
      const neu={id:uid(),buf:c.buf,start:snapT(state.offset),offset:c.offset,dur:c.dur,gain:c.gain||1,peaks:c.peaks,name:(c.name||'คลิป')+' · สำเนา',mixScale:c.mixScale,ed:1};
      tr.clips.push(neu);tr.clips=sortClips(tr.clips);state.sel.clip=neu.id;if(state.playing)scrubTo(playheadT(),{snap:false});renderAll();
      ui.toast?.('วางคลิปที่ '+fmt(neu.start));return;
    }
    if(board.kind==='notes'){
      let tr=state.tracks[state.sel.track];
      if(!tr||tr.type!=='midi'){tr=ensureMidiInst(board.inst||'keys')}
      const base=snapT(state.offset);
      const ids=[];
      for(const n of board.notes){
        const neu={id:uid(),n:n.n,t:base+(n.t||0),d:n.d||beatSec()/2,v:n.v||0.9};
        tr.notes.push(neu);ids.push(neu.id);
      }
      state.sel.notes=ids;state.tool='draw';syncTools();renderAll();
      ui.toast?.('วางโน้ต '+ids.length+' ตัวที่ '+fmt(base));
    }
  }

  /* ---------- clip ops ---------- */
  function splitAt(time){
    const tr=state.tracks[state.sel.track];if(!tr||tr.type!=='audio')return;
    const clip=tr.clips.find(c=>time>c.start+0.01&&time<c.start+c.dur-0.01);if(!clip)return;
    mark();
    const local=time-clip.start;
    const right={id:uid(),buf:clip.buf,start:time,offset:clip.offset+local,dur:clip.dur-local,gain:clip.gain,peaks:clip.peaks,name:clip.name,mixScale:clip.mixScale,ed:1};
    clip.dur=local;clip.ed=1;
    tr.clips.push(right);tr.clips=sortClips(tr.clips);state.sel.clip=right.id;renderAll();
  }
  function deleteSelected(){
    const tr=state.tracks[state.sel.track];if(!tr)return;
    mark();
    if(tr.type==='midi'&&state.sel.notes.length){const set=new Set(state.sel.notes);tr.notes=tr.notes.filter(n=>!set.has(n.id));state.sel.notes=[];}
    else if(state.sel.clip){tr.clips=tr.clips.filter(c=>c.id!==state.sel.clip);state.sel.clip=null;if(state.playing)scrubTo(playheadT(),{snap:false})}
    renderAll();
  }


  /* ---------- Data 1.0.77: section editing (all music lanes at once, bar grid, ripple, markers follow) ----------
   * Every op = one mark() (undo/redo through the snapshot stack). Clips keep pointing at the same AudioBuffers
   * (offset/dur views) → duplicate/move never copy audio. Ghost lanes (deleted AI lanes) are edited too so the
   * original mix can follow the arrangement (mode 'bed'). Count-in + 📣 cue lanes are rebuilt from the markers. */
  function barSec(){return 4*beatSec()} // 4/4
  function gridO(){return musicStart()+(+state.t0||0)}
  function musicEndT(){let e=0;for(const t of musicTracks())for(const c of t.clips)e=Math.max(e,(+c.start||0)+(+c.dur||0));return e}
  /** Data 1.0.79: the bar grid of the song under t (each song keeps its own BPM); song starts are snap points too */
  function gridAt(t){const sg=songSegs();if(!sg)return{o:gridO(),bar:barSec(),a:-Infinity,starts:[]};const ms=musicStart();let s=sg[0];for(const x of sg)if(t>=ms+x.T-1e-6)s=x;
    return{o:ms+s.T+s.t0,bar:240/s.bpm,a:s===sg[0]?-Infinity:ms+s.T,starts:sg.map(x=>ms+x.T).concat([musicEndT()])}} // song starts + the set's end snap too
  function snapBarT(t,mode){const g=gridAt(t);let r=snapBar(t,g.o,g.bar,mode);if(!g.starts.length)return r;
    if(r<g.a)r=g.a;const c=[r,...g.starts];
    if(mode==='floor')return Math.max(...c.filter(x=>x<=t+1e-6));if(mode==='ceil')return Math.min(...c.filter(x=>x>=t-1e-6).concat([r]));
    return c.reduce((p,q)=>Math.abs(q-t)<Math.abs(p-t)?q:p,r)}
  function barAt(t){return gridAt(t).bar}
  function secLimit(){const o=gridO(),e=musicEndT();return{o,e:Math.max(o+barSec(),snapBarT(e,'ceil'))}}
  function barNo(t){return 1+Math.round((t-gridO())/barSec())}
  function clampSec(){const q=state.secSel;if(!q)return;const L=secLimit(),a=Math.max(L.o,q.a),b=Math.min(L.e,q.b);state.secSel=b-a>1e-3?{a,b}:null;paintSec()}
  function selectSection(a,b){
    if(a==null||!hasSong()){state.secSel=null;paintSec();return null}
    if(b==null)b=a;
    let x=snapBarT(Math.min(a,b),'round'),y=snapBarT(Math.max(a,b),'round');
    if(y-x<1e-3){x=snapBarT(Math.min(a,b),'floor');y=x+barAt(x+1e-3)}
    const L=secLimit();x=Math.max(L.o,x);y=Math.min(L.e,y);
    state.secSel=y-x>1e-3?{a:x,b:y}:null;paintSec();return state.secSel;
  }
  function selectBetweenMarkers(t){
    const ms=musicStart(),L=secLimit();
    const pts=[...new Set((state.markers||[]).map(m=>(+m.t||0)+ms))].sort((p,q)=>p-q);
    let a=L.o,b=L.e;for(const p of pts){if(p<=t+1e-6)a=Math.max(a,p);else{b=Math.min(b,p);break}}
    a=snapBarT(a,'round');b=snapBarT(b,'round');
    if(b-a<barAt(t)-1e-6){a=snapBarT(t,'floor');b=a+barAt(a+1e-3)}
    return selectSection(a,b);
  }
  function paintSec(){
    const lanes=$('lanes');if(!lanes)return;
    let el=lanes.querySelector('#secSel');const q=state.secSel;
    if(!q){if(el)el.remove();ui.onSection?.(null);return}
    if(!el){el=document.createElement('div');el.id='secSel';el.className='secsel';el.innerHTML='<span class="seclab"></span>';lanes.appendChild(el)}
    el.style.left=(q.a*state.pxPerSec)+'px';el.style.width=Math.max(2,(q.b-q.a)*state.pxPerSec)+'px';
    el.style.height=Math.max(LANE_H,lanes.scrollHeight)+'px';
    const b0=barNo(q.a),b1=barNo(q.b)-1,lab=b1>b0?'ห้อง '+b0+'–'+b1:'ห้อง '+b0;
    el.querySelector('.seclab').textContent=lab;el.dataset.bars=b0+'-'+b1;
    ui.onSection?.({a:q.a,b:q.b,bars:[b0,b1],label:lab});
  }
  function setSecArm(on){state.secArm=!!on;const w=$('lanesWrap');if(w)w.classList.toggle('secarm',state.secArm);return state.secArm}
  function secLanes(){return state.tracks.filter(t=>t.type==='audio'&&t.stem&&!isAuxStem(t.stem)&&t.clips.length).concat((state.ghosts||[]).filter(g=>g&&g.clips&&g.clips.length))}
  function sectionOp(kind,P){
    if(!hasSong()){ui.toast?.('ยังไม่มีเพลง — แยก AI ก่อน');return false}
    const q=state.secSel;
    if(kind!=='split'&&!q){ui.toast?.('เลือกท่อนก่อน: กด ▭ แล้วลากบนไทม์ไลน์');return false}
    const was=state.playing,at=playheadT();
    const ms=musicStart(),A=q?q.a:0,B=q?q.b:0,L=B-A,end=musicEndT();
    let cuts=[];
    if(kind==='split'){cuts=(P!=null?[snapBarT(P,'round')]:q?[A,B]:[snapBarT(at,'round')]).filter(t=>t>ms+1e-3&&t<end-1e-3);
      if(!cuts.length){ui.toast?.('ตำแหน่งนี้ไม่มีเสียงให้ผ่า');return false}}
    if(kind==='move'){
      P=snapBarT(P!=null?P:at,'round');
      if(P>A+1e-6&&P<B-1e-6){ui.toast?.('ย้ายไปในท่อนเดิมไม่ได้ — วางหัวเล่นนอกท่อนก่อน');return false}
      if(Math.abs(P-A)<1e-6||Math.abs(P-B)<1e-6){ui.toast?.('หัวเล่นอยู่ที่ขอบท่อน — ย้ายหัวเล่นไปห้องที่ต้องการก่อน');return false}
      if(P>secLimit().e+1e-6)P=secLimit().e;
    }
    if(was){state.offset=at;stopPlay()}
    mark();
    for(const tr of secLanes()){let c=tr.clips;
      if(kind==='split')for(const t of cuts)c=splitClips(c,t,uid);
      else if(kind==='delete')c=rippleDelete(c,A,B,uid);
      else if(kind==='dup')c=duplicateRange(c,A,B,uid);
      else if(kind==='move')c=moveRange(c,A,B,P,uid);
      tr.clips=c;
    }
    if(kind!=='split'){
      const tt=m=>(+m.t||0)+ms,setT=(m,t)=>{m.t=Math.max(0,+(t-ms).toFixed(6));return m};
      state.markers=markersAfter(kind,state.markers||[],A,B,P,tt,setT,uid);
      if(kind==='delete')state.secSel=null;
      else if(kind==='dup')state.secSel={a:B,b:B+L};
      else if(kind==='move'){const P2=P>=B-1e-6?P-L:P;state.secSel={a:P2,b:P2+L}}
    }
    state.sel.clip=null;state.dirty=true;
    const nb=Math.round(L/barAt(state.secSel?state.secSel.a+1e-3:musicStart()));
    ui.toast?.(kind==='split'?'✂ ผ่าทุกเลนแล้ว '+cuts.length+' จุด':kind==='delete'?'🗑 ลบท่อนแล้ว ('+nb+' ห้อง) · ↶ ย้อนได้':kind==='dup'?'⧉ ทำซ้ำท่อนแล้ว ('+nb+' ห้อง)':'⇥ ย้ายท่อนแล้ว ('+nb+' ห้อง)');
    changed(); // markers → 📣 lanes, guides (นอม/นับเข้า) rebuilt for the new length via ui.onMarkers
    renderAll();paintSec();
    if(was)try{startPlay(clamp(at,0,Math.max(0,dur()-0.1)))}catch(e){}
    return true;
  }


  /* ---------- Data 1.0.79: several songs in one project (medley / set) ----------
   * Each added song is split on its own (own 💾 cache entry) and APPENDED to every lane's buffer and to the original mix,
   * so a lane is still one buffer that lines up 1:1 with one mix: the 1.0.77 bed / sum rules, the clean render, section
   * tools and the 1.0.78 tempo stretch all keep working unchanged. state.songs = [{title,src0,dur,bpm,t0}] in source time
   * at 1× (song 1's grid is state.bpm / state.t0). The นอม grid follows each song's own BPM (tempo map) — preview and
   * ทำดาต้า — with one count-in at the start and the 📣 cues on the shared timeline. */
  const SONG_MEM_WARN=1.5e9;
  /** ↶ past an added song: the pre-song buffers are exact prefixes of the joined ones, so they are not kept — rebuilt on demand */
  function fromPrefix(key){const q=state.prefixOf&&state.prefixOf.get(key);if(!q||!q.buf)return null;const b=q.buf,n=Math.min(q.n,b.length),out=ac().createBuffer(b.numberOfChannels,Math.max(1,n),b.sampleRate);
    for(let c=0;c<b.numberOfChannels;c++)out.copyToChannel(b.getChannelData(c).subarray(0,n),c);state.prefixOf.delete(key);return out}
  function needBuf(id){if(state.buffers.has(id))return state.buffers.get(id);const b=fromPrefix(id);if(b)state.buffers.set(id,b);return b||null}
  function songList(){return state.songs||[]}
  function multiSong(){return songList().length>1}
  function audioBytes(){let n=0;const seen=new Set();for(const [k,b] of state.buffers){if(!b||seen.has(b))continue;seen.add(b);n+=b.length*b.numberOfChannels*4}
    for(const b of state.mixStore.values())if(b&&!seen.has(b)){seen.add(b);n+=b.length*b.numberOfChannels*4}if(state.mixBuf&&!seen.has(state.mixBuf))n+=state.mixBuf.length*state.mixBuf.numberOfChannels*4;return n}
  /** bytes after adding a song of `sec` seconds (stems + mix, the joined copies, undo keeps the old ones) */
  function songMemEstimate(sec,nStems){const per=Math.round((+sec||0)*44100)*2*4,lanes=Math.max(1,nStems||7);const cur=audioBytes();
    const joined=(state.mixBuf?state.mixBuf.length*2*4:0)*(lanes+1)/1;return{now:cur,after:cur+per*(lanes+1)*2+joined,warn:cur+per*(lanes+1)*2+joined>SONG_MEM_WARN,limit:SONG_MEM_WARN}}
  /** source time of the current lane buffers → song time, through the first music lane (follows section edits) */
  function songSrcToT(src){
    const tr=musicTracks()[0];if(!tr)return null;const ms=musicStart();let best=null;
    for(const c of tr.clips){const o=+c.offset||0,d=+c.dur||0;if(src>=o-1e-6&&src<o+d-1e-6)return (+c.start||0)+(src-o)-ms;if(o>src&&(!best||o<+best.offset))best=c}
    return best?(+best.start||0)-ms:null;
  }
  /** song-time grid segments [{k,T,bpm,t0,title}] (t0 = first beat after the song's start), sorted; null for one song */
  function songSegs(){
    const L=songList();if(L.length<2)return null;const R=state.tempo.R||1;
    const out=[];L.forEach((s,k)=>{const T=songSrcToT((+s.src0||0)/R);if(T==null)return;
      const bpm=k===0?+state.bpm||120:(+s.bpm||+state.bpm/R||120)*R,t0=k===0?(+state.t0||0):(+s.t0||0)/R;
      out.push({k,T:Math.max(0,T),bpm,t0,title:s.title})});
    out.sort((a,b)=>a.T-b.T);return out.length>1?out:null;
  }
  /** one grid buffer over the whole arrangement: make(segDur,bpm,t0,first,a,b) renders each song's part (first one with
   *  the `lead` pre-roll count-in); parts are spliced at the song starts (≤ 3 ms fade at each splice) */
  function mapGrid(musicDur,sr,lead,make){
    const sg=songSegs(),n=Math.max(1,Math.ceil((lead+musicDur)*sr)),L=new Float32Array(n),R=new Float32Array(n),F=Math.round(0.003*sr);
    sg.forEach((s,i)=>{const a=i===0?0:s.T,b=i+1<sg.length?sg[i+1].T:musicDur;if(b<=a+1e-3)return;
      const buf=make(b-a,s.bpm,Math.max(0,s.T-a+s.t0),i===0,a,b);if(!buf)return;
      const x0=buf.getChannelData(0),x1=buf.numberOfChannels>1?buf.getChannelData(1):x0;
      const off=i===0?0:Math.round((lead+a)*sr),cnt=Math.min(x0.length,(i===0?Math.round((lead+b)*sr):Math.round((b-a)*sr)),n-off);
      for(let j=0;j<cnt;j++){const g=(i>0&&j<F)?j/F:(i+1<sg.length&&cnt-j<F)?(cnt-j)/F:1;L[off+j]+=x0[j]*g;R[off+j]+=x1[j]*g}});
    return floatToBuf(L,R,sr);
  }
  function concatLR(a,b,gapN,nA){ // a (cut / padded to nA samples) + gap + b → AudioBuffer (stereo)
    const sr=(a||b).sampleRate,nB=b?b.length:0,N=nA+gapN+nB,out=ac().createBuffer(2,Math.max(1,N),sr);
    for(let c=0;c<2;c++){const y=out.getChannelData(c);
      if(a){const x=a.getChannelData(Math.min(c,a.numberOfChannels-1));y.set(x.length>nA?x.subarray(0,nA):x,0)}
      if(b){const x=b.getChannelData(Math.min(c,b.numberOfChannels-1));y.set(x,nA+gapN)}}
    return out;
  }
  /** ➕ append a split song at the end of the arrangement. {title,src,channels,sampleRate,mix,gap} → {ok,k,T} */
  function appendSong({title,src,channels,sampleRate,mix,gap,hash}){
    if(!hasSong()||!state.mixBuf)return{ok:false,why:'ยังไม่มีเพลงแรก'};
    if((state.tempo.R||1)!==1||(state.tempo.semi||0)!==0)return{ok:false,why:'กด 1× (กลับความเร็ว/คีย์เดิม) ก่อนเพิ่มเพลง — แล้วค่อยเปลี่ยนความเร็วทั้งชุดทีหลัง'};
    if(state._tmpJob)return{ok:false,why:'กำลังยืดเสียงอยู่'};
    const sr=state.mixBuf.sampleRate;if((sampleRate||44100)!==sr)return{ok:false,why:'sample rate ไม่ตรง'};
    stopPlay();
    const by={};src.forEach((s,i)=>{by[s]=channels[i]});
    const has=k=>by[k]&&by[k].L&&by[k].L.length;
    const sumLR=(...xs)=>{const v=xs.filter(Boolean);if(!v.length)return null;const n=Math.max(...v.map(x=>x.L.length)),L=new Float32Array(n),R=new Float32Array(n);
      for(const x of v){const r=x.R||x.L;for(let i=0;i<x.L.length;i++){L[i]+=x.L[i];R[i]+=r[i]}}return{L,R}};
    // the new song's audio per project lane (vocals ⇄ lead/backing when the two splits differ; missing stems = silence)
    const laneSrc=key=>{
      if(key==='keys')return has('piano')?by.piano:null;
      if(key==='vocals')return has('vocals')?by.vocals:sumLR(has('lead')?by.lead:null,has('backing')?by.backing:null);
      if(key==='lead')return has('lead')?by.lead:(has('vocals')?by.vocals:null);
      if(key==='backing')return has('backing')?by.backing:null;
      return has(key)?by[key]:null};
    const mR=mix.R&&mix.R.length===mix.L.length?mix.R:mix.L,mixB=bufFromLR(mix.L,mR,sr),nB=mixB.length;
    const nA=state.mixBuf.length,gapN=Math.max(0,Math.round((+gap||0)*sr));
    // keep the pre-song mix reachable for ↶ (namespace move: '__mix0…' of the old song → '__mixA<id>…')
    const M0=String(state.mixId||'__mix0').split('~t')[0];
    if(!state.mixStore.has(M0)){state.mixStore.set(M0,state.mixBuf)}state.mixId=M0;
    mark();
    if(M0==='__mix0'){const nk='__mixA'+uid();
      for(const k of [...state.mixStore.keys()])if(k.startsWith('__mix0')){state.mixStore.set(nk+k.slice(6),state.mixStore.get(k));state.mixStore.delete(k)}
      const fx=j=>j.split('"__mix0').join('"'+nk);state.undo=state.undo.map(fx);state.redo=state.redo.map(fx)}
    const endT=musicEndT(),ms=musicStart(),newMix=concatLR(state.mixBuf,mixB,gapN,nA);
    const lanes=state.tracks.filter(t=>t.type==='audio'&&t.stem&&!isAuxStem(t.stem)&&t.clips.length).concat((state.ghosts||[]).filter(g=>g&&g.clips&&g.clips.length));
    const made=new Map(),olds=new Map();
    for(const t of lanes){
      const old=state.buffers.get(t.clips[0].buf);
      const key=t.fineOf?null:t.stem; // 🎛 fine sub-lanes: the new song has no sub-split → silence there (its part plays in the mix bed)
      const memo=t.clips[0].buf+'|'+key;let id=made.get(memo);
      if(!id){const s=key?laneSrc(key):null;const b=s?bufFromLR(s.L,s.R||s.L,sr):null;
        id=putBuf(concatLR(old,b&&b.length>=nB?b:(b?concatLR(b,null,0,nB):null),gapN,nA));made.set(memo,id);if(old)olds.set(t.clips[0].buf,{old,id})}
      const nb=state.buffers.get(id),edited=t.clips.length>1||t.clips.some(c=>c.ed||+c.offset>0);
      if(!edited){const c=t.clips[0];c.buf=id;c.dur=nb.duration;c.peaks=peaksOf(nb)}
      else{for(const c of t.clips){c.buf=id;c.peaks=null}
        t.clips.push({id:uid(),buf:id,start:endT+gapN/sr,offset:(nA+gapN)/sr,dur:nB/sr,gain:t.clips[0].gain||1,name:t.stem,mixScale:t.clips[0].mixScale!=null?t.clips[0].mixScale:1,ed:1});
        for(const c of t.clips)c.peaks=peaksOf(nb)}
    }
    // memory: drop the pre-song copies (prefixes of the joined buffers) — ↶ rebuilds them from the joined ones when needed
    {const live=new Set();for(const t of state.tracks.concat(state.ghosts||[]))for(const c of t.clips||[])live.add(c.buf);
     const swap=(from,to)=>{for(const q of state.prefixOf.values())if(q.buf===from)q.buf=to};
     for(const [oid,{old,id}] of olds){const nb=state.buffers.get(id);swap(old,nb);if(!live.has(oid)&&!state.tmpOrig.has(oid)){state.buffers.delete(oid);state.prefixOf.set(oid,{buf:nb,n:nA})}}
     const oldMix=state.mixBuf;swap(oldMix,newMix);for(const [k,b] of [...state.mixStore])if(b===oldMix&&!k.includes('~t')){state.mixStore.delete(k);state.prefixOf.set('mix:'+k,{buf:newMix,n:nA})}}
    state.mixStore.set('__mix0',newMix);state.mixId='__mix0';state.mixBuf=newMix;
    if(!state.songs||!state.songs.length)state.songs=[{id:uid(),title:state.title,src0:0,dur:nA/sr,bpm:null,t0:null}];
    const k=state.songs.length;state.songs.push({id:uid(),title:title||('เพลง '+(k+1)),src0:(nA+gapN)/sr,dur:nB/sr,bpm:null,t0:null,hash:hash||null});
    state._heard=null;state.secSel=null;state.dirty=true;
    try{refreshDefizzAll()}catch(e){}
    renderAll();ui.onSongs?.();
    return{ok:true,k,T:songSrcToT(state.songs[k].src0)};
  }
  /** beat grid of one song from its own part of the original mix (1× source) */
  function detectSongRange(k){
    const s=songList()[k],mb=state.mixBuf;if(!s||!mb)return null;const R=state.tempo.R||1,sr=mb.sampleRate;
    const i0=Math.max(0,Math.round((+s.src0||0)/R*sr)),i1=Math.min(mb.length,i0+Math.round((+s.dur||0)/R*sr));if(i1-i0<sr*2)return null;
    const L=mb.getChannelData(0),Rr=mb.numberOfChannels>1?mb.getChannelData(1):L,m=new Float32Array(i1-i0);for(let i=0;i<m.length;i++)m[i]=0.5*(L[i0+i]+Rr[i0+i]);
    const r=detectBeat(m,sr);return{bpm:r.bpm,t0:r.t0,conf:r.conf};
  }
  function detectSongBeat(k){
    const r=detectSongRange(k);if(!r)return null;const R=state.tempo.R||1;
    if(k===0){state.bpm=r.bpm;state.t0=r.t0}else{const s=state.songs[k];s.bpm=r.bpm/R;s.t0=r.t0*R}
    state.dirty=true;ui.onSongs?.();return r;
  }
  function setSongGrid(k,bpm,t0){const s=songList()[k];if(!s)return false;const R=state.tempo.R||1;mark();
    if(k===0){if(bpm)state.bpm=+bpm;if(t0!=null)state.t0=+t0}else{if(bpm)s.bpm=+bpm/R;if(t0!=null)s.t0=+t0*R}
    state.dirty=true;ui.onSongs?.();return true}
  /** songs as the UI shows them: song-time start / end, BPM and t0 at the current tempo */
  function songsInfo(){const L=songList(),R=state.tempo.R||1,me=musicEndT()-musicStart();
    const rows=L.map((s,k)=>({k,title:s.title,T:songSrcToT((+s.src0||0)/R),srcDur:(+s.dur||0)/R,bpm:k===0?+state.bpm:(s.bpm?s.bpm*R:null),t0:k===0?+state.t0:(s.t0!=null?s.t0/R:null)}));
    const pos=rows.filter(r=>r.T!=null).sort((a,b)=>a.T-b.T);pos.forEach((r,i)=>{r.end=i+1<pos.length?pos[i+1].T:me;r.order=i});
    return rows}
  function selectSong(k){const r=songsInfo().find(x=>x.k===k);if(!r||r.T==null)return null;const ms=musicStart();return selectSection(ms+r.T,ms+r.end)}
  /** export meta: tempo map [{t,b,t0}] (song time) when the songs have their own tempo */
  function songTempoMap(){const sg=songSegs();return sg?sg.map(s=>({t:+s.T.toFixed(4),b:+s.bpm.toFixed(3),t0:+s.t0.toFixed(4)})):null}
  /* ---------- Data 1.0.78: tempo without pitch change + optional key shift (Signalsmith Stretch, MIT) ----------
   * Every change re-bounces from the ORIGINAL buffers at the total ratio (quality never compounds; 1× = originals,
   * no processing). Clip geometry (incl. 1.0.77 section edits), markers and t0 scale around the music start; นอม,
   * นับเข้า and 📣 lanes are regenerated at the new BPM by ui.onMarkers → refreshGuides. The original mix is bounced
   * too so the 1.0.77 bed / sum rules keep working. Stretched audio is never written to the 💾 stem cache. */
  const TEMPO_SAFE=[0.75,1.33],TEMPO_SETS=3;
  function resetTempo0(){state.songs=[];state.prefixOf=new Map();state.tempo={R:1,semi:0};state.tmpSets=[];state.tmpOrig=new Map();state.mixStore=new Map();state.mixId=null}
  function tempoInfo(){const R=state.tempo.R||1;return{ratio:R,semi:state.tempo.semi||0,bpm:state.bpm,origBpm:state.bpm/R,busy:!!state._tmpJob,safe:R>=TEMPO_SAFE[0]-1e-9&&R<=TEMPO_SAFE[1]+1e-9}}
  const tKey=(id,R,semi)=>id+'~t'+R.toFixed(5)+'k'+semi;
  let tmpPool=[];
  function tmpWorkers(){
    const n=Math.max(1,Math.min(3,((typeof navigator!=='undefined'&&navigator.hardwareConcurrency)||4)-1));
    while(tmpPool.length<n)tmpPool.push(new Worker(new URL('./data-stretch-worker.js?v=1.0.78',import.meta.url),{type:'module'}));
    return tmpPool;
  }
  function killTmpWorkers(){for(const w of tmpPool)try{w.terminate()}catch(e){}tmpPool=[]}
  /** bounce [{key,buf}] in parallel workers → Map key→AudioBuffer (null when cancelled) */
  function bounceAll(items,R,semi,job){
    return new Promise((ok,no)=>{
      const res=new Map(),ws=tmpWorkers(),tot=items.reduce((a,x)=>a+x.buf.length*x.buf.numberOfChannels,0)||1,prog=new Map();let next=0,done=0,seq=0;
      const report=()=>{let a=0;for(const [k,v] of prog)a+=v;ui.onTempo?.({phase:'run',p:Math.min(0.99,a/tot)})};
      job.cancel=()=>{killTmpWorkers();ok(null)};
      if(!items.length){ok(res);return}
      const feed=w=>{
        if(job.cancelled)return;
        if(next>=items.length)return;
        const it=items[next++],id=++seq,b=it.buf,sr=b.sampleRate;
        const chans=[];for(let c=0;c<b.numberOfChannels;c++)chans.push(Float32Array.from(b.getChannelData(c)));
        const sz=b.length*b.numberOfChannels;
        w.onmessage=e=>{const d=e.data;if(d.id!==id)return;
          if(d.err){killTmpWorkers();no(new Error(d.err));return}
          if(d.p!=null&&!d.done){prog.set(it.key,d.p*sz);report();return}
          if(d.done){const nb=ac().createBuffer(d.out.length,d.out[0].length,sr);d.out.forEach((x,c)=>nb.copyToChannel(x,c));res.set(it.key,nb);prog.set(it.key,sz);report();
            if(++done===items.length){ok(res);return}feed(w)}};
        w.onerror=e=>{killTmpWorkers();no(new Error(e.message||'worker error'))};
        w.postMessage({id,chans,sr,rate:R,semi},chans.map(x=>x.buffer));
      };
      ws.forEach(feed);
    });
  }
  function tmpTracks(){return state.tracks.filter(t=>t.type==='audio'&&!isAuxStem(t.stem)&&t.clips&&t.clips.length).concat((state.ghosts||[]).filter(g=>g&&g.clips&&g.clips.length))}
  /** change the song's tempo (target BPM of the nom grid) and/or key (semitones vs the original key) */
  async function applyTempo(targetBpm,semi){
    if(state._tmpJob){ui.toast?.('กำลังยืดเสียงอยู่ — รอสักครู่หรือกด ✕');return false}
    if(!hasSong()){ui.toast?.('ยังไม่มีเพลง — แยก AI ก่อน');return false}
    const R0=state.tempo.R||1,s0=state.tempo.semi||0,orig=state.bpm/R0;
    targetBpm=clamp(+targetBpm||state.bpm,20,400);semi=clamp(Math.round(+semi||0),-12,12);
    let R=targetBpm/orig;if(Math.abs(R-1)<1e-4)R=1;R=Math.round(R*1e5)/1e5;
    if(Math.abs(R-R0)<1e-6&&semi===s0){ui.toast?.('ความเร็ว/คีย์เท่าเดิม');return false}
    if(R<TEMPO_SAFE[0]||R>TEMPO_SAFE[1])ui.toast?.('⚠️ ยืด/หดเกิน 0.75–1.33× คุณภาพเสียงอาจลดลง (ยังทำให้ได้)',4200);
    const was=state.playing,at=playheadT();if(was){state.offset=at;stopPlay()}
    // what to bounce: every original buffer used by a music / plain audio lane (+ ghosts) and the original mix
    const origOf=id=>state.tmpOrig.get(id)||id;
    const M0=String(state.mixId||'__mix0').split('~t')[0];
    if(!state.mixStore.has(M0)&&state.mixBuf){state.mixStore.set(M0,state.mixBuf);state.mixId=M0}
    const need=new Map(),plain=R===1&&semi===0;
    for(const t of tmpTracks())for(const c of t.clips){const o=origOf(c.buf),b=needBuf(o);if(!b)continue;const k=plain?o:tKey(o,R,semi);if(!plain&&!state.buffers.has(k))need.set(k,{key:k,buf:b,o})}
    const mk0=state.mixStore.get(M0),mixKey=plain?M0:tKey(M0,R,semi);
    if(mk0&&!state.mixStore.has(mixKey))need.set(mixKey,{key:mixKey,buf:mk0,o:M0,mix:true});
    const job={cancelled:false};state._tmpJob=job;ui.onTempo?.({phase:'run',p:0,n:need.size});
    let out;
    try{out=await bounceAll([...need.values()],R,semi,job)}
    catch(e){state._tmpJob=null;ui.onTempo?.({phase:'err',msg:String(e.message||e)});ui.toast?.('❌ ยืดเสียงไม่สำเร็จ: '+(e.message||e));return false}
    if(!out||job.cancelled){state._tmpJob=null;ui.onTempo?.({phase:'cancel',...tempoInfo()});ui.toast?.('ยกเลิกการยืดเสียง — ยังเป็นความเร็วเดิม');return false}
    mark();
    for(const [k,b] of out){const it=need.get(k);if(it.mix)state.mixStore.set(k,b);else{state.buffers.set(k,b);state.tmpOrig.set(k,it.o)}}
    // geometry: song time × R0/R around the music start (clips keep their 1.0.77 section edits)
    const ms=musicStart(),f=R0/R;
    for(const t of tmpTracks())for(const c of t.clips){
      const o=origOf(c.buf),k=plain?o:tKey(o,R,semi);
      c.start=ms+((+c.start||0)-ms)*f;c.offset=(+c.offset||0)*f;c.dur=(+c.dur||0)*f;c.buf=k;c.peaks=null;
      const b=state.buffers.get(k);if(b){c.peaks=peaksOf(b);if(c.offset+c.dur>b.duration)c.dur=Math.max(0.001,b.duration-c.offset)}
    }
    for(const m of state.markers||[])m.t=Math.max(0,+((+m.t||0)*f).toFixed(6));
    state.bpm=Math.round(state.bpm/f*1000)/1000;state.t0=(+state.t0||0)*f;
    state.mixId=mixKey;if(state.mixStore.has(mixKey))state.mixBuf=state.mixStore.get(mixKey);
    state.tempo={R,semi};state._heard=null;state.secSel=null;
    // keep memory bounded: originals + what the current state / undo / redo can still reach
    {const live=new Set();for(const t of tmpTracks())for(const c of t.clips)live.add(c.buf);const snaps=state.undo.concat(state.redo);
     for(const k of [...state.buffers.keys()])if(state.tmpOrig.has(k)&&!live.has(k)&&!snaps.some(j=>j.includes('"'+k+'"'))){state.buffers.delete(k);state.tmpOrig.delete(k)}
     for(const k of [...state.mixStore.keys()])if(k!==M0&&k!==mixKey&&!snaps.some(j=>j.includes('"'+k+'"')))state.mixStore.delete(k)}
    // at most TEMPO_SETS stretched tempo/key versions stay in memory (a 4-min 7-stem song ≈ 0.6 GB per version);
    // undo steps that need an older version are dropped — the originals always stay, so 1× still works
    if(!plain){const suf=tKey('',R,semi);state.tmpSets=(state.tmpSets||[]).filter(x=>x!==suf);state.tmpSets.push(suf)}
    while((state.tmpSets||[]).length>TEMPO_SETS){const old=state.tmpSets.shift();
      for(const k of [...state.buffers.keys()])if(state.tmpOrig.has(k)&&k.endsWith(old)){state.buffers.delete(k);state.tmpOrig.delete(k)}
      for(const k of [...state.mixStore.keys()])if(k.endsWith(old))state.mixStore.delete(k);
      const keep=j=>!j.includes(old+'"');state.undo=state.undo.filter(keep);state.redo=state.redo.filter(keep)}
    try{await refreshDefizzAll()}catch(e){}
    state._tmpJob=null;state.dirty=true;
    ui.onTempo?.({phase:'done',...tempoInfo()});
    changed(); // markers → 📣 lanes; guides (นอม / นับเข้า) regenerated at the new BPM via ui.onMarkers
    renderAll();
    ui.toast?.(R===1&&semi===0?'กลับความเร็วและคีย์เดิมแล้ว (1×)':'⏩ '+state.bpm.toFixed(2).replace(/\.?0+$/,'')+' BPM ('+Math.round(R*100)+'%)'+(semi?' · คีย์ '+(semi>0?'+':'')+semi:'')+' · ↶ ย้อนได้ · 1× กลับเดิม');
    if(was)try{startPlay(clamp(ms+(at-ms)*f,0,Math.max(0,dur()-0.1)))}catch(e){}
    return true;
  }
  function cancelTempo(){const j=state._tmpJob;if(!j)return false;j.cancelled=true;j.cancel?.();return true}
  function resetTempo(){const R=state.tempo.R||1;return applyTempo(state.bpm/R,0)}
  function setXfade(ms){state.xfMs=xfNorm(ms);try{localStorage.setItem('ssd-xfade',String(state.xfMs))}catch(e){}state.dirty=true;if(state.playing)try{softReseed(playheadT())}catch(e){}return state.xfMs}

  /* ---------- counts (Data 1.0.31) — replace 1.0.30 section/end pins ----------
     state.markers = [{id,kind:'count',t(song s, on a nom click),n:8|4,src:'manual'}]  (legacy 'section' still read by export) */
  function musicStart(){
    for(const tr of state.tracks){
      if(tr.type!=='audio'||!tr.stem||isGuideStem(tr.stem)||!tr.clips.length)continue;
      if(tr.clips.length===1)return tr.clips[0].start||0;
      return Math.min(...tr.clips.map(c=>+c.start||0)); // 1.0.77: split/moved pieces — earliest, not array order
    }
    return 0;
  }
  /** 1.0.32: t0 must be a song time inside the music; older builds saved the ▶ AudioContext time (e.g. 143 s) */
  function saneT0(t0,bpm,musicDur){
    t0=+t0||0;const spb=60/(+bpm||120),d=musicDur||dur()||0;
    if(!(t0>=0)||!isFinite(t0))return 0;
    if(d>0&&t0>Math.min(d-0.5,60)){const p=2*spb;t0=((t0%p)+p)%p}
    return Math.round(t0*10000)/10000;
  }
  function clickStep(){const r=state.nomOpt&&state.nomOpt.rate===2?2:1;return 60/(state.bpm||120)*r}
  /** 1.0.47/48: count pace — 0.5 เร็ว · 1 ทุกจังหวะ · 2 ช้า · 4 ช้ามาก */
  function countPaceOf(m){if(m&&m.pace!=null)return countPaceNorm(m.pace);return countPaceNorm(state.nomOpt&&state.nomOpt.countPace)}
  /** Data 1.0.91: time signature of the nom/count (0 = legacy 4-beat pattern with gaps) */
  function meterOf(){return normMeter(state.nomOpt&&state.nomOpt.meter)}
  function countWordsLab(n,sep){const m=meterOf();if(!m)return n===4?(sep?'1 2 3 4':'one two three four'):(sep?'1 · 2 · 1 2 3 4':'one · two · one two three four');const bar=meterWords(m);const w=n===4?bar:['one','two',...bar];return sep?w.map((x,i)=>NUMW.indexOf(x)+1).join(' '):w.join(' ')}
  function countPaceLab(p){p=countPaceNorm(p);return p===.5||p===0.5?'เร็ว':p===2?'ช้า':p===4?'ช้ามาก':''}
  function snapClick(t){const st=clickStep(),t0=saneT0(state.t0,state.bpm);const k=Math.max(0,Math.round((t-t0)/st));return Math.round((t0+k*st)*10000)/10000}
  function countLen(m){return countSlots(+m?.n===4?4:8,countPaceOf(m),meterOf())*clickStep()}
  function sortMarkers(){state.markers.sort((a,b)=>a.t-b.t)}
  function countAt(t){return state.markers.find(m=>m.kind==='count'&&t>=m.t-clickStep()*0.5&&t<m.t+countLen(m)-clickStep()*0.5)||null}
  function changed(){state.dirty=true;sortMarkers();const st=syncSayTracks();if(st){renderTracks();renderMixer()}applyLiveMix();renderArrange();renderCountBlocks();if(state._saySeed){state._saySeed=false;try{softReseed(playheadT())}catch(e){}}ui.onMarkers?.(state.markers)}
  /** Tap on the timeline (song time): remove the count under it, else add one starting on the nearest nom click. */
  function toggleCountAt(t,n,pace){
    const hit=countAt(t);mark();
    if(hit){state.markers=state.markers.filter(m=>m!==hit);changed();return null}
    const m={id:uid(),kind:'count',t:snapClick(t),n:+n===4?4:8,pace:countPaceNorm(pace),src:'manual'};
    state.markers=state.markers.filter(x=>!(x.kind==='count'&&Math.abs(x.t-m.t)<1e-3));
    state.markers.push(m);changed();return m;
  }
  function addCount(t,n,pace){const m={id:uid(),kind:'count',t:snapClick(t!=null?t:playheadT()-musicStart()),n:+n===4?4:8,pace:countPaceNorm(pace),src:'manual'};mark();state.markers.push(m);changed();return m}
  function moveCount(id,t){const m=state.markers.find(x=>x.id===id);if(!m||m.kind==='say')return;mark();
    if(m.kind!=='count'){m.kind='count';m.n=8;if(!m.pace)m.pace=1} // legacy pin → real count group once it's moved
    m.t=snapClick(Math.max(0,t));
    state.markers=state.markers.filter(x=>x===m||!(x.kind==='count'&&Math.abs(x.t-m.t)<1e-3)); // dropped onto another → merge
    changed()}
  function deleteCount(id){mark();state.markers=state.markers.filter(x=>x.id!==id);changed()}
  function setMarkers(list){
    state.markers=(list||[]).filter(m=>m&&m.kind!=='end'&&isFinite(+m.t)).map(m=>m.kind==='say'
      ?{id:m.id||uid(),kind:'say',t:Math.max(0,+m.t),w:SAY_TEXT[m.w]?m.w:'hook',...(m.v==='f'?{v:'f'}:{}),src:m.src||'manual'}
      :m.kind==='count'
      ?{id:m.id||uid(),kind:'count',t:+m.t,n:+m.n===4?4:8,pace:countPaceNorm(m.pace),src:m.src||'manual'}
      :{id:m.id||uid(),kind:'section',t:+m.t,src:m.src||'manual'}); // legacy 1.0.30 pin → 8-click count before it
    sortMarkers();if(syncSayTracks()){renderTracks();renderMixer()}renderArrange();renderCountBlocks();
  }
  /** count spans in song time (legacy 'section' = 8 clicks before its t) */
  function countSpans(){const st=clickStep();return state.markers.filter(m=>m.kind==='count'||m.kind==='section').map(m=>{
    const pace=countPaceOf(m),slots=countSlots(m.kind==='count'?(+m.n===4?4:8):8,pace,meterOf());
    const start=m.kind==='count'?m.t:Math.max(0,m.t-slots*st);return{m,start,end:start+slots*st,n:m.kind==='count'?(+m.n===4?4:8):8,pace}})}
  /* ---------- 📣 spoken cues (Data 1.0.67) — "เข้าฮุก / เข้าเวิร์ส / เข้าโซโล่" placed anywhere on the timeline.
     state.markers += {id,kind:'say',t(song s, voice starts here),w:'hook'|'verse'|'solo',src:'manual'}
     Mixed into the nom side (like the spoken count) by makeExportClickBuf → heard in ▶ and baked by ทำดาต้า. */
  function sayKey(m){return m.w+(m.v==='f'&&!SAY_NUM.includes(m.w)?'-f':'')}
  function sayDur(m){const b=SAY_VOICE[sayKey(m)];return b?b.duration:0.8}
  /** snap: 'beat' (nom beat grid) · 'bar' (4 beats from beat 1) · 'free' (10 ms) */
  function snapSay(t,mode){t=Math.max(0,+t||0);
    if(mode==='free')return Math.round(t*100)/100;
    const spb=60/(state.bpm||120)*(mode==='bar'?4:1),t0=saneT0(state.t0,state.bpm);
    const k=Math.round((t-t0)/spb);let v=t0+k*spb;if(v<0)v+=spb;return Math.round(Math.max(0,v)*10000)/10000}
    function addSay(t,w,mode,v){if(!SAY_TEXT[w])w='hook';
    const m={id:uid(),kind:'say',t:snapSay(t!=null?t:playheadT()-musicStart(),mode||'beat'),w,src:'manual'};if(v==='f')m.v='f';
    mark();state.markers=state.markers.filter(x=>!(x.kind==='say'&&Math.abs(x.t-m.t)<1e-3)); // same spot → replace
    state.markers.push(m);changed();return m}
  function moveSay(id,t,mode){const m=state.markers.find(x=>x.id===id&&x.kind==='say');if(!m)return;mark();
    m.t=snapSay(t,mode||'beat');state.markers=state.markers.filter(x=>x===m||!(x.kind==='say'&&Math.abs(x.t-m.t)<1e-3));changed()}
  function setSayWord(id,w){const m=state.markers.find(x=>x.id===id&&x.kind==='say');if(!m||!SAY_TEXT[w])return;mark();m.w=w;changed()}
  function deleteSay(id){mark();state.markers=state.markers.filter(x=>x.id!==id);changed()}
  function saySpans(){return state.markers.filter(m=>m.kind==='say').map(m=>({m,start:m.t,end:m.t+sayDur(m),w:m.w}))}
  /* lanes: one real mixer lane per word (M · level · waveform) — rebuilt from the markers, never saved as audio */
  const SAY_COLOR={hook:'#64d2ff',verse:'#b69cff',solo:'#ffb454',one:'#7be0a0',two:'#7be0a0',three:'#7be0a0',four:'#7be0a0',five:'#7be0a0',six:'#7be0a0'};
  function sayLaneOf(w){return state.tracks.find(t=>t.stem==='say-'+w)}
  function sayMusicDur(){let d=1;const ms=musicStart();for(const tr of state.tracks){if(tr.type!=='audio'||!tr.stem||isAuxStem(tr.stem))continue;const ed=tr.clips.length>1||tr.clips.some(c=>c.ed||+c.offset>0);for(const c of tr.clips){const b=state.buffers.get(c.buf);d=Math.max(d,ed?(+c.start||0)+(+c.dur||0)-ms:(b?b.duration:c.dur||0))}}return d}
  function hasSong(){return state.tracks.some(t=>t.type==='audio'&&t.stem&&!isAuxStem(t.stem)&&t.clips.length)}
  /** mono cue track for one word: silence + the spoken word at every placement (song time + pad) */
  function makeSayBuf(w,total,pad,sr,gain){
    const n=Math.max(1,Math.ceil(total*sr)),L=new Float32Array(n),dummy=new Float32Array(1);
    for(const m of state.markers){if(m.kind!=='say'||m.w!==w||!isFinite(+m.t))continue;
      const at=Math.floor((pad+(+m.t))*sr);if(at<n)mixVoiceAt(L,dummy,at,sayKey(m),sr,SAY_GAIN*(gain==null?1:gain),SAY_VOICE)}
    const b=ac().createBuffer(1,n,sr);b.copyToChannel(L,0);return b}
  /** make the three lanes match the markers (cheap when nothing changed). Returns true when lanes were added/removed. */
  function syncSayTracks(){
    let structural=false;
    if(!hasSong()){const keep=state.tracks.filter(t=>!isSayStem(t.stem));if(keep.length!==state.tracks.length){for(const t of state.tracks)if(isSayStem(t.stem))t.clips.forEach(c=>state.buffers.delete(c.buf));state.tracks=keep;structural=true}return structural}
    const sr=nativeSr(),dur=sayMusicDur(),start=musicStart();
    for(const w of Object.keys(SAY_TEXT)){
      let tr=sayLaneOf(w);
      if(SAY_NUM.includes(w)){ // 1.0.96: counted words get a lane only while one is placed
        const used=state.markers.some(m=>m.kind==='say'&&m.w===w);
        if(!used){if(tr){tr.clips.forEach(c=>state.buffers.delete(c.buf));state.tracks=state.tracks.filter(x=>x!==tr);structural=true}continue}
      }
      if(!tr){tr=addAudioTrack(SAY_TEXT[w],SAY_COLOR[w]);tr.stem='say-'+w;tr.vol=state.sayMix&&state.sayMix[w]&&state.sayMix[w].v!=null?+state.sayMix[w].v:100;tr.mute=!!(state.sayMix&&state.sayMix[w]&&state.sayMix[w].m);structural=true}
      const sig=[sr,dur.toFixed(3),start.toFixed(4),...state.markers.filter(m=>m.kind==='say'&&m.w===w).map(m=>sayKey(m)+':'+(+m.t).toFixed(4)),Object.keys(SAY_VOICE).sort().join(',')].join('|');
      if(tr._saySig===sig&&tr.clips.length)continue;
      tr.clips.forEach(c=>state.buffers.delete(c.buf));
      const buf=makeSayBuf(w,dur,0,sr,1),id=putBuf(buf);
      tr.clips=[{id:uid(),buf:id,start,offset:0,dur:buf.duration,gain:1,peaks:peaksOf(buf),name:SAY_TEXT[w]}];tr._saySig=sig;
      if(state.playing)state._saySeed=true;
    }
    return structural}
  /** per-song lane level / mute (saved by the page next to the markers) */
  function getSayMix(){const o={};for(const w of Object.keys(SAY_TEXT)){const t=sayLaneOf(w);if(t)o[w]={v:+t.vol,m:!!t.mute};else if(state.sayMix&&state.sayMix[w])o[w]=state.sayMix[w]}return o}
  function setSayMix(m){state.sayMix=m&&typeof m==='object'?m:null;for(const w of Object.keys(SAY_TEXT)){const t=sayLaneOf(w),r=state.sayMix&&state.sayMix[w];if(t){t.vol=r&&r.v!=null?+r.v:100;t.mute=!!(r&&r.m)}}applyLiveMix();renderTracks();renderMixer()}
  /** Data 1.0.68 (MUS-23): the gain a 📣 lane is heard at RELATIVE to the nom clicks in the preview mixer — the preview plays the
   *  click lane at vol × NOM_PREVIEW_BOOST and a 📣 lane at its file level × vol, so the file keeps the very same balance. */
  /** 1.0.69: นับเข้า lane level relative to the click lane, as the preview plays them */
  function ciRelGain(){const ci=state.tracks.find(t=>t.stem==='countin');if(!ci)return 1;if(ci.mute)return 0;
    const ck=state.tracks.find(t=>t.stem==='click'),ckOn=!!(ck&&!ck.mute&&(+ck.vol||0)>0);return ((+ci.vol||0)/100)/(ckOn?Math.max(0.05,(+ck.vol||100)/100):1)}
  function sayRelGain(w){
    const tr=sayLaneOf(w);if(tr&&tr.mute)return 0;const v=tr&&tr.vol!=null?(+tr.vol)/100:1;if(!(v>0))return 0;
    const ck=state.tracks.find(t=>t.stem==='click'),ckOn=!!(ck&&!ck.mute&&(+ck.vol||0)>0);
    const cv=ckOn?Math.max(0.05,(+ck.vol||100)/100):1;
    return v/(cv*(ckOn?NOM_PREVIEW_BOOST:1))}
  /** ทำดาต้า (1.0.68): the 📣 words are mixed INTO the nom click buffer like the spoken วัน ทู ทรี โฟร์ — no separate files.
   *  Each lane's M and level apply (same balance as the preview). `pad` = song start in the file. Returns {w:count}. */
  function mixSayInto(buf,pad){
    const out={};if(!buf)return out;const sr=buf.sampleRate,total=buf.length/sr;
    const L=buf.getChannelData(0),R=buf.numberOfChannels>1?buf.getChannelData(1):null;
    for(const w of Object.keys(SAY_TEXT)){
      const n=state.markers.filter(m=>m.kind==='say'&&m.w===w&&SAY_VOICE[sayKey(m)]).length;if(!n)continue;
      const g=sayRelGain(w);if(!(g>0))continue;
      const y=makeSayBuf(w,total,pad,sr,g).getChannelData(0);const k=Math.min(y.length,L.length);
      for(let i=0;i<k;i++){const v=y[i];if(v){L[i]+=v;if(R&&R!==L)R[i]+=v}}
      out[w]=n;
    }
    return out}
  /** ▶ one cue on its own (tap the chip) */
  async function playSay(w,v){try{await loadCiVoices();const b=SAY_VOICE[w+(v==='f'?'-f':'')]||SAY_VOICE[w];if(!b)return false;const a=ac();try{await a.resume()}catch(e){}
    const s=a.createBufferSource(),g=a.createGain();g.gain.value=0.9;s.buffer=b;s.connect(g);g.connect(a.destination);s.start();return true}catch(e){return false}}
  function drawMarkers(g){
    g.font='bold 10px NotoThai,sans-serif';const ms=musicStart();
    for(const c of countSpans()){
      const x=(ms+c.start)*state.pxPerSec,w=Math.max(6,(c.end-c.start)*state.pxPerSec);
      g.fillStyle='rgba(255,214,10,.22)';g.fillRect(x,0,w,28);g.fillStyle='#ffd60a';g.fillRect(x,0,2,28);
      g.fillStyle='#ffd60a';g.fillText(c.n===4?'🗣 1234':'🗣 1·2·1234',x+5,24);
    }
    for(const c of saySpans()){
      const x=(ms+c.start)*state.pxPerSec,w=Math.max(6,(c.end-c.start)*state.pxPerSec);
      g.fillStyle='rgba(100,210,255,.25)';g.fillRect(x,0,w,28);g.fillStyle='#64d2ff';g.fillRect(x,0,2,28);g.fillText('📣 '+SAY_TEXT[c.w],x+5,24);
    }
  }
  function markerAtClientX(){return null}
  /* tap-to-align: a tap on beat 1 sets the nom phase (snapped to the nearest attack in the song ±80 ms) */
  function attackNear(tSong){
    const buf=state.mixBuf||(()=>{for(const tr of state.tracks){if(tr.type!=='audio'||!tr.stem||isGuideStem(tr.stem)||!tr.clips[0])continue;const b=state.buffers.get(tr.clips[0].buf);if(b)return b}return null})();
    if(!buf)return tSong;
    const sr=buf.sampleRate,d=buf.getChannelData(0),h=Math.round(0.002*sr),w=Math.round(0.01*sr);
    const a=Math.max(0,Math.round((tSong-0.1)*sr)),z=Math.min(d.length-w,Math.round((tSong+0.1)*sr));
    let best=tSong,bv=0,prev=-1;
    for(let i=a;i<z;i+=h){let q=0;for(let j=i;j<i+w;j+=2)q+=d[j]*d[j];q=Math.sqrt(q/(w/2));if(prev>=0){const r=q-prev;const dist=Math.abs(i/sr-tSong);const sc=r*(1-dist/0.12);if(sc>bv){bv=sc;best=i/sr}}prev=q}
    return Math.abs(best-tSong)<=0.08?best:tSong;
  }
  function tapDownbeat(tSong){
    const t=attackNear(tSong),spb=60/(state.bpm||120);
    let ms=0;try{ms=state.mixBuf?nomMusicStart(state.mixBuf.getChannelData(0),state.mixBuf.sampleRate):0}catch(e){}
    let t0=t;while(t0-2*spb>=ms-spb*0.5)t0-=2*spb;if(t0<0)t0+=2*spb;
    state.t0=Math.round(t0*10000)/10000;nudgeNom(0);renderArrange();return{t0:state.t0,tap:t};
  }
  /** keyboard/button tap while playing: playhead minus what the ear hears late (output latency + mixer block) */
  function tapNow(){const a=ac();const lat=(a.baseLatency||0)+(a.outputLatency||0)+2048/a.sampleRate;return tapDownbeat(Math.max(0,playheadT()-lat-musicStart()))}

  /* ---------- render UI ---------- */
  function renderAll(){syncSayTracks();renderTracks();renderArrange();renderMixer();renderPiano();ui.onProject?.(state)}

  /* Data 1.0.72 — one section: the stem cards ARE the timeline lane heads. Display order + card look come from the stem view
   * (ui.laneOrder / ui.laneDeco); every lane keeps its real track index (data-i / data-ti), so all old handlers, the export
   * and the mix (which walk state.tracks in its own order) are unchanged. */
  function laneOrder(){const n=state.tracks.length;let o=null;try{o=ui.laneOrder?.(state.tracks)}catch(e){o=null}
    if(!Array.isArray(o)||o.length!==n||new Set(o).size!==n||o.some(i=>!(i>=0&&i<n)))o=state.tracks.map((_,i)=>i);return o}
  function laneDeco(tr,i){try{return ui.laneDeco?.(tr,i)||null}catch(e){return null}}
  function laneCls(tr,ti){const dc=laneDeco(tr,ti)||{};return 'lane'+(state.sel.track===ti?' on':'')+(isSayStem(tr.stem)?' saylane':'')+(dc.cls?' '+dc.cls:'')}
  function laneEl(ti){const l=$('lanes');return l?l.querySelector(`.lane[data-ti="${ti}"]`):null}
  /** playhead + count bands follow the real lane heights (cards, compact sub-lanes, short cue rows) */
  function fitLanes(){const lanes=$('lanes'),ph=$('playhead');if(!lanes)return;
    lanes.querySelectorAll('.cband').forEach(el=>el.remove());
    if(ph){ph.style.height='0px';ph.style.height=Math.max(LANE_H,lanes.scrollHeight)+'px'}
    renderCountBlocks()}
  /** re-style lanes in place (no DOM wipe — safe while playing) after a stem-view change such as ส่วนย่อย ▾/▴ */
  function restyleLanes(){renderTracks();fitLanes();const wrap=$('lanesWrap'),box=$('trackHeads');if(wrap&&box)box.scrollTop=wrap.scrollTop}
  function renderTracks(){
    {const mc=typeof document!=='undefined'&&document.getElementById('btnMaxCut');if(mc){mc.classList.toggle('on',!!state.maxCut);mc.setAttribute('aria-pressed',state.maxCut?'true':'false')}
     const dc=typeof document!=='undefined'&&document.getElementById('btnDeepClean');if(dc){dc.classList.toggle('on',!!state.deepClean);dc.setAttribute('aria-pressed',state.deepClean?'true':'false')}}
    const box=$('trackHeads');if(!box)return;box.innerHTML='';
    laneOrder().forEach(i=>{const tr=state.tracks[i],dc=laneDeco(tr,i)||{};
      if(dc.gh)box.insertAdjacentHTML('beforeend',dc.gh); // Data 1.0.72: group header row (same height as its strip in the lanes)
      const el=document.createElement('div');el.className='thead'+(state.sel.track===i?' on':'')+(tr.fineOf?' fine':'')+(dc.cls?' '+dc.cls:'');el.dataset.i=i;if(tr.stem)el.dataset.stem=tr.stem;if(dc.c)el.style.setProperty('--c',dc.c);
      if(tr.fineTip)el.title=tr.fineTip;
      const fineTip=tr.stem==='drums'?'แยกละเอียด — กระเดื่อง สแนร์ ทอม ฉาบ':tr.stem==='guitar'?'แยกละเอียด — ริธึม / โซโล่ (ปิดโซโล่ด้วย M)':'แยกละเอียด — นำ / คอรัส (คุณภาพขึ้นกับเพลง)';
      const fine=(isFineParent(tr)?`<button type="button" class="tb fine" data-fine="${i}" title="${fineTip}">✂</button>`:'')
        +(tr.stem==='backing'&&!hasClapsLane()&&tr.clips&&tr.clips.length?`<button type="button" class="tb claps" data-claps="${i}" title="แยกเสียงปรบมือออกเป็นเลนใหม่ — คอรัสเหลือเฉพาะเสียงร้องประสาน (ปิดเสียงไว้ให้) ปรบมือเปิดไว้">👏</button>`:'');
      const say=isSayStem(tr.stem);if(say){el.classList.add('saylane');el.dataset.say=tr.stem.slice(4)}
      el.innerHTML=`<div class="tn">${dc.ico||''}<i style="background:${tr.color}"></i><input value="${escAttr(tr.name)}" data-rn="${i}"${say?' readonly aria-label="เสียงพูด '+escAttr(tr.name)+'"':''}>${fine}<b>${say?'📣':tr.type==='midi'?'MIDI':'AUD'}</b>
          ${say?'':`<button type="button" class="tb del" data-deltr="${i}" title="ลบแทร็กนี้">✕</button>`}</div>
        <div class="tops">
          <button type="button" class="tb ${tr.mute?'on':''}" data-m="${i}" title="${tr.stem==='click'?'ปิด/เปิดเสียงนอมตอนฟัง':say?'ปิดเสียงพูดเลนนี้ (ไม่ส่งช่องนี้ในไฟล์ดาต้า)':'ปิดเครื่องนี้ (มีผลกับไฟล์ดาต้าด้วย)'}">M</button>
          ${say?`<label class="lvl" title="ระดับเสียงพูด ${escAttr(tr.name)} · ${+tr.vol||0}% (ค่าเดียวกับเฟเดอร์มิกเซอร์ · ไฟล์ดาต้าได้ตามนี้ · แตะสองครั้ง = 100%)"><span aria-hidden="true">🔉</span><input type="range" class="lvr" min="0" max="200" step="1" value="${+tr.vol||0}" data-lvl="${i}" aria-label="ระดับเสียงพูด ${escAttr(tr.name)}"></label>`:`<button type="button" class="tb ${tr.solo?'on':''}" data-s="${i}" title="โซโล่เลนนี้ · นอม/นับเข้ายังดัง · ปิดเสียงเลนใช้ปุ่ม M">S</button>`}
          ${isMusicLane(tr)?`<button type="button" class="tb eqb ${(!eqFlat(tr.eq)||(tr.mute&&(state.maxCut||!eqFlat(tr.cut))))?'on':''}" data-eqo="${i}" title="${tr.mute?'ตัดเสียงที่หลงเหลือเพิ่ม (ต่ำ/กลาง/แหลม)':'EQ ต่ำ/กลาง/แหลม (ได้ทั้งตอนฟังและในไฟล์ดาต้า)'}">🎚</button>`:''}${dc.post||''}
        </div>`;
      box.appendChild(el);
    });
    const wrap=$('lanesWrap');if(wrap)box.scrollTop=wrap.scrollTop;
    // 1.0.72: card state (muted / compact) on the lanes too — in place, no rebuild (safe while playing)
    {const lanes=$('lanes');let moved=false;if(lanes)lanes.querySelectorAll('.lane[data-ti]').forEach(el=>{const ti=+el.dataset.ti,t=state.tracks[ti];if(!t)return;const c=laneCls(t,ti);
      if(c!==el.className){if(c.includes(' svc')!==el.className.includes(' svc'))moved=true;el.className=c}});if(moved)fitLanes()}
    paintFineStatus();
    if(state._eqOpen!=null)paintEqPop();    try{ui.onTracks?.(state)}catch(e){console.warn('onTracks',e)} // Data 1.0.70: 🎚 มุมมองสเต็ม follows every lane change
  }
  /* ---------- 1.0.37 (t320u): per-lane EQ popup — audible lane: tone EQ · muted lane: remove MORE of what is left, per band ---------- */
  function isMusicLane(tr){return tr&&tr.type==='audio'&&tr.stem&&!isAuxStem(tr.stem)&&tr.clips.length}
  const EQB=[['lo','🔈','ต่ำ'],['mid','🔉','กลาง'],['hi','🔊','แหลม']];
  function paintEqPop(){
    let pop=document.getElementById('eqPop');const tr=state.tracks.find(t=>t.id===state._eqOpen);
    if(!tr||!isMusicLane(tr)){if(pop)pop.remove();state._eqOpen=null;return}
    if(!pop){pop=document.createElement('div');pop.id='eqPop';pop.className='eqpop';document.body.appendChild(pop);
      pop.addEventListener('pointerdown',e=>{if(e.target.matches('input[type=range]'))mark()});
      pop.addEventListener('input',e=>{const r=e.target.closest('input[data-band]');if(!r)return;const t=state.tracks.find(x=>x.id===state._eqOpen);if(!t)return;
        const f=r.dataset.field;t[f]={lo:0,mid:0,hi:0,...(t[f]||{})};t[f][r.dataset.band]=+r.value;
        const v=r.parentElement.querySelector('output');if(v)v.textContent=(f==='cut'?'−':(+r.value>0?'+':''))+Math.abs(+r.value)+' dB';
        state.dirty=true;applyLiveMix();const b=document.querySelector(`#trackHeads [data-eqo="${state.tracks.indexOf(t)}"]`);if(b)b.classList.toggle('on',!eqFlat(t.eq)||(t.mute&&!eqFlat(t.cut)))});
      pop.addEventListener('click',e=>{if(e.target.closest('[data-eqx]')){state._eqOpen=null;pop.remove();return}
        if(e.target.closest('[data-eqreset]')){const t=state.tracks.find(x=>x.id===state._eqOpen);if(!t)return;mark();const f=t.mute?'cut':'eq';t[f]={lo:0,mid:0,hi:0};applyLiveMix();renderTracks()}});
    }
    const muted=heardGain(tr,tr.clips[0])<0.25,f=muted?'cut':'eq',vals={lo:0,mid:0,hi:0,...(tr[f]||{})};
    pop.dataset.field=f;pop.dataset.track=tr.id;
    pop.innerHTML=`<div class="eqh"><b>${muted?'✂':'🎚'} ${escAttr(tr.name)}</b><button type="button" class="tb" data-eqx title="ปิด">✕</button></div>
      <div class="eqsub">${muted?(state.maxCut?'✂ ตัดแรงสุดเปิดอยู่ — ตอนนี้ตัด 24 dB ทุกแถบ (ปิดปุ่มแล้วกลับมาใช้ค่าด้านล่าง)':'ปิดอยู่ — ลากเพื่อตัดเสียงที่ยังหลงเหลือเพิ่ม (ตอนฟัง = ไฟล์ดาต้า)'):'ปรับเสียงเครื่องนี้ (ตอนฟัง = ไฟล์ดาต้า)'}</div>`+
      EQB.map(([k,ic,lab])=>`<label class="eqr"><span title="${lab}">${ic} ${lab}</span><input type="range" data-field="${f}" data-band="${k}" min="${muted?0:-24}" max="${muted?24:12}" step="1" value="${+vals[k]||0}"><output>${muted?'−':(+vals[k]>0?'+':'')}${Math.abs(+vals[k]||0)} dB</output></label>`).join('')+
      `<div class="eqf"><button type="button" class="tb" data-eqreset>↺ รีเซ็ต</button></div>`;
    const b=document.querySelector(`#trackHeads [data-eqo="${state.tracks.indexOf(tr)}"]`);
    if(b){const r=b.getBoundingClientRect();pop.style.left=Math.min(innerWidth-270,r.right+6)+'px';pop.style.top=Math.max(8,Math.min(innerHeight-220,r.top-10))+'px'}
  }
  function escAttr(s){return String(s??'').replace(/[&"<>]/g,c=>({'&':'&amp;','"':'&quot;','<':'&lt;','>':'&gt;'}[c]))}

  /** count blocks (+ automatic intro block) — cheap DOM-only, also while playing (1.0.32: blocks didn't show until ■) */
  function renderCountBlocks(){
    const lanes=$('lanes');if(!lanes)return;
    lanes.querySelectorAll('.cblock,.cband,.sblock').forEach(el=>el.remove());
    // 1.0.32: faint full-height band over every lane — the nom lane is often scrolled out of view (blocks looked like "nothing happened")
    {const ms0=musicStart(),H=Math.max(lanes.scrollHeight,lanes.clientHeight);
     for(const c of countSpans()){const d=document.createElement('div');d.className='cband';d.style.left=((ms0+c.start)*state.pxPerSec)+'px';
       d.style.width=Math.max(8,(c.end-c.start)*state.pxPerSec)+'px';d.style.height=H+'px';d.dataset.mid=c.m.id;
       // 1.0.33: chip = drag handle (mouse + touch) · ✕ = remove
       d.innerHTML=`<b class="cgrip" title="ลาก = ย้ายจุดนับ (ติดจังหวะนอม)">⠿ 🗣 ${countWordsLab(c.n===4?4:8,true)}${countPaceLab(c.pace)?' · '+countPaceLab(c.pace):''}<i class="cdel" title="ลบจุดนับ" aria-label="ลบจุดนับ">✕</i></b>`;lanes.appendChild(d)}
     }
    const els=lanes.querySelectorAll('.lane');if(!els.length)return;
    let ti=state.tracks.findIndex(t=>t.stem==='click');
    const lane=ti>=0?laneEl(ti):els[els.length-1];if(!lane)return; // 1.0.72: lanes are in card order → look up by data-ti
    const ms=musicStart(),no=state.nomOpt||{},st=clickStep(),t0=saneT0(state.t0,state.bpm),pace=countPaceNorm(no.countPace);
    if((+no.ci||0)>0&&state.tracks.some(t=>t.stem==='click'||t.stem==='countin')){
      const pre=no.ciMode==='pre';
      const b=document.createElement('div');b.className='cblock intro';
      if(pre){
        // before-song pad: count lane sits at timeline 0 … musicStart
        b.style.left='0px';b.style.width=Math.max(8,ms*state.pxPerSec)+'px';
        b.innerHTML=`<b>🗣 ก่อนเพลง ×${+no.ci}${countPaceLab(pace)?' · '+countPaceLab(pace):''}</b>`;
      }else{
        b.style.left=((ms+t0)*state.pxPerSec)+'px';b.style.width=Math.max(8,countSlots(8,pace,no.meter)*(+no.ci)*st*state.pxPerSec)+'px';
        b.innerHTML=`<b>🗣 นับเข้า ×${+no.ci}${countPaceLab(pace)?' · '+countPaceLab(pace):''}</b>`;
      }
      b.title='นับเข้าอัตโนมัติ — เปลี่ยนที่ "นับเข้า" / จังหวะนับ';lane.appendChild(b);
    }
    for(const c of countSpans()){
      const b=document.createElement('div');b.className='cblock';b.dataset.mid=c.m.id;
      b.style.left=((ms+c.start)*state.pxPerSec)+'px';b.style.width=Math.max(8,(c.end-c.start)*state.pxPerSec)+'px';
      b.innerHTML=`<b>🗣 ${countWordsLab(c.n===4?4:8,false)}${countPaceLab(c.pace)?' · '+countPaceLab(c.pace):''}</b>`;b.title='แตะ = ลบ · ลาก = ย้าย';
      lane.appendChild(b);
    }
    // 1.0.67 📣 spoken cues sit in their own word lane: chip = drag (tap = ฟัง) · ✕ = ลบ
    for(const c of saySpans()){
      const li=state.tracks.findIndex(t=>t.stem==='say-'+c.w),ln=li>=0?laneEl(li):null;if(!ln)continue;
      const b=document.createElement('div');b.className='sblock';b.dataset.sid=c.m.id;
      b.style.left=((ms+c.start)*state.pxPerSec)+'px';b.style.width=Math.max(8,(c.end-c.start)*state.pxPerSec)+'px';
      b.innerHTML=`<b class="sgrip" title="แตะ = ฟัง · ลาก = ย้าย">⠿ ${SAY_TEXT[c.w]}${c.m.v==='f'?' ♀':''}<i class="sdel" title="ลบคำพูด" aria-label="ลบ ${SAY_TEXT[c.w]}">✕</i></b>`;ln.appendChild(b);
    }
  }
  function renderArrange(opt){
    opt=opt||{};
    // While playing: NEVER rebuild lanes/canvases (MUSE-smooth — any DOM wipe = stutter)
    if(state.playing&&!opt.force){
      try{
        const lanes=$('lanes');
        if(lanes)lanes.querySelectorAll('.lane').forEach(el=>el.classList.toggle('on',state.sel.track===+el.dataset.ti));
        renderMasterWave();
      }catch(e){}
      return;
    }
    clearTimeout(state._arrDeb);state._arrDeb=null;
    const lanes=$('lanes'),ruler=$('ruler');if(!lanes)return;
    const W=Math.max(1200,Math.ceil((dur()+4)*state.pxPerSec));
    lanes.style.width=W+'px';
    // ruler
    if(ruler){
      const dpr=devicePixelRatio||1;ruler.style.width=W+'px';ruler.width=Math.round(W*dpr);ruler.height=Math.round(28*dpr);
      const g=ruler.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);
      g.fillStyle='#0a0c0f';g.fillRect(0,0,W,28);
      g.font='11px JetMono,monospace';g.fillStyle='#7a8490';
      // beat ticks follow the nom grid (t0), bar 1 = first nom downbeat
      const bs=beatSec(),o=musicStart()+(+state.t0||0),b0=-Math.floor(o/bs);
      for(let b=b0;(o+b*bs)<=dur()+4;b++){
        const x=(o+b*bs)*state.pxPerSec;if(x<0)continue;const bar=((b%4)+4)%4===0;
        g.fillStyle=bar?'#9aa3ad':'#3a4450';g.fillRect(x,bar?10:16,1,bar?18:12);
        if(bar&&b>=0){g.fillStyle='#8a949e';g.fillText(String(1+b/4|0),x+4,12)}
      }
      drawMarkers(g);
    }
    const phKeep=$('playhead');
    lanes.innerHTML='';
    // Playhead lives inside .lanes so it scrolls with tracks and spans full height
    const ph=phKeep||document.createElement('div');ph.id='playhead';ph.className='playhead';
    lanes.appendChild(ph);
    laneOrder().forEach(ti=>{const tr=state.tracks[ti],dc=laneDeco(tr,ti)||{};
      if(dc.gl)lanes.insertAdjacentHTML('beforeend',dc.gl); // Data 1.0.72: group strip, same height as its header
      const lane=document.createElement('div');lane.className=laneCls(tr,ti);lane.dataset.ti=ti;if(tr.stem)lane.dataset.stem=tr.stem;if(isSayStem(tr.stem))lane.dataset.say=tr.stem.slice(4);
      if(tr.type==='audio'){
        tr.clips.forEach(c=>{
          const x=c.start*state.pxPerSec,w=Math.max(4,c.dur*state.pxPerSec);
          const clip=document.createElement('div');clip.className='clip'+(state.sel.clip===c.id?' sel':'');
          clip.style.left=x+'px';clip.style.width=w+'px';clip.style.background=tr.color+'33';clip.style.borderColor=tr.color;
          clip.dataset.cid=c.id;clip.dataset.ti=ti;
          const cv=document.createElement('canvas');cv.className='cw';clip.appendChild(cv);
          const wk=waveKey(c,tr.color,w),wu=waveImgCache.get(wk);
          if(wu){const im=new Image();im.className='cw';im.alt='';im.decoding='async';im.draggable=false;im.src=wu;cv.replaceWith(im)}
          const lab=document.createElement('span');lab.className='clab';lab.textContent=c.name||tr.name;clip.appendChild(lab);
          if(!isSayStem(tr.stem)){const hL=document.createElement('i');hL.className='hndl L';clip.appendChild(hL);
          const hR=document.createElement('i');hR.className='hndl R';clip.appendChild(hR)}
          lane.appendChild(clip);
          if(!wu)requestAnimationFrame(()=>{drawClipWave(cv,c,tr.color,1);waveToImg(cv,waveKey(c,tr.color,w))});
        });
      }else{
        // MIDI blocks overview
        tr.notes.forEach(n=>{
          const x=n.t*state.pxPerSec,w=Math.max(3,n.d*state.pxPerSec);
          const y=((84-n.n)/48)*100+10;
          const note=document.createElement('div');note.className='mblock';note.style.cssText=`left:${x}px;width:${w}px;top:${y}px;background:${tr.color}`;
          lane.appendChild(note);
        });
      }
      lanes.appendChild(lane);
    });
    fitLanes(); // 1.0.72: real heights (was tracks × 120 px) — also draws the count/cue blocks
    paintSec(); // 1.0.77 selected section
    renderPlayhead(playheadT());
    renderMasterWave();
  }

  // MUSE-style: one continuous full-song wave (always from mixBuf / loudest bed)
  function renderMasterWave(){
    const cv=$('masterWave');if(!cv)return;
    const wrap=cv.parentElement;if(!wrap)return;
    let buf=state.mixBuf;
    if(!buf){
      for(const tr of state.tracks){
        if(tr.type!=='audio'||!tr.clips[0]||isGuideStem(tr.stem))continue;
        buf=state.buffers.get(tr.clips[0].buf);if(buf)break;
      }
    }
    const W=Math.max(1200,Math.ceil((dur()+4)*state.pxPerSec));
    const h=wrap.clientHeight||72,dpr=safeDpr(W,h);
    cv.style.width=W+'px';cv.width=Math.round(W*dpr);cv.height=Math.round(h*dpr);
    const g=cv.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);
    g.fillStyle='#0a0e14';g.fillRect(0,0,W,h);
    if(!buf){g.fillStyle='#445';g.font='12px NotoThai,sans-serif';g.fillText('ยังไม่มีเพลง — ลากไฟล์แยก AI หรือนำเข้าช่องจากไฟล์',12,h/2+4);return}
    let pk=state._mixPeaks;
    if(!pk||state._mixPeaksFor!==buf||pk.length<2){pk=peaksOf(buf);state._mixPeaks=pk;state._mixPeaksFor=buf}
    const mid=h/2,pad=3;
    // master spans the whole timeline (dur()+4 s) — map pixels to the buffer's own seconds
    const wBuf=Math.max(1,Math.min(W,Math.round(buf.duration*state.pxPerSec)));
    const {env}=waveEnvelope(pk,0,1,wBuf);
    const amp=mid-pad;
    g.beginPath();g.moveTo(0,mid);
    for(let x=0;x<wBuf;x++)g.lineTo(x,mid-env[x]*amp);
    for(let x=wBuf-1;x>=0;x--)g.lineTo(x,mid+env[x]*amp);
    g.closePath();
    g.fillStyle='rgba(61,186,138,.45)';g.fill();
    g.strokeStyle='#3dba8a';g.lineWidth=1;g.stroke();
    // playhead mark on master
    const t=playheadT();
    g.fillStyle='var(--play,#ff6b3d)';g.fillStyle='#ff6b3d';
    g.fillRect(Math.max(0,t)*state.pxPerSec-1,0,2,h);
  }

  // 1.0.33 scroll jank: a big live <canvas> per clip (song length × px/s wide) is re-uploaded to the
  // compositor on every scroll frame (Canvas2DResourceProvider::ProduceCanvasResource ≈ 50 ms/frame on a
  // slow PC). Waveforms never change while shown, so we draw once, freeze to a cached PNG <img> (tiled and
  // rastered once by the compositor) and reuse it on every re-render of the lanes.
  const waveImgCache=new Map();
  function waveKey(c,color,w){return [c.buf,(+c.offset||0).toFixed(4),(+c.dur||0).toFixed(4),Math.round(w),color,(c.peaks&&c.peaks.length)||0].join('|')}
  function waveToImg(cv,key){
    if(!cv||!cv.isConnected||!cv.width||!cv.toBlob)return;
    try{cv.toBlob(b=>{
      if(!b)return;const url=URL.createObjectURL(b);
      waveImgCache.set(key,url);
      if(waveImgCache.size>96){const k0=waveImgCache.keys().next().value;URL.revokeObjectURL(waveImgCache.get(k0));waveImgCache.delete(k0)}
      if(!cv.isConnected)return;
      const im=new Image();im.className='cw';im.alt='';im.draggable=false;im.src=url;
      (im.decode?im.decode():Promise.resolve()).catch(()=>{}).then(()=>{if(cv.isConnected){im.style.cssText=cv.style.cssText;cv.replaceWith(im)}});
    },'image/png')}catch(e){}
  }
  function drawClipWave(cv,clip,color,waveZoom){
    const parent=cv.parentElement;if(!parent)return;
    const w=parent.clientWidth||Math.round(clip.dur*state.pxPerSec),h=parent.clientHeight||100;
    if(w<2)return;const dpr=safeDpr(w,h);
    cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr);cv.style.width=w+'px';cv.style.height=h+'px';
    const g=cv.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);
    g.clearRect(0,0,w,h);
    let pk=clip.peaks;
    if(!pk||!(pk.length>=2)){
      const buf0=state.buffers.get(clip.buf);
      if(buf0){pk=peaksOf(buf0);clip.peaks=pk}
    }
    if(!pk||!(pk.length>=2))return;
    const z=clamp(+(waveZoom||1),0.5,8);
    const mid=h/2,pad=2;
    const buf=state.buffers.get(clip.buf);const total=buf?buf.duration:clip.dur;
    const a0=clip.offset/total,a1=(clip.offset+clip.dur)/total;
    const {env,ref}=waveEnvelope(pk,a0,a1,w);
    const amp=(mid-pad)*z;
    // centre line always visible so a silent stretch reads as "no sound", not "broken"
    g.globalAlpha=.5;g.fillStyle=color;g.fillRect(0,mid-0.5,w,1);
    if(!(ref>1e-3)){ // whole clip below −60 dBFS
      g.globalAlpha=.75;g.fillStyle='#9aa4b0';g.font='11px NotoThai,sans-serif';
      g.fillText('AI ไม่พบเสียงเครื่องนี้ในช่วงนี้',8,mid-6);
      if(!(ref>1e-6)){g.globalAlpha=1;return}
    }
    const y=x=>Math.min(mid-pad,env[x]*amp);
    g.beginPath();g.moveTo(0,mid);
    for(let x=0;x<w;x++)g.lineTo(x,mid-y(x));
    for(let x=w-1;x>=0;x--)g.lineTo(x,mid+y(x));
    g.closePath();
    g.globalAlpha=.55;g.fillStyle=color;g.fill();
    g.beginPath();
    for(let x=0;x<w;x++){const yy=mid-y(x);if(x)g.lineTo(x,yy);else g.moveTo(x,yy)}
    g.globalAlpha=.95;g.strokeStyle=color;g.lineWidth=1;g.stroke();
    g.globalAlpha=1;
  }

  function renderPlayhead(t){
    const x=(Math.max(0,t)*state.pxPerSec)+'px';
    const ph=$('playhead');if(ph)ph.style.left=x;
    const mph=$('masterPh');if(mph)mph.style.left=x;
  }

  function eqLabel(v){v=+v||0;return (v>0?'+':'')+v}
  function renderMixer(){
    const box=$('mixer');if(!box)return;box.innerHTML='';
    state.tracks.forEach((tr,i)=>{
      const el=document.createElement('div');el.className='strip';el.dataset.i=i;
      const labBg=tr.color||'#85909b';
      el.classList.toggle('muted',!!tr.mute);
      const kind=mxKindFrom(tr.stem,tr.name),mode=mx13Resolve(tr.eq13,kind),showEq=tr.type==='audio'&&kind!=='click';
      el.innerHTML=`<div class="lab" style="background:${labBg}" title="${escAttr(tr.name)}">${tr.name}</div>
        <div class="fader-wrap"><input class="fader" type="range" min="0" max="200" value="${tr.vol}" data-vol="${i}" title="ระดับ ${escAttr(tr.name)} — ไฟล์ดาต้าได้ตามที่ได้ยิน"></div>
        <span class="fader-val">${tr.vol}${tr.mute?' ·ปิด':''}</span>
        ${showEq?`<select class="mx13eq" data-eq13="${i}" aria-label="EQ ${escAttr(tr.name)}">${EQ_MODES.map(([v,l])=>`<option value="${v}"${mode===v?' selected':''}>${l}</option>`).join('')}</select>`:''}`;
      box.appendChild(el);
    });
    syncMx13Bar();
  }
  function syncMx13Bar(){
    const bar=$('mx13bar');if(!bar)return;
    const mx=state.mx13||(state.mx13={ab:1,duck:1,duckDb:DUCK.db});
    mx.duckDb=Math.max(0,Math.min(6,+mx.duckDb||0));
    const b=bar.querySelector('[data-ab]');
    if(b){b.textContent=mx.ab?'ปรับแล้ว':'ต้นฉบับ';b.classList.toggle('on',!!mx.ab);b.setAttribute('aria-pressed',mx.ab?'true':'false')}
    const c=bar.querySelector('[data-duck]');if(c&&document.activeElement!==c)c.checked=!!mx.duck;
    const r=bar.querySelector('[data-amt]');if(r&&document.activeElement!==r)r.value=String(mx.duckDb);
    const n=bar.querySelector('[data-amtv]');if(n)n.textContent=String(mx.duckDb);
    const sum=$('mixerFoldSum');
    if(sum)sum.textContent=(mx.ab?'ปรับแล้ว':'ต้นฉบับ')+' · '+(mx.duck?('ดัก '+mx.duckDb+' dB'):'ไม่ดัก');
  }

  /* piano roll */
  function renderPiano(){
    const roll=$('pianoRoll');if(!roll)return;
    const tr=state.tracks[state.sel.track];
    const show=!!(tr&&tr.type==='midi');
    roll.hidden=!show;
    roll.classList.toggle('on',show);
    ui.onTransport?.(state);
    const instSel=$('midiInst');
    if(instSel){
      if(!instSel.options.length){
        instSel.innerHTML=MIDI_INST.map(x=>`<option value="${x.id}">${x.name}</option>`).join('');
      }
      if(show)instSel.value=tr.inst||'keys';
    }
    if(!show)return;
    const grid=$('pianoGrid'),keys=$('pianoKeys');
    const W=Math.max(1200,Math.ceil((dur()+4)*state.pxPerSec));
    const keyH=14,midiLo=36,midiHi=84,rows=midiHi-midiLo;
    keys.innerHTML='';grid.innerHTML='';grid.style.width=W+'px';grid.style.height=(rows*keyH)+'px';
    for(let n=midiHi-1;n>=midiLo;n--){
      const k=document.createElement('div');k.className='pkey'+(NOTES[n%12].includes('#')?' blk':'');k.style.height=keyH+'px';
      k.textContent=NOTES[n%12]+(Math.floor(n/12)-1);k.dataset.n=n;keys.appendChild(k);
    }
    // grid lines
    const cv=document.createElement('canvas');cv.width=W;cv.height=rows*keyH;grid.appendChild(cv);
    const g=cv.getContext('2d');g.fillStyle='#10141a';g.fillRect(0,0,W,cv.height);
    for(let n=0;n<rows;n++){
      const black=NOTES[(midiHi-1-n)%12].includes('#');
      g.fillStyle=black?'#0c0f14':'#12171e';g.fillRect(0,n*keyH,W,keyH);
      g.strokeStyle='#1a222b';g.beginPath();g.moveTo(0,(n+1)*keyH);g.lineTo(W,(n+1)*keyH);g.stroke();
    }
    const bs=beatSec();
    for(let b=0;b*bs<=dur()+4;b++){const x=b*bs*state.pxPerSec;g.strokeStyle=b%4===0?'#2a3848':'#1a222b';g.beginPath();g.moveTo(x,0);g.lineTo(x,cv.height);g.stroke()}
    tr.notes.forEach(n=>{
      const el=document.createElement('div');el.className='pnote'+(state.sel.notes.includes(n.id)?' sel':'');
      el.style.left=(n.t*state.pxPerSec)+'px';el.style.width=Math.max(4,n.d*state.pxPerSec)+'px';
      el.style.top=((midiHi-1-n.n)*keyH)+'px';el.style.height=(keyH-2)+'px';el.dataset.id=n.id;
      grid.appendChild(el);
    });
  }

  /** 1.0.37 (t320u): M changes ONLY the clicked lane (header or mixer). The page just mirrors it into the recipe chips —
   *  it no longer re-applies every chip over all lanes (that flipped คอรัส/นำ and other lanes on/off by themselves). */
  function toggleLaneMute(i){
    const tr=state.tracks[i];if(!tr)return;
    if(tr.stem==='click'&&ui.onNomMute){ui.onNomMute(!tr.mute);return}
    mark();tr.mute=!tr.mute;if(state.playOnly)state.playOnly=null;applyLiveMix();renderTracks();renderMixer();
    if(isSayStem(tr.stem))ui.onSayMix?.();
    if(tr.stem&&!isAuxStem(tr.stem))ui.onStemMute?.(tr.stem,tr.mute);
  }
  /* events wiring */
  function bind(){
    document.addEventListener('pointerdown',e=>{if(state._eqOpen!=null&&!e.target.closest('#eqPop,[data-eqo]')){state._eqOpen=null;document.getElementById('eqPop')?.remove()}});
    loadMasterVol();
    const mEl=$('masterVol');
    if(mEl)mEl.addEventListener('input',()=>setMasterVol(mEl.value));
    const mRst=$('btnMasterReset');
    if(mRst)mRst.addEventListener('click',()=>setMasterVol(100));
    $('btnPlay').onclick=()=>{
      if(state.playing){
        stopPlay();renderPlayhead(state.offset);return
      }
      // if parked at/past the end, restart from 0 (DAW-style)
      if(state.offset>=dur()-0.05)state.offset=0;
      state.playOnly=null;
      startPlay();
      renderTracks();renderMixer();
    };
    // Collapsible mixer — more room for tall waveforms
    const foldMix=$('btnMixerFold'), mixWrap=$('mixerWrap');
    if(foldMix&&mixWrap){
      let fold=true;
      try{fold=localStorage.getItem('ssd-mixfold')!=='0'}catch(e){}
      mixWrap.classList.toggle('folded',fold);
      foldMix.setAttribute('aria-expanded',fold?'false':'true');
      const c=$('mixerChev');if(c)c.textContent=fold?'▸':'▾';
      foldMix.onclick=()=>{
        const on=mixWrap.classList.toggle('folded');
        foldMix.setAttribute('aria-expanded',on?'false':'true');
        const ch=$('mixerChev');if(ch)ch.textContent=on?'▸':'▾';
        try{localStorage.setItem('ssd-mixfold',on?'1':'0')}catch(e){}
      };
    }
    $('btnStop').onclick=()=>{stopPlay();state.offset=0;renderPlayhead(0);ui.onTransport?.(state)};
    $('btnRec').onclick=()=>toggleRecord();
    $('btnUndo').onclick=undo;$('btnRedo').onclick=redo;
    $('btnSplit').onclick=()=>{state.tool='split';syncTools();splitAt(state.offset)};
    $('btnSelect').onclick=()=>{state.tool='select';syncTools()};
    $('btnDraw').onclick=()=>{
      state.tool='draw';syncTools();
      const tr=state.tracks[state.sel.track];
      if(!tr||tr.type!=='midi'){
        const inst=(($('midiInst')||{}).value)||'keys';
        ensureMidiInst(inst);
        ui.toast?.('เปิดแทร็ก MIDI · '+instOf(state.tracks[state.sel.track]).name+' — วาดโน้ตได้เลย');
      }
    };
    const btnCopy=$('btnCopy');if(btnCopy)btnCopy.onclick=()=>copySelected(false);
    const btnCut=$('btnCut');if(btnCut)btnCut.onclick=()=>copySelected(true);
    const btnPaste=$('btnPaste');if(btnPaste)btnPaste.onclick=()=>pasteClipboard();
    const midiInst=$('midiInst');
    if(midiInst){
      midiInst.onchange=()=>{
        const id=midiInst.value;
        const tr=state.tracks[state.sel.track];
        if(tr&&tr.type==='midi'){
          mark();tr.inst=id;const meta=instOf(tr);tr.name='MIDI · '+meta.name;tr.color=meta.color;
          renderAll();previewNote(60);
        }else ensureMidiInst(id);
      };
    }
    $('chkMetro').onchange=e=>{
      // Toggle นอม anytime without rebuilding the whole timeline (avoids click bursts / disappearing)
      state.metro=!!e.target.checked;
      setNomAudible(state.metro);
    };
    try{
      const saved=localStorage.getItem('ssd-metro');
      if(saved==='0'||saved==='1'){
        const on=saved==='1';state.metro=on;
        const el=$('chkMetro');if(el)el.checked=on;
      }
    }catch(e){}
    
    {const sn=$('chkSnap');if(sn)sn.onchange=e=>state.snap=e.target.checked;}
    $('bpm').onchange=e=>{mark();state.bpm=Math.round(clamp(+e.target.value||120,40,240)*1000)/1000;renderArrange()};
    $('zoom').oninput=e=>{
      state.pxPerSec=+e.target.value;
      if(state.playing){renderMasterWave();renderPlayhead(playheadT());return}
      renderArrange();renderPiano();
    };
    const nomVolEl=$('nomVol');
    if(nomVolEl){
      try{const nv=+localStorage.getItem('ssd-nomvol');if(nv>0){state.nomVol=nv;nomVolEl.value=String(nv)}}catch(e){}
      if(state.nomVol==null)state.nomVol=+nomVolEl.value||140;
      nomVolEl.oninput=e=>setNomVol(e.target.value);
    }else if(state.nomVol==null)state.nomVol=140;
    $('btnAddAud').onclick=()=>{mark();addAudioTrack();state.sel.track=state.tracks.length-1;renderAll();ui.toast?.('เพิ่มช่องเสียงแล้ว — ดับเบิลคลิกเลนหรือกดนำเข้าไฟล์')};
    $('btnAddMidi').onclick=()=>{
      mark();
      const inst=(($('midiInst')||{}).value)||'keys';
      ensureMidiInst(inst);
      ui.toast?.('เพิ่ม MIDI · '+instOf(state.tracks[state.sel.track]).name);
    };
    const fNew=$('fAudNew');
    if(fNew)fNew.onchange=async e=>{
      const f=e.target.files[0];e.target.value='';if(!f)return;
      try{
        const t=addAudioTrack(f.name.replace(/\.[^.]+$/,''));
        state.sel.track=state.tracks.length-1;
        await importAudioToTrack(state.tracks.length-1,f,state.offset);
        ui.toast?.('เพิ่มช่องจากไฟล์แล้ว');
      }catch(_){}
    };
    $('btnDel').onclick=deleteSelected;
    $('btnSave').onclick=()=>saveProject();
    {const ex=$('btnExportProj');if(ex)ex.onclick=()=>exportProjectFile();}
    $('btnLoad').onclick=()=>$('fileProj').click();
    $('fileProj').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(f)await loadProjectFile(f)};
    $('btnMixdown').onclick=()=>mixdown();
    $('btnNew').onclick=()=>{if(!state.dirty||confirm('เริ่มโปรเจกต์ใหม่?'))newProject()};

    $('trackHeads').onclick=e=>{
      const fine=e.target.closest('[data-fine]');if(fine){fineSplit(+fine.dataset.fine);return}
      const clp=e.target.closest('[data-claps]');if(clp){splitClaps(+clp.dataset.claps).catch(err=>console.warn('claps',err));return}
      const eqo=e.target.closest('[data-eqo]');if(eqo){const t=state.tracks[+eqo.dataset.eqo];state._eqOpen=state._eqOpen===t.id?null:t.id;if(state._eqOpen==null)document.getElementById('eqPop')?.remove();else paintEqPop();return}
      const del=e.target.closest('[data-deltr]');if(del){const tr=state.tracks[+del.dataset.deltr];if(tr&&confirm('ลบแทร็ก「'+tr.name+'」?'))deleteTrack(+del.dataset.deltr);return}
      const wz=e.target.closest('[data-wz]');if(wz){setTrackWaveZoom(+wz.dataset.wz,+wz.dataset.d);return}
      const m=e.target.closest('[data-m]');if(m){const i=+m.dataset.m,trm=state.tracks[i];
        toggleLaneMute(i);return}
      const s=e.target.closest('[data-s]');if(s){mark();const i=+s.dataset.s;state.tracks[i].solo=!state.tracks[i].solo;if(state.playOnly)state.playOnly=null;applyLiveMix();renderTracks();renderMixer();
        try{ui.toast?.(state.tracks[i].solo?'🎙 โซโล่「'+state.tracks[i].name+'」· นอม/นับยังดัง · ปิดเสียงเลนกด M':'ปิดโซโล่แล้ว',1800)}catch(x){}return}
      const th=e.target.closest('.thead');if(th&&!e.target.closest('input,button')){
        state.sel.track=+th.dataset.i;
        // Don't renderAll while playing — selection class only
        renderTracks();
        try{
          const lanes=$('lanes');
          if(lanes)lanes.querySelectorAll('.lane').forEach(el=>el.classList.toggle('on',state.sel.track===+el.dataset.ti));
        }catch(e){}
        renderPiano();
      }
    };
    const lrEl=$('chkListenLR');
    if(lrEl){
      try{state.listenLR=localStorage.getItem('ssd-listenlr')==='1';lrEl.checked=!!state.listenLR}catch(e){}
      lrEl.onchange=e=>{
        state.listenLR=!!e.target.checked;
        try{localStorage.setItem('ssd-listenlr',state.listenLR?'1':'0')}catch(err){}
        // pick nom side from recipe if present
        const nomSel=document.getElementById('rNom');
        if(nomSel)state.nomSide=nomSel.value==='L'?'L':'R';
        // Mixer reads listenLR live — never restart playback
        state._pull?.rewind?.();
      };
    }
    const nomSel=document.getElementById('rNom');
    if(nomSel){
      state.nomSide=nomSel.value==='L'?'L':'R';
      nomSel.addEventListener('change',()=>{
        state.nomSide=nomSel.value==='L'?'L':'R';
        // Live flag only — startPlay here caused freeze on every menu change
        state._pull?.rewind?.();
      });
    }
    $('trackHeads').onchange=e=>{const rn=e.target.closest('[data-rn]');if(rn){state.tracks[+rn.dataset.rn].name=rn.value;renderMixer()}};

    /* Data 1.0.74: level slider on the 📣 cue-lane heads — the SAME tr.vol the mixer fader edits (and the nom-channel mix reads) */
    {const th=$('trackHeads');
     const setLvl=(el,v)=>{const ti=+el.dataset.lvl,tr=state.tracks[ti];if(!tr||!isSayStem(tr.stem))return;v=Math.max(0,Math.min(200,Math.round(+v)));
       tr.vol=v;state.dirty=true;applyLiveMix();ui.onSayMix?.();ui.onProject?.(state);
       const lb=el.closest('.lvl');if(lb)lb.title=lb.title.replace(/· \d+%/,'· '+v+'%');
       const f=document.querySelector('#mixer .fader[data-vol="'+ti+'"]');if(f){f.value=String(v);const lab=f.closest('.strip')?.querySelector('.fader-val');if(lab)lab.textContent=String(v)+(tr.mute?' ·ปิด':'')}};
     th.addEventListener('input',e=>{const r=e.target.closest('input[data-lvl]');if(r)setLvl(r,r.value)});
     th.addEventListener('dblclick',e=>{const r=e.target.closest('input[data-lvl]');if(r){r.value='100';setLvl(r,100)}})}
    $('mixer').oninput=e=>{
      const i=+e.target.dataset.i;
      if(e.target.dataset.vol!=null){
        const ti=+e.target.dataset.vol,tr=state.tracks[ti];if(!tr)return;
        const v=+e.target.value;
        if(tr.stem==='click'){
          tr.vol=v;state.nomVol=v;state.dirty=true;applyLiveMix();
          try{localStorage.setItem('ssd-nomvol',String(v))}catch(e){}
          const nv=$('nomVol');if(nv)nv.value=String(v);
        }else{tr.vol=v;state.dirty=true;applyLiveMix();if(isSayStem(tr.stem))ui.onSayMix?.()}
        ui.onProject?.(state);
        {const hs=document.querySelector('#trackHeads input[data-lvl="'+ti+'"]');if(hs&&isSayStem(tr.stem)){hs.value=String(v);const lb=hs.closest('.lvl');if(lb)lb.title=lb.title.replace(/· \d+%/,'· '+(v|0)+'%')}}
        const strip=e.target.closest('.strip');const lab=strip&&strip.querySelector('.fader-val');
        if(lab)lab.textContent=String(v|0);
      }
      if(e.target.dataset.eq){
        const k=e.target.dataset.eq;state.tracks[i].eq[k]=+e.target.value;
        const b=e.target.parentElement&&e.target.parentElement.querySelector('[data-eqv="'+k+'"]');
        if(b)b.textContent=eqLabel(e.target.value);
        try{
          const live=state.live&&state.live.get(state.tracks[i].id);
          if(live&&live[k])live[k].gain.setTargetAtTime(+e.target.value,ac().currentTime,0.02);
        }catch(err){}
      }
      if(e.target.dataset.rev!=null){
        const ti=+e.target.dataset.rev;state.tracks[ti].rev=+e.target.value/100;applyLiveMix();
        const b=e.target.parentElement&&e.target.parentElement.querySelector('[data-eqv="rv"]');
        if(b)b.textContent=String(e.target.value|0);
      }
    };
    const mxBar=$('mx13bar');
    if(mxBar){
      mxBar.addEventListener('click',e=>{
        const b=e.target.closest('[data-ab]');if(!b)return;
        state.mx13.ab=state.mx13.ab?0:1;state.dirty=true;syncMx13Bar();applyLiveMix();
      });
      mxBar.addEventListener('change',e=>{
        if(e.target.dataset.duck==null)return;
        state.mx13.duck=e.target.checked?1:0;state.dirty=true;syncMx13Bar();applyLiveMix();
      });
      mxBar.addEventListener('input',e=>{
        if(e.target.dataset.amt==null)return;
        state.mx13.duckDb=+e.target.value;
        const n=mxBar.querySelector('[data-amtv]');if(n)n.textContent=e.target.value;
        state.dirty=true;syncMx13Bar();applyLiveMix();
      });
    }
    $('mixer').onchange=e=>{
      if(e.target.dataset.eq13==null)return;
      const tr=state.tracks[+e.target.dataset.eq13];if(!tr)return;
      tr.eq13=e.target.value;state.dirty=true;applyLiveMix();
    };
    $('mixer').onclick=e=>{
      const m=e.target.closest('[data-m]');if(m){toggleLaneMute(+m.dataset.m);return}
      const s=e.target.closest('[data-s]');if(s){mark();const i=+s.dataset.s;state.tracks[i].solo=!state.tracks[i].solo;if(state.playOnly)state.playOnly=null;applyLiveMix();renderTracks();renderMixer();
        try{ui.toast?.(state.tracks[i].solo?'🎙 โซโล่「'+state.tracks[i].name+'」· นอม/นับยังดัง · ปิดเสียงเลนกด M':'ปิดโซโล่แล้ว',1800)}catch(x){}return}
    };

    // arrange interactions + draggable red playhead
    const wrap=$('lanesWrap');
    const timeFromClientX=(clientX)=>{
      const lanes=$('lanes');if(!lanes)return 0;
      const rect=lanes.getBoundingClientRect();
      return clamp((clientX-rect.left)/state.pxPerSec,0,Math.max(dur(),rect.width/state.pxPerSec)); // rect moves with the scroll · no song → still the clicked time
    };
    // 1.0.77 ▭ section select: drag = bars (snapped to the nom bar grid) · tap = that bar · double-click = between markers
    let secSwallow=0;
    wrap.addEventListener('pointerdown',e=>{
      if(!state.secArm||(e.button!=null&&e.button!==0))return;
      if(e.target&&e.target.closest?.('#playhead'))return;
      e.preventDefault();e.stopImmediatePropagation();
      const t0=timeFromClientX(e.clientX),pid=e.pointerId,x0=e.clientX;let moved=false;
      const mv=ev=>{if(ev.pointerId!==pid)return;if(Math.abs(ev.clientX-x0)>4)moved=true;if(moved)selectSection(t0,timeFromClientX(ev.clientX))};
      const up=ev=>{if(ev.pointerId!==pid)return;removeEventListener('pointermove',mv);removeEventListener('pointerup',up);removeEventListener('pointercancel',up);secSwallow=performance.now();
        if(!moved){const a=snapBarT(t0,'floor');selectSection(a,a+barAt(a+1e-3))}};
      addEventListener('pointermove',mv);addEventListener('pointerup',up);addEventListener('pointercancel',up);
    },true);
    wrap.addEventListener('click',e=>{if(state.secArm||performance.now()-secSwallow<400){e.preventDefault();e.stopImmediatePropagation()}},true);
    wrap.addEventListener('dblclick',e=>{if(!state.secArm)return;e.preventDefault();e.stopImmediatePropagation();selectBetweenMarkers(timeFromClientX(e.clientX))},true);
    let phDrag=null;
    const nearPlayhead=(clientX)=>{
      const t=timeFromClientX(clientX),ph=playheadT();
      // ~14px hit slop so grabbing the red line doesn't grab the clip under it
      return Math.abs(t-ph)<=(14/Math.max(1,state.pxPerSec));
    };
    const phMove=e=>{
      if(!phDrag)return;
      e.preventDefault();
      phDrag.moved=true;
      // Visual only while dragging — audio jumps once on release (avoids stutter every pixel)
      scrubTo(timeFromClientX(e.clientX),{snap:false,dragging:true,visualOnly:!!phDrag.wasPlaying});
    };
    const phUp=()=>{
      if(!phDrag)return;
      const was=phDrag.wasPlaying;
      const t=state._scrubUI!=null?state._scrubUI:state.offset;
      phDrag=null;
      window.removeEventListener('pointermove',phMove);
      window.removeEventListener('pointerup',phUp);
      window.removeEventListener('pointercancel',phUp);
      // Commit audio seek once (clears _scrubUI)
      scrubTo(t,{snap:false});
      if(was&&!state.playing){/* softReseed/stop edge */}
    };
    const startPhDrag=(e)=>{
      e.preventDefault();e.stopPropagation();
      phDrag={wasPlaying:!!state.playing,pid:e.pointerId,moved:false};
      try{(e.target||wrap).setPointerCapture?.(e.pointerId)}catch(_){}
      // First touch: visual if already playing (keep music going until release)
      scrubTo(timeFromClientX(e.clientX),{snap:false,dragging:true,visualOnly:!!state.playing});
      window.addEventListener('pointermove',phMove,{passive:false});
      window.addEventListener('pointerup',phUp);
      window.addEventListener('pointercancel',phUp);
    };
    wrap.addEventListener('pointerdown',e=>{
      if(e.button!=null&&e.button!==0)return;
      if(ui.countArmed?.()||ui.tapArmed?.()||ui.sayArmed?.())return;
      if(e.target&&(e.target.closest?.('.sgrip,.sblock,.sdel')))return;
      if(e.target&&(e.target.id==='playhead'||e.target.closest?.('#playhead'))){startPhDrag(e);return}
      // Click near the red line → scrub, never move the clip under it
      if(nearPlayhead(e.clientX)&&!e.target.closest('.hndl')){startPhDrag(e);return}
    });
    // Ruler / master-wave drag/click seeks (MUSE-style main wave)
    const rulerWrap=document.querySelector('.ruler-wrap');
    if(rulerWrap){
      rulerWrap.style.cursor='ew-resize';
      rulerWrap.addEventListener('pointerdown',e=>{
        if(e.button!=null&&e.button!==0)return;
        if(ui.countArmed?.()){e.preventDefault();e.stopPropagation();const t=timeFromClientX(e.clientX)-musicStart();toggleCountAt(t,ui.countN?.()||8,ui.countPace?.()||1);return}
        if(ui.tapArmed?.()){e.preventDefault();e.stopPropagation();ui.onTapAt?.(tapDownbeat(timeFromClientX(e.clientX)-musicStart()));return}
        if(ui.sayArmed?.()){e.preventDefault();e.stopPropagation();sayTap(timeFromClientX(e.clientX)-musicStart());return}
        startPhDrag(e);
      });
    }
    const masterWrap=$('masterWrap');
    if(masterWrap){
      masterWrap.addEventListener('pointerdown',e=>{
        if(e.button!=null&&e.button!==0)return;
        if(e.target&&e.target.id==='masterPh'){startPhDrag(e);return}
        startPhDrag(e);
      });
    }
    // count groups: drag the 🗣 chip on any lane (or the block on the nom lane, or anywhere inside a band while 🗣 is on)
    // = move the whole 1-2-3-4 group, snapped live to the nom clicks · tap block/band in 🗣 mode = remove · ✕ = remove
    let cntSwallowClick=0;
    // 1.0.67 📣 spoken cues: chip/block drag = move (snap per ui.saySnap) · tap = ฟังคำนั้น · ✕ = ลบ
    const sayTap=(t,lw)=>{const w=SAY_TEXT[lw]?lw:(ui.sayWord?.()||'hook'),v=ui.sayVoice?.()||'m';if(SAY_TEXT[lw])ui.onSayLane?.(lw);const m=addSay(t,w,ui.saySnap?.()||'beat',v);playSay(w,v);ui.onSayAdded?.(m);return m};
    wrap.addEventListener('pointerdown',e=>{
      if(e.button!=null&&e.button!==0)return;
      const tg=e.target;if(!tg.closest)return;
      if(tg.closest('.sdel')){e.preventDefault();e.stopPropagation();cntSwallowClick=performance.now();
        const id=tg.closest('.sblock')?.dataset.sid;if(id)deleteSay(id);return}
      const grip=tg.closest('.sgrip'),sb=tg.closest('.sblock');
      const id=sb?sb.dataset.sid:null;if(!id)return;
      const m=state.markers.find(x=>x.id===id&&x.kind==='say');if(!m)return;
      e.preventDefault();e.stopPropagation();
      const pid=e.pointerId;try{(grip||sb).setPointerCapture?.(pid)}catch(_){}
      const x0=e.clientX,sl0=wrap.scrollLeft,t0m=m.t,mode=ui.saySnap?.()||'beat';let moved=false,nt=t0m;
      const live=[...$('lanes').querySelectorAll(`.sblock[data-sid="${id}"]`)];live.forEach(el=>el.classList.add('cdrag'));
      const mv=ev=>{if(ev.pointerId!==pid)return;const dx=ev.clientX-x0+(wrap.scrollLeft-sl0);if(Math.abs(dx)>5)moved=true;if(!moved)return;
        nt=snapSay(t0m+dx/state.pxPerSec,mode);const px=(nt-t0m)*state.pxPerSec;live.forEach(el=>{el.style.transform=`translateX(${px}px)`})};
      const end=(ev,cancel)=>{if(ev.pointerId!==pid)return;removeEventListener('pointermove',mv);removeEventListener('pointerup',up);removeEventListener('pointercancel',cc);
        live.forEach(el=>{el.classList.remove('cdrag');el.style.transform=''});cntSwallowClick=performance.now();
        if(cancel)return;
        if(!moved){playSay(m.w,m.v);return}
        if(Math.abs(nt-t0m)>1e-4)moveSay(id,nt,mode);else renderCountBlocks()};
      const up=ev=>end(ev,false),cc=ev=>end(ev,true);
      addEventListener('pointermove',mv);addEventListener('pointerup',up);addEventListener('pointercancel',cc);
    },true);
    wrap.addEventListener('pointerdown',e=>{
      if(e.button!=null&&e.button!==0)return;
      const tg=e.target;
      if(tg.closest&&tg.closest('.cdel')){e.preventDefault();e.stopPropagation();cntSwallowClick=performance.now();
        const id=tg.closest('.cband')?.dataset.mid;if(id)deleteCount(id);return}
      let id=null,tapDel=false;
      const grip=tg.closest&&tg.closest('.cgrip'),cb=tg.closest&&tg.closest('.cblock:not(.intro)');
      if(grip)id=grip.closest('.cband')?.dataset.mid;
      else if(cb){id=cb.dataset.mid;tapDel=true}
      else if(ui.countArmed?.()&&!phDrag){const hit=countAt(timeFromClientX(e.clientX)-musicStart());if(hit){id=hit.id;tapDel=true}}
      if(!id)return;
      const m=state.markers.find(x=>x.id===id);if(!m)return;
      e.preventDefault();e.stopPropagation();
      const pid=e.pointerId;try{(grip||cb||wrap).setPointerCapture?.(pid)}catch(_){}
      const x0=e.clientX,sl0=wrap.scrollLeft,t0m=m.kind==='count'?m.t:Math.max(0,m.t-countSlots(8,countPaceOf(m),meterOf())*clickStep());let moved=false,nt=t0m;
      const els=()=>[...$('lanes').querySelectorAll(`.cband[data-mid="${id}"],.cblock[data-mid="${id}"]`)];
      const live=els();live.forEach(el=>el.classList.add('cdrag'));
      const mv=ev=>{if(ev.pointerId!==pid)return;const dx=ev.clientX-x0+(wrap.scrollLeft-sl0);if(Math.abs(dx)>5)moved=true;if(!moved)return;
        nt=snapClick(Math.max(0,t0m+dx/state.pxPerSec));const px=(nt-t0m)*state.pxPerSec;
        live.forEach(el=>{el.style.transform=`translateX(${px}px)`})};
      const end=(ev,cancel)=>{if(ev.pointerId!==pid)return;removeEventListener('pointermove',mv);removeEventListener('pointerup',up);removeEventListener('pointercancel',cc);
        live.forEach(el=>{el.classList.remove('cdrag');el.style.transform=''});cntSwallowClick=performance.now();
        if(cancel)return;
        if(!moved){if(tapDel)deleteCount(id);return}
        if(Math.abs(nt-t0m)>1e-4)moveCount(id,nt);else renderCountBlocks()};
      const up=ev=>end(ev,false),cc=ev=>end(ev,true);
      addEventListener('pointermove',mv);addEventListener('pointerup',up);addEventListener('pointercancel',cc);
    },true);
    wrap.addEventListener('click',e=>{
      if(phDrag)return;
      if(performance.now()-cntSwallowClick<400)return; // the click that ends a count drag/tap must not add a new count
      if(e.target.closest('.cblock,.sblock,.sgrip'))return;
      if(ui.sayArmed?.()){sayTap(timeFromClientX(e.clientX)-musicStart(),e.target.closest?.('.lane')?.dataset.say);return}
      if(ui.countArmed?.()){toggleCountAt(timeFromClientX(e.clientX)-musicStart(),ui.countN?.()||8,ui.countPace?.()||1);return}
      if(ui.tapArmed?.()){ui.onTapAt?.(tapDownbeat(timeFromClientX(e.clientX)-musicStart()));return}
      if(e.target.closest('.clip,.hndl,.mblock,#playhead'))return;
      const t=timeFromClientX(e.clientX);
      if(state.tool==='split'){state.sel.track=+e.target.closest('.lane')?.dataset.ti||state.sel.track;splitAt(snapT(t));return}
      scrubTo(t); // click-to-seek without restart glitch
    });
    wrap.addEventListener('dblclick',e=>{
      const lane=e.target.closest('.lane');if(!lane)return;
      const ti=+lane.dataset.ti;state.sel.track=ti;
      const tr=state.tracks[ti];
      if(tr&&tr.type==='midi'){renderAll();return} // MIDI lanes: select only
      const input=document.createElement('input');input.type='file';input.accept='audio/*';
      input.onchange=async()=>{const f=input.files[0];if(!f)return;const rect=$('lanes').getBoundingClientRect();
        const at=(e.clientX-rect.left)/state.pxPerSec;
        try{await importAudioToTrack(ti,f,snapT(at))}catch(_){}};
      input.click();
    });

    // drag clips — blocked while scrubbing playhead so tracks don't slide with the red line
    let drag=null;
    wrap.addEventListener('pointerdown',e=>{
      if(phDrag)return;
      if(e.button!=null&&e.button!==0)return;
      if(e.target&&(e.target.id==='playhead'||e.target.closest?.('#playhead')))return;
      if(ui.countArmed?.()||ui.tapArmed?.()||ui.sayArmed?.())return;
      if(nearPlayhead(e.clientX)&&!e.target.closest('.hndl'))return;
      const h=e.target.closest('.hndl');const clipEl=e.target.closest('.clip');
      if(!clipEl)return;
      const ti=+clipEl.dataset.ti,cid=clipEl.dataset.cid;
      const tr=state.tracks[ti];const clip=tr.clips.find(c=>c.id===cid);
      state.sel.track=ti;state.sel.clip=cid;renderArrange();
      const mode=h?h.classList.contains('L')?'L':'R':'move';
      mark(); // snapshot before drag/trim so undo can revert
      drag={ti,cid,mode,x0:e.clientX,start0:clip.start,dur0:clip.dur,off0:clip.offset,moved:false};
      // 1.0.72: renderArrange() above rebuilt the lane → capture on the live clip element (the old one is detached → InvalidStateError)
      {const live=$('lanes').querySelector('.clip[data-ti="'+ti+'"][data-cid="'+cid+'"]')||clipEl;try{live.setPointerCapture(e.pointerId)}catch(_){}}
    });
    wrap.addEventListener('pointermove',e=>{
      if(phDrag||!drag)return;
      const dx=(e.clientX-drag.x0)/state.pxPerSec;
      if(Math.abs(dx)<1e-4)return;
      drag.moved=true;
      const tr=state.tracks[drag.ti];const clip=tr.clips.find(c=>c.id===drag.cid);if(!clip)return;
      const buf=state.buffers.get(clip.buf);const maxDur=buf?buf.duration:Infinity;
      if(drag.mode==='move'){clip.start=snapT(Math.max(0,drag.start0+dx));clip.ed=1} // 1.0.77: a moved clip keeps its place when guides rebuild
      else if(drag.mode==='R'){
        const nd=snapT(Math.max(0.05,drag.dur0+dx));
        clip.dur=Math.min(nd,Math.max(0.05,maxDur-clip.offset));clip.ed=1;
      }
      else if(drag.mode==='L'){
        const ns=snapT(Math.max(0,drag.start0+dx));const delta=ns-drag.start0;
        const noff=Math.max(0,drag.off0+delta);
        const ndur=drag.dur0-delta;
        if(ndur>0.05&&noff+ndur<=maxDur+1e-6){clip.start=ns;clip.offset=noff;clip.dur=ndur;clip.ed=1}
      }
      renderArrange();
    });
    wrap.addEventListener('pointerup',e=>{
      if(!drag)return;
      const moved=drag.moved;
      // 1.0.72: the stem cards' waveforms ARE the clips → a tap on a waveform (no drag, not a trim handle, not ✂ tool) seeks there
      if(!moved&&drag.mode==='move'&&state.tool!=='split'&&e&&e.clientX!=null&&!phDrag)scrubTo(timeFromClientX(e.clientX));
      // if never moved, drop the empty undo snapshot
      if(!moved&&state.undo.length)state.undo.pop();
      else state.dirty=true;
      drag=null;
      // Clip moved while playing → retarget mixer (jobs captured old start times)
      if(moved&&state.playing)scrubTo(playheadT(),{snap:false});
    });

    // piano roll draw
    const grid=$('pianoGrid');
    grid.addEventListener('pointerdown',e=>{
      const tr=state.tracks[state.sel.track];if(!tr||tr.type!=='midi')return;
      const noteEl=e.target.closest('.pnote');
      if(noteEl){state.sel.notes=[noteEl.dataset.id];renderPiano();return}
      // only Draw tool creates notes — Select just clears selection / seeks
      if(state.tool!=='draw'){
        if(state.tool==='select'){state.sel.notes=[];const rect=grid.getBoundingClientRect();
          seek(snapT((e.clientX-rect.left)/state.pxPerSec));renderPiano()}
        return;
      }
      const rect=grid.getBoundingClientRect();
      const x=e.clientX-rect.left;
      const y=e.clientY-rect.top;
      const t=snapT(x/state.pxPerSec);
      const keyH=14,midiHi=84;const n=midiHi-1-Math.floor(y/keyH);
      mark();
      const note={id:uid(),n:clamp(n,36,83),t,d:beatSec()/2,v:0.9};
      tr.notes.push(note);state.sel.notes=[note.id];renderArrange();renderPiano();
      previewNote(note.n);
    });
    $('pianoKeys').onmousedown=e=>{const k=e.target.closest('[data-n]');if(k)previewNote(+k.dataset.n)};
  }

  function previewNote(n){
    const a=ac();if(a.state==='suspended')a.resume();
    const tr=state.tracks[state.sel.track];
    const g=a.createGain();g.gain.value=1;g.connect(ensureOutBus());
    const nodesBefore=state.nodes.length;
    voiceNote(g,n,0.28,a.currentTime+0.01,(tr&&tr.inst)||'keys',0.9);
    // preview voices auto-stop; drop refs after a beat
    setTimeout(()=>{try{g.disconnect()}catch(e){};state.nodes.length=Math.min(state.nodes.length,nodesBefore)},500);
  }

  function syncTools(){
    const map={select:'btnSelect',split:'btnSplit',draw:'btnDraw'};
    Object.entries(map).forEach(([tool,id])=>{const b=$(id);if(b)b.classList.toggle('on',state.tool===tool)});
  }

  // Live scrub. While dragging during play: hold UI at target (state._scrubUI) and keep
  // audio running; commit audio once on pointer-up. Retargeting every mousemove = stutter.
  function scrubTo(t,opt){
    opt=opt||{};
    let want=clamp(t,0,dur());
    if(opt.snap===true||(opt.snap!==false&&state.snap&&!opt.dragging))want=snapT(want);
    state.offset=want;
    if(opt.visualOnly){
      state._scrubUI=want;
      renderPlayhead(want);
      ui.onTransport?.(state);
      return want;
    }
    state._scrubUI=null;
    renderPlayhead(want);
    ui.onTransport?.(state);
    if(!(state.playing&&state._pull&&state._pull.alive))return want;
    // Retarget pull mixer in place (onaudioprocess reads pull.from)
    if(state._pull.rewind)state._pull.rewind(want); // 1.0.38 worklet: re-base the stream ≈30 ms ahead
    else{state._pull.from=want;state._pull.frame=0;state._pull.f0=0}
    state.playT0=ac().currentTime;
    state._lastReseed=want;
    state._silentMs=0;
    state._reseedGuard=ac().currentTime+1.5;
    if(state._midi){
      for(const job of state._midi){
        job.playFrom=want;job.when=ac().currentTime;job.i=0;
        while(job.i<job.notes.length){
          const n=job.notes[job.i];
          if((n.t+(n.d||0))>want)break;
          job.i++;
        }
      }
    }
    if(state._metroJob){
      state._metroJob.playFrom=want;
      state._metroJob.when=ac().currentTime;
      state._metroJob.nextBeat=Math.ceil(want/beatSec()-1e-6);
    }
    try{pumpMidi();pumpMetro()}catch(e){}
    return want;
  }
  function seek(t){
    // Prefer live scrub while playing — full stop/start caused a glitch on every click
    if(state.playing&&state._pull&&state._pull.alive){scrubTo(t);return}
    stopPlay();state.offset=clamp(state.snap?snapT(t):t,0,dur());
    renderPlayhead(state.offset);ui.onTransport?.(state);
  }

  function newProject(){state.secSel=null;
    stopPlay();state.tracks=[];state.buffers.clear();state.mixBuf=null;resetTempo0();state.ghosts=[];state.title='Untitled';state.bpm=120;state.t0=0;state.offset=0;state.dirty=false;state.markers=[];
    state.undo.length=0;state.redo.length=0;state.sel={track:0,clip:null,notes:[]};state.playOnly=null;state._heard=null;
    state.maxCut=false;state.deepClean=false;state.keep=false;state.push=false;state.recipe=null;
    state.mx13={ab:1,duck:1,duckDb:DUCK.db};
    try{Object.assign(UNMIX,UNMIX_DEFAULT)}catch(e){}
    [['กลอง',COLS[0],'drums'],['เบส',COLS[1],'bass'],['กีตาร์',COLS[5],'guitar'],['คีย์บอร์ด',COLS[7],'keys'],['ดนตรีอื่นๆ',COLS[2],'other'],['ร้อง',COLS[3],'vocals']]
      .forEach(([n,c,k])=>{const t=addAudioTrack(n,c);t.stem=k});
    try{setMasterVol(100)}catch(e){}
    renderAll();
    try{ui.onNewProject?.()}catch(e){}
  }

  function restoreMx13(proj){
    const m=proj&&proj.mx13;
    if(m&&typeof m==='object')state.mx13={ab:m.ab?1:0,duck:m.duck?1:0,duckDb:Math.max(0,Math.min(6,m.duckDb!=null?+m.duckDb:DUCK.db))};
    else state.mx13={ab:1,duck:1,duckDb:DUCK.db};
    if(proj&&proj.defizz!=null){state.defizz=!!proj.defizz;try{localStorage.setItem('ssd-defizz',state.defizz?'1':'0')}catch(e){}}
    if(state._fz)state._fz.clear();
    refreshDefizzAll();
  }
  /* persistence — buffers as wav in idb */
  function idb(){return new Promise((ok,no)=>{const r=indexedDB.open('setsod-data-studio',1);r.onupgradeneeded=()=>r.result.createObjectStore('projects');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})}
  async function saveProject(){
    const bufs={};
    // 1.0.32: Uint8Array (structured clone) — a plain number array of every byte blew up memory on long songs
    const used=new Set();for(const t of state.tracks.concat(ghostTracks()))if(!isSayStem(t.stem))for(const c of t.clips||[])used.add(c.buf); // 📣 lanes are rebuilt from the markers
    const RAW={targetPeak:1e9,maxGain:1}; // 1.0.35: store TRUE levels (peak-normalising every stem on save broke mix − stem after reload)
    for(const [id,buf] of state.buffers){if(used.has(id))bufs[id]=bufToWavU8(buf,RAW)} // skip stale click buffers from every nom rebuild (was saved too → 95 MB for 30 s)
    if(state.mixBuf)bufs.__mix=bufToWavU8(state.mixBuf,RAW);
    const lanes=mixerRows(state.tracks.filter(t=>!isSayStem(t.stem)));
    const proj={v:1,beatV:132,lvl:1,title:state.title,bpm:state.bpm,t0:saneT0(state.t0,state.bpm),markers:state.markers||[],recipe:state.recipe||null,maxCut:!!state.maxCut,deepClean:!!state.deepClean,mx13:{ab:state.mx13.ab?1:0,duck:state.mx13.duck?1:0,duckDb:state.mx13.duckDb},defizz:state.defizz!==false,master:state.masterVol!=null?state.masterVol:100,lanes,ghosts:ghostTracks(),xf:state.xfMs,songs:state.songs&&state.songs.length>1?state.songs:undefined,tempo:state.tempo&&(state.tempo.R!==1||state.tempo.semi)?{r:state.tempo.R,semi:state.tempo.semi}:null,tracks:state.tracks.filter(t=>!isSayStem(t.stem)).map(t=>({...t,clips:t.clips.map(c=>({...c,peaks:null}))})),sayMix:getSayMix(),bufs,savedAt:Date.now()};
    const db=await idb();
    await new Promise((ok,no)=>{const tx=db.transaction('projects','readwrite');tx.objectStore('projects').put(proj,'current');tx.oncomplete=ok;tx.onerror=()=>no(tx.error)});
    state.dirty=false;ui.toast?.('บันทึกในเบราว์เซอร์แล้ว');
    return proj;
  }
  /** 📁 → ส่งออกไฟล์โปรเจกต์ (JSON with audio) — separate from บันทึก since 1.0.31 */
  // 1.0.32: binary container (JSON header + raw WAV bytes) — JSON.stringify of the audio threw "Invalid string length" on long songs
  async function exportProjectFile(){
    const proj=await saveProject();
    const idx={},parts=[];let off=0;
    for(const [id,u8] of Object.entries(proj.bufs||{})){idx[id]=[off,u8.byteLength];parts.push(u8);off+=u8.byteLength}
    const head=new TextEncoder().encode(JSON.stringify({...proj,bufs:undefined,bufIndex:idx}));
    const pre=new Uint8Array(12);pre.set(new TextEncoder().encode('SSDPROJ1'),0);new DataView(pre.buffer).setUint32(8,head.byteLength,true);
    const blob=new Blob([pre,head,...parts],{type:'application/octet-stream'});
    const a=document.createElement('a');const url=URL.createObjectURL(blob);a.href=url;a.download=(state.title||'project')+'.setsod-project';a.click();
    setTimeout(()=>URL.revokeObjectURL(url),4000);
  }
  /** restore the hidden original mix: 1.0.31 bufs.__mix · older projects had a muted 'mix' track → adopt it and drop the row */
  /** 1.0.33: projects saved ≤1.0.32 hold peak-normalised stems — recover each stem's true scale inside the mix
   *  (least squares: mix ≈ Σ a_k·stem_k on a decimated mono copy) so mute = exact mix − stem. */
  function ensureMixScales(){
    try{
      if(!state.mixBuf)return;
      const rows=[];
      for(const tr of state.tracks){if(tr.type!=='audio'||!tr.stem||isAuxStem(tr.stem))continue;
        for(const c of tr.clips){if(c.mixScale==null&&state.buffers.get(c.buf))rows.push({c,b:state.buffers.get(c.buf)})}}
      if(!rows.length)return;
      const all=[];for(const tr of state.tracks){if(tr.type!=='audio'||!tr.stem||isAuxStem(tr.stem))continue;for(const c of tr.clips){const b=state.buffers.get(c.buf);if(b)all.push({c,b})}}
      const mb=state.mixBuf,sr=mb.sampleRate,step=Math.max(4,Math.floor(mb.length/250000)),K=all.length;
      const mono=(b,i)=>{const a=b.getChannelData(0),r=b.numberOfChannels>1?b.getChannelData(1):a;return 0.5*(a[i]+r[i])};
      const AtA=Array.from({length:K},()=>new Float64Array(K)),Atb=new Float64Array(K),x=new Float64Array(K);
      for(let i=0;i<mb.length;i+=step){const t=i/sr;let ok=true;
        for(let k=0;k<K;k++){const {c,b}=all[k];const j=Math.round((t-(c.start||0)+(c.offset||0))*b.sampleRate);x[k]=j>=0&&j<b.length?mono(b,j):0}
        const y=mono(mb,i);for(let a=0;a<K;a++){Atb[a]+=x[a]*y;for(let q=a;q<K;q++)AtA[a][q]+=x[a]*x[q]}}
      for(let a=0;a<K;a++){for(let q=0;q<a;q++)AtA[a][q]=AtA[q][a];AtA[a][a]+=1e-6+AtA[a][a]*1e-4}
      // Gaussian elimination
      const M=AtA.map((r,i)=>[...r,Atb[i]]);
      for(let i=0;i<K;i++){let p=i;for(let r=i+1;r<K;r++)if(Math.abs(M[r][i])>Math.abs(M[p][i]))p=r;[M[i],M[p]]=[M[p],M[i]];const d=M[i][i]||1e-12;
        for(let r=0;r<K;r++){if(r===i)continue;const f=M[r][i]/d;for(let q=i;q<=K;q++)M[r][q]-=f*M[i][q]}}
      all.forEach(({c},k)=>{const a=M[k][K]/(M[k][k]||1e-12);if(c.mixScale==null)c.mixScale=isFinite(a)?Math.max(0,Math.min(4,a)):1});
      state.dirty=true;
    }catch(e){}
  }
  function adoptMix(){
    if(state.buffers.has('__mix')){state.mixBuf=state.buffers.get('__mix');state.buffers.delete('__mix')}
    const i=state.tracks.findIndex(t=>t.stem==='mix');
    if(i>=0){const tr=state.tracks[i];const b=tr.clips[0]&&state.buffers.get(tr.clips[0].buf);if(b&&!state.mixBuf)state.mixBuf=b;for(const c of tr.clips)state.buffers.delete(c.buf);state.tracks.splice(i,1);if(state.sel)state.sel.track=Math.min(state.sel.track||0,Math.max(0,state.tracks.length-1))}
  }
  async function loadProjectFile(file){
    try{
      const ab=await file.arrayBuffer();const mg=new TextDecoder().decode(new Uint8Array(ab,0,Math.min(8,ab.byteLength)));let proj;
      if(mg==='SSDPROJ1'){const hl=new DataView(ab).getUint32(8,true);proj=JSON.parse(new TextDecoder().decode(new Uint8Array(ab,12,hl)));const base=12+hl;proj.bufs={};
        for(const [id,[o,l]] of Object.entries(proj.bufIndex||{}))proj.bufs[id]=new Uint8Array(ab,base+o,l)}
      else proj=JSON.parse(new TextDecoder().decode(new Uint8Array(ab)));
      if(!proj||typeof proj!=='object')throw new Error('ไฟล์ไม่ใช่โปรเจกต์ SetSod Data');
      stopPlay();state.buffers.clear();state.mixBuf=null;resetTempo0();state.songs=Array.isArray(proj.songs)?proj.songs:[];state.tracks=proj.tracks||[];state.title=proj.title||'Untitled';state.bpm=proj.bpm||120;state.markers=Array.isArray(proj.markers)?proj.markers:[];state.sayMix=proj.sayMix&&typeof proj.sayMix==='object'?proj.sayMix:null;state.recipe=proj.recipe||null;state.maxCut=!!proj.maxCut;state.deepClean=!!proj.deepClean;restoreMx13(proj);if(state.deepClean)Object.assign(UNMIX,UNMIX_CLEAN);else Object.assign(UNMIX,UNMIX_DEFAULT);state.ghosts=Array.isArray(proj.ghosts)?proj.ghosts:[];if(proj.t0!=null)state.t0=+proj.t0||0;if(proj.xf!=null)state.xfMs=xfNorm(proj.xf);state.secSel=null;
      const a=ac();
      for(const id of Object.keys(proj.bufs||{})){
        const raw=proj.bufs[id];
        const u8=raw instanceof Uint8Array?raw:new Uint8Array(raw);
        const buf=await a.decodeAudioData(u8.buffer.slice(u8.byteOffset,u8.byteOffset+u8.byteLength));
        state.buffers.set(id,buf);
      }
      adoptMix();if(proj.lvl!==1)for(const t of state.tracks)for(const c of t.clips||[])c.mixScale=null; // saved ≤1.0.34: stems were peak-normalised on save
          ensureMixScales();
      for(const tr of state.tracks)for(const c of tr.clips){const b=state.buffers.get(c.buf);if(b)c.peaks=peaksOf(b)}
      state.dirty=false;renderAll();
      proj._mix=mixerRows(state.tracks); // before recipe apply rewrites faders
      ui.onProjectLoaded?.(proj);ui.toast?.('โหลดโปรเจกต์แล้ว');
    }catch(e){ui.toast?.('เปิดโปรเจกต์ไม่ได้: '+(e.message||e))}
  }
  // Project/export sample rate: keep source SR (usually 44.1/48k) — never silently drop to a fixed 44.1
  function nativeSr(){
    let sr=0;
    for(const b of state.buffers.values())if(b&&b.sampleRate>sr)sr=b.sampleRate|0;
    if(!sr)try{sr=ac().sampleRate|0}catch(e){}
    if(!sr||sr<44100)sr=44100;
    if(sr>96000)sr=96000;
    return sr;
  }
  let NOM_PREVIEW_BOOST=2.0,NOM_PREVIEW_DUCK=0.71; // +6 dB nom, −3 dB music bed while nom plays (preview only)
  function softLimit(x){
    const a=Math.abs(x);if(a<=0.95)return x;
    const s=x<0?-1:1;return s*(0.95+0.05*Math.tanh((a-0.95)/0.05*1.4));
  }
  // PCM16 stereo/mono WAV: peak-normalize + soft limit + TPDF dither (no hard-clip hash)
  function encodeWavPCM16(chans,sr,opt){
    opt=opt||{};const ch=chans.length,n=chans[0].length;
    let pk=0;for(let c=0;c<ch;c++){const d=chans[c];for(let i=0;i<n;i++){const v=d[i]<0?-d[i]:d[i];if(v>pk)pk=v}}
    const target=opt.targetPeak!=null?opt.targetPeak:0.89; // ≈ −1 dBFS
    const maxG=opt.maxGain!=null?opt.maxGain:4; // ≤ +12 dB boost for quiet stems
    const gain=pk>1e-8?Math.min(target/pk,maxG):1;
    const dataBytes=n*ch*2;
    const b=new DataView(new ArrayBuffer(44+dataBytes));
    const w=(o,s)=>[...s].forEach((c,i)=>b.setUint8(o+i,c.charCodeAt(0)));
    w(0,'RIFF');b.setUint32(4,36+dataBytes,true);w(8,'WAVEfmt ');
    b.setUint32(16,16,true);b.setUint16(20,1,true);b.setUint16(22,ch,true);
    b.setUint32(24,sr,true);b.setUint32(28,sr*ch*2,true);b.setUint16(32,ch*2,true);b.setUint16(34,16,true);
    w(36,'data');b.setUint32(40,dataBytes,true);
    let o=44;
    for(let i=0;i<n;i++)for(let c=0;c<ch;c++){
      const x=softLimit(chans[c][i]*gain);
      const dither=Math.random()+Math.random()-1; // TPDF ±1 LSB
      let s=Math.round(x*32767+dither);if(s>32767)s=32767;else if(s<-32768)s=-32768;
      b.setInt16(o,s,true);o+=2;
    }
    return b.buffer;
  }
  function bufToWavU8(buf,opt){const ch=[];for(let c=0;c<buf.numberOfChannels;c++)ch.push(buf.getChannelData(c));return new Uint8Array(encodeWavPCM16(ch,buf.sampleRate,opt))}
  async function bufToWavArray(buf,opt){
    const ch=[];for(let c=0;c<buf.numberOfChannels;c++)ch.push(buf.getChannelData(c));
    return Array.from(new Uint8Array(encodeWavPCM16(ch,buf.sampleRate,opt)));
  }


  /* Data 1.0.74: export edges. The 1.0.73 mixdown of a real song had (1) a one-sample jump from silence
   * to −0.8 at the music in-point (z≈30 click) and (2) the นอม tick bus still running after the music fade.
   *  · 4 ms cosine fade-in on the music bus at every hard start (digital silence → a loud sample), and on
   *    any other hard start of the same kind. The rest of the audio is unchanged.
   *  · 2 ms fade-in at sample 0 of the count-in / nom bus (and the mixdown file) so "1" isn't hard-trimmed.
   *  · When "หยุดนอมเมื่อเพลงจบ" is on: stop the nom/click/count/cue bus at the music fade-end, trim the
   *    file to that plus a short natural tail, fade the tail out. Count-in at the start and 📣 cues during
   *    the song stay. */
  const EDGE_IN=0.004,EDGE_CI=0.002,EDGE_OUT=0.040,EDGE_TAIL=0.250;
  function eachCh(buf,fn){if(!buf)return;if(buf.getChannelData){for(let c=0;c<buf.numberOfChannels;c++)fn(buf.getChannelData(c),c)}else if(Array.isArray(buf))buf.forEach((x,i)=>fn(x,i));else fn(buf,0)}
  function fadeRamp(ch,i0,n,dir){if(!ch||!(n>0))return;i0=Math.max(0,i0|0);n=Math.min(n|0,ch.length-i0);if(n<=0)return;
    for(let k=0;k<n;k++)ch[i0+k]*=0.5-0.5*Math.cos(Math.PI*(dir==='in'?(k+0.5)/n:(n-k-0.5)/n))}
  function hardStarts(ch,sr){
    const quiet=Math.max(1,Math.round(0.002*sr)),eps=0.008,loud=0.05,out=[],skip=Math.max(0,Math.round(EDGE_IN*sr)-1);
    if(!ch||ch.length<quiet+2)return out;let run=0;
    for(let i=0;i<ch.length;i++){const a=ch[i]<0?-ch[i]:ch[i];if(a<eps)run++;else{if(run>=quiet&&a>=loud)out.push(i-run<2?0:i);run=0;if(a>=loud)i+=skip}}
    return out}
  function fadeHardStarts(buf,sr,ms,inT){sr=sr||(buf&&buf.sampleRate)||nativeSr();const n=Math.max(1,Math.round((ms||EDGE_IN)*sr));
    const hits=new Set();if(inT!=null&&isFinite(+inT)&&+inT>=0)hits.add(Math.round(+inT*sr));
    eachCh(buf,ch=>{hardStarts(ch,sr).forEach(i=>hits.add(i))});
    eachCh(buf,ch=>{for(const i of hits)fadeRamp(ch,i,n,'in')});return buf}
  function fadeFileStart(buf,sr,ms){sr=sr||(buf&&buf.sampleRate)||nativeSr();const n=Math.max(1,Math.round((ms||EDGE_CI)*sr));eachCh(buf,ch=>fadeRamp(ch,0,n,'in'));return buf}
  /** last time (sec) an 80 ms window is above −40 dBFS, after skipSec (the music fade-end). */
  function musicEndSec(buf,sr,skipSec){
    sr=sr||(buf&&buf.sampleRate)||nativeSr();const chs=[];eachCh(buf,ch=>chs.push(ch));if(!chs.length)return 0;
    const n=chs[0].length,win=Math.max(1,Math.floor(0.08*sr)),hop=Math.max(1,Math.floor(0.04*sr)),thr=Math.pow(10,-40/20);
    let last=Math.max(0,+skipSec||0);const i0=Math.floor(last*sr);
    for(let s=i0;s+win<=n;s+=hop){let q=0,c=0;for(const ch of chs)for(let i=s;i<s+win;i+=4){q+=ch[i]*ch[i];c++}if(c&&Math.sqrt(q/c)>thr)last=(s+win)/sr}
    return last}
  /** zero nom after the music fade-end, trim every channel to fade-end + tail, fade the last EDGE_OUT. */
  function trimExportTail(music,nom,sr,opt){
    opt=opt||{};sr=sr||(music&&music.sampleRate)||nativeSr();
    const skip=+opt.skipSec||0,tail=opt.tail!=null?+opt.tail:EDGE_TAIL,fade=opt.fade!=null?+opt.fade:EDGE_OUT;
    const n0=(music&&music.getChannelData)?music.length:(Array.isArray(music)?(music[0]&&music[0].length)||0:(music&&music.length)||0),end=musicEndSec(music,sr,skip);
    if(!(end>skip+0.25)||!(n0>0))return {music,nom,end,keep:n0/sr,trimmed:false};
    const keep=Math.min(n0/sr,end+tail),nKeep=Math.max(1,Math.ceil(keep*sr)),iStop=Math.max(0,Math.floor(end*sr));
    if(nom)eachCh(nom,ch=>{for(let i=iStop;i<ch.length;i++)ch[i]=0});
    const cut=buf=>{
      if(!buf)return buf;
      if(buf.getChannelData){const nb=ac().createBuffer(buf.numberOfChannels,nKeep,sr);
        for(let c=0;c<buf.numberOfChannels;c++)nb.getChannelData(c).set(buf.getChannelData(c).subarray(0,Math.min(buf.length,nKeep)));
        const nf=Math.max(1,Math.round(fade*sr));eachCh(nb,ch=>fadeRamp(ch,Math.max(0,nKeep-nf),nf,'out'));return nb}
      const list=Array.isArray(buf)?buf:[buf];
      const out=list.map(ch=>{const d=new Float32Array(nKeep);if(ch)d.set(ch.subarray(0,Math.min(ch.length,nKeep)));return d});
      const nf=Math.max(1,Math.round(fade*sr));out.forEach(ch=>fadeRamp(ch,Math.max(0,nKeep-nf),nf,'out'));
      return Array.isArray(buf)?out:out[0]};
    return {music:cut(music),nom:nom?cut(nom):nom,end,keep,trimmed:true}}

    async function mixdown(){
    const fmtEl=typeof document!=='undefined'?document.getElementById('rOutFmt'):null;
    const monoFmt=(fmtEl&&fmtEl.value==='mono')||((state.recipe&&state.recipe.outFmt)==='mono');
    ui.toast?.(monoFmt?'มิกซ์ดาวน์เป็นสเตอริโอรวมสำหรับฟังเสมอ · ไฟล์โมโนแยกกด ทำดาต้า':'กำลังมิกซ์ดาวน์…');
    const sr=nativeSr();
    let length=Math.ceil(dur()*sr)||sr;
    // 1.0.33: music = exactly what is heard (mix − muted stems, solo, volume) — summing AI lanes ≠ the song
    const musicBuf=await renderMusicMono(null,sr,0,length/sr,2);
    fadeHardStarts(musicBuf,sr,EDGE_IN,musicStart()); // 1.0.74: 4 ms fade-in at the in-point (and any other hard start)
    try{const mg=[];for(let c=0;c<musicBuf.numberOfChannels;c++)mg.push(musicBuf.getChannelData(c));gateQuiet(mg,sr)}catch(e){console.warn('gateQuiet',e)} // 1.0.101: music only (นอม is mixed in after this)
    const endAuto=(state.recipe&&state.recipe.endAuto)!==false;
    const musEnd=musicEndSec(musicBuf,sr,musicStart());
    if(endAuto&&musEnd>0.5)length=Math.min(length,Math.max(1,Math.ceil((musEnd+EDGE_TAIL)*sr)));
    const off=new OfflineAudioContext(2,length,sr);
    {const s0=off.createBufferSource();s0.buffer=musicBuf;s0.connect(off.destination);s0.start(0)}
    const anySolo=state.tracks.some(t=>t.solo);
    const nomCap=endAuto&&musEnd>0.5?musEnd:Infinity; // 1.0.74: stop นอม/นับเข้า/📣 at the music fade-end
    for(const tr of state.tracks){
      if(tr.type==='audio'&&tr.stem&&!isGuideStem(tr.stem))continue; // already in musicBuf (1.0.69: 📣 lanes are guides → mixed here)
      if(state.mixBuf&&tr.type==='audio'&&!tr.stem)continue; // 1.0.77: plain audio lanes are in musicBuf (as heard in the preview)
      if(tr.mute||(anySolo&&!tr.solo&&tr.type!=='audio'))continue;
      // 1.0.69: same balance as the preview — นอม/นับเข้า get the preview boost there, 📣 lanes do not
      const nomOn=state.tracks.some(t=>(t.stem==='click'||t.stem==='countin')&&!t.mute&&(+t.vol||0)>0);
      const g=off.createGain();g.gain.value=tr.vol/100/(isSayStem(tr.stem)&&nomOn?NOM_PREVIEW_BOOST:1);g.connect(off.destination);
      if(tr.type==='audio'){
        for(const c of tr.clips){
          const buf=state.buffers.get(c.buf);if(!buf)continue;
          const src=off.createBufferSource();src.buffer=buf;const cg=off.createGain();cg.gain.value=c.gain||1;
          src.connect(cg);cg.connect(g);
          const maxOff=Math.max(0,buf.duration-1e-4);
          const off0=clamp(c.offset||0,0,maxOff);
          let dur0=Math.min(Math.max(0.001,c.dur||0),Math.max(0.001,buf.duration-off0));
          const st=c.start||0;if(st>=nomCap)continue;if(isFinite(nomCap))dur0=Math.max(0.001,Math.min(dur0,nomCap-st));
          try{src.start(st,off0,dur0)}catch(e){}
        }
      }else{
        for(const n of tr.notes){
          const osc=off.createOscillator();osc.type='sawtooth';osc.frequency.value=midiHz(n.n);
          const ng=off.createGain();ng.gain.setValueAtTime(0,n.t);ng.gain.linearRampToValueAtTime(0.15,n.t+0.01);ng.gain.exponentialRampToValueAtTime(0.001,n.t+n.d);
          osc.connect(ng);ng.connect(g);osc.start(n.t);osc.stop(n.t+n.d+0.05);
        }
      }
    }
    const rendered=await off.startRendering();
    // 1.0.59: same loudness chain as ทำดาต้า (compress → target LUFS → limit −1 dBTP), not a peak-only +6 dB
    try{
      const ch=[];for(let c=0;c<rendered.numberOfChannels;c++)ch.push(Float32Array.from(rendered.getChannelData(c)));
      const loudEl=document.getElementById('rLoud'), lufsEl=document.getElementById('rLufs');
      const pick=v=>(v===-14||v===-10||v===-12)?v:null;
      let tgt=pick(lufsEl?+lufsEl.value:+(state.recipe&&state.recipe.lufs));
      if(tgt==null)tgt=-12;
      if((loudEl&&!loudEl.checked)||(!loudEl&&state.recipe&&state.recipe.loud===false))tgt=null;
      try{cleanSwish(ch,sr)}catch(e){console.warn('cleanSwish',e)} // 1.0.100
      try{clarityEQ(ch,sr)}catch(e){console.warn('clarity',e)} // 1.0.99: same "ชัด ไม่อู้อี้" balance as the dual-mono file
      if(tgt!=null){const m=masterLinked(ch,sr,tgt,-1);for(let c=0;c<m.y.length;c++)rendered.getChannelData(c).set(m.y[c])}
    }catch(e){console.warn('mixdown master',e)}
    let outBuf=rendered;
    if(endAuto&&musEnd>0.5){const tr=trimExportTail(outBuf,null,sr,{skipSec:musicStart()});if(tr.trimmed)outBuf=tr.music}
    fadeFileStart(outBuf,sr); // 1.0.74: 2 ms ramp so the first count-in / file start isn't a hard edge
    const wav=await bufToWavArray(outBuf,{targetPeak:0.891,maxGain:1});
    const blob=new Blob([wavInfoTag(new Uint8Array(wav),'มิกซ์ดาวน์')],{type:'audio/wav'});window.__lastMixdown=blob;
    const a=document.createElement('a');const url=URL.createObjectURL(blob);a.href=url;a.download=(state.title||'mix')+'-mixdown.wav';a.click();
    setTimeout(()=>URL.revokeObjectURL(url),4000);
    ui.toast?.('มิกซ์ดาวน์เสร็จ · WAV 16-bit '+sr+' Hz');
  }

  /** 1.0.69: append a RIFF LIST/INFO chunk (ISFT = "SetSod Data <DATAV> · <what>") so a file tells which Data version made it.
   *  Appended after 'data' → every player / decodeAudioData / splitDualWav still reads the samples unchanged. */
  function wavInfoTag(u8,what){
    try{const txt=new TextEncoder().encode('SetSod Data '+(globalThis.__DATAV||'')+(what?' · '+what:'')+'\0');const pad=txt.length&1;
      const sub=4+8+txt.length+pad,out=new Uint8Array(u8.length+(u8.length&1)+8+sub),dv=new DataView(out.buffer);out.set(u8,0);let o=u8.length+(u8.length&1);
      const w=(t)=>{for(let i=0;i<4;i++)out[o++]=t.charCodeAt(i)};w('LIST');dv.setUint32(o,sub,true);o+=4;w('INFO');w('ISFT');dv.setUint32(o,txt.length+pad,true);o+=4;out.set(txt,o);
      dv.setUint32(4,out.length-8,true);return out}catch(e){return u8}}
  // export stems for SetSod
  function exportStemFiles(){
    const files=[];
    for(const tr of state.tracks){
      if(tr.type!=='audio'||!tr.clips.length)continue;
      // if single clip full buffer, export buffer; else skip complex for now — mix track
    }
    return files;
  }

  // mute by stem key for ทำดาต้า presets — never auto-mute click/countin here
  function applyStemMutes(muteKeys,opt){
    const set=new Set(muteKeys||[]),preserve=!!(opt&&opt.preserveFine),only=opt&&opt.only?new Set(opt.only):null;
    for(const tr of state.tracks){
      if(tr.type!=='audio')continue;
      if(isAuxStem(tr.stem))continue;
      if(only&&!only.has(tr.stem)&&!only.has(tr.fineOf))continue; // 1.0.37: one chip changed → only its lane (+ its sub-lanes)
      const byParent=!!(tr.fineOf&&(set.has(tr.fineOf)||set.has(FINE_CHILD[tr.stem])));
      if(tr.fineOf&&preserve&&!byParent)continue; // keep a locally muted sub-stem (kick etc.)
      tr.mute=!!(tr.stem&&(set.has(tr.stem)||set.has(tr.fineOf)||set.has(FINE_CHILD[tr.stem])));
    }
    // Light UI only — renderAll during play freezes ScriptProcessor audio
    applyLiveMix();renderTracks();renderMixer();
  }

  async function renderTrackWav(tr,sr,opt){
    if(!tr||tr.type!=='audio'||!tr.clips.length)return null;
    opt=opt||{};sr=sr||nativeSr();
    const pad=Math.max(0,+opt.padLead||0); // leading silence (count-in gap), sec
    let end=pad;
    for(const c of tr.clips)end=Math.max(end,pad+(c.start||0)+(c.dur||0));
    if(opt.totalDur!=null)end=Math.max(end,+opt.totalDur);
    const length=Math.max(1,Math.ceil(end*sr));
    const off=new OfflineAudioContext(2,length,sr);
    const g=off.createGain();g.gain.value=(tr.vol||100)/100;g.connect(off.destination);
    const fd=laneFades(tr);
    for(const c of tr.clips){
      const buf=state.buffers.get(c.buf);if(!buf)continue;
      const src=off.createBufferSource();src.buffer=buf;
      const cg=off.createGain();cg.gain.value=c.gain||1;
      const ff=fd.get(c)||{hi:0,ho:0},at=pad+(c.start||0); // 1.0.77 join crossfade
      if(ff.hi>0||ff.ho>0){const fg=off.createGain();src.connect(fg);fg.connect(cg);
        if(ff.hi>0){const t0=Math.max(0,at-ff.hi),w=at+ff.hi-t0;if(w>1e-4)try{fg.gain.setValueCurveAtTime(fadeCurve(true),t0,w)}catch(e){}}
        if(ff.ho>0)try{fg.gain.setValueCurveAtTime(fadeCurve(false),Math.max(0,at+(c.dur||0)-ff.ho),2*ff.ho)}catch(e){}}
      else src.connect(cg);
      cg.connect(g);
      const maxOff=Math.max(0,buf.duration-1e-4);
      const off0=clamp((c.offset||0)-ff.hi,0,maxOff);
      const dur0=Math.min(Math.max(0.001,(c.dur||0)+ff.hi+ff.ho),Math.max(0.001,buf.duration-off0));
      try{src.start(Math.max(0,at-ff.hi),off0,dur0)}catch(e){}
    }
    const rendered=await off.startRendering();
    // Stems: loudness-match to −1 dBFS so quiet demucs lanes aren't thin
    return bufToWavBlob(rendered,{targetPeak:0.89,maxGain:4});
  }

  /**
   * Mix unmuted audio stems → mono music bed (for dual-mono ready file).
   * Prefer original-mix minus muted stems when available — much cleaner than
   * summing demucs parts (matches reference dual-mono packs like「เด๋อ」).
   */
  /** Music exactly as heard (1.0.33, t315u): with the original mix → mix + Σ (heard gain − 1)·stem·scale, sample-aligned
   *  the same way the preview mixer aligns them (bed at the first stem's start); without it → Σ heard stems.
   *  `tracks` is ignored for selection (kept for callers) — mute/solo/volume of the studio decide. */
  async function renderMusicMono(tracks,sr,padLead,totalDur,channels){
    sr=sr||nativeSr();
    try{await refreshBkPercAll()}catch(e){} // 1.0.104: the backing lane's percussive copy must exist before clipAudio is read
    const pad=Math.max(0,+padLead||0),nch=channels===2?2:1;
    const length=Math.max(1,Math.ceil((totalDur||dur())*sr));
    const music=musicTracks(); // incl. deleted AI lanes (ghosts, always silent)
    const off=new OfflineAudioContext(nch,length,sr);
    const merge=off.createGain();merge.gain.value=1;merge.connect(off.destination);
    // 1.0.77: hi/ho = equal-power half-widths at cut edges (same curve as the preview mixer); the source plays h past each cut edge
    function fadeNode(at,d,hi,ho){
      if(!(hi>0)&&!(ho>0))return null;
      const g=off.createGain();g.gain.value=1;
      if(hi>0){const t0=Math.max(0,at-hi),w=at+hi-t0;if(w>1e-4)try{g.gain.setValueCurveAtTime(fadeCurve(true),t0,w)}catch(e){}}
      if(ho>0){const t0=Math.max(0,at+d-ho);try{g.gain.setValueCurveAtTime(fadeCurve(false),t0,2*ho)}catch(e){}}
      return g;
    }
    function startSrc(src,buf,at,offset,d,hi,ho){
      hi=hi||0;ho=ho||0;
      const maxOff=Math.max(0,buf.duration-1e-4),o=clamp((offset||0)-hi,0,maxOff);
      const dd=Math.min(d!=null?Math.max(0.001,d+hi+ho):buf.duration,Math.max(0.001,buf.duration-o));
      let t=at-hi;let oo=o;if(t<0){oo+= -t;t=0}
      try{src.start(t,oo,Math.max(0.001,dd-(oo-o)))}catch(e){}
    }
    function sched(buf,gain,at,offset,d,hi,ho){
      if(!buf||!(Math.abs(gain)>1e-6))return;
      const src=off.createBufferSource();src.buffer=buf;
      const g=off.createGain();g.gain.value=gain;const fd=fadeNode(at,d!=null?d:buf.duration-(offset||0),hi,ho);
      if(fd){src.connect(fd);fd.connect(g)}else src.connect(g);g.connect(merge);
      startSrc(src,buf,at,offset,d,hi,ho);
    }
    const mx=state.mx13||{ab:0,duck:0,duckDb:DUCK.db};
    let duckCurve=null;
    function buildDuck(){
      const n=Math.max(2,Math.ceil(length/sr*50)+1),curve=new Float32Array(n);
      const vocals=[];
      for(const tr of music){
        if(mxKindFrom(tr.stem,tr.name)!=='vocal')continue;
        for(const c of tr.clips){
          const buf=clipAudio(tr,c);if(!buf)continue;
          const g=heardGain(tr,c);if(!(g>1e-4))continue;
          vocals.push({L:buf.getChannelData(0),R:buf.numberOfChannels>1?buf.getChannelData(1):buf.getChannelData(0),sr:buf.sampleRate,g,start:c.start||0,offset:c.offset||0,dur:c.dur||buf.duration});
        }
      }
      let env=0;const db=mx.duckDb!=null?mx.duckDb:DUCK.db;
      for(let i=0;i<n;i++){
        const t0=i/50,t1=t0+0.02;let acc=0;
        for(const v of vocals){
          const a=Math.max(v.start,t0),b=Math.min(v.start+v.dur,t1);if(b<=a)continue;
          const i0=Math.max(0,Math.floor((v.offset+a-v.start)*v.sr)),i1=Math.min(v.L.length,Math.floor((v.offset+b-v.start)*v.sr));
          let s=0,c=0;for(let k=i0;k<i1;k+=16){const x=(v.L[k]+v.R[k])*0.5;s+=x*x;c++}
          if(c)acc+=Math.sqrt(s/c)*v.g;
        }
        env=envFollowDt(env,vocalOpen(acc),1/50);
        curve[i]=mx.duck?duckLin(db,env):1;
      }
      return curve;
    }
    function schedMx(buf,g,scale,at,offset,d,tr,hi,ho){
      if(!buf||!mx.ab||!(g>1e-4)||!tr)return;
      const kind=mxKindFrom(tr.stem,tr.name);
      if(kind==='click')return;
      const mode=mx13Resolve(tr.eq13,kind),ducked=duckedKind(kind)&&!!mx.duck;
      if(mode==='off'&&!ducked)return;
      const src0=off.createBufferSource();src0.buffer=buf;
      const fdn=fadeNode(at,d!=null?d:buf.duration-(offset||0),hi,ho);if(fdn)src0.connect(fdn);
      const src=fdn||src0;
      const pre=mxPreset(kind,mode);
      let wet=src;
      if(pre){
        const lo=off.createBiquadFilter();lo.type='lowshelf';lo.frequency.value=pre.lf;lo.gain.value=pre.lo;
        const mid=off.createBiquadFilter();mid.type='peaking';mid.frequency.value=pre.mf;mid.Q.value=pre.mq||.7;mid.gain.value=pre.mid;
        const hi=off.createBiquadFilter();hi.type='highshelf';hi.frequency.value=pre.hf;hi.gain.value=pre.hi;
        const mk=off.createGain();mk.gain.value=Math.pow(10,(pre.mk||0)/20);
        src.connect(lo);lo.connect(mid);mid.connect(hi);hi.connect(mk);wet=mk;
      }
      const dg=off.createGain();
      if(ducked){
        const curve=duckCurve||(duckCurve=buildDuck());
        const t0=Math.max(0,at),dur=Math.max(0.05,+d||buf.duration);
        const i0=Math.max(0,Math.min(curve.length-1,Math.round(t0*50)));
        const i1=Math.max(i0+2,Math.min(curve.length,Math.round((t0+dur)*50)+1));
        const slice=curve.subarray(i0,i1);
        try{dg.gain.setValueCurveAtTime(slice.length>=2?slice:new Float32Array([curve[i0],curve[i0]]),t0,dur)}catch(e){dg.gain.value=curve[i0]}
      }else dg.gain.value=1;
      wet.connect(dg);
      const wG=off.createGain();wG.gain.value=g*scale;dg.connect(wG);wG.connect(merge);
      const dG=off.createGain();dG.gain.value=-g*scale;src.connect(dG);dG.connect(merge);
      startSrc(src0,buf,at,offset,d,hi,ho);
    }
    const heard=music.some(tr=>tr.clips.some(c=>heardGain(tr,c)>0));
    const arr=arrState(),bs=arr.mode==='bed'?bedSegs():[];
    const fz=new Map();for(const tr of music)fz.set(tr,laneFades(tr));
    const ffOf=(tr,c)=>(fz.get(tr)&&fz.get(tr).get(c))||{hi:0,ho:0};
    const clean=heard&&needsHeard()?await ensureHeard():null; // 1.0.35: clean mute (soft masks) — same bed as the preview
    if(clean){
      for(const q of bs)sched(clean,1,pad+q.start,q.offset,q.dur,q.hi,q.ho);
    }else if(state.mixBuf&&music.length&&arr.mode==='bed'){
      if(heard){
        for(const q of bs)sched(state.mixBuf,1,pad+q.start,q.offset,q.dur,q.hi,q.ho); // same segments as the preview bed
        for(const tr of music)for(const c of tr.clips){
          const buf=clipAudio(tr,c),raw=state.buffers.get(c.buf)||buf;if(!buf)continue;const ff=ffOf(tr,c),cd=clipAbsDur(c,raw);
          const d=heardGain(tr,c)-1;if(Math.abs(d)>=1e-6)sched(raw,d*(c.mixScale!=null?+c.mixScale:1),pad+(c.start||0),c.offset||0,cd,ff.hi,ff.ho);
          schedMx(buf,heardGain(tr,c),c.mixScale!=null?+c.mixScale:1,pad+(c.start||0),c.offset||0,cd,tr,ff.hi,ff.ho);
        }
      }
    }else{
      // 1.0.77: lane-only edits (or no original mix) → the edited stems are the song (the preview plays the same sum)
      const withMix=!!state.mixBuf;
      for(const tr of music)for(const c of tr.clips){
        const g=heardGain(tr,c);if(!(g>0))continue;
        const buf=clipAudio(tr,c);if(!buf)continue;const ff=ffOf(tr,c),cd=clipAbsDur(c,buf),sc=withMix&&c.mixScale!=null?+c.mixScale:1;
        sched(buf,g*sc,pad+(c.start||0),c.offset||0,cd,ff.hi,ff.ho);
        schedMx(buf,g,sc,pad+(c.start||0),c.offset||0,cd,tr,ff.hi,ff.ho);
      }
    }
    if(state.mixBuf)for(const tr of extraAudioTracks())for(const c of tr.clips){ // 1.0.77: pasted / imported audio on a plain lane (heard in the preview too)
      const g=heardGain(tr,c);if(!(g>0))continue;const buf=clipAudio(tr,c);if(!buf)continue;
      sched(buf,g,pad+(c.start||0),c.offset||0,clipAbsDur(c,buf));
    }
    const out=await off.startRendering();
    if(state.push)glueComp(out); // 1.0.53 📢 ดันสู้วง: gentle 2:1 glue on the music side (gain only goes DOWN → no new clipping; masterMusic sets −11 LUFS after)
    return out;
  }

  /**
   * Dual-mono ready WAV like reference「เด๋อ E」:
   * nom side = click+count-in only; other side = mono music only.
   * side 'R' → L=music R=nom (most common); 'L' → opposite.
   */
  /** 1.0.33: split a PCM16 stereo WAV into two mono PCM16 WAVs with the very same samples (L file, R file). */
  async function splitDualWav(blob){
    const ab=await blob.arrayBuffer(),dv=new DataView(ab);
    let p=12,fmt=null,data=null;
    while(p+8<=dv.byteLength){const id=String.fromCharCode(dv.getUint8(p),dv.getUint8(p+1),dv.getUint8(p+2),dv.getUint8(p+3)),sz=dv.getUint32(p+4,true);
      if(id==='fmt ')fmt={ch:dv.getUint16(p+10,true),sr:dv.getUint32(p+12,true),bits:dv.getUint16(p+22,true)};
      if(id==='data'){data={o:p+8,n:Math.min(sz,dv.byteLength-p-8)};break}
      p+=8+sz+(sz&1)}
    if(!fmt||!data||fmt.ch!==2||fmt.bits!==16)throw new Error('dual wav format');
    const frames=data.n>>2,src=new Int16Array(ab,data.o,frames*2);
    const one=c=>{const b=new ArrayBuffer(44+frames*2),v=new DataView(b),w=(o,t)=>{for(let i=0;i<4;i++)v.setUint8(o+i,t.charCodeAt(i))};
      w(0,'RIFF');v.setUint32(4,36+frames*2,true);w(8,'WAVE');w(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);
      v.setUint32(24,fmt.sr,true);v.setUint32(28,fmt.sr*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,frames*2,true);
      const o=new Int16Array(b,44,frames);for(let i=0;i<frames;i++)o[i]=src[2*i+c];return new Blob([b],{type:'audio/wav'})};
    return[one(0),one(1)];
  }
  function makeDualMonoBlob(musicMonoBuf,clickBuf,side,opt){
    opt=opt||{};
    const sr=clickBuf.sampleRate||musicMonoBuf.sampleRate||nativeSr();
    const n=Math.max(musicMonoBuf.length,clickBuf.length);
    const outL=new Float32Array(n),outR=new Float32Array(n);
    const m=musicMonoBuf.numberOfChannels>1
      ?(()=>{const a=musicMonoBuf.getChannelData(0),b=musicMonoBuf.getChannelData(1);const o=new Float32Array(musicMonoBuf.length);for(let i=0;i<o.length;i++)o[i]=0.5*(a[i]+b[i]);return o})()
      :musicMonoBuf.getChannelData(0);
    const c0=clickBuf.getChannelData(0);
    const c1=clickBuf.numberOfChannels>1?clickBuf.getChannelData(1):c0;
    const ck=new Float32Array(clickBuf.length);
    for(let i=0;i<ck.length;i++)ck[i]=0.5*(c0[i]+c1[i]);
    const nomRight=side!=='L';
    for(let i=0;i<n;i++){
      const mv=i<m.length?m[i]:0, cv=i<ck.length?ck[i]:0;
      if(nomRight){outL[i]=mv;outR[i]=cv}else{outL[i]=cv;outR[i]=mv}
    }
    fadeHardStarts(side!=='L'?[outL]:[outR],sr,EDGE_IN,opt.lead);fadeFileStart(side!=='L'?[outR]:[outL],sr);
    let buf=ac().createBuffer(2,n,sr);buf.copyToChannel(outL,0);buf.copyToChannel(outR,1);
    if(opt.trimEnd!==false){const mus=side!=='L'?outL:outR,nom=side!=='L'?outR:outL;const tr=trimExportTail([mus],[nom],sr,{skipSec:opt.lead||0});
      if(tr.trimmed){buf=ac().createBuffer(2,tr.music[0].length,sr);if(side!=='L'){buf.copyToChannel(tr.music[0],0);buf.copyToChannel(tr.nom[0],1)}else{buf.copyToChannel(tr.nom[0],0);buf.copyToChannel(tr.music[0],1)}}}
    return bufToWavBlob(buf,{targetPeak:opt.targetPeak!=null?opt.targetPeak:0.95,maxGain:opt.maxGain!=null?opt.maxGain:1.5});
  }

  /**
   * Export click track for full timeline: spoken count-in baked at head, then song clicks.
   * Matches working dual-mono packs (count-in lives on the nom channel, not a separate short file).
   */
  /** Data 1.0.97: re-lay the exported นอม/นับเข้า channel by the lanes as they sit on the timeline (moved / cut / emptied), so the file SetSod gets
   *  matches the mixdown. Untouched lanes → no change. Only for ⏪ นับก่อน (the count-in is baked at the head, pad = its length). */
  function applyNomLanes(buf,pad,lead,ciMode){
    try{if(!buf||ciMode==='over')return false;
      const lanes=state.tracks.filter(t=>t.type==='audio'&&(t.stem==='click'||t.stem==='countin')&&t.clips).map(t=>({stem:t.stem,clips:t.clips.map(c=>({start:+c.start||0,offset:+c.offset||0,dur:+c.dur||0,gain:c.gain!=null?c.gain:1,ed:c.ed?1:0})),
        bufDur:Math.max(0,...t.clips.map(c=>{const b=state.buffers.get(c.buf);return b?b.duration:0}))}));
      const chs=[];for(let c=0;c<buf.numberOfChannels;c++)chs.push(buf.getChannelData(c));
      return relayGuideByLanes(chs,buf.sampleRate,pad,lead,musicStart(),lanes)
    }catch(e){console.warn('nom lanes',e);return false}}
  function subOf(opt){const s=+opt.sub;if(s===2||s===3||s===4)return s;const i=meterInfo(opt.meter);return i&&i.sub>1?i.sub:1}
  function makeExportClickBuf(musicDur,bpm,sr,opt){
    opt=opt||{};sr=sr||nativeSr();bpm=Math.max(40,Math.min(240,+bpm||120));
    if(!opt._seg&&songSegs()){ // Data 1.0.79: tempo map — each song's own grid, count-in once at the start
      const ciMode=opt.ciMode==='over'?'over':'pre',ci=Math.max(0,Math.min(4,+(opt.ci||0)|0)),pace=countPaceNorm(opt.countPace),sg0=songSegs()[0];
      const lead=ciMode==='pre'?ciBeats(ci,opt.meter)*(60/sg0.bpm)*pace:0;
      const buf=mapGrid(+musicDur||1,sr,lead,(d,b,t0,first,a,e)=>makeExportClickBuf(d,b,sr,{...opt,_seg:1,t0,ci:first?opt.ci:0,
        endT:opt.endT!=null&&isFinite(opt.endT)?Math.max(0,+opt.endT-a):undefined,
        markers:(opt.markers||[]).filter(m=>+m.t>=a-1e-6&&+m.t<e).map(m=>({...m,t:+m.t-a}))}).buf);
      return{buf,ciSec:lead,totalDur:lead+Math.max(0.5,+musicDur||1),sr,tm:songTempoMap()};
    }
    const ciMode=opt.ciMode==='over'?'over':'pre';
    const ci=Math.max(0,Math.min(4,+(opt.ci||0)|0));
    const style=opt.style||'normal',flourish=!!opt.flourish,t0=Math.max(0,+opt.t0||0);
    const rate=opt.rate===2?2:1,accent=opt.accent!==false,pace=countPaceNorm(opt.countPace);
    const spb=60/bpm,beatSp=spb*pace,nWords=ciBeats(ci,opt.meter),ciSec=ciMode==='pre'?nWords*beatSp:0,total=ciSec+Math.max(0.5,+musicDur||1);
    const endT=Math.min(+musicDur||1,opt.endT!=null&&isFinite(opt.endT)?+opt.endT:Infinity); // song-time click stop
    const n=Math.max(1,Math.ceil(total*sr));
    const L=new Float32Array(n),R=new Float32Array(n);
    const hasVoice=CI_WORDS.some(w=>CI_VOICE[w]);
    // —— count-in (baked, pre-roll) — Data 1.0.69 (MUS-23b): the SAME generator as the นับเข้า lane the preview plays
    //    (makeCountInBuf: words + ticks on every pace step), at the lane's level relative to the click lane (opt.ciGain).
    //    The file used to bake its own variant (other levels, half-time first bar) and — worse — ทำดาต้า never passed the
    //    pace, so with จังหวะนับ ½ the file counted twice as fast and its clicks started 2 beats early.
    if(ciMode==='pre'&&nWords){const cib=makeCountInBuf(ci,bpm,sr,pace,opt.meter);if(cib){const g=opt.ciGain!=null?+opt.ciGain:1,a0=cib.getChannelData(0),a1=cib.numberOfChannels>1?cib.getChannelData(1):a0;
      for(let i=0;i<a0.length&&i<n;i++){L[i]+=a0[i]*g;R[i]+=a1[i]*g}}}
    // —— song clicks (after any pre-roll), grid locked to music t0 ——
    const songBars=Math.ceil(Math.max(0,musicDur-t0)/(spb*4))+1;
    if(style==='ref'||style==='normal'){
      // Data 1.0.30: generic grid — rate (every beat / every 2 beats) · accent on/off · spoken cues
      const grid=clickGrid(t0,bpm,rate,endT);
      const mt=normMeter(opt.meter),words=cueWords(grid,opt.markers,t0,bpm,rate,{cues:!!opt.cues,ciMode,ci,pace,meter:mt});
      grid.forEach((t,k)=>{
        const at=Math.floor((ciSec+t)*sr);if(at>=n)return;
        const acc=accent&&((mt&&rate===1)?meterAccent(mt,k):k%4===0),w=words.get(k);
        let spoke=false;if(w&&hasVoice)spoke=mixVoiceAt(L,R,at,w,sr,1.1);
        const amp=spoke?0.35:1;
        if(style==='ref')beepAt(L,R,at,sr,amp*(acc?1:0.9),acc);
        else hitAt(L,R,at,sr,acc?2100:1300,(acc?1.2:0.78)*amp,13);
        // 1.0.96: จังหวะย่อย — soft ticks between the pulses (opt.sub 2 = ครึ่ง · 3 = สามพยางค์ · 4 = สิบหก; dotted meters default 3)
        const sub=subOf(opt),stp=(grid[1]!=null?grid[1]-grid[0]:60/bpm*(rate===2?2:1));
        if(sub>1&&k+1<grid.length+1)for(let j=1;j<sub;j++){const a2=Math.floor((ciSec+t+stp*j/sub)*sr);if(a2<n&&t+stp*j/sub<=endT){
          if(style==='ref')beepAt(L,R,a2,sr,0.22,false);else hitAt(L,R,a2,sr,1000,0.2,9)}}
      });
    }else for(let beat=0;;beat++){
      const t=ciSec+t0+beat*spb;if(t>=total-1e-6||t-ciSec>=endT)break;
      const at=Math.floor(t*sr);if(at>=n)break;
      const b4=beat%4;
      if(style==='rock'){
        if(b4===0)hitAt(L,R,at,sr,1900,1.05,15);
        else if(b4===2)hitAt(L,R,at,sr,1650,0.72,12);
        if(b4===1||b4===3)hitAt(L,R,at,sr,950,0.78,10);
      }else if(style==='samcha'){
        if(b4===0)hitAt(L,R,at,sr,2100,1.0,15);
        else if(b4===1){hitAt(L,R,at,sr,1450,0.48,9);hitAt(L,R,at+Math.floor(spb*0.5*sr),sr,1550,0.58,9);hitAt(L,R,at+Math.floor(spb*0.75*sr),sr,1550,0.58,9)}
        else if(b4===2){hitAt(L,R,at,sr,1350,0.42,9);hitAt(L,R,at+Math.floor(spb*0.5*sr),sr,1500,0.55,9);hitAt(L,R,at+Math.floor(spb*0.75*sr),sr,1500,0.55,9)}
        else hitAt(L,R,at,sr,1250,0.5,10);
      }else if(style==='slow'){
        if(b4===0)hitAt(L,R,at,sr,1600,0.95,18);
        else if(b4===2)hitAt(L,R,at,sr,1150,0.48,13);
      }
    }
    if(flourish&&style!=='ref'){
      for(let bar=7;bar<songBars;bar+=8){
        const tf=ciSec+t0+(bar*4+3)*spb;if(tf-ciSec>=endT)break;
        for(let k=0;k<6;k++){
          const at=Math.floor((tf+k*(spb/6))*sr);if(at<0||at>=n)break;
          hitAt(L,R,at,sr,2200-k*120,0.42+k*0.04,8);
        }
      }
    }
    const buf=floatToBuf(L,R,sr);
    return{buf,ciSec,totalDur:total,sr};
  }
  /** Studio preview opts from the recipe (Data 1.0.30) — same generator as export, no pre-roll shift unless 'pre'. */
  // pre-roll count-in bars that shift the music (0 when counting over the intro)
  function preCi(){const v=+(typeof document!=='undefined'&&document.getElementById('rCi')?.value)||0;return state.nomOpt&&state.nomOpt.ciMode==='over'?0:v}
  /** 1.0.53 (MUS-14) 📢: transient clamp (see below) + stereo-linked RMS compressor, 2:1, soft knee 6 dB, threshold 2 dB under the gated level,
   *  attack 15 ms / release 250 ms, at most 6 dB reduction, no make-up (never raises a sample). In place; returns {thr,maxGr}. */
  function glueComp(buf){
    const sr=buf.sampleRate,n=buf.length,ch=[];for(let c=0;c<buf.numberOfChannels;c++)ch.push(buf.getChannelData(c));
    if(!n)return null;
    // (1) transient clamp: with กลอง muted the loudest 0.5 % are drum hits that leak through the other lanes (measured on
    //     ไม่ได้เลวขนาดนั้น: 99.5 % = −17 dBFS but 99.9 % = −9 dBFS, every beat) — they, not the music, capped the −11 LUFS gain.
    //     2 ms look-ahead, 60 ms release, at most 8 dB, gain only goes down.
    let clampGr=0;{const st=Math.max(1,Math.floor(n/400000)),smp=[];for(let i=0;i<n;i+=st){let v=0;for(const x of ch){const a=x[i]<0?-x[i]:x[i];if(a>v)v=a}smp.push(v)}
      smp.sort((p,q)=>p-q);const c=smp[Math.min(smp.length-1,Math.floor(smp.length*0.995))];
      if(c>1e-5){const LA=Math.max(1,Math.floor(0.002*sr)),floor=Math.pow(10,-8/20),need=new Float32Array(n);
        for(let i=0;i<n;i++){let v=0;for(const x of ch){const a=x[i]<0?-x[i]:x[i];if(a>v)v=a}need[i]=v>c?Math.max(c/v,floor):1}
        const mn=new Float32Array(n),dq=new Int32Array(n);let h=0,t=0;
        for(let i=n-1;i>=0;i--){while(t>h&&need[dq[t-1]]>=need[i])t--;dq[t++]=i;while(dq[h]>i+LA)h++;mn[i]=need[dq[h]]}
        const aA=Math.exp(-1/(LA/2+1)),aRel=Math.exp(-1/(0.06*sr));let g=1;
        for(let i=0;i<n;i++){const q=mn[i];g=q<g?aA*g+(1-aA)*q:aRel*g+(1-aRel)*q;if(g>q)g=q;if(g<1){for(const x of ch)x[i]*=g;const d=-20*Math.log10(g);if(d>clampGr)clampGr=d}}}}
    // (2) gentle RMS glue
    const W=Math.max(1,Math.floor(0.4*sr));let gs=0,gn=0;
    for(let i=0;i+W<=n;i+=W){let q=0;for(const x of ch)for(let j=i;j<i+W;j++)q+=x[j]*x[j];q/=W*ch.length;if(q>1e-7){gs+=q;gn++}}
    if(!gn)return null;
    const lvl=10*Math.log10(gs/gn),thr=lvl-2,R=2,K=6,MAXGR=6;
    const aR=Math.exp(-1/(0.010*sr)),aA=Math.exp(-1/(0.015*sr)),aRel=Math.exp(-1/(0.25*sr));
    let e=0,g=0,maxGr=0;
    for(let i=0;i<n;i++){
      let q=0;for(const x of ch)q+=x[i]*x[i];q/=ch.length;
      e=aR*e+(1-aR)*q;const L=10*Math.log10(e+1e-12),o=L-thr;
      let gr=o>K/2?o*(1-1/R):o>-K/2?(1-1/R)*(o+K/2)*(o+K/2)/(2*K):0;if(gr>MAXGR)gr=MAXGR;
      g=gr>g?aA*g+(1-aA)*gr:aRel*g+(1-aRel)*gr;if(g>maxGr)maxGr=g;
      const m=Math.pow(10,-g/20);for(const x of ch)x[i]*=m;
    }
    state._glue={thr:+thr.toFixed(1),maxGr:+maxGr.toFixed(2),clampGr:+clampGr.toFixed(2)};
    return state._glue;
  }
  function previewNomOpt(){
    const o=state.nomOpt||{};
    // 1.0.69: the preview nom is the file's nom — same click style (ติก/บี๊บ/ร็อค/สามช่า/ช้า) and ลูกเล่น, not a plain audition click
    const st=['ref','normal','rock','samcha','slow'].includes(o.style)?o.style:'normal';
    return{style:st,flourish:!!o.flourish&&st!=='ref',rate:o.rate===2?2:1,accent:o.accent!==false,ciMode:o.ciMode==='pre'?'pre':'over',
      ci:o.ciMode==='over'?(o.ci|0):0,cues:!!o.cues,markers:state.markers,endT:o.endT,countPace:countPaceNorm(o.countPace),meter:normMeter(o.meter),sub:o.sub};
  }
  /** Mono sum of chosen stems (for the quiet guide bed on the nom side), regardless of mute. */
  async function renderStemsMono(keys,sr,padLead,totalDur){
    const set=new Set(keys||[]);
    let trs=state.tracks.filter(t=>t.type==='audio'&&t.stem&&!isAuxStem(t.stem)&&t.clips.length&&(set.has(t.stem)||set.has(t.fineOf)||set.has(FINE_CHILD[t.stem])));
    // 1.0.68: a parent lane that is split into sub-lanes (ร้อง → นำ + คอรัส) is the same sound twice — keep the sub-lanes only
    trs=trs.filter(t=>!trs.some(x=>x!==t&&x.fineOf&&x.fineOf===t.stem));
    if(!trs.length)return null;
    const length=Math.max(1,Math.ceil((totalDur||dur())*sr));
    const off=new OfflineAudioContext(1,length,sr);
    for(const tr of trs){const fd=laneFades(tr);for(const c of tr.clips){
      const buf=state.buffers.get(c.buf);if(!buf)continue;
      const src=off.createBufferSource();src.buffer=buf;
      // 1.0.68: at the clip's own place on the timeline (pad + start), exactly like the music bed — not at the file start
      // 1.0.77: only the clip's own part (split / section edits) with the join crossfade
      const ff=fd.get(c)||{hi:0,ho:0},d=clipAbsDur(c,buf),at0=Math.max(0,+padLead||0)+(c.start||0);
      let head=src;
      if(ff.hi>0||ff.ho>0){const g=off.createGain();src.connect(g);head=g;
        if(ff.hi>0){const t0=Math.max(0,at0-ff.hi),w=at0+ff.hi-t0;if(w>1e-4)try{g.gain.setValueCurveAtTime(fadeCurve(true),t0,w)}catch(e){}}
        if(ff.ho>0)try{g.gain.setValueCurveAtTime(fadeCurve(false),Math.max(0,at0+d-ff.ho),2*ff.ho)}catch(e){}}
      head.connect(off.destination);
      let at=at0-ff.hi,o=clamp((c.offset||0)-ff.hi,0,Math.max(0,buf.duration-1e-4));if(at<0){o+=-at;at=0}
      try{src.start(at,o,Math.max(0.001,Math.min(buf.duration-o,d+ff.hi+ff.ho)))}catch(e){}
    }}
    return await off.startRendering();
  }
  /* Data 1.0.68 (MUS-23): ☑ ไกด์เบาฝั่งนอม is in the นอม ear of the ทำดาต้า file (stems chosen there, NOT following M — by design),
     but the preview never played it, so the file had a singer in the nom ear the page never let you hear ("เสียงซ้อน").
     The preview now plays the same guide bed on the nom side at the same level rule (−N dBFS RMS of the bed, like masterNom). */
  function guideRecipe(){const g=state.recipe&&state.recipe.guide;return g&&g.on&&Array.isArray(g.stems)&&g.stems.length?g:null}
  function guideKey(g){if(!g)return'';const set=new Set(g.stems);return g.stems.slice().sort().join(',')+'@'+(+g.db)+'#'+state.tracks.filter(t=>t.type==='audio'&&t.stem&&(set.has(t.stem)||set.has(t.fineOf)||set.has(FINE_CHILD[t.stem]))).map(t=>t.stem+':'+t.clips.map(c=>c.buf+'/'+(+c.start||0).toFixed(4)).join(';')).join('|')}
  async function refreshGuideBed(){
    const g=guideRecipe(),key=guideKey(g);
    if(!g){const had=!!(state._gb&&state._gb.buf);state._gb=null;if(had&&state.playing)try{softReseed(playheadT())}catch(e){}return null}
    if(state._gb&&state._gb.key===key)return state._gb.p||state._gb;
    const job={key,buf:null,gain:0,p:null};state._gb=job;
    job.p=(async()=>{const sr=nativeSr();const b=await renderStemsMono(g.stems,sr,0,dur());if(state._gb!==job)return null;
      if(!b){state._gb=null;return null}
      const x=b.getChannelData(0);let q=0;for(let i=0;i<x.length;i++)q+=x[i]*x[i];const rms=10*Math.log10(q/Math.max(1,x.length)+1e-20);
      job.gain=Math.pow(10,((isFinite(+g.db)?+g.db:-28)-rms)/20);if(!isFinite(job.gain))job.gain=0;job.buf=b;job.p=null;
      if(state.playing)try{softReseed(playheadT())}catch(e){}
      return job})();
    return job.p}
  /** Mastered dual-mono like the reference: music −11 LUFS (TP-safe limit), nom peaks −0.5 dBFS, optional guide bed. */
  function makeRefDualBlob(musicMonoBuf,nomBuf,side,opt){
    opt=opt||{};const sr=nomBuf.sampleRate;
    const mono=b=>{if(!b)return null;if(b.numberOfChannels<2)return b.getChannelData(0);const a=b.getChannelData(0),c=b.getChannelData(1),o=new Float32Array(b.length);for(let i=0;i<o.length;i++)o[i]=0.5*(a[i]+c[i]);return o};
    const n=Math.max(musicMonoBuf.length,nomBuf.length);
    const pad=x=>{if(!x)return null;if(x.length===n)return x;const o=new Float32Array(n);o.set(x.subarray(0,Math.min(n,x.length)));return o};
    const music=pad(mono(musicMonoBuf)),nom=pad(mono(nomBuf)),guide=opt.guideBuf?pad(mono(opt.guideBuf)):null;
    if(opt.gate!==false){try{gateQuiet([music],sr)}catch(e){console.warn('gateQuiet',e)}} // 1.0.101: silent stretches = true silence (no vocal ghost)
    if(opt.swish!==false){try{cleanSwish([music],sr)}catch(e){console.warn('cleanSwish',e)}} // 1.0.100: AI-stem hiss / blinking HF bleed out of the music side
    fadeHardStarts([music],sr,EDGE_IN,opt.lead);fadeFileStart([nom],sr);if(guide)fadeFileStart([guide],sr);
    // 1.0.55 🏠 house sound on the music side only (nom/click untouched); target −12 LUFS, never above the −11 cap, TP ≤ −1 dBTP
    let hs=null,musicIn=music;
    if(opt.house){hs=houseSound(new Float32Array(music),sr,{glue:opt.houseGlue!==false,clamp:opt.houseGlue!==false});musicIn=hs.y}
    const mm=opt.loud!==false?masterMusic(musicIn,sr,(opt.lufs===-14||opt.lufs===-10||opt.lufs===-12)?opt.lufs:-12,opt.tpDb!=null?opt.tpDb:-1):{y:musicIn,grDb:0,lufs:null};
    // Data 1.0.98: the compress + make-up gain lifted quiet sections (rests, breaks, stem bleed) ~13 dB relative to the loud ones — pull them back
    let rq=null;if(opt.loud!==false&&opt.quietRestore!==false){try{rq=restoreQuiet(mm.y,music,sr)}catch(e){console.warn('restoreQuiet',e)}}
    const nm=masterNom(nom,sr,opt.clickPeakDb!=null?opt.clickPeakDb:-0.5,guide,opt.guideDb!=null?opt.guideDb:-28);
    let musicOut=mm.y,nomOut=nm;
    if(opt.trimEnd!==false){const tr=trimExportTail([musicOut],[nomOut],sr,{skipSec:opt.lead||0});if(tr.trimmed){musicOut=tr.music[0];nomOut=tr.nom[0]}}
    const chans=side==='L'?[nomOut,musicOut]:[musicOut,nomOut];
    const blob=new Blob([wav16(chans,sr)],{type:'audio/wav'});
    return{blob,report:{lufs:mm.lufs,grDb:mm.grDb,musicPeak:peakAbs(mm.y),nomPeak:peakAbs(nm),sr,house:hs?hs.glue:null,quiet:rq}};
  }
  /** Auto end marker time (song s) from the rendered music. */
  function autoEndT(musicMonoBuf,t0,bpm,rate,lead){
    const x=musicMonoBuf.getChannelData(0),sr=musicMonoBuf.sampleRate,skip=Math.floor((lead||0)*sr);
    return autoEnd(skip?x.subarray(skip):x,sr,t0,bpm,rate);
  }

  function bufToWavBlob(buf,opt){
    const ch=[];for(let c=0;c<buf.numberOfChannels;c++)ch.push(buf.getChannelData(c));
    return new Blob([encodeWavPCM16(ch,buf.sampleRate,opt||{})],{type:'audio/wav'});
  }

  function hitAt(L,R,at,sr,freq,amp,ms){
    const n=L.length,len=Math.max(1,Math.floor((ms||12)*sr/1000));
    for(let i=0;i<len&&at+i<n;i++){
      // exponential decay — less click/alias than linear ramp
      const env=Math.exp(-3.2*i/len),v=Math.sin(2*Math.PI*freq*i/sr)*env*amp;
      L[at+i]+=v;R[at+i]+=v;
    }
  }
  // Nudge click-grid phase (t0). Replace click buffer in place — never full syncGuideTracks
  // while playing (that rebuilt tracks mid-mix and killed nom).
  function nudgeNom(deltaSec){
    state.t0=Math.max(0,Math.round(((+state.t0||0)+(+deltaSec||0))*1000)/1000);
    try{
      const bpm=state.bpm||120;
      const ci=preCi();
      const sr=nativeSr();
      const spb=60/bpm,ciSec=ciBeats(ci,state.nomOpt&&state.nomOpt.meter)*spb;
      let musicDur=1;
      for(const tr of state.tracks){
        if(tr.type!=='audio'||!tr.stem||isGuideStem(tr.stem))continue;
        for(const c of tr.clips){
          const b=state.buffers.get(c.buf);
          musicDur=Math.max(musicDur,b?b.duration:c.dur||0);
        }
      }
      const click=state.nomOpt?makeExportClickBuf(musicDur,bpm,sr,{...previewNomOpt(),t0:state.t0}).buf:makeClickBuf(musicDur,bpm,sr,{style:'normal',flourish:false,t0:state.t0});
      const cid=putBuf(click);
      let ct=state.tracks.find(t=>t.stem==='click');
      if(!ct){
        const nomV=state.nomVol!=null?state.nomVol:140;
        ct=addAudioTrack('เมโทรนอม / นอม','#45c4d4');ct.stem='click';ct.vol=nomV;
      }
      ct.mute=!state.metro;
      ct.clips=[{id:uid(),buf:cid,start:ciSec,offset:0,dur:click.duration,gain:1,peaks:peaksOf(click),name:'click'}];
      renderArrange();renderTracks();renderMixer();
      // Must reseed so new click buffer enters the mixer (once per nudge — not every menu)
      if(state.playing)softReseed(playheadT());
    }catch(e){}
    return state.t0;
  }
  // Re-run onset detect + rebuild nom so clicks lock to the song again
  function relockBeat(){
    const g=detectBeatGrid('drums');
    state.bpm=g.bpm;state.t0=g.t0;
    try{
      const bpmEl=typeof document!=='undefined'&&document.getElementById('bpm');
      if(bpmEl)bpmEl.value=String(Math.round(g.bpm*100)/100);
      const ci=preCi();
      syncGuideTracks({bpm:g.bpm,t0:g.t0,ci,metroOn:true,preview:true});
      state.metro=true;
      const m=typeof document!=='undefined'&&document.getElementById('chkMetro');if(m)m.checked=true;
    }catch(e){}
    return g;
  }
  // Beat grid: same onset idea as live SetSod detectBpm — prefer full mix (like analyzing the song
  // channel), then drums/bass. Returns {bpm, t0} where t0 = first downbeat (sec).
  // Data 1.0.31: whole-song beat grid (data-beat.js) — precise BPM (3 dp) + downbeat phase on beats 1&3.
  // Source = original mix (always present after AI split), else the loudest music track.
  function detectBeatGrid(){
    let buf=state.mixBuf||null;
    if(buf&&(state.songs||[]).length>1){const r=detectSongRange(0);if(r)return{bpm:r.bpm,t0:r.t0,conf:r.conf}}
    if(!buf){let best=null,bestR=-1;
      for(const tr of state.tracks){if(tr.type!=='audio'||!tr.clips[0]||isGuideStem(tr.stem))continue;
        const b=state.buffers.get(tr.clips[0].buf);if(!b)continue;const d=b.getChannelData(0);let q=0;for(let i=0;i<d.length;i+=97)q+=d[i]*d[i];if(q>bestR){bestR=q;best=b}}
      buf=best}
    if(!buf)return{bpm:state.bpm||120,t0:+state.t0||0,conf:0};
    const L=buf.getChannelData(0),R=buf.numberOfChannels>1?buf.getChannelData(1):L,m=new Float32Array(L.length);
    for(let i=0;i<m.length;i++)m[i]=0.5*(L[i]+R[i]);
    const r=detectBeat(m,buf.sampleRate);
    state.beatInfo=r;
    return{bpm:r.bpm,t0:r.t0,conf:r.conf};
  }
  function makeClickWav(durSec,bpm,sr,opt){
    opt=opt||{};sr=sr||nativeSr();bpm=Math.max(40,Math.min(240,+bpm||120));
    const style=opt.style||'normal',flourish=!!opt.flourish,t0=Math.max(0,+opt.t0||0);
    const n=Math.max(1,Math.ceil((durSec||1)*sr));
    const L=new Float32Array(n),R=new Float32Array(n);
    const spb=60/bpm;
    const bars=Math.ceil(Math.max(0,(durSec||1)-t0)/(spb*4))+1;
    for(let beat=0;;beat++){
      const t=t0+beat*spb;if(t>=durSec+1e-6)break;
      const at=Math.floor(t*sr);if(at>=n)break;
      const b4=beat%4;
      if(style==='rock'){
        if(b4===0)hitAt(L,R,at,sr,1800,0.62,14);
        else if(b4===2)hitAt(L,R,at,sr,1600,0.4,12);
        if(b4===1||b4===3)hitAt(L,R,at,sr,900,0.48,10); // backbeat
      }else if(style==='samcha'){
        // สามช่า: เน้น 1 · cha-cha บน 2& และ 3&
        if(b4===0)hitAt(L,R,at,sr,2000,0.58,14);
        else if(b4===1){hitAt(L,R,at,sr,1400,0.28,9);hitAt(L,R,at+Math.floor(spb*0.5*sr),sr,1500,0.38,9);hitAt(L,R,at+Math.floor(spb*0.75*sr),sr,1500,0.38,9)}
        else if(b4===2){hitAt(L,R,at,sr,1300,0.26,9);hitAt(L,R,at+Math.floor(spb*0.5*sr),sr,1450,0.36,9);hitAt(L,R,at+Math.floor(spb*0.75*sr),sr,1450,0.36,9)}
        else hitAt(L,R,at,sr,1200,0.3,10);
      }else if(style==='slow'){
        // half-time accents on same grid (does not stretch the song)
        if(b4===0)hitAt(L,R,at,sr,1500,0.45,16);
        else if(b4===2)hitAt(L,R,at,sr,1100,0.22,12);
      }else{
        const accent=b4===0;hitAt(L,R,at,sr,accent?2000:1200,accent?0.85:0.5,12);
      }
    }
    if(flourish){
      for(let bar=7;bar<bars;bar+=8){
        const tf=t0+(bar*4+3)*spb; // ท้ายห้องที่ 8 on grid
        for(let k=0;k<6;k++){
          const at=Math.floor((tf+k*(spb/6))*sr);if(at<0||at>=n)break;
          hitAt(L,R,at,sr,2200-k*120,0.35+k*0.04,8);
        }
      }
    }
    const buf=ac().createBuffer(2,n,sr);buf.copyToChannel(L,0);buf.copyToChannel(R,1);
    // Click below stem peak so music stays full; soft limit inside encoder
    return bufToWavBlob(buf,{targetPeak:0.72,maxGain:1});
  }
  // แทร็กลูกเล่นแยก (percussion accents) — ส่งเป็น stem ชื่อลูกเล่น
  function makeFlourishWav(durSec,bpm,sr,style,t0){
    sr=sr||nativeSr();bpm=Math.max(40,Math.min(240,+bpm||120));t0=Math.max(0,+t0||0);
    const n=Math.max(1,Math.ceil((durSec||1)*sr));
    const L=new Float32Array(n),R=new Float32Array(n);
    const spb=60/bpm;
    for(let beat=0;;beat++){
      const t=t0+beat*spb;if(t>=durSec+1e-6)break;
      const at=Math.floor(t*sr);if(at>=n)break;
      const b4=beat%4;
      if(style==='rock'&&(b4===1||b4===3))hitAt(L,R,at,sr,700,0.22,18);
      if(style==='samcha'&&(b4===1||b4===2)){
        hitAt(L,R,at+Math.floor(spb*0.5*sr),sr,600,0.18,14);
        hitAt(L,R,at+Math.floor(spb*0.75*sr),sr,650,0.18,14);
      }
      if(style==='slow'&&b4===0)hitAt(L,R,at,sr,500,0.12,24);
    }
    const buf=ac().createBuffer(2,n,sr);buf.copyToChannel(L,0);buf.copyToChannel(R,1);
    return bufToWavBlob(buf,{targetPeak:0.55,maxGain:1});
  }

  function floatToBuf(L,R,sr){
    const n=L.length,buf=ac().createBuffer(2,n,sr||nativeSr());
    buf.copyToChannel(L instanceof Float32Array?L:Float32Array.from(L),0);
    buf.copyToChannel(R instanceof Float32Array?R:Float32Array.from(R),1);
    return buf;
  }
  // Spoken one–two–three–four (same sfx as live SetSod). Lead-in so attack lands on the beat.
  const CI_WORDS=['one','two','three','four','five','six']; // 1.0.91: five/six for 5/4 and 6/8
  const CI_VOICE={};const CI_LEAD=0.001;let CI_LOAD=null; // voices are lead-trimmed at load (1 ms kept) — 1.0.31
  const SAY_WORDS=Object.keys(SAY_TEXT).filter(w=>!SAY_NUM.includes(w)).flatMap(w=>[w,w+'-f']);const SAY_VOICE={}; // 1.0.67 📣 sfx/say-<w>[-f].mp3 (Thai neural voice ชาย / -f หญิง, trimmed + normalised)
  function loadCiVoices(){
    if(CI_LOAD)return CI_LOAD;
    CI_LOAD=(async()=>{
      try{
        const a=ac();
        await Promise.all([...CI_WORDS,...SAY_WORDS.map(w=>'say:'+w)].map(async key=>{
          try{
            const say=key.startsWith('say:'),w=say?key.slice(4):key,BANK=say?SAY_VOICE:CI_VOICE;
            const r=await fetch(say?'sfx/say-'+w+'.mp3':'sfx/ci-'+w+'.mp3');if(!r.ok)return;
            const b=await a.decodeAudioData((await r.arrayBuffer()).slice(0));
            // 1.0.31: trim decoder priming / lead silence so the word attack lands on the nom click (Chromium kept ~13 ms of mp3 delay)
            const d0=b.getChannelData(0);let k=0;while(k<d0.length&&Math.abs(d0[k])<0.01)k++;k=Math.max(0,k-Math.round(0.001*b.sampleRate));
            if(k>0&&k<d0.length-64){const nb=a.createBuffer(b.numberOfChannels,b.length-k,b.sampleRate);for(let c=0;c<b.numberOfChannels;c++)nb.getChannelData(c).set(b.getChannelData(c).subarray(k));BANK[w]=nb}else BANK[w]=b;
          }catch(e){}
        }));
      }catch(e){}
      for(const w of SAY_NUM)if(CI_VOICE[w])SAY_VOICE[w]=CI_VOICE[w]; // 1.0.96: counted words share the นับเข้า voices
      try{if(state.markers.some(m=>m.kind==='say')){syncSayTracks();applyLiveMix();renderArrange()}}catch(e){}
      return CI_VOICE;
    })();
    return CI_LOAD;
  }
  function mixVoiceAt(L,R,at,word,sr,amp,bank){
    const src=(bank||CI_VOICE)[word];if(!src)return false;
    const s0=src.getChannelData(0),s1=src.numberOfChannels>1?src.getChannelData(1):s0;
    const lead=Math.floor(CI_LEAD*sr);
    const start=Math.max(0,at-lead);
    const gain=amp==null?1:amp;
    const ratio=src.sampleRate/sr;
    const outLen=Math.ceil(s0.length/ratio);
    for(let i=0;i<outLen&&start+i<L.length;i++){
      const x=i*ratio,i0=x|0,f=x-i0,i1=Math.min(i0+1,s0.length-1);
      L[start+i]+=(s0[i0]*(1-f)+s0[i1]*f)*gain;
      R[start+i]+=(s1[i0]*(1-f)+s1[i1]*f)*gain;
    }
    return true;
  }
  // Loud spoken 1–2–3–4 count-in for ci bars (before music). Returns AudioBuffer.
  // 1.0.49: pace stretches word spacing (0.5/1/2/4) so pad matches syncGuideTracks ciSec.
  function makeCountInBuf(bars,bpm,sr,pace,meter){
    bars=Math.max(0,Math.min(4,+bars||0));sr=sr||nativeSr();bpm=Math.max(40,Math.min(240,+bpm||120));
    if(!bars)return null;
    const p=countPaceNorm(pace),spb=60/bpm,beatSp=spb*p,mb=barBeats(meter),lead=meterBeats(meter)?2:0,mw=meterWords(meter),nWords=ciBeats(bars,meter),sec=nWords*beatSp,n=Math.max(1,Math.ceil(sec*sr));
    const L=new Float32Array(n),R=new Float32Array(n);
    const hasVoice=CI_WORDS.some(w=>CI_VOICE[w]);
    for(let i=0;i<nWords;i++){
      // 1.0.93: with a time signature the pre-roll opens with the "1 2" lead (words 0..1), then the bars: 1 2 | 1 2 3 4
      const at=Math.floor(i*beatSp*sr),b4=i<lead?i:(i-lead)%mb,word=i<lead?CI_WORDS[i]:mw[b4]||CI_WORDS[b4%6],isAcc=i<lead?b4===0:meterAccent(meter,b4);
      let spoke=false;
      if(hasVoice)spoke=mixVoiceAt(L,R,at,word,sr,isAcc?1.05:0.95);
      if(isAcc)hitAt(L,R,at,sr,2100,spoke?0.28:1.0,16);
      else hitAt(L,R,at,sr,1550,spoke?0.16:0.7,11);
    }
    fadeRamp(L,0,Math.max(1,Math.round(EDGE_CI*sr)),'in');fadeRamp(R,0,Math.max(1,Math.round(EDGE_CI*sr)),'in');
    return floatToBuf(L,R,sr);
  }
  // Build click AudioBuffer on beat grid (same rules as makeClickWav)
  function makeClickBuf(durSec,bpm,sr,opt){
    opt=opt||{};sr=sr||nativeSr();bpm=Math.max(40,Math.min(240,+bpm||120));
    if(!opt._seg&&songSegs())return mapGrid(+durSec||1,sr,0,(d,b,t0)=>makeClickBuf(d,b,sr,{...opt,_seg:1,t0})); // Data 1.0.79
    const style=opt.style||'normal',flourish=!!opt.flourish,t0=Math.max(0,+opt.t0||0);
    const n=Math.max(1,Math.ceil((durSec||1)*sr));
    const L=new Float32Array(n),R=new Float32Array(n);
    const spb=60/bpm,bars=Math.ceil(Math.max(0,(durSec||1)-t0)/(spb*4))+1;
    for(let beat=0;;beat++){
      const t=t0+beat*spb;if(t>=durSec+1e-6)break;
      const at=Math.floor(t*sr);if(at>=n)break;
      const b4=beat%4;
      if(style==='rock'){
        if(b4===0)hitAt(L,R,at,sr,1800,0.62,14);
        else if(b4===2)hitAt(L,R,at,sr,1600,0.4,12);
        if(b4===1||b4===3)hitAt(L,R,at,sr,900,0.48,10);
      }else if(style==='samcha'){
        if(b4===0)hitAt(L,R,at,sr,2000,0.58,14);
        else if(b4===1){hitAt(L,R,at,sr,1400,0.28,9);hitAt(L,R,at+Math.floor(spb*0.5*sr),sr,1500,0.38,9);hitAt(L,R,at+Math.floor(spb*0.75*sr),sr,1500,0.38,9)}
        else if(b4===2){hitAt(L,R,at,sr,1300,0.26,9);hitAt(L,R,at+Math.floor(spb*0.5*sr),sr,1450,0.36,9);hitAt(L,R,at+Math.floor(spb*0.75*sr),sr,1450,0.36,9)}
        else hitAt(L,R,at,sr,1200,0.3,10);
      }else if(style==='slow'){
        if(b4===0)hitAt(L,R,at,sr,1500,0.5,16);
        else if(b4===2)hitAt(L,R,at,sr,1100,0.25,12);
      }else{
        const accent=b4===0;hitAt(L,R,at,sr,accent?2000:1200,accent?0.85:0.5,12);
      }
    }
    if(flourish){
      for(let bar=7;bar<bars;bar+=8){
        const tf=t0+(bar*4+3)*spb;
        for(let k=0;k<6;k++){
          const at=Math.floor((tf+k*(spb/6))*sr);if(at<0||at>=n)break;
          hitAt(L,R,at,sr,2200-k*120,0.35+k*0.04,8);
        }
      }
    }
    return floatToBuf(L,R,sr);
  }

  // Turn นอม on/off live (mute only — no rebuild, no click bursts)
  function setNomAudible(on){
    state.metro=!!on;
    try{localStorage.setItem('ssd-metro',on?'1':'0')}catch(e){}
    let ck=state.tracks.find(t=>t.stem==='click');
    if(!ck&&on&&state.tracks.some(t=>t.clips&&t.clips.length&&t.stem&&t.stem!=='countin'&&t.stem!=='mix')){
      // Build click without ripping the mix while playing
      if(state.playing){try{nudgeNom(0);ck=state.tracks.find(t=>t.stem==='click')}catch(e){}}
      else{try{syncGuideTracks({metroOn:true,ci:0,preview:true});ck=state.tracks.find(t=>t.stem==='click')}catch(e){}}
    }
    if(ck){ck.mute=!on;applyLiveMix();renderTracks();renderMixer()}
    const el=typeof document!=='undefined'&&document.getElementById('chkMetro');
    if(el)el.checked=!!on;
  }
  /**
   * Rebuild visible เมโทรนอม/นอม + นับเข้า tracks (waveform + audible on Play).
   * opts: {bpm,t0,ci,feel,flourish,metroOn,preview}
   * Studio preview uses clean quarter-note clicks only (no flourish/samcha bursts).
   */
  function syncGuideTracks(opts){
    opts=opts||{};
    const bpm=Math.max(40,Math.min(240,+(opts.bpm!=null?opts.bpm:state.bpm)||120));
    const t0=saneT0(Math.max(0,+(opts.t0!=null?opts.t0:state.t0)||0),bpm,(()=>{let m=0;for(const tr of state.tracks){if(tr.type!=='audio'||!tr.stem||isGuideStem(tr.stem))continue;for(const c of tr.clips){const b=state.buffers.get(c.buf);m=Math.max(m,b?b.duration:(c.dur||0))}}return m})());
    const ci=Math.max(0,Math.min(4,+(opts.ci!=null?opts.ci:0)|0));
    const feel=opts.feel||'normal',flourish=!!opts.flourish;
    const metroOn=opts.metroOn!=null?!!opts.metroOn:!!state.metro;
    const preview=opts.preview!==false; // default: studio-safe click
    const pace=countPaceNorm(state.nomOpt&&state.nomOpt.countPace);
    opts._wasPlaying=!!state.playing;
    // Pause mixer before ripping guide tracks out from under it
    if(state.playing){
      state.offset=playheadT();
      stopPlay();
      opts._wasPlaying=true;
    }
    // Keep absolute music position when the pre-roll pad grows/shrinks (1.0.49)
    // 1.0.93: the previous pre-roll = where the old นอม/นับเข้า audio starts (clip start − its in-point), NOT musicStart():
    // a music lane with its head trimmed/moved starts later than the pad, and using it shifted that lane (and the whole
    // arrangement vs the นอม grid) by the trim on every rebuild — count points then sounded earlier than where they sit on the graph.
    const oldClick=state.tracks.find(t=>t.stem==='click'); // its audio starts at the song's 0 (musicStart) — pad kept on .pad
    const oldO=(()=>{if(!oldClick||!oldClick.clips.length)return null;const c=oldClick.clips.reduce((a,b)=>((+a.start||0)-(+a.offset||0))<=((+b.start||0)-(+b.offset||0))?a:b);const p=(+c.start||0)-(+c.offset||0);return isFinite(p)?Math.max(0,p):null})();
    const oldPad=(()=>{const g=oldClick||state.tracks.find(t=>t.stem==='countin'&&t.clips.length);
      if(g&&g.stem==='click'&&isFinite(g.pad))return Math.max(0,+g.pad);
      if(g&&g.stem==='click'){const c=g.clips.reduce((a,b)=>((+a.start||0)-(+a.offset||0))<=((+b.start||0)-(+b.offset||0))?a:b);const p=(+c.start||0)-(+c.offset||0);if(isFinite(p)&&p>=-1e-6)return Math.max(0,p)}
      return musicStart()})();
    const oldBpm=state.bpm,oldT0=state.t0; // 1.0.92: to know whether the grid moved (keep the user's cuts on the นอม/นับเข้า lane only if it did not)
    state.bpm=bpm;state.t0=t0;
    const sr=nativeSr();
    const spb=60/bpm,ciBpm=(songSegs()||[{bpm}])[0].bpm,ciSec=ciBeats(ci,state.nomOpt&&state.nomOpt.meter)*(60/ciBpm)*pace; // 1.0.79: count-in at the tempo of the first song on the timeline

    // Drop previous guide tracks (keep the count-in fader if the user moved it)
    const prevCiVol=(()=>{const t=state.tracks.find(x=>x.stem==='countin');return t&&t.vol!=null?+t.vol:110})();
    const oldGuide=new Set();for(const t of state.tracks)if(t.stem==='click'||t.stem==='countin')for(const c of t.clips)oldGuide.add(c.buf);
    const oldBufDur=new Map();for(const id of oldGuide){const b0=state.buffers.get(id);if(b0)oldBufDur.set(id,b0.duration)}
    const oldOrigin=(()=>{const m0=musicStart();return isFinite(m0)?m0:oldPad})(); // where an untouched นอม lane starts (song time 0)
    for(const id of oldGuide)state.buffers.delete(id); // 1.0.79: rebuilt below; ↶ to a state that used them rebuilds the guides too
    // 1.0.92: a cut / trimmed / emptied นอม or นับเข้า lane used to snap back to one full clip every time the guides were rebuilt
    // (adding a นับ point, then stop → play). Remember its clips (song time) and re-apply them to the rebuilt audio.
    const keepGeo={},gridSame=Math.abs(bpm-(+oldBpm||0))<1e-9&&Math.abs(t0-(+oldT0||0))<1e-9&&Math.abs(ciSec-oldPad)<1e-6;
    if(gridSame)for(const t of state.tracks)if(t.stem==='click'||t.stem==='countin'){
      const o0=t.stem==='countin'?0:oldOrigin;
      // edited = split / head trim / tail trim (dur shorter than the audio) / moved off its origin / emptied
      const edited=t.clips.length!==1||t.clips.some(c=>{const bd=oldBufDur.get(c.buf);return c.ed||+c.offset>0.0005||(bd!=null&&(+c.dur||0)<bd-(+c.offset||0)-0.005)||Math.abs((+c.start||0)-o0)>0.005});
      if(edited)keepGeo[t.stem]=t.clips.map(c=>({start:(+c.start||0)-(t.stem==='click'?oldOrigin:oldPad),offset:+c.offset||0,dur:+c.dur||0,gain:c.gain!=null?c.gain:1}));
    }
    let gs=ciSec; // where the song's time 0 really is after the music lanes moved (= musicStart; = ciSec unless a music lane's head is trimmed/moved)
    const geoClips=(stem,buf,id,fallback)=>{const g=keepGeo[stem];if(!g)return[fallback];
      return g.map(x=>({id:uid(),buf:id,start:Math.max(0,x.start+(stem==='click'?gs:ciSec)),offset:x.offset,dur:Math.max(0,Math.min(x.dur,buf.duration-x.offset)),gain:x.gain,peaks:peaksOf(buf),name:stem,ed:1})).filter(c=>c.dur>0.0005)};
    state.tracks=state.tracks.filter(t=>t.stem!=='click'&&t.stem!=='countin');

    // Music stems after count-in; keep clip.dur = buffer.duration (never shrink)
    // 1.0.77: an edited lane (split / trim / section edit) keeps its arrangement and just moves with the pad
    let musicDur=1;const shift=ciSec-oldPad;
    for(const tr of state.tracks.concat(state.ghosts||[])){
      if(tr.type!=='audio'||!tr.stem||isSayStem(tr.stem)||!tr.clips)continue;
      const edited=tr.clips.length>1||tr.clips.some(c=>c.ed||+c.offset>0);
      for(const c of tr.clips){
        const b=state.buffers.get(c.buf);
        if(edited){c.start=Math.max(0,(+c.start||0)+shift);musicDur=Math.max(musicDur,c.start+(+c.dur||0)-ciSec);continue}
        if(b){c.dur=b.duration;musicDur=Math.max(musicDur,b.duration)}
        else musicDur=Math.max(musicDur,c.dur||0);
        c.start=ciSec;
      }
    }
    {const hasMusic=state.tracks.some(t=>t.type==='audio'&&t.stem&&!isGuideStem(t.stem)&&t.clips&&t.clips.length);if(hasMusic){const m0=musicStart();if(isFinite(m0)&&m0>=0)gs=m0}}
    // Shift playhead with the pad so "ตัววิ่ง" stays on the same music spot
    if(oldPad!==ciSec){
      if(state.offset>=oldPad)state.offset=Math.max(0,state.offset+(ciSec-oldPad));
      else if(ciSec>0&&state.offset<ciSec)state.offset=0; // sit in the count-in when re-enabling pre
    }

    if(ci>0){
      const cib=makeCountInBuf(ci,ciBpm,sr,pace,state.nomOpt&&state.nomOpt.meter);
      if(cib){
        const id=putBuf(cib);
        const t=addAudioTrack('นับเข้า', '#ffd60a');t.stem='countin';t.vol=prevCiVol;t.mute=false;
        t.clips.push(...geoClips('countin',cib,id,{id:uid(),buf:id,start:0,offset:0,dur:cib.duration,gain:1,peaks:peaksOf(cib),name:'countin'}));
      }
    }
    // Audition nom: plain 1-2-3-4 quarter clicks only (export still uses feel/flourish)
    const clickStyle=preview?'normal':feel;
    const clickFlour=preview?false:flourish;
    const click=state.nomOpt?makeExportClickBuf(musicDur,bpm,sr,{...previewNomOpt(),t0}).buf:makeClickBuf(musicDur,bpm,sr,{style:clickStyle,flourish:clickFlour,t0});
    const cid=putBuf(click);
    const nomV=state.nomVol!=null?state.nomVol:140;
    const ct=addAudioTrack('เมโทรนอม / นอม', '#45c4d4');ct.stem='click';ct.vol=nomV;ct.mute=!metroOn;
    ct.clips.push(...geoClips('click',click,cid,{id:uid(),buf:cid,start:gs,offset:0,dur:click.duration,gain:1,peaks:peaksOf(click),name:'click'}));ct.pad=ciSec; // the pad the music lanes were last shifted to (1.0.93)

    syncSayTracks();for(const tr of state.tracks)if(isSayStem(tr.stem))for(const c of tr.clips)c.start=gs;
    renderAll();
    // If transport was running, rebuild mixer against new guide clips (don't leave orphan jobs)
    if(state.playing||opts._wasPlaying){
      const at=Math.max(0,state.offset||0);
      try{softReseed(at)}catch(e){}
    }
    return{bpm,t0,ci,ciSec,feel,musicDur};
  }

  function syncToolsInit(){syncTools()}

  // public API

  /* ---------- Data 1.0.70: helpers for 🎚 มุมมองสเต็ม (stem view) ----------
   * laneAudioLR = the lane's own AI audio exactly as stored (clips placed on the song timeline, clip gain × mixScale —
   * both 1 for a fresh split). No fader, EQ, de-fizz, normalise, limiter or dither, so the stem WAVs add back to the song.
   * Nothing here touches what is heard: mute/solo still go through the 1.0.60+ mix × gain path (stem phase never added). */
  function laneAudioLR(tr){
    if(!tr||tr.type!=='audio'||!tr.clips||!tr.clips.length)return null;
    const first=tr.clips.map(c=>state.buffers.get(c.buf)).find(Boolean);if(!first)return null;
    const sr=first.sampleRate;let end=0;
    for(const c of tr.clips)end=Math.max(end,(+c.start||0)+(+c.dur||0));
    const n=Math.max(1,Math.round(end*sr)),L=new Float32Array(n),R=new Float32Array(n);
    const fd=laneFades(tr);
    for(const c of tr.clips){
      const b=state.buffers.get(c.buf);if(!b)continue;
      const g=(c.gain!=null?+c.gain:1)*(c.mixScale!=null?+c.mixScale:1);
      const bL=b.getChannelData(0),bR=b.numberOfChannels>1?b.getChannelData(1):bL;
      const ff=fd.get(c)||{hi:0,ho:0},d=+c.dur||0; // 1.0.77: same join crossfade as preview/export
      const k=b.sampleRate/sr,o0=Math.round((+c.start||0)*sr),off=(+c.offset||0)*b.sampleRate,cnt=Math.round(d*sr);
      const i0=-Math.round(ff.hi*sr),i1=cnt+Math.round(ff.ho*sr);
      for(let i=i0;i<i1;i++){const j=o0+i;if(j<0||j>=n)continue;const q=Math.round(off+i*k);if(q<0||q>=bL.length)continue;
        const w=(i<0||i>=cnt||ff.hi>0||ff.ho>0)?fadeGain(i/sr,d,ff.hi,ff.ho)*g:g;
        L[j]+=bL[q]*w;R[j]+=bR[q]*w}
    }
    return {L,R,sr};
  }
  /** peak / RMS of a lane in dBFS (true level, same audio as laneAudioLR) */
  function laneLevel(tr){
    let pk=0,ss=0,cnt=0;
    for(const c of (tr&&tr.clips)||[]){const b=state.buffers.get(c.buf);if(!b)continue;
      const g=Math.abs((c.gain!=null?+c.gain:1)*(c.mixScale!=null?+c.mixScale:1));
      for(let ch=0;ch<b.numberOfChannels;ch++){const d=b.getChannelData(ch);const st=Math.max(1,(d.length/400000)|0);
        for(let i=0;i<d.length;i+=st){const v=Math.abs(d[i]*g);if(v>pk)pk=v;ss+=v*v;cnt++}}}
    const db=x=>x>1e-9?20*Math.log10(x):-180;
    return {peakDb:db(pk),rmsDb:db(Math.sqrt(ss/Math.max(1,cnt)))};
  }
  /** batch mute/solo for the stem view: rows [{id,mute?,solo?}] — same path as the lane M / S buttons (one undo step) */
  function setLanesMS(rows){
    const ch=[];
    for(const r of rows||[]){const t=state.tracks.find(x=>x.id===r.id);if(!t||t.type!=='audio'||isGuideStem(t.stem)||t.stem==='click')continue;
      const m=r.mute!=null?!!r.mute:!!t.mute,so=r.solo!=null?!!r.solo:!!t.solo;if(m!==!!t.mute||so!==!!t.solo)ch.push({t,m,so,mc:m!==!!t.mute})}
    if(!ch.length)return 0;
    mark();for(const c of ch){c.t.mute=c.m;c.t.solo=c.so}
    if(state.playOnly)state.playOnly=null;
    applyLiveMix();renderTracks();renderMixer();
    for(const c of ch)if(c.mc&&c.t.stem&&!isAuxStem(c.t.stem))ui.onStemMute?.(c.t.stem,c.t.mute);
    return ch.length;
  }
  const api={
    state,newProject,loadStemChannels,importAudioToTrack,startPlay,stopPlay,seek,saveProject,mixdown,
    playTrack,applyLiveMix,addAudioTrack,addMidiTrack,deleteTrack,setTrackWaveZoom,setNomVol,setMasterVol,masterLin,monitor,applyMixer:applyMixerRows,mixerRows,
    masterInfo(){return{vol:state.masterVol!=null?+state.masterVol:100,gain:state._masterGain?+state._masterGain.gain.value:masterLin(),armed:!!state._masterGain,lim:MASTER_LIM.ratio,max:MASTER_MAX,thr:MASTER_LIM.threshold}},
    outputIn(){return ensureOutBus()},outputTap(){ensureOutBus();return state._master},
    renderAll,toggleRecord,getDur:dur,fmt,
    laneAudioLR,laneLevel,setLanesMS,restyleLanes,fitLanes,laneOrder,renderTracks,renderArrange,waveEnvelope,fineParent:isFineParent,FINE_PARTS:()=>Object.fromEntries(Object.entries(FINE).map(([k,v])=>[k,v.parts.map(p=>({key:p.key,name:p.name,color:p.color}))])),
    fineSplit,queueKaraoke,refreshLanes(){applyLiveMix();renderTracks();renderMixer()},setPush(on){state.push=!!on;return state.push},getPush:()=>!!state.push,setKeep(on){on=!!on;if(state.keep===on)return state.keep;state.keep=on;state._heard=null;scheduleHeard();return state.keep},getKeep:()=>!!state.keep,setDefizz,getDefizz:()=>state.defizz!==false,KEEP_CLARITY,glueInfo:()=>state._glue||null,applyStemMutes,renderTrackWav,renderMusicMono,fadeHardStarts,fadeFileStart,musicEndSec,trimExportTail,splitDualWav,heardGain,ensureMixScales,ensureHeard,needsHeard,heardReady,setMaxCut,getMaxCut:()=>!!state.maxCut,setDeepClean,getDeepClean:()=>!!state.deepClean,mixerInfo:()=>{const p=state._pull;return{mode:p?(p.wl?'worklet':'scriptprocessor'):null,wlReady:!!(state._wl&&state._wl.ready),wlErr:state._wl?.err||null,under:p?.wl?p.wl.under:null,cuts:p?.wl?p.wl.cuts:null}},setUnmix(o){Object.assign(UNMIX,o||{});state._heard=null;scheduleHeard();return{...UNMIX}},makeDualMonoBlob,makeExportClickBuf,houseSound,
    applyNomLanes,makeClickWav,makeFlourishWav,bufToWavBlob,nativeSr,detectBeatGrid,relockBeat,nudgeNom,playheadT,
    copySelected,pasteClipboard,ensureMidiInst,MIDI_INST,scrubTo,
    selectSection,selectBetweenMarkers,getSection:()=>state.secSel?{...state.secSel}:null,setSecArm,secArmed:()=>!!state.secArm,
    sectionSplit:t=>sectionOp('split',t),sectionDelete:()=>sectionOp('delete'),sectionDuplicate:()=>sectionOp('dup'),sectionMove:P=>sectionOp('move',P),
    setXfade,getXfade:()=>state.xfMs,arrMode:()=>arrState().mode,bedSegs,laneFades:tr=>[...laneFades(tr).entries()].map(([c,f])=>({id:c.id,...f})),
    barGrid:()=>({o:gridO(),bar:barSec(),end:musicEndT()}),musicEndT,undo,redo,
    applyTempo,resetTempo,cancelTempo,tempoInfo,
    appendSong,songsInfo,songSegs,detectSongBeat,setSongGrid,selectSong,songTempoMap,songMemEstimate,audioBytes,hasSong,multiSong,splitAt,deleteSelected,
    syncGuideTracks,makeCountInBuf,makeClickBuf,loadCiVoices,setNomAudible,
    setNomPreview(b,d){if(b!=null)NOM_PREVIEW_BOOST=+b;if(d!=null)NOM_PREVIEW_DUCK=+d;return[NOM_PREVIEW_BOOST,NOM_PREVIEW_DUCK]},
    addCount,toggleCountAt,moveCount,deleteCount,setMarkers,countSpans,addSay,moveSay,deleteSay,syncSayTracks,mixSayInto,wavInfoTag,sayRelGain,ciRelGain,previewNomOpt,refreshGuideBed,guideBedInfo:()=>state._gb?{key:state._gb.key,ready:!!state._gb.buf,gain:state._gb.gain}:null,getSayMix,setSayMix,isAuxStem,isSayStem,sayLaneOf,setSayWord,saySpans,snapSay,playSay,SAY_TEXT,sayVoices:()=>Object.fromEntries(Object.entries(SAY_VOICE).map(([k,b])=>[k,+b.duration.toFixed(3)])),snapClick,clickStep,tapDownbeat,tapNow,exportProjectFile,musicStart,renderStemsMono,makeRefDualBlob,autoEndT,
    async boot(){bind();
      try{warmWorklet()}catch(e){} // 1.0.38: audio-thread output ready before the first ▶
      // Preload spoken one–two–three–four for Data count-in
      try{loadCiVoices()}catch(e){}
      // scroll sync: track headers follow the lane vertical scroll
      try{
        const wrap=$('lanesWrap'),heads=$('trackHeads'),mw=$('masterWrap'),rw=document.querySelector('.ruler-wrap');
        if(wrap&&heads)wrap.addEventListener('scroll',()=>{
          heads.scrollTop=wrap.scrollTop;
          if(mw)mw.scrollLeft=wrap.scrollLeft;
          if(rw)rw.scrollLeft=wrap.scrollLeft;
        },{passive:true});
      }catch(e){}
      // restore last saved project from IndexedDB when present; else empty project
      let restored=false;
      try{
        const db=await idb();
        const proj=await new Promise((ok,no)=>{const tx=db.transaction('projects','readonly');const g=tx.objectStore('projects').get('current');g.onsuccess=()=>ok(g.result);g.onerror=()=>no(g.error)});
        if(proj&&proj.tracks&&proj.bufs){
          stopPlay();state.buffers.clear();state.mixBuf=null;resetTempo0();state.songs=Array.isArray(proj.songs)?proj.songs:[];state.tracks=proj.tracks||[];state.title=proj.title||'Untitled';state.bpm=proj.bpm||120;state.markers=Array.isArray(proj.markers)?proj.markers:[];state.sayMix=proj.sayMix&&typeof proj.sayMix==='object'?proj.sayMix:null;state.recipe=proj.recipe||null;state.maxCut=!!proj.maxCut;state.deepClean=!!proj.deepClean;restoreMx13(proj);if(state.deepClean)Object.assign(UNMIX,UNMIX_CLEAN);else Object.assign(UNMIX,UNMIX_DEFAULT);state.ghosts=Array.isArray(proj.ghosts)?proj.ghosts:[];if(proj.t0!=null)state.t0=+proj.t0||0;if(proj.xf!=null)state.xfMs=xfNorm(proj.xf);state.secSel=null;
          const a=ac();
          for(const id of Object.keys(proj.bufs||{})){
            const raw=proj.bufs[id];const u8=raw instanceof Uint8Array?raw:new Uint8Array(raw);
            const buf=await a.decodeAudioData(u8.buffer.slice(u8.byteOffset,u8.byteOffset+u8.byteLength));
            state.buffers.set(id,buf);
          }
          adoptMix();if(proj.lvl!==1)for(const t of state.tracks)for(const c of t.clips||[])c.mixScale=null; // saved ≤1.0.34: stems were peak-normalised on save
          ensureMixScales();
          for(const tr of state.tracks)for(const c of tr.clips){const b=state.buffers.get(c.buf);if(b)c.peaks=peaksOf(b)}
          state.dirty=false;restored=true;renderAll();
          proj._mix=mixerRows(state.tracks); // before recipe apply rewrites faders
          ui.onProjectLoaded?.(proj);
          ui.toast?.('โหลดโปรเจกต์ล่าสุด: '+(state.title||'Untitled'));
        }
      }catch(e){}
      if(!restored)newProject();
      syncToolsInit();
      // keyboard — guard non-Element targets (Document/Window) that lack .matches
      addEventListener('keydown',e=>{
        const t=e.target;
        if(t&&typeof t.matches==='function'&&t.matches('input,textarea,select'))return;
        if(e.code==='Space'){e.preventDefault();$('btnPlay').click()}
        if(e.key==='Escape'&&state.secSel){selectSection(null);return}
        if(e.key==='Delete'||e.key==='Backspace')deleteSelected();
        if(e.key==='s'&&!e.metaKey&&!e.ctrlKey){state.tool='split';syncTools();splitAt(state.offset)}
        if(e.key==='v'&&!e.metaKey&&!e.ctrlKey){state.tool='select';syncTools()}
        if(e.key==='d'&&!e.metaKey&&!e.ctrlKey){state.tool='draw';syncTools()}
        if((e.metaKey||e.ctrlKey)&&!e.shiftKey&&(e.key==='c'||e.key==='C')){e.preventDefault();copySelected(false)}
        if((e.metaKey||e.ctrlKey)&&!e.shiftKey&&(e.key==='x'||e.key==='X')){e.preventDefault();copySelected(true)}
        if((e.metaKey||e.ctrlKey)&&!e.shiftKey&&(e.key==='v'||e.key==='V')){e.preventDefault();pasteClipboard()}
        if((e.metaKey||e.ctrlKey)&&e.key==='z'){e.preventDefault();undo()}
        if((e.metaKey||e.ctrlKey)&&e.key==='y'){e.preventDefault();redo()}
      });
    }
  };
  return api;
}
