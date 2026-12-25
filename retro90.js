// ธีม "เครื่องเล่นยุค 90": หน้าปัดเข็มบนเด็ค A/B + กราฟิก EQ 10 ย่านต่อเด็ค
// ธีมอื่นไม่ถูกแตะ: ปุ่ม/สไตล์ผูกกับ html.th-retro และเสียงจะอ้อมผ่าน EQ เฉพาะตอนที่ธีมนี้เปิดและมีการปรับค่า
(function (g) {
  'use strict';
  const BANDS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
  const LAB = ['31', '62', '125', '250', '500', '1k', '2k', '4k', '8k', '16k'];
  const KEY = 'bp-eq10';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, +v || 0));
  const zeros = () => BANDS.map(() => 0);

  function clean(o) {
    o = o || {};
    const bank = a => BANDS.map((_, i) => clamp(a && a[i], -12, 12));
    return { A: bank(o.A), B: bank(o.B), gain: clamp(o.gain, -12, 12), lc: clamp(o.lc, 0, 100), hc: clamp(o.hc, 0, 100), byp: !!o.byp };
  }
  function load() { try { return clean(JSON.parse(g.localStorage.getItem(KEY))); } catch (e) { return clean(); } }
  function save() { try { g.localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  let S = load();
  const buses = {};

  const lcHz = v => v > 0 ? 20 * Math.pow(15, v / 100) : 10;          // ตัดต่ำ 20–300 Hz
  const hcHz = v => v > 0 ? 20000 * Math.pow(0.15, v / 100) : 20000;  // ตัดสูง 20k–3k Hz
  const retroOn = () => !!(g.document && g.document.documentElement.classList.contains('th-retro'));
  const flat = w => !S.gain && !S.lc && !S.hc && S[w].every(v => !v);
  const needed = w => retroOn() && !S.byp && !flat(w);
  const needleDeg = level => -50 + clamp(level, 0, 1) * 100;          // เข็มเริ่มที่ 0 (ซ้ายสุด)
  // ความดัง 0–1 จากคลื่นเสียง (ไบต์ 128 = เงียบ): RMS เป็น dB แล้วกางช่วง -40..-3 dB เต็มหน้าปัด
  const levelOf = d => {
    let sum = 0; for (let i = 0; i < d.length; i++) { const x = (d[i] - 128) / 128; sum += x * x; }
    const rms = Math.sqrt(sum / (d.length || 1));
    return rms > 0 ? clamp((20 * Math.log10(rms) + 40) / 37, 0, 1) : 0;
  };

  // ---------- หน้าสตูดิโอ = แผงมิกเซอร์ในห้องอัด: กรอบไม้ แผ่นอลูมิเนียม ป้ายเทป ปุ่มโครเมียม เข็ม VU ----------
  const vuLevel = t => { const m = /scaleY\(([\d.]+)/.exec(t || ''); return m ? clamp(+m[1], 0, 1) : 0; };
  const wood = 'repeating-linear-gradient(92deg,#5a3418 0 3px,#6b3f1d 3px 9px,#4a2a13 9px 12px,#73451f 12px 20px)';
  const alu = 'repeating-linear-gradient(0deg,#cfcbc0 0 1px,#c2beb3 1px 2px,#d6d2c7 2px 3px)';
  const chrome = 'linear-gradient(#f4f4f4,#a8a8a8 45%,#dcdcdc 55%,#868686)';
  const lit = 'linear-gradient(#ff7a5c,#c4281c)';
  const screw = 'radial-gradient(circle,#555 0 3px,#eee 4px,transparent 5px)';
  const tape = '#f3e7c6';
  const CS = 'html.th-retro body #right#right#right ';
  const CM = 'html.th-retro body #mixer#mixer#mixer#mixer ';
  const CL = 'html.th-retro body #left#left#left ';
  const consoleCss = `
html.th-retro body #right#right{background:${wood}!important}
${CS}#pl{background:${alu}!important;border:3px solid #2b1a0c!important;border-radius:10px!important;box-shadow:0 8px 24px #000a,inset 0 0 0 1px #fff8!important}
${CS}.mini{background:#1b1712!important;border:2px solid #777!important;border-radius:8px!important}
${CS}.mini #mi{background:${tape}!important;color:#2a1c10!important;border-left:8px solid #c4281c;padding:4px 10px!important;font-style:italic;font-family:Georgia,'Noto Sans Thai',serif!important}
${CS}.mini #mi *{color:#2a1c10!important}
${CS}#big{background:${chrome}!important;color:#b3231a!important;border:4px solid #2b2b2b!important;box-shadow:0 4px 8px #000a!important}
${CS}#fadeb,${CS}#padb{background:${chrome}!important;color:#1c1c1c!important;opacity:1!important;border:1px solid #555!important;border-bottom:4px solid #444!important;border-radius:5px!important}
${CS}#fadeb *,${CS}#padb *,${CS}#fadeb::after,${CS}#padb::after{color:#1c1c1c!important;text-shadow:none!important;opacity:1!important}
${CS}#studio button:not(.on):not([aria-pressed="true"]){background:${chrome}!important;border:1px solid #555!important;border-bottom:3px solid #444!important;border-radius:4px!important;color:#1c1c1c!important;box-shadow:none!important;text-shadow:none!important}
${CS}#studio button:not(.on):not([aria-pressed="true"]) *{color:#1c1c1c!important}
${CS}#studio button.on,${CS}#studio button[aria-pressed="true"]{background:${lit}!important;border:1px solid #6d150e!important;border-radius:4px!important;color:#fff!important}
${CM}{background:${wood}!important;border-radius:8px}
${CM}.chs{background:${screw} left 2px top 2px/12px 12px no-repeat,${screw} right 2px top 2px/12px 12px no-repeat,${alu}!important;border:2px solid #555!important;border-radius:4px!important;box-shadow:inset 0 0 0 1px #fff9,0 3px 6px #0008!important}
${CM}.chn{background:${tape}!important;color:#2a1c10!important;margin-left:18px!important;margin-right:18px!important;justify-content:center;font-style:italic;font-weight:800!important;font-family:Georgia,'Noto Sans Thai',serif!important;box-shadow:0 1px 3px #0006;transform:rotate(-.8deg)}
${CM}.chn *{color:#2a1c10!important}
${CM}.lcr{background:#2b2b2b!important}
${CM}.lcr button:not(.on),${CM}.ms button:not(.on),${CM}#mxr{background:${chrome}!important;color:#1c1c1c!important;border:1px solid #555!important;border-bottom:3px solid #444!important;border-radius:3px!important}
${CM}.lcr button.on,${CM}.ms button.on{background:${lit}!important;color:#fff!important;border:1px solid #6d150e!important;border-radius:3px!important}
${CM}.ms .small{color:#2a1c10!important}
${CM}.dbv{background:#120f0a!important;color:#ff9d2e!important;border:2px solid #555!important}
${CM}input.fd::-webkit-slider-thumb{width:30px!important;background:linear-gradient(transparent 7px,#c4281c 7px,#c4281c 10px,transparent 10px),${chrome}!important}
${CM}.r9-sc em{color:#1c1c1c!important}
${CM}.r9-st u{background:#333!important}
.r9-vu{display:none}
${CM}.chs.r9-dials .vu{width:96px!important;min-width:96px!important;max-width:none!important;height:64px!important;min-height:0!important;align-self:center;flex:0 0 96px!important;padding:0!important;background:radial-gradient(120% 130% at 50% 100%,#fff6d8,#f0dfac)!important;border:3px solid #2b2b2b!important;border-radius:8px!important}
${CM}.chs.r9-dials .vu i,${CM}.chs.r9-dials .vu b{opacity:0!important}
${CM}.chs.r9-dials .r9-vu{display:block;position:absolute;inset:0;width:100%;height:100%}
html.th-retro body #left#left{background:#2a1c10!important;border-right:6px solid #5a3418!important}
${CL}#main ul{background:${tape}!important}
${CL}#main li{background:${tape}!important;border-bottom:1px dashed #8a6a3a!important}
${CL}#main li:has(.pbtn.playing){background:#ffd27a!important;box-shadow:inset 6px 0 0 #c4281c!important}
${CL}#main li *:not(button):not(button *):not([class*="chip"]):not([class*="badge"]){color:#2a1c10!important;text-shadow:none!important}
`;
  const vuSvg = '<svg class="r9-vu" viewBox="0 0 120 70" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><path d="M14 48A60 60 0 0 1 106 48" fill="none" stroke="#222"/><path d="M84 28A60 60 0 0 1 106 48" fill="none" stroke="#c4281c" stroke-width="5"/><path d="M14 48l5 4M28 33l4 5M44 25l2 6M60 22v7M76 25l-2 6M92 33l-4 5M106 48l-5 4" stroke="#222"/><text x="60" y="48" text-anchor="middle" font-size="12" font-weight="700" font-family="Georgia,serif" fill="#222">VU</text><line class="r9-vun" x1="60" y1="66" x2="60" y2="24" stroke="#c4281c" stroke-width="2" style="transform-origin:60px 66px;transform:rotate(-45deg)"/></svg>';
  // เข็ม VU ของแต่ละช่องตามมิเตอร์จริงที่แอปคำนวณอยู่แล้ว (ไม่แตะสายเสียง)
  function vuMeters() {
    doc.querySelectorAll('#mixer .vu').forEach(vu => {
      let n = vu.querySelector('.r9-vun');
      const ch = vu.closest('.chs');
      if (!retroOn()) { const s = vu.querySelector('.r9-vu'); if (s) s.remove(); if (ch) ch.classList.remove('r9-dials'); return; }
      // หน้าปัดเข็มเฉพาะช่องที่กว้างและสูงพอ ช่องแคบ/เตี้ยคงมิเตอร์แท่งเดิม
      if (ch) ch.classList.toggle('r9-dials', ch.clientWidth >= 210 && ch.clientHeight >= 210);
      if (!n) { vu.insertAdjacentHTML('beforeend', vuSvg); n = vu.querySelector('.r9-vun'); }
      let v = 0; vu.querySelectorAll('i').forEach(i => { v = Math.max(v, vuLevel(i.style.transform)); });
      const t = 'rotate(' + (-45 + v * 90).toFixed(1) + 'deg)';
      if (n.style.transform !== t) n.style.transform = t;
    });
  }

  // ---------- เสียง ----------
  function build(ctx) {
    const st = n => { try { n.channelCount = 2; n.channelCountMode = 'explicit'; } catch (e) {} return n; };
    const pre = st(ctx.createGain());
    const hp = st(ctx.createBiquadFilter()); hp.type = 'highpass'; hp.frequency.value = 10; hp.Q.value = 0.5;
    const bands = BANDS.map(f => { const n = st(ctx.createBiquadFilter()); n.type = 'peaking'; n.frequency.value = f; n.Q.value = 1.41; n.gain.value = 0; return n; });
    const lp = st(ctx.createBiquadFilter()); lp.type = 'lowpass'; lp.frequency.value = Math.min(20000, ctx.sampleRate / 2 - 100 || 20000); lp.Q.value = 0.5;
    let last = pre;
    [hp, ...bands, lp].forEach(n => { last.connect(n); last = n; });
    return { pre, hp, bands, lp };
  }
  function apply(w) {
    const b = buses[w]; if (!b) return;
    const need = needed(w), t = b.ctx.currentTime;
    const set = (p, v) => { try { p.cancelScheduledValues(t); p.setTargetAtTime(v, t, 0.02); } catch (e) { p.value = v; } };
    if (need && !b.eq) { b.eq = build(b.ctx); b.eq.lp.connect(b.bus.vol); }
    if (b.eq) {
      set(b.eq.pre.gain, Math.pow(10, S.gain / 20));
      set(b.eq.hp.frequency, lcHz(S.lc));
      set(b.eq.lp.frequency, Math.min(hcHz(S.hc), b.ctx.sampleRate / 2 - 100 || 20000));
      b.eq.bands.forEach((n, i) => set(n.gain, S[w][i]));
    }
    if (need !== b.routed) {           // สลับสายเฉพาะตอนจำเป็น: ปิดอยู่ = สายเดิมของแอป eqH → vol
      try { b.bus.eqH.disconnect(); } catch (e) {}
      b.bus.eqH.connect(need ? b.eq.pre : b.bus.vol);
      b.routed = need;
    }
  }
  function attach(ctx, bus, w) {
    if (!ctx || !bus || !bus.eqH || !bus.vol) return;
    w = w === 'B' ? 'B' : 'A';
    buses[w] = { ctx, bus, eq: null, routed: false, an: null, buf: null, lv: 0 };
    // มิเตอร์แตะที่ปลายสายเด็ค (หลังวอลลุ่ม/เฟด) ไม่ได้อยู่ในทางเสียง
    if (bus.fade && ctx.createAnalyser) {
      try { const an = ctx.createAnalyser(); an.fftSize = 512; bus.fade.connect(an); buses[w].an = an; buses[w].buf = new Uint8Array(512); } catch (e) {}
    }
    apply(w);
  }
  function applyAll() { apply('A'); apply('B'); }

  // จอช่วยเล่นสดใต้เด็คเฉพาะพีซี: จอกว้าง-สูงพอ และใช้เมาส์ (EQ เปิดจากปุ่ม EQ บนหน้าปัดทุกเครื่อง)
  const PC = '(min-width: 1000px) and (min-height: 620px) and (hover: hover) and (pointer: fine)';
  const inlineOn = () => retroOn() && !!(g.matchMedia && g.matchMedia(PC).matches);

  const leftText = s => {
    const n = Math.ceil(Math.max(0, +s || 0));
    return n ? '-' + Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0') : '0:00';
  };
  // แท่งคลื่นเสียง 0–1 จำนวน n แท่ง เฉพาะช่วงหัว–ท้ายของเพลง และไม่เอาช่องคลิกมาวาด
  function waveBars(peaks, click, from, to, n) {
    const a = peaks && peaks[click ? 0 : 1];
    if (!a || !a.length || n < 1) return [];
    const lo = Math.floor(clamp(from, 0, 1) * a.length), span = Math.max(1, Math.ceil(clamp(to, 0, 1) * a.length) - lo);
    return Array.from({ length: n }, (_, x) => {
      const s = lo + Math.floor(x * span / n), e = Math.max(s + 1, lo + Math.floor((x + 1) * span / n));
      let v = 0; for (let i = s; i < e && i < a.length; i++) v = Math.max(v, a[i] || 0);
      return Math.min(1, v);
    });
  }

  const API = { dialSvg, leftText, waveBars, BANDS, inlineOn, vuLevel, consoleCss, attach, applyAll, needed, needleDeg, levelOf, lcHz, hcHz,
    get state() { return S; },
    set(patch) { S = clean(Object.assign({}, S, patch)); save(); applyAll(); },
    reset() { this.set({ A: zeros(), B: zeros(), gain: 0, lc: 0, hc: 0, byp: false }); },
    open: openEq, close: closeEq };
  g.RETRO90 = API;

  const doc = g.document;
  if (!doc || !doc.head) return;

  // ---------- หน้าปัดบนเด็ค ----------
  function dialSvg() {
    const id = 'r9m' + (dialSvg.n = (dialSvg.n || 0) + 1);
    const cx = 90, cy = 104, P = (r, a) => [cx + r * Math.cos(a * Math.PI / 180), cy - r * Math.sin(a * Math.PI / 180)];
    const arc = (r, c) => { const p = P(r, 140), q = P(r, 40); return `<path d="M${p[0]} ${p[1]}A${r} ${r} 0 0 1 ${q[0]} ${q[1]}" fill="none" stroke="${c}"/>`; };
    let s = '<svg class="r9-dial" viewBox="0 0 180 112" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><rect width="180" height="112" rx="6" fill="#241c17"/><rect x="5" y="4" width="170" height="104" rx="3" fill="#efe9d8"/>';
    s += arc(92, '#2b2620') + `<path d="M${P(90, 60)}A90 90 0 0 1 ${P(90, 40)}" fill="none" stroke="#c4281c" stroke-width="4"/>`;
    for (let i = 0; i <= 24; i++) { const a = 140 - i * 100 / 24, p = P(92, a), q = P(i % 6 ? 88 : 84, a); s += `<line x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}" stroke="#2b2620"/>`; }
    [0, 2, 4, 6, 8, 10].forEach((t, i) => { const a = 140 - i * 20, p = P(75, a); s += `<text x="${p[0]}" y="${p[1]}" font-size="10" font-weight="700" fill="${t > 7 ? '#c4281c' : '#2b2620'}" text-anchor="middle" font-family="Georgia,serif" transform="rotate(${90 - a} ${p[0]} ${p[1]})">${t}</text>`; });
    s += `<g class="r9-needle" style="transform-origin:${cx}px ${cy}px;transform:rotate(-50deg)"><line x1="${cx}" y1="${cy}" x2="${cx}" y2="10" stroke="#c4281c" stroke-width="2"/></g>`;
    // กรอบแบ่งเขต: ฐานโค้งหลบปุ่มเล่น (วาดหลังเข็ม เข็มจึงโผล่จากหลังฐาน) + กรอบโครเมียมรอบจอ
    s += `<defs><linearGradient id="${id}c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4f4f6"/><stop offset=".5" stop-color="#8d8f96"/><stop offset="1" stop-color="#d6d8dd"/></linearGradient><linearGradient id="${id}p" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2f28"/><stop offset="1" stop-color="#17110d"/></linearGradient></defs>`;
    s += `<g class="r9-plate"><path d="M5 89H74.5A17 17 0 0 1 105.5 89H175V108H5Z" fill="url(#${id}p)"/><path d="M5 89H74.5A17 17 0 0 1 105.5 89H175" fill="none" stroke="url(#${id}c)" stroke-width="3"/><path d="M5 91.6H73M107 91.6H175" stroke="#000" stroke-opacity=".55" stroke-width="1.2"/><circle cx="14" cy="100" r="2.6" fill="url(#${id}c)"/><circle cx="166" cy="100" r="2.6" fill="url(#${id}c)"/></g>`;
    s += `<rect class="r9-bezel" x="4" y="3" width="172" height="106" rx="5" fill="none" stroke="url(#${id}c)" stroke-width="3"/>`;
    return s + '</svg>';
  }
  // เข็มขยับตามความดัง: ขึ้นเร็ว ลงช้าแบบมิเตอร์เข็มจริง
  let raf = 0;
  function frame() {
    raf = 0;
    if (!retroOn()) return;
    for (const w of ['A', 'B']) {
      const n = doc.querySelector('#dd-' + w + ' .r9-needle'); if (!n) continue;
      const b = buses[w];
      let v = 0;
      if (b && b.an && b.ctx.state === 'running') { b.an.getByteTimeDomainData(b.buf); v = levelOf(b.buf); }
      const prev = b ? b.lv : 0, lv = v > prev ? prev + (v - prev) * 0.55 : prev + (v - prev) * 0.12;
      if (b) b.lv = lv < 0.004 ? 0 : lv;
      const t = 'rotate(' + needleDeg(b ? b.lv : 0).toFixed(1) + 'deg)';
      if (n.style.transform !== t) n.style.transform = t;
    }
    doc.querySelectorAll('.r9-live').forEach(live);
    vuMeters();
    meter();
  }
  function meter() { if (!raf && retroOn() && g.requestAnimationFrame) raf = g.requestAnimationFrame(frame); }

  // ขีดและตัวเลข dB ข้างเฟดเดอร์หน้าสตูดิโอ (สเกลเดียวกับเฟดเดอร์ -60..+6)
  function scales() {
    doc.querySelectorAll('#mixer .fz').forEach(z => {
      const fd = z.querySelector('input.fd'); if (!fd) return;
      if (!retroOn()) { z.querySelectorAll('.r9-sc,.r9-st').forEach(e => e.remove()); return; }
      if (z.querySelector('.r9-sc')) return;
      const at = v => 'top:calc(9px + (100% - 18px) * ' + ((6 - v) / 66).toFixed(4) + ')';
      const marks = [0, -12, -24, -40, -60];
      fd.insertAdjacentHTML('beforebegin', '<div class="r9-sc" aria-hidden="true">' + marks.map(v => `<em style="${at(v)}">${v}</em>`).join('') + '</div>');
      fd.insertAdjacentHTML('afterend', '<div class="r9-st" aria-hidden="true">' + marks.map(v => `<u class="${v ? '' : 'r9-zero'}" style="${at(v)}"></u>`).join('') + '</div>');
    });
  }

  function livePanel(deck, w) {
    const host = deck.querySelector('.dd-in'); if (!host) return;
    let el = host.querySelector('.r9-live');
    if (!inlineOn()) { if (el) el.remove(); return; }
    if (!el) {
      el = doc.createElement('div');
      el.className = 'r9-live';
      el.dataset.w = w;
      el.innerHTML = '<div class="r9-left" data-noi18n><b>--:--</b><span>เวลาที่เหลือ</span></div><canvas class="r9-wave" aria-hidden="true"></canvas><div class="r9-note" data-noi18n></div>';
      el.addEventListener('click', e => e.stopPropagation());   // ไม่ให้คลิกจอไปโดนการแตะเด็ค
      host.appendChild(el);
    }
    live(el);
  }
  const put = (n, t) => { if (n.textContent !== t) n.textContent = t; };
  // อัปเดตจอ: วาดคลื่นใหม่เฉพาะตอนเพลง ขนาด หรือตำแหน่งเปลี่ยน
  function live(el) {
    let d = null;
    try { d = g.__dual && g.__dual.stage && g.__dual.stage(el.dataset.w); } catch (e) {}
    const has = !!(d && d.len > 0), left = has ? d.len - d.at : 0;
    put(el.querySelector('.r9-left b'), has ? leftText(left) : '--:--');
    el.classList.toggle('r9-ending', has && left > 0 && left <= 20);   // ใกล้จบ = ตัวเลขแดง
    const note = !d ? 'โหลดเพลงเข้าเด็คเพื่อดูเวลาและคลื่นเสียง'
      : [d.list && '📋 ' + d.list, d.note && '📝 ' + d.note].filter(Boolean).join('\n') || 'เพลงนี้ยังไม่มีโน้ต';
    put(el.querySelector('.r9-note'), note);
    const cv = el.querySelector('.r9-wave'), r = g.devicePixelRatio || 1;
    const W = Math.round(cv.clientWidth * r), H = Math.round(cv.clientHeight * r);
    if (W < 2 || H < 2) return;
    const x0 = has ? Math.round(d.at / d.len * W) : 0;
    const key = [d && d.id, W, H, x0, d && d.peaks ? d.from + ':' + d.to + ':' + d.click : ''].join('|');
    if (cv._k === key) return;
    cv._k = key; cv.width = W; cv.height = H;
    const c = cv.getContext('2d'), step = Math.max(2, Math.round(3 * r));
    const bars = d ? waveBars(d.peaks, d.click, d.from, d.to, Math.floor(W / step)) : [];
    bars.forEach((v, i) => {
      const h = Math.max(1, v * H * 0.92);
      c.fillStyle = i * step < x0 ? '#35e04a' : '#4a5568';
      c.fillRect(i * step, (H - h) / 2, step - 1, h);
    });
    if (has) { c.fillStyle = '#fff'; c.fillRect(Math.min(W - 2, x0), 0, 2, H); }
  }

  function dress(deck) {
    const w = deck.dataset.deck, plat = deck.querySelector('.dd-plat'), tp = doc.getElementById('dd-' + w + '-tp');
    if (!w || !plat || !tp) return;
    if (retroOn()) {
      if (!plat.querySelector('.r9-dial')) {
        plat.insertAdjacentHTML('afterbegin', dialSvg());
        const b = doc.createElement('button');
        b.type = 'button'; b.className = 'r9-eqbtn'; b.textContent = 'EQ';
        b.setAttribute('aria-label', 'เปิดกราฟิก EQ 10 ย่าน เด็ค ' + w);
        b.addEventListener('click', openEq);
        plat.appendChild(b);
      }
      if (tp.parentNode !== plat) { tp._r9home = tp.parentNode; plat.appendChild(tp); }
      livePanel(deck, w);
    } else {
      if (tp._r9home && tp.parentNode === plat) tp._r9home.appendChild(tp);
      plat.querySelectorAll('.r9-dial,.r9-eqbtn').forEach(e => e.remove());
      deck.querySelectorAll('.r9-live').forEach(e => e.remove());
    }
  }
  function sync() {
    doc.querySelectorAll('.dd-deck[data-deck]').forEach(dress);
    scales(); vuMeters(); meter();
    if (!retroOn()) closeEq();
    applyAll();
  }

  // ---------- หน้าต่าง EQ ----------
  let box = null;
  const fmt = v => (v > 0 ? '+' : '') + v;
  const TICKS = Array.from({ length: 9 }, (_, i) => { const v = 12 - i * 3; return `<u class="r9-tk${v % 6 ? '' : ' r9-maj'}${v ? '' : ' r9-zero'}" style="top:${i / 8 * 100}%"></u>`; }).join('');
  const SCALE = [12, 6, 0, -6, -12].map(v => `<em style="top:${50 - v / 12 * 50}%">${fmt(v)}</em>`).join('');
  function fader(w, i) {
    return `<div class="r9-col"><div class="r9-fd" role="slider" tabindex="0" data-w="${w}" data-i="${i}" aria-orientation="vertical" aria-valuemin="-12" aria-valuemax="12" aria-label="EQ เด็ค ${w} ${LAB[i]} เฮิรตซ์">${TICKS}<i class="r9-cap"><output class="r9-val" aria-hidden="true"></output></i></div><span>${LAB[i]}</span></div>`;
  }
  const bankHtml = w => `<div class="r9-bank"><div class="r9-scale"><div class="r9-marks" aria-hidden="true">${SCALE}</div><span>${w}</span></div>${BANDS.map((_, i) => fader(w, i)).join('')}</div>`;
  const knob = (k, label, min, max) => `<label class="r9-knob"><span class="r9-face" data-k="${k}"><i></i></span><input type="range" min="${min}" max="${max}" step="1" data-k="${k}" aria-label="${label}">${label}</label>`;
  // วาดค่าเฟดเดอร์และปุ่มในหน้าต่าง EQ
  function paint() {
    if (!box) return;
    box.querySelectorAll('.r9-fd').forEach(f => {
      const v = S[f.dataset.w][+f.dataset.i];
      f.querySelector('.r9-cap').style.top = (50 - v / 12 * 50) + '%';
      f.querySelector('.r9-val').textContent = fmt(v) + ' dB';
      f.setAttribute('aria-valuenow', v); f.setAttribute('aria-valuetext', fmt(v) + ' dB');
    });
    box.classList.toggle('r9-off', S.byp);
    box.querySelectorAll('input[data-k]').forEach(n => { n.value = S[n.dataset.k]; });
    box.querySelectorAll('.r9-face').forEach(n => {
      const k = n.dataset.k, v = S[k], p = k === 'gain' ? v / 12 : v / 50 - 1;
      n.style.transform = 'rotate(' + (p * 135) + 'deg)';
    });
    box.querySelector('[data-a="byp"]').setAttribute('aria-pressed', String(S.byp));
  }
  function setBand(f, v) {
    const w = f.dataset.w, a = S[w].slice(); a[+f.dataset.i] = Math.round(clamp(v, -12, 12));
    API.set({ [w]: a, byp: false }); paint();
  }
  function onDown(e) {
    const f = e.target.closest('.r9-fd'); if (!f) return;
    e.preventDefault();
    const move = ev => { const r = f.getBoundingClientRect(); setBand(f, 12 - (ev.clientY - r.top) / r.height * 24); };
    f.classList.add('r9-drag');
    const up = () => { f.classList.remove('r9-drag'); f.removeEventListener('pointermove', move); f.removeEventListener('pointerup', up); f.removeEventListener('pointercancel', up); };
    try { f.setPointerCapture(e.pointerId); } catch (x) {}
    f.addEventListener('pointermove', move); f.addEventListener('pointerup', up); f.addEventListener('pointercancel', up);
    move(e);
  }
  function onKey(e) {
    if (e.key === 'Escape') { closeEq(); return; }
    const f = e.target.closest && e.target.closest('.r9-fd'); if (!f) return;
    const d = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0;
    if (d) { e.preventDefault(); e.stopPropagation(); setBand(f, S[f.dataset.w][+f.dataset.i] + d); }
  }
  function openEq() {
    if (box) return;
    box = doc.createElement('div');
    box.className = 'r9-ov';
    box.innerHTML = '<div class="r9-rack" role="dialog" aria-modal="true" aria-label="กราฟิก EQ 10 ย่าน"><div class="r9-top"><b>SetSod EQ-10</b><span>GRAPHIC EQUALIZER</span><button type="button" data-a="x" aria-label="ปิด EQ">✕</button></div>' +
      bankHtml('A') + bankHtml('B') +
      '<div class="r9-ctl">' + knob('gain', 'เกน', -12, 12) + knob('lc', 'ตัดต่ำ', 0, 100) + knob('hc', 'ตัดสูง', 0, 100) +
      '<button type="button" data-a="byp" aria-pressed="false">บายพาส</button><button type="button" data-a="rst">รีเซ็ต</button></div></div>';
    box.addEventListener('click', e => {
      const a = e.target.closest('button[data-a]');
      if (e.target === box || (a && a.dataset.a === 'x')) return closeEq();
      if (a && a.dataset.a === 'byp') { API.set({ byp: !S.byp }); paint(); }
      if (a && a.dataset.a === 'rst') { API.reset(); paint(); }
    });
    box.addEventListener('input', e => { const k = e.target.dataset.k; if (k) { API.set({ [k]: +e.target.value, byp: false }); paint(); } });
    box.addEventListener('pointerdown', onDown);
    box.addEventListener('keydown', onKey);
    doc.body.appendChild(box);
    paint();
    box.querySelector('[data-a="x"]').focus();
  }
  function closeEq() { if (box) { box.remove(); box = null; } }

  // ---------- สไตล์ ----------
  const R = 'html.th-retro body #op-dualui#op-dualui#op-dualui '; // ซ้ำ id เพื่อชนะกฎ !important เดิมของผังเวที
  const css = `
.r9-dial,.r9-eqbtn{display:none}
html.th-retro .r9-dial{display:block;position:absolute;inset:0;width:100%;height:100%;background:#241c17;border-radius:6px}
${R}.dd-deck .dd-in{display:flex!important;flex-direction:column!important;gap:4px!important;height:100%!important;min-height:0!important;box-sizing:border-box!important;overflow:hidden!important}
${R}.dd-deck .dd-head{flex:none!important;min-height:30px!important}
${R}.dd-deck .dd-plat{width:100%!important;height:auto!important;max-width:none!important;flex:1 1 0px!important;min-height:52px!important;max-height:150px!important;position:relative!important;transform:none!important;margin:0!important;aspect-ratio:auto!important}
${R}.dd-deck .dd-plat canvas{display:none!important}
${R}.dd-deck .dd-plat .play{position:absolute!important;left:50%!important;top:auto!important;right:auto!important;bottom:6px!important;transform:translateX(-50%)!important;width:44px!important;height:44px!important;min-width:0!important;min-height:0!important;border-radius:50%!important;border:3px solid #f5a623!important;background:#161413!important;color:#fff!important;box-shadow:0 2px 6px #0008!important;z-index:3}
${R}.dd-deck.B .dd-plat .play{border-color:#29c5e6!important}
${R}.dd-deck .dd-plat .play svg{width:44%!important;height:44%!important}
${R}.dd-deck .dd-plat .tp{position:absolute!important;inset:0!important;width:100%!important;height:100%!important;max-height:none!important;display:block!important;pointer-events:none;margin:0!important;padding:0!important;background:none!important;border:0!important;z-index:2}
${R}.dd-deck .dd-plat .tp button{position:absolute!important;top:auto!important;bottom:6px!important;width:34px!important;height:36px!important;min-width:0!important;min-height:0!important;pointer-events:auto;margin:0!important}
${R}.dd-deck .dd-plat .tp button[data-d="-1"]{left:4px!important;right:auto!important}
${R}.dd-deck .dd-plat .tp button[data-d="1"]{right:4px!important;left:auto!important}
${R}.dd-deck .dd-plat .tp .val{position:absolute!important;left:50%!important;top:40%!important;transform:translateX(-50%)!important;display:flex!important;flex-direction:row-reverse!important;gap:3px!important;align-items:baseline!important;background:#efe9d8!important;padding:0 4px!important;white-space:nowrap;width:auto!important;min-width:0!important;height:auto!important;border:0!important}
${R}.dd-deck .dd-plat .tp .val em,${R}.dd-deck .dd-plat .tp .val b{color:#b3231a!important;font:700 13px 'JetBrains Mono',monospace!important;text-shadow:none!important;margin:0!important;background:none!important}
${R}.r9-eqbtn{display:block;position:absolute!important;top:4px!important;right:4px!important;z-index:3;width:34px!important;height:26px!important;min-width:0!important;min-height:0!important;border-radius:5px!important;border:1px solid #000!important;background:#1d1d1f!important;color:#ff5a36!important;font:800 12px Inter,system-ui,sans-serif!important;padding:0!important;text-shadow:none!important;box-shadow:none!important;cursor:pointer}
${R}.dd-deck .dd-rt{display:flex!important;flex-direction:column!important;gap:4px!important;flex:none!important;width:100%!important;height:auto!important;min-height:0!important}
${R}.dd-deck .dd-tools{display:grid!important;grid-template-columns:repeat(4,minmax(0,1fr))!important;grid-template-rows:none!important;grid-auto-rows:auto!important;gap:3px!important;width:100%!important;height:auto!important;flex:none!important}
${R}.dd-deck .dd-tools .dd-tool{flex-direction:column!important;overflow:hidden!important;white-space:nowrap;font-size:9px!important;min-width:0!important;width:100%!important;height:36px!important;min-height:36px!important;padding:2px 0!important}
${R}.dd-deck .dd-adj{display:flex!important;width:100%!important;flex:none!important}
${R}.dd-deck .dd-adj .ky{display:flex!important;width:100%!important;justify-content:space-between!important;align-items:center!important}
${R}.dd-deck .dd-adj .ky button{width:44px!important;min-width:44px!important;height:36px!important;min-height:36px!important;flex:none!important}
${R}.dd-deck .dd-plat .dd-ldnext{position:absolute!important;left:42px!important;right:42px!important;top:auto!important;bottom:4px!important;width:auto!important;height:40px!important;min-height:0!important;max-width:none!important;transform:none!important;margin:0!important;padding:0 2px!important;border-radius:8px!important;font-size:11px!important;line-height:1.2!important;white-space:normal!important;overflow:hidden;background:#1d1d1f!important;color:#fff!important;z-index:4}
${R}.dd-deck .dd-times{flex:none!important}
@media (orientation:landscape) and (max-height:520px){
${R}.dd-deck .dd-plat .play{width:36px!important;height:36px!important;bottom:4px!important}
${R}.dd-deck .dd-plat .tp button{height:30px!important;bottom:4px!important}
${R}.dd-deck .dd-tools .dd-tool{height:28px!important;min-height:28px!important}
${R}.dd-deck .dd-adj .ky button{height:30px!important;min-height:30px!important}
${R}.dd-deck .dd-plat .dd-ldnext{height:30px!important}
}
@media (min-width:700px) and (min-height:700px){ ${R}.dd-deck .dd-plat{max-height:220px!important} }
.r9-live{display:none}
${R}.dd-deck .r9-live{display:flex!important;flex-direction:column;gap:6px;flex:1 1 0px!important;min-height:130px!important;background:#0b0f0b;border:1px solid #444;border-radius:6px;overflow:hidden;margin:2px 0 0;padding:6px 8px;box-sizing:border-box}
.r9-left{display:flex;flex-direction:column;align-items:center;flex:none}
html.th-retro body .r9-left b{color:#35e04a!important;font:700 clamp(30px,7vh,64px)/1.05 'JetBrains Mono',monospace!important}
html.th-retro body .r9-left span{color:#8fa08f!important;font-size:11px}
html.th-retro body .r9-ending .r9-left b{color:#ff5a36!important}
.r9-wave{display:block;flex:1 1 0px;min-height:28px;width:100%}
html.th-retro body .r9-note{flex:none;max-height:34%;overflow:auto;white-space:pre-line;background:#efe9d8;color:#222!important;border-radius:4px;padding:5px 8px;font-size:13px;line-height:1.45;text-align:left}
@media (orientation:portrait) and (max-height:760px){
${R}.dd-deck .dd-in{gap:3px!important}
${R}.dd-deck .dd-head{height:32px!important;min-height:32px!important;overflow:hidden!important}
${R}.dd-deck .dd-tools .dd-tool{height:26px!important;min-height:26px!important}
${R}.dd-deck .dd-tools .dd-tool span{display:none!important}
${R}.dd-deck .dd-adj .ky button{height:28px!important;min-height:28px!important}
${R}.dd-deck .dd-plat .play{width:32px!important;height:32px!important;bottom:3px!important}
${R}.dd-deck .dd-plat .tp button{width:28px!important;height:28px!important;bottom:3px!important}
${R}.dd-deck .dd-plat .tp .val{top:22%!important}
${R}.r9-eqbtn{width:28px!important;height:20px!important;font-size:10px!important}
${R}.dd-deck .dd-plat .dd-ldnext{left:34px!important;right:34px!important;height:28px!important;font-size:9px!important}
}
@media (max-width:700px),(orientation:landscape) and (max-height:520px){
${R}.dd-deck .dd-plat .play{width:30px!important;height:30px!important;bottom:2px!important;border-width:2px!important;overflow:visible!important}
${R}.dd-deck .dd-plat .play::after{content:'';position:absolute;inset:-9px;border-radius:50%}
}
.r9-ov{position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.75);display:flex;align-items:center;justify-content:center;padding:max(6px,env(safe-area-inset-top)) max(6px,env(safe-area-inset-right)) max(6px,env(safe-area-inset-bottom)) max(6px,env(safe-area-inset-left))}
.r9-rack{overflow-x:hidden!important;display:flex;flex-direction:column;width:100%;max-width:820px;height:100%;max-height:680px;background:#1d1d1f;border:1px solid #444;border-radius:8px;overflow:auto;color:#eee;font-family:'Noto Sans Thai',system-ui,sans-serif}
.r9-top{display:flex;align-items:center;gap:10px;padding:6px 10px;flex:none;background:linear-gradient(#2a2a2d,#161617)}
.r9-top b{color:#ff5a36;font:italic 800 18px Georgia,serif}
.r9-top span{flex:1;color:#aaa;font-size:11px}
.r9-top button{width:44px;height:38px;background:#333;color:#fff;border:1px solid #666;border-radius:6px;font-size:16px;cursor:pointer}
.r9-bank{flex:1 0 96px;display:flex;gap:2px;padding:6px 6px 4px;border-top:1px solid #333;background:#161617}
.r9-scale{width:24px;flex:none;display:flex;flex-direction:column;align-items:flex-end}
.r9-marks{position:relative;flex:1;width:100%;margin:8px 0}
.r9-marks em{position:absolute;right:0;transform:translateY(-50%);font:600 9px 'JetBrains Mono',monospace;color:#bbb;white-space:nowrap}
.r9-scale span{font:700 13px Inter,system-ui,sans-serif;color:#fff;margin-top:4px;line-height:1}
.r9-col{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center}
.r9-col span{color:#ff6a3d;font:700 10px 'JetBrains Mono',monospace;margin-top:4px}
.r9-fd{position:relative;flex:1;width:100%;margin:8px 0;touch-action:none;cursor:ns-resize}
.r9-fd::before{content:"";position:absolute;left:50%;top:-6px;bottom:-6px;width:4px;margin-left:-2px;background:#000;box-shadow:0 0 0 1px #333}
.r9-tk{position:absolute;left:50%;width:10px;margin-left:-5px;height:1px;background:#38383c;text-decoration:none}
.r9-tk.r9-maj{width:20px;margin-left:-10px;background:#5c5c63}
.r9-tk.r9-zero{width:32px;margin-left:-16px;background:#e8e8ea}
.r9-cap{position:absolute;left:50%;top:50%;width:24px;height:16px;margin:-8px 0 0 -12px;z-index:1;background:linear-gradient(#45454a,#0d0d0e);border:1px solid #000;border-radius:3px;box-shadow:0 2px 3px #000a}
.r9-cap::after{content:"";position:absolute;left:2px;right:2px;top:5px;height:3px;background:#ff3b2f;box-shadow:0 0 6px #ff3b2f}
.r9-val{position:absolute;left:50%;bottom:calc(100% + 16px);transform:translateX(-50%);display:none;padding:2px 5px;border-radius:5px;background:#efe9d8;color:#b3231a;font:700 11px 'JetBrains Mono',monospace;white-space:nowrap;pointer-events:none;box-shadow:0 2px 6px #000a}
.r9-fd.r9-drag .r9-val,.r9-fd:focus-visible .r9-val{display:block}
.r9-fd.r9-drag .r9-cap,.r9-fd:focus-visible .r9-cap{z-index:5}
.r9-off .r9-cap::after{background:#777;box-shadow:none}
.r9-ctl{display:flex;flex:none;overflow:hidden;align-items:center;justify-content:space-around;gap:6px;padding:8px 6px;border-top:1px solid #333}
.r9-knob{position:relative;display:flex;flex-direction:column;align-items:center;gap:3px;font-size:11px;color:#ddd}
.r9-face{width:40px;height:40px;border-radius:50%;border:2px solid #777;background:radial-gradient(circle at 35% 30%,#555,#0b0b0c 70%);position:relative;box-sizing:border-box}
.r9-face i{position:absolute;left:50%;top:3px;width:3px;height:13px;margin-left:-1.5px;background:#fff}
.r9-knob input{position:absolute;left:-6px;top:0;width:52px;height:40px;margin:0;opacity:0;cursor:ew-resize;touch-action:none}
.r9-knob:focus-within .r9-face{outline:2px solid #ff5a36}
.r9-ctl button{min-height:40px;padding:0 14px;border-radius:14px;border:1px solid #666;background:#333;color:#fff;font:700 13px 'Noto Sans Thai',system-ui,sans-serif;cursor:pointer}
.r9-ctl button[aria-pressed="true"]{background:#c4281c;border-color:#c4281c}
@media (max-height:520px){.r9-tk:not(.r9-maj){display:none}.r9-val{bottom:calc(100% + 4px)}.r9-bank{flex:1 1 0;min-height:66px;padding-top:2px}.r9-fd,.r9-marks{margin:6px 0}.r9-marks em{font-size:8px}.r9-ctl{padding:3px 6px}.r9-face{width:32px;height:32px}.r9-knob input{height:32px}.r9-knob{flex-direction:row;gap:6px}.r9-ctl button{min-height:34px}.r9-top{padding:3px 10px}.r9-top button{height:30px!important;min-height:0!important}}
`;
  // ---------- หน้าสตูดิโอ: เฟดเดอร์และสไลด์เสียงแบบเครื่องยุค 90 ----------
  const M = 'html.th-retro body #mixer#mixer#mixer ';
  const H = ['input[data-eq]', '#bals', '#balm', '#pvv', '#op-sfxvol', 'input[data-amt]', 'input[aria-label$=" volume"]', 'input[aria-label="stems master"]', 'input[aria-label="ความดัง Pad"]', '.dd-vol input', '.dd-eqi input']
    .map(q => 'html.th-retro body ' + q + '[type=range]');
  const each = x => H.map(q => q + x).join(',');
  const cap = 'linear-gradient(#45454a,#0d0d0e)';
  const studio = `
${M}.chs{background:#161617!important;border:1px solid #444!important;border-radius:6px!important}
${M}.chn{color:#ff6a3d!important;font-weight:800!important}
${M}.lcr{background:#0d0d0e!important}
${M}.lcr button:not(.on){background:#242427!important;color:#ccc!important}
${M}.lcr button.on{background:#c4281c!important;color:#fff!important}
${M}.fz{position:relative;justify-content:center;margin-bottom:6px!important}
${M}input.fd{-webkit-appearance:none!important;appearance:none!important;background:linear-gradient(#000,#000) center/5px 100% no-repeat!important;width:34px!important;position:relative;z-index:1}
${M}input.fd::-webkit-slider-runnable-track{background:transparent!important;box-shadow:none!important;border:0!important}
${M}input.fd::-webkit-slider-thumb{-webkit-appearance:none!important;appearance:none!important;width:28px!important;height:18px!important;margin:0!important;border:1px solid #000!important;border-radius:3px!important;background:linear-gradient(transparent 7px,#ff3b2f 7px,#ff3b2f 10px,transparent 10px),${cap}!important;box-shadow:0 2px 4px #000c!important}
.r9-sc{position:relative;width:20px;align-self:stretch;margin-right:-4px;flex:none}
.r9-sc em{position:absolute;right:0;transform:translateY(-50%);font:600 9px 'JetBrains Mono',monospace;font-style:normal;color:#bbb;white-space:nowrap}
.r9-st{position:relative;width:10px;align-self:stretch;margin-left:-6px;flex:none}
.r9-st u{position:absolute;left:0;width:8px;height:1px;background:#5c5c63}
.r9-st u.r9-zero{width:11px;background:#e8e8ea}
${M}.dbv{background:#000!important;color:#ff6a3d!important;border:1px solid #333!important}
${M}.ms button{background:#242427!important;color:#eee!important;border:1px solid #666!important;border-radius:14px!important}
${M}.ms button.on{background:#c4281c!important;border-color:#c4281c!important;color:#fff!important}
${M}#mxr{background:#242427!important;color:#eee!important;border:1px solid #666!important;border-radius:14px!important;min-height:34px!important}
${each('')}{-webkit-appearance:none!important;appearance:none!important;height:28px;background:linear-gradient(#000,#000) center/100% 5px no-repeat,repeating-linear-gradient(90deg,#77777e 0 1px,transparent 1px 12.45%) center/100% 16px no-repeat!important;border:0!important}
${each('::-webkit-slider-runnable-track')}{background:transparent!important;box-shadow:none!important;border:0!important}
${each('::-webkit-slider-thumb')}{-webkit-appearance:none!important;appearance:none!important;width:16px!important;height:26px!important;margin:0!important;border:1px solid #000!important;border-radius:3px!important;background:linear-gradient(90deg,transparent 6px,#ff3b2f 6px,#ff3b2f 9px,transparent 9px),${cap}!important;box-shadow:0 2px 4px #000c!important}
`;
  const style = doc.createElement('style');
  style.id = 'r9-style'; style.textContent = css + studio + consoleCss;
  doc.head.appendChild(style);

  if (g.MutationObserver) {
    let was = retroOn();
    new g.MutationObserver(() => { if (retroOn() !== was) { was = retroOn(); sync(); } })
      .observe(doc.documentElement, { attributes: true, attributeFilter: ['class'] });
  }
  // เด็คถูกสร้างภายหลังโดย app.js — แต่งเมื่อเจอ (ทำซ้ำได้ ไม่สร้างซ้อน)
  g.setInterval(() => { if (retroOn()) { doc.querySelectorAll('.dd-deck[data-deck]').forEach(dress); scales(); meter(); } }, 700);
})(typeof window !== 'undefined' ? window : globalThis);
