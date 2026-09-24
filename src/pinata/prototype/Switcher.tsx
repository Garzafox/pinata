// PROTOTYPE — floating variant switcher; ← / → cycle. Dev builds only.
import { useEffect } from 'react'
import { useNavigate } from '@tanstack/react-router'
import type { Kit } from './styles'
import s from './Switcher.module.css'

export function Switcher({ kits, current }: { kits: Kit[]; current: Kit['key'] }) {
  const navigate = useNavigate()
  const i = kits.findIndex((k) => k.key === current)
  const go = (d: number) => navigate({ to: '/prototype/animales', search: { variant: kits[(i + d + kits.length) % kits.length]!.key }, replace: true })

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || (el as HTMLElement | null)?.isContentEditable) return
      if (e.key === 'ArrowLeft') go(-1)
      if (e.key === 'ArrowRight') go(1)
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })

  if (!import.meta.env.DEV) return null
  const k = kits[i]!
  return (
    <div className={s.bar}>
      <button type="button" onClick={() => go(-1)} aria-label="Previous variant">
        ◀
      </button>
      <span>
        {k.key} ({k.name})
      </span>
      <button type="button" onClick={() => go(1)} aria-label="Next variant">
        ▶
      </button>
    </div>
  )
}
