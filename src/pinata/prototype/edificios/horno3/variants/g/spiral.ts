// PROTOTYPE — variant G's thin parts (truss members, railings, rails, braces): a stick wound in two interleaved strips
// of tissue, the way a piñata maker wraps a piñata's legs or the handle of a stick. Each member is a low prism; the
// winding is drawn in the shader from an `sp` attribute (metres along the member, the fraction round it, the strip
// width): two strips, a shade apart, each edge lying over the last turn with a thin shadow under it and a pinked edge.
// Far away, where a turn is under a couple of pixels, it settles to the strips' average shade.
import * as THREE from 'three'

export type V3 = [number, number, number]

export class Members {
  pos: number[] = []
  col: number[] = []
  sp: number[] = []
  idx: number[] = []
  count = 0

  /** a member from a to b, radius r, wound in `color` (the second strip is a shade darker); `width` is the strip's */
  add(a: V3 | THREE.Vector3, b: V3 | THREE.Vector3, r: number, color: THREE.Color | string, { sides = 6, width = 0.3, twist = 0 } = {}) {
    const A = a instanceof THREE.Vector3 ? a : new THREE.Vector3(...a)
    const B = b instanceof THREE.Vector3 ? b : new THREE.Vector3(...b)
    const c = typeof color === 'string' ? new THREE.Color(color) : color
    const t = B.clone().sub(A)
    const len = t.length()
    if (len < 1e-3) return
    t.divideScalar(len)
    const ref = Math.abs(t.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)
    const e1 = ref.clone().addScaledVector(t, -ref.dot(t)).normalize()
    const e2 = new THREE.Vector3().crossVectors(e1, t)
    const base = this.pos.length / 3
    // two rings of sides+1 (the seam duplicated, so the winding's "round" coordinate runs 0 → 1)
    for (const [P, along] of [[A, 0], [B, len]] as const) {
      for (let k = 0; k <= sides; k++) {
        const th = twist + (k / sides) * Math.PI * 2
        const x = P.x + (e1.x * Math.cos(th) + e2.x * Math.sin(th)) * r
        const y = P.y + (e1.y * Math.cos(th) + e2.y * Math.sin(th)) * r
        const z = P.z + (e1.z * Math.cos(th) + e2.z * Math.sin(th)) * r
        this.pos.push(x, y, z)
        this.col.push(c.r, c.g, c.b)
        this.sp.push(along, k / sides, width)
      }
    }
    for (let k = 0; k < sides; k++) {
      const a0 = base + k
      const a1 = base + k + 1
      const b0 = base + sides + 1 + k
      const b1 = base + sides + 1 + k + 1
      this.idx.push(a0, a1, b1, a0, b1, b0)
    }
    // end caps, a shade darker (the paper folded over the stick's end)
    for (const [P, along, first] of [[A, 0, base], [B, len, base + sides + 1]] as const) {
      const ci = this.pos.length / 3
      this.pos.push(P.x, P.y, P.z)
      this.col.push(c.r * 0.8, c.g * 0.8, c.b * 0.8)
      this.sp.push(along, 0, width)
      for (let k = 0; k < sides; k++) this.idx.push(ci, first + k + 1, first + k)
    }
    this.count++
  }

  geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.setAttribute('sp', new THREE.Float32BufferAttribute(this.sp, 3))
    g.setIndex(this.idx)
    g.computeVertexNormals()
    g.computeBoundingSphere()
    return g
  }
}

export function spiralMaterial() {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, side: THREE.DoubleSide })
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec3 sp;
        varying vec3 vSp;`,
      )
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n        vSp = sp;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n        varying vec3 vSp;`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          // two strips wound together: one turn per two widths; the edge pinked (little zig-zags round the stick)
          float pinkS = abs(fract(vSp.y * 10.0) - 0.5) * 0.14;
          float hS = (vSp.x / (2.0 * vSp.z) - vSp.y) * 2.0 + pinkS;
          float fS = fract(hS);
          float stripS = mod(floor(hS), 2.0);
          float kS = mix(1.1, 0.68, stripS);
          kS *= mix(0.5, 1.0, smoothstep(0.0, 0.2, fS));
          kS *= fS > 0.88 ? 1.12 : 1.0;
          kS = mix(kS, 0.82, clamp(fwidth(hS) * 1.2 - 0.6, 0.0, 1.0));
          diffuseColor.rgb *= kS;
        }`,
      )
  }
  material.customProgramCacheKey = () => 'spiral-g'
  return material
}
