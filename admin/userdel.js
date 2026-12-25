// หน้าผู้ดูแล · ผู้ใช้: ตาราง + ปุ่มลบทุกแถว + เลือกหลายบัญชีลบทีเดียว (ตัวลบจริงอยู่ใน admin.js ส่งเข้ามาเป็น delUser)
const low = s => String(s || '').toLowerCase();

export function bandsOf(uid, bands) {
  return (bands || []).filter(b => b.members && b.members[uid]).map(b => b.name || '—');
}
// '' = ลบได้ · ข้อความ = กันลบเพราะอะไร
export function protectReason(uid, em, { ownerEm, myUid, bands }) {
  if (ownerEm && low(em) === low(ownerEm)) return 'เจ้าของแอป';
  if (myUid && uid === myUid) return 'บัญชีที่ใช้อยู่';
  const own = (bands || []).filter(b => b.owner === uid);
  return own.length ? 'หัวหน้าวง ' + own.map(b => b.name || '—').join(', ') : '';
}
// rows: [{id, name, sus, lock, bands, mid, tail}] · mid/tail = <td> ที่ escape มาแล้ว
export function userTable(rows, state, esc) {
  const n = rows.filter(r => r.sus).length;
  const tab = (only, label) => `<button class="udf${!!state.only === !!only ? ' on' : ''}" data-only="${only}">${label}</button>`;
  return `<div class="udbar">${tab('', 'ทั้งหมด')}${tab('1', `ระงับ (ไม่ใช้งาน) (${n})`)}<button class="dng udbulk">ลบที่เลือก (<span class="udn">${state.sel.size}</span>)</button></div>
<p class="mut s">ไม่ใช้งานเกิน 30 วัน = ระงับอัตโนมัติ · ผู้ใช้เปิดแอปอีกครั้ง = กลับมาใช้งานเอง · เจ้าของแอปและหัวหน้าวงลบที่นี่ไม่ได้</p>
<table class="tb" id="sp81u"><tr><th><input type="checkbox" class="udall" aria-label="เลือกทั้งหมดที่เห็น"></th><th>อีเมล</th><th>แพ็กเกจ</th><th>เริ่ม</th><th>หมดอายุ</th><th></th><th>ใช้งานล่าสุด</th><th>สถานะ</th><th></th></tr>${rows.map(r => {
    const pick = r.lock ? `<span title="${esc(r.lock)}">🔒</span>` : `<input type="checkbox" data-pick="${esc(r.id)}" aria-label="เลือก ${esc(r.name)}"${state.sel.has(r.id) ? ' checked' : ''}>`;
    const del = r.lock ? `<span class="mut s">${esc(r.lock)}</span>` : `<button class="dng" data-del="${esc(r.id)}">ลบ</button>`;
    return `<tr data-sp="${r.sus ? 's' : 'a'}"${state.only && !r.sus ? ' hidden' : ''}><td>${pick}</td>${r.mid}${r.tail}<td>${del}</td></tr>`;
  }).join('')}</table>`;
}
export async function runDelete(ids, { state, rows, delUser, confirm, prompt, toast, repaint }) {
  if (state.busy) return;
  const list = ids.map(id => rows.find(r => r.id === id)).filter(r => r && !r.lock);
  if (!list.length) return toast('ยังไม่ได้เลือกบัญชีที่ลบได้');
  const lines = list.slice(0, 20).map(r => '• ' + r.name + (r.bands.length ? ` (อยู่ในวง ${r.bands.join(', ')})` : ''));
  if (list.length > 20) lines.push(`…และอีก ${list.length - 20} บัญชี`);
  if (!confirm(`ลบ ${list.length} บัญชีถาวร?\n${lines.join('\n')}\n\nแพ็กเกจ สลิป แชท และข้อมูลสำรองจะหายไป — กู้คืนไม่ได้`)) return;
  if (prompt(`พิมพ์ ลบ เพื่อยืนยันการลบ ${list.length} บัญชี`) !== 'ลบ') return toast('ยกเลิกการลบ');
  state.busy = true;
  let ok = 0; const fail = [];
  for (const r of list) {
    toast(`กำลังลบ ${ok + fail.length + 1}/${list.length}…`);
    try { await delUser(r.id); ok++; state.sel.delete(r.id); }
    catch (e) { fail.push(r.name + ': ' + (e.code || e.message)); }
  }
  state.busy = false;
  toast(fail.length ? `ลบแล้ว ${ok} · ไม่สำเร็จ ${fail.length} — ${fail[0]}` : `🗑 ลบแล้ว ${ok} บัญชี`);
  repaint();
}
export function wire(c, o) {
  const { state } = o;
  const picks = () => [...c.querySelectorAll('[data-pick]')];
  const count = () => { const e = c.querySelector('.udn'); if (e) e.textContent = state.sel.size; };
  const set = (box, on) => { box.checked = on; state.sel[on ? 'add' : 'delete'](box.dataset.pick); };
  // บัญชีที่ไม่อยู่ในตารางแล้วต้องหลุดจากที่เลือก
  for (const id of [...state.sel]) if (!o.rows.some(r => r.id === id && !r.lock)) state.sel.delete(id);
  count();
  picks().forEach(b => b.onchange = () => { set(b, b.checked); count(); });
  const all = c.querySelector('.udall');
  if (all) all.onchange = () => { picks().filter(b => !b.closest('tr').hidden).forEach(b => set(b, all.checked)); count(); };
  c.querySelectorAll('.udf').forEach(f => f.onclick = () => {
    state.only = !!f.dataset.only;
    c.querySelectorAll('.udf').forEach(x => x.classList.toggle('on', x === f));
    c.querySelectorAll('tr[data-sp]').forEach(r => r.hidden = state.only && r.dataset.sp !== 's');
    // แถวที่ถูกซ่อนต้องไม่ถูกลบตามไปด้วย
    picks().forEach(b => { if (b.closest('tr').hidden) set(b, false); });
    if (all) all.checked = false;
    count();
  });
  c.querySelectorAll('[data-del]').forEach(b => b.onclick = () => runDelete([b.dataset.del], o));
  const bulk = c.querySelector('.udbulk');
  if (bulk) bulk.onclick = () => runDelete([...state.sel], o);
}
