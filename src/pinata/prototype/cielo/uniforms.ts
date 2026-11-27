// PROTOTYPE — the game-wide sky's shared uniforms: one module-level object any material can reference (in its
// onBeforeCompile: `Object.assign(shader.uniforms, CIELO.uniforms)`, then declare them in GLSL), so the whole world
// darkens together. Cielo (./Cielo.tsx) writes them every frame; nothing else should.
//   uNight  0 by day … 1 at full night (golden hour ≈ 0.05, dusk ≈ 0.3, blue hour ≈ 0.65)
//   uLook   the night look, 0 = 'photo' (the real night photos: deep blue sky, the steel floodlit) … 1 = 'storybook'
//           (a soft, moonlit, blue paper night); eased when it changes
//   uClock  seconds since the page started (for twinkles and flickers)
//   uShade  a colour multiplier for unlit paper scenery (the mountains): white by day, rose at dusk, blue at night
import * as THREE from 'three'

export type NightLook = 'photo' | 'storybook'
export const NIGHT_LOOKS: readonly NightLook[] = ['photo', 'storybook']

export const CIELO = {
  uniforms: {
    uNight: { value: 0 },
    uLook: { value: 0 },
    uClock: { value: 0 },
    uShade: { value: new THREE.Color(1, 1, 1) },
  },
}

/** the GLSL declarations of CIELO.uniforms, for a shader's header */
export const CIELO_GLSL = /* glsl */ `
uniform float uNight;
uniform float uLook;
uniform float uClock;
uniform vec3 uShade;
`
