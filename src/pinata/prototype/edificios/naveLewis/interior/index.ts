// PROTOTYPE — Nave Lewis inside (the interior contract, ../../interior/types.ts): the Centro de Exposiciones in the 1956
// Molino de Combinación Lewis, two big wings and a small centre: the lobby, Egypt in the west wing and Mesoamerica in
// the east (2007's "Isis y la Serpiente Emplumada"), a wedding at the east wing's end
// (docs/reference/places/fundidora/naveLewis-interior.md). Its parts are ./blueprint.ts, its build ./build.ts.
import type { BuildingInterior, Spot } from '../../interior/types'
import { N } from '../info'
import { F, FACE, PARTS, WALK_V } from './blueprint'
import { build } from './build'

const Q = (u: number, y: number, v: number) => N(u, y, v)

const spots: Spot[] = [
  // the centre
  { id: 'entrada', kind: 'door', at: Q(-15, F, -15.6), yaw: FACE['v-'], label: 'Acceso principal', does: 'Go back out to the south plaza and the corten globe' },
  { id: 'guia', kind: 'npc', at: Q(-15, F, -6.9), yaw: FACE['v+'], label: 'Módulo de información', does: "Ask the guide what's on: Egypt to the west, Mesoamerica to the east, and a wedding at the far end" },
  { id: 'taquilla', kind: 'vendor', at: Q(-30, F, -13.2), yaw: FACE['v-'], label: 'Taquilla', does: 'Buy a ticket for both exhibitions or the Domo' },
  { id: 'tienda', kind: 'vendor', at: Q(-2.6, F, -13.2), yaw: FACE['v-'], label: 'Tienda del museo', does: 'Buy a replica: a gold mask, a little pyramid, an Olmec head, a Sun Stone' },
  { id: 'domo', kind: 'door', at: Q(-8.5, F, 15.4), yaw: FACE['v+'], label: 'Túnel al Domo', does: 'Walk through the silver tube into the Domo de Proyecciones' },
  // Egypt
  { id: 'egiptologa', kind: 'npc', at: Q(-43.2, F, -3.2), yaw: FACE['u-'], label: 'La egiptóloga', does: 'Join her tour past the colossi to the tomb, and hear about Isis' },
  { id: 'mascara', kind: 'activity', at: Q(-54.3, F, -3), yaw: FACE['u-'], label: 'La máscara de oro', does: "Watch the gold mask turn in its case and spot the cobra and the vulture on its brow" },
  { id: 'sarcofago', kind: 'activity', at: Q(-71, F, -8.6), yaw: FACE['v-'], label: 'Los sarcófagos', does: 'Look into the painted coffins and read whose they were' },
  { id: 'piramides', kind: 'activity', at: Q(-82.8, F, -3), yaw: FACE['u-'], label: 'Pirámides de Guiza', does: "Find Khufu's, Khafre's and Menkaure's pyramids and the little sphinx on the model" },
  { id: 'tumba', kind: 'activity', at: Q(-100, F, -6), yaw: FACE['u-'], label: 'La tumba', does: "Walk through the tomb: past Anubis, between the guardians, into the burial chamber" },
  { id: 'carta', kind: 'pickup', at: Q(-111.7, F, -11.3), yaw: FACE['v-'], label: 'Carta de Lotería: La Muerte', does: 'Pick up the Lotería card someone left on the offering table by the sarcophagus' },
  { id: 'jeroglificos', kind: 'game', at: Q(-93, F, 9.2), yaw: FACE['v+'], label: 'El muro de jeroglíficos', does: "Decipher the cartouche: find the king's name among the hieroglyphs" },
  // Mesoamerica
  { id: 'olmeca', kind: 'activity', at: Q(6, F, -10.6), yaw: FACE['u+'], label: 'La cabeza olmeca', does: "Stand face to face with a 3 m Olmec head and guess who the ruler was" },
  { id: 'estela', kind: 'game', at: Q(16, F, -5), yaw: FACE['u+'], label: 'La estela maya', does: 'Read the date on the stela: count its bars and dots' },
  { id: 'templo', kind: 'activity', at: Q(28.6, F, -3), yaw: FACE['u+'], label: 'El templo de Kukulcán', does: 'Watch the feathered serpent come down the temple stair on the model' },
  { id: 'sol', kind: 'activity', at: Q(48.6, F, -3), yaw: FACE['u+'], label: 'La Piedra del Sol', does: "Find today's day sign on the Sun Stone with the archaeologist" },
  { id: 'codice', kind: 'game', at: Q(20, F, 9.2), yaw: FACE['v+'], label: 'Los códices', does: 'Put the codex pages back in order to tell the story' },
  // the wedding
  { id: 'pinata', kind: 'pinata', at: Q(103.7, F + 0.06, -1.4), yaw: FACE['v+'], label: 'La piñata de la boda', does: "Take a swing at the wedding's star piñata with the kids", r: 2.5 },
  { id: 'novios', kind: 'npc', at: Q(112.6, F, -3.5), yaw: FACE['u+'], label: 'Los novios', does: 'Congratulate Ana and Luis, and get a slice of the cake' },
  { id: 'mesa', kind: 'seat', at: Q(91, F, -4.6), yaw: FACE['u+'], label: 'Mesa de los invitados', does: 'Take a seat at the wedding and watch the dancing' },
]

export default {
  name: 'Centro de Exposiciones Nave Lewis',
  blurb: "Two wings and a small centre: the lobby with the Domo's tunnel, Egypt's tomb, colossi and gold mask in the west wing, Mesoamerica's Olmec heads, stela and Sun Stone in the east, a wedding at its end",
  parts: PARTS,
  spawn: { at: Q(-15, F, -15.2), yaw: WALK_V },
  views: {
    close: { cam: Q(-15, 1.7, -16.4), target: Q(-27, 3.6, -2) },
    mid: { cam: Q(-41.2, 5.2, -2.6), target: Q(-85, 1.0, -4.5) },
    far: { cam: Q(-10, 165, 125), target: Q(-10, 0, -3) },
    drone: { cam: [-1.6, 440, 1], target: [-1.6, 0, 0] },
  },
  spots,
  build,
} satisfies BuildingInterior
