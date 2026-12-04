/* SetSod Data 1.0.78 — offline tempo / key bounce with Signalsmith Stretch (MIT, vendor/signalsmith-stretch).
 * Pure (no DOM): used by data-stretch-worker.js and by tests. The vendored file is kept byte-identical; its WASM
 * Module factory is taken from the part before the AudioWorklet wrapper (the wrapper itself needs an AudioContext). */
export const STRETCH_MARK='SignalsmithStretch = ((Module, audioNodeKey) => {';
export async function loadStretchModule(srcText){
  const cut=srcText.indexOf(STRETCH_MARK);
  if(cut<0)throw new Error('signalsmith-stretch: unexpected file layout');
  const factory=new Function(srcText.slice(0,cut)+'\n;return SignalsmithStretch;')();
  const M=await factory();M._main?.();return M;
}
/** chans: Float32Array per channel (same length). rate = tempo factor (1.25 = 25 % faster → output length / 1.25).
 *  semitones: key shift (0 = pitch unchanged). Returns Float32Array per channel of length round(len/rate). */
export function stretchOffline(M,chans,sr,opt){
  opt=opt||{};const rate=+opt.rate||1,semi=+opt.semitones||0,C=chans.length,inLen=chans[0].length;
  const outLen=Math.max(1,Math.round(inLen/rate));
  M._presetDefault(C,sr);
  M._setTransposeSemitones(semi,(opt.tonalityHz||8000)/sr);
  M._setFormantSemitones?.(0,false);
  const inLat=M._inputLatency(),outLat=M._outputLatency();
  const BLOCK=2048,len=Math.max(inLat+outLat,Math.ceil(BLOCK*Math.max(1,rate))+64,8192);
  const ptr=M._setBuffers(C,len),bytes=len*4;
  const heap=()=>(M.HEAPF32?M.HEAPF32.buffer:(M.exports?M.exports.memory.buffer:M.HEAP8.buffer));
  const inBuf=c=>new Float32Array(heap(),ptr+bytes*c,len),outBuf=c=>new Float32Array(heap(),ptr+bytes*(c+C),len);
  const fill=(from,n)=>{for(let c=0;c<C;c++){const b=inBuf(c),x=chans[c];b.fill(0,0,n);const e=Math.min(inLen,from+n);if(e>from&&from>=0)b.set(x.subarray(from,e),0);else if(from<0){const s=-from;if(s<n)b.set(x.subarray(0,Math.min(inLen,n-s)),s)}}};
  const out=Array.from({length:C},()=>new Float32Array(outLen));
  // pre-roll: seek with the first inputLatency samples; the output then lags by outputLatency samples → render
  // outLen + outLat and drop the head (measured: constant at every rate), so beat 1 stays on beat 1
  fill(0,inLat);M._seek(inLat,rate);
  const total=outLen+outLat;let inPos=inLat,outPos=0;
  const put=(c,src,at,n)=>{const d=at-outLat;let s0=0;if(d<0)s0=-d;if(s0>=n)return;const e=Math.min(n,outLen-d);if(e>s0)out[c].set(src.subarray(s0,e),d+s0)};
  while(outPos<total-outLat){
    if(opt.cancelled&&opt.cancelled())return null;
    const N=Math.min(BLOCK,total-outLat-outPos),want=inLat+Math.round((outPos+N)*rate),nIn=Math.max(0,Math.min(len,want-inPos));
    fill(inPos,nIn);M._process(nIn,N);inPos+=nIn;
    for(let c=0;c<C;c++)put(c,outBuf(c),outPos,N);
    outPos+=N;
    if(opt.onProgress&&(outPos%(BLOCK*32)<BLOCK))opt.onProgress(outPos/total);
  }
  if(outLat>0){M._flush(outLat);for(let c=0;c<C;c++)put(c,outBuf(c),outPos,outLat)}
  opt.onProgress&&opt.onProgress(1);
  return out;
}
