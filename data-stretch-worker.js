/* SetSod Data 1.0.78 — tempo / key bounce worker (one buffer at a time; cancel = terminate) */
import {loadStretchModule,stretchOffline} from './data-stretch-core.js?v=1.0.78';
let M=null;
self.onmessage=async e=>{
  const {id,chans,sr,rate,semi}=e.data;
  try{
    if(!M){const t=await (await fetch(new URL('./vendor/signalsmith-stretch/SignalsmithStretch.mjs',import.meta.url))).text();M=await loadStretchModule(t)}
    let last=0;
    const out=stretchOffline(M,chans,sr,{rate,semitones:semi,onProgress:p=>{if(p-last>=0.02||p>=1){last=p;self.postMessage({id,p})}}});
    self.postMessage({id,done:true,out},out.map(x=>x.buffer));
  }catch(err){self.postMessage({id,err:String((err&&err.message)||err)})}
};
