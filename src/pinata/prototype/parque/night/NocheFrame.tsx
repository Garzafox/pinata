// PROTOTYPE — keeps the park's night light (./material.ts) on whatever is drawn: before every draw of the scene it puts
// the patch on every standard, Lambert and Phong material it hasn't seen (a piñata that just arrived, a landmark that
// just loaded), so each is patched before its first compile and never drawn unlit or compiled twice; the trees' with
// the moon rim, and the rim pointed at the key light (the scene's shadow-casting directional light: the sun by day, the
// moon by night, as ../sun.tsx finds it). A layout effect, so the catcher is on before any precompile's passive effect.
import { useThree } from '@react-three/fiber'
import { useLayoutEffect } from 'react'
import { nocheCatcher } from './material'

export function NocheFrame() {
  const scene = useThree((st) => st.scene)
  useLayoutEffect(() => nocheCatcher(scene), [scene])
  return null
}
