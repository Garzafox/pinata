// PROTOTYPE — the hub: every /prototype page by section, with the recent and saved views (see src/pinata/prototype/nav).
import { createFileRoute } from '@tanstack/react-router'
import { NavBody } from '~/pinata/prototype/nav/ProtoNav'
import s from '~/pinata/prototype/nav/ProtoNav.module.css'

export const Route = createFileRoute('/prototype/')({
  head: () => ({ meta: [{ title: 'Piñata prototypes' }] }),
  ssr: false,
  component: Hub,
})

function Hub() {
  return (
    <main className={s.page}>
      <div className={s.pageInner}>
        <h1 className={s.title}>Piñata prototypes</h1>
        <p className={s.lede}>
          Every page, plus the views you visited or saved. On any page, <kbd>`</kbd> or the tab on the left edge opens this list.
        </p>
        <NavBody autoFocus />
      </div>
    </main>
  )
}
