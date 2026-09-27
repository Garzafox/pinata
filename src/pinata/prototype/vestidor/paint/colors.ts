// PROTOTYPE — the Vestidor's colours: each part's primary, secondary and accent as vec3 uniforms (sRGB, as the paint
// GLSL works in), and `withColors`, which makes a part's paint from its character's PaintSpec by swapping chosen GLSL
// colour literals for those uniforms.
import * as THREE from 'three'
import { type PaintSpec, plainMaterial } from '../../humano/paint'
import type { Colors } from '../contract'

export interface ColorUniforms {
  uPrimary: { value: THREE.Vector3 }
  uSecondary: { value: THREE.Vector3 }
  uAccent: { value: THREE.Vector3 }
  /** only a part with four colours uses it; else it follows the accent */
  uFourth: { value: THREE.Vector3 }
}

const srgb = (hex: string, out: THREE.Vector3) => out.set(parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255)

export function colorUniforms(c: Colors): ColorUniforms {
  return {
    uPrimary: { value: srgb(c[0], new THREE.Vector3()) },
    uSecondary: { value: srgb(c[1], new THREE.Vector3()) },
    uAccent: { value: srgb(c[2], new THREE.Vector3()) },
    uFourth: { value: srgb(c[3] ?? c[2], new THREE.Vector3()) },
  }
}

export function setColors(u: ColorUniforms, c: Colors) {
  srgb(c[0], u.uPrimary.value)
  srgb(c[1], u.uSecondary.value)
  srgb(c[2], u.uAccent.value)
  srgb(c[3] ?? c[2], u.uFourth.value)
}

/** literals asked to be replaced that weren't in their spec (the checks read this) */
export const REPLACED = { misses: [] as string[] }

/** every uniform a part really swapped in (its GLSL literal found and replaced, or a plain material tied to it with
 * `plainFrom`), one entry per swap, in call order — the checks compare this against PartDef.tints */
export const SWAPPED: { name: string; uniform: keyof ColorUniforms }[] = []

/**
 * `spec` with each GLSL literal in `swap` replaced by its uniform ('uPrimary', 'uSecondary', 'uAccent', 'uFourth'), and those
 * uniforms declared and bound to `u`. A literal that isn't found is recorded in REPLACED.misses; one that is found is
 * recorded in SWAPPED.
 */
export function withColors(name: string, spec: PaintSpec, swap: [string, keyof ColorUniforms][], u: ColorUniforms): PaintSpec {
  let paint = spec.paint
  for (const [lit, uni] of swap) {
    if (!paint.includes(lit)) REPLACED.misses.push(`${name}: ${lit}`)
    else SWAPPED.push({ name, uniform: uni })
    paint = paint.split(lit).join(uni)
  }
  return {
    ...spec,
    paint: `uniform vec3 uPrimary;\nuniform vec3 uSecondary;\nuniform vec3 uAccent;\nuniform vec3 uFourth;\n${paint}`,
    uniforms: { ...(spec.uniforms ?? {}), ...u },
  }
}

/** `spec` with GLSL snippets rewritten (a part moved from where its character had it); misses go to REPLACED.misses */
export function withEdits(name: string, spec: PaintSpec, edits: [string, string][]): PaintSpec {
  let paint = spec.paint
  for (const [from, to] of edits) {
    if (!paint.includes(from)) REPLACED.misses.push(`${name}: ${from}`)
    paint = paint.split(from).join(to)
  }
  return { ...spec, paint }
}

/**
 * A plain (untextured) material whose colour tracks `u[which]` directly, no GLSL swap needed (Dressed keeps it in
 * step every frame via its `colorFrom` tag). Recorded in SWAPPED like a GLSL swap, for the same tints check.
 */
export function plainFrom(name: string, u: ColorUniforms, which: keyof ColorUniforms, roughness: number): THREE.MeshStandardMaterial {
  const m = plainMaterial('#ffffff', roughness)
  const v = u[which].value
  m.userData.colorFrom = which
  m.color.setRGB(v.x, v.y, v.z, THREE.SRGBColorSpace)
  SWAPPED.push({ name, uniform: which })
  return m
}
