// SetSod Data 1.0.89 — 💎+ (two-stage split) helpers, pure functions so they can be tested in Node.
// Stage 1 (stems-ai-kim-worker.js) returns the song's VOCALS V. Stage 2 (the normal 💎 HQ worker) splits "song − V".
// Final lanes: vocals = V + whatever vocals stage 2 still finds in the rest; the other five come from stage 2 unchanged.
// So every sample still adds back to the song (nothing is invented or lost between the two stages).

/** rest = mix − V (new arrays; inputs untouched) */
export function remainder(mixL, mixR, vL, vR) {
  const n = mixL.length, a = new Float32Array(n), b = new Float32Array(n);
  for (let i = 0; i < n; i++) { a[i] = mixL[i] - vL[i]; b[i] = mixR[i] - vR[i]; }
  return [a, b];
}

/** energy of an [L,R] pair */
const energy = (L, R) => { let e = 0; for (let i = 0; i < L.length; i++) e += L[i] * L[i] + R[i] * R[i]; return e; };

/**
 * Sanity check of stage 1 before it is trusted. Returns '' when fine, else a short reason (the page then falls back to the plain 💎 split):
 *  - wrong length / non-finite samples (a broken or mismatched graph)
 *  - vocals louder than the whole song (a real vocal stem can never be: it means the graph returned something else)
 */
export function checkVocals(mixL, mixR, vL, vR) {
  if (!vL || !vR || vL.length !== mixL.length || vR.length !== mixL.length) return 'ความยาวไม่ตรง';
  for (let i = 0; i < vL.length; i += 5) if (!Number.isFinite(vL[i]) || !Number.isFinite(vR[i])) return 'ค่าเสียงผิดปกติ';
  const em = energy(mixL, mixR), ev = energy(vL, vR);
  if (em > 1e-6 && ev > em * 1.5) return 'เสียงร้องดังกว่าเพลงทั้งเพลง';
  return '';
}

/** vocals lane = V + stage-2 vocals residue (in place on the residue arrays; returns [L,R]) */
export function mergeVocals(vL, vR, resL, resR) {
  for (let i = 0; i < resL.length; i++) { resL[i] += vL[i]; resR[i] += vR[i]; }
  return [resL, resR];
}
