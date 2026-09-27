// PROTOTYPE — the sky's paper props, built once: the gradient dome (zenith → horizon, with a glow round the sun), a
// light star field (one Points draw, twinkling in the shader), and the paper moon (a cut-out disc with a soft halo).
// All three follow the camera and ignore the fog; Cielo (./Cielo.tsx) sets their uniforms every frame.
import * as THREE from 'three'
import { CIELO } from './uniforms'

export const DOME_R = 3000
export const STAR_R = 2800
export const MOON_R = 2700

export function domeMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uZenith: { value: new THREE.Color() },
      uHorizon: { value: new THREE.Color() },
      uGlow: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uGlow;
      uniform vec3 uSunDir;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float up = smoothstep(-0.02, 0.62, d.y);
        vec3 c = mix(uHorizon, uZenith, pow(up, 0.75));
        // the glow round the sun, hugging the horizon (and lingering after it's gone, in the west)
        float g = pow(max(dot(normalize(vec3(d.x, max(d.y, 0.0) * 0.6, d.z)), normalize(vec3(uSunDir.x, 0.0, uSunDir.z))), 0.0), 6.0);
        c = mix(c, uGlow, g * (1.0 - up) * 0.85);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  })
}

export function domeGeometry() {
  return new THREE.SphereGeometry(DOME_R, 32, 16)
}

/** ~1400 stars over the upper sky, seeded (the same sky every time) */
export function starGeometry(count = 1400) {
  let s = 12345
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  const pos = new Float32Array(count * 3)
  const size = new Float32Array(count)
  const phase = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    // uniform on the hemisphere above ~4°, thinning toward the horizon haze
    const y = 0.07 + 0.93 * Math.sqrt(rnd())
    const a = rnd() * Math.PI * 2
    const r = Math.sqrt(1 - y * y)
    pos[i * 3] = Math.cos(a) * r * STAR_R
    pos[i * 3 + 1] = y * STAR_R
    pos[i * 3 + 2] = Math.sin(a) * r * STAR_R
    const b = rnd()
    size[i] = b > 0.97 ? 3.4 : b > 0.85 ? 2.4 : 1.5
    phase[i] = rnd() * 6.283
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('size', new THREE.BufferAttribute(size, 1))
  g.setAttribute('phase', new THREE.BufferAttribute(phase, 1))
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), STAR_R * 1.1)
  return g
}

export function starMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uAlpha: { value: 0 }, uClock: CIELO.uniforms.uClock, uPx: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute float size;
      attribute float phase;
      uniform float uClock;
      uniform float uPx;
      varying float vTw;
      varying float vUp;
      void main() {
        vTw = 0.7 + 0.3 * sin(uClock * (1.3 + fract(phase) * 1.7) + phase * 7.0);
        vUp = smoothstep(0.05, 0.3, normalize(position).y);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = size * uPx;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uAlpha;
      varying float vTw;
      varying float vUp;
      void main() {
        // a little four-point paper star: a round dot with a faint cross
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float d = length(p);
        float a = smoothstep(1.0, 0.35, d) + 0.35 * smoothstep(0.25, 0.0, min(abs(p.x), abs(p.y))) * smoothstep(1.0, 0.2, d);
        a *= uAlpha * vTw * vUp;
        if (a < 0.01) discard;
        gl_FragColor = vec4(vec3(1.0, 0.97, 0.88), a);
      }`,
    transparent: true,
    depthWrite: false,
    fog: false,
  })
}

/** the paper moon: a cream disc with a torn-edge feel, a few pale seas, a darker rim; and its halo */
function moonTexture() {
  const S = 256
  const c = document.createElement('canvas')
  c.width = c.height = S
  const x = c.getContext('2d')!
  const R = S * 0.36
  // halo
  const h = x.createRadialGradient(S / 2, S / 2, R * 0.9, S / 2, S / 2, S / 2)
  h.addColorStop(0, 'rgba(255,244,214,0.35)')
  h.addColorStop(1, 'rgba(255,244,214,0)')
  x.fillStyle = h
  x.fillRect(0, 0, S, S)
  // the disc, its edge nibbled a little like cut paper
  x.beginPath()
  const N = 90
  let s = 7
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2
    const r = R * (1 + (rnd() - 0.5) * 0.025)
    const px = S / 2 + Math.cos(a) * r
    const py = S / 2 + Math.sin(a) * r
    if (i === 0) x.moveTo(px, py)
    else x.lineTo(px, py)
  }
  x.closePath()
  x.fillStyle = '#f7efd6'
  x.fill()
  x.lineWidth = 3
  x.strokeStyle = '#d9c9a0'
  x.stroke()
  // pale seas
  x.fillStyle = 'rgba(200,184,150,0.45)'
  for (const [dx, dy, r] of [[-0.3, -0.2, 0.28], [0.25, 0.1, 0.22], [-0.05, 0.38, 0.16], [0.35, -0.35, 0.1]] as const) {
    x.beginPath()
    x.ellipse(S / 2 + dx * R, S / 2 + dy * R, r * R, r * R * 0.8, dx, 0, Math.PI * 2)
    x.fill()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

export function moonMaterial() {
  return new THREE.MeshBasicMaterial({ map: moonTexture(), transparent: true, depthWrite: false, fog: false, opacity: 0 })
}

export function moonGeometry() {
  return new THREE.PlaneGeometry(2, 2)
}
