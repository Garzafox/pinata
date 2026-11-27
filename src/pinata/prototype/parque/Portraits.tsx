// PROTOTYPE — each caught piñata's portrait for its Lotería card (docs/pinata-logic-and-behaviour.md, decision 50),
// rendered from its own model: one card at a time, the model posed in a small scene of its own (a portal, lit like a
// studio, three-quarter view), rendered into a render target once it has loaded, read back without stalling the GPU and
// kept on the card as an image (saved with the deck). Cards that already have one are left alone.
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { Card } from '../fauna/deck'
import { PinataModel } from '../fauna/models'
import { PINATAS } from '../fauna/pinatas'
import type { AnimControls } from '../paper/AnimPanel'

/** the portrait's size (px): a Lotería card's proportions */
export const PORTRAIT = { w: 192, h: 256 }
/** frames the model must have been in the scene before it's photographed (its baked parts arrive a frame or two late) */
const SETTLE = 6

export function Portraits({ deck }: { deck: Card[] }) {
  const [card, setCard] = useState<Card | null>(null)
  // the next card without a portrait, checked twice a second
  useEffect(() => {
    const id = setInterval(() => setCard((c) => c ?? deck.find((d) => !d.portrait) ?? null), 500)
    return () => clearInterval(id)
  }, [deck])
  return card ? <Sitting key={card.id} card={card} onDone={() => setCard(null)} /> : null
}

function Sitting({ card, onDone }: { card: Card; onDone: () => void }) {
  const gl = useThree((s) => s.gl)
  const kind = PINATAS[card.kind]
  const { scene, camera, target } = useMemo(() => {
    const scene = new THREE.Scene()
    scene.add(new THREE.HemisphereLight('#ffffff', '#e8dcc8', 1.1))
    const sun = new THREE.DirectionalLight('#fff4e0', 2.2)
    sun.position.set(2, 3, 2)
    scene.add(sun)
    const camera = new THREE.PerspectiveCamera(28, PORTRAIT.w / PORTRAIT.h, 0.05, 50)
    const h = kind.labelAt * kind.scale
    // three-quarter, a little above: the piñatas face +x
    camera.position.set(h * 2.3, h * 0.75, h * 1.7)
    camera.lookAt(0, h * 0.45, 0)
    camera.updateMatrixWorld()
    const target = new THREE.WebGLRenderTarget(PORTRAIT.w, PORTRAIT.h, { colorSpace: THREE.SRGBColorSpace })
    return { scene, camera, target }
  }, [kind])
  useEffect(() => () => target.dispose(), [target])
  const anim = useMemo<AnimControls>(() => ({ playing: false, speed: 0, time: 0, clip: kind.idle, values: {}, stats: { triangles: 0, calls: 0 }, wire: false }), [kind])
  const frames = useRef(0)
  // settling (the model's parts arrive) -> compiling (its programs, for the target) -> compiled (drawn on the next frame) -> taken
  const state = useRef<'settling' | 'compiling' | 'compiled' | 'taken'>('settling')
  useFrame(() => {
    if (state.current === 'settling') {
      let meshes = 0
      scene.traverse((o) => void ((o as THREE.Mesh).isMesh && meshes++))
      if (!meshes || ++frames.current < SETTLE) return
      state.current = 'compiling'
      // with the target bound: a program is keyed on it (no tone mapping, linear output for a render target), so
      // compiling for the screen would make the wrong variant, and the card's draw would compile again
      const bound = gl.getRenderTarget()
      gl.setRenderTarget(target)
      const compiled = gl.compileAsync(scene, camera)
      gl.setRenderTarget(bound)
      void compiled.catch(() => {}).finally(() => void (state.current = 'compiled'))
      return
    }
    if (state.current !== 'compiled') return
    state.current = 'taken'
    const was = gl.getRenderTarget()
    const clear = gl.getClearAlpha()
    gl.setClearAlpha(0)
    gl.setRenderTarget(target)
    gl.clear()
    gl.render(scene, camera)
    gl.setRenderTarget(was)
    gl.setClearAlpha(clear)
    const px = new Uint8Array(PORTRAIT.w * PORTRAIT.h * 4)
    void gl
      .readRenderTargetPixelsAsync(target, 0, 0, PORTRAIT.w, PORTRAIT.h, px)
      .then(() => {
        // the read-back's first row is the bottom: flip it into a canvas
        const c = document.createElement('canvas')
        c.width = PORTRAIT.w
        c.height = PORTRAIT.h
        const img = c.getContext('2d')!.createImageData(PORTRAIT.w, PORTRAIT.h)
        const row = PORTRAIT.w * 4
        for (let y = 0; y < PORTRAIT.h; y++) img.data.set(px.subarray((PORTRAIT.h - 1 - y) * row, (PORTRAIT.h - y) * row), y * row)
        c.getContext('2d')!.putImageData(img, 0, 0)
        card.portrait = c.toDataURL('image/png')
      })
      .catch((e) => console.warn('portrait failed', e))
      .finally(onDone)
  })
  return createPortal(<PinataModel kind={card.kind} sex={card.sex} anim={anim} />, scene)
}
