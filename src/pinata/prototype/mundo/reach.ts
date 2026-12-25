export function reachable(walkable: (x: number, z: number) => boolean, bounds: { x0: number; z0: number; x1: number; z1: number }, from: { x: number; z: number }, cell = 1) {
  const w = Math.ceil((bounds.x1 - bounds.x0) / cell)
  const h = Math.ceil((bounds.z1 - bounds.z0) / cell)
  const seen = new Uint8Array(w * h)
  const reached = new Uint8Array(w * h)
  const queue = new Int32Array(w * h)
  let end = 0
  const free = (k: number) => walkable(bounds.x0 + ((k % w) + 0.5) * cell, bounds.z0 + (Math.floor(k / w) + 0.5) * cell)
  const visit = (k: number, when: boolean) => {
    if (seen[k]) return
    seen[k] = 1
    if (!when && !free(k)) return
    reached[k] = 1
    queue[end++] = k
  }
  const fi = Math.floor((from.x - bounds.x0) / cell)
  const fj = Math.floor((from.z - bounds.z0) / cell)
  for (let r = 0; r < Math.max(w, h) && !end; r++)
    for (let j = fj - r; j <= fj + r && !end; j++)
      for (let i = fi - r; i <= fi + r && !end; i++) if (Math.max(Math.abs(i - fi), Math.abs(j - fj)) === r && i >= 0 && j >= 0 && i < w && j < h && free(j * w + i)) visit(j * w + i, true)
  for (let at = 0; at < end; at++) {
    const k = queue[at]!
    const i = k % w
    if (i > 0) visit(k - 1, false)
    if (i < w - 1) visit(k + 1, false)
    if (k >= w) visit(k - w, false)
    if (k < w * (h - 1)) visit(k + w, false)
  }
  return (x: number, z: number) => {
    const i = Math.floor((x - bounds.x0) / cell)
    const j = Math.floor((z - bounds.z0) / cell)
    return i >= 0 && j >= 0 && i < w && j < h && reached[j * w + i] === 1
  }
}
