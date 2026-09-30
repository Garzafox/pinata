// PROTOTYPE — each wild kind's model, drawn as the jardín's visitors draw theirs (jardin/species.tsx): the stage's piñata
// component at the origin with the simplified mesh, its clip driven through `anim`.
import type { AnimControls } from '../paper/AnimPanel'
import { ConejoPinata } from '../conejo/ConejoStage'
import { GalloPinata } from '../gallo/GalloStage'
import { VenadoPinata } from '../venado/VenadoStage'
import type { KindKey, Sex } from './kinds.ts'

const O: [number, number, number] = [0, 0, 0]
const EYE: [number, number, number] = [6, 5, 9]

export function WildModel({ kind, sex, anim }: { kind: KindKey; sex: Sex; anim: AnimControls }) {
  switch (kind) {
    case 'conejo':
      return <ConejoPinata at={O} yaw={0} cam={EYE} anim={anim} flaps mesh="simple" />
    case 'gallo':
      return <GalloPinata at={O} yaw={0} cam={EYE} anim={anim} flaps mesh="simple" />
    case 'venado':
      return <VenadoPinata sex={sex} at={O} yaw={0} cam={EYE} anim={anim} flaps mesh="simple" />
  }
}
