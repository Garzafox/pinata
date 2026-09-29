// PROTOTYPE — Nave Lewis, variant E ("Piñata"): its one material beyond the kit's mosaic (copied from A's ./a/paper,
// not imported): gridGlass, the kit's see-through glass with its panes on a straight grid (a curtain wall's, not brick
// rows), under its own cache key so the landmark effects' patchFx goes on top. E keeps the lean chimneys' look, so no
// corrugation shader on the roof and no perforated crowns: everything else is the plain mosaic.
import type * as THREE from 'three'
import { mosaicMaterial } from '../../../kit/mosaic'

/** wraps a material's onBeforeCompile with more edits, under a new cache key */
function extend(m: THREE.Material, key: string, edit: (s: THREE.WebGLProgramParametersWithUniforms) => void) {
  const base = m.onBeforeCompile
  m.onBeforeCompile = function (s, r) {
    base.call(this, s, r)
    edit(s)
  }
  m.customProgramCacheKey = () => key
  return m
}

export function gridGlass() {
  return extend(mosaicMaterial({ glass: true }), 'naveLewis-e-glass', (s) => {
    s.fragmentShader = s.fragmentShader.replace('vec4 mTile;', '#define MOSAIC_GRID\nvec4 mTile;')
  })
}
