// 1.0.343: แทรกเพลงเลือกตำแหน่ง — แถบหลังกด ＋ และหน้าเลือกตำแหน่ง (app.js ส่งลิสต์และตัวบันทึกมาทาง bind)
(function (g) {
  'use strict';
  // at = ตำแหน่งในลิสต์ที่เอาเพลงนั้นออกแล้ว
  const without = (set, id) => Array.from(set).filter(x => x !== id);
  function place(set, id, at) {
    const a = without(set, id);
    a.splice(Math.max(0, Math.min(a.length, at | 0)), 0, id);
    return a;
  }
  // ตำแหน่ง "เพลงถัดไป" = ต่อจาก ref (เพลงที่กำลังเล่น) · ถ้าย้าย ref เอง ให้อยู่ที่เดิม
  function nextAt(set, id, ref) {
    if (id === ref) return Array.from(set).indexOf(id);
    return without(set, id).indexOf(ref) + 1;
  }

  let H = null, bar = null, ov = null, timer = 0;
  const API = { place, nextAt, bind(h) { H = h; }, added, next, pick };
  g.SSINS = API;
  const doc = g.document;
  if (!doc || !doc.head) return;

  const el = (tag, cls, text) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const btn = (cls, text, fn) => {
    const b = el('button', cls, text); b.type = 'button';
    b.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); fn(); });
    return b;
  };
  // กันการแตะแถบ/หน้าต่างไปโดนตัวปิดคลังหรือเมนูที่อยู่ข้างหลัง
  const shield = e => ['pointerdown', 'pointerup', 'touchstart', 'mousedown', 'click'].forEach(t => e.addEventListener(t, v => v.stopPropagation()));
  const hideBar = () => { clearTimeout(timer); if (bar) { bar.remove(); bar = null; } };
  const close = () => { if (ov) { ov.remove(); ov = null; } };

  async function move(id, at, msg) {
    const arr = place(H.set(), id, at);
    hideBar(); close();
    await H.apply(arr);
    H.toast(msg + ' “' + H.title(id) + '”');
  }
  function next(id) {
    if (!H || !H.set().includes(id)) return;
    move(id, nextAt(H.set(), id, H.ref()), '⏭ เป็นเพลงถัดไป:');
  }
  function pick(id) {
    if (!H || !H.set().includes(id)) return;
    hideBar(); close();
    ov = el('div', 'ins-ov'); shield(ov);
    const box = el('div', 'ins-box'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
    const head = el('div', 'ins-head');
    head.append(el('b', '', 'วาง “' + H.title(id) + '” ตรงไหน'), btn('ins-x', '✕', close));
    const list = el('div', 'ins-list'), rest = without(H.set(), id), ref = H.ref();
    const nx = id === ref ? -1 : nextAt(H.set(), id, ref);
    for (let i = 0; i <= rest.length; i++) {
      const isNext = i === nx && !!ref;
      list.append(btn('ins-gap' + (isNext ? ' ins-next' : ''), isNext ? '＋ วางตรงนี้ (เพลงถัดไป)' : '＋ วางตรงนี้',
        () => move(id, i, '✅ ย้ายเป็นเพลงที่ ' + (i + 1) + ':')));
      if (i < rest.length) list.append(el('div', 'ins-row' + (rest[i] === ref ? ' ins-now' : ''), (i + 1) + ' · ' + H.title(rest[i])));
    }
    box.append(head, list); ov.append(box);
    ov.addEventListener('click', e => { if (e.target === ov) close(); });
    doc.body.appendChild(ov);
    const mark = list.querySelector('.ins-next'); if (mark) mark.scrollIntoView({ block: 'center' });
  }
  // แถบหลังเพิ่มเพลง: ไม่แตะ = หายเอง เพลงอยู่ท้ายลิสต์ตามเดิม
  function added(id) {
    if (!H) return;
    const set = H.set();
    if (set.length < 2 || !set.includes(id)) return;
    hideBar();
    bar = el('div', 'ins-bar'); bar.setAttribute('role', 'status'); shield(bar);
    const row = el('div', 'ins-btns');
    row.append(btn('ins-go', '⏭ เป็นเพลงถัดไป', () => next(id)), btn('ins-pick', '↕ เลือกตำแหน่ง', () => pick(id)));
    bar.append(el('span', 'ins-t', 'เพิ่ม “' + H.title(id) + '” ท้ายลิสต์แล้ว'), row, btn('ins-bx', '✕', hideBar));
    doc.body.appendChild(bar);
    timer = setTimeout(hideBar, 7000);
  }

  const style = el('style');
  style.textContent = `
.ins-bar{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:100001;width:min(360px,calc(100vw - 32px));box-sizing:border-box;padding:16px 14px 14px;border-radius:16px;background:#1f2e1f;border:2px solid #30d158;box-shadow:0 0 0 100vmax #0006,0 12px 40px #000e;font:600 14px 'Noto Sans Thai',system-ui,sans-serif}
html body .ins-bar .ins-t{display:block;color:#d6f2d0;margin:0 30px 12px;text-align:center;line-height:1.5;overflow-wrap:anywhere}
html body .ins-bar button.ins-bx{position:absolute;top:6px;right:6px;flex:none;width:36px;min-height:36px;padding:0;border:0;background:transparent;color:#aaa;font-size:16px}
.ins-btns{display:flex;gap:8px}
html body .ins-bar button{flex:1;min-width:0;min-height:44px;border-radius:10px;border:1px solid #666;background:#2b2b33;color:#fff;font:700 14px 'Noto Sans Thai',system-ui,sans-serif;cursor:pointer}
html body .ins-bar button .ici{display:inline-flex!important;width:16px;height:16px;margin:0 6px 0 0;vertical-align:-3px}
html body .ins-bar button .ici svg{width:16px;height:16px}
html body .ins-bar button.ins-go{background:#f5a623;border-color:#f5a623;color:#1a0d00}
.ins-ov{position:fixed;inset:0;z-index:100002;background:#000b;display:flex;align-items:center;justify-content:center;padding:max(10px,env(safe-area-inset-top)) 10px max(10px,env(safe-area-inset-bottom))}
.ins-box{display:flex;flex-direction:column;width:100%;max-width:460px;max-height:100%;background:#17171b;border:1px solid #555;border-radius:14px;overflow:hidden;color:#eee;font-family:'Noto Sans Thai',system-ui,sans-serif}
.ins-head{display:flex;align-items:center;gap:8px;padding:8px 8px 8px 14px;border-bottom:1px solid #333}
.ins-head b{flex:1;min-width:0;color:#f5a623;font-size:15px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
html body .ins-head .ins-x{flex:none;width:44px;height:44px;border-radius:10px;border:1px solid #555;background:#2b2b33;color:#fff;font-size:16px;cursor:pointer}
.ins-list{overflow:auto;padding:8px 10px}
.ins-row{padding:10px 12px;border-radius:8px;background:#23232a;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ins-now{background:#0a2a78}
html body .ins-list .ins-gap{display:block;width:100%;min-height:40px;margin:4px 0;border-radius:20px;border:1px dashed #30d158;background:#16261a;color:#8ff0a8;font:600 13px 'Noto Sans Thai',system-ui,sans-serif;cursor:pointer}
html body .ins-list .ins-gap.ins-next{border-style:solid;background:#1f4a2a;color:#fff}
`;
  doc.head.appendChild(style);
})(typeof window !== 'undefined' ? window : globalThis);
