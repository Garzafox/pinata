// PROTOTYPE — draws the buildings' painted shadows' map (./sunShade.ts: what it is and who reads it) and keeps SUN_SHADE
// up to date each frame: the key light (the scene's shadow-casting directional light, looked up once a second, as
// sun.tsx does), how strong its painted shadows are (as the ground's: gone under 2°, full by 12°, half by night), its
// real shadow patch as three is about to draw it, and the square the map covers. The map is redrawn only when the sun
// has turned a little, the square has stepped on, what the casters draw has changed (markSunShade in ./sunShade.ts: a
// landmark's level or site swapped, a version mounted, the globe's turn), or the WebGL context came back (./epoch.ts: the
// map was lost with it).
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { CIELO } from '../cielo/uniforms'
import { isPhone } from '../jardin/quality'
import { useGlEpoch } from './epoch'
import { SHADE_EMPTY, SUN_CASTERS, SUN_SHADE, takeSunShadeDirty } from './sunShade'

const DEG = Math.PI / 180
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
/** the square's side: this many times the camera's height, within these (m), in steps of STEP */
const SIDE_K = 4
const SIDE_MIN = 300
const SIDE_MAX = 1800
const STEP = 100
/** the tallest caster (m: the city's tallest tower is 180 m), and the lowest sun the depth range reaches it at */
const TOP = 200
const LOW_SUN = 8 * DEG
/** redrawn when the sun turns more than this (cos of ~0.15°) */
const TURN = Math.cos(0.15 * DEG)

export function BuildingShadows() {
  const gl = useThree((st) => st.gl)
  const scene = useThree((st) => st.scene)
  const camera = useThree((st) => st.camera)
  const size = useMemo(() => (isPhone() ? 1024 : 2048), [])
  const target = useMemo(() => {
    const depth = new THREE.DepthTexture(size, size, THREE.UnsignedShortType)
    depth.minFilter = THREE.NearestFilter
    depth.magFilter = THREE.NearestFilter
    return new THREE.WebGLRenderTarget(size, size, { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthTexture: depth, depthBuffer: true, generateMipmaps: false })
  }, [size])
  const cam = useMemo(() => {
    const c = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 100)
    c.layers.set(SUN_CASTERS)
    return c
  }, [])
  const casterMat = useMemo(() => new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }), [])
  useEffect(
    () => () => {
      target.depthTexture?.dispose()
      target.dispose()
      casterMat.dispose()
      SUN_SHADE.uShadeMap.value = SHADE_EMPTY
      SUN_SHADE.uShadeInfo.value.w = 0
      SUN_SHADE.uShadePaint.value = 0
    },
    [target, casterMat],
  )
  useEffect(() => {
    if (import.meta.env.DEV) Object.assign(window, { __sunShadeMap: { uniforms: SUN_SHADE, target, cam } })
  }, [target, cam])
  const st = useRef({
    light: null as THREE.DirectionalLight | null,
    looked: 1,
    key: new THREE.Vector3(),
    side: 0,
    centre: new THREE.Vector3(Infinity, 0, 0),
    want: new THREE.Vector3(),
    fwd: new THREE.Vector3(),
    x: new THREE.Vector3(),
    y: new THREE.Vector3(),
    bias: new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1),
  })

  // a lost context that came back: the target's contents (and its depth texture's) are gone, so the next frame draws it
  // afresh whatever the sun and the camera did (three has made the target again, the uniform still points at it)
  const epoch = useGlEpoch()
  const seen = useRef(epoch)
  useEffect(() => {
    if (epoch === seen.current) return
    seen.current = epoch
    st.current.side = 0
  }, [epoch])

  useFrame((_, dt) => {
    const s = st.current
    s.looked += dt
    if (s.looked > 1 || !s.light) {
      s.looked = 0
      s.light = null
      scene.traverse((o) => {
        if (!s.light && o instanceof THREE.DirectionalLight && o.castShadow) s.light = o
      })
    }
    const u = SUN_SHADE
    const l = s.light
    if (!l) {
      u.uShadePaint.value = 0
      return
    }
    // the key light, as three will draw it this frame (Cielo has moved it already), and its real shadow patch
    l.updateMatrixWorld()
    l.target.updateMatrixWorld()
    const key = u.uShadeKey.value.subVectors(l.position, l.target.position).normalize()
    const elev = Math.asin(THREE.MathUtils.clamp(key.y, -1, 1))
    // (dev: window.__sunShade = { off: true } turns them off, to compare)
    const off = import.meta.env.DEV && (window as { __sunShade?: { off?: boolean } }).__sunShade?.off === true
    const paint = off ? 0 : smooth(2 * DEG, 12 * DEG, elev) * (1 - 0.5 * CIELO.uniforms.uNight.value)
    u.uShadePaint.value = paint
    const real = gl.shadowMap.enabled && l.castShadow
    if (real) {
      l.shadow.updateMatrices(l)
      u.uShadeReal.value.copy(l.shadow.matrix)
      const c = l.shadow.camera
      u.uShadeRealInfo.value.set((c.right - c.left) / 2, 1)
    } else u.uShadeRealInfo.value.y = 0
    if (paint <= 0) return

    // the square: ~4× the camera's height across, its middle a little ahead toward where the camera looks
    const p = camera.position
    const side = THREE.MathUtils.clamp(Math.round((Math.max(p.y, 20) * SIDE_K) / STEP) * STEP, SIDE_MIN, SIDE_MAX)
    const fwd = camera.getWorldDirection(s.fwd)
    const flat = Math.hypot(fwd.x, fwd.z) || 1
    const ahead = Math.min(fwd.y < -0.02 ? (p.y / -fwd.y) * flat : Infinity, 0.3 * side)
    s.want.set(p.x + (fwd.x / flat) * ahead, 0, p.z + (fwd.z / flat) * ahead)
    const moved = s.centre.distanceTo(s.want) > side / 16
    const turned = s.key.dot(key) < TURN
    // (not on a timer: redrawing every 2 s whether or not a landmark had changed cost 27-55 calls and 70-127k triangles
    // each time, standing still; the landmarks say when they change what they draw, so a swap shows within a frame)
    const changed = takeSunShadeDirty()
    if (!(moved || turned || side !== s.side || changed)) return
    if (moved || side !== s.side) s.centre.copy(s.want)
    s.side = side
    s.key.copy(key)

    // the light's camera: along the key light, far enough back to take in the tallest caster at a low sun, its middle
    // snapped to its texels across the light (so a step on doesn't make the edges crawl)
    const texel = side / size
    const back = Math.min(TOP / Math.sin(Math.max(elev, LOW_SUN)), 1600) + 50
    const up = Math.abs(key.y) > 0.99 ? THREE.Object3D.DEFAULT_UP.clone().set(0, 0, -1) : THREE.Object3D.DEFAULT_UP
    s.x.crossVectors(up, key).normalize()
    s.y.crossVectors(key, s.x)
    const cx = Math.round(s.centre.dot(s.x) / texel) * texel
    const cy = Math.round(s.centre.dot(s.y) / texel) * texel
    const cz = s.centre.dot(key)
    const mid = new THREE.Vector3().addScaledVector(s.x, cx).addScaledVector(s.y, cy).addScaledVector(key, cz)
    cam.left = cam.bottom = -side / 2
    cam.right = cam.top = side / 2
    cam.near = 1
    cam.far = back + 80
    cam.position.copy(mid).addScaledVector(key, back)
    cam.up.copy(s.y)
    cam.lookAt(mid)
    cam.updateMatrixWorld()
    cam.updateProjectionMatrix()
    u.uShadeMat.value.multiplyMatrices(s.bias, cam.projectionMatrix).multiply(cam.matrixWorldInverse)
    // (on the ground, a texel stretches along the sun's way as it lowers)
    u.uShadeInfo.value.set(texel / Math.max(Math.sin(Math.max(elev, LOW_SUN)), 0.3), cam.far - cam.near, size, 1)

    // the buildings alone, depth only, both faces; three's own shadow pass left for the frame's real draw
    const was = { target: gl.getRenderTarget(), override: scene.overrideMaterial, auto: gl.shadowMap.autoUpdate, bg: scene.background }
    scene.overrideMaterial = casterMat
    scene.background = null
    gl.shadowMap.autoUpdate = false
    gl.setRenderTarget(target)
    gl.clear(true, true, false)
    gl.render(scene, cam)
    gl.setRenderTarget(was.target)
    gl.shadowMap.autoUpdate = was.auto
    scene.overrideMaterial = was.override
    scene.background = was.bg
    u.uShadeMap.value = target.depthTexture!
  })
  return null
}

