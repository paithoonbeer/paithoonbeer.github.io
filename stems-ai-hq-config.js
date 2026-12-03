// SetSod — 💎 HQ split settings (MUS-26 stage 2). Loaded by stems-ai-hq-worker.js with importScripts (named stems-ai-* so the
// app service worker never caches it). Change the separation here; the Data page does not need to change.
// Fingerprint test (Data 1.0.71): loopmastering.com's own Stem Splitter demo stems (3 songs, 27–30 s), mix = their 6 stems
// summed, our split vs theirs, SI-SDR dB (higher = closer), mean of the stems that are really in each song:
//                       kitty-medicine  josh-woodward-shade  astari-nite
//   sw4 4 s,   25 %         10.4             11.4               15.5     ← Data 1.0.70
//   sw4 4 s,   50 %         10.3             12.4               16.4
//   sw13 13.35 s, 50 %      13.5             18.6               21.6     ← WebGPU default now (drums 23–32, bass 21–23 dB)
//   sw13 13.35 s, 75 %      14.7             19.1                 –      (2× the time)
//   Kim MelBand vocals first + sw4: vocals 13.1 / 14.1 dB (sw4 alone 15.2 / 18.7) → further from the reference, not used.
//   Same weights at the native context is what makes the difference; loopmastering keeps near-silent stems (guitar −35 dBFS
//   peak on kitty-medicine, ours −34) → gate stays off.
// Notes + tools: /workspace/setsod-notes/mus26/NOTES.md (outside the repo).
self.HQ_CFG={
  models:{
    // the hosted 4 s graph (elicwhite/bs-roformer-sw-6stem-onnx, pinned revision)
    sw4:{url:'https://huggingface.co/elicwhite/bs-roformer-sw-6stem-onnx/resolve/a744f80957374e1735ad70fa122670b7961da8cc/bs_roformer_sw_6stem_fp16.onnx',
      bytes:352778874,chunk:176400,mb:336},
    // native 13.35 s context — the same SW-Fixed weights, fp32 export by koidn/bs-roformer-sw-onnx (pinned revision,
    // sha256 f8b5d6cf…2169). Contract 'mask4': stft_chunk [4100,1151] → complex masks [4100,6,1151] × the song's spectrum,
    // DC zeroed; 58 880-sample crossfade (its config.json). WebGPU only — on CPU a 4-min song would take hours → sw4.
    sw13:{url:'https://huggingface.co/koidn/bs-roformer-sw-onnx/resolve/592bdba62edafd83e4c5e85d9f9b51d69c47653d/bs_roformer_sw6.onnx',
      bytes:709285114,chunk:588800,mb:676,contract:'mask4',fade:58880,gpuOnly:true}
  },
  model:'sw13',            // used on a desktop with WebGPU that is not low-memory / iOS; otherwise (or if it fails) sw4
  // chunk overlap by situation (0.25 / 0.5 / 0.75). Memory per chunk is the same at every overlap; time grows 1× / 1.5× / 3×.
  overlap:{webgpu:0.5,wasm:0.25,lowMem:0.25,ios:0.25},
  lowMemGB:8,              // navigator.deviceMemory below this = low-memory machine (Chrome reports ≤ 8)
  // drop a stem the song does not have: whole-stem peak below peakDb → digital silence. OFF by default — the Data page's
  // 🧹 already mutes near-silent lanes without deleting anything; turn on only after listening on real songs.
  gate:{on:false,peakDb:-50}
};
