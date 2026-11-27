// How much of a full tree the follow camera sees when the camera comes close: 1 whole, down to 0 (hidden) once the
// camera is well inside the tree's bounds. The follow camera stops for buildings (viewBlock.ts) but not for trees, so
// it passes through crowns; from inside, the crown's paper filled the view for a few frames (a cream flash). The tree
// fades out instead, through the same per-instance `fade` a full/impostor swap uses (impostors.ts GLSL_FADE).

/** the camera this far (m) outside a tree's bounding sphere starts to see through the tree */
export const NEAR_START = 0.5
/** and this far inside it, the tree is gone */
export const NEAR_DEPTH = 1.5

/** the tree's share (0–1) with the camera `d` m from the sphere's centre, for a sphere of `radius` m */
export function nearShare(d: number, radius: number) {
  const out = d - radius
  if (out >= NEAR_START) return 1
  if (out <= -NEAR_DEPTH) return 0
  return (out + NEAR_DEPTH) / (NEAR_START + NEAR_DEPTH)
}

/**
 * A full tree's `fade` (GLSL_FADE: 1 whole, p in (0, 1) coming in p of the way, 2 + p going out) with the camera's
 * share applied: a tree coming in or whole shows no more than `near` of itself; one going out is left as it is (it is
 * leaving for its impostor, far from the camera).
 */
export function withNear(swap: number, near: number) {
  if (near >= 1 || swap > 1.5) return swap
  return Math.min(swap, near)
}
