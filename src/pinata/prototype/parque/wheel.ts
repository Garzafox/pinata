export const SWIPE_TURN = 0.005
export const GESTURE_GAP_MS = 200
const BIG_STEP = 50
const NOTCH = 120
const MIN_PHI = 1e-4

export type WheelSample = Pick<WheelEvent, 'timeStamp' | 'deltaMode' | 'deltaX' | 'deltaY' | 'ctrlKey' | 'metaKey'> & { wheelDeltaY?: number }
export type WheelKind = 'turn' | 'zoom'
export type Gesture = { kind: WheelKind; at: number }

const isPixelScroll = (deltaY: number, wheelDeltaY: number) => Math.abs(wheelDeltaY + 3 * deltaY) < 1

function firstKind({ deltaMode, deltaX, deltaY, wheelDeltaY }: WheelSample): WheelKind {
  if (deltaMode !== 0) return 'zoom'
  if (deltaX !== 0) return 'turn'
  if (wheelDeltaY && wheelDeltaY % NOTCH === 0) return 'zoom'
  if (wheelDeltaY && isPixelScroll(deltaY, wheelDeltaY)) return 'turn'
  return !Number.isInteger(deltaY) || Math.abs(deltaY) >= BIG_STEP ? 'zoom' : 'turn'
}

export function wheelKind(e: WheelSample, gesture: Gesture | null): { kind: WheelKind; gesture: Gesture | null } {
  // a pinch arrives as a wheel with ctrlKey
  if (e.ctrlKey || e.metaKey) return { kind: 'zoom', gesture: null }
  const kind = gesture && e.timeStamp - gesture.at <= GESTURE_GAP_MS ? gesture.kind : firstKind(e)
  return { kind, gesture: { kind, at: e.timeStamp } }
}

/** `deltaX` and `deltaY` are the wheel's, which already follow the system's scroll direction */
export function swipeAngles(from: { theta: number; phi: number }, deltaX: number, deltaY: number, minPhi: number, maxPhi: number) {
  const phi = Math.max(minPhi, MIN_PHI, Math.min(maxPhi, from.phi + deltaY * SWIPE_TURN))
  return { theta: from.theta + deltaX * SWIPE_TURN, phi }
}
