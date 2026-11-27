// PROTOTYPE — a paper flower for the colibrí's eat clip: a red-orange trumpet (a salvia's) turned to the bird, its
// throat darkening inside, on a short pedicel from an arching green stalk with a bud at its top and two leaves.
// Plain paper colours, flat-shaded like the grass tuft (../paper/grass.ts); shown for that clip only.
import * as THREE from 'three'
import type { V3 } from '../paper/sdf'

const OUTSIDE = '#f0462d'
const LIP = '#ff8a3a'
const THROAT = '#5a0f1c'
const GREEN = ['#3cb44a', '#2e9a45']

/**
 * The flower, in the bird's rest space: the corolla's mouth at `mouth`, its tube running `length` along `dir` (away
 * from the bird) to the calyx; the stalk stands on the ground at `ground`.
 */
export function paperFlower({ mouth, dir, length, ground }: { mouth: V3; dir: V3; length: number; ground: number }) {
  const axis = new THREE.Vector3(...dir).normalize()
  const m = new THREE.Vector3(...mouth)
  const base = m.clone().addScaledVector(axis, length)
  const up = new THREE.Vector3(0, 0, 1).cross(axis).normalize()
  const side = new THREE.Vector3(0, 0, 1)
  const geos: THREE.BufferGeometry[] = []
  const materials: THREE.Material[] = []
  const group = new THREE.Group()

  // the corolla: rings from the calyx (t = 0) to the mouth (t = 1), flaring into five lobes at the lip
  const rings = 14
  const seg = 30
  const radius = (t: number, th: number) => {
    const tube = 0.036 + 0.016 * t
    const flare = Math.max(0, t - 0.62) / 0.38
    // five round petal lobes with notches between them
    const lobes = 1 - 0.45 * Math.abs(Math.sin(2.5 * th)) ** 3
    return tube + flare ** 2 * 0.13 * lobes
  }
  const pos: number[] = []
  const col: number[] = []
  const inner: number[] = []
  const idx: number[] = []
  const c = new THREE.Color()
  for (let i = 0; i <= rings; i++) {
    const t = i / rings
    const at = base.clone().addScaledVector(axis, -length * t)
    for (let j = 0; j <= seg; j++) {
      const th = (j / seg) * Math.PI * 2
      const r = radius(t, th)
      const p = at.clone().addScaledVector(up, Math.sin(th) * r).addScaledVector(side, Math.cos(th) * r)
      // the lip curls back a little
      p.addScaledVector(axis, 0.05 * (Math.max(0, t - 0.8) / 0.2) ** 2)
      pos.push(p.x, p.y, p.z)
      c.set(OUTSIDE).lerp(new THREE.Color(LIP), Math.max(0, t - 0.75) / 0.25)
      col.push(c.r, c.g, c.b)
      // inside: dark in the throat, the outside's colour at the lip
      c.set(THROAT).lerp(new THREE.Color(LIP), Math.min(1, Math.max(0, (t - 0.45) / 0.55)) ** 1.5)
      inner.push(c.r, c.g, c.b)
    }
  }
  for (let i = 0; i < rings; i++)
    for (let j = 0; j < seg; j++) {
      const a = i * (seg + 1) + j
      idx.push(a, a + seg + 1, a + 1, a + 1, a + seg + 1, a + seg + 2)
    }
  const corolla = new THREE.BufferGeometry()
  corolla.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  corolla.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  corolla.setIndex(idx)
  corolla.computeVertexNormals()
  const inside = corolla.clone()
  inside.setAttribute('color', new THREE.Float32BufferAttribute(inner, 3))
  geos.push(corolla, inside)
  const outMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true, side: THREE.FrontSide })
  const inMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true, side: THREE.BackSide })
  materials.push(outMat, inMat)
  // which side is "front" depends on the winding: check it and swap if the outside faces in
  const n = new THREE.Vector3().fromBufferAttribute(corolla.attributes.normal as THREE.BufferAttribute, seg + 1 + 2)
  const ringC = base.clone().addScaledVector(axis, -length / rings)
  const out = new THREE.Vector3().fromBufferAttribute(corolla.attributes.position as THREE.BufferAttribute, seg + 1 + 2).sub(ringC)
  if (n.dot(out) < 0) {
    outMat.side = THREE.BackSide
    inMat.side = THREE.FrontSide
  }
  group.add(new THREE.Mesh(corolla, outMat), new THREE.Mesh(inside, inMat))

  const green = new THREE.MeshStandardMaterial({ color: GREEN[0], roughness: 1, flatShading: true })
  const green2 = new THREE.MeshStandardMaterial({ color: GREEN[1], roughness: 1, flatShading: true, side: THREE.DoubleSide })
  const bud = new THREE.MeshStandardMaterial({ color: OUTSIDE, roughness: 1, flatShading: true })
  materials.push(green, green2, bud)
  // the calyx: a green cup round the corolla's base
  const calyx = new THREE.CylinderGeometry(0.036, 0.022, 0.1, 10, 1, true)
  calyx.rotateZ(-Math.PI / 2)
  calyx.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), axis))
  calyx.translate(...base.clone().addScaledVector(axis, -0.03).toArray())
  geos.push(calyx)
  const calyxMesh = new THREE.Mesh(calyx, green2)
  group.add(calyxMesh)

  // the stalk: up from the ground beside the flower, arching over, the pedicel dropping from it to the calyx
  const foot = new THREE.Vector3(base.x + 0.2, ground, 0.04)
  const top = new THREE.Vector3(base.x + 0.14, base.y + 0.42, 0)
  const stalk = new THREE.CatmullRomCurve3([foot, new THREE.Vector3(base.x + 0.24, (ground + base.y) / 2, 0.03), new THREE.Vector3(base.x + 0.2, base.y + 0.2, 0.01), top])
  const stalkGeo = new THREE.TubeGeometry(stalk, 24, 0.016, 6)
  const pedicel = new THREE.CatmullRomCurve3([
    new THREE.Vector3(base.x + 0.205, base.y + 0.16, 0.01),
    new THREE.Vector3(base.x + 0.1, base.y + 0.1, 0),
    base.clone().addScaledVector(axis, 0.03),
  ])
  const pedGeo = new THREE.TubeGeometry(pedicel, 10, 0.011, 6)
  geos.push(stalkGeo, pedGeo)
  group.add(new THREE.Mesh(stalkGeo, green), new THREE.Mesh(pedGeo, green))
  // a closed bud at the top
  const budGeo = new THREE.SphereGeometry(0.035, 8, 6)
  budGeo.scale(0.8, 1.5, 0.8)
  budGeo.translate(top.x - 0.01, top.y + 0.04, top.z)
  geos.push(budGeo)
  group.add(new THREE.Mesh(budGeo, bud))
  // two leaves, flat paper ovals off the stalk
  const leaf = (at: number, out: number, tilt: number) => {
    const shape = new THREE.Shape()
    shape.moveTo(0, 0)
    shape.quadraticCurveTo(0.1, 0.09, 0.32, 0)
    shape.quadraticCurveTo(0.1, -0.09, 0, 0)
    const g = new THREE.ShapeGeometry(shape, 6)
    // mostly facing the side, turned a little out of it, and raised
    g.rotateZ(tilt)
    g.rotateY(out)
    const p = stalk.getPoint(at)
    g.translate(p.x, p.y, p.z)
    geos.push(g)
    group.add(new THREE.Mesh(g, green2))
  }
  leaf(0.3, -0.5, 0.45)
  leaf(0.5, Math.PI + 0.5, 0.4)

  return {
    group,
    dispose: () => {
      for (const g of geos) g.dispose()
      for (const m of materials) m.dispose()
    },
  }
}
