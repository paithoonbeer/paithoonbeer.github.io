// ธีม "Future" = ห้องควบคุมยาน: พื้นตาราง กรอบมุมเรืองแสง เด็ควงแหวนโฮโลแกรม สตูดิโอเฟดเดอร์ลำแสง + มิเตอร์ LED
// ทุกกฎผูกกับ html.th-future ธีมอื่นไม่ถูกแตะ
(function (g) {
  'use strict';
  const D = 'html.th-future body #op-dualui#op-dualui#op-dualui ';
  const S = 'html.th-future body #right#right#right ';
  const M = 'html.th-future body #mixer#mixer#mixer ';
  const L = 'html.th-future body #left#left#left ';
  const cy = '#00e5ff', mg = '#ff3df2';
  const cut = n => `polygon(${n}px 0,100% 0,100% calc(100% - ${n}px),calc(100% - ${n}px) 100%,0 100%,0 ${n}px)`;
  const grid = 'repeating-linear-gradient(90deg,#00e5ff14 0 1px,transparent 1px 58px),repeating-linear-gradient(0deg,#00e5ff10 0 1px,transparent 1px 42px),radial-gradient(120% 90% at 50% 0,#0a1d3d,#01030a 70%)';
  // กรอบมุมแบบจอเล็งเป้า วาดด้วยพื้นหลัง (ไม่ใช้ clip-path กับกล่องใหญ่ เมนูที่เด้งออกมาจะไม่โดนตัด)
  const bracket = (c, base) => [['top left', '20px 2px'], ['top left', '2px 20px'], ['top right', '20px 2px'], ['top right', '2px 20px'],
    ['bottom left', '20px 2px'], ['bottom left', '2px 20px'], ['bottom right', '20px 2px'], ['bottom right', '2px 20px']]
    .map(([p, s]) => `linear-gradient(${c},${c}) ${p}/${s} no-repeat`).join(',') + ',' + base;
  const font = "'JetBrains Mono','Noto Sans Thai',monospace";
  // ปุ่มเล่น = แกนปฏิกรณ์: แกนเรืองแสง ช่องว่างมืด และวงแหวนแบ่งช่อง
  const core = c => `radial-gradient(circle closest-side,#fff 0 4%,${c} 20%,${c}55 40%,#01060f 58%,#01060f 66%,transparent 67%),radial-gradient(circle closest-side,transparent 0 82%,#01060f 83% 89%,transparent 90%),repeating-conic-gradient(from -6deg,${c} 0 12deg,#01060f 12deg 18deg)`;
  const glow = c => `0 0 0 2px ${c}88,0 0 22px ${c},inset 0 0 10px ${c}`;
  const sliders = ['input[data-eq]', '#bals', '#balm', '#pvv', '#op-sfxvol', 'input[data-amt]', 'input[aria-label$=" volume"]', 'input[aria-label="ความดัง Pad"]', '.dd-vol input', '.dd-eqi input']
    .map(q => 'html.th-future body ' + q + '[type=range]');
  const each = x => sliders.map(q => q + x).join(',');

  const css = `
html.th-future body #op-dualui#op-dualui#op-dualui{background:${grid}!important;font-family:${font}!important}
${D}.dd-deck.A{background:${bracket(cy, '#02101ee6')}!important;border:1px solid #00e5ff55!important;border-radius:0!important;box-shadow:inset 0 0 50px #00e5ff1f!important}
${D}.dd-deck.B{background:${bracket(mg, '#0d0418e6')}!important;border:1px solid #ff3df255!important;border-radius:0!important;box-shadow:inset 0 0 50px #ff3df21f!important}
${D}.dd-deck.A.audible{border-color:${cy}!important}
${D}.dd-deck.B.audible{border-color:${mg}!important}
${D}#dd-listwrap,${D}.dd-blk.dd-metro,${D}.dd-blk.dd-mixer{background:${bracket(cy, '#020d1ad9')}!important;border:1px solid #00e5ff3d!important;border-radius:0!important}
${D}button:not(.dd-load){border-radius:0!important;clip-path:${cut(8)}}
${D}.dd-deck .dd-tool:not(.on),${D}.dd-deck .ky button,${D}.dd-deck .tp button{background:#00e5ff14!important;border:1px solid #00e5ff66!important;color:#c9fbff!important;box-shadow:none!important}
${D}.dd-deck.B .dd-tool:not(.on),${D}.dd-deck.B .ky button,${D}.dd-deck.B .tp button{background:#ff3df214!important;border-color:#ff3df266!important;color:#ffd6fb!important}
${D}.dd-deck .ky,${D}.dd-deck .tp{border-radius:0!important}
${D}.dd-deck .dd-plat .play{clip-path:none!important;border-radius:50%!important;border:0!important;color:#fff!important;overflow:visible!important;background:${core(cy)}!important;box-shadow:${glow(cy)}!important}
${D}.dd-deck.B .dd-plat .play{background:${core(mg)}!important;box-shadow:${glow(mg)}!important}
${D}.dd-deck .dd-plat .play::before{content:'';position:absolute;inset:-12%;border-radius:50%;border:3px solid transparent;border-top-color:${cy};border-bottom-color:${cy};filter:drop-shadow(0 0 4px ${cy});pointer-events:none;animation:fx-spin 3s linear infinite;animation-play-state:paused}
${D}.dd-deck.B .dd-plat .play::before{border-top-color:${mg};border-bottom-color:${mg};filter:drop-shadow(0 0 4px ${mg})}
${D}.dd-deck.audible .dd-plat .play::before{animation-play-state:running}
${D}.dd-deck .dd-plat .play::after{content:'';position:absolute;inset:-22%;border-radius:50%;border:1px dashed #00e5ff99;pointer-events:none}
${D}.dd-deck.B .dd-plat .play::after{border-color:#ff3df299}
${D}.dd-deck .dd-plat .play svg{filter:drop-shadow(0 0 3px #001018) drop-shadow(0 0 6px #fff)}
@media (prefers-reduced-motion:reduce){${D}.dd-deck .dd-plat .play::before{animation:none}}
${D}.dd-deck .dd-plat .dd-ldnext{z-index:3!important;background:#01060f!important}
.fx-hud{display:none}
html.th-future .fx-hud{display:block;position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1;overflow:visible;filter:drop-shadow(0 0 4px currentColor);color:${cy}}
html.th-future .dd-deck.B .fx-hud{color:${mg}}
html.th-future .fx-hud text{font:700 9px ${font};letter-spacing:.14em;fill:currentColor;stroke:none}
html.th-future .fx-hud .fx-ring{transform-origin:100px 100px;animation:fx-spin 24s linear infinite;animation-play-state:paused}
html.th-future .dd-deck.audible .fx-hud .fx-ring{animation-play-state:running}
@keyframes fx-spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){html.th-future .fx-hud .fx-ring{animation:none}}
@media (max-width:699px),(max-height:599px){html.th-future .fx-hud text{display:none}}
html.th-future body #right#right{background:${grid}!important}
${S}#pl{background:${bracket(cy, '#020814')}!important;border:1px solid #00e5ff66!important;border-radius:0!important;box-shadow:inset 0 0 40px #00e5ff1f!important;font-family:${font}!important}
${S}.mini #mi{color:#7ff6ff!important;text-shadow:0 0 10px ${cy};letter-spacing:.04em}
${S}#big{border-radius:50%!important;border:0!important;background:${core(cy)}!important;box-shadow:${glow(cy)}!important;color:#fff!important}
${S}#big svg{filter:drop-shadow(0 0 3px #001018) drop-shadow(0 0 6px #fff)}
${S}#studio button:not(.on):not([aria-pressed="true"]){background:linear-gradient(180deg,#00e5ff1c,#00e5ff08)!important;border:1px solid #00e5ff66!important;border-radius:0!important;clip-path:${cut(8)};color:#c9fbff!important;box-shadow:none!important}
${S}#studio button.on,${S}#studio button[aria-pressed="true"]{background:linear-gradient(90deg,${cy},#2a6bff)!important;color:#001018!important;border-radius:0!important;clip-path:${cut(8)}}
${S}#studio canvas{border-radius:0!important}
html.th-future body #left#left{background:linear-gradient(#030a18,#01030a)!important;border-right:1px solid #00e5ff66!important;font-family:${font}!important}
${L}li{border-bottom:1px solid #00e5ff2e!important}
${M}.chs{background:${bracket(cy, 'linear-gradient(180deg,#00e5ff12,#000a14 40%)')}!important;border:1px solid #00e5ff55!important;border-radius:0!important}
${M}.chs.mst{background:${bracket(mg, 'linear-gradient(180deg,#ff3df216,#0c0214 40%)')}!important;border-color:#ff3df266!important}
${M}.chn{color:#7ff6ff!important;letter-spacing:.16em}
${M}.lcr{background:#000!important;border-radius:0!important}
${M}.lcr button:not(.on),${M}.ms button:not(.on),${M}#mxr{background:#00e5ff12!important;color:#c9fbff!important;border:1px solid #00e5ff55!important;border-radius:0!important}
${M}.lcr button.on,${M}.ms button.on{background:${cy}!important;color:#001018!important;border-radius:0!important}
${M}.vu{width:24px!important;border:1px solid #00e5ff55!important;border-radius:0!important;background:repeating-linear-gradient(0deg,#00e5ff1f 0 4px,#000 4px 7px)!important;box-shadow:0 0 12px #00e5ff55!important}
${M}.vu i{background:linear-gradient(0deg,${cy} 0 55%,#2a6bff 74%,${mg} 92%)!important;-webkit-mask:repeating-linear-gradient(0deg,#000 0 4px,transparent 4px 7px)!important;mask:repeating-linear-gradient(0deg,#000 0 4px,transparent 4px 7px)!important}
${M}input.fd{-webkit-appearance:none!important;appearance:none!important;background:linear-gradient(${cy},#2a6bff) center/3px 100% no-repeat!important;width:42px!important;filter:drop-shadow(0 0 5px ${cy})}
${M}.mst input.fd{background:linear-gradient(${mg},#8a2bff) center/3px 100% no-repeat!important;filter:drop-shadow(0 0 5px ${mg})}
${M}input.fd::-webkit-slider-runnable-track{background:transparent!important;box-shadow:none!important;border:0!important}
${M}input.fd::-webkit-slider-thumb{-webkit-appearance:none!important;appearance:none!important;width:36px!important;height:14px!important;margin:0!important;border:1px solid #c9fbff!important;border-radius:0!important;background:linear-gradient(transparent 5px,#fff 5px,#fff 7px,transparent 7px),#00e5ff55!important;box-shadow:0 0 10px ${cy}!important}
${M}.dbv{background:#000!important;border:1px solid #00e5ff55!important;border-radius:0!important;color:#7ff6ff!important}
${each('')}{-webkit-appearance:none!important;appearance:none!important;height:28px;background:linear-gradient(90deg,${cy},#2a6bff) center/100% 3px no-repeat!important;border:0!important}
${each('::-webkit-slider-runnable-track')}{background:transparent!important;box-shadow:none!important;border:0!important}
${each('::-webkit-slider-thumb')}{-webkit-appearance:none!important;appearance:none!important;width:12px!important;height:24px!important;margin:0!important;border:1px solid #c9fbff!important;border-radius:0!important;background:#00e5ff55!important;box-shadow:0 0 10px ${cy}!important}
`;
  g.FUTURE = { css };

  const doc = g.document;
  if (!doc || !doc.head) return;
  const on = () => doc.documentElement.classList.contains('th-future');

  function hud(w) {
    let tk = '';
    for (let i = 0; i < 72; i++) {
      const a = i * 5 * Math.PI / 180, r = i % 6 ? 96 : 92;
      tk += `<line x1="${100 + 99 * Math.cos(a)}" y1="${100 + 99 * Math.sin(a)}" x2="${100 + r * Math.cos(a)}" y2="${100 + r * Math.sin(a)}"/>`;
    }
    return `<svg class="fx-hud" viewBox="0 0 200 200" preserveAspectRatio="xMidYMid meet" fill="none" stroke="currentColor" aria-hidden="true">` +
      `<g stroke-width=".7">${tk}</g><g class="fx-ring"><circle cx="100" cy="100" r="88" stroke-dasharray="60 14 8 14" stroke-width="2"/><circle cx="100" cy="100" r="52" stroke-dasharray="3 5"/></g>` +
      `<path d="M100 2v18M100 180v18M2 100h18M180 100h18"/><text x="-4" y="8">DECK-${w}</text></svg>`;
  }
  function sync() {
    doc.querySelectorAll('.dd-deck[data-deck] .dd-plat').forEach(p => {
      const have = p.querySelector('.fx-hud');
      if (!on()) { if (have) have.remove(); return; }
      if (!have) p.insertAdjacentHTML('beforeend', hud(p.closest('.dd-deck').dataset.deck));
    });
  }

  const style = doc.createElement('style');
  style.id = 'fx-style'; style.textContent = css;
  doc.head.appendChild(style);
  if (g.MutationObserver) new g.MutationObserver(sync).observe(doc.documentElement, { attributes: true, attributeFilter: ['class'] });
  g.setInterval(sync, 700);
})(typeof window !== 'undefined' ? window : globalThis);
