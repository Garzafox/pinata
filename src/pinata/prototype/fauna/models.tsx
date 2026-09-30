// PROTOTYPE — each piñata's model, drawn as the jardín's visitors draw theirs (jardin/species.tsx): the stage's piñata
// component at the origin with the simplified mesh, its clip driven through `anim`. WildModel the park's wild kinds,
// PinataModel any kind with a card (the garden kinds too).
import type { AnimControls } from '../paper/AnimPanel'
import { AjolotePinata } from '../ajolote/AjoloteStage'
import { CerdoPinata } from '../cerdo/CerdoStage'
import { ConejoPinata } from '../conejo/ConejoStage'
import { GalloPinata } from '../gallo/GalloStage'
import { MonarcaPinata } from '../monarca/MonarcaStage'
import { TortugaPinata } from '../tortuga/TortugaStage'
import { VenadoPinata } from '../venado/VenadoStage'
import type { KindKey, Sex } from './kinds.ts'
import type { PinataKey } from './pinatas.ts'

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

export function PinataModel({ kind, sex, anim }: { kind: PinataKey; sex: Sex; anim: AnimControls }) {
  switch (kind) {
    case 'monarca':
      return <MonarcaPinata at={O} yaw={0} cam={EYE} anim={anim} flaps mesh="simple" />
    case 'cerdo':
      return <CerdoPinata at={O} yaw={0} cam={EYE} anim={anim} flaps mesh="simple" />
    case 'ajolote':
      return <AjolotePinata at={O} yaw={0} cam={EYE} anim={anim} flaps mesh="simple" />
    case 'tortuga':
      return <TortugaPinata at={O} yaw={0} cam={EYE} anim={anim} flaps mesh="simple" />
    default:
      return <WildModel kind={kind} sex={sex} anim={anim} />
  }
}
