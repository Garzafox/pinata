import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { PrototypeBar, variants } from '~/prototype/PrototypeBar'

// PROTOTYPE — throwaway route for choosing a visual direction. Delete once the real page ships.

const fonts =
  'https://fonts.googleapis.com/css2?family=Bungee&family=Instrument+Sans:wght@400;500;600&family=Martian+Mono:wght@400;600' +
  '&family=Chango&family=Rethink+Sans:wght@400;500;700' +
  '&family=Alfa+Slab+One&family=Karla:wght@400;500;700' +
  '&family=Big+Shoulders+Display:wght@500;800;900&family=Atkinson+Hyperlegible:wght@400;700&family=JetBrains+Mono:wght@400;600' +
  '&display=swap'

export const Route = createFileRoute('/prototype')({
  validateSearch: z.object({ v: z.coerce.number().int().min(1).max(8).catch(8) }),
  head: () => ({ links: [{ rel: 'stylesheet', href: fonts }], meta: [{ title: 'Prototype — gggfox' }] }),
  component: Prototype,
})

function Prototype() {
  const { v } = Route.useSearch()
  const Variant = variants[v - 1]!.Component
  return (
    <>
      <Variant />
      <PrototypeBar current={v} />
    </>
  )
}
