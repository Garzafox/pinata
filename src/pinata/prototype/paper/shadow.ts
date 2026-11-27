// PROTOTYPE — the soft blob under every piñata study, one texture for all of them.
import * as THREE from 'three'
import { refcount } from './share'

let shared: { tex: THREE.CanvasTexture; holders: ReturnType<typeof refcount> } | null = null

/**
 * The shadow blob: a radial fade from black, 128². Every call returns the same texture and counts as a holder (the
 * stages used to draw one canvas and upload one texture each); the stages' `tex.dispose()` is the release, and the last
 * one frees it after a short grace (see ./share.ts). It is freed rather than kept for the page, because three adds a
 * 'dispose' listener per renderer that has drawn a texture: a texture never disposed keeps every old renderer, with
 * its context and canvas, reachable.
 */
export function shadowTexture() {
  if (!shared) {
    const c = document.createElement('canvas')
    c.width = c.height = 128
    const g = c.getContext('2d')!
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
    grad.addColorStop(0, 'rgba(0,0,0,1)')
    grad.addColorStop(0.5, 'rgba(0,0,0,0.5)')
    grad.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = grad
    g.fillRect(0, 0, 128, 128)
    const tex = new THREE.CanvasTexture(c)
    tex.colorSpace = THREE.SRGBColorSpace
    const holders = refcount(() => {
      shared = null
      THREE.Texture.prototype.dispose.call(tex)
    })
    tex.dispose = holders.release
    shared = { tex, holders }
  }
  shared.holders.acquire()
  return shared.tex
}
