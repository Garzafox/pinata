// PROTOTYPE — which head and eyes the ajolote wears (?variant=A…L, see VARIANTS in ./ajolote.ts); ← / → cycle.
// Throwaway: once a head is picked it becomes the only one and this goes. Dev builds only.
import { useEffect } from 'react'
import { useNavigate } from '@tanstack/react-router'
import type { HeadKey } from './ajolote'
import s from '../Switcher.module.css'

export const HEAD_VARIANTS: { key: HeadKey; name: string }[] = [
  { key: 'A', name: 'Now: flat shovel, eyes on top' },
  { key: 'B', name: 'Broad and low, small beady eyes' },
  { key: 'C', name: 'Tall dome, big side eyes' },
  { key: 'D', name: 'Round head, eyes on the face' },
  { key: 'E', name: 'Dome, beady eyes at the front corners' },
  { key: 'F', name: 'Dome, beady eyes on top' },
  { key: 'G', name: 'Dome, beady eyes low on the sides' },
  { key: 'H', name: 'Dome, beady eyes on the face' },
  { key: 'I', name: 'Round, beady eyes at the front corners' },
  { key: 'J', name: 'Round, beady eyes on top' },
  { key: 'K', name: 'Round, beady eyes low on the sides' },
  { key: 'L', name: 'Round, beady eyes on the face' },
]

export function HeadSwitcher({ current }: { current: HeadKey }) {
  const navigate = useNavigate({ from: '/prototype/ajolote' })
  const i = Math.max(0, HEAD_VARIANTS.findIndex((v) => v.key === current))
  const go = (d: number) =>
    navigate({
      search: (prev) => ({ ...prev, variant: HEAD_VARIANTS[(i + d + HEAD_VARIANTS.length) % HEAD_VARIANTS.length]!.key }),
      replace: true,
    })

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement || (el as HTMLElement | null)?.isContentEditable) return
      if (e.key === 'ArrowLeft') go(-1)
      if (e.key === 'ArrowRight') go(1)
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })

  if (!import.meta.env.DEV) return null
  const v = HEAD_VARIANTS[i]!
  return (
    <div className={s.bar}>
      <button type="button" onClick={() => go(-1)} aria-label="Previous head">
        ◀
      </button>
      <span>
        {v.key} ({v.name})
      </span>
      <button type="button" onClick={() => go(1)} aria-label="Next head">
        ▶
      </button>
    </div>
  )
}
