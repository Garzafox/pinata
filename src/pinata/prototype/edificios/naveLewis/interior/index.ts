// PROTOTYPE — Nave Lewis inside (the interior contract, ../../interior/types.ts): the Centro de Exposiciones in the 1956
// Molino de Combinación Lewis, two big wings and a small centre: the lobby, Egypt in the west wing and Mesoamerica in
// the east (2007's "Isis y la Serpiente Emplumada"), a wedding at the east wing's end
// (docs/reference/places/fundidora/naveLewis-interior.md). Its parts are ./blueprint.ts, its build ./build.ts.
import type { BuildingInterior, InteriorBox, Spot } from '../../interior/types'
import { HALL_U, N, YAW_U } from '../info'
import { DOOR_DOMO, DOOR_DOMO_H, DOORWAY, DOORWAY_H, F, FACE, LANDING, PARTS, VESTIBULES, WALK_V } from './blueprint'
import { LANDING_Y } from './blueprint'
import { build } from './build'

const Q = (u: number, y: number, v: number) => N(u, y, v)

// ── in the park (../../interior/park.ts) ──────────────────────────────────────────────────────────────────────────
/** a box on the plan u0…u1 × v0…v1 from y0 to y1, its width along u (or, `across`, along v) */
const box = (u0: number, u1: number, v0: number, v1: number, y0: number, y1: number, across = false): InteriorBox => ({
  at: Q((u0 + u1) / 2, y0, (v0 + v1) / 2),
  yaw: across ? HALL_U : YAW_U,
  size: across ? [v1 - v0, y1 - y0, u1 - u0] : [u1 - u0, y1 - y0, v1 - v0],
})
/** the rooms: the hall (inside the exterior's walls, up past its 18.4 m ridge), the three glass vestibules in the
 *  entrance boxes (12.5 m tall), the Domo's landing block (9 m) */
const ROOMS: InteriorBox[] = [
  box(-124.4, 118.9, -17.3, 17.2, -0.5, 30.5),
  ...VESTIBULES.map((vb) => box(vb.r[0], vb.r[2], vb.r[1], vb.r[3], -0.5, 25)),
  box(LANDING[0], LANDING[2], LANDING[1], LANDING[3], -0.5, 21),
]
/** the doors: the three entrance boxes' fronts (each vestibule's doorway, through its glass and the box's), and the
 *  north wall's door into the landing block. From 12 cm up: the plazas (10 cm) and the red paving under the west door
 *  (16 cm, from u −130.8) stay walkable */
const DOORS: InteriorBox[] = VESTIBULES.map((vb) =>
  vb.front === 's'
    ? box(vb.door[0], vb.door[1], vb.r[1] - 0.55, vb.r[1] + 0.5, 0.12, DOORWAY_H)
    : box(vb.r[0] - 0.56, vb.r[0] + 0.32, vb.door[0], vb.door[1], 0.12, DOORWAY_H, true),
)
DOORS.push(box(DOOR_DOMO[0], DOOR_DOMO[1], 16.8, 17.9, 0.12, DOOR_DOMO_H))
// and the hall's own doors behind the vestibules (through the exterior's hall wall), so from the plaza you see on in
DOORS.push(box(-13, -9, -17.75, -16.9, 0.12, DOORWAY_H), box(105, 109, -17.75, -16.9, 0.12, DOORWAY_H), box(-124.85, -124.0, -5, -1, 0.12, DOORWAY_H, true))

const spots: Spot[] = [
  // the centre
  { id: 'entrada', kind: 'door', at: Q(-11, 0.22, -23.4), yaw: FACE['v-'], label: 'Acceso principal', does: 'Out through the glass entrance box to the south plaza and the corten globe' },
  { id: 'guia', kind: 'npc', at: Q(-15, F, -6.9), yaw: FACE['v+'], label: 'Módulo de información', does: "Ask the guide what's on: Egypt to the west, Mesoamerica to the east, and a wedding at the far end" },
  { id: 'taquilla', kind: 'vendor', at: Q(-30, F, -13.2), yaw: FACE['v-'], label: 'Taquilla', does: 'Buy a ticket for both exhibitions or the Domo' },
  { id: 'tienda', kind: 'vendor', at: Q(-2.6, F, -13.2), yaw: FACE['v-'], label: 'Tienda del museo', does: 'Buy a replica: a gold mask, a little pyramid, an Olmec head, a Sun Stone' },
  { id: 'domo', kind: 'door', at: Q(-8.5, LANDING_Y, 21.8), yaw: FACE['v+'], label: 'Túnel al Domo', does: 'Walk through the silver tube into the Domo de Proyecciones' },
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
  spawn: { at: Q(-11, F, -15.4), yaw: WALK_V },
  rooms: ROOMS,
  doors: DOORS,
  views: {
    close: { cam: Q(-11, 1.7, -16.4), target: Q(-25, 3.6, -2) },
    mid: { cam: Q(-41.2, 5.2, -2.6), target: Q(-85, 1.0, -4.5) },
    far: { cam: Q(-10, 165, 125), target: Q(-10, 0, -3) },
    drone: { cam: [-1.6, 440, 1], target: [-1.6, 0, 0] },
  },
  spots,
  build,
} satisfies BuildingInterior
