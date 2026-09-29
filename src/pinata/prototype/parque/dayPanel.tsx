// PROTOTYPE — the park's small panel, bottom left: the time of day (a slider on the DayClock that Cielo reads, following
// it while Dusk or Dawn runs) and the gardener's pace (0.5–10×; Shift still runs on top). A slider lets go of the keyboard
// when the pointer or key comes up, so WASD walks again at once (the gardener ignores keys while an input has focus).
import { useEffect, useRef } from 'react'
import type { DayClock } from '../cielo/clock'
import s from './Park.module.css'

const hh = (h: number) => {
  const m = Math.round(h * 60) % (24 * 60)
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

const letGo = (e: React.SyntheticEvent<HTMLInputElement>) => e.currentTarget.blur()
const letGoKey = (e: React.KeyboardEvent<HTMLInputElement>) => e.key !== 'Tab' && e.currentTarget.blur()

export function DayPanel({ clock, speed, onSpeed }: { clock: DayClock; speed: number; onSpeed: (v: number) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const label = useRef<HTMLSpanElement>(null)
  // redrawn straight from the clock (no React render while a transition runs)
  useEffect(() => {
    const draw = () => {
      if (input.current && document.activeElement !== input.current) input.current.value = String(clock.hours)
      if (label.current) label.current.textContent = hh(clock.hours)
    }
    draw()
    return clock.on(draw)
  }, [clock])
  return (
    <div className={s.day}>
      <div className={s.row}>
        <span className={s.name}>Time</span>
        <span className={s.value} ref={label}>
          {hh(clock.hours)}
        </span>
        <input
          ref={input}
          type="range"
          min={0}
          max={24}
          step={0.25}
          defaultValue={clock.hours}
          onInput={(e) => clock.set(Number(e.currentTarget.value))}
          onPointerUp={letGo}
          onKeyUp={letGoKey}
          aria-label="Time of day"
        />
      </div>
      <div className={s.row}>
        <span className={s.name} />
        <button type="button" onClick={(e) => (clock.dusk(), e.currentTarget.blur())}>
          Dusk
        </button>
        <button type="button" onClick={(e) => (clock.dawn(), e.currentTarget.blur())}>
          Dawn
        </button>
      </div>
      <div className={s.row}>
        <span className={s.name}>Pace</span>
        <span className={s.value}>{speed < 1 ? speed.toFixed(2) : speed.toFixed(1)}×</span>
        <input
          type="range"
          min={-1}
          max={Math.log2(10)}
          step={0.125}
          value={Math.log2(speed)}
          // (the slider's last notch, a step short of log2(10) on its 1/8 grid, is 10×)
          onChange={(e) => {
            const v = Number(e.currentTarget.value)
            onSpeed(v > Math.log2(10) - 0.125 ? 10 : Math.round(2 ** v * 100) / 100)
          }}
          onPointerUp={letGo}
          onKeyUp={letGoKey}
          aria-label="Gardener speed"
          title="The gardener's pace (Shift still runs)"
        />
      </div>
    </div>
  )
}
