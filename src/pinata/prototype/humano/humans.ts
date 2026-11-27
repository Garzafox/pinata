// PROTOTYPE — every human model on one list, for the animation panel's Variant picker on each human page (the panel's
// Piñata picker has one "Humans" entry for all of them). The models live on three pages: the gente candidates
// (/prototype/gente), the humano look test's three (/prototype/humano) and the mariachi (/prototype/mariachi). A pick on
// the same page swaps the model in place; a pick on another page opens it, keeping the clip when that page has it.
import type { AnimVariants } from '../paper/AnimPanel'
import { VARIANTS as GENTE } from '../gente/variants'
import { VARIANTS as HUMANO } from './humano'

type Page = 'gente' | 'humano' | 'mariachi'

interface Human {
  /** `<page>:<variant>` */
  key: string
  label: string
  page: Page
  variant: string
}

export const HUMANS: Human[] = [
  ...GENTE.map((v) => ({ key: `gente:${v.key}`, label: v.name, page: 'gente' as const, variant: v.key })),
  ...HUMANO.map((v) => ({ key: `humano:${v.key}`, label: `Humano ${v.key} · ${v.name}`, page: 'humano' as const, variant: v.key })),
  { key: 'mariachi:A', label: 'Mariachi', page: 'mariachi', variant: 'A' },
]

/** the clips every human page plays (a page's own clip, the mariachi's 'play' or a gente 'special', stays on its page) */
const SHARED_CLIPS = ['idle', 'walk', 'wave', 'hands']

/**
 * The Variant picker's options for a human page: `current` is the shown model's key, `here` swaps a model of this page
 * in place (its variant), and `clip` reads the playing clip, carried to another page's URL when that page has it too.
 */
export function humanVariants(current: string, clip: () => string, here?: (variant: string) => void): AnimVariants {
  return {
    options: HUMANS.map((h) => ({ key: h.key, label: h.label })),
    value: current,
    onChange: (key) => {
      const h = HUMANS.find((x) => x.key === key)
      if (!h) return
      if (here && h.page === current.split(':')[0]) return here(h.variant)
      const q = new URLSearchParams()
      if (h.page !== 'mariachi') q.set('variant', h.variant)
      if (SHARED_CLIPS.includes(clip())) q.set('clip', clip())
      const search = q.toString()
      window.location.assign(`/prototype/${h.page}${search ? `?${search}` : ''}`)
    },
  }
}
