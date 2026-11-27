// PROTOTYPE — the game-wide sky, with a `follow` point for the shadow patch and a `shadows` switch, plus `time` (hours,
// or a DayClock from ./clock that animates it) and the night `look`. Draws the gradient dome, a paper moon and a light
// star field, sets the background, the fog, the ambient and hemisphere light and the one shadow-casting key light (the
// sun by day, the moon by night; its shadow patch follows `follow`), and writes the shared uniforms (./uniforms CIELO)
// every frame, so any material referencing them darkens with the world.
// The state comes from the pure function in ./sky.ts. No allocation per frame.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { DayClock } from './clock'
import { MOON_R, domeGeometry, domeMaterial, moonGeometry, moonMaterial, starGeometry, starMaterial } from './dome'
import { newSkyState, skyAt } from './sky'
import { stepTo } from './step'
import { CIELO, type NightLook } from './uniforms'

/** true while the sky's clock moves the sun by itself (a running DayClock or a dusk/dawn tween); the park's frame pacer reads it */
export const skyClock = { live: false }

/** the shadow map's resolution when the caller names none: 2048, or ?shadow=<px> (1024, 1536, 2048 or 4096). Phones draw the
 *  desktop's 2048² map, ~33.5 MB with its unused colour target; 1536 saves 14–25 MB, but thin casters (lamp posts, rails) may
 *  crawl at dusk, so it stays opt-in until the phone shots are approved */
const SHADOW_SIZES = [1024, 1536, 2048, 4096]
function shadowMapFromUrl() {
  if (typeof location === 'undefined') return 2048
  const px = Number(new URLSearchParams(location.search).get('shadow'))
  return SHADOW_SIZES.includes(px) ? px : 2048
}

export interface CieloProps {
  /** the shadow patch goes with this (the gardener, or a fixed point) */
  follow: { pos: THREE.Vector3 }
  shadows?: boolean
  /** hours 0–24, or a DayClock (animated transitions) */
  time?: number | DayClock
  look?: NightLook
  /** the half-size of the shadow patch round `follow`, metres (the park's 30 by default): a stage can widen it to take in a
   *  whole landmark */
  shadowSize?: number
  /** the shadow map's resolution (2048 by default, or ?shadow=; a wide patch wants 4096 to stay sharp) */
  shadowMapSize?: number
  /** the fog's near and far, metres (the park's by default) */
  fogNear?: number
  fogFar?: number
}

/** where the key light stands (./step: it follows the sun in steps, so the shadow map isn't redrawn for every sliver) and
 *  what the last frame saw, to tell a drift from a change that must show at once */
function newLit() {
  return { applied: new THREE.Vector3(), clock: null as DayClock | null, jumps: 0, animating: false, sun: true }
}

export function Cielo({ follow, shadows = true, time = 12, look = 'photo', shadowSize = 30, shadowMapSize = shadowMapFromUrl(), fogNear = 160, fogFar = 1300 }: CieloProps) {
  const scene = useThree((st) => st.scene)
  const camera = useThree((st) => st.camera)
  const gl = useThree((st) => st.gl)
  const key = useRef<THREE.DirectionalLight>(null)
  const amb = useRef<THREE.AmbientLight>(null)
  const hemi = useRef<THREE.HemisphereLight>(null)
  const props = useMemo(() => {
    const dome = new THREE.Mesh(domeGeometry(), domeMaterial())
    const stars = new THREE.Points(starGeometry(), starMaterial())
    const moon = new THREE.Mesh(moonGeometry(), moonMaterial())
    for (const [o, order] of [[dome, -1000], [stars, -999], [moon, -998]] as const) {
      o.renderOrder = order
      o.frustumCulled = false
      o.raycast = () => {}
      o.userData.perf = 'horizon'
    }
    return { dome, stars, moon, background: new THREE.Color(), fog: new THREE.Fog(0xffffff, fogNear, fogFar), state: newSkyState(), lit: newLit() }
  }, [])
  useEffect(() => {
    props.fog.near = fogNear
    props.fog.far = fogFar
  }, [props, fogNear, fogFar])
  useEffect(() => {
    const prevBg = scene.background
    const prevFog = scene.fog
    scene.background = props.background
    scene.fog = props.fog
    return () => {
      scene.background = prevBg
      scene.fog = prevFog
    }
  }, [scene, props])
  useEffect(
    () => () => {
      for (const o of [props.dome, props.stars, props.moon]) {
        o.geometry.dispose()
        const m = o.material as THREE.Material & { map?: THREE.Texture | null }
        m.map?.dispose()
        m.dispose()
      }
    },
    [props],
  )
  const target = look === 'storybook' ? 1 : 0
  // three only rebuilds the shadow camera's projection when it first makes the map: follow a changed patch size
  useEffect(() => {
    const l = key.current
    if (!l) return
    l.shadow.camera.updateProjectionMatrix()
    if (l.shadow.map && l.shadow.map.width !== shadowMapSize) {
      l.shadow.map.dispose()
      l.shadow.map = null
    }
  }, [shadowSize, shadowMapSize])

  useFrame((_, dt) => {
    const u = CIELO.uniforms
    u.uClock.value += dt
    // the night look eases over ~0.6 s when toggled
    u.uLook.value += (target - u.uLook.value) * Math.min(1, dt * 5)
    if (Math.abs(target - u.uLook.value) < 1e-3) u.uLook.value = target
    let hours: number
    if (time instanceof DayClock) {
      time.update(dt)
      hours = time.hours
    } else hours = time
    skyClock.live = time instanceof DayClock && (time.rate > 0 || time.animating)
    const s = skyAt(hours, u.uLook.value, props.state)
    u.uNight.value = s.night
    u.uShade.value.copy(s.shade)

    props.background.copy(s.background)
    props.fog.color.copy(s.fog)
    const dm = props.dome.material as THREE.ShaderMaterial
    dm.uniforms.uZenith!.value.copy(s.zenith)
    dm.uniforms.uHorizon!.value.copy(s.horizon)
    dm.uniforms.uGlow!.value.copy(s.glow)
    dm.uniforms.uSunDir!.value.copy(s.sunDir)
    props.dome.position.copy(camera.position)
    props.stars.position.copy(camera.position)
    const sm = props.stars.material as THREE.ShaderMaterial
    sm.uniforms.uAlpha!.value = s.stars
    sm.uniforms.uPx!.value = gl.getPixelRatio()
    props.stars.visible = s.stars > 0.01
    // the paper moon: bigger and softer in the storybook
    const mm = props.moon.material as THREE.MeshBasicMaterial
    mm.opacity = s.moon
    props.moon.visible = s.moon > 0.01
    const size = MOON_R * (0.028 + 0.02 * u.uLook.value)
    props.moon.position.copy(camera.position).addScaledVector(s.moonDir, MOON_R)
    props.moon.scale.setScalar(size)
    props.moon.quaternion.copy(camera.quaternion)

    const a = amb.current
    if (a) {
      a.color.copy(s.ambient)
      a.intensity = s.ambientIntensity
    }
    const h = hemi.current
    if (h) {
      h.color.copy(s.hemiSky)
      h.groundColor.copy(s.hemiGround)
      h.intensity = s.hemiIntensity
    }
    const l = key.current
    if (l) {
      // the light's direction waits for the sun to turn a step, but follows at once while a tween runs, the frame it
      // ends (the clock is still then, so the light would stay short by up to a step), after a jump of the hour, when
      // the clock changes and when the sun and moon swap
      const lit = props.lit
      const sun = s.lightDir.equals(s.sunDir)
      let force = !(time instanceof DayClock) || time !== lit.clock || sun !== lit.sun
      if (time instanceof DayClock) {
        force ||= time.animating || lit.animating || time.jumps !== lit.jumps
        lit.clock = time
        lit.jumps = time.jumps
        lit.animating = time.animating
      } else lit.clock = null
      lit.sun = sun
      stepTo(lit.applied, s.lightDir, force)
      const x = Math.round(follow.pos.x / 4) * 4
      const z = Math.round(follow.pos.z / 4) * 4
      const dist = Math.max(50, shadowSize * 1.8)
      l.position.set(x, 0, z).addScaledVector(lit.applied, dist)
      l.target.position.set(x, 0, z)
      l.target.updateMatrixWorld()
      l.color.copy(s.lightColor)
      l.intensity = s.lightIntensity
    }
  })

  const far = Math.max(50, shadowSize * 1.8) + shadowSize * 2.2
  return (
    <>
      <primitive object={props.dome} />
      <primitive object={props.stars} />
      <primitive object={props.moon} />
      <ambientLight ref={amb} intensity={0.38} />
      <hemisphereLight ref={hemi} args={['#ffffff', '#ffc8a8', 0.6]} />
      <directionalLight
        ref={key}
        intensity={2.3}
        castShadow={shadows}
        shadow-mapSize={[shadowMapSize, shadowMapSize]}
        shadow-camera-left={-shadowSize}
        shadow-camera-right={shadowSize}
        shadow-camera-top={shadowSize}
        shadow-camera-bottom={-shadowSize}
        shadow-camera-near={1}
        shadow-camera-far={far}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
    </>
  )
}
