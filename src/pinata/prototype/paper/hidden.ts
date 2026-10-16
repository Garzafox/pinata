// PROTOTYPE — a page that draws many piñatas (the park's wilds, the garden's dwellers) marks the ones off-screen or far
// as hidden: the model's clock keeps going but its frame skips the pose (bones, matrices, eyes), which is most of what a
// piñata costs on the CPU. The stage pages and the portraits never set it, so they pose every frame as before.
import type { AnimControls } from './AnimPanel'

export type Hideable = AnimControls & { hidden?: boolean }

/** whether the page that owns this model has marked it hidden for this frame */
export const isHidden = (a: AnimControls) => (a as Hideable).hidden === true
