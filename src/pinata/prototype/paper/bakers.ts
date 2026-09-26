// PROTOTYPE — every slow model builder, in one place the dev server can load in Node (see paper/bake.ts).
// Must stay free of browser-only APIs.
import * as THREE from 'three'
import { buildAjolote } from '../ajolote/ajolote'
import { buildBurro } from '../burro/burro'
import { buildCaballo } from '../caballo/caballo'
import { buildCarnero } from '../carnero/carnero'
import { buildCerdo } from '../cerdo/cerdo'
import { buildCiclope } from '../ciclope/ciclope'
import { buildBird } from '../colibri/bird'
import { buildCocodrilo } from '../cocodrilo/cocodrilo'
import { buildConejo } from '../conejo/conejo'
import { buildGallo } from '../gallo/gallo'
import { buildGorila } from '../gorila/gorila'
import { buildGente } from '../gente/gente'
import { buildHumano } from '../humano/humano'
import { buildJaguar } from '../jaguar/jaguar'
import { buildMariachi } from '../mariachi/mariachi'
import { buildMonarca } from '../monarca/monarca'
import { buildMurcielago } from '../murcielago/murcielago'
import { buildLlama } from '../llama/llama'
import { buildTecolote } from '../tecolote/tecolote'
import { buildTortuga } from '../tortuga/tortuga'
import { buildVaca } from '../vaca/vaca'
import { buildXexook } from '../xexook/xexook'
import { buildFox, stripMaterial, type Fox } from '../pretztail/fox'
import type { Baker } from './bake'

type Strips = { geometry: THREE.BufferGeometry; matrix: Float32Array; color: Float32Array | null; count: number }

export const bakers = {
  colibri: { build: buildBird } satisfies Baker<Parameters<typeof buildBird>, ReturnType<typeof buildBird>>,
  burro: { build: buildBurro } satisfies Baker<Parameters<typeof buildBurro>, ReturnType<typeof buildBurro>>,
  caballo: { build: buildCaballo } satisfies Baker<Parameters<typeof buildCaballo>, ReturnType<typeof buildCaballo>>,
  ajolote: { build: buildAjolote } satisfies Baker<Parameters<typeof buildAjolote>, ReturnType<typeof buildAjolote>>,
  jaguar: { build: buildJaguar } satisfies Baker<Parameters<typeof buildJaguar>, ReturnType<typeof buildJaguar>>,
  monarca: { build: buildMonarca } satisfies Baker<Parameters<typeof buildMonarca>, ReturnType<typeof buildMonarca>>,
  llama: { build: buildLlama } satisfies Baker<Parameters<typeof buildLlama>, ReturnType<typeof buildLlama>>,
  carnero: { build: buildCarnero } satisfies Baker<Parameters<typeof buildCarnero>, ReturnType<typeof buildCarnero>>,
  cerdo: { build: buildCerdo } satisfies Baker<Parameters<typeof buildCerdo>, ReturnType<typeof buildCerdo>>,
  conejo: { build: buildConejo } satisfies Baker<Parameters<typeof buildConejo>, ReturnType<typeof buildConejo>>,
  gallo: { build: buildGallo } satisfies Baker<Parameters<typeof buildGallo>, ReturnType<typeof buildGallo>>,
  humano: { build: buildHumano } satisfies Baker<Parameters<typeof buildHumano>, ReturnType<typeof buildHumano>>,
  gente: { build: buildGente } satisfies Baker<Parameters<typeof buildGente>, ReturnType<typeof buildGente>>,
  mariachi: { build: buildMariachi } satisfies Baker<Parameters<typeof buildMariachi>, ReturnType<typeof buildMariachi>>,
  tortuga: { build: buildTortuga } satisfies Baker<Parameters<typeof buildTortuga>, ReturnType<typeof buildTortuga>>,
  vaca: { build: buildVaca } satisfies Baker<Parameters<typeof buildVaca>, ReturnType<typeof buildVaca>>,
  cocodrilo: { build: buildCocodrilo } satisfies Baker<Parameters<typeof buildCocodrilo>, ReturnType<typeof buildCocodrilo>>,
  tecolote: { build: buildTecolote } satisfies Baker<Parameters<typeof buildTecolote>, ReturnType<typeof buildTecolote>>,
  ciclope: { build: buildCiclope } satisfies Baker<Parameters<typeof buildCiclope>, ReturnType<typeof buildCiclope>>,
  murcielago: { build: buildMurcielago } satisfies Baker<Parameters<typeof buildMurcielago>, ReturnType<typeof buildMurcielago>>,
  xexook: { build: buildXexook } satisfies Baker<Parameters<typeof buildXexook>, ReturnType<typeof buildXexook>>,
  gorila: { build: buildGorila } satisfies Baker<Parameters<typeof buildGorila>, ReturnType<typeof buildGorila>>,
  fox: {
    build: buildFox,
    // the strips are an InstancedMesh with a custom material: ship their data, rebuild the mesh here
    pack: (f: Fox) => ({
      ...f,
      strips: f.strips && {
        geometry: f.strips.geometry,
        matrix: f.strips.instanceMatrix.array as Float32Array,
        color: (f.strips.instanceColor?.array as Float32Array | undefined) ?? null,
        count: f.strips.count,
      },
    }),
    unpack: (data: unknown): Fox => {
      const d = data as Omit<Fox, 'strips'> & { strips: Strips | null }
      if (!d.strips) return { ...d, strips: null }
      const s = d.strips
      // allocate the full capacity the builder did, then use `count` of it (as the builder does)
      const mesh = new THREE.InstancedMesh(s.geometry, stripMaterial(), s.matrix.length / 16)
      mesh.instanceMatrix.array.set(s.matrix)
      if (s.color) mesh.instanceColor = new THREE.InstancedBufferAttribute(s.color, 3)
      mesh.count = s.count
      return { ...d, strips: mesh }
    },
  } satisfies Baker<Parameters<typeof buildFox>, Fox>,
}

export type BakerName = keyof typeof bakers
