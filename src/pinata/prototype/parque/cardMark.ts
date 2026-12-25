export interface Insets {
  top: number
  right: number
  bottom: number
  left: number
}

export function markInsets(width: number, height: number, coarse: boolean): Insets {
  if (!coarse) return { top: 70, right: 40, bottom: 170, left: 40 }
  if (width > height) return { top: 45, right: 182, bottom: 305, left: 125 }
  return { top: 150, right: 82, bottom: 510, left: 40 }
}

/** `view` is in the camera's frame (-z ahead); null if the point is on the screen */
export function edgeMark(view: { x: number; y: number; z: number }, tanHalfFov: number, width: number, height: number, insets: Insets) {
  const ahead = view.z < 0
  if (ahead && Math.abs(view.x) <= -view.z * tanHalfFov * (width / height) && Math.abs(view.y) <= -view.z * tanHalfFov) return null
  const dx = view.x
  const dy = ahead ? -view.y : Math.max(view.z, -view.y)
  const cx = (insets.left + width - insets.right) / 2
  const cy = (insets.top + height - insets.bottom) / 2
  const k = Math.min(dx ? (dx > 0 ? width - insets.right - cx : insets.left - cx) / dx : Infinity, dy ? (dy > 0 ? height - insets.bottom - cy : insets.top - cy) / dy : Infinity)
  const t = Number.isFinite(k) ? k : 0
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
  return { x: clamp(cx + dx * t, insets.left, width - insets.right), y: clamp(cy + dy * t, insets.top, height - insets.bottom), angle: Math.atan2(dy, dx) }
}
