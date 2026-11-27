// PROTOTYPE — every /prototype page, grouped for the nav drawer (ProtoNav) and the /prototype hub. A page missing
// from here still shows up, under "Otros" (see useSections), so a new route is never unreachable.

export type Place = { path: string; label: string; note?: string }
export type Section = { title: string; places: Place[] }

export const SECTIONS: Section[] = [
  {
    title: 'Mundo',
    places: [
      { path: '/prototype/jardin', label: 'Jardín', note: 'the garden builder' },
      { path: '/prototype/parque', label: 'Parque Fundidora', note: 'the open park, walkable' },
      { path: '/prototype/edificios', label: 'Edificios', note: 'Horno 3, Nave Lewis… one at a time' },
      { path: '/prototype/arboles', label: 'Árboles', note: 'trees and plants' },
    ],
  },
  {
    title: 'Gente',
    places: [
      { path: '/prototype/vestidor', label: 'Vestidor', note: 'make your gardener' },
      { path: '/prototype/gente', label: 'Gente', note: 'Frida, Leafos, Quijote…' },
      { path: '/prototype/humano', label: 'Humano', note: 'masked humans A/B/C' },
      { path: '/prototype/mariachi', label: 'Mariachi' },
    ],
  },
  {
    title: 'Todos juntos',
    places: [
      { path: '/prototype/zoo', label: 'Zoo', note: 'every model side by side' },
      { path: '/prototype/animales', label: 'Estilos de pelo', note: 'fur looks A/H/I' },
      { path: '/prototype/stress', label: 'Stress', note: 'many piñatas, frame cost' },
    ],
  },
  {
    title: 'Animales',
    places: [
      { path: '/prototype/ajolote', label: 'Ajolote' },
      { path: '/prototype/avestruz', label: 'Avestruz' },
      { path: '/prototype/burro', label: 'Burro' },
      { path: '/prototype/caballo', label: 'Caballo' },
      { path: '/prototype/canguro', label: 'Canguro' },
      { path: '/prototype/carnero', label: 'Carnero' },
      { path: '/prototype/cascabel', label: 'Cascabel' },
      { path: '/prototype/cerdo', label: 'Cerdo' },
      { path: '/prototype/ciclope', label: 'Cíclope' },
      { path: '/prototype/cierva', label: 'Cierva' },
      { path: '/prototype/cocodrilo', label: 'Cocodrilo' },
      { path: '/prototype/colibri', label: 'Colibrí' },
      { path: '/prototype/conejo', label: 'Conejo' },
      { path: '/prototype/elefante', label: 'Elefante' },
      { path: '/prototype/gallina', label: 'Gallina' },
      { path: '/prototype/gallo', label: 'Gallo' },
      { path: '/prototype/garza', label: 'Garza' },
      { path: '/prototype/gorila', label: 'Gorila' },
      { path: '/prototype/jaguar', label: 'Jaguar' },
      { path: '/prototype/jirafa', label: 'Jirafa' },
      { path: '/prototype/koi', label: 'Koi' },
      { path: '/prototype/llama', label: 'Llama' },
      { path: '/prototype/manta', label: 'Manta' },
      { path: '/prototype/medusa', label: 'Medusa' },
      { path: '/prototype/monarca', label: 'Monarca' },
      { path: '/prototype/mono', label: 'Mono araña' },
      { path: '/prototype/murcielago', label: 'Murciélago' },
      { path: '/prototype/oso', label: 'Oso' },
      { path: '/prototype/pato', label: 'Pato' },
      { path: '/prototype/pavorreal', label: 'Pavorreal' },
      { path: '/prototype/pretztail', label: 'Pretztail' },
      { path: '/prototype/rana', label: 'Rana' },
      { path: '/prototype/tecolote', label: 'Tecolote' },
      { path: '/prototype/tiburon', label: 'Tiburón' },
      { path: '/prototype/tortuga', label: 'Tortuga' },
      { path: '/prototype/vaca', label: 'Vaca' },
      { path: '/prototype/venado', label: 'Venado' },
      { path: '/prototype/xexook', label: 'Xexook' },
      { path: '/prototype/xolo', label: 'Xolo' },
    ],
  },
]
