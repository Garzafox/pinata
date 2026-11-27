// PROTOTYPE — the intro's clockwork, synthesised (Web Audio, no files, no music): a ratchet tick for every click of a
// rising part, a wooden clunk when it locks in place, a paper "fwip" for each pop-up piece and a soft snap when it's
// up. Events come from the schedule; `pump` schedules the next ~0.2 s of them as the intro's clock runs, so a replay
// or a stop cuts them off cleanly. The AudioContext is only made by `arm()`, called from a click or a key.
import type { Schedule } from './assemble'

type Kind = 0 | 1 | 2 | 3 // tick, clunk, fwip, snap

export interface SoundEvents {
  t: Float32Array
  kind: Uint8Array
}

/** the intro's sound events, sorted, thinned so no two of a kind fall within ~30 ms */
export function soundEvents(s: Schedule, mode: 'rise' | 'popup'): SoundEvents {
  const ev: [number, Kind][] = []
  for (let i = 0; i < s.n; i++) {
    if (!s.bounds[i]?.used) continue
    if (mode === 'rise') {
      const st = s.rise.start[i]!
      const d = s.rise.dur[i]!
      const n = s.rise.steps[i]!
      for (let k = 0; k < n; k++) ev.push([st + (d * k) / n, 0])
      ev.push([st + d, 1])
    } else {
      ev.push([s.popup.start[i]!, 2])
      ev.push([s.popup.start[i]! + s.popup.dur[i]! * 0.55, 3])
    }
  }
  ev.sort((a, b) => a[0] - b[0])
  const last = [-1, -1, -1, -1]
  const gap = [0.035, 0.09, 0.05, 0.06]
  const keep = ev.filter(([t, k]) => {
    if (t - last[k]! < gap[k]!) return false
    last[k] = t
    return true
  })
  return { t: Float32Array.from(keep, (e) => e[0]), kind: Uint8Array.from(keep, (e) => e[1]) }
}

export class Clockwork {
  muted = false
  private ctx: AudioContext | null = null
  private noise: AudioBuffer | null = null
  private out: GainNode | null = null
  private events: SoundEvents | null = null
  private next = 0
  /** the audio time the intro's t = 0 maps to */
  private zero = 0

  /** makes (or resumes) the AudioContext: call from a user gesture */
  arm() {
    if (this.muted) return false
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AC) return false
      this.ctx = new AC()
      const len = Math.floor(this.ctx.sampleRate * 0.25)
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate)
      const d = this.noise.getChannelData(0)
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
    }
    void this.ctx.resume()
    return true
  }

  /** starts a run of events (the intro at t = 0 now) */
  start(events: SoundEvents) {
    this.stop()
    if (!this.ctx || this.muted) return
    this.out = this.ctx.createGain()
    this.out.gain.value = 0.55
    this.out.connect(this.ctx.destination)
    this.events = events
    this.next = 0
    this.zero = this.ctx.currentTime + 0.05
  }

  stop() {
    this.events = null
    if (this.out && this.ctx) {
      const g = this.out
      g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02)
      setTimeout(() => g.disconnect(), 200)
    }
    this.out = null
  }

  setMuted(m: boolean) {
    this.muted = m
    if (m) this.stop()
  }

  /** schedules what falls within the next 0.2 s of the intro's clock `t` */
  pump(t: number) {
    const ev = this.events
    const ctx = this.ctx
    if (!ev || !ctx || !this.out || this.muted) return
    // stay in step with the intro's own clock (it runs on frame time)
    this.zero = ctx.currentTime - t
    while (this.next < ev.t.length && ev.t[this.next]! < t + 0.2) {
      const at = Math.max(ctx.currentTime, this.zero + ev.t[this.next]! + 0.05)
      this.play(ev.kind[this.next] as Kind, at)
      this.next++
    }
    if (this.next >= ev.t.length) this.events = null
  }

  private burst(at: number, dur: number, type: BiquadFilterType, f0: number, f1: number, q: number, gain: number, rate = 1) {
    const ctx = this.ctx!
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    src.playbackRate.value = rate
    const f = ctx.createBiquadFilter()
    f.type = type
    f.Q.value = q
    f.frequency.setValueAtTime(f0, at)
    f.frequency.exponentialRampToValueAtTime(f1, at + dur)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(gain, at + 0.003)
    g.gain.exponentialRampToValueAtTime(0.0008, at + dur)
    src.connect(f).connect(g).connect(this.out!)
    src.start(at, Math.random() * 0.1)
    src.stop(at + dur + 0.02)
  }

  private tone(at: number, dur: number, f0: number, f1: number, gain: number, type: OscillatorType = 'sine') {
    const ctx = this.ctx!
    const o = ctx.createOscillator()
    o.type = type
    o.frequency.setValueAtTime(f0, at)
    o.frequency.exponentialRampToValueAtTime(f1, at + dur)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(gain, at + 0.004)
    g.gain.exponentialRampToValueAtTime(0.0008, at + dur)
    o.connect(g).connect(this.out!)
    o.start(at)
    o.stop(at + dur + 0.02)
  }

  private play(kind: Kind, at: number) {
    const j = 0.85 + Math.random() * 0.3
    if (kind === 0) {
      // the ratchet: a bright click and a tiny metallic ping
      this.burst(at, 0.03, 'bandpass', 3400 * j, 2600 * j, 5, 0.5, j)
      this.tone(at, 0.045, 2100 * j, 1900 * j, 0.05, 'triangle')
    } else if (kind === 1) {
      // locked in: a wooden clunk
      this.tone(at, 0.14, 150 * j, 70, 0.4)
      this.burst(at, 0.07, 'lowpass', 900, 300, 1, 0.35)
    } else if (kind === 2) {
      // a sheet of paper swinging up
      this.burst(at, 0.16, 'bandpass', 700 * j, 3200 * j, 1.2, 0.28, 0.8)
    } else {
      this.burst(at, 0.04, 'highpass', 2500, 1800, 0.8, 0.3)
    }
  }
}
