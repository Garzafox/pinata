// PROTOTYPE — paper cut-out people for the interiors (./types.ts): flat card figures, a stand-in crowd until phase 6's
// NPCs (an audience in the stalls, visitors at the exhibits, a queue at the taquilla), so a room never looks empty.
// Each is ~26 triangles of flat card in the building's frame, coloured per vertex from a seeded palette (skin, hair,
// a bright shirt, trousers or a skirt); all the figures of an interior merge into one geometry, drawn with
// peopleMaterial (one draw call). Standing or seated (on a seat whose top is `at`'s height: the legs go forward).
import * as THREE from 'three'
import type { V3 } from '../kit/parts'

export interface Person {
  /** where the figure stands (its feet), or, seated, the seat's top under it */
  at: V3
  /** the way it faces (rad, 0 faces +z) */
  yaw: number
  seed: number
  /** 'stand' (default), 'sit' (on a seat at at's height), 'kid' (a child, standing, 0.7 tall) */
  pose?: 'stand' | 'sit' | 'kid'
  /** raises one arm (cheering, waving, pointing at an exhibit) */
  wave?: boolean
}

const SKIN = ['#f1c7a0', '#d9a57b', '#b97d55', '#8d5a3b', '#e8b48c']
const HAIR = ['#2a1d17', '#4a3022', '#1a1414', '#7a4a2a', '#c9b48a', '#3b2a22']
const SHIRT = ['#e2423b', '#f0a630', '#2f8fce', '#3fae72', '#d9479b', '#7b4fc4', '#f4f1ea', '#1f9e9a', '#f2d23c', '#e86f2d']
const LEGS = ['#2d3a5c', '#3b3b42', '#5a4636', '#24476b', '#6b2f3b', '#d7c9a8']

const rand = (seed: number) => {
  let s = (seed * 2654435761) >>> 0 || 1
  return () => {
    s ^= s << 13
    s ^= s >>> 17
    s ^= s << 5
    return ((s >>> 0) % 10000) / 10000
  }
}

/** the figures, merged: position, normal and colour, non-indexed */
export function peopleGeometry(people: readonly Person[]) {
  const pos: number[] = []
  const col: number[] = []
  const nrm: number[] = []
  const c = new THREE.Color()
  for (const p of people) {
    const r = rand(p.seed + 1)
    const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length) % a.length]!
    const kid = p.pose === 'kid'
    const sit = p.pose === 'sit'
    const k = (kid ? 0.68 : 0.92 + r() * 0.16) * (sit ? 1 : 1)
    const skin = pick(SKIN)
    const hair = pick(HAIR)
    const shirt = pick(SHIRT)
    const legs = pick(LEGS)
    const skirt = r() < 0.3
    const sn = Math.sin(p.yaw)
    const cs = Math.cos(p.yaw)
    // local (u across, y up, w toward its facing) → the building's frame; the figure is a card in the u–y plane,
    // its parts a hair apart in w so they never share a plane (the legs behind, the arms and head in front)
    const put = (u: number, y: number, w: number, hex: string) => {
      pos.push(p.at[0] + u * cs + w * sn, p.at[1] + y, p.at[2] - u * sn + w * cs)
      c.set(hex)
      col.push(c.r, c.g, c.b)
      nrm.push(sn, 0, cs)
    }
    const quad = (u0: number, y0: number, u1: number, y1: number, w: number, hex: string, top = 0) => {
      // a trapezoid: the top edge narrowed by `top` each side
      put(u0, y0, w, hex), put(u1, y0, w, hex), put(u1 - top, y1, w, hex)
      put(u0, y0, w, hex), put(u1 - top, y1, w, hex), put(u0 + top, y1, w, hex)
    }
    const disc = (cu: number, cy: number, rad: number, w: number, hex: string, n = 8, ry = rad) => {
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * Math.PI * 2
        const a1 = ((i + 1) / n) * Math.PI * 2
        put(cu, cy, w, hex), put(cu + Math.cos(a0) * rad, cy + Math.sin(a0) * ry, w, hex), put(cu + Math.cos(a1) * rad, cy + Math.sin(a1) * ry, w, hex)
      }
    }
    const hip = sit ? 0.02 : 0.82 * k
    if (sit) {
      // thighs forward along the seat, shins down its front
      const shin = 0.42 * k
      quad(-0.17 * k, -0.02, 0.17 * k, 0.1, 0.25 * k, legs)
      quad(-0.17 * k, -shin, 0.17 * k, 0, 0.42 * k, legs)
    } else if (skirt && !kid) {
      quad(-0.13 * k, 0, -0.03 * k, hip * 0.6, -0.01, skin)
      quad(0.03 * k, 0, 0.13 * k, hip * 0.6, -0.01, skin)
      quad(-0.24 * k, hip * 0.45, 0.24 * k, hip + 0.04, 0, legs, 0.07 * k)
    } else {
      quad(-0.16 * k, 0, -0.02 * k, hip + 0.04, -0.01, legs)
      quad(0.02 * k, 0, 0.16 * k, hip + 0.04, -0.01, legs)
    }
    const top = hip + 0.62 * k
    quad(-0.19 * k, hip, 0.19 * k, top, 0.01, shirt, -0.04 * k)
    // arms: down at the sides, or one up
    quad(-0.3 * k, hip + 0.12 * k, -0.2 * k, top - 0.02, 0.02, shirt)
    if (p.wave) quad(0.2 * k, top - 0.08, 0.3 * k, top + 0.42 * k, 0.02, shirt)
    else quad(0.2 * k, hip + 0.12 * k, 0.3 * k, top - 0.02, 0.02, shirt)
    const head = 0.13 * k
    disc(0, top + 0.03 + head, head * 1.08, 0.025, hair, 6, head * 1.15)
    disc(0, top + head - 0.005, head, 0.03, skin, 8)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  return g
}

/** the card the figures are cut from: matte, both sides */
export const peopleMaterial = () => new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })
