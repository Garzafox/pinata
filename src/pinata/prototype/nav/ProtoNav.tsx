// PROTOTYPE — the nav drawer on every /prototype page: all the pages by section, the last few visited (with the params
// they had), and saved views (a URL with a name). ` or the tab on the left edge opens it; type to filter, Enter goes to
// the first match, Esc closes. Recent and saved live in this browser's localStorage only.
import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { useNavigate, useRouter, useRouterState } from '@tanstack/react-router'
import { SECTIONS, type Place, type Section } from './places'
import s from './ProtoNav.module.css'

type Visit = { href: string; at: number }
type Saved = { href: string; name: string }

const RECENT_KEY = 'pinata-nav:recent'
const SAVED_KEY = 'pinata-nav:saved'
const RECENT_MAX = 8

function load<T>(key: string): T[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(v) ? (v as T[]) : []
  } catch {
    return []
  }
}

function store(key: string, v: unknown[]) {
  try {
    localStorage.setItem(key, JSON.stringify(v))
  } catch {
    // private window or blocked storage: the list just doesn't survive a reload
  }
}

/** accents and case don't matter when filtering: "colibri" finds Colibrí */
const fold = (t: string) =>
  t
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()

const pathOf = (href: string) => href.split(/[?#]/)[0]!.replace(/\/$/, '') || '/'

/** the URL's params as "variant=D · view=front" (a switch set to true is just its name) */
function paramsOf(href: string) {
  const q = new URLSearchParams(href.split('?')[1]?.split('#')[0] ?? '')
  return [...q].map(([k, v]) => (v === 'true' ? k : `${k}=${v}`)).join(' · ')
}

/** SECTIONS, plus any /prototype page they don't list under "Otros" */
function useSections(): Section[] {
  const router = useRouter()
  return useMemo(() => {
    const known = new Set(SECTIONS.flatMap((x) => x.places.map((p) => p.path)))
    const others: Place[] = Object.keys(router.routesByPath)
      .filter((p) => p.startsWith('/prototype/') && p !== '/prototype/' && !known.has(p))
      .sort()
      .map((path) => ({ path, label: path.slice('/prototype/'.length) }))
    return others.length ? [...SECTIONS, { title: 'Otros', places: others }] : SECTIONS
  }, [router])
}

function useLabelOf(sections: Section[]) {
  return useMemo(() => {
    const byPath = new Map(sections.flatMap((x) => x.places.map((p) => [p.path, p.label] as const)))
    return (href: string) => byPath.get(pathOf(href)) ?? pathOf(href)
  }, [sections])
}

/** remembers the last URL of each page visited, newest first; runs on every page, drawer open or not */
function useTrackVisits() {
  const href = useRouterState({ select: (st) => st.location.href })
  useEffect(() => {
    if (pathOf(href) === '/prototype') return
    store(RECENT_KEY, [{ href, at: Date.now() }, ...load<Visit>(RECENT_KEY).filter((v) => pathOf(v.href) !== pathOf(href))].slice(0, RECENT_MAX))
  }, [href])
  return href
}

/** a click on a link that stays in the app; ⌘/ctrl/shift/alt/middle-click still opens a new tab or window */
function useGo(onGo?: () => void) {
  const navigate = useNavigate()
  const go = (href: string) => {
    onGo?.()
    void navigate({ href })
  }
  const click = (href: string) => (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
    e.preventDefault()
    go(href)
  }
  return { go, click }
}

function useSaved() {
  const [saved, setSaved] = useState<Saved[]>([])
  useEffect(() => setSaved(load<Saved>(SAVED_KEY)), [])
  const put = (next: Saved[]) => {
    store(SAVED_KEY, next)
    setSaved(next)
  }
  return {
    saved,
    add: (v: Saved) => put([v, ...saved.filter((x) => x.href !== v.href)]),
    remove: (href: string) => put(saved.filter((x) => x.href !== href)),
  }
}

function copy(href: string) {
  void navigator.clipboard?.writeText(new URL(href, location.origin).href)
}

/** the list itself: the drawer's body, and the whole of the /prototype hub */
export function NavBody({ onGo, autoFocus = false }: { onGo?: () => void; autoFocus?: boolean }) {
  const sections = useSections()
  const labelOf = useLabelOf(sections)
  const current = useRouterState({ select: (st) => st.location.href })
  const [recent, setRecent] = useState<Visit[]>([])
  useEffect(() => setRecent(load<Visit>(RECENT_KEY)), [current])
  const { saved, add, remove } = useSaved()
  const [query, setQuery] = useState('')
  const [naming, setNaming] = useState<string | null>(null)
  const [copied, setCopied] = useState<string | null>(null)
  const onHub = pathOf(current) === '/prototype'

  const { go, click } = useGo(onGo)
  const copyFlash = (href: string) => {
    copy(href)
    setCopied(href)
    setTimeout(() => setCopied((c) => (c === href ? null : c)), 1200)
  }

  const q = fold(query.trim())
  const matches = (...texts: (string | undefined)[]) => !q || texts.some((t) => t && fold(t).includes(q))
  const shown = sections.map((x) => ({ ...x, places: x.places.filter((p) => matches(p.label, p.note, p.path, x.title)) })).filter((x) => x.places.length)
  const shownSaved = saved.filter((v) => matches(v.name, v.href))
  const shownRecent = recent.filter((v) => pathOf(v.href) !== pathOf(current) && matches(labelOf(v.href), v.href))
  const first = shownSaved[0]?.href ?? shown[0]?.places[0]?.path ?? shownRecent[0]?.href

  const urlRow = (href: string, name: string, extra?: ReactNode) => (
    <li key={href} className={s.urlRow}>
      <a href={href} onClick={click(href)} className={s.url} title={href}>
        <span className={s.name}>{name}</span>
        {paramsOf(href) && <span className={s.params}>{paramsOf(href)}</span>}
      </a>
      <button type="button" className={s.icon} onClick={() => copyFlash(href)} aria-label={`Copy link to ${name}`} title="Copy link">
        {copied === href ? '✓' : '⧉'}
      </button>
      {extra}
    </li>
  )

  return (
    <div className={s.body}>
      <input
        className={s.search}
        type="search"
        placeholder="Filter pages…"
        value={query}
        autoFocus={autoFocus}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && first) go(first)
        }}
        aria-label="Filter pages"
      />

      {!onHub && (
        <div className={s.here}>
          <div className={s.hereText}>
            <span className={s.hereLabel}>Here</span>
            <span className={s.name}>{labelOf(current)}</span>
            {paramsOf(current) && <span className={s.params}>{paramsOf(current)}</span>}
          </div>
          {naming === null ? (
            <div className={s.hereActions}>
              <button type="button" onClick={() => setNaming(labelOf(current) + (paramsOf(current) ? ` · ${paramsOf(current)}` : ''))}>
                ☆ Save view
              </button>
              <button type="button" onClick={() => copyFlash(current)}>
                {copied === current ? '✓ Copied' : '⧉ Copy link'}
              </button>
            </div>
          ) : (
            <form
              className={s.naming}
              onSubmit={(e) => {
                e.preventDefault()
                add({ href: current, name: naming.trim() || labelOf(current) })
                setNaming(null)
              }}
            >
              <input autoFocus onFocus={(e) => e.currentTarget.select()} value={naming} onChange={(e) => setNaming(e.target.value)} aria-label="Name for this view" onKeyDown={(e) => e.key === 'Escape' && (e.stopPropagation(), setNaming(null))} />
              <button type="submit">Save</button>
            </form>
          )}
        </div>
      )}

      {shownSaved.length > 0 && (
        <section>
          <h2 className={s.heading}>Saved</h2>
          <ul className={s.list}>
            {shownSaved.map((v) =>
              urlRow(
                v.href,
                v.name,
                <button type="button" className={s.icon} onClick={() => remove(v.href)} aria-label={`Remove ${v.name}`} title="Remove">
                  ×
                </button>,
              ),
            )}
          </ul>
        </section>
      )}

      {shownRecent.length > 0 && (
        <section>
          <h2 className={s.heading}>Recent</h2>
          <ul className={s.list}>{shownRecent.map((v) => urlRow(v.href, labelOf(v.href)))}</ul>
        </section>
      )}

      {shown.map((x) => (
        <section key={x.title}>
          <h2 className={s.heading}>{x.title}</h2>
          <ul className={x.title === 'Animales' || x.title === 'Otros' ? s.grid : s.list}>
            {x.places.map((p) => (
              <li key={p.path}>
                <a href={p.path} onClick={click(p.path)} className={s.place} aria-current={pathOf(current) === p.path ? 'page' : undefined}>
                  <span className={s.name}>{p.label}</span>
                  {p.note && <span className={s.note}>{p.note}</span>}
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {q && !shown.length && !shownSaved.length && !shownRecent.length && <p className={s.empty}>Nothing matches “{query}”.</p>}
    </div>
  )
}

/** the tab on the left edge and the drawer it opens; mounted by the root (__root.tsx) on every /prototype page but the hub */
export function ProtoNav() {
  const [open, setOpen] = useState(false)
  const panel = useRef<HTMLElement>(null)
  useTrackVisits()
  const { click } = useGo(() => setOpen(false))

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement
      const typing = el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || (el as HTMLElement | null)?.isContentEditable
      const inPanel = !!el && !!panel.current?.contains(el)
      if (e.key === '`' && (!typing || inPanel)) {
        e.preventDefault()
        setOpen((o) => !o)
      } else if (e.key === 'Escape' && open) setOpen(false)
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [open])

  return (
    <>
      <button type="button" className={s.tab} onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="proto-nav" title="Pages ( ` )">
        <span aria-hidden>☰</span>
        <span className={s.hidden}>Pages</span>
      </button>
      {open && <div className={s.scrim} onClick={() => setOpen(false)} aria-hidden />}
      <nav id="proto-nav" ref={panel} className={s.drawer} data-open={open} aria-label="Prototype pages" inert={!open}>
        <header className={s.top}>
          <a href="/prototype" className={s.hub} onClick={click('/prototype')}>
            Piñata prototypes
          </a>
          <button type="button" className={s.icon} onClick={() => setOpen(false)} aria-label="Close">
            ×
          </button>
        </header>
        {open && <NavBody autoFocus onGo={() => setOpen(false)} />}
      </nav>
    </>
  )
}
