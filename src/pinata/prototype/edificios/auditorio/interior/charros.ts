// PROTOTYPE — the mariachi on the Auditorio's stage: paper cut-out charros in the shape of the interiors' people
// (../../interior/people.ts: flat card figures, a few cm between layers so no two share a plane), in black traje de
// charro with silver botonadura, a white shirt, a red moño and a wide sombrero, each with its instrument cut from the
// same card (violin, trumpet, guitar, vihuela, guitarrón, harp) or a microphone. Same attributes as peopleGeometry
// (position, normal, colour), so they merge into the crowd's one draw call.
import * as THREE from 'three'
import type { V3 } from '../../kit/parts'

export type Plays = 'violin' | 'trumpet' | 'guitar' | 'vihuela' | 'guitarron' | 'harp' | 'sing'
export interface Charro { at: V3; yaw: number; seed: number; plays: Plays }

const SKIN = ['#d9a57b', '#b97d55', '#c99068', '#8d5a3b']
const SUIT = '#17161a'
const SILVER = '#d9dde4'
const SHIRT = '#f4f1ea'
const MONO = '#c22a3c'
const HAT = ['#17161a', '#e8d9b0', '#2a2622']
const WOOD = '#a4622e'
const DARK_WOOD = '#6a3a1a'
const BRASS = '#e6b84a'

export function charroGeometry(list: readonly Charro[]) {
  const pos: number[] = []
  const col: number[] = []
  const nrm: number[] = []
  const c = new THREE.Color()
  for (const p of list) {
    const k = 0.98 + ((p.seed * 37) % 10) / 100
    const skin = SKIN[p.seed % SKIN.length]!
    const hat = HAT[p.seed % HAT.length]!
    const sn = Math.sin(p.yaw)
    const cs = Math.cos(p.yaw)
    const put = (u: number, y: number, w: number, hex: string) => {
      pos.push(p.at[0] + u * cs + w * sn, p.at[1] + y, p.at[2] - u * sn + w * cs)
      c.set(hex)
      col.push(c.r, c.g, c.b)
      nrm.push(sn, 0, cs)
    }
    const quad = (u0: number, y0: number, u1: number, y1: number, w: number, hex: string, top = 0) => {
      put(u0, y0, w, hex), put(u1, y0, w, hex), put(u1 - top, y1, w, hex)
      put(u0, y0, w, hex), put(u1 - top, y1, w, hex), put(u0 + top, y1, w, hex)
    }
    /** any convex outline in the card's (u, y) */
    const poly = (pts: [number, number][], w: number, hex: string) => {
      for (let i = 1; i < pts.length - 1; i++) put(pts[0]![0], pts[0]![1], w, hex), put(pts[i]![0], pts[i]![1], w, hex), put(pts[i + 1]![0], pts[i + 1]![1], w, hex)
    }
    const disc = (cu: number, cy: number, rad: number, w: number, hex: string, n = 8, ry = rad) => {
      const pts: [number, number][] = []
      for (let i = 0; i < n; i++) pts.push([cu + Math.cos((i / n) * Math.PI * 2) * rad, cy + Math.sin((i / n) * Math.PI * 2) * ry])
      poly(pts, w, hex)
    }
    /** a bar from (u0, y0) to (u1, y1), `t` wide */
    const bar = (u0: number, y0: number, u1: number, y1: number, t: number, w: number, hex: string) => {
      const l = Math.hypot(u1 - u0, y1 - y0) || 1
      const nu = (-(y1 - y0) / l) * (t / 2)
      const ny = ((u1 - u0) / l) * (t / 2)
      poly([[u0 + nu, y0 + ny], [u0 - nu, y0 - ny], [u1 - nu, y1 - ny], [u1 + nu, y1 + ny]], w, hex)
    }
    const hip = 0.82 * k
    const top = hip + 0.62 * k
    // the trousers, the silver buttons down their outer seams
    quad(-0.16 * k, 0, -0.02 * k, hip + 0.04, -0.01, SUIT)
    quad(0.02 * k, 0, 0.16 * k, hip + 0.04, -0.01, SUIT)
    for (let i = 0; i < 5; i++) {
      const y = 0.12 + i * 0.15 * k
      quad(-0.165 * k, y, -0.13 * k, y + 0.035, 0.0, SILVER)
      quad(0.13 * k, y, 0.165 * k, y + 0.035, 0.0, SILVER)
    }
    // the short jacket, the shirt, the moño
    quad(-0.2 * k, hip + 0.1, 0.2 * k, top, 0.01, SUIT, -0.03 * k)
    quad(-0.06 * k, hip + 0.16, 0.06 * k, top - 0.02, 0.015, SHIRT)
    poly([[-0.09 * k, top - 0.1], [0, top - 0.06], [-0.09 * k, top - 0.02]], 0.02, MONO)
    poly([[0.09 * k, top - 0.1], [0.09 * k, top - 0.02], [0, top - 0.06]], 0.02, MONO)
    // the head
    const head = 0.13 * k
    const hy = top + 0.03 + head
    disc(0, hy, head, 0.03, skin, 8)
    disc(0, hy + 0.02, head * 1.05, 0.025, '#1a1414', 6, head * 1.1)
    // arms and the instrument (in front of the jacket)
    const sh = top - 0.06
    switch (p.plays) {
      case 'violin':
        bar(-0.2 * k, sh, -0.05, top - 0.08, 0.09, 0.025, SUIT)
        bar(0.2 * k, sh, 0.32, hip + 0.45, 0.09, 0.025, SUIT)
        poly([[-0.2, top - 0.02], [0.08, top - 0.12], [0.1, top - 0.22], [-0.18, top - 0.12]], 0.04, WOOD)
        bar(0.36, hip + 0.42, -0.14, top + 0.05, 0.02, 0.045, '#e8e2d0')
        break
      case 'trumpet':
        bar(-0.2 * k, sh, -0.05, hy - 0.1, 0.09, 0.025, SUIT)
        bar(0.2 * k, sh, 0.12, hy - 0.12, 0.09, 0.025, SUIT)
        bar(0, hy - 0.06, 0.42, hy - 0.02, 0.06, 0.045, BRASS)
        disc(0.46, hy - 0.02, 0.09, 0.05, BRASS, 8)
        break
      case 'guitar':
      case 'vihuela':
      case 'guitarron': {
        const big = p.plays === 'guitarron' ? 1.45 : p.plays === 'vihuela' ? 0.8 : 1
        bar(-0.2 * k, sh, -0.24, hip + 0.3, 0.09, 0.025, SUIT)
        bar(0.2 * k, sh, 0.06, hip + 0.3, 0.09, 0.025, SUIT)
        disc(-0.02, hip + 0.22, 0.22 * big, 0.04, p.plays === 'vihuela' ? '#c98a4a' : WOOD, 10, 0.2 * big)
        disc(-0.02, hip + 0.22, 0.06 * big, 0.045, DARK_WOOD, 8)
        bar(0.12 * big, hip + 0.3, 0.55 * big, hip + 0.55 * big, 0.06, 0.045, DARK_WOOD)
        break
      }
      case 'harp':
        // the arpa jarocha stands beside the player, taller than its frame is wide
        bar(-0.2 * k, sh, 0.22, hip + 0.55, 0.09, 0.025, SUIT)
        bar(0.2 * k, sh, 0.32, hip + 0.4, 0.09, 0.025, SUIT)
        poly([[0.2, 0], [0.62, 0], [0.62, 0.35], [0.28, 1.55]], 0.05, '#c08a4a')
        bar(0.22, 0.05, 0.3, 1.6, 0.06, 0.06, DARK_WOOD)
        bar(0.3, 1.6, 0.66, 0.4, 0.05, 0.06, DARK_WOOD)
        break
      case 'sing':
        bar(-0.2 * k, sh, -0.32, hip + 0.15, 0.09, 0.025, SUIT)
        bar(0.2 * k, sh, 0.3, top + 0.4, 0.09, 0.025, SUIT)
        bar(0.02, hy - 0.08, 0.1, hy - 0.3, 0.04, 0.045, '#2a2a30')
        disc(0.02, hy - 0.06, 0.035, 0.05, '#55585e', 6)
        break
    }
    // the sombrero: its brim, its tall crown, a silver band
    const by = hy + head * 0.7
    disc(0, by, 0.38 * k, 0.035, hat, 12, 0.05)
    poly([[-0.13 * k, by], [0.13 * k, by], [0.08 * k, by + 0.3 * k], [-0.08 * k, by + 0.3 * k]], 0.036, hat)
    quad(-0.125 * k, by + 0.02, 0.125 * k, by + 0.06, 0.045, SILVER, 0.005)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  return g
}
