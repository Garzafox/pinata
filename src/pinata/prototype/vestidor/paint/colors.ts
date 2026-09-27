// PROTOTYPE — the Vestidor's colours: each part's primary, secondary and accent as vec3 uniforms (sRGB, as the paint
// GLSL works in), and `withColors`, which makes a part's paint from its character's PaintSpec by swapping chosen GLSL
// colour literals for those uniforms.
import * as THREE from 'three'
import type { PaintSpec } from '../../humano/paint'
import type { Colors } from '../contract'

export interface ColorUniforms {
  uPrimary: { value: THREE.Vector3 }
  uSecondary: { value: THREE.Vector3 }
  uAccent: { value: THREE.Vector3 }
}

const srgb = (hex: string, out: THREE.Vector3) => out.set(parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255)

export function colorUniforms(c: Colors): ColorUniforms {
  return { uPrimary: { value: srgb(c[0], new THREE.Vector3()) }, uSecondary: { value: srgb(c[1], new THREE.Vector3()) }, uAccent: { value: srgb(c[2], new THREE.Vector3()) } }
}

export function setColors(u: ColorUniforms, c: Colors) {
  srgb(c[0], u.uPrimary.value)
  srgb(c[1], u.uSecondary.value)
  srgb(c[2], u.uAccent.value)
}

/** literals asked to be replaced that weren't in their spec (the checks read this) */
export const REPLACED = { misses: [] as string[] }

/**
 * `spec` with each GLSL literal in `swap` replaced by its uniform ('uPrimary', 'uSecondary', 'uAccent'), and those
 * uniforms declared and bound to `u`. A literal that isn't found is recorded in REPLACED.misses.
 */
export function withColors(name: string, spec: PaintSpec, swap: [string, keyof ColorUniforms][], u: ColorUniforms): PaintSpec {
  let paint = spec.paint
  for (const [lit, uni] of swap) {
    if (!paint.includes(lit)) REPLACED.misses.push(`${name}: ${lit}`)
    paint = paint.split(lit).join(uni)
  }
  return {
    ...spec,
    paint: `uniform vec3 uPrimary;\nuniform vec3 uSecondary;\nuniform vec3 uAccent;\n${paint}`,
    uniforms: { ...(spec.uniforms ?? {}), ...u },
  }
}
