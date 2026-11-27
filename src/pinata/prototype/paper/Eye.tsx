// PROTOTYPE — shared by the piñata studies: the big layered cartoon eye (rim, white, iris, pupil, glint).
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { V3 } from './sdf'

export interface EyeSpec {
  p: V3
  /** outward surface normal */
  n: V3
  /** head up, for orienting the glint */
  up: V3
  /** head forward, for aiming the iris */
  fwd: V3
}

export interface EyeStyle {
  /** overall size (the socket grows with it) */
  scale: number
  /** the spheres' and rings' segment counts × this (default 1): a small eye far from the camera looks the same with
   * far fewer triangles. Only what doesn't shape the outline: seen head-on, a sphere's outline is its rows (its poles
   * are up and down), which stay; its columns and the rings' tube sections thin. The cerdo draws its eyes at 0.5. */
  detail?: number
  /** draw the eyeball, the iris, the pupil and the glint as their front halves only (default false): what's behind
   * them is inside the head (the eyeball's back, sunk in its socket) or inside the dome behind (the iris's, the
   * pupil's, the glint's), so for an eye seated in a socket it looks the same with half their triangles */
  front?: boolean
  /** draw the eye merged (default true; false = one mesh per part, as before): everything that doesn't move on its
   * own (rims, eyeball, glint, and the iris, pupil and lids unless a stage animates them through `irisRef` / `lidRef`)
   * built into one geometry with each part's colour and roughness per vertex, the unlit glint marked per vertex. An
   * eye nobody animates is 1 draw call instead of 6–8; an animated iris adds 1 (it moves as a group), animated lids
   * stay as they were. Eyes with spokes or a lid texture always draw per part. Looks the same either way. */
  merge?: boolean
  /** seat the eye on a raised mound */
  mound: boolean
  /** iris radius as a fraction of the eyeball's */
  iris: number
  /** 'pink': dark-red ring + pink inner ring · 'maroon': raised maroon rim with a thin light inner edge */
  rim: 'pink' | 'maroon'
  /** where the eyes look */
  gaze: 'camera' | 'forward'
  /** override the rim's [outer, inner] colours (defaults per rim kind) */
  rimColors?: [string, string]
  /** iris colour (default warm brown) */
  irisColor?: string
  /** outer rim tube radius (default: 0.014 'pink', 0.013 'maroon') and ring radius */
  rimTube?: number
  rimRadius?: number
  /** the 'pink' rim's inner ring tube radius (default 0.008; 0 = no inner ring, a single slim rim) */
  innerTube?: number
  /** how far the iris may slide toward the gaze (1 = default) */
  slide?: number
  /** bias the gaze toward the head's forward (pupils turn in toward the beak/snout from the front) */
  converge?: number
  /** an upper lid in this colour, covering `cover` of the iris's height; `tilt` (rad) slants its edge down toward the
   * head's front (the inner corner, for a frown: see Lid); `line`: a thin lash line of that colour along its edge,
   * `width` rad of the cap wide; `depth`: the cap's depth scale (default 0.9; smaller lies flatter on the eye);
   * `arch` (rad): tips the cap's axis back, away from the viewer, so its edge bows up in the middle and down at the
   * corners (with a lower lid arched the same way, an almond whose corners meet; default 0, a straight edge) */
  lid?: EyeLid
  /** a lower lid, the same from below (with the upper lid, an almond eye) */
  lowerLid?: EyeLid
  /** the pupil's radius as a fraction of the iris's (default 0.5) */
  pupil?: number
  /** how far the pupil stands in front of the iris's centre (default 0.009: at a small `pupil` it sinks inside the
   * domed iris and doesn't show; ~0.015 keeps a small pupil whole) and its height over its width (default 1: round;
   * above 1, a slightly vertical cat's pupil) */
  pupilLift?: number
  pupilAspect?: number
  /** the glint's centre, as fractions of the iris radius (default [0.32, 0.36]: upper right) */
  glint?: [number, number]
  /** the eyeball's colour round the iris (default white; a big cat's eye shows no white: a darker iris colour) */
  ball?: string
  /** painted radial lines (opt-in, the cíclope's alebrije eye): on the iris round the pupil, and on the eyeball round
   * the iris, each lying on its dome */
  spokes?: { iris?: EyeSpokes; ball?: EyeSpokes }
}

/** `count` thin radial lines of `color`, `width` wide (eye units), from `from` to `to` of the dome's radius */
export interface EyeSpokes {
  color: string
  count: number
  width: number
  from: number
  to: number
}

export interface EyeLid {
  color: string
  /** a texture over the cap (opt-in, the cíclope's tiled paper lids; its colour tints it): unset, a plain cap */
  map?: THREE.Texture
  cover: number
  tilt?: number
  line?: { color: string; width: number }
  depth?: number
  arch?: number
}

export const EYEBALL = 0.058

/** A lid's pose group (inside its tilt, outside its arch; identity unless a caller moves it), handed to `Eye`'s
 * optional `lidRef` so a stage can animate the lids per frame without re-rendering: rotation.x > 0 closes the lid
 * further over the eye (both lids), rotation.z slants it further (× `inner`, as `tilt`). */
export type LidRef = (which: 'upper' | 'lower', g: THREE.Group | null, inner: number) => void

/** The iris's group (its position is the gaze), handed to `Eye`'s optional `irisRef` so a stage can move it per frame:
 * position.x / y slide it across the eyeball from the rest gaze (which is its position when handed over). */
export type IrisRef = (g: THREE.Group | null) => void

/** a segment count `n` at `detail` (see EyeStyle), never under `min` */
const seg = (n: number, detail = 1, min = 4) => Math.max(min, Math.round(n * detail))

/** `cam` is the camera position in the same space as the eye spec. */
export function Eye({ e, cam, style, lidRef, irisRef }: { e: EyeSpec; cam: THREE.Vector3; style: EyeStyle; lidRef?: LidRef; irisRef?: IrisRef }) {
  const { quaternion, iris, inner } = useMemo(() => {
    const z = new THREE.Vector3(...e.n)
    const up = new THREE.Vector3(...e.up)
    const x = new THREE.Vector3().crossVectors(up, z).normalize()
    const y = new THREE.Vector3().crossVectors(z, x)
    const quaternion = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z))
    const target = style.gaze === 'camera' ? cam.clone().sub(new THREE.Vector3(...e.p)).normalize() : new THREE.Vector3(...e.fwd)
    if (style.converge) target.addScaledVector(new THREE.Vector3(...e.fwd), style.converge).normalize()
    // iris slides across the eyeball toward where it's looking
    const slide = EYEBALL * (1 - style.iris) * 0.9 * (style.slide ?? 1)
    const iris: [number, number] = [target.dot(x) * slide, target.dot(y) * slide]
    // which way the eye's x runs relative to the head's front (the eyes' frames mirror each other)
    const inner = x.dot(new THREE.Vector3(...e.fwd)) >= 0 ? 1 : -1
    return { quaternion, iris, inner }
  }, [e, cam, style])
  const ir = EYEBALL * style.iris
  if (style.merge !== false && !style.spokes && !style.lid?.map && !style.lowerLid?.map)
    return <MergedEye p={e.p} quaternion={quaternion} style={style} iris={iris} inner={inner} lidRef={lidRef} irisRef={irisRef} />
  return (
    <group position={e.p} quaternion={quaternion} scale={style.scale}>
      {style.rim === 'pink' ? (
        <>
          <mesh position-z={0.014}>
            <torusGeometry args={[style.rimRadius ?? 0.07, style.rimTube ?? 0.014, seg(12, style.detail), seg(40, style.detail, 28)]} />
            <meshStandardMaterial color={style.rimColors?.[0] ?? '#b3262f'} roughness={0.8} />
          </mesh>
          {(style.innerTube ?? 0.008) > 0 && (
            <mesh position-z={0.02}>
              <torusGeometry args={[0.057, style.innerTube ?? 0.008, seg(10, style.detail), seg(40, style.detail, 28)]} />
              <meshStandardMaterial color={style.rimColors?.[1] ?? '#f3a6b0'} roughness={0.8} />
            </mesh>
          )}
        </>
      ) : (
        <>
          <mesh position-z={0.016} scale={[1, 1, 1.3]}>
            <torusGeometry args={[style.rimRadius ?? 0.068, style.rimTube ?? 0.013, seg(12, style.detail), seg(40, style.detail, 28)]} />
            <meshStandardMaterial color={style.rimColors?.[0] ?? '#6e1420'} roughness={0.75} />
          </mesh>
          <mesh position-z={0.024}>
            <torusGeometry args={[0.0585, 0.0035, seg(8, style.detail), seg(40, style.detail, 28)]} />
            <meshStandardMaterial color={style.rimColors?.[1] ?? '#f2d2cf'} roughness={0.8} />
          </mesh>
        </>
      )}
      <mesh scale={[1, 1, 0.5]}>
        <Dome r={EYEBALL} columns={seg(32, style.detail, 12)} rows={16} front={style.front} />
        <meshStandardMaterial color={style.ball ?? '#ffffff'} roughness={0.5} />
      </mesh>
      {style.spokes?.ball && <Spokes s={style.spokes.ball} radius={EYEBALL} depth={0.5} lift={0.0006} z={0} />}
      <group position={[iris[0], iris[1], 0.024]} ref={irisRef}>
        {style.spokes?.iris && <Spokes s={style.spokes.iris} radius={ir} depth={0.35} lift={0.0005} z={0} />}
        <mesh scale={[1, 1, 0.35]}>
          <Dome r={ir} columns={seg(32, style.detail, 12)} rows={16} front={style.front} />
          <meshStandardMaterial color={style.irisColor ?? '#5b2410'} roughness={0.45} />
        </mesh>
        <mesh position-z={style.pupilLift ?? 0.009} scale={[1, style.pupilAspect ?? 1, 0.35]}>
          <Dome r={ir * (style.pupil ?? 0.5)} columns={seg(24, style.detail, 10)} rows={12} front={style.front} />
          <meshStandardMaterial color="#0c0605" roughness={0.4} />
        </mesh>
        <mesh position={[ir * (style.glint?.[0] ?? 0.32), ir * (style.glint?.[1] ?? 0.36), 0.017]}>
          <Dome r={ir * 0.2} columns={seg(12, style.detail, 6)} rows={8} front={style.front} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
      </group>
      {style.lid && <Lid ir={ir} irisY={iris[1]} lid={style.lid} inner={inner} lidRef={lidRef} detail={style.detail} />}
      {style.lowerLid && <Lid ir={ir} irisY={-iris[1]} lid={style.lowerLid} inner={inner} lower lidRef={lidRef} detail={style.detail} />}
    </group>
  )
}

/** Radial lines lying on a dome (a sphere of `radius` squashed to `depth` along z, centred at `z`), a hair above it. */
function Spokes({ s, radius, depth, lift, z }: { s: EyeSpokes; radius: number; depth: number; lift: number; z: number }) {
  const geo = useMemo(() => {
    const pos: number[] = []
    const steps = 6
    const at = (r: number, a: number, side: number): [number, number, number] => {
      const w = (s.width / 2) * side
      const x = Math.cos(a) * r - Math.sin(a) * w
      const y = Math.sin(a) * r + Math.cos(a) * w
      const rr = Math.min(radius * 0.999, Math.hypot(x, y))
      return [x, y, z + depth * Math.sqrt(radius * radius - rr * rr) + lift]
    }
    for (let i = 0; i < s.count; i++) {
      const a = ((i + 0.5) / s.count) * Math.PI * 2
      for (let k = 0; k < steps; k++) {
        const r0 = radius * (s.from + ((s.to - s.from) * k) / steps)
        const r1 = radius * (s.from + ((s.to - s.from) * (k + 1)) / steps)
        pos.push(...at(r0, a, -1), ...at(r0, a, 1), ...at(r1, a, 1), ...at(r0, a, -1), ...at(r1, a, 1), ...at(r1, a, -1))
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    return g
  }, [s, radius, depth, lift, z])
  return (
    <mesh geometry={geo}>
      <meshBasicMaterial color={s.color} side={THREE.DoubleSide} />
    </mesh>
  )
}

/** A sphere of `columns` × `rows` (its poles up and down), or with `front` only its half facing +z (half the
 * columns, swept over z > 0): the eye's domes, of which only the front ever shows. */
function Dome({ r, columns, rows, front = false }: { r: number; columns: number; rows: number; front?: boolean }) {
  return front ? <sphereGeometry args={[r, Math.max(3, Math.round(columns / 2)), rows, 0, Math.PI]} /> : <sphereGeometry args={[r, columns, rows]} />
}

/** A cap over the top of the eyeball, its lower edge across the top of the iris (`lower`: over the bottom, its upper
 * edge across the iris's bottom), turned by `tilt` about the eye's axis so its edge slants down toward the head's
 * front (`inner`: +1 when the eye's x runs forward, −1 when it runs back). */
function Lid({
  ir,
  irisY,
  lid,
  inner,
  lower = false,
  lidRef,
  detail,
}: {
  ir: number
  irisY: number
  lid: EyeLid
  inner: number
  lower?: boolean
  lidRef?: LidRef
  detail?: number
}) {
  const r = EYEBALL * 1.04
  const edge = Math.min(r * 0.95, irisY + ir * (1 - 2 * lid.cover))
  const theta = Math.acos(edge / r)
  // the cap's axis leans toward the front for the upper lid (its edge dips there), away for the lower one
  const turn = -(lid.tilt ?? 0) * inner
  const depth = lid.depth ?? 0.9
  return (
    <group scale={[1, 1, depth]} rotation-z={lower ? Math.PI + turn : turn}>
      <group ref={lidRef && ((g: THREE.Group | null) => lidRef(lower ? 'lower' : 'upper', g, inner))}>
        <group rotation-x={-(lid.arch ?? 0)}>
          <mesh>
            <sphereGeometry args={[r, seg(32, detail, 28), seg(10, detail), 0, Math.PI * 2, 0, theta]} />
            <meshStandardMaterial color={lid.color} roughness={0.9} {...(lid.map ? { map: lid.map } : {})} />
          </mesh>
          {/* the lash line: a band just below the lid's edge, a hair under the lid so the lid covers all but that band */}
          {lid.line && (
            <mesh scale={0.992}>
              <sphereGeometry args={[r, seg(32, detail, 28), 4, 0, Math.PI * 2, theta - 0.05, lid.line.width + 0.05]} />
              <meshStandardMaterial color={lid.line.color} roughness={0.9} />
            </mesh>
          )}
        </group>
      </group>
    </group>
  )
}

/** a geometry with every vertex coloured `color` (linear, for vertexColors) and given `roughness`, moved by `m`; `unlit`
 * marks the glint (see mergedMaterial: mergeGeometries wants every part to carry the same attributes) */
function tinted(g: THREE.BufferGeometry, color: string, roughness: number, m: THREE.Matrix4, unlit = 0) {
  const c = new THREE.Color(color)
  const n = g.attributes.position!.count
  const col = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.setAttribute('rough', new THREE.BufferAttribute(new Float32Array(n).fill(roughness), 1))
  g.setAttribute('unlit', new THREE.BufferAttribute(new Float32Array(n).fill(unlit), 1))
  return g.applyMatrix4(m)
}
const at = (x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz))
const domeGeo = (r: number, columns: number, rows: number, front = false) =>
  front ? new THREE.SphereGeometry(r, Math.max(3, Math.round(columns / 2)), rows, 0, Math.PI) : new THREE.SphereGeometry(r, columns, rows)

/** The merged eye's material: vertex colours, and each vertex's own roughness (attribute `rough`), so the merged parts
 * shine as they did with a material each. One per eye (the scene has a handful). The glint's vertices (`unlit` 1) end
 * up white whatever the light, as a MeshBasicMaterial's would: set after opaque_fragment, which is after the park's
 * night light (it goes in at lights_fragment_end) and before tone mapping, colour space and fog. Its `uGlint` (kept
 * on `userData.glint`, 1 = white) fades it back into the iris colour for a far eye, one draw call all the same. */
function mergedMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true })
  const glint = { value: 1 }
  m.userData.glint = glint
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uGlint = glint
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float rough;\nattribute float unlit;\nvarying float vRough;\nvarying float vUnlit;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRough = rough;\nvUnlit = unlit;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vRough;\nvarying float vUnlit;\nuniform float uGlint;')
      // (the roughness chunk is an include, expanded after this hook: replace the include itself)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRough;')
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n  if (vUnlit > 0.5) gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.0), uGlint);')
  }
  m.customProgramCacheKey = () => 'pinata-merged-eye'
  return m
}

/** The same eye as the per-part path draws, merged (see EyeStyle.merge). */
function MergedEye({
  p,
  quaternion,
  style,
  iris,
  inner,
  lidRef,
  irisRef,
}: {
  p: V3
  quaternion: THREE.Quaternion
  style: EyeStyle
  iris: [number, number]
  inner: number
  lidRef?: LidRef
  irisRef?: IrisRef
}) {
  const movingIris = !!irisRef
  const movingLids = !!lidRef
  const built = useMemo(() => {
    const d = style.detail
    const ir = EYEBALL * style.iris
    const [ix, iy] = iris
    const fixed: THREE.BufferGeometry[] = []
    if (style.rim === 'pink') {
      fixed.push(tinted(new THREE.TorusGeometry(style.rimRadius ?? 0.07, style.rimTube ?? 0.014, seg(12, d), seg(40, d, 28)), style.rimColors?.[0] ?? '#b3262f', 0.8, at(0, 0, 0.014)))
      if ((style.innerTube ?? 0.008) > 0)
        fixed.push(tinted(new THREE.TorusGeometry(0.057, style.innerTube ?? 0.008, seg(10, d), seg(40, d, 28)), style.rimColors?.[1] ?? '#f3a6b0', 0.8, at(0, 0, 0.02)))
    } else {
      fixed.push(tinted(new THREE.TorusGeometry(style.rimRadius ?? 0.068, style.rimTube ?? 0.013, seg(12, d), seg(40, d, 28)), style.rimColors?.[0] ?? '#6e1420', 0.75, at(0, 0, 0.016, 1, 1, 1.3)))
      fixed.push(tinted(new THREE.TorusGeometry(0.0585, 0.0035, seg(8, d), seg(40, d, 28)), style.rimColors?.[1] ?? '#f2d2cf', 0.8, at(0, 0, 0.024)))
    }
    fixed.push(tinted(domeGeo(EYEBALL, seg(32, d, 12), 16, style.front), style.ball ?? '#ffffff', 0.5, at(0, 0, 0, 1, 1, 0.5)))
    // the iris, pupil and glint (in the iris group's own space: a moving iris is its own mesh, a still one joins the
    // rest). The glint is unlit; fully faded (see mergedMaterial) it is the iris's own colour
    const irisParts = [
      tinted(domeGeo(ir, seg(32, d, 12), 16, style.front), style.irisColor ?? '#5b2410', 0.45, at(0, 0, 0, 1, 1, 0.35)),
      tinted(domeGeo(ir * (style.pupil ?? 0.5), seg(24, d, 10), 12, style.front), '#0c0605', 0.4, at(0, 0, style.pupilLift ?? 0.009, 1, style.pupilAspect ?? 1, 0.35)),
      tinted(
        domeGeo(ir * 0.2, seg(12, d, 6), 8, style.front),
        style.irisColor ?? '#5b2410',
        0.45,
        at(ir * (style.glint?.[0] ?? 0.32), ir * (style.glint?.[1] ?? 0.36), 0.017),
        1,
      ),
    ]
    const irisAt = at(ix, iy, 0.024)
    if (!movingIris) fixed.push(...irisParts.map((g) => g.applyMatrix4(irisAt)))
    if (!movingLids)
      for (const [lid, lower] of [
        [style.lid, false],
        [style.lowerLid, true],
      ] as const) {
        if (!lid) continue
        // as Lid: the cap's edge across the iris, turned by `tilt`, arched back by `arch`, flattened by `depth`
        const r = EYEBALL * 1.04
        const edge = Math.min(r * 0.95, (lower ? -iy : iy) + ir * (1 - 2 * lid.cover))
        const theta = Math.acos(edge / r)
        const turn = -(lid.tilt ?? 0) * inner
        const m = new THREE.Matrix4()
          .makeScale(1, 1, lid.depth ?? 0.9)
          .multiply(new THREE.Matrix4().makeRotationZ(lower ? Math.PI + turn : turn))
          .multiply(new THREE.Matrix4().makeRotationX(-(lid.arch ?? 0)))
        fixed.push(tinted(new THREE.SphereGeometry(r, seg(32, d, 28), seg(10, d), 0, Math.PI * 2, 0, theta), lid.color, 0.9, m))
        if (lid.line)
          fixed.push(tinted(new THREE.SphereGeometry(r * 0.992, seg(32, d, 28), 4, 0, Math.PI * 2, theta - 0.05, lid.line.width + 0.05), lid.line.color, 0.9, m))
      }
    const lit = mergeGeometries(fixed)!
    const irisLit = movingIris ? mergeGeometries(irisParts)! : null
    fixed.forEach((g) => g.dispose())
    irisParts.forEach((g) => g.dispose())
    return { lit, irisLit, material: mergedMaterial(), ir }
  }, [style, iris, inner, movingIris, movingLids])
  useEffect(
    () => () => {
      built.lit.dispose()
      built.irisLit?.dispose()
      built.material.dispose()
    },
    [built],
  )
  return (
    <group position={p} quaternion={quaternion} scale={style.scale}>
      <mesh geometry={built.lit} material={built.material} />
      {movingIris && (
        <group position={[iris[0], iris[1], 0.024]} ref={irisRef}>
          <mesh geometry={built.irisLit!} material={built.material} />
        </group>
      )}
      {movingLids && style.lid && <Lid ir={built.ir} irisY={iris[1]} lid={style.lid} inner={inner} lidRef={lidRef} detail={style.detail} />}
      {movingLids && style.lowerLid && <Lid ir={built.ir} irisY={-iris[1]} lid={style.lowerLid} inner={inner} lower lidRef={lidRef} detail={style.detail} />}
    </group>
  )
}
