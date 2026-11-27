// PROTOTYPE — what a dropped landmark version gives back: geometry and materials, and the textures the materials hold.
// three's Material.dispose() frees the program, never the maps: a near version's sign canvases, an interior's print atlases
// (2048×4096 and up) and the lattice's net stayed on the GPU with nothing left to draw them, and each rebuild made them
// again (the soak saw the GPU's textures go 399 → 3,292 MB in 45 min). Imports only `three`, so the Node gates that
// bundle ./edificios code can take it too.
import * as THREE from 'three'

/** the material's texture slots (map, emissiveMap, alphaMap, normalMap, roughnessMap, …: any own property that is one),
 *  then the material. A ShaderMaterial's uniforms are left alone: the built-in materials get the shared textures (the
 *  sun-shade map, the hole masks, the fx rig's tables, CIELO) through onBeforeCompile, into shader.uniforms and never onto
 *  the material, so none of them is reached here; a custom ShaderMaterial would carry the rig's uniforms by reference
 *  (./types.ts, ./fx/patch.ts), which aren't ours to dispose (none exists in the near or interior code). A texture shared
 *  by two materials, or cached by a variant (the Salón's net), is disposed once more than needed, which only costs a
 *  re-upload: three uploads a disposed texture again, from its image, the next time it's drawn */
export function disposeMaterial(m: THREE.Material) {
  for (const v of Object.values(m)) if ((v as THREE.Texture | null)?.isTexture) (v as THREE.Texture).dispose()
  m.dispose()
}

/** a built version's meshes: each geometry, and each distinct material once */
export function disposeMeshes(meshes: readonly { geometry: THREE.BufferGeometry; material: THREE.Material | THREE.Material[] }[]) {
  const done = new Set<THREE.Material>()
  for (const m of meshes) {
    m.geometry.dispose()
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
      if (done.has(mat)) continue
      done.add(mat)
      disposeMaterial(mat)
    }
  }
}
