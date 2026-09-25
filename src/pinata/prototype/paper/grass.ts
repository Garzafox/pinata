// PROTOTYPE — a tuft of paper grass for the piñatas' eat clips (the carnero's and the burro's).
import * as THREE from 'three'

/** the blades' colours: two greens, a lighter one and a lime */
const GRASS_COLORS = ['#3cb44a', '#2e9a45', '#62c85a', '#9ad34a']

/**
 * A tuft of paper grass for an eat clip: thin tapered blades, each bent a little outward, in a clump centred on x (on
 * the ground, z = 0), the tallest `h` (the muzzle crops its top). Plain paper colour, both faces, one draw call.
 */
export function grassTuft({ x, h: height }: { x: number; h: number }) {
  const pos: number[] = []
  const col: number[] = []
  const c = new THREE.Color()
  let seed = 7
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
  const blades = 22
  for (let i = 0; i < blades; i++) {
    const th = (i / blades) * Math.PI * 2 + rand() * 0.5
    const r = 0.012 + rand() * 0.045
    const base = new THREE.Vector3(x + Math.cos(th) * r, 0, Math.sin(th) * r * 1.3)
    // leaning outward from the clump's middle, taller in the middle
    const out = new THREE.Vector3(Math.cos(th), 0, Math.sin(th))
    const h = height * (0.65 + 0.35 * (1 - r / 0.057)) * (0.85 + rand() * 0.2)
    const lean = 0.25 + rand() * 0.35
    const side = new THREE.Vector3(-out.z, 0, out.x).multiplyScalar(0.011 + rand() * 0.004)
    const at = (k: number) => base.clone().add(out.clone().multiplyScalar(h * lean * k * k)).setY(h * k)
    const mid = at(0.55)
    const tip = at(1)
    const quad = [base.clone().sub(side), base.clone().add(side), mid.clone().add(side.clone().multiplyScalar(0.6)), mid.clone().sub(side.clone().multiplyScalar(0.6))]
    const tris = [quad[0]!, quad[1]!, quad[2]!, quad[0]!, quad[2]!, quad[3]!, quad[3]!, quad[2]!, tip]
    c.set(GRASS_COLORS[i % GRASS_COLORS.length]!).multiplyScalar(0.92 + rand() * 0.14)
    for (const v of tris) {
      pos.push(v.x, v.y, v.z)
      col.push(c.r, c.g, c.b)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  geo.computeVertexNormals()
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1, flatShading: true })
  return { mesh: new THREE.Mesh(geo, material), dispose: () => (geo.dispose(), material.dispose()) }
}
