// PROTOTYPE — the park's lamps (./lights.ts `path` and `edge`): within NEAR m of the camera, a slim dark-steel post with a
// matte white globe (a path lamp) or a short post with a warm cap (an edge marker), four InstancedMeshes refilled as the
// camera moves REFILL m; everywhere, a halo a light (one Points draw, a few px, into the fog; not drawn by day), so the
// paths sparkle from the sky. The globes and caps light with the cascade (each its `on`), flickering as they come on.
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { CIELO } from '../../cielo/uniforms'
import { gateByDay } from './bulbs'
import { COLOR, EDGE_H, LAMP_H, type ParkLight } from './noche'

const NEAR = 250
const REFILL = 20

/** a globe or cap: its emissive × its light's cascade, with a flicker while it comes on */
function glowMaterial(color: number) {
  const m = new THREE.MeshStandardMaterial({ color: '#f4f1ea', roughness: 0.9, emissive: color })
  m.userData.nocheSkip = true
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uNight = CIELO.uniforms.uNight
    shader.uniforms.uClock = CIELO.uniforms.uClock
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float aOn;\nvarying float vOn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOn = aOn;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uNight;\nuniform float uClock;\nvarying float vOn;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float lampG = smoothstep(vOn, vOn + 0.04, uNight);
        float lampF = lampG < 0.999 ? step(0.35, fract(sin(dot(vec2(vOn * 97.0, floor(uClock * 15.0)), vec2(12.9898, 78.233))) * 43758.5453)) : 1.0;
        totalEmissiveRadiance *= 1.6 * lampG * lampF;`,
      )
  }
  m.customProgramCacheKey = () => 'parque-night-glow'
  return m
}

const HALO_V = /* glsl */ `
uniform float uNight;
attribute float aOn;
varying vec3 vHalo;
varying float vLit;
#include <fog_pars_vertex>
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  vLit = smoothstep(aOn, aOn + 0.04, uNight);
  vHalo = color;
  gl_PointSize = mix(5.0, 2.0, smoothstep(50.0, 1500.0, -mvPosition.z)) * step(0.001, vLit);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`
const HALO_F = /* glsl */ `
varying vec3 vHalo;
varying float vLit;
#include <fog_pars_fragment>
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float a = exp(-4.0 * dot(q, q)) * vLit;
  gl_FragColor = vec4(vHalo * 1.5 * a, a);
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`

function buildLamps(lights: readonly ParkLight[]) {
  const path = lights.filter((l) => l.kind === 'path')
  const edge = lights.filter((l) => l.kind === 'edge')
  const steel = new THREE.MeshStandardMaterial({ color: '#2e2b29', roughness: 0.6, metalness: 0.2 })
  const sets = [
    { list: path, geo: new THREE.CylinderGeometry(0.06, 0.09, LAMP_H, 6).translate(0, LAMP_H / 2, 0), mat: steel },
    { list: path, geo: new THREE.SphereGeometry(0.28, 8, 6).translate(0, LAMP_H + 0.1, 0), mat: glowMaterial(COLOR.path) },
    { list: edge, geo: new THREE.CylinderGeometry(0.06, 0.07, EDGE_H, 6).translate(0, EDGE_H / 2, 0), mat: steel },
    { list: edge, geo: new THREE.SphereGeometry(0.1, 6, 4).translate(0, EDGE_H + 0.05, 0), mat: glowMaterial(COLOR.edge) },
  ].map((s) => {
    const cap = Math.max(1, s.list.length)
    const on = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1)
    s.geo.setAttribute('aOn', on)
    const mesh = new THREE.InstancedMesh(s.geo, s.mat, cap)
    mesh.count = 0
    mesh.frustumCulled = false
    mesh.castShadow = s.mat === steel
    mesh.raycast = () => {}
    return { ...s, mesh, on }
  })
  // the halos: every light, all night
  const all = [...path, ...edge]
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(all.flatMap((l) => [l.x, l.y + (l.kind === 'path' ? LAMP_H + 0.1 : EDGE_H + 0.05), l.z]), 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(all.flatMap((l) => new THREE.Color(l.color).toArray()), 3))
  g.setAttribute('aOn', new THREE.Float32BufferAttribute(all.map((l) => l.on), 1))
  g.computeBoundingSphere()
  const hm = new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog]), vertexShader: HALO_V, fragmentShader: HALO_F, vertexColors: true, fog: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
  hm.uniforms.uNight = CIELO.uniforms.uNight
  const halos = new THREE.Points(g, hm)
  halos.raycast = () => {}
  const group = new THREE.Group()
  group.userData.perf = 'night'
  group.add(halos, ...sets.map((s) => s.mesh))
  const m = new THREE.Matrix4()
  return {
    group,
    // the halos are size 0 by day: not drawn until the cascade is near (see gateByDay)
    gate: gateByDay(halos),
    refill(x: number, z: number) {
      for (const s of sets) {
        let k = 0
        for (const l of s.list) {
          if (Math.hypot(l.x - x, l.z - z) > NEAR) continue
          s.mesh.setMatrixAt(k, m.makeTranslation(l.x, l.y, l.z))
          s.on.setX(k, l.on)
          k++
        }
        s.mesh.count = k
        s.mesh.instanceMatrix.needsUpdate = true
        s.on.needsUpdate = true
      }
    },
    dispose() {
      for (const s of sets) (s.geo.dispose(), s.mat.dispose(), s.mesh.dispose())
      g.dispose()
      hm.dispose()
    },
  }
}

export function Lamps({ lights }: { lights: readonly ParkLight[] }) {
  const camera = useThree((st) => st.camera)
  const built = useMemo(() => buildLamps(lights), [lights])
  useEffect(() => () => built.dispose(), [built])
  const at = useRef(new THREE.Vector3(Infinity, 0, 0))
  useFrame(() => {
    built.gate()
    if (camera.position.distanceTo(at.current) < REFILL) return
    at.current.copy(camera.position)
    built.refill(camera.position.x, camera.position.z)
  })
  return <primitive object={built.group} />
}
