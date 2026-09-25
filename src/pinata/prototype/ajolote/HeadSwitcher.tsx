// PROTOTYPE — which head and eyes the ajolote wears (?variant=B…E2, see VARIANTS in ./ajolote.ts); ← / → cycle.
// Throwaway: once a head is picked it becomes the only one and this goes. Dev builds only.
import { useEffect } from 'react'
import { useNavigate } from '@tanstack/react-router'
import type { HeadKey } from './ajolote'
import s from '../Switcher.module.css'

export const HEAD_VARIANTS: { key: HeadKey; name: string }[] = [
  { key: 'B', name: 'Broad, eyes at the corners' },
  { key: 'B1', name: 'Broad, eyes a bit back' },
  { key: 'B2', name: 'Broad, eyes further back' },
  { key: 'E', name: 'Dome, eyes at the corners' },
  { key: 'E1', name: 'Dome, eyes a bit back' },
  { key: 'E2', name: 'Dome, eyes further back' },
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
