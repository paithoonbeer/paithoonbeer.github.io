/** Shared stem A/B, duck, and EQ presets for the player mixer and the Data page.
 *  Presets are gentle and include makeup gain so the processed mix is not louder than the dry one.
 *  Chorus and click are never ducked. */
export const MXPRE={
  vocal:{norm:{lo:-1,lf:140,mid:1.5,mf:3000,mq:.7,hi:1,hf:8000,mk:-.5},clear:{lo:-1.5,lf:160,mid:3,mf:3200,mq:.8,hi:2,hf:9000,mk:-1.3},soft:{lo:1,lf:180,mid:-1,mf:2800,mq:.7,hi:-1.5,hf:8000,mk:.4}},
  chorus:{norm:{lo:-.4,lf:160,mid:.6,mf:3500,mq:.6,hi:.6,hf:9000,mk:-.3},clear:{lo:-.6,lf:170,mid:1.6,mf:4000,mq:.7,hi:1.2,hf:10000,mk:-.8},soft:{lo:.4,lf:180,mid:-.4,mf:3000,mq:.7,hi:-1,hf:8000,mk:.3}},
  drums:{norm:{lo:1,lf:90,mid:-.4,mf:400,mq:.7,hi:1,hf:8000,mk:-.4},clear:{lo:.5,lf:100,mid:-.8,mf:350,mq:.8,hi:2,hf:9000,mk:-.6},soft:{lo:1.2,lf:80,mid:-.6,mf:3000,mq:.6,hi:-1.2,hf:7000,mk:.2}},
  bass:{norm:{lo:1.5,lf:80,mid:-.5,mf:800,mq:.7,hi:-2,hf:5000,mk:0},clear:{lo:1,lf:90,mid:.8,mf:700,mq:.8,hi:-1.5,hf:4000,mk:-.2},soft:{lo:2,lf:70,mid:-1,mf:800,mq:.6,hi:-3,hf:4000,mk:.3}},
  keys:{norm:{lo:0,lf:150,mid:-.6,mf:2500,mq:.7,hi:-.4,hf:8000,mk:.3},clear:{lo:-.5,lf:160,mid:.8,mf:3000,mq:.7,hi:.8,hf:9000,mk:-.4},soft:{lo:.6,lf:140,mid:-1,mf:2500,mq:.6,hi:-1.2,hf:7000,mk:.4}},
  guitar:{norm:{lo:-.4,lf:140,mid:.8,mf:1500,mq:.7,hi:.5,hf:7000,mk:-.3},clear:{lo:-.8,lf:160,mid:1.6,mf:2200,mq:.8,hi:1.4,hf:8000,mk:-.8},soft:{lo:.4,lf:140,mid:-.4,mf:2500,mq:.6,hi:-1,hf:7000,mk:.3}},
  other:{norm:{lo:0,lf:150,mid:-1,mf:2500,mq:.7,hi:0,hf:8000,mk:.3},clear:{lo:-.4,lf:160,mid:.4,mf:3000,mq:.7,hi:.8,hf:9000,mk:-.3},soft:{lo:.4,lf:140,mid:-1.2,mf:2500,mq:.6,hi:-.8,hf:7000,mk:.4}},
  click:{norm:{lo:0,lf:140,mid:0,mf:2500,mq:.7,hi:0,hf:8000,mk:0},clear:{lo:0,lf:140,mid:0,mf:2500,mq:.7,hi:0,hf:8000,mk:0},soft:{lo:0,lf:140,mid:0,mf:2500,mq:.7,hi:0,hf:8000,mk:0}}
};
export const DUCK={thr:0.015,span:0.05,atk:0.04,rel:0.28,db:3};
export const EQ_MODES=[['norm','ปกติ'],['clear','ชัดขึ้น'],['soft','นุ่มขึ้น'],['off','ปิด']];

export function mxKindFrom(name,file){
  const key=String(name||'');
  if(key==='backing')return 'chorus';
  if(key==='lead'||key==='vocals')return 'vocal';
  if(key==='piano'||key==='keys')return 'keys';
  if(key==='click'||key==='countin'||key==='mix'||key==='__mixbed')return 'click';
  const s=key+' '+(file||'');
  if(/click|คลิก|นอม|metro|guide|cue|ไกด์|นับ|count/i.test(s))return 'click';
  if(/choir|คอรัส|chorus|\bbv\b|backing|แบ็ก|harmon/i.test(s))return 'chorus';
  if(/vox|vocal|\bvoc\b|ร้อง|\blead\b/i.test(s))return 'vocal';
  if(/drum|kick|snare|\bhat\b|กลอง|perc|เพอร์|toms|cymbal/i.test(s))return 'drums';
  if(/bass|เบส/i.test(s))return 'bass';
  if(/key|piano|synth|organ|คีย์|เปียโน|\bpad\b/i.test(s))return 'keys';
  if(/gtr|guit|กีต้าร์|กีตาร์|riff|ริฟ|grhythm|glead/i.test(s))return 'guitar';
  return 'other';
}
export function mx13Resolve(saved,kind){
  if(saved==='norm'||saved==='clear'||saved==='soft'||saved==='off')return saved;
  return kind==='click'?'off':'norm';
}
export function mxPreset(kind,mode){
  if(!mode||mode==='off')return null;
  return ((MXPRE[kind]||MXPRE.other)[mode])||null;
}
export function vocalOpen(rms){return Math.max(0,Math.min(1,(rms-DUCK.thr)/DUCK.span))}
export function envFollowDt(env,open,dt){
  const tau=open>env?DUCK.atk:DUCK.rel;
  const a=1-Math.exp(-dt/tau);
  return env+(open-env)*a;
}
export function duckLin(db,env){return Math.pow(10,(-(db||0)*env)/20)}
export function duckedKind(kind){return kind!=='vocal'&&kind!=='chorus'&&kind!=='click'}

function design(type,freq,q,gainDb,sr){
  const A=Math.pow(10,gainDb/40),w0=2*Math.PI*freq/sr,cos=Math.cos(w0),sin=Math.sin(w0);
  let b0,b1,b2,a0,a1,a2;
  if(type==='peaking'){
    const alpha=sin/(2*(q||0.7));
    b0=1+alpha*A;b1=-2*cos;b2=1-alpha*A;a0=1+alpha/A;a1=-2*cos;a2=1-alpha/A;
  }else{
    const alpha=sin/2*Math.sqrt(2),t=2*Math.sqrt(A)*alpha,s=type==='lowshelf'?-1:1;
    b0=A*((A+1)+s*(A-1)*cos+t);b1=s*-2*A*((A-1)+s*(A+1)*cos);b2=A*((A+1)+s*(A-1)*cos-t);
    a0=(A+1)-s*(A-1)*cos+t;a1=s*2*((A-1)-s*(A+1)*cos);a2=(A+1)-s*(A-1)*cos-t;
  }
  return [b0/a0,b1/a0,b2/a0,a1/a0,a2/a0];
}
export class Biquad{
  constructor(){this.set(1,0,0,0,0);this.x1=this.x2=this.y1=this.y2=0}
  set(b0,b1,b2,a1,a2){this.b0=b0;this.b1=b1;this.b2=b2;this.a1=a1;this.a2=a2}
  proc(x){const y=this.b0*x+this.b1*this.x1+this.b2*this.x2-this.a1*this.y1-this.a2*this.y2;this.x2=this.x1;this.x1=x;this.y2=this.y1;this.y1=y;return y}
  reset(){this.x1=this.x2=this.y1=this.y2=0}
}
export class EqChain{
  constructor(){this.lo=new Biquad();this.mid=new Biquad();this.hi=new Biquad();this.mk=1;this.sig=''}
  set(preset,sr){
    const sig=preset?(preset.lo+'|'+preset.mid+'|'+preset.hi+'|'+preset.lf+'|'+sr):'0|'+sr;
    if(sig===this.sig)return;this.sig=sig;
    if(!preset){this.lo.set(1,0,0,0,0);this.mid.set(1,0,0,0,0);this.hi.set(1,0,0,0,0);this.mk=1;return}
    const l=design('lowshelf',preset.lf,0.707,preset.lo,sr),m=design('peaking',preset.mf,preset.mq||0.7,preset.mid,sr),h=design('highshelf',preset.hf,0.707,preset.hi,sr);
    this.lo.set(l[0],l[1],l[2],l[3],l[4]);this.mid.set(m[0],m[1],m[2],m[3],m[4]);this.hi.set(h[0],h[1],h[2],h[3],h[4]);
    this.mk=Math.pow(10,(preset.mk||0)/20);
  }
  proc(x){return this.hi.proc(this.mid.proc(this.lo.proc(x)))*this.mk}
  reset(){this.lo.reset();this.mid.reset();this.hi.reset()}
}
